import type { Annex } from '../core/annex';
import { glass, withOpenings, type Opening } from '../core/facade';
import { vec3 } from '../core/math';
import type { Block } from '../core/mission';
import { stairBlocks, type StairDef } from '../core/storeys';

/** Bausteine für Missionen: Wände auf Raumhöhe, Möbel mit Modell, unsichtbare Ränder. */
export function wallKit(H: number, T = 0.3) {
  const wall = (x1: number, z1: number, x2: number, z2: number): Block => ({
    pos: vec3((x1 + x2) / 2, H / 2, (z1 + z2) / 2),
    size: vec3(Math.max(Math.abs(x2 - x1), T), H, Math.max(Math.abs(z2 - z1), T)),
    kind: 'wall',
  });
  return {
    wall,
    /** Bodenplatte eines Raums mit eigenem Belag. */
    floor: (x1: number, z1: number, x2: number, z2: number, surface: Block['surface']): Block => ({ pos: vec3((x1 + x2) / 2, -0.1, (z1 + z2) / 2), size: vec3(x2 - x1, 0.2, z2 - z1), kind: 'floor', surface }),
    /** Unsichtbarer Rand der begehbaren Straße. */
    edge: (name: string, x1: number, z1: number, x2: number, z2: number): Block => ({ ...wall(x1, z1, x2, z2), id: `roadBoundary${name}`, look: 'open', opaque: false }),
    /** Verschlossene Tür in einer Wand entlang x (`along: 'x'`) oder z. */
    door: (id: string, x: number, z: number, along: 'x' | 'z', width = 1.5, surface?: Block['surface']): Block => ({
      ...(surface ? { surface } : {}),
      id, pos: vec3(x, H / 2, z), size: along === 'x' ? vec3(width, H, 0.15) : vec3(0.15, H, width), kind: 'door',
    }),
  };
}

/** Möbelstück auf dem Boden: Mitte x/z, Maße b × h × t, Modell aus `shopModels.ts`. */
export const sign = (text: string, x: number, y: number, z: number, w: number): Block => ({ pos: vec3(x, y, z), size: vec3(w, 0.8, 0.3), kind: 'prop', model: 'schild', text, face: 's' });

export const item = (model: string, x: number, z: number, w: number, h: number, d: number, extra: Partial<Block> = {}): Block => ({
  pos: vec3(x, h / 2, z), size: vec3(w, h, d), kind: 'prop', model, ...extra,
});

type Surface = NonNullable<Block['surface']>;
export interface StairwellSpec {
  /** Südwestecke; das Treppenhaus reicht 5,8 m nach Norden. */
  x: number;
  z: number;
  /** Bodenhöhen von Ober- und Kellergeschoss. */
  up?: number;
  down?: number;
  /** Oberkante der Hauswand im Süden; darüber schließt das Treppenhaus die Wand bis zum Obergeschoss. */
  house: number;
  /** Durchgänge in der Südwand je Geschoss (x von … bis) oder eine Tür. */
  upGap?: Opening;
  downGap?: Opening;
  surface: Surface;
  /** Beläge und Zutritt für Gäste (Social Stealth) in Erd- und Obergeschoss. */
  access?: 'public' | 'staff';
}

const CORRIDOR = 3.4;
const LANE = 2.4;
const LANDING = 2.2;
const RUN_PER_M = 1.86;

/**
 * Treppenhaus an der Nordseite: vorn der Flur, dahinter links die Kellertreppe, rechts die Treppe nach oben.
 *
 *   ┌───────┬──────────────┬──────┬──────────────┬───────┐ z + 5,8
 *   │ unten │ ▒▒ Keller ▒▒ │Podest│ ▒▒  oben  ▒▒ │ oben  │
 *   ├───────┴──────────────┘      └──────────────┴───────┤ z + 3,4
 *   │ Flur (jedes Geschoss)                              │
 *   └────────────────────── Gebäude ─────────────────────┘ z
 */
