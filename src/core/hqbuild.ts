import type { Wallet } from './arsenal';
import {
  activeHq, activeLayout, canPlace, CELL, footprint, furnitureById, HQ_HEIGHT, moveItem, PLACE_TEXT, placeItem, removeItem,
  type FurnitureDef, type HqDef, type HqState, type PlacedItem, type PlaceResult, type Rotation,
} from './headquarters';
import type { Vec3 } from './math';

/** Baumodus im Hauptquartier: Wohin schaut der Spieler, was würde dort stehen, passt es? Ohne Three.js/DOM. */

/** Mitte aufgehängter Möbel über dem Boden. */
export const WALL_ITEM_Y = 1.55;
/** Reichweite beim Bauen. */
export const BUILD_REACH = 9;
/** So viel Platz braucht der Spieler um sich herum. */
const PERSON_RADIUS = 0.4;

export type BuildResult = PlaceResult | 'person';
export const BUILD_TEXT: Record<BuildResult, string> = { ...PLACE_TEXT, person: 'Du stehst im Weg' };

export interface Ghost {
  item: string;
  x: number;
  z: number;
  rot: Rotation;
  result: BuildResult;
}

/** Mittelpunkt und Kantenlängen eines Möbels in Weltkoordinaten. */
export function itemBox(hq: HqDef, item: Pick<PlacedItem, 'item' | 'x' | 'z' | 'rot'>): { pos: Vec3; size: Vec3 } | null {
  const def = furnitureById(item.item);
  if (!def) return null;
  const f = footprint(def, item.x, item.z, item.rot);
  return {
    pos: { x: (f.x + f.w / 2 - hq.w / 2) * CELL, y: def.mount === 'wall' ? WALL_ITEM_Y : def.h / 2, z: (f.z + f.d / 2 - hq.d / 2) * CELL },
    size: { x: f.w * CELL, y: def.h, z: f.d * CELL },
  };
}

