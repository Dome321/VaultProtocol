import { describe, expect, it } from 'vitest';
import { sanitizeAdminCommand, type AdminMissionCommand } from '../core/admin';
import { HeistSession, type PlayerFrameInput } from '../core/heist';
import { vec3 } from '../core/math';
import { GREYBOX_MISSION } from '../levels/greybox';
import { isPrivateAddress } from './address';
import { LockstepClient, stateChecksum, type MatchConfig, type ServerMessage } from './lockstep';
import { LOCK_MS, MAX_WRONG, RelayHub, type PeerOrigin } from './relayhub';

const HOME: PeerOrigin = { address: '127.0.0.1', local: true };
const LAN: PeerOrigin = { address: '192.168.1.23', local: false };
const WEB: PeerOrigin = { address: '203.0.113.7', local: false };
const input: PlayerFrameInput = { pos: vec3(0, 1, 0), lookDir: vec3(0, 0, 1), stance: 'crouch', moving: false, holdingInteract: false };

function join(hub: RelayHub, origin: PeerOrigin) {
  const inbox: ServerMessage[] = [];
  const state = { dropped: false };
  const id = hub.connect((m) => inbox.push(m), origin, () => (state.dropped = true));
  const last = (t: ServerMessage['t']) => inbox.filter((m) => m.t === t).at(-1);
  return { id: id!, inbox, state, last };
}

describe('Server mit Passwort (E4)', () => {
  it('ohne Passwort nur eigenes Netz, mit Passwort auch von außen', () => {
    const hub = new RelayHub();
    expect(join(hub, WEB).last('removed')).toEqual({ t: 'removed', reason: 'private' });
    expect(join(hub, LAN).last('welcome')).toBeTruthy();
    hub.setPassword('tresor');
    const guest = join(hub, WEB);
    expect(guest.last('locked')).toEqual({ t: 'locked', wrong: false, wait: 0 });
    hub.message(guest.id, { t: 'ready', ready: true });
    hub.message(guest.id, { t: 'start', missionId: 'x' });
    expect(guest.last('lobby')).toBeUndefined();
    hub.message(guest.id, { t: 'auth', password: 'falsch', playerId: 'gast-0001' });
    expect(guest.last('locked')).toMatchObject({ wrong: true });
    hub.message(guest.id, { t: 'auth', password: 'tresor', playerId: 'gast-0001' });
    expect(guest.last('welcome')).toEqual({ t: 'welcome', index: 1 });
  });

  it('bremst das Durchprobieren von Passwörtern, auch über neue Verbindungen', () => {
    let now = 0;
    const hub = new RelayHub(() => 1, () => now);
    hub.setPassword('tresor');
    for (let i = 0; i < MAX_WRONG; i++) {
      const g = join(hub, WEB);
      hub.message(g.id, { t: 'auth', password: `nr${i}`, playerId: 'gast-0001' });
      hub.close(g.id);
    }
    const g = join(hub, WEB);
    hub.message(g.id, { t: 'auth', password: 'tresor', playerId: 'gast-0001' });
    expect(g.last('locked')).toMatchObject({ wait: LOCK_MS / 1000 });
    expect(g.last('welcome')).toBeUndefined();
    now = LOCK_MS + 1;
    hub.message(g.id, { t: 'auth', password: 'tresor', playerId: 'gast-0001' });
    expect(g.last('welcome')).toBeTruthy();
  });

  it('der Gastgeber-PC führt die Crew, auch wenn er später kommt', () => {
    const hub = new RelayHub(() => 1);
    const a = join(hub, LAN);
    const h = join(hub, HOME);
    expect(h.last('lobby')).toMatchObject({ you: 0 });
    expect(a.last('lobby')).toMatchObject({ you: 1 });
    hub.message(a.id, { t: 'start', missionId: 'x' });
    expect(hub.inMatch).toBe(false);
  });

  it('private Adressen', () => {
    for (const a of ['192.168.0.4', '10.1.2.3', '172.16.0.1', '172.31.9.9', '127.0.0.1', '::1', 'fe80::1', 'fd12::3', '169.254.3.4']) expect(isPrivateAddress(a), a).toBe(true);
    for (const a of ['8.8.8.8', '172.32.0.1', '192.169.0.1', '2001:db8::1', '', 'fdx']) expect(isPrivateAddress(a), a).toBe(false);
  });
});

