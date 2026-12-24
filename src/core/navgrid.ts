import { vec3, type Vec3 } from './math';
import type { Block, MissionDefinition } from './mission';
import { groundHeight, onStair, stairHeight, stairProgress, storeyOf, type StairDef } from './storeys';

/**
 * Raster-Navigation für Wachen: Das Level wird in Zellen zerlegt, Zellen unter Hindernissen
 * (aufgeblasen um den Agenten-Radius) sind gesperrt. A* mit 8 Richtungen, ohne Ecken-Schneiden,
 * danach Glättung (String-Pulling), damit Wachen nicht im Zickzack laufen.
 * Türen mit ID blockieren, bis sie geöffnet werden (`open(id)`).
 * Mehrere Stockwerke liegen als Ebenen übereinander; Treppen gehören zur unteren Ebene und verbinden sie mit der oberen.
 */

export interface NavGridConfig {
  cellSize: number;
  agentRadius: number;
  /** Nur Blöcke, die in diese Höhe hineinragen, blockieren (Boden ignorieren). */
  minBlockTop: number;
}

// Zellen ≤ halbe Türlücke, damit auch 1,5-m-Türen nach dem Aufblasen um agentRadius sicher eine freie Zellreihe behalten
export const DEFAULT_NAV: NavGridConfig = { cellSize: 0.25, agentRadius: 0.35, minBlockTop: 0.25 };

/** Unterkante, ab der ein Block niemanden mehr aufhält. */
const HEAD_ROOM = 2.2;

/** Gedrehtes Rechteck am Boden, z. B. ein aufgeschwenktes Türblatt (`yaw` wie in Three.js). */
export interface Footprint {
  pos: Vec3;
  size: { x: number; z: number };
  yaw: number;
}