/** Entfernung bis zum Quader entlang des Strahls (null = daneben oder der Startpunkt liegt darin). */
function hitBox(o: Vec3, d: Vec3, pos: Vec3, size: Vec3): number | null {
  let near = -Infinity;
  let far = Infinity;
  for (const k of ['x', 'y', 'z'] as const) {
    const lo = pos[k] - size[k] / 2;
    const hi = pos[k] + size[k] / 2;
    if (Math.abs(d[k]) < 1e-9) {
      if (o[k] < lo || o[k] > hi) return null;
      continue;
    }
    const a = (lo - o[k]) / d[k];
    const b = (hi - o[k]) / d[k];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near > 0 && near <= far ? near : null;
}

/** Punkt, an dem der Blick Boden, Decke oder Außenwand trifft. */
export function aimRoom(hq: HqDef, eye: Vec3, dir: Vec3): { t: number; point: Vec3 } {
  const W = (hq.w * CELL) / 2;
  const D = (hq.d * CELL) / 2;
  let t = BUILD_REACH;
  const plane = (o: number, d: number, at: number) => {
    const x = (at - o) / d;
    if (d !== 0 && x > 0) t = Math.min(t, x);
  };
  plane(eye.y, dir.y, dir.y < 0 ? 0 : HQ_HEIGHT);
  plane(eye.x, dir.x, dir.x < 0 ? -W : W);
  plane(eye.z, dir.z, dir.z < 0 ? -D : D);
  return { t, point: { x: eye.x + dir.x * t, y: eye.y + dir.y * t, z: eye.z + dir.z * t } };
}

/** Nächstes Möbel in Blickrichtung (Teppiche nur, wenn nichts anderes davor steht). */
export function aimItem(hq: HqDef, items: readonly PlacedItem[], eye: Vec3, dir: Vec3, reach = BUILD_REACH): { uid: number; t: number } | null {
  let best: { uid: number; t: number } | null = null;
  for (const it of items) {
    const b = itemBox(hq, it);
    const t = b && hitBox(eye, dir, b.pos, b.size);
    if (t !== null && t <= reach && (!best || t < best.t)) best = { uid: it.uid, t };
  }
  return best;
}

export class BuildMode {
  /** Möbel in der Hand (neu aus dem Katalog oder gerade verschoben). */
  item: string | null = null;
  /** Kennung des Möbels, das verschoben wird. */
  moving: number | null = null;
  rot: Rotation = 0;
  ghost: Ghost | null = null;
  /** Möbel unter dem Fadenkreuz (nur mit leeren Händen). */
  target: number | null = null;
  private cache = '';

  constructor(private readonly state: HqState, private readonly wallet: Wallet) {}

  get def(): FurnitureDef | undefined {
    return this.item ? furnitureById(this.item) : undefined;
  }

  take(itemId: string): void {
    this.item = furnitureById(itemId) ? itemId : null;
    this.moving = null;
    this.reset();
  }

  /** Anvisiertes Möbel aufnehmen (verschieben kostet nichts). */
  pickUp(): boolean {
    const it = activeLayout(this.state).items.find((i) => i.uid === this.target);
    if (this.item || !it) return false;
    this.item = it.item;
    this.moving = it.uid;
    this.rot = it.rot;
    this.reset();
    return true;
  }

  /** Hände leeren; ein verschobenes Möbel bleibt, wo es war. */
  cancel(): void {
    this.item = null;
    this.moving = null;
    this.reset();
  }

  rotate(): void {
    this.rot = ((this.rot + 1) % 4) as Rotation;
    this.reset();
  }

  private reset(): void {
    this.cache = '';
    this.ghost = null;
    this.target = null;
  }

  update(eye: Vec3, dir: Vec3, person: Vec3): void {
    const hq = activeHq(this.state);
    const items = activeLayout(this.state).items;
    if (!this.item) {
      this.ghost = null;
      this.target = aimItem(hq, items, eye, dir)?.uid ?? null;
      return;
    }
    this.target = null;
    const def = this.def!;
    let { point } = aimRoom(hq, eye, dir);
    if (def.mount === 'wall') {
      // Bilder folgen dem Blick auch auf selbst gebaute Wände
      const walls = items.filter((i) => i.uid !== this.moving && (i.item === 'wand' || i.item === 'wand-kurz'));
      const w = aimItem(hq, walls, eye, dir);
      if (w) point = { x: eye.x + dir.x * w.t, y: 0, z: eye.z + dir.z * w.t };
    }
    const cx = point.x / CELL + hq.w / 2;
    const cz = point.z / CELL + hq.d / 2;
    // Die Prüfung ist teuer (Wegesuche) und nur nötig, wenn sich die Zelle, der Standort oder der Raum ändert
    const key = [this.item, this.rot, Math.round(cx * 2), Math.round(cz * 2), Math.round(person.x * 5), Math.round(person.z * 5), items.length, this.wallet.balance].join();
    if (key === this.cache) return;
    this.cache = key;
    this.ghost = def.mount === 'wall' ? this.onWall(hq, items, def, cx, cz) : this.onFloor(hq, items, def, cx, cz, person);
    if (this.ghost.result === 'ok' && this.moving === null && this.wallet.balance < def.price) this.ghost.result = 'insufficientFunds';
  }

  private check(hq: HqDef, items: PlacedItem[], x: number, z: number, rot: Rotation): PlaceResult {
    return canPlace(hq, { ...activeLayout(this.state), items }, this.item!, x, z, rot, this.moving ?? undefined);
  }

  private onFloor(hq: HqDef, items: PlacedItem[], def: FurnitureDef, cx: number, cz: number, person: Vec3): Ghost {
    const f = footprint(def, 0, 0, this.rot);
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
    const x = clamp(Math.round(cx - f.w / 2), hq.w - f.w);
    const z = clamp(Math.round(cz - f.d / 2), hq.d - f.d);
    let result: BuildResult = this.check(hq, items, x, z, this.rot);
    if (result === 'ok' && !def.walkable) {
      const b = itemBox(hq, { item: def.id, x, z, rot: this.rot })!;
      const dx = Math.max(0, Math.abs(person.x - b.pos.x) - b.size.x / 2);
      const dz = Math.max(0, Math.abs(person.z - b.pos.z) - b.size.z / 2);
      if (Math.hypot(dx, dz) < PERSON_RADIUS) result = 'person';
    }
    return { item: def.id, x, z, rot: this.rot, result };
  }

  /** Hängende Möbel suchen sich die nächste passende Stelle samt Drehung selbst. */
  private onWall(hq: HqDef, items: PlacedItem[], def: FurnitureDef, cx: number, cz: number): Ghost {
    const spots: { x: number; z: number; rot: Rotation; d: number }[] = [];
    for (const rot of [0, 1, 2, 3] as const) {
      const f = footprint(def, 0, 0, rot);
      const x0 = Math.round(cx - f.w / 2);
      const z0 = Math.round(cz - f.d / 2);
      for (let x = x0 - 2; x <= x0 + 2; x++) for (let z = z0 - 2; z <= z0 + 2; z++) {
        // Abstand der Rückseite (nicht der Mitte) zum Blickpunkt: so gewinnt die angeschaute Wand
        const bx = x + f.w / 2 + (rot === 1 ? f.w / 2 : rot === 3 ? -f.w / 2 : 0);
        const bz = z + f.d / 2 + (rot === 2 ? f.d / 2 : rot === 0 ? -f.d / 2 : 0);
        spots.push({ x, z, rot, d: Math.hypot(bx - cx, bz - cz) });
      }
    }
    spots.sort((a, b) => a.d - b.d);
    for (const s of spots) if (this.check(hq, items, s.x, s.z, s.rot) === 'ok') return { item: def.id, x: s.x, z: s.z, rot: s.rot, result: 'ok' };
    const s = spots[0];
    return { item: def.id, x: s.x, z: s.z, rot: s.rot, result: this.check(hq, items, s.x, s.z, s.rot) };
  }

  /** Hinstellen. Neue Möbel bleiben in der Hand (mehrere hintereinander), verschobene nicht. */
  confirm(): BuildResult | null {
    const g = this.ghost;
    if (!g) return null;
    if (g.result !== 'ok') return g.result;
    const res = this.moving !== null ? moveItem(this.state, this.moving, g.x, g.z, g.rot) : placeItem(this.wallet, this.state, g.item, g.x, g.z, g.rot);
    if (res === 'ok' && this.moving !== null) this.cancel();
    else this.reset();
    return res;
  }

  /** Anvisiertes oder gerade verschobenes Möbel verkaufen. */
  sell(): PlaceResult | null {
    const uid = this.moving ?? this.target;
    if (uid === null) return null;
    const res = removeItem(this.wallet, this.state, uid);
    if (res === 'ok') this.cancel();
    return res;
  }
}
