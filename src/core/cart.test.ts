import { describe, expect, it } from 'vitest';
import { DEPOT_MISSION } from '../levels/depot';
import { ELEKTROMARKT_MISSION } from '../levels/elektromarkt';
import { HOTEL_MISSION } from '../levels/hotel';
import { MUENZAMT_MISSION } from '../levels/muenzamt';
import { RESERVE_MISSION } from '../levels/reserve';
import { STADTBANK_MISSION } from '../levels/stadtbank';
import { SUPERMARKT_MISSION } from '../levels/supermarkt';
import { CART_KINDS, CART_REACH, cartFits, MISSION_CARTS } from './cart';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { distanceXZ, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;
const MAPS = [SUPERMARKT_MISSION, ELEKTROMARKT_MISSION, STADTBANK_MISSION, DEPOT_MISSION, HOTEL_MISSION, MUENZAMT_MISSION, RESERVE_MISSION];

const input = (pos: Vec3, dir: Vec3, over: Partial<PlayerFrameInput> = {}): PlayerFrameInput => ({ pos, lookDir: dir, stance: 'stand', moving: false, holdingInteract: false, ...over });

/** Halle 20 × 20 mit Trennwand bei z = 0 und einer 1,2 m breiten Tür bei x = 0. */
function hall(extra: Partial<MissionDefinition> = {}): MissionDefinition {
  return {
    id: 'halle', name: 'Halle', briefing: '', playerStart: vec3(0, 1, 8), interactables: [], guards: [], lightZones: [], objectives: [],
    extraction: { pos: vec3(0, 0, -8), radius: 1.5 },
    blocks: [
      { pos: vec3(0, -0.1, 0), size: vec3(20, 0.2, 20), kind: 'floor' },
      { pos: vec3(-5.3, 1.5, 0), size: vec3(9.4, 3, 0.3), kind: 'wall' },
      { pos: vec3(5.3, 1.5, 0), size: vec3(9.4, 3, 0.3), kind: 'wall' },
      { id: 'tor', pos: vec3(0, 1.5, 0), size: vec3(1.2, 3, 0.2), kind: 'door' },
    ],
    carts: [{ kind: 'roll', x: 0, z: 5 }], ...extra,
  } as unknown as MissionDefinition;
}

/** Läuft geradeaus, soweit der Wagen mitkommt, wie die Spielersteuerung es tut. */
function walk(s: HeistSession, i: number, from: Vec3, dir: Vec3, meters: number, others: PlayerFrameInput[] = [], over: Partial<PlayerFrameInput> = {}) {
  const p = { ...from };
  const events: HeistEvent[] = [];
  for (let d = 0; d < meters; d += 2 * DT) {
    const n = vec3(p.x + dir.x * 2 * DT, p.y, p.z + dir.z * 2 * DT);
    if (s.cartFollows(i, n.x, n.z)) Object.assign(p, n);
    const me = input({ ...p }, dir, { moving: true, ...over });
    events.push(...s.update(DT, others.length ? (i === 0 ? [me, ...others] : [others[0], me]) as never : me).events);
  }
  return { p, events };
}

const north = vec3(0, 0, -1);
const hold = (s: HeistSession, pos: Vec3, dir: Vec3, t = 0.6) => {
  for (let k = 0; k < t; k += DT) s.update(DT, input(pos, dir, { holdingInteract: k < t - 0.1 }));
};

describe('Transportwagen auf den Karten', () => {
  it('stehen frei auf ebenem Boden', () => {
    expect(Object.keys(MISSION_CARTS).sort()).toEqual(MAPS.map((m) => m.id).sort());
    for (const m of MAPS) {
      const s = new HeistSession(m, () => true);
      expect(s.carts.length, m.id).toBe(MISSION_CARTS[m.id].length);
      for (const c of s.carts) expect(cartFits(s.nav, c.pos, c.yaw), `${m.id} ${c.id}`).toBe(true);
    }
  });
  it('der Klappwagen steht nur mit gekaufter Ausrüstung am Start', () => {
    expect(new HeistSession(hall({ carts: [] }), () => true).carts.length).toBe(0);
    const s = new HeistSession(hall({ carts: [] }), () => true, undefined, { loadout: ['faltwagen'] } as never);
    expect(s.carts.map((c) => c.kind)).toEqual(['folding']);
  });
});

describe('Wagen schieben', () => {
  const grabbed = (extra: Partial<MissionDefinition> = {}, players = 1) => {
    const s = new HeistSession(hall(extra), () => true, undefined, { players } as never);
    hold(s, vec3(0, 1, 6.3), north);
    expect(s.carts[0].by).toBe(0);
    return s;
  };
  it('kommt nicht durch die geschlossene Tür, durch die offene schon', () => {
    const s = grabbed();
    let r = walk(s, 0, vec3(0, 1, 6.3), north, 9);
    expect(s.carts[0].pos.z).toBeGreaterThan(0.4);
    s.nav.open('tor');
    r = walk(s, 0, r.p, north, 4);
    expect(s.carts[0].pos.z).toBeLessThan(-1);
    expect(distanceXZ(s.carts[0].pos, r.p)).toBeCloseTo(CART_REACH, 1);
  });
  it('steckt nie in einer Wand, auch beim Drehen an der Wand', () => {
    const s = grabbed();
    let p = vec3(0, 1, 6.3);
    for (let k = 0; k < 24; k++) {
      const a = k * 0.9;
      p = walk(s, 0, p, vec3(Math.sin(a), 0, Math.cos(a)), 1.4).p;
      if (s.carts[0].by === null) break;
      expect(cartFits(s.nav, s.carts[0].pos, s.carts[0].yaw)).toBe(true);
    }
  });
  it('G und Waffenwahl lassen los, Schießen geht beim Schieben nicht', () => {
    for (const over of [{ dropBag: true }, { switchWeapon: 0 }] as Partial<PlayerFrameInput>[]) {
      const s = grabbed();
      const ammo = s.player.ammo;
      for (let k = 0; k < 30; k++) s.update(DT, input(vec3(0, 1, 6.3), north, { firing: true }));
      expect(s.player.ammo).toBe(ammo);
      s.update(DT, input(vec3(0, 1, 6.3), north, over));
      expect(s.carts[0].by).toBeNull();
    }
  });
  it('schnelles Schieben hört eine Wache, schleichendes nicht', () => {
    const run = (stance: 'crouch' | 'sprint') => {
      const s = grabbed({ guards: [{ id: 'W', pos: vec3(8, 0, 8), waypoints: [vec3(8, 0, 8)], yaw: 0 }] } as never);
      s.nav.open('tor');
      walk(s, 0, vec3(0, 1, 6.3), north, 3, [], { stance });
      return s.guards[0].state;
    };
    expect(run('crouch')).toBe('patrol');
    expect(run('sprint')).not.toBe('patrol');
  });
  it('lädt Beute auf, ist dann voll und lädt am Fluchtpunkt alles aus', () => {
    const s = grabbed();
    s.update(DT, input(vec3(0, 1, 6.3), north, { dropBag: true }));
    const at = vec3(s.carts[0].pos.x, 1, s.carts[0].pos.z + 1.1);
    for (let n = 0; n < CART_KINDS.roll.room + 1; n++) {
      s.carried = { id: `b${n}`, kind: 'cash', value: 100, pos: vec3(0, 0, 0) };
      hold(s, at, north, 0.8);
    }
    expect(s.carts[0].bags.length).toBe(CART_KINDS.roll.room);
    expect(s.carried).not.toBeNull();
    s.carried = null;
    hold(s, at, north);
    s.nav.open('tor');
    const { events } = walk(s, 0, at, north, 17);
    expect(s.carts[0].bags.length).toBe(0);
    expect(events.filter((e) => e.type === 'bagSecured').length).toBe(CART_KINDS.roll.room);
    expect(s.securedLoot).toBe(400);
  });
  it('Koop: einer schiebt, der andere kann ihn nicht wegnehmen und lädt nach dem Loslassen mit auf', () => {
    const s = new HeistSession(hall(), () => true, undefined, { players: 2 } as never);
    const a = (over = {}) => input(vec3(0, 1, 6.3), north, over);
    const b = (over = {}) => input(vec3(1.2, 1, 4.6), vec3(-1, 0, 0.3), over);
    for (let k = 0; k < 30; k++) s.update(DT, [a({ holdingInteract: k < 25 }), b()] as never);
    expect(s.carts[0].by).toBe(0);
    for (let k = 0; k < 30; k++) s.update(DT, [a(), b({ holdingInteract: k < 25 })] as never);
    expect(s.carts[0].by).toBe(0);
    s.update(DT, [a({ dropBag: true }), b()] as never);
    s.operatives[1].carried = { id: 'x', kind: 'gold', value: 5, pos: vec3(0, 0, 0) };
    for (let k = 0; k < 40; k++) s.update(DT, [a(), b({ holdingInteract: k > 2 && k < 36 })] as never);
    expect(s.carts[0].bags.map((x) => x.id)).toEqual(['x']);
  });
});
