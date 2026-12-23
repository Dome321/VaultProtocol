import type { Block } from '../core/mission';
import { storeyOf } from '../core/storeys';
import { storeysInView } from './ground';

/** Ab hier lohnt sich das Weglassen; näher dran sieht man auch Arme um die Ecke. */
const NEAR = 4;
const HALF_BODY = 0.75;
/** So lange bleibt eine Figur nach dem letzten Sichtkontakt noch gezeichnet (s). */
const KEEP = 0.25;

interface P { x: number; y?: number; z: number }

/**
 * Entscheidet, ob eine Figur komplett hinter raumhohen Wänden steckt. Eine Figur besteht aus rund 25 Teilen;
 * in den großen Gebäuden stehen die meisten in anderen Räumen und müssten nicht gezeichnet werden.
 */
export class WallCulling {
  private readonly levels: { walls: { x0: number; x1: number; z0: number; z1: number }[]; top: number }[];
  private readonly state = new Map<string, { next: number; seen: number }>();

  constructor(blocks: readonly Block[], private readonly storeys: readonly number[] = [0]) {
    this.levels = storeys.map((y) => this.level(blocks.filter((b) => b.kind === 'wall' && !b.look && b.opaque !== false && b.pos.y - b.size.y / 2 < y + 0.3 && b.pos.y + b.size.y / 2 > y + 2.4), y));
  }

  private level(solid: Block[], y: number) {
    const walls = solid.map((b) => ({ x0: b.pos.x - b.size.x / 2, x1: b.pos.x + b.size.x / 2, z0: b.pos.z - b.size.z / 2, z1: b.pos.z + b.size.z / 2 }));
    return { walls, top: Math.min(y + 2.4, ...solid.map((b) => b.pos.y + b.size.y / 2)) };
  }

  /** `now` in Sekunden. Von oben gesehen (Kamera über den Wänden) ist alles sichtbar. */
  visible(id: string, eye: P & { y: number }, at: P, now: number): boolean {
    let s = this.state.get(id);
    if (!s) this.state.set(id, (s = { next: 0, seen: -1 }));
    if (now >= s.next || now < s.seen) {
      s.next = now + 0.05;
      if (this.check(eye, at)) s.seen = now;
    }
    return s.seen >= 0 && now - s.seen <= KEEP;
  }

  check(eye: P & { y: number }, at: P): boolean {
    const dx = at.x - eye.x;
    const dz = at.z - eye.z;
    const d = Math.hypot(dx, dz);
    const own = storeyOf(this.storeys, eye.y);
    const other = this.storeys.length > 1 ? storeyOf(this.storeys, at.y ?? 0) : own;
    if (other !== own) return storeysInView({ x: eye.x, y: eye.y, z: eye.z }).has(other);
    const { walls, top } = this.levels[own];
    if (d < NEAR || eye.y > top) return true;
    const px = (-dz / d) * HALF_BODY;
    const pz = (dx / d) * HALF_BODY;
    return [0, 1, -1].some((k) => !walls.some((w) => crosses(eye, { x: at.x + px * k, z: at.z + pz * k }, w)));
  }
}

function crosses(a: P, b: P, w: { x0: number; x1: number; z0: number; z1: number }): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const [from, to, lo, hi] of [[a.x, b.x, w.x0, w.x1], [a.z, b.z, w.z0, w.z1]]) {
    const d = to - from;
    if (Math.abs(d) < 1e-9) {
      if (from < lo || from > hi) return false;
      continue;
    }
    const u = (lo - from) / d;
    const v = (hi - from) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    if (t0 > t1) return false;
  }
  return true;
}
