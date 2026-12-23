import * as THREE from 'three';
import type { Block, MissionDefinition } from '../core/mission';

interface Hung { wall: Block; dir: number; u0: number; u1: number; y0: number; y1: number }

/** So weit darf ein Stück höchstens wandern, bevor es lieber entfällt. */
const MAX_MOVE = 9;

/**
 * Hängt Bilder, Uhren und Schilder bündig an echte Wände: nie auf Glas, nie frei im Raum, nicht hinter Schränke,
 * über Türen oder übereinander. Passt der gewünschte Platz nicht, rückt das Stück an die nächste freie Stelle.
 */
export class WallHanger {
  private readonly walls: Block[];
  private readonly solids: Block[];
  private readonly floors: Block[];
  private readonly hung: Hung[] = [];

  constructor(private readonly mission: MissionDefinition, extra: readonly Block[] = []) {
    const now = mission.blocks.filter((b) => !b.spawnOn);
    this.walls = now.filter((b) => b.kind === 'wall' && !b.look && b.opaque !== false && b.size.y >= 1.6);
    this.solids = [...now.filter((b) => b.kind !== 'floor'), ...extra];
    this.floors = now.filter((b) => b.kind === 'floor');
  }

  private indoor(x: number, y: number, z: number): boolean {
    const at = this.floors.filter((f) => Math.abs(x - f.pos.x) < f.size.x / 2 && Math.abs(z - f.pos.z) < f.size.z / 2 && f.pos.y + f.size.y / 2 < y + 0.1);
    return at.length > 0 && at.some((f) => !f.id?.startsWith('roadFloor'));
  }

  /** `obj` steht am Wunschort und blickt mit +z in den Raum. `false`: kein Platz gefunden, nicht aufhängen. */
  hang(obj: THREE.Object3D, maxMove = MAX_MOVE): boolean {
    const ry = obj.rotation.y;
    const want = obj.position.clone();
    obj.rotation.y = 0;
    obj.position.set(0, 0, 0);
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    obj.position.copy(want);
    obj.rotation.y = ry;
    const half = Math.max(-box.min.x, box.max.x);
    const y0 = want.y + box.min.y;
    const y1 = want.y + box.max.y;
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    let best: { cost: number; x: number; z: number; ry: number; hung: Hung } | null = null;
    for (const w of this.walls) {
      if (w.pos.y - w.size.y / 2 > y0 + 0.02 || w.pos.y + w.size.y / 2 < y1 - 0.02) continue;
      const alongX = w.size.x >= w.size.z;
      const len = alongX ? w.size.x : w.size.z;
      if (len < half * 2 + 0.16) continue;
      const mid = alongX ? w.pos.x : w.pos.z;
      const free = len / 2 - half - 0.08;
      for (const dir of [1, -1]) {
        const face = (alongX ? w.pos.z : w.pos.x) + (dir * (alongX ? w.size.z : w.size.x)) / 2;
        const turn = (alongX ? nz : nx) * dir > 0.7 ? 0 : 4;
        const away = Math.abs((alongX ? want.z : want.x) - face);
        if (away + turn > maxMove || (best && away + turn >= best.cost)) continue;
        const pref = Math.max(-free, Math.min(free, (alongX ? want.x : want.z) - mid));
        for (let k = 0; k <= Math.ceil((free * 2) / 0.2); k++) for (const s of k ? [1, -1] : [1]) {
          const u = mid + pref + s * k * 0.2;
          if (Math.abs(u - mid) > free + 1e-6) continue;
          const cost = turn + away + Math.abs(u - (alongX ? want.x : want.z));
          if (cost > maxMove || (best && cost >= best.cost)) continue;
          if (!this.fits(w, alongX, dir, face, u, half, y0, y1)) continue;
          best = {
            cost, ry: alongX ? (dir > 0 ? 0 : Math.PI) : (dir * Math.PI) / 2,
            x: alongX ? u : face + dir * (0.003 - box.min.z), z: alongX ? face + dir * (0.003 - box.min.z) : u,
            hung: { wall: w, dir, u0: u - half, u1: u + half, y0, y1 },
          };
        }
      }
    }
    if (!best) return false;
    obj.position.set(best.x, want.y, best.z);
    obj.rotation.y = best.ry;
    this.hung.push(best.hung);
    return true;
  }

  private fits(w: Block, alongX: boolean, dir: number, face: number, u: number, half: number, y0: number, y1: number): boolean {
    const at = (d: number): [number, number] => (alongX ? [u, face + dir * d] : [face + dir * d, u]);
    const [fx, fz] = at(0.4);
    if (!this.indoor(fx, y0, fz)) return false;
    for (const h of this.hung) if (h.wall === w && h.dir === dir && u - half < h.u1 + 0.15 && u + half > h.u0 - 0.15 && y0 < h.y1 + 0.1 && y1 > h.y0 - 0.1) return false;
    // Freier Raum vor der Fläche (Schränke, Querwände); Türen brauchen etwas mehr Abstand zur Seite
    const [cx, cz] = at(0.2);
    for (const b of this.solids) {
      if (b === w) continue;
      const side = b.kind === 'door' || b.kind === 'vaultDoor' ? 0.3 : 0.05;
      const hx = alongX ? half + side : 0.18;
      const hz = alongX ? 0.18 : half + side;
      if (Math.abs(b.pos.x - cx) < b.size.x / 2 + hx && Math.abs(b.pos.z - cz) < b.size.z / 2 + hz && b.pos.y - b.size.y / 2 < y1 && b.pos.y + b.size.y / 2 > y0) return false;
    }
    for (const i of this.mission.interactables) {
      const n = alongX ? i.pos.z : i.pos.x;
      const t = alongX ? i.pos.x : i.pos.z;
      if (Math.abs(n - face) < 0.7 && Math.abs(t - u) < half + 0.35 && i.pos.y > y0 - 0.4 && i.pos.y < y1 + 0.4) return false;
    }
    return true;
  }
}
