import RAPIER from '@dimforge/rapier3d-compat';
import type { Block, MissionDefinition } from '../core/mission';
import type { StairDef } from '../core/storeys';
import type { Vec3 } from '../core/math';

/** Blöcke ab dieser Oberkante (m) bekommen eine Klettersperre. */
const BARRIER_FROM = 2.4;
const BARRIER_HEIGHT = 6;

/** Dünne Hülle um Rapier: statische Level-Geometrie, Spieler-Kollider, Sichtlinien-Raycasts. */
export class Physics {
  readonly world: RAPIER.World;
  private readonly blockColliders = new Map<string, RAPIER.Collider>();
  private readonly opaque = new Set<number>();
  playerCollider: RAPIER.Collider | null = null;
  private upperFloors: Block[] = [];

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -20, z: 0 });
  }

  static async create(): Promise<Physics> {
    await RAPIER.init();
    return new Physics();
  }

  /** Vor den Blöcken aufrufen: kennt danach die Decken über dem Erdgeschoss und legt glatte Rampen auf die Treppen. */
  setStoreys(m: MissionDefinition): void {
    if ((m.storeys?.length ?? 1) < 2) return;
    this.upperFloors = m.blocks.filter((b) => b.kind === 'floor');
    for (const s of m.stairs ?? []) this.addRamp(s);
  }

  /** Schräge knapp über den Stufenkanten: Man läuft weich hinauf statt über jede Stufe zu ruckeln. */
  private addRamp(s: StairDef): void {
    const alongX = s.dir.endsWith('x');
    const run = alongX ? s.x1 - s.x0 : s.z1 - s.z0;
    const width = alongX ? s.z1 - s.z0 : s.x1 - s.x0;
    const rise = s.y1 - s.y0;
    const a = Math.atan2(rise, run);
    const half = 0.1;
    const up = s.dir[0] === '+' ? 1 : -1;
    const angle = alongX ? a * up : -a * up;
    const q = { x: alongX ? 0 : Math.sin(angle / 2), y: 0, z: alongX ? Math.sin(angle / 2) : 0, w: Math.cos(angle / 2) };
    // Mitte der Oberseite liegt auf halber Höhe; der Quader hängt senkrecht zur Schräge darunter.
    const n = { along: -Math.sin(a) * up, y: Math.cos(a) };
    const len = Math.hypot(run, rise) / 2;
    const cx = (s.x0 + s.x1) / 2 - (alongX ? n.along * half : 0);
    const cz = (s.z0 + s.z1) / 2 - (alongX ? 0 : n.along * half);
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(alongX ? len : width / 2, half, alongX ? width / 2 : len)
        .setTranslation(cx, (s.y0 + s.y1) / 2 + 0.02 - n.y * half, cz)
        .setRotation(q),
    );
  }

  /** Höhe der Klettersperre über einem Block; unter einem Obergeschoss endet sie an dessen Boden. */
  private barrierHeight(b: Block, top: number): number {
    let limit = BARRIER_HEIGHT;
    for (const f of this.upperFloors) {
      const under = f.pos.y - f.size.y / 2;
      if (under < top - 0.3) continue;
      if (Math.abs(f.pos.x - b.pos.x) < (f.size.x + b.size.x) / 2 + 0.3 && Math.abs(f.pos.z - b.pos.z) < (f.size.z + b.size.z) / 2 + 0.3) limit = Math.min(limit, under - top);
    }
    return limit;
  }

  addBlock(b: Block): void {
    const desc = RAPIER.ColliderDesc.cuboid(b.size.x / 2, b.size.y / 2, b.size.z / 2).setTranslation(b.pos.x, b.pos.y, b.pos.z);
    const c = this.world.createCollider(desc);
    if (b.opaque !== false) this.opaque.add(c.handle);
    if (b.id) this.blockColliders.set(b.id, c);
    // Hohe Blöcke (Wände, Türen, Säulen): unsichtbare Sperre obendrauf, damit man nicht über Möbel + Sprung
    // auf die Wandkrone klettert. Nicht undurchsichtig → Sichtlinien bleiben unverändert.
    const top = b.pos.y + b.size.y / 2;
    // Offene Ränder (`look`) sperren wir unabhängig von der Höhe – sonst springt man über die Kaimauer aus dem Level.
    const own = this.upperFloors.length ? top - Math.max(...this.upperFloors.map((f) => f.pos.y + f.size.y / 2).filter((y) => y <= b.pos.y), -Infinity) : top;
    if (!b.stair && b.kind !== 'floor' && (own >= BARRIER_FROM || b.look)) {
      const h = this.barrierHeight(b, top);
      if (h > 0.05) {
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(b.size.x / 2, h / 2, b.size.z / 2).setTranslation(b.pos.x, top + h / 2, b.pos.z));
      }
    }
  }

  private readonly obstacles = new Map<string, RAPIER.Collider>();

  /** Bewegliches Hindernis (Transportwagen) stellen, versetzen oder mit `null` wegnehmen. Verdeckt keine Sicht. */
  setObstacle(id: string, at: { pos: Vec3; yaw: number; size: Vec3 } | null, opaque = false): void {
    let c = this.obstacles.get(id);
    if (!at) {
      if (c) this.opaque.delete(c.handle);
      if (c) this.world.removeCollider(c, true);
      this.obstacles.delete(id);
      return;
    }
    if (!c) {
      c = this.world.createCollider(RAPIER.ColliderDesc.cuboid(at.size.x / 2, at.size.y / 2, at.size.z / 2));
      this.obstacles.set(id, c);
      if (opaque) this.opaque.add(c.handle);
    }
    c.setTranslation({ x: at.pos.x, y: at.pos.y + at.size.y / 2, z: at.pos.z });
    c.setRotation({ x: 0, y: Math.sin(at.yaw / 2), z: 0, w: Math.cos(at.yaw / 2) });
  }

  removeBlock(id: string): void {
    const c = this.blockColliders.get(id);
    if (!c) return;
    this.opaque.delete(c.handle);
    this.world.removeCollider(c, true);
    this.blockColliders.delete(id);
  }

  createPlayer(start: Vec3, halfHeight: number, radius: number): RAPIER.Collider {
    const desc = RAPIER.ColliderDesc.capsule(halfHeight, radius)
      .setTranslation(start.x, start.y, start.z)
      .setFriction(0)
      .setRestitution(0);
    this.playerCollider = this.world.createCollider(desc);
    return this.playerCollider;
  }

  /** Prüft per vertikalem Raycast, ob über den Füßen genug Kopffreiheit zum Aufstehen besteht. */
  hasHeadroom(feet: Vec3, height = 1.72): boolean {
    const origin = { x: feet.x, y: feet.y + 0.35, z: feet.z };
    const maxDist = Math.max(0.2, height - 0.35);
    const ray = new RAPIER.Ray(origin, { x: 0, y: 1, z: 0 });
    const hit = this.world.castRay(ray, maxDist, true, undefined, undefined, this.playerCollider ?? undefined);
    return hit === null || hit.timeOfImpact >= maxDist - 0.04;
  }

  /** true, wenn zwischen den Punkten keine sichtblockierende Geometrie liegt. */
  lineOfSight(from: Vec3, to: Vec3): boolean {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1e-3) return true;
    const ray = new RAPIER.Ray(from, { x: dx / dist, y: dy / dist, z: dz / dist });
    const hit = this.world.castRay(ray, dist, true, undefined, undefined, this.playerCollider ?? undefined, undefined, (c) =>
      this.opaque.has(c.handle),
    );
    return hit === null || hit.timeOfImpact >= dist - 0.05;
  }

  step(): void {
    this.world.step();
  }
}