export function stairwell(o: StairwellSpec): Annex & { width: number; blocks: Block[]; stairs: StairDef[] } {
  const zl = o.z + CORRIDOR;
  const zn = zl + LANE;
  const x0 = o.x;
  const d0 = x0 + (o.down === undefined ? 0 : LANDING);
  const p0 = d0 + (o.down === undefined ? 0 : -o.down * RUN_PER_M);
  const p1 = p0 + 2;
  const u1 = p1 + (o.up === undefined ? 0 : o.up * RUN_PER_M);
  const x1 = u1 + (o.up === undefined ? 0 : LANDING);
  const T = 0.3;
  const wall = (ax: number, az: number, bx: number, bz: number, y0: number, y1: number): Block => ({
    kind: 'wall', pos: vec3((ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2), size: vec3(Math.max(bx - ax, T), y1 - y0, Math.max(bz - az, T)),
  });
  const floor = (ax: number, az: number, bx: number, bz: number, y: number): Block => ({ kind: 'floor', surface: o.surface, pos: vec3((ax + bx) / 2, y - 0.1, (az + bz) / 2), size: vec3(bx - ax, 0.2, bz - az) });
  const gap = (w: Block, g?: Opening): Block[] => (g ? withOpenings(w, g).filter((b) => b.kind === 'door' || b.look !== 'open') : [w]);
  const lintel = (ax: number, bx: number, y: number, top: number): Block => ({ kind: 'wall', pos: vec3((ax + bx) / 2, (y + 3.6 + top) / 2, zl), size: vec3(bx - ax, top - y - 3.6, T) });
  const blocks: Block[] = [];
  const stairs: StairDef[] = [];
  const lightZones: NonNullable<Annex['lightZones']> = [];
  const socialZones: NonNullable<Annex['socialZones']> = [];
  const light = (ax: number, az: number, bx: number, bz: number, y: number, level: number) => lightZones.push({ pos: vec3((ax + bx) / 2, y + 1.5, (az + bz) / 2), size: vec3(bx - ax, 4, bz - az), level });
  // Erdgeschoss
  const h0 = o.up === undefined ? 3.6 : o.up - 0.01;
  blocks.push(floor(x0, o.z, x1, zl, 0), floor(p0, zl, x1, zn, 0), ...(o.down === undefined ? [] : [floor(x0, zl, d0, zn, 0)]));
  blocks.push(wall(x0, o.z, x0, zn, 0, h0), wall(x1, o.z, x1, zn, 0, h0), ...withOpenings(wall(x0, zn, x1, zn, 0, h0), glass(p0 + 0.2, p1 - 0.2)));
  if (p0 > x0) blocks.push(wall(x0, zl, p0, zl, 0, h0));
  if (x1 > p1) blocks.push(wall(p1, zl, x1, zl, 0, h0));
  if (h0 > 3.7) blocks.push(lintel(p0, p1, 0, h0));
  if (h0 > o.house + 0.05) blocks.push(wall(x0, o.z, x1, o.z, o.house, h0));
  light(x0, o.z, x1, zl, 0, 0.7);
  if (o.access) socialZones.push({ pos: vec3((x0 + x1) / 2, 0, (o.z + zn) / 2), size: vec3(x1 - x0, 4, zn - o.z), access: o.access });
  if (o.up !== undefined) {
    const y = o.up;
    const top = y + 3.6;
    stairs.push({ x0: p1, x1: u1, z0: zl + T / 2, z1: zn - T / 2, y0: 0, y1: y, dir: '+x' });
    blocks.push(floor(x0, o.z, x1, zl, y), floor(u1, zl, x1, zn, y), floor(x0, zl, p1, zn, y));
    blocks.push(wall(x0, o.z, x0, zn, y, top), wall(x1, o.z, x1, zn, y, top), ...withOpenings(wall(x0, zn, x1, zn, y, top), glass(p1 + 0.6, u1 - 0.6)), wall(x0, zl, u1, zl, y, top), wall(p1, zl, p1, zn, y, top));
    blocks.push(...gap(wall(x0, o.z, x1, o.z, y, top), o.upGap));
    light(x0, o.z, x1, zl, y, 0.7);
    if (o.access) socialZones.push({ pos: vec3((x0 + x1) / 2, y, (o.z + zn) / 2), size: vec3(x1 - x0, 4, zn - o.z), access: o.access });
  }
  if (o.down !== undefined) {
    const y = o.down;
    const top = -0.01;
    stairs.push({ x0: d0, x1: p0, z0: zl + T / 2, z1: zn - T / 2, y0: y, y1: 0, dir: '+x' });
    blocks.push(floor(x0, o.z, x1, zl, y), floor(x0, zl, p0, zn, y));
    blocks.push(wall(x0, o.z, x0, zn, y, top), wall(x1, o.z, x1, zl, y, top), wall(x0, zn, p0, zn, y, top), wall(d0, zl, x1, zl, y, top), lintel(x0, d0, y, top));
    blocks.push(...gap(wall(x0, o.z, x1, o.z, y, -0.21), o.downGap));
    light(x0, o.z, x1, zl, y, 0.45);
  }
  for (const s of stairs) blocks.push(...stairBlocks(s));
  return { blocks, stairs, lightZones, socialZones, width: x1 - x0 };
}
