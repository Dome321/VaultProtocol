import { DEFAULT_FIT } from '../core/character';
import { NO_PERKS } from '../core/headquarters';
import { plainBuild } from '../core/weapons';
import { describe, expect, it } from 'vitest';
import type { PlayerFrameInput } from '../core/heist';
import { vec3 } from '../core/math';
import { TickCollector, type ServerMessage } from './lockstep';
import { MAX_PLAYERS, RelayHub } from './relayhub';

const input: PlayerFrameInput = { pos: vec3(0, 1, 0), lookDir: vec3(0, 0, 1), stance: 'crouch', moving: false, holdingInteract: false };

function join(hub: RelayHub) {
  const inbox: ServerMessage[] = [];
  const id = hub.connect((m) => inbox.push(m));
  return { id: id!, inbox };
}

describe('Koop-Relay: Lobby und Tick-Verteilung (C57)', () => {
  it('Lobby: Namen, Bereit-Status, Host = Erster', () => {
    const hub = new RelayHub(() => 42);
    const a = join(hub);
    const b = join(hub);
    hub.message(a.id, { t: 'hello', name: 'Dome' });
    hub.message(b.id, { t: 'ready', ready: true });
    const lobby = b.inbox.filter((m) => m.t === 'lobby').at(-1);
    expect(lobby).toEqual({ t: 'lobby', host: 0, you: 1, players: [{ index: 0, name: 'Dome', ready: false }, { index: 1, name: 'Spieler 2', ready: true }] });
  });

  it('nur der Host startet; alle bekommen dieselbe Partie mit eigenem Platz', () => {
    const hub = new RelayHub(() => 42);
    const a = join(hub);
    const b = join(hub);
    hub.message(b.id, { t: 'start', missionId: 'm01-lindenhof' });
    expect(hub.inMatch).toBe(false);
    hub.message(a.id, { t: 'start', missionId: 'm01-lindenhof', difficulty: 'hard' });
    const ma = a.inbox.find((m) => m.t === 'match');
    const mb = b.inbox.find((m) => m.t === 'match');
    expect(ma).toMatchObject({ index: 0, config: { missionId: 'm01-lindenhof', seed: 42, players: 2, difficulty: 'hard' } });
    expect(mb).toMatchObject({ index: 1, config: { seed: 42, players: 2 } });
  });

  it('verteilt Ticks, sobald alle Eingaben da sind; Abgang hinterlässt leeren Platz', () => {
    const hub = new RelayHub(() => 1);
    const a = join(hub);
    const b = join(hub);
    hub.message(a.id, { t: 'start', missionId: 'x' });
    hub.message(a.id, { t: 'input', tick: 0, input });
    expect(a.inbox.some((m) => m.t === 'tick')).toBe(false);
    hub.message(b.id, { t: 'input', tick: 0, input });
    expect(a.inbox.filter((m) => m.t === 'tick')).toEqual([{ t: 'tick', tick: 0, inputs: [input, input] }]);
    hub.message(a.id, { t: 'input', tick: 1, input });
    hub.close(b.id);
    expect(a.inbox).toContainEqual({ t: 'left', index: 1 });
    expect(a.inbox).toContainEqual({ t: 'tick', tick: 1, inputs: [input, null] });
  });

  it('meldet Desync an alle', () => {
    const hub = new RelayHub(() => 1);
    const a = join(hub);
    const b = join(hub);
    hub.message(a.id, { t: 'start', missionId: 'x' });
    hub.message(a.id, { t: 'checksum', tick: 60, sum: 'aaaa' });
    hub.message(b.id, { t: 'checksum', tick: 60, sum: 'bbbb' });
    expect(b.inbox).toContainEqual({ t: 'desync', tick: 60 });
  });

  it(`höchstens ${MAX_PLAYERS} Spieler, kein Beitritt in eine laufende Partie`, () => {
    const hub = new RelayHub();
    const peers = Array.from({ length: MAX_PLAYERS }, () => join(hub));
    const extra: ServerMessage[] = [];
    expect(hub.connect((m) => extra.push(m))).toBeNull();
    expect(extra).toEqual([{ t: 'full', reason: 'crew' }]);
    hub.close(peers[3].id);
    hub.message(peers[0].id, { t: 'start', missionId: 'x' });
    const late: ServerMessage[] = [];
    expect(hub.connect((m) => late.push(m))).toBeNull();
    expect(late).toEqual([{ t: 'full', reason: 'match' }]);
  });

  it('geht der Host, erfährt der Nächste davon und kann starten bzw. beenden', () => {
    const hub = new RelayHub(() => 1);
    const a = join(hub);
    const b = join(hub);
    hub.close(a.id);
    const lobby = b.inbox.filter((m) => m.t === 'lobby').at(-1);
    expect(lobby).toMatchObject({ you: 0 });
    hub.message(b.id, { t: 'start', missionId: 'x' });
    expect(hub.inMatch).toBe(true);
    hub.message(b.id, { t: 'end' });
    expect(hub.inMatch).toBe(false);
  });

  it('sammelt die Ausrüstung je Platz und bereinigt fremde Daten', () => {
    const hub = new RelayHub(() => 1);
    const a = join(hub);
    const b = join(hub);
    hub.message(a.id, { t: 'loadout', contribution: { items: ['drill', 'zipties'], zipties: 4, heat: 2 } });
    hub.message(b.id, { t: 'loadout', contribution: { items: ['emp', 7 as unknown as string], zipties: -3, heat: 99, emp: 1e9 } });
    const lobby = [...b.inbox].reverse().find((x) => x.t === 'lobby');
    expect(lobby?.t === 'lobby' && lobby.players[0].contribution?.items).toEqual(['drill', 'zipties']);
    hub.message(a.id, { t: 'start', missionId: 'x' });
    const m = b.inbox.find((x) => x.t === 'match');
    expect(m?.t === 'match' && m.config.contributions).toEqual([
      { items: ['drill', 'zipties'], zipties: 4, thermite: 0, emp: 0, heat: 2, weapons: [plainBuild('k9')], perks: NO_PERKS, fit: DEFAULT_FIT },
      { items: ['emp'], zipties: 0, thermite: 0, emp: 99, heat: 5, weapons: [plainBuild('k9')], perks: NO_PERKS, fit: DEFAULT_FIT },
    ]);
  });
});