export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  readonly originX: number;
  readonly originZ: number;
  /** Anzahl blockierender Blöcke je Zelle (0 = frei). */
  private readonly blockCount: Uint16Array;
  private readonly cellsById = new Map<string, number[]>();
  private readonly openIds = new Set<string>();
  /** Blöcke mit spawnOn: Zellen bekannt, sperren aber erst nach spawn(id). */
  private readonly hiddenIds = new Set<string>();
  /** Zellen einer Ebene. */
  private readonly layerSize: number;
  /** Treppe je Zelle (Index + 1), nur bei mehreren Stockwerken. */
  private readonly stairAt: Uint8Array | null = null;
  /** Übergänge zwischen oberster Stufe und nächstem Stockwerk. */
  private readonly links = new Map<number, number[]>();

  constructor(
    blocks: readonly Block[],
    readonly cfg: NavGridConfig = DEFAULT_NAV,
    private readonly storeys: readonly number[] = [0],
    private readonly stairs: readonly StairDef[] = [],
  ) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const b of blocks) {
      minX = Math.min(minX, b.pos.x - b.size.x / 2);
      maxX = Math.max(maxX, b.pos.x + b.size.x / 2);
      minZ = Math.min(minZ, b.pos.z - b.size.z / 2);
      maxZ = Math.max(maxZ, b.pos.z + b.size.z / 2);
    }
    if (!isFinite(minX)) { minX = 0; maxX = 1; minZ = 0; maxZ = 1; }
    this.originX = minX;
    this.originZ = minZ;
    this.cols = Math.max(1, Math.ceil((maxX - minX) / cfg.cellSize));
    this.rows = Math.max(1, Math.ceil((maxZ - minZ) / cfg.cellSize));
    this.layerSize = this.cols * this.rows;
    this.blockCount = new Uint16Array(this.layerSize * storeys.length);

    for (const b of blocks) {
      if (b.kind === 'floor' || b.stair) continue;
      const cells = storeys.flatMap((y, layer) => {
        if (b.pos.y + b.size.y / 2 < y + cfg.minBlockTop) return [];
        if (b.pos.y - b.size.y / 2 > y + HEAD_ROOM) return []; // hängt über Kopfhöhe (Schilder)
        return this.cellsUnder(b).map((c) => c + layer * this.layerSize);
      });
      if (!cells.length) continue;
      if (b.id) this.cellsById.set(b.id, cells);
      if (b.spawnOn && b.id) {
        this.hiddenIds.add(b.id);
        continue;
      }
      for (const c of cells) this.blockCount[c]++;
    }
    if (storeys.length > 1) {
      this.stairAt = new Uint8Array(this.blockCount.length);
      this.layStoreys(blocks);
    }
  }

  static fromMission(m: MissionDefinition, cfg: NavGridConfig = DEFAULT_NAV): NavGrid {
    return new NavGrid(m.blocks, cfg, m.storeys, m.stairs);
  }

  /** Böden (nur wo einer liegt, kann man stehen), Treppen und ihre Übergänge eintragen. */
  private layStoreys(blocks: readonly Block[]): void {
    const cs = this.cfg.cellSize;
    this.storeys.forEach((y, layer) => {
      const floor = new Uint8Array(this.layerSize);
      for (const b of blocks) {
        if (b.kind !== 'floor' || Math.abs(b.pos.y + b.size.y / 2 - y) > 0.15) continue;
        for (const c of this.cellsUnder(b, 0)) floor[c] = 1;
      }
      for (const s of this.stairs) if (Math.abs(s.y0 - y) < 0.15) for (const c of this.stairCells(s)) floor[c] = 1;
      for (let c = 0; c < this.layerSize; c++) if (!floor[c]) this.blockCount[layer * this.layerSize + c]++;
    });
    this.stairs.forEach((s, i) => {
      const low = storeyOf(this.storeys, s.y0) * this.layerSize;
      const up = storeyOf(this.storeys, s.y1) * this.layerSize;
      const dx = s.dir === '+x' ? 1 : s.dir === '-x' ? -1 : 0;
      const dz = s.dir === '+z' ? this.cols : s.dir === '-z' ? -this.cols : 0;
      const run = s.dir.endsWith('x') ? s.x1 - s.x0 : s.z1 - s.z0;
      for (const c of this.stairCells(s)) {
        this.stairAt![low + c] = i + 1;
        this.blockCount[up + c]++; // Treppenauge
        const p = this.center(low + c);
        if (stairProgress(s, p.x, p.z) * run < run - cs) continue;
        const above = up + c + dx + dz;
        this.links.set(low + c, [...(this.links.get(low + c) ?? []), above]);
        this.links.set(above, [...(this.links.get(above) ?? []), low + c]);
      }
    });
  }

  private stairCells(s: StairDef): number[] {
    const out: number[] = [];
    for (let c = 0; c < this.layerSize; c++) {
      const x = this.originX + ((c % this.cols) + 0.5) * this.cfg.cellSize;
      const z = this.originZ + (Math.floor(c / this.cols) + 0.5) * this.cfg.cellSize;
      if (onStair(s, x, z)) out.push(c);
    }
    return out;
  }

  /** Fußbodenhöhe unter einem Punkt. */
  groundY(p: Vec3): number {
    return groundHeight(this.storeys, this.stairs, p);
  }

  /** Von Zelle a auf Nachbarzelle b treten: auf eine Treppe kommt man nur an ihrem Fuß. */
  private canStep(a: number, b: number): boolean {
    if (!this.stairAt) return true;
    const sa = this.stairAt[a];
    const sb = this.stairAt[b];
    if (sa === sb) return true;
    if (sa && sb) return false;
    const s = this.stairs[(sa || sb) - 1];
    const c = this.center(sa ? a : b);
    const run = s.dir.endsWith('x') ? s.x1 - s.x0 : s.z1 - s.z0;
    return stairProgress(s, c.x, c.z) * run <= this.cfg.cellSize;
  }

  /** Gibt die Zellen eines Blocks frei (Tür geöffnet). */
  open(id: string): void {
    // Noch nicht erschienene Blöcke sind nicht gezählt – öffnen würde den Zähler unter 0 drücken und die Zellen sperren
    if (this.openIds.has(id) || this.hiddenIds.has(id)) return;
    const cells = this.cellsById.get(id);
    if (!cells) return;
    this.openIds.add(id);
    for (const c of cells) this.blockCount[c]--;
  }

  /** Erscheinenden Block sperren (Block.spawnOn). */
  spawn(id: string): void {
    if (!this.hiddenIds.delete(id)) return;
    for (const c of this.cellsById.get(id) ?? []) this.blockCount[c]++;
  }

  /** Sperrt der Block mit dieser Id gerade (nicht geöffnet und schon erschienen)? */
  blocks(id: string): boolean {
    return this.cellsById.has(id) && !this.openIds.has(id) && !this.hiddenIds.has(id);
  }

  isWalkable(p: Vec3, count = this.blockCount): boolean {
    const c = this.cellOf(p);
    return c !== null && count[c] === 0;
  }

  private areas: { version: number; label: Int32Array } | null = null;

  /** Hängen beide Stellen gerade zusammen? Schnell, weil die Karte nur nach dem Öffnen einer Tür neu eingeteilt wird. */
  connected(from: Vec3, to: Vec3): boolean {
    const a = this.nearestFree(from);
    const b = this.nearestFree(to);
    if (a === null || b === null) return false;
    const version = this.openIds.size * 1000 + this.hiddenIds.size;
    if (this.areas?.version !== version) this.areas = { version, label: this.labelAreas() };
    return this.areas.label[a] === this.areas.label[b];
  }

  private labelAreas(): Int32Array {
    const n = this.blockCount.length;
    const label = new Int32Array(n);
    const stack: number[] = [];
    for (let s = 0, area = 0; s < n; s++) {
      if (label[s] || this.blockCount[s] > 0) continue;
      label[s] = ++area;
      stack.push(s);
      while (stack.length) {
        const c = stack.pop()!;
        const visit = (k: number) => {
          if (label[k] || this.blockCount[k] > 0) return;
          label[k] = area;
          stack.push(k);
        };
        for (const k of this.links.get(c) ?? []) visit(k);
        const inLayer = c % this.layerSize;
        const x = inLayer % this.cols;
        if (x > 0 && this.canStep(c, c - 1)) visit(c - 1);
        if (x < this.cols - 1 && this.canStep(c, c + 1)) visit(c + 1);
        if (inLayer >= this.cols && this.canStep(c, c - this.cols)) visit(c - this.cols);
        if (inLayer < this.layerSize - this.cols && this.canStep(c, c + this.cols)) visit(c + this.cols);
      }
    }
    return label;
  }

  /** Route von `from` nach `to` als Wegpunktliste (ohne Startpunkt), oder null wenn unerreichbar. */
  findPath(from: Vec3, to: Vec3): Vec3[] | null {
    return this.pathSearch(from, to)(Infinity) ?? null;
  }

  /** Wegsuche in Stücken: jeder Aufruf prüft höchstens `limit` Felder. undefined = noch nicht fertig, null = kein Weg. */
  pathSearch(from: Vec3, to: Vec3, avoid: readonly Footprint[] = []): (limit: number) => Vec3[] | null | undefined {
    if (!avoid.length) return this.search(from, to, this.blockCount);
    // Aufgeschwenkte Türblätter stehen nur für den Wegweiser im Weg; führt nichts daran vorbei, gilt der normale Weg
    const search = (room: number) => {
      const count = this.blockCount.slice();
      for (const f of avoid) this.block(count, f, room);
      return this.search(from, to, count);
    };
    // Erst mit bequemem Abstand, an engen Stellen knapp vorbei; wer schon am Blatt lehnt, geht wenigstens nicht hindurch
    const tries = [() => search(0.12), () => search(0.05), () => search(-0.27), () => this.search(from, to, this.blockCount)];
    let run = tries.shift()!();
    return (limit) => {
      const path = run(limit);
      const next = path === null && tries.shift();
      if (!next) return path;
      run = next();
      return undefined;
    };
  }

  /** Felder unter einem gedrehten Rechteck sperren, mit Platz für die Spielfigur. */
  private block(count: Uint16Array, f: Footprint, extra: number): void {
    const s = this.cfg.cellSize;
    const layer = this.layerOf(f.pos);
    const room = this.cfg.agentRadius + extra;
    const [hx, hz] = [f.size.x / 2 + room, f.size.z / 2 + room];
    const r = Math.ceil(Math.hypot(hx, hz) / s);
    const px = Math.floor((f.pos.x - this.originX) / s);
    const pz = Math.floor((f.pos.z - this.originZ) / s);
    const [cos, sin] = [Math.cos(f.yaw), Math.sin(f.yaw)];
    for (let z = Math.max(0, pz - r); z <= Math.min(this.rows - 1, pz + r); z++) {
      for (let x = Math.max(0, px - r); x <= Math.min(this.cols - 1, px + r); x++) {
        const dx = this.originX + (x + 0.5) * s - f.pos.x;
        const dz = this.originZ + (z + 0.5) * s - f.pos.z;
        if (Math.abs(dx * cos - dz * sin) < hx && Math.abs(dx * sin + dz * cos) < hz) count[layer * this.layerSize + z * this.cols + x]++;
      }
    }
  }

  private search(from: Vec3, to: Vec3, blockCount: Uint16Array): (limit: number) => Vec3[] | null | undefined {
    const start = this.nearestFree(from);
    const goal = this.nearestFree(to);
    if (start === null || goal === null) return () => null;
    if (start === goal) return () => [this.clampToCell(to, goal)];

    // Innere Schleife ohne Hilfsfunktionen: große Karten haben über 100.000 Felder, und die Suche läuft mitten im Spiel
    const { cols, rows, layerSize, stairAt, links } = this;
    const n = blockCount.length;
    const g = new Float32Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const heap = new MinHeap();
    const goalX = (goal % layerSize) % cols;
    const goalZ = ((goal % layerSize) - goalX) / cols;
    const guess = (x: number, z: number): number => {
      const dx = x > goalX ? x - goalX : goalX - x;
      const dz = z > goalZ ? z - goalZ : goalZ - z;
      return dx > dz ? dx + (Math.SQRT2 - 1) * dz : dz + (Math.SQRT2 - 1) * dx;
    };
    g[start] = 0;
    heap.push(start, this.heuristic(start, goal));

    return (limit) => {
      while (heap.size > 0) {
        if (limit-- <= 0) return undefined;
        const cur = heap.pop();
        if (cur === goal) break;
        if (closed[cur]) continue;
        closed[cur] = 1;
        const inLayer = cur % layerSize;
        const cx = inLayer % cols;
        const cz = (inLayer - cx) / cols;
        const far = links.size > 0 ? links.get(cur) : undefined;
        if (far) {
          for (const ni of far) {
            if (closed[ni] || blockCount[ni] > 0 || g[cur] + 1 >= g[ni]) continue;
            g[ni] = g[cur] + 1;
            came[ni] = cur;
            heap.push(ni, g[ni] + this.heuristic(ni, goal));
          }
        }
        const west = cx > 0 && blockCount[cur - 1] === 0;
        const east = cx < cols - 1 && blockCount[cur + 1] === 0;
        const north = cz > 0 && blockCount[cur - cols] === 0;
        const south = cz < rows - 1 && blockCount[cur + cols] === 0;
        for (let dz = -1; dz <= 1; dz++) {
          const zFree = dz === 0 || (dz < 0 ? north : south);
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dz === 0) continue;
            const xFree = dx === 0 || (dx < 0 ? west : east);
            // keine Ecken schneiden
            if (!zFree || !xFree) continue;
            const ni = cur + dz * cols + dx;
            if (blockCount[ni] !== 0 || closed[ni]) continue;
            if (stairAt && stairAt[cur] !== stairAt[ni] && !this.canStep(cur, ni)) continue;
            const cost = g[cur] + (dx !== 0 && dz !== 0 ? Math.SQRT2 : 1);
            if (cost < g[ni]) {
              g[ni] = cost;
              came[ni] = cur;
              heap.push(ni, cost + guess(cx + dx, cz + dz));
            }
          }
        }
      }
      return this.trace(came, start, goal, to, blockCount);
    };
  }

  /** Gefundene Felder zu wenigen Wegpunkten glätten. */
  private trace(came: Int32Array, start: number, goal: number, to: Vec3, count: Uint16Array): Vec3[] | null {
    if (came[goal] === -1) return null;

    const cells: number[] = [];
    for (let c = goal; c !== start; c = came[c]) cells.push(c);
    cells.reverse();
    const raw = cells.map((c) => this.center(c));
    raw[raw.length - 1] = this.clampToCell(to, goal);
    if (!this.stairAt) return this.smooth(this.center(start), raw, count);
    // Treppen und Stockwerke getrennt glätten, damit niemand durch die Decke abkürzt
    const zone = (c: number) => (this.stairAt![c] ? -this.stairAt![c] : Math.floor(c / this.layerSize));
    const out: Vec3[] = [];
    let anchor = this.center(start);
    for (let i = 0; i < cells.length; ) {
      let j = i + 1;
      while (j < cells.length && zone(cells[j]) === zone(cells[i])) j++;
      const run = raw.slice(i, j);
      out.push(...(i === 0 && zone(start) === zone(cells[0]) ? this.smooth(anchor, run, count) : [run[0], ...this.smooth(run[0], run.slice(1), count)]));
      anchor = run[run.length - 1];
      i = j;
    }
    return out;
  }

  /** Prüft, ob die gerade Strecke a→b komplett über freie Zellen führt. */
  walkableLine(a: Vec3, b: Vec3, count = this.blockCount): boolean {
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(dist / (this.cfg.cellSize * 0.35)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (!this.isWalkable(vec3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t), count)) return false;
    }
    return true;
  }

  private smooth(start: Vec3, pts: Vec3[], count: Uint16Array): Vec3[] {
    const out: Vec3[] = [];
    let anchor = start;
    let i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !this.walkableLine(anchor, pts[j], count)) j--;
      out.push(pts[j]);
      anchor = pts[j];
      i = j + 1;
    }
    return out;
  }

  private heuristic(a: number, b: number): number {
    a %= this.layerSize;
    b %= this.layerSize;
    const ax = a % this.cols, az = (a - ax) / this.cols;
    const bx = b % this.cols, bz = (b - bx) / this.cols;
    const dx = Math.abs(ax - bx), dz = Math.abs(az - bz);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  }

  private free(x: number, z: number, layer: number): boolean {
    return x >= 0 && z >= 0 && x < this.cols && z < this.rows && this.blockCount[layer * this.layerSize + z * this.cols + x] === 0;
  }

  /** Ebene eines Punkts; auf einer Treppe die untere. */
  private layerOf(p: Vec3): number {
    if (this.storeys.length < 2) return 0;
    for (const s of this.stairs) if (onStair(s, p.x, p.z) && p.y >= s.y0 - 0.5 && p.y <= s.y1 + 1.4) return storeyOf(this.storeys, s.y0);
    return storeyOf(this.storeys, p.y);
  }

  private cellOf(p: Vec3): number | null {
    const x = Math.floor((p.x - this.originX) / this.cfg.cellSize);
    const z = Math.floor((p.z - this.originZ) / this.cfg.cellSize);
    if (x < 0 || z < 0 || x >= this.cols || z >= this.rows) return null;
    return this.layerOf(p) * this.layerSize + z * this.cols + x;
  }

  private center(c: number): Vec3 {
    const layer = Math.floor(c / this.layerSize);
    const x = (c % this.layerSize) % this.cols;
    const z = ((c % this.layerSize) - x) / this.cols;
    const p = vec3(this.originX + (x + 0.5) * this.cfg.cellSize, this.storeys[layer], this.originZ + (z + 0.5) * this.cfg.cellSize);
    const stair = this.stairAt?.[c];
    if (stair) p.y = stairHeight(this.stairs[stair - 1], p.x, p.z);
    return p;
  }

  /** Zielpunkt beibehalten, wenn er in der Zielzelle liegt, sonst Zellmitte. */
  private clampToCell(p: Vec3, cell: number): Vec3 {
    return this.cellOf(p) === cell ? vec3(p.x, this.groundY(p), p.z) : this.center(cell);
  }

  /** Nächste freie Zelle (Breitensuche in Ringen), max. ~3 m. */
  private nearestFree(p: Vec3): number | null {
    const px = Math.floor((p.x - this.originX) / this.cfg.cellSize);
    const pz = Math.floor((p.z - this.originZ) / this.cfg.cellSize);
    const maxR = Math.ceil(3 / this.cfg.cellSize);
    const layer = this.layerOf(p);
    for (let r = 0; r <= maxR; r++) {
      let best: number | null = null;
      let bestD = Infinity;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          if (!this.free(px + dx, pz + dz, layer)) continue;
          const d = dx * dx + dz * dz;
          if (d < bestD) { bestD = d; best = layer * this.layerSize + (pz + dz) * this.cols + px + dx; }
        }
      }
      if (best !== null) return best;
    }
    return null;
  }

  private cellsUnder(b: Block, r = this.cfg.agentRadius): number[] {
    const x0 = Math.floor((b.pos.x - b.size.x / 2 - r - this.originX) / this.cfg.cellSize);
    const x1 = Math.floor((b.pos.x + b.size.x / 2 + r - this.originX) / this.cfg.cellSize - 1e-6);
    const z0 = Math.floor((b.pos.z - b.size.z / 2 - r - this.originZ) / this.cfg.cellSize);
    const z1 = Math.floor((b.pos.z + b.size.z / 2 + r - this.originZ) / this.cfg.cellSize - 1e-6);
    const out: number[] = [];
    for (let z = Math.max(0, z0); z <= Math.min(this.rows - 1, z1); z++)
      for (let x = Math.max(0, x0); x <= Math.min(this.cols - 1, x1); x++) out.push(z * this.cols + x);
    return out;
  }
}

/** Binärer Min-Heap für A*. */
class MinHeap {
  private readonly ids: number[] = [];
  private readonly prio: number[] = [];
  get size(): number {
    return this.ids.length;
  }
  push(id: number, p: number): void {
    const { ids, prio } = this;
    let i = ids.length;
    ids.push(id);
    prio.push(p);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (prio[parent] <= p) break;
      ids[i] = ids[parent];
      prio[i] = prio[parent];
      i = parent;
    }
    ids[i] = id;
    prio[i] = p;
  }
  pop(): number {
    const { ids, prio } = this;
    const top = ids[0];
    const id = ids.pop()!;
    const p = prio.pop()!;
    const n = ids.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        let best = p;
        if (l < n && prio[l] < best) {
          m = l;
          best = prio[l];
        }
        if (r < n && prio[r] < best) m = r;
        if (m === i) break;
        ids[i] = ids[m];
        prio[i] = prio[m];
        i = m;
      }
      ids[i] = id;
      prio[i] = p;
    }
    return top;
  }
}
