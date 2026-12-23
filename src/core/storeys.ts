import { vec3, type Vec3 } from './math';
import type { Block } from './mission';

/** Gerade Treppe zwischen zwei Stockwerken: Grundfläche x/z, Fuß bei `y0`, oben bei `y1`, steigt in Richtung `dir`. */
export interface StairDef {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  dir: '+x' | '-x' | '+z' | '-z';
}

const STEP = 0.3;

/** Anteil 0 (Fuß) … 1 (oben) an einer Stelle der Treppe. */
export function stairProgress(s: StairDef, x: number, z: number): number {
  const t = s.dir === '+x' ? (x - s.x0) / (s.x1 - s.x0) : s.dir === '-x' ? (s.x1 - x) / (s.x1 - s.x0) : s.dir === '+z' ? (z - s.z0) / (s.z1 - s.z0) : (s.z1 - z) / (s.z1 - s.z0);
  return Math.min(1, Math.max(0, t));
}

export const stairHeight = (s: StairDef, x: number, z: number): number => s.y0 + (s.y1 - s.y0) * stairProgress(s, x, z);

export const onStair = (s: StairDef, x: number, z: number): boolean => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1;

/** Massive Stufen als Blöcke: sperren Sicht und Schüsse, die Navigation kennt sie als Treppe. */
export function stairBlocks(s: StairDef): Block[] {
  const n = Math.round((s.y1 - s.y0) / STEP);
  const alongX = s.dir.endsWith('x');
  const len = alongX ? s.x1 - s.x0 : s.z1 - s.z0;
  const d = len / n;
  return Array.from({ length: n }, (_, i) => {
    const h = ((s.y1 - s.y0) * i) / n + 0.001;
    const at = (s.dir[0] === '+' ? (alongX ? s.x0 : s.z0) + d * (i + 0.5) : (alongX ? s.x1 : s.z1) - d * (i + 0.5));
    return {
      kind: 'prop', stair: true,
      pos: alongX ? vec3(at, s.y0 + h / 2, (s.z0 + s.z1) / 2) : vec3((s.x0 + s.x1) / 2, s.y0 + h / 2, at),
      size: alongX ? vec3(d, h, s.z1 - s.z0) : vec3(s.x1 - s.x0, h, d),
    } satisfies Block;
  });
}

/** Stockwerk (Index in `storeys`), auf dem ein Punkt liegt; Füße, Körpermitte und Augen zählen gleich. */
export function storeyOf(storeys: readonly number[], y: number): number {
  let best = 0;
  for (let i = 0; i < storeys.length; i++) if (storeys[i] <= y + 0.5) best = i;
  return best;
}

/** Fußbodenhöhe unter einem Punkt (auf der Treppe dazwischen). */
export function groundHeight(storeys: readonly number[], stairs: readonly StairDef[], p: Vec3): number {
  for (const s of stairs) if (onStair(s, p.x, p.z) && p.y >= s.y0 - 0.5 && p.y <= s.y1 + 1.4) return stairHeight(s, p.x, p.z);
  return storeys[storeyOf(storeys, p.y)] ?? 0;
}
