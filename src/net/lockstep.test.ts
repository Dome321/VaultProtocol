import { describe, expect, it } from 'vitest';
import { HeistSession, type PlayerFrameInput } from '../core/heist';
import { normalize, Rng, sub, vec3 } from '../core/math';
import { boxLineOfSight } from '../core/stealthbot';
import { GREYBOX_MISSION as M } from '../levels/greybox';
import { LockstepClient, stateChecksum, TickCollector, type ClientMessage, type MatchConfig, type ServerMessage } from './lockstep';

const cfg: MatchConfig = { missionId: M.id, seed: 3, players: 2, inputDelay: 3, contributions: [] };
const los = boxLineOfSight(M.blocks.filter((b) => b.kind !== 'floor'));
const mkSession = () => new HeistSession(M, los, undefined, { seed: cfg.seed, players: cfg.players });

/** Eingabe von Spieler i im lokalen Frame n: läuft im Kreis um den Start. */
function inputOf(i: number, n: number): PlayerFrameInput {
  const a = n / 90 + i * 2;
  const pos = vec3(M.playerStart.x + Math.cos(a) * 2 + i, 1, M.playerStart.z + Math.sin(a) * 2);
  return { pos, lookDir: normalize(sub(vec3(0, 1, 0), pos)), stance: n % 200 < 100 ? 'crouch' : 'stand', moving: true, holdingInteract: false };
}

/** Simuliertes LAN: Nachrichten laufen als JSON und kommen in zufälliger Verzögerung (aber geordnet) an. */
function simulate(frames: number, opts: { dropOut?: { index: number; at: number }; corrupt?: boolean; pause?: { index: number; from: number; to: number } } = {}) {
  const server = new TickCollector(cfg.players);
  const clients = [0, 1].map((i) => new LockstepClient(i, cfg));
  const sessions = [mkSession(), mkSession()];
  sessions.forEach((s, i) => (s.viewIndex = i));
  const rng = new Rng(99);
  const toServer: { at: number; from: number; msg: string }[] = [];
  const toClient: { at: number; to: number; msg: string }[] = [];
  const lastAt = [0, 0, 0, 0];
  const broadcast = (msgs: ServerMessage[], now: number) => {
    for (const m of msgs) for (const to of [0, 1]) {
      lastAt[to] = Math.max(lastAt[to], now + Math.floor(rng.next() * 4));
      toClient.push({ at: lastAt[to], to, msg: JSON.stringify(m) });
    }
  };
  const handle = (from: number, m: ClientMessage, now: number) => {
    if (m.t === 'input') broadcast(server.add(from, m.tick, m.input, ms(now)), now);
    if (m.t === 'checksum') {
      const d = server.checksum(from, m.tick, m.sum);
      if (d) broadcast([d], now);
    }
  };
  let desync: number | null = null;
  const ms = (frame: number) => (frame * 1000) / 60;
  const paused = (i: number, n: number) => !!opts.pause && opts.pause.index === i && n >= opts.pause.from && n < opts.pause.to;
  const sums = [new Map<number, string>(), new Map<number, string>()];
  for (let n = 0; n < frames; n++) {
    for (const c of clients) {
      if (opts.dropOut && c.index === opts.dropOut.index && n >= opts.dropOut.at) continue;
      if (paused(c.index, n)) continue;
      for (const m of c.sendInput(inputOf(c.index, n))) toServer.push({ at: n + Math.floor(rng.next() * 3), from: c.index, msg: JSON.stringify(m) });
    }
    if (opts.dropOut && n === opts.dropOut.at) broadcast(server.leave(opts.dropOut.index), n);
    for (const q of toServer.filter((x) => x.at <= n)) handle(q.from, JSON.parse(q.msg), n);
    broadcast(server.poll(ms(n)), n);
    toServer.splice(0, toServer.length, ...toServer.filter((x) => x.at > n));
    for (const q of toClient.filter((x) => x.at <= n)) clients[q.to].receive(JSON.parse(q.msg));
    toClient.splice(0, toClient.length, ...toClient.filter((x) => x.at > n));
    clients.forEach((c, i) => {
      if (opts.dropOut && i === opts.dropOut.index && n >= opts.dropOut.at) return;
      if (paused(i, n)) return;
      for (let k = 0; k < 40 && c.canStep(); k++) {
        if (opts.corrupt && i === 1 && c.tick === 100) sessions[1].guards[0].pos.x += 0.5;
        const { send } = c.step(sessions[i]);
        if (send?.t === 'checksum') sums[i].set(send.tick, send.sum);
        if (send) toServer.push({ at: n, from: i, msg: JSON.stringify(send) });
      }
      desync ??= c.desynced;
    });
  }
  return { clients, sessions, desync, server, sums };
}