describe('Admin-Menü (E4)', () => {
  const setup = () => {
    const hub = new RelayHub(() => 1);
    const h = join(hub, HOME);
    const g = join(hub, LAN);
    hub.message(g.id, { t: 'hello', name: 'Gast', playerId: 'gast-0001' });
    return { hub, h, g };
  };

  it('nur der Gastgeber-PC ist Admin und sieht Adressen', () => {
    const { hub, h, g } = setup();
    expect(h.last('lobby')).toMatchObject({ admin: { password: false, peers: [{ local: true }, { name: 'Gast', address: '192.168.1.23' }] } });
    expect(g.last('lobby')).not.toHaveProperty('admin');
    hub.message(g.id, { t: 'admin', do: 'kick', peer: h.id });
    hub.message(g.id, { t: 'admin', do: 'password', password: 'meins' });
    expect(h.state.dropped).toBe(false);
    expect(h.last('lobby')).toMatchObject({ admin: { password: false } });
  });

  it('Kick: getrennt, darf wiederkommen', () => {
    const { hub, h, g } = setup();
    hub.message(h.id, { t: 'admin', do: 'kick', peer: g.id });
    expect(g.last('removed')).toEqual({ t: 'removed', reason: 'kick' });
    expect(g.state.dropped).toBe(true);
    const again = join(hub, LAN);
    hub.message(again.id, { t: 'hello', name: 'Gast', playerId: 'gast-0001' });
    expect(again.state.dropped).toBe(false);
  });

  it('Bann nach Spielerkennung trifft nicht den ganzen Haushalt, Bann mit Adresse schon; aufheben geht einzeln', () => {
    const { hub, h, g } = setup();
    let saved = 0;
    hub.onBans = (b) => (saved = b.length);
    hub.message(h.id, { t: 'admin', do: 'ban', peer: g.id, address: false });
    expect(saved).toBe(1);
    const back = join(hub, { address: '192.168.1.99', local: false });
    hub.message(back.id, { t: 'hello', name: 'Neuer Name', playerId: 'gast-0001' });
    expect(back.last('removed')).toEqual({ t: 'removed', reason: 'ban' });
    expect(back.state.dropped).toBe(true);
    const sister = join(hub, LAN);
    hub.message(sister.id, { t: 'hello', name: 'Schwester', playerId: 'gast-0002' });
    expect(sister.state.dropped).toBe(false);
    hub.message(h.id, { t: 'admin', do: 'ban', peer: sister.id, address: true });
    expect(join(hub, LAN).last('removed')).toEqual({ t: 'removed', reason: 'ban' });
    const list = h.last('lobby');
    const bans = list?.t === 'lobby' ? list.admin!.bans : [];
    expect(bans.length).toBe(2);
    // Sperrliste überlebt einen Neustart
    const hub2 = new RelayHub();
    hub2.loadBans(JSON.parse(JSON.stringify(hub.bans)));
    expect(join(hub2, LAN).last('removed')).toEqual({ t: 'removed', reason: 'ban' });
    hub2.loadBans('kaputt');
    hub.message(h.id, { t: 'admin', do: 'unban', ban: bans[1].id });
    expect(join(hub, LAN).last('welcome')).toBeTruthy();
  });

  it('Kick während der Mission: die anderen spielen weiter', () => {
    const { hub, h, g } = setup();
    hub.message(h.id, { t: 'start', missionId: 'x' });
    hub.message(h.id, { t: 'input', tick: 0, input });
    hub.message(h.id, { t: 'admin', do: 'kick', peer: g.id });
    expect(h.last('left')).toEqual({ t: 'left', index: 1 });
    expect(h.last('tick')).toEqual({ t: 'tick', tick: 0, inputs: [input, null] });
  });

  it('Missionsbefehle hängen an genau einem Tick und kommen bei allen gleich an', () => {
    const { hub, h, g } = setup();
    hub.message(h.id, { t: 'start', missionId: 'x' });
    hub.message(g.id, { t: 'admin', do: 'mission', command: { k: 'alarm' } }); // kein Admin
    hub.message(h.id, { t: 'admin', do: 'mission', command: { k: 'money', amount: 1e9 } as unknown as AdminMissionCommand });
    hub.message(h.id, { t: 'admin', do: 'mission', command: { k: 'freeze', on: true } });
    for (const tick of [0, 1]) for (const p of [h, g]) hub.message(p.id, { t: 'input', tick, input });
    const ticks = g.inbox.filter((m) => m.t === 'tick');
    expect(ticks).toEqual(h.inbox.filter((m) => m.t === 'tick'));
    expect(ticks[0]).toMatchObject({ admin: [{ k: 'freeze', on: true }] });
    expect(ticks[1]).not.toHaveProperty('admin');
  });
});

