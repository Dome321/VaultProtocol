import type { Block, MissionDefinition } from '../core/mission';

interface Rect { id: string; x: number; z: number; hx: number; hz: number; y0: number; y1: number }
interface Pose { key: string; dx: number; dz: number; yaw: number }

/** Körper vor und hinter dem Standpunkt und halbe Schulterbreite. */
const FRONT = 0.5;
const BODY = 1.3;
const HALF = 0.26;

/**
 * Liegende Figuren sinken nach hinten um. Hier wird die Lage so gewählt, dass weder Wand, Möbel noch Türblatt den Körper
 * schneiden: erst drehen, dann ein Stück wegrücken. Reine Darstellung, die Spiellogik kennt nur den Punkt.
 */
export class RestPose {
  private readonly rects: Rect[] = [];
  private readonly poses = new Map<string, Pose>();
  private version = 0;

  constructor(mission: MissionDefinition, extra: readonly Block[] = []) {
    for (const b of [...mission.blocks.filter((x) => !x.spawnOn), ...extra]) this.add(b);
  }

  add(b: Block): void {
    if (b.kind === 'floor' || b.stair) return;
    this.version++;
    this.rects.push({ id: b.id ?? '', x: b.pos.x, z: b.pos.z, hx: b.size.x / 2, hz: b.size.z / 2, y0: b.pos.y - b.size.y / 2, y1: b.pos.y + b.size.y / 2 });
  }

  /** Tür ist auf: Öffnung frei, dafür steht das Blatt quer im Raum (Scharnier am unteren Achsenende). */
  open(b: Block, swings: boolean): void {
    this.version++;
    for (let i = this.rects.length - 1; i >= 0; i--) if (this.rects[i].id === b.id) this.rects.splice(i, 1);
    if (!swings) return;
    const alongX = b.size.x >= b.size.z;
    const h = (alongX ? b.size.x : b.size.z) / 2;
    this.rects.push({
      id: '', y0: b.pos.y - b.size.y / 2, y1: b.pos.y + b.size.y / 2,
      x: alongX ? b.pos.x - h : b.pos.x - h, z: alongX ? b.pos.z + h : b.pos.z - h, hx: alongX ? 0.12 : h, hz: alongX ? h : 0.12,
    });
  }

  private hits(x: number, y: number, z: number, yaw: number): number {
    const bx = -Math.sin(yaw);
    const bz = -Math.cos(yaw);
    let n = 0;
    for (let t = -FRONT; t <= BODY + 0.01; t += 0.16) for (const s of [-HALF, 0, HALF]) {
      const px = x + bx * t + bz * s;
      const pz = z + bz * t - bx * s;
      if (this.rects.some((r) => Math.abs(px - r.x) < r.hx + 0.03 && Math.abs(pz - r.z) < r.hz + 0.03 && r.y0 < y + 0.4 && r.y1 > y + 0.06)) n++;
    }
    return n;
  }

  /** Setzt `root` neu, wenn die Figur sonst in etwas stecken würde. */
  apply(id: string, root: { position: { x: number; y: number; z: number }; rotation: { y: number } }): void {
    const { x, y, z } = root.position;
    const yaw = root.rotation.y;
    const key = `${this.version}|${x.toFixed(2)}|${z.toFixed(2)}|${yaw.toFixed(2)}`;
    let p = this.poses.get(id);
    if (p?.key !== key) {
      let best = { cost: Infinity, dx: 0, dz: 0, yaw };
      search: for (const off of [0, 0.35, 0.7, 1]) for (let o = 0; o < (off ? 8 : 1); o++) {
        const dx = Math.sin((o * Math.PI) / 4) * off;
        const dz = Math.cos((o * Math.PI) / 4) * off;
        for (let k = 0; k <= 12; k++) for (const s of k ? [1, -1] : [1]) {
          const a = yaw + (s * k * Math.PI) / 12;
          const cost = this.hits(x + dx, y, z + dz, a) * 100 + off * 10 + k;
          if (cost < best.cost) best = { cost, dx, dz, yaw: a };
        }
        if (best.cost < 100) break search;
      }
      p = { key, dx: best.dx, dz: best.dz, yaw: best.yaw };
      this.poses.set(id, p);
    }
    root.position.x = x + p.dx;
    root.position.z = z + p.dz;
    root.rotation.y = p.yaw;
  }

  forget(id: string): void {
    this.poses.delete(id);
  }
}
