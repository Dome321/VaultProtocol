import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import { HOTEL_MISSION } from '../levels/hotel';
import { MIRAGE_MISSION } from '../levels/mirage';
import { PFANDHAUS_MISSION } from '../levels/pfandhaus';
import { RESERVE_MISSION } from '../levels/reserve';
import { TANKSTELLE_MISSION } from '../levels/tankstelle';
import { Civilian, DEFAULT_CIVILIAN, RESTLESS_SECONDS, type CivilianSenses } from './civilian';
import { HeistSession } from './heist';
import { distanceXZ, Rng, vec3, type Vec3 } from './math';
import type { Block } from './mission';
import { NavGrid } from './navgrid';
import { PoliceDirector, type PoliceContext } from './police';

const DT = 1 / 60;

/** Trifft die Strecke einen massiven Block? */
function hitsBlock(blocks: readonly Block[], a: Vec3, b: Vec3): boolean {
  return blocks.some((k) => {
    let t0 = 0;
    let t1 = 1;
    for (const ax of ['x', 'y', 'z'] as const) {
      const lo = k.pos[ax] - k.size[ax] / 2;
      const hi = k.pos[ax] + k.size[ax] / 2;
      const d = b[ax] - a[ax];
      if (Math.abs(d) < 1e-9) {
        if (a[ax] < lo || a[ax] > hi) return false;
        continue;
      }
      const [u, v] = [(lo - a[ax]) / d, (hi - a[ax]) / d];
      t0 = Math.max(t0, Math.min(u, v));
      t1 = Math.min(t1, Math.max(u, v));
    }
    return t0 < t1;
  });
}

describe('Polizei auf echten Karten', () => {
  // eng und schnell, mittel, groß mit Etagen
  for (const m of [PFANDHAUS_MISSION, TANKSTELLE_MISSION, GREYBOX_MISSION, MIRAGE_MISSION, RESERVE_MISSION, HOTEL_MISSION]) {
    it(`${m.id}: läuft nur auf Wegen, schießt nie durch Wände, bleibt nicht hängen`, () => {
      const opened = new Set<string>();
      const solid = () => m.blocks.filter((b) => b.kind !== 'floor' && !b.spawnOn && !b.stair && !(b.id && opened.has(b.id)));
      const los = (a: Vec3, b: Vec3) => !hitsBlock(solid().filter((k) => k.opaque !== false), a, b);
      const s = new HeistSession(m, los, undefined, { seed: 3 });
      (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Test');
      const player = vec3(m.playerStart.x, 1, m.playerStart.z);
      const last = new Map<string, Vec3>();
      const calls = new Set<string>();
      let through = 0;
      let off = 0;
      let jumps = 0;
      const still = new Map<string, number>();
      let worst = 0;
      for (let t = 0; t < 150; t += DT) {
        s.player.health = 100;
        const f = s.update(DT, { pos: player, lookDir: vec3(0, 0, 1), stance: 'stand', moving: false } as never);
        for (const d of f.opened) opened.add(d);
        for (const e of f.events) {
          if (e.type === 'policeCall') calls.add(e.call);
          if (e.type === 'shot' && e.by !== 'player' && e.hit && hitsBlock(solid().filter((k) => k.opaque !== false), e.from, e.to)) through++;
        }
        for (const u of s.police.units) {
          if (!u.alive || u.approach.length) continue;
          const p = last.get(u.id);
          if (p && distanceXZ(p, u.pos) > 0.3) jumps++;
          if (!s.nav.isWalkable(u.pos) && p && distanceXZ(p, u.pos) > 0.001) off++;
          // „Tritt auf der Stelle“: will laufen, bewegt sich aber nicht
          const idle = p && u.state === 'advance' && distanceXZ(p, u.pos) < 0.001 ? (still.get(u.id) ?? 0) + DT : 0;
          still.set(u.id, idle);
          worst = Math.max(worst, idle);
          last.set(u.id, { ...u.pos });
        }
      }
      expect(s.police.units.length).toBeGreaterThan(0);
      expect({ through, jumps, off: off > 30, hang: worst > 3 }).toEqual({ through: 0, jumps: 0, off: false, hang: false });
      expect(calls.size).toBeGreaterThan(0);
    }, 60000);
  }
});

function field(bystanders: PoliceContext['bystanders']) {
  const nav = NavGrid.fromMission({ blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 40), kind: 'floor' }] } as never);
  const d = new PoliceDirector([vec3(0, 0, 14)], (a, b) => nav.findPath(a, b), { ...new PoliceDirector([], () => null).cfg, arrival: 0, perimeterAt: 999, assaultAt: 999 });
  d.start(vec3(0, 1, 0));
  const ctx: PoliceContext = { dt: DT, playerPos: vec3(0, 1.6, 0), playerStance: 'stand', playerMoving: false, los: () => true, nav, rng: new Rng(4), hostages: 0, civiliansKilled: 0, bystanders };
  return { d, ctx };
}