describe('Admin-Befehle im Einsatz', () => {
  const session = () => new HeistSession(GREYBOX_MISSION, () => true, undefined, { players: 2, seed: 4 });
  const run = (s: HeistSession, cmds: AdminMissionCommand[], n = 1) => {
    for (const c of cmds) s.queueAdmin(c);
    const events = [];
    for (let i = 0; i < n; i++) events.push(...s.update(1 / 60, [input, input]).events);
    return events;
  };

  it('heilen, Munition, unverwundbar, Tempo', () => {
    const s = session();
    s.operatives[1].state.damage(500);
    s.operatives[0].state.ammo = 0;
    run(s, [{ k: 'heal', slot: 1 }, { k: 'ammo', slot: null }, { k: 'god', slot: 0, on: true }, { k: 'speed', slot: 0, factor: 1.5 }]);
    expect(s.operatives[1].state.health).toBe(100);
    expect(s.operatives[0].state.ammo).toBe(12);
    s.operatives[0].state.damage(80);
    expect(s.operatives[0].state.health).toBe(100);
    expect(s.speedMultiplier()).toBeCloseTo(1.5);
    expect(s.adminUsed).toBe(true);
  });

  it('einfrieren: Wachen stehen still und sehen nichts; auftauen setzt fort', () => {
    const s = session();
    run(s, [{ k: 'freeze', on: true }]);
    const before = JSON.stringify(s.guards.map((g) => [g.pos, g.detection]));
    run(s, [], 120);
    expect(JSON.stringify(s.guards.map((g) => [g.pos, g.detection]))).toBe(before);
    run(s, [{ k: 'freeze', on: false }], 120);
    expect(JSON.stringify(s.guards.map((g) => [g.pos, g.detection]))).not.toBe(before);
  });

  it('Alarm, Polizei weg, Fluchtwagen, Kameras, Strom, Ziel, Türen', () => {
    const s = session();
    expect(run(s, [{ k: 'cameras', on: false }, { k: 'power', on: false }]).some((e) => e.type === 'powerCut')).toBe(true);
    expect(s.cameras.every((c) => c.state === 'off')).toBe(true);
    run(s, [{ k: 'power', on: true }, { k: 'cameras', on: true }]);
    expect(s.powerOn).toBe(true);
    expect(s.cameras.some((c) => c.state === 'off')).toBe(false);
    run(s, [{ k: 'freeze', on: true }, { k: 'alarm' }]);
    expect(s.status).toBe('loud');
    run(s, [{ k: 'getaway' }, { k: 'clearPolice' }, { k: 'supplies' }]);
    expect(s.getawayReady).toBe(true);
    expect(s.police.units.some((u) => u.alive)).toBe(false);
    const obj = GREYBOX_MISSION.objectives[0].id;
    run(s, [{ k: 'objective', id: obj }, { k: 'objective', id: 'erfunden' }]);
    expect(s.completed.has(obj)).toBe(true);
    expect(s.completed.has('erfunden')).toBe(false);
    s.queueAdmin({ k: 'openDoors' });
    const f = s.update(1 / 60, [input, input]);
    expect(f.opened.length).toBeGreaterThan(2);
    expect(s.securedLoot).toBe(0); // nie Geld
  });

  it('Lockstep: zwei Rechner bleiben mit Eingriffen gleich', () => {
    const config: MatchConfig = { missionId: 'x', seed: 4, players: 2, inputDelay: 3, contributions: [] };
    const a = { c: new LockstepClient(0, config), s: session() };
    const b = { c: new LockstepClient(1, config), s: session() };
    b.s.viewIndex = 1;
    const hub = new RelayHub(() => 4);
    const ia = hub.connect((m) => a.c.receive(m), HOME)!;
    const ib = hub.connect((m) => b.c.receive(m), LAN)!;
    hub.message(ia, { t: 'start', missionId: 'x' });
    for (let i = 0; i < 240; i++) {
      if (i === 30) hub.message(ia, { t: 'admin', do: 'mission', command: { k: 'alarm' } });
      if (i === 60) hub.message(ia, { t: 'admin', do: 'mission', command: { k: 'god', slot: null, on: true } });
      if (i === 90) hub.message(ia, { t: 'admin', do: 'mission', command: { k: 'openDoors' } });
      for (const m of a.c.sendInput(input)) hub.message(ia, m);
      for (const m of b.c.sendInput(input)) hub.message(ib, m);
      if (i % 7 !== 0) while (a.c.canStep()) a.c.step(a.s);
      if (i % 11 !== 0) while (b.c.canStep()) b.c.step(b.s);
    }
    while (a.c.canStep()) a.c.step(a.s);
    while (b.c.canStep()) b.c.step(b.s);
    expect(a.c.tick).toBe(b.c.tick);
    expect(a.s.status).toBe('loud');
    expect(stateChecksum(a.s)).toBe(stateChecksum(b.s));
  });

  it('unbrauchbare Befehle fallen weg', () => {
    for (const x of [null, 7, {}, { k: 'heal', slot: 9 }, { k: 'heal' }, { k: 'speed', slot: 0, factor: 50 }, { k: 'god', slot: 0 }, { k: 'objective', id: 5 }]) expect(sanitizeAdminCommand(x)).toBeNull();
    expect(sanitizeAdminCommand({ k: 'alarm', extra: 1 })).toEqual({ k: 'alarm' });
  });
});
