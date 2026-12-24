import { describe, expect, it } from 'vitest';
import { HeistSession, type PlayerFrameInput } from '../core/heist';
import { vec3 } from '../core/math';
import { GREYBOX_MISSION as LINDENHOF } from '../levels/greybox';
import { LockstepClient, stateChecksum, type ClientMessage, type ServerMessage } from './lockstep';
import { RelayHub } from './relayhub';
import { SILENCE_MS, Tunnel, type Link, type TunnelHub } from './tunnel';

/** Steam-Ersatz: verlässlich, in Reihenfolge, mit Laufzeit und einem Puffer, der voll werden kann. */
class Net {
  now = 0;
  cut = false;
  full = false;
  private readonly queue: { at: number; from: string; to: string; data: Uint8Array }[] = [];
  readonly ends = new Map<string, Tunnel>();
  constructor(readonly delay = 40, readonly jitter: () => number = () => 0) {}
  add(name: string, hub: TunnelHub, invited: (r: string) => boolean = () => true): Tunnel {
    const t = new Tunnel({
      send: (to, data) => {
        if (this.full) return false;
        const last = this.queue.filter((q) => q.from === name && q.to === to).at(-1)?.at ?? 0;
        if (!this.cut) this.queue.push({ at: Math.max(last, this.now + this.delay + this.jitter()), from: name, to, data: data.slice() });
        return true;
      },
    }, hub, invited, () => this.now);
    this.ends.set(name, t);
    return t;
  }
  run(ms: number, each: () => void = () => undefined): void {
    for (let i = 0; i < ms; i += 5) {
      this.now += 5;
      for (const q of this.queue.filter((x) => x.at <= this.now)) {
        this.queue.splice(this.queue.indexOf(q), 1);
        this.ends.get(q.to)?.receive(q.from, q.data);
      }
      each();
      for (const t of this.ends.values()) t.tick();
    }
  }
}

const hubOf = (net: Net): RelayHub => new RelayHub(() => 5, () => net.now);
const nobody = new RelayHub() as unknown as TunnelHub;
const listen = (link: Link): ServerMessage[] => {
  const got: ServerMessage[] = [];
  link.onText = (t) => got.push(JSON.parse(t) as ServerMessage);
  return got;
};
const say = (link: Link, m: ClientMessage): void => link.write(JSON.stringify(m));

describe('Koop über Steam', () => {
  it('bringt einen eingeladenen Freund ohne Passwort in die Lobby', () => {
    const net = new Net();
    const hub = hubOf(net);
    hub.setPassword('geheim');
    hub.connect(() => undefined, { address: '127.0.0.1', local: true });
    net.add('A', hub as unknown as TunnelHub, (r) => r === 'B');
    const link = net.add('B', nobody).call('A');
    const got = listen(link);
    say(link, { t: 'hello', name: 'Bea', playerId: 'erfunden-123' });
    net.run(2500);
    expect(got[0]).toEqual({ t: 'welcome', index: 1 });
    expect(got.at(-1)).toMatchObject({ t: 'lobby', players: [{ index: 0 }, { index: 1, name: 'Bea' }] });
    expect(link.rtt).toBeGreaterThan(70);
    expect(link.rtt).toBeLessThan(100);
  });

  it('weist Fremde ab', () => {
    const net = new Net();
    const hub = hubOf(net);
    hub.connect(() => undefined, { address: '127.0.0.1', local: true });
    net.add('A', hub as unknown as TunnelHub, (r) => r === 'B');
    const link = net.add('C', nobody).call('A');
    net.run(300);
    expect(link.closed).toBe(true);
    expect(hub.occupied).toBe(1);
  });

  it('sperrt nach der Steam-Kennung, nicht nach der Angabe des Gastes', () => {
    const net = new Net();
    const hub = hubOf(net);
    const admin = hub.connect(() => undefined, { address: '127.0.0.1', local: true })!;
    net.add('A', hub as unknown as TunnelHub);
    const b = net.add('B', nobody);
    const first = b.call('A');
    const got = listen(first);
    say(first, { t: 'hello', name: 'Bea', playerId: 'kennung-eins' });
    net.run(300);
    hub.message(admin, { t: 'admin', do: 'ban', peer: 2, address: false });
    net.run(300);
    expect(got.at(-1)).toEqual({ t: 'removed', reason: 'ban' });
    expect(first.closed).toBe(true);
    const again = b.call('A');
    const second = listen(again);
    say(again, { t: 'hello', name: 'Bea', playerId: 'kennung-zwei' });
    net.run(300);
    expect(second).toEqual([{ t: 'removed', reason: 'ban' }]);
    expect(hub.occupied).toBe(1);
  });

  it('gibt den Platz frei, wenn der Freund verschwindet', () => {
    const net = new Net();
    const hub = hubOf(net);
    hub.connect(() => undefined, { address: '127.0.0.1', local: true });
    net.add('A', hub as unknown as TunnelHub);
    const link = net.add('B', nobody).call('A');
    net.run(300);
    expect(hub.occupied).toBe(2);
    net.cut = true;
    net.run(SILENCE_MS + 1000);
    expect(hub.occupied).toBe(1);
    expect(link.closed).toBe(true);
  });

  it('verschickt lange Nachrichten in Stücken und wartet bei vollem Puffer', () => {
    const net = new Net(5);
    let write: (m: unknown) => void = () => undefined;
    net.add('A', { connect: (send) => ((write = send as (m: unknown) => void), 1), message: () => undefined, close: () => undefined });
    const link = net.add('B', nobody).call('A');
    const got = listen(link) as unknown[];
    net.run(50);
    const long = 'Ä€😀'.repeat(60_000);
    net.full = true;
    write({ long });
    write({ kurz: 1 });
    net.run(100);
    expect(got).toHaveLength(0);
    net.full = false;
    net.run(200);
    expect(got).toEqual([{ long }, { kurz: 1 }]);
  });

  it('trennt bei Unsinn, statt den Speicher zu füllen', () => {
    const net = new Net(5);
    const hub = hubOf(net);
    hub.connect(() => undefined, { address: '127.0.0.1', local: true });
    const a = net.add('A', hub as unknown as TunnelHub);
    const link = net.add('B', nobody).call('A');
    net.run(50);
    const evil = new Uint8Array(9);
    evil[0] = 2;
    new DataView(evil.buffer).setUint32(1, link.id);
    new DataView(evil.buffer).setUint32(5, 0xffffffff);
    a.receive('B', evil);
    a.receive('B', new Uint8Array(2));
    net.run(50);
    expect(hub.occupied).toBe(1);
  });
});