describe('Hauptquartier in der Lobby', () => {
  it('zeigt allen das geprüfte Quartier des Gastgebers und reicht Positionen nur in der Lobby weiter', () => {
    const hub = new RelayHub(() => 1);
    const a = join(hub);
    const b = join(hub);
    hub.message(b.id, { t: 'hq', hq: { id: 'druckerei', layout: { items: [], paint: { wall: 'ziegel', floor: 'beton', roof: 'beton' }, nextUid: 1 } } });
    expect(a.inbox.some((m) => m.t === 'hq')).toBe(false); // nur der Gastgeber bestimmt
    hub.message(a.id, { t: 'hq', hq: { id: 'druckerei', layout: { items: [{ item: 'gibtsnicht', x: 1, z: 1, rot: 0 }], paint: { wall: 'ziegel' } } as never } });
    const c = join(hub);
    for (const p of [b, c]) {
      const m = p.inbox.find((x) => x.t === 'hq');
      expect(m?.t === 'hq' && [m.hq.id, m.hq.layout.items, m.hq.layout.paint.wall]).toEqual(['druckerei', [], 'ziegel']);
    }
    hub.message(b.id, { t: 'pose', x: 1, z: 2, yaw: 0.5 });
    hub.message(b.id, { t: 'pose', x: NaN, z: 2, yaw: 0.5 });
    expect(a.inbox.filter((m) => m.t === 'pose')).toEqual([{ t: 'pose', index: 1, x: 1, z: 2, yaw: 0.5 }]);
    expect(b.inbox.some((m) => m.t === 'pose')).toBe(false);
    hub.message(a.id, { t: 'start', missionId: 'x' });
    hub.message(b.id, { t: 'pose', x: 3, z: 3, yaw: 0 });
    expect(a.inbox.filter((m) => m.t === 'pose')).toHaveLength(1);
  });

  it('Planungstafel: Änderungen kommen bei allen gleich an, Nachzügler bekommen den Stand', () => {
    const hub = new RelayHub(() => 1);
    const a = join(hub);
    const b = join(hub);
    const sign = { do: 'mark', mark: { id: 's1', kind: 'sign', symbol: 'warten', color: 1, x: 3, z: 4 } } as const;
    hub.message(b.id, { t: 'plan', op: sign }); // noch keine Tafel
    hub.message(b.id, { t: 'board', board: { mission: 'm02-konvoi', plans: {} } }); // nur der Gastgeber legt sie hin
    expect(b.inbox.some((m) => m.t === 'board' || m.t === 'plan')).toBe(false);
    hub.message(a.id, { t: 'hello', name: 'Dome' });
    hub.message(a.id, { t: 'board', board: { mission: 'm03-kronberg', plans: {} } });
    hub.message(b.id, { t: 'plan', op: sign });
    hub.message(b.id, { t: 'plan', op: { do: 'mission', mission: 'm05-vandenberg' } });
    hub.message(a.id, { t: 'plan', op: { do: 'note', text: 'Erst die Kameras' } });
    hub.message(b.id, { t: 'plan', op: { do: 'mark', mark: 'kaputt' } as never });
    for (const p of [a, b]) expect(p.inbox.filter((m) => m.t === 'plan').map((m) => m.t === 'plan' && [m.op.do, m.index, m.name])).toEqual([['mark', 1, 'Spieler 2'], ['note', 0, 'Dome']]);
    const c = join(hub);
    expect(c.inbox.find((m) => m.t === 'board')).toMatchObject({ board: { mission: 'm03-kronberg', plans: { 'm03-kronberg': { marks: [{ id: 's1' }], notes: [{ name: 'Dome', text: 'Erst die Kameras' }] } } } });
  });
});

describe('Schutz vor unbrauchbaren Eingaben', () => {
  const ticks = (inbox: ServerMessage[]) => inbox.filter((m) => m.t === 'tick');

  it('verwirft Eingaben mit unmöglichen Werten und übernimmt nur bekannte Felder', () => {
    const hub = new RelayHub(() => 1);
    const a = join(hub);
    hub.message(a.id, { t: 'start', missionId: 'm01-lindenhof' });
    const bad: unknown[] = [null, 5, {}, { ...input, pos: { x: Infinity, y: 0, z: 0 } }, { ...input, lookDir: { x: 'a', y: 0, z: 0 } }, { ...input, stance: 'fliegen' }];
    for (const b of bad) hub.message(a.id, { t: 'input', tick: 0, input: b as PlayerFrameInput });
    expect(ticks(a.inbox)).toHaveLength(0);
    hub.message(a.id, { t: 'input', tick: 0, input: { ...input, firing: true, switchWeapon: 99, moveX: 1e308 } as PlayerFrameInput });
    expect(ticks(a.inbox)).toEqual([{ t: 'tick', tick: 0, inputs: [{ ...input, firing: true }] }]);
  });

  it('sammelt keine Eingaben für die ferne Zukunft', () => {
    const c = new TickCollector(2);
    for (const t of [1e9, NaN, 1.5]) expect(c.add(0, t, input)).toEqual([]);
    expect((c as unknown as { pending: Map<number, unknown> }).pending.size).toBe(0);
  });
});
