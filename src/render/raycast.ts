import type { Vec3 } from '../core/math';
import type { Block } from '../core/mission';

/**
 * Schnelle analytische AABB-Raycasts gegen opake Level-Blöcke.
 * Schneidet Sichtkegel von Wachen und Kameras sauber an Wänden, Säulen und geschlossenen Türen ab,
 * ohne Rapier oder `src/render/physics.ts` verändern zu müssen.
 */

interface Aabb {
  id?: string;
  kind: Block['kind'];
  look?: Block['look'];
  surface?: Block['surface'];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface RaycastHit {
  dist: number;
  normal: Vec3;
  kind: Block['kind'];
  look?: Block['look'];
  surface?: Block['surface'];
  id?: string;
}

export class OcclusionWorld {
  private readonly boxes: Aabb[] = [];
  /** Wird bei jeder geöffneten Tür erhöht (für Sichtkegel-Caching). */
  version = 0;

  constructor(blocks: readonly Block[]) {
    for (const b of blocks) if (b.spawnOn !== 'vault') this.addBlock(b);
  }

  /** Block nachträglich eintragen (z. B. aufgeschwenktes Türblatt). */
  addBlock(b: Block): void {
    this.version++;
    if (b.opaque === false || b.kind === 'floor') return;
    this.boxes.push({
        id: b.id,
        kind: b.kind,
        look: b.look,
        surface: b.surface,
        minX: b.pos.x - b.size.x / 2,
        maxX: b.pos.x + b.size.x / 2,
        minY: b.pos.y - b.size.y / 2,
        maxY: b.pos.y + b.size.y / 2,
        minZ: b.pos.z - b.size.z / 2,
        maxZ: b.pos.z + b.size.z / 2,
      });
  }

  /** Entfernt eine geöffnete Tür/Tresortür sofort aus der Sichtkegel-Verdeckung. */
  removeBlock(id: string): void {
    let changed = false;
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      if (this.boxes[i].id === id) {
        this.boxes.splice(i, 1);
        changed = true;
      }
    }
    if (changed) this.version++;
  }

  /** Gibt Trefferdistanz, Flächennormale und Blocktyp des ersten getroffenen opaken Blocks zurück. */
  castRayHit(origin: Vec3, dir: Vec3, maxDist: number): RaycastHit | null {
    let closest = maxDist;
    let bestHit: RaycastHit | null = null;
    const invX = Math.abs(dir.x) > 1e-7 ? 1 / dir.x : Infinity;
    const invY = Math.abs(dir.y) > 1e-7 ? 1 / dir.y : Infinity;
    const invZ = Math.abs(dir.z) > 1e-7 ? 1 / dir.z : Infinity;

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      let tmin: number;
      let tmax: number;
      let hitAxis: 'x' | 'y' | 'z' = 'x';

      if (invX === Infinity) {
        if (origin.x < b.minX || origin.x > b.maxX) continue;
        tmin = -Infinity;
        tmax = Infinity;
      } else {
        const tx1 = (b.minX - origin.x) * invX;
        const tx2 = (b.maxX - origin.x) * invX;
        tmin = Math.min(tx1, tx2);
        tmax = Math.max(tx1, tx2);
      }

      if (invY === Infinity) {
        if (origin.y < b.minY || origin.y > b.maxY) continue;
      } else {
        const ty1 = (b.minY - origin.y) * invY;
        const ty2 = (b.maxY - origin.y) * invY;
        const tyMin = Math.min(ty1, ty2);
        if (tyMin > tmin) {
          tmin = tyMin;
          hitAxis = 'y';
        }
        tmax = Math.min(tmax, Math.max(ty1, ty2));
      }

      if (invZ === Infinity) {
        if (origin.z < b.minZ || origin.z > b.maxZ) continue;
      } else {
        const tz1 = (b.minZ - origin.z) * invZ;
        const tz2 = (b.maxZ - origin.z) * invZ;
        const tzMin = Math.min(tz1, tz2);
        if (tzMin > tmin) {
          tmin = tzMin;
          hitAxis = 'z';
        }
        tmax = Math.min(tmax, Math.max(tz1, tz2));
      }

      if (tmax >= Math.max(0.05, tmin) && tmin < closest) {
        closest = Math.max(0.05, tmin);
        const normal: Vec3 =
          hitAxis === 'x'
            ? { x: dir.x > 0 ? -1 : 1, y: 0, z: 0 }
            : hitAxis === 'y'
              ? { x: 0, y: dir.y > 0 ? -1 : 1, z: 0 }
              : { x: 0, y: 0, z: dir.z > 0 ? -1 : 1 };
        bestHit = { dist: closest, normal, kind: b.kind, look: b.look, surface: b.surface, id: b.id };
      }
    }
    return bestHit;
  }

  /**
   * 3D-Strahl gegen alle aktiven opaken Blöcke (Slab-Methode).
   * Gibt die Distanz bis zum ersten Treffer zurück (oder `maxDist`, wenn frei).
   */
  castRay(origin: Vec3, dir: Vec3, maxDist: number): number {
    let closest = maxDist;
    const invX = Math.abs(dir.x) > 1e-7 ? 1 / dir.x : Infinity;
    const invY = Math.abs(dir.y) > 1e-7 ? 1 / dir.y : Infinity;
    const invZ = Math.abs(dir.z) > 1e-7 ? 1 / dir.z : Infinity;

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];

      let tmin: number;
      let tmax: number;
      if (invX === Infinity) {
        if (origin.x < b.minX || origin.x > b.maxX) continue;
        tmin = -Infinity;
        tmax = Infinity;
      } else {
        const tx1 = (b.minX - origin.x) * invX;
        const tx2 = (b.maxX - origin.x) * invX;
        tmin = Math.min(tx1, tx2);
        tmax = Math.max(tx1, tx2);
      }

      if (invY === Infinity) {
        if (origin.y < b.minY || origin.y > b.maxY) continue;
      } else {
        const ty1 = (b.minY - origin.y) * invY;
        const ty2 = (b.maxY - origin.y) * invY;
        tmin = Math.max(tmin, Math.min(ty1, ty2));
        tmax = Math.min(tmax, Math.max(ty1, ty2));
      }

      if (invZ === Infinity) {
        if (origin.z < b.minZ || origin.z > b.maxZ) continue;
      } else {
        const tz1 = (b.minZ - origin.z) * invZ;
        const tz2 = (b.maxZ - origin.z) * invZ;
        tmin = Math.max(tmin, Math.min(tz1, tz2));
        tmax = Math.min(tmax, Math.max(tz1, tz2));
      }

      if (tmax >= Math.max(0.05, tmin) && tmin < closest) {
        closest = Math.max(0.05, tmin);
      }
    }
    return closest;
  }

  /**
   * 2D-Bodenstrahl (in der XZ-Ebene auf Höhe `heightY`, z. B. 1.0 m für Wachen-Sichtkegel).
   * Ignoriert flache Props unterhalb von `heightY`, schneidet aber sauber an Wänden, Säulen und Tresen ab.
   */
  castRayXZ(originX: number, originZ: number, dirX: number, dirZ: number, maxDist: number, heightY = 0.85): number {
    return this.castRay({ x: originX, y: heightY, z: originZ }, { x: dirX, y: 0, z: dirZ }, maxDist);
  }
}