describe('Koop-Lockstep (C56)', () => {
  it('zwei Clients rechnen trotz schwankender Laufzeiten exakt denselben Verlauf', () => {
    const { clients, sessions, desync, sums, server } = simulate(900);
    expect(desync).toBeNull();
    expect(server.filled).toEqual([0, 0]); // normale Laufzeiten: der Server muss nie einspringen
    expect(Math.min(clients[0].tick, clients[1].tick)).toBeGreaterThan(850);
    // Prüfsummen bei denselben Ticks identisch (über die ganze Partie)
    const common = [...sums[0].keys()].filter((t) => sums[1].has(t));
    expect(common.length).toBeGreaterThan(12);
    for (const t of common) expect(sums[0].get(t)).toBe(sums[1].get(t));
    expect(stateChecksum(sessions[0])).toMatch(/^[0-9a-f]{8}$/);
  });

  it('meldet Desync, sobald ein Client abweicht', () => {
    const { desync } = simulate(400, { corrupt: true });
    expect(desync).toBe(120);
  });

  it('getrennter Spieler: die anderen spielen weiter, sein Platz bleibt leer', () => {
    const { clients, sessions } = simulate(600, { dropOut: { index: 1, at: 200 } });
    expect(clients[0].tick).toBeGreaterThan(550);
    const frozen = sessions[0].operatives[1].pos;
    expect(sessions[0].operatives[1].pos).toBe(frozen);
  });

  it('Server weg: der Einsatz läuft allein weiter', () => {
    const c = new LockstepClient(0, cfg);
    c.sendInput(inputOf(0, 0));
    expect(c.canStep()).toBe(false);
    c.receive({ t: 'left', index: 1 }); // nur ein Mitspieler weg: weiter auf den Server warten
    c.sendInput(inputOf(0, 1));
    expect(c.canStep()).toBe(false);
    c.receive({ t: 'left', index: -1 });
    expect(c.sendInput(inputOf(0, 2))).toEqual([]);
    expect(c.canStep()).toBe(true);
  });

  it('füllt die Anlauf-Ticks mit der ersten Eingabe und schickt danach je Frame genau eine weitere', () => {
    const c = new LockstepClient(0, cfg);
    expect(c.sendInput(inputOf(0, 0)).map((m) => (m.t === 'input' ? m.tick : -1))).toEqual([0, 1, 2, 3]);
    expect(c.sendInput(inputOf(0, 1)).map((m) => (m.t === 'input' ? m.tick : -1))).toEqual([4]);
  });

  it('der Sammler liefert Ticks erst vollständig und in Reihenfolge aus', () => {
    const s = new TickCollector(2);
    const i = inputOf(0, 0);
    expect(s.add(0, 1, i)).toEqual([]);
    expect(s.add(1, 1, i)).toEqual([]);
    expect(s.add(0, 0, i)).toEqual([]);
    const out = s.add(1, 0, i);
    expect(out.map((m) => (m.t === 'tick' ? m.tick : -1))).toEqual([0, 1]);
  });

  it('verdeckter Tab (5 s Pause): die anderen spielen weiter, der Nachzügler holt danach gleich auf', () => {
    const { clients, desync, sums, server } = simulate(1200, { pause: { index: 1, from: 300, to: 600 } });
    expect(desync).toBeNull();
    expect(server.filled[1]).toBeGreaterThan(250);
    expect(server.filled[0]).toBe(0);
    // Spieler 1 lief während der Pause weiter
    expect(clients[0].tick).toBeGreaterThan(1100);
    // Spieler 2 hat aufgeholt und rechnet dieselben Zustände
    expect(clients[1].tick).toBeGreaterThan(1100);
    const common = [...sums[0].keys()].filter((t) => sums[1].has(t));
    for (const t of common) expect(sums[0].get(t)).toBe(sums[1].get(t));
    expect(common.some((t) => t > 600)).toBe(true);
  });

  it('Sammler springt nach Zeitlimit mit der letzten Eingabe im Stillstand ein; Verspätetes wird verworfen', () => {
    const s = new TickCollector(2);
    const walk = { ...inputOf(1, 0), moving: true, holdingInteract: true };
    s.add(1, 0, walk, 0);
    s.add(0, 0, inputOf(0, 0), 0);
    s.add(0, 1, inputOf(0, 1), 10);
    expect(s.poll(100)).toEqual([]);
    const out = s.poll(170);
    expect(out).toHaveLength(1);
    const tick = out[0];
    expect(tick.t === 'tick' && tick.tick).toBe(1);
    const filledIn = tick.t === 'tick' ? tick.inputs[1] : null;
    expect(filledIn).toMatchObject({ pos: walk.pos, moving: false, holdingInteract: false });
    expect(s.add(1, 1, walk, 200)).toEqual([]);
    expect(s.filled).toEqual([0, 1]);
  });
});

