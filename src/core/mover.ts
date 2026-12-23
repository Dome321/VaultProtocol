import { add, distanceXZ, normalizeXZ, rotateTowardsXZ, scale, sub, vec3, type Vec3 } from './math';
import type { PathFn } from './guard';

/**
 * Wiederverwendbare Fortbewegung mit Pfadfindung (Polizei, Zivilisten).
 * Sucht nur neu, wenn sich das Ziel deutlich ändert, und wartet nach Fehlschlägen kurz.
 */
export class Mover {
  path: Vec3[] = [];
  private target: Vec3 | null = null;
  private retry = 0;
  private failed = false;

  constructor(
    public pos: Vec3,
    public facing: Vec3,
    private readonly pathFn: PathFn,
    readonly turnSpeed = 4,
  ) {}

  moveTo(target: Vec3, speed: number, dt: number): 'arrived' | 'moving' | 'unreachable' {
    if (distanceXZ(this.pos, target) < 0.15) {
      this.path = [];
      return 'arrived';
    }
    if (!this.target || distanceXZ(this.target, target) > 0.5) {
      if (this.failed && this.retry > 0) {
        this.retry -= dt;
        return 'unreachable';
      }
      const p = this.pathFn(this.pos, target);
      this.target = { ...target };
      this.failed = !p;
      this.retry = 1;
      this.path = p ?? [];
      if (!p) return 'unreachable';
    }
    if (this.path.length === 0) return 'arrived';
    const next = this.path[0];
    const dist = Math.hypot(next.x - this.pos.x, next.z - this.pos.z);
    const dir = normalizeXZ(sub(next, this.pos));
    this.facing = rotateTowardsXZ(this.facing, dir, this.turnSpeed * dt);
    const step = Math.min(dist, speed * dt);
    // Auf Treppen gleichmäßig bis zur Höhe des Wegpunkts
    const y = dist > 1e-6 ? this.pos.y + (next.y - this.pos.y) * (step / dist) : next.y;
    this.pos = add(this.pos, scale(dir, step));
    this.pos.y = y;
    if (distanceXZ(this.pos, next) < 0.05) {
      this.path.shift();
      if (this.path.length === 0) return 'arrived';
    }
    return 'moving';
  }

  stop(): void {
    this.path = [];
    this.target = null;
  }

  turnTowards(point: Vec3, dt: number): void {
    const dir = normalizeXZ(sub(point, this.pos));
    if (dir.x === 0 && dir.z === 0) return;
    this.facing = rotateTowardsXZ(this.facing, dir, this.turnSpeed * dt);
  }
}

export const facingFromYaw = (yaw: number): Vec3 => vec3(Math.sin(yaw), 0, Math.cos(yaw));
