import type { Vec3 } from '../core/math';
import type { MissionDefinition } from '../core/mission';
import { groundHeight, onStair, storeyOf, type StairDef } from '../core/storeys';

let storeys: readonly number[] = [0];
let stairs: readonly StairDef[] = [];

/** Merkt sich die Stockwerke der laufenden Karte; Figuren, Ringe und Kegel fragen hier nach ihrer Bodenhöhe. */
export function setGround(mission: Pick<MissionDefinition, 'storeys' | 'stairs'>): void {
  storeys = mission.storeys ?? [0];
  stairs = mission.stairs ?? [];
}

/** Höhe des Bodens unter einem Punkt (0 auf eingeschossigen Karten). */
export const groundAt = (p: Vec3): number => (storeys.length < 2 ? 0 : groundHeight(storeys, stairs, p));

export const floorOf = (y: number): number => storeys[storeyOf(storeys, y)] ?? 0;

/** Stockwerke, die man von hier aus sehen kann: das eigene und in der Nähe einer Treppe auch das andere Ende. */
export function storeysInView(p: Vec3): Set<number> {
  const own = storeyOf(storeys, p.y);
  const out = new Set([own]);
  for (const s of stairs) {
    const near = onStair({ ...s, x0: s.x0 - 3, x1: s.x1 + 3, z0: s.z0 - 1.2, z1: s.z1 + 1.2 }, p.x, p.z);
    const a = storeyOf(storeys, s.y0 + 0.1);
    const b = storeyOf(storeys, s.y1 + 0.1);
    if (near && (own === a || own === b)) out.add(a).add(b);
  }
  return out;
}