describe('Einsatz über das Internet', () => {
  const start = LINDENHOF.playerStart;
  const move = (slot: number, k: number): PlayerFrameInput => ({
    pos: vec3(start.x + Math.sin(k / 90 + slot) * 1.3, start.y + 1, start.z + Math.cos(k / 70) * 0.9), lookDir: vec3(Math.sin(k / 50), 0, Math.cos(k / 50)), stance: 'stand', moving: true, holdingInteract: false,
  });

  it('läuft bei 100 ms Laufzeit mit Schwankungen flüssig und bei allen gleich', () => {
    let r = 7;
    const net = new Net(50, () => (r = (r * 16807) % 2147483647) % 12);
    const hub = hubOf(net);
    const inbox: ServerMessage[][] = [[], []];
    const local = hub.connect((m) => inbox[0].push(structuredClone(m)), { address: '127.0.0.1', local: true })!;
    net.add('A', hub as unknown as TunnelHub);
    const link = net.add('B', nobody).call('A');
    link.onText = (t) => inbox[1].push(JSON.parse(t) as ServerMessage);
    say(link, { t: 'hello', name: 'Bea' });
    net.run(3000);
    hub.message(local, { t: 'start', missionId: LINDENHOF.id });
    net.run(200);
    const send = [(m: ClientMessage) => hub.message(local, m), (m: ClientMessage) => say(link, m)];
    const players = [0, 1].map((i) => {
      const m = inbox[i].find((x) => x.t === 'match')!;
      if (m.t !== 'match') throw new Error();
      const session = new HeistSession(LINDENHOF, () => true, undefined, { seed: m.config.seed, players: 2 });
      session.viewIndex = m.index;
      return { lock: new LockstepClient(m.index, m.config), session, k: 0, waits: 0, sums: new Map<number, string>() };
    });
    expect(players[0].lock.config.inputDelay).toBeGreaterThanOrEqual(7);
    let acc = 0;
    let frames = 0;
    net.run(20_000, () => {
      hub.poll();
      for (acc += 5; acc >= 1000 / 60; acc -= 1000 / 60) {
        frames++;
        players.forEach((p, i) => {
          for (const m of inbox[i].splice(0)) p.lock.receive(m);
          for (const m of p.lock.sendInput(move(i, p.k++))) send[i](m);
          for (const m of inbox[i].splice(0)) p.lock.receive(m);
          let steps = 0;
          for (const due = p.lock.stepsDue(); steps < due && p.lock.canStep(); steps++) {
            const { send: sum } = p.lock.step(p.session);
            if (p.lock.tick % 60 === 0) p.sums.set(p.lock.tick, stateChecksum(p.session));
            if (sum) send[i](sum);
          }
          if (!steps && frames > 120) p.waits++;
        });
      }
    });
    for (const p of players) {
      expect(p.lock.desynced).toBeNull();
      expect(p.lock.tick).toBeGreaterThan(1150);
      // Höchstens jedes fünfzigste Bild ohne Fortschritt
      expect(p.waits).toBeLessThan(frames / 50);
    }
    let same = 0;
    for (const [t, sum] of players[0].sums) if (players[1].sums.has(t)) {
      expect(players[1].sums.get(t)).toBe(sum);
      same++;
    }
    expect(same).toBeGreaterThan(15);
  });
});