describe('Schusslinie und Zurufe', () => {
  it('schießt nicht, solange eine Geisel davor steht', () => {
    const { d, ctx } = field([]);
    d.update(ctx);
    const u = d.units[0];
    d.units.splice(1);
    let shots = 0;
    const calls = new Set<string>();
    for (let t = 0; t < 6; t += DT) {
      // Die Geisel steht immer genau zwischen Einheit und Täter
      ctx.bystanders = [{ pos: vec3(u.pos.x / 2, 0, u.pos.z / 2), tied: true }];
      for (const e of d.update(ctx)) {
        if (e.type === 'shot') shots++;
        if (e.type === 'policeCall') calls.add(e.call);
      }
    }
    expect(shots).toBe(0);
    expect(calls.has('holdFire')).toBe(true);
    ctx.bystanders = [];
    for (let t = 0; t < 4; t += DT) for (const e of d.update(ctx)) if (e.type === 'shot') shots++;
    expect(shots).toBeGreaterThan(0);
  });

  it('ruft nicht durcheinander', () => {
    const { d, ctx } = field([]);
    let last = -9;
    for (let t = 0; t < 40; t += DT) for (const e of d.update(ctx)) if (e.type === 'policeCall') {
      expect(t - last).toBeGreaterThan(1);
      last = t;
    }
    expect(last).toBeGreaterThan(-9);
  });
});

describe('Bedrohte Zivilisten', () => {
  const senses = (over: Partial<CivilianSenses>): CivilianSenses => ({
    playerPos: vec3(6, 1.6, 0), playerStance: 'stand', playerLookDir: vec3(1, 0, 0), lightLevel: 1, hasLineOfSight: true, loud: false, shout: false,
    gunshotAt: null, alarmButtons: [vec3(-5, 0, 0)], exit: vec3(0, 0, 20), ...over,
  });
  const make = () => {
    const c = new Civilian('Kundin', vec3(0, 0, 0), [], 0, (_a, b) => [b]);
    c.update(DT, senses({ shout: true, playerPos: vec3(1.5, 1.6, 0) }));
    return c;
  };
  it('bleiben liegen, solange jemand in Sicht ist, auch wenn der wegschaut', () => {
    const c = make();
    for (let t = 0; t < 180; t += DT) c.update(DT, senses({}));
    expect(c.state).toBe('cowering');
    expect(c.restless).toBe(false);
  });
  it('werden unbewacht erst unruhig, dann laufen sie; Zurückkommen beruhigt sie wieder', () => {
    const away = senses({ playerPos: vec3(30, 1.6, 0), hasLineOfSight: false });
    const c = make();
    const events: string[] = [];
    for (let t = 0; t < DEFAULT_CIVILIAN.cowerTime - RESTLESS_SECONDS + 1; t += DT) events.push(...c.update(DT, away).map((e) => e.type));
    expect(c.restless).toBe(true);
    expect(events).toEqual(['civilianRestless']);
    c.update(DT, senses({}));
    expect(c.restless).toBe(false);
    for (let t = 0; t < DEFAULT_CIVILIAN.cowerTime + 0.5; t += DT) c.update(DT, away);
    expect(c.state).toBe('toAlarm');
  });
});
