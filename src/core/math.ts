/** Minimal-Vektor-Mathe für die Spiellogik (unabhängig von Three.js, damit testbar). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

export const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });

export const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

export const scale = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });

export const length = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);

export const distance = (a: Vec3, b: Vec3): number => length(sub(a, b));

/** Ab diesem Höhenunterschied liegt eine Geschossdecke dazwischen. */
const STOREY_GAP = 3.4;
/** So viele Meter zählt eine Geschossdecke für Reichweiten und Geräusche. */
const STOREY_COST = 14;

/** Distanz in der Bodenebene (x/z). Punkte auf verschiedenen Stockwerken gelten als weit auseinander. */
export const distanceXZ = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z) + (Math.abs(a.y - b.y) > STOREY_GAP ? STOREY_COST : 0);

export const normalizeXZ = (a: Vec3): Vec3 => {
  const len = Math.hypot(a.x, a.z);
  return len < 1e-9 ? vec3(0, 0, 0) : vec3(a.x / len, 0, a.z / len);
};

export const normalize = (a: Vec3): Vec3 => {
  const len = length(a);
  return len < 1e-9 ? vec3(0, 0, 0) : scale(a, 1 / len);
};

export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;

/** Winkel (Radiant) zwischen zwei Richtungen in der Bodenebene. */
export const angleXZ = (a: Vec3, b: Vec3): number => {
  const na = normalizeXZ(a);
  const nb = normalizeXZ(b);
  const d = Math.min(1, Math.max(-1, na.x * nb.x + na.z * nb.z));
  return Math.acos(d);
};

/** Dreht eine Blickrichtung (x/z) mit maximaler Winkelgeschwindigkeit auf ein Ziel zu. */
export const rotateTowardsXZ = (from: Vec3, to: Vec3, maxRad: number): Vec3 => {
  const a = Math.atan2(from.x, from.z);
  const b = Math.atan2(to.x, to.z);
  let diff = b - a;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const step = Math.max(-maxRad, Math.min(maxRad, diff));
  const r = a + step;
  return vec3(Math.sin(r), 0, Math.cos(r));
};

export const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

/** Deterministischer Zufallsgenerator (mulberry32) – gleiche Saat = gleicher Ablauf, wichtig für Tests. */
export class Rng {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  /** Gleichverteilt in [0, 1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }
}

/** Einfacher String-Hash als Zufalls-Saat. */
export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Kürzester Abstand von p zur Strecke a–b in der Bodenebene. */
export function distanceToSegmentXZ(p: Vec3, a: Vec3, b: Vec3): number {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz;
  const t = len2 > 0 ? clamp(((p.x - a.x) * abx + (p.z - a.z) * abz) / len2, 0, 1) : 0;
  const dx = p.x - (a.x + abx * t);
  const dz = p.z - (a.z + abz * t);
  return Math.sqrt(dx * dx + dz * dz);
}

/** Winkel auf −π…π bringen. */
export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
