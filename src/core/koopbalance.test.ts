import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import { KONVOI_MISSION } from '../levels/konvoi';
import { KRONBERG_MISSION } from '../levels/kronberg';
import { SEKTOR4_MISSION } from '../levels/sektor4';
import { VANDENBERG_MISSION } from '../levels/vandenberg';
import { COLDVAULT_MISSION } from '../levels/coldvault';
import { MIRAGE_MISSION } from '../levels/mirage';
import { BELVEDERE_MISSION } from '../levels/belvedere';
import { MUENZAMT_MISSION } from '../levels/muenzamt';
import { RESERVE_MISSION } from '../levels/reserve';
import { HeistSession, type PlayerFrameInput } from './heist';
import { extraGuardSpawns, koopBalance, scalePolice } from './koopbalance';
import { vec3 } from './math';
import { operativeStart } from './operative';
import { NavGrid } from './navgrid';
import { DEFAULT_POLICE, PoliceDirector, type PoliceEvent } from './police';
import { Rng } from './math';

const MISSIONS = [GREYBOX_MISSION, KONVOI_MISSION, KRONBERG_MISSION, SEKTOR4_MISSION, VANDENBERG_MISSION,
  COLDVAULT_MISSION, MIRAGE_MISSION, BELVEDERE_MISSION, MUENZAMT_MISSION, RESERVE_MISSION];
const noLos = () => false;

describe('Koop-Balance (C62)', () => {
  it('ein Spieler: alles neutral', () => {
    const b = koopBalance(1);
    expect(b).toEqual({ extraGuards: 0, detection: 1, pagersBonus: 0, policeEarlier: 0, extraPoliceUnits: 0, waveInterval: 1 });
    expect(scalePolice(DEFAULT_POLICE, b)).toBe(DEFAULT_POLICE);
    const solo = new HeistSession(GREYBOX_MISSION, noLos, undefined, { seed: 1 });
    expect(solo.guards.length).toBe(GREYBOX_MISSION.guards.filter((g) => !g.spawnOn).length);
  });

  it('skaliert mit der Crew: Wachen, Wachsamkeit, Pager, Polizei', () => {
    const b4 = koopBalance(4);
    expect(b4.extraGuards).toBe(3);
    expect(b4.pagersBonus).toBe(1);
    const p = scalePolice(DEFAULT_POLICE, b4);
    expect(p.arrival).toBe(DEFAULT_POLICE.arrival - 9);
    expect(p.maxUnits).toBe(DEFAULT_POLICE.maxUnits + 6);
    expect(p.waveInterval).toBeLessThan(DEFAULT_POLICE.waveInterval);
    expect(koopBalance(9)).toEqual(b4); // gedeckelt

    const solo = new HeistSession(GREYBOX_MISSION, noLos, undefined, { seed: 1 });
    const duo = new HeistSession(GREYBOX_MISSION, noLos, undefined, { seed: 1, players: 2 });
    expect(duo.guards.length).toBe(solo.guards.length + 1);
    const rate = (x: HeistSession) => (x as unknown as { guardCfg: { vision: { baseRate: number } } }).guardCfg.vision.baseRate;
    expect(rate(duo)).toBeCloseTo(rate(solo) * 1.1);
    expect(duo.police.cfg.arrival).toBe(solo.police.cfg.arrival - 3);
    const trio = new HeistSession(GREYBOX_MISSION, noLos, undefined, { seed: 1, players: 3 });
    expect(trio.maxPagers).toBe(solo.maxPagers + 1);
  });

  it('Extra-Wachen: Gegenrichtung, versetzter Start, keine Ausweise, eindeutige Ids', () => {
    const base = [
      { id: 'A', pos: vec3(0, 0, 0), waypoints: [vec3(0, 0, 0), vec3(5, 0, 0), vec3(5, 0, 5), vec3(0, 0, 5)], badge: 'keycard' },
      { id: 'B', pos: vec3(9, 0, 9), waypoints: [vec3(9, 0, 9)] },
      { id: 'C', pos: vec3(1, 0, 1), waypoints: [vec3(1, 0, 1), vec3(1, 0, 8)], spawnOn: 'convoyStopped' as const },
    ];
    const extra = extraGuardSpawns(base, 2);
    expect(extra.map((g) => g.id)).toEqual(['A-koop1', 'A-koop2']);
    expect(extra[0].waypoints).toEqual([vec3(5, 0, 0), vec3(0, 0, 0), vec3(0, 0, 5), vec3(5, 0, 5)]);
    expect(extra[0].pos).toEqual(extra[0].waypoints[0]);
    expect('badge' in extra[0]).toBe(false);
    expect(extraGuardSpawns([base[1]], 3)).toEqual([]);
  });

  it.each(MISSIONS.map((m) => [m.id, m] as const))('%s mit 4 Spielern: Extra-Wachen begehbar, Ids eindeutig, Lauf deterministisch', (_, mission) => {
    const make = () => new HeistSession(mission, noLos, undefined, { seed: 7, players: 4 });
    const a = make();
    const b = make();
    const ids = a.guards.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of a.guards.filter((x) => x.id.includes('-koop'))) expect(a.nav.isWalkable(g.pos)).toBe(true);
    const inputs: PlayerFrameInput[] = [0, 1, 2, 3].map((i) => ({
      pos: operativeStart(mission.playerStart, i), lookDir: vec3(0, 0, 1), stance: 'crouch', moving: false, holdingInteract: false,
    }));
    for (let t = 0; t < 600; t++) {
      a.update(1 / 60, inputs);
      b.update(1 / 60, inputs);
    }
    expect(a.guards.map((g) => [g.pos.x, g.pos.z, g.state])).toEqual(b.guards.map((g) => [g.pos.x, g.pos.z, g.state]));
  });

  it('Polizei zielt auf den sichtbaren Spieler, nicht stur auf Spieler 1', () => {
    const M = GREYBOX_MISSION;
    const nav = NavGrid.fromMission(M);
    const police = new PoliceDirector(M.police!.entries, (a, b) => nav.findPath(a, b));
    const e = M.police!.entries[0];
    police.start(vec3(e.x, 0, e.z));
    const far = vec3(500, 1, 500);
    const near = vec3(e.x + 2, 1, e.z);
    const events: PoliceEvent[] = [];
    const rng = new Rng(3);
    for (let t = 0; t < 60 && !events.some((x) => x.type === 'playerHit'); t += 0.1) {
      events.push(...police.update({
        dt: 0.1, playerPos: far, playerStance: 'stand', playerMoving: false,
        targets: [{ pos: far, stance: 'stand', moving: false }, { pos: near, stance: 'stand', moving: false }],
        los: () => true, nav, rng, hostages: 0, civiliansKilled: 0,
      }));
    }
    const hits = events.filter((x) => x.type === 'playerHit');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.type === 'playerHit' && h.target === 1)).toBe(true);
  });
});

