import * as THREE from 'three';
import type { MissionDefinition } from '../core/mission';
import { createStructuredCeiling } from './models/furnishings';
import { dice, type Part } from './models/modelParts';
import { partsMesh } from './models/shopModels';

/** Grundfläche eines Raums auf einem Stockwerk; `top` = Oberkante seiner Wände. */
export interface RoofRect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  floor: number;
  top: number;
  /** Hat die Karte hier schon eine gestaltete Decke? */
  ceiling: boolean;
}

/** Karten ohne Dach: Tunnel. Sektor 4 ist ein Hof, dort hat nur das Zollbüro eines. */
const NO_ROOF = new Set(['m02-konvoi', 'm04-sektor4']);
const CUSTOMS: RoofRect = { x0: 16, x1: 28, z0: -22, z1: -12, floor: 0, top: 3, ceiling: true };

const TRIM: Record<string, string> = {
  's01-tankstelle': '#b8322c', 's02-supermarkt': '#2f7a4d', 's03-juwelier': '#3c4a5e', 's04-pfandhaus': '#7a5a28', 's05-elektromarkt': '#28618a', 's06-postamt': '#a37a1c', 's07-stadtbank': '#38544a', 's08-depot': '#4c555b', 's09-hotel': '#8a7448', 'm01-lindenhof': '#6d6a62', 'm03-kronberg': '#8f8570', 'm05-vandenberg': '#4b4f58',
  'm06-coldvault': '#3f5664', 'm07-mirage': '#7a5a2a', 'm08-belvedere': '#9a9486', 'm09-muenzamt': '#6b5a4a', 'm10-reserve': '#8c8a80',
};

/** Alle überdachten Räume einer Karte, je Stockwerk; Treppenläufe zählen auf jeder Etage mit, die sie berühren. */
export function roofRects(m: MissionDefinition): RoofRect[] {
  if (m.id === 'm04-sektor4') return [CUSTOMS];
  if (NO_ROOF.has(m.id)) return [];
  const walls = m.blocks.filter((b) => b.kind === 'wall' && !b.spawnOn && !b.id?.startsWith('road') && b.size.y > 2.2);
  const rects: Omit<RoofRect, 'top'>[] = m.blocks
    .filter((b) => b.kind === 'floor' && !b.id && !b.spawnOn)
    .map((b) => ({ x0: b.pos.x - b.size.x / 2, x1: b.pos.x + b.size.x / 2, z0: b.pos.z - b.size.z / 2, z1: b.pos.z + b.size.z / 2, floor: Math.round((b.pos.y + b.size.y / 2) * 100) / 100, ceiling: !b.surface && !m.id.startsWith('s') }));
  for (const s of m.stairs ?? []) {
    for (const floor of m.storeys ?? [0]) if (floor >= s.y0 && rects.some((r) => r.floor === floor && r.z1 > s.z0 && r.x0 < s.x1 + 0.1 && r.x1 > s.x0 - 0.1)) rects.push({ x0: s.x0, x1: s.x1, z0: s.z0 - 0.15, z1: s.z1 + 0.15, floor, ceiling: false });
  }
  const out: RoofRect[] = [];
  for (const r of rects) {
    // Häufigste Wandhöhe nach Wandlänge: angrenzende höhere Anbauten verfälschen sie so nicht.
    const tops = new Map<number, number>();
    for (const w of walls) {
      if (Math.abs(w.pos.y - w.size.y / 2 - r.floor) > 0.3) continue;
      const lx = Math.min(r.x1 + 0.2, w.pos.x + w.size.x / 2) - Math.max(r.x0 - 0.2, w.pos.x - w.size.x / 2);
      const lz = Math.min(r.z1 + 0.2, w.pos.z + w.size.z / 2) - Math.max(r.z0 - 0.2, w.pos.z - w.size.z / 2);
      if (lx <= 0 || lz <= 0) continue;
      const top = Math.round((w.pos.y + w.size.y / 2) * 100) / 100;
      tops.set(top, (tops.get(top) ?? 0) + Math.max(lx, lz));
    }
    const best = [...tops].sort((a, b) => b[1] - a[1])[0];
    if (best) out.push({ ...r, top: best[0] });
  }
  return out;
}

const inside = (r: RoofRect, x: number, z: number, grow = 0.02) => x > r.x0 - grow && x < r.x1 + grow && z > r.z0 - grow && z < r.z1 + grow;

/** Zusammenhängende Kantenstücke, an denen `free` gilt (Kante, Anfang, Ende). */
function freeEdges(r: RoofRect, free: (x: number, z: number, nx: number, nz: number) => boolean): { x0: number; x1: number; z0: number; z1: number; nx: number; nz: number }[] {
  const out: ReturnType<typeof freeEdges> = [];
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const from = nx ? r.z0 : r.x0;
    const to = nx ? r.z1 : r.x1;
    const at = nx > 0 ? r.x1 : nx < 0 ? r.x0 : nz > 0 ? r.z1 : r.z0;
    const n = Math.max(1, Math.round((to - from) / 0.2));
    let start = -1;
    for (let i = 0; i <= n; i++) {
      const t = from + ((i + 0.5) * (to - from)) / n;
      const ok = i < n && (nx ? free(at, t, nx, nz) : free(t, at, nx, nz));
      if (ok && start < 0) start = i;
      if (!ok && start >= 0) {
        const a = from + (start * (to - from)) / n;
        const b = from + (i * (to - from)) / n;
        out.push(nx ? { x0: at, x1: at, z0: a, z1: b, nx, nz } : { x0: a, x1: b, z0: at, z1: at, nx, nz });
        start = -1;
      }
    }
  }
  return out;
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string): Part => [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, color];

/** Decken für Räume ohne eigene und ein Flachdach mit Attika, Lüftern und Oberlichtern auf jedem Gebäude. */
export function buildRoofs(m: MissionDefinition): THREE.Group {
  const root = new THREE.Group();
  const rects = roofRects(m);
  const storeys = [...new Set(rects.map((r) => r.floor))].sort((a, b) => a - b);
  const above = (r: RoofRect, x: number, z: number): RoofRect | undefined => rects.find((o) => o.floor === storeys[storeys.indexOf(r.floor) + 1] && inside(o, x, z));
  const trim = TRIM[m.id] ?? '#7d8084';
  const parts: Part[] = [];
  const roll = dice(m.id.length * 31 + m.id.charCodeAt(1) * 7 + m.id.charCodeAt(2));
  for (const r of rects) {
    const cx = (r.x0 + r.x1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    const cover = above(r, cx, cz);
    const roofed = !cover || !above(r, r.x0 + 0.3, r.z0 + 0.3) || !above(r, r.x1 - 0.3, r.z1 - 0.3);
    // Über Treppen bleibt der Durchbruch offen
    const higher = storeys[storeys.indexOf(r.floor) + 1];
    const slab = m.blocks.some((b) => b.kind === 'floor' && !b.id && Math.abs(b.pos.y + b.size.y / 2 - higher) < 0.05 && Math.abs(b.pos.x - cx) < b.size.x / 2 + 0.01 && Math.abs(b.pos.z - cz) < b.size.z / 2 + 0.01);
    if (!r.ceiling && (!cover || slab)) {
      const y = cover ? Math.min(r.top - 0.02, cover.floor - 0.22) : r.top - 0.02;
      root.add(createStructuredCeiling(cx, cz, r.x1 - r.x0 - 0.01, r.z1 - r.z0 - 0.01, y, Math.min(3.2, r.z1 - r.z0, r.x1 - r.x0), r.floor < 0 ? 0x3d4148 : 0x474b54));
    }
    if (r.floor < 0) continue; // Keller
    if (roofed) {
      const y = r.top + 0.04;
      const same = (x: number, z: number) => rects.some((o) => o !== r && o.floor === r.floor && inside(o, x, z) && o.top > r.top - 0.3);
      const grow = (nx: number, nz: number, x: number, z: number) => (same(x + nx * 0.4, z + nz * 0.4) ? 0 : 0.14);
      parts.push(box(r.x0 - grow(-1, 0, r.x0, cz), r.x1 + grow(1, 0, r.x1, cz), y, y + 0.22, r.z0 - grow(0, -1, cx, r.z0), r.z1 + grow(0, 1, cx, r.z1), '#4a4d51'));
      for (const e of freeEdges(r, (x, z, nx, nz) => !same(x + nx * 0.4, z + nz * 0.4) && !above(r, x - nx * 0.2, z - nz * 0.2))) {
        const [ox0, ox1] = e.nx > 0 ? [-0.14, 0.24] : e.nx < 0 ? [-0.24, 0.14] : [0, 0];
        const [oz0, oz1] = e.nz > 0 ? [-0.14, 0.24] : e.nz < 0 ? [-0.24, 0.14] : [0, 0];
        const ends = e.nx ? 0 : 0.24;
        parts.push(box(e.x0 + ox0 - ends, e.x1 + ox1 + ends, r.top + 0.012, r.top + 0.62, e.z0 + oz0, e.z1 + oz1, trim));
        parts.push(box(e.x0 + ox0 - ends - 0.05, e.x1 + ox1 + ends + 0.05, r.top + 0.62, r.top + 0.7, e.z0 + oz0 - 0.05, e.z1 + oz1 + 0.05, '#b4b6b8'));
      }
      // Dachaufbauten mit Abstand zu Rand und Obergeschoss
      const w = r.x1 - r.x0;
      const d = r.z1 - r.z0;
      const top = y + 0.22;
      const spots: [number, number][] = [];
      const count = Math.min(9, Math.floor((w * d) / 70));
      for (let i = 0; i < count * 6 && spots.length < count; i++) {
        const x = r.x0 + 2 + roll() * (w - 4);
        const z = r.z0 + 2 + roll() * (d - 4);
        if ([-2, 0, 2].some((a) => [-2, 0, 2].some((b) => above(r, x + a, z + b)))) continue;
        if (spots.some(([a, b]) => Math.hypot(a - x, b - z) < 4)) continue;
        spots.push([x, z]);
        const kind = spots.length % 3;
        if (kind === 1) {
          parts.push([x, top + 0.06, z, 2, 0.12, 1.3, '#2e3135'], [x, top + 0.62, z, 1.8, 1, 1.1, '#c3c7ca'], [x, top + 1.15, z, 1.86, 0.06, 1.16, '#8f959a']);
          for (const k of [-0.45, 0.45]) parts.push([x + k, top + 1.19, z, 0.66, 0.03, 0.66, '#2a2d30'], [x + k, top + 1.21, z, 0.6, 0.02, 0.08, '#70767b'], [x + k, top + 1.212, z, 0.08, 0.02, 0.6, '#70767b']);
          for (let k = 0; k < 6; k++) parts.push([x - 0.7 + k * 0.28, top + 0.62, z + 0.56, 0.2, 0.7, 0.02, '#7e858a']);
        } else if (kind === 2) {
          parts.push([x, top + 0.16, z, 2.4, 0.32, 1.6, '#9ba0a4'], [x, top + 0.35, z, 2.2, 0.06, 1.4, '#a9c6d6']);
          for (const k of [-0.55, 0, 0.55]) parts.push([x + k, top + 0.385, z, 0.05, 0.02, 1.42, '#e2e5e7']);
        } else {
          parts.push([x, top + 0.45, z, 0.34, 0.9, 0.34, '#a4aaaf'], [x, top + 0.94, z, 0.6, 0.08, 0.6, '#7d8388'], [x + 1, top + 0.2, z + 0.4, 0.16, 0.4, 0.16, '#5c6166'], [x + 1, top + 0.44, z + 0.4, 0.3, 0.06, 0.3, '#5c6166']);
        }
      }
    }
    // Geschossband: schließt außen die Fuge zwischen Dach und Fußboden darüber
    if (r.floor > 0) {
      const below = rects.filter((o) => o.floor === storeys[storeys.indexOf(r.floor) - 1]);
      const under = (x: number, z: number) => below.find((o) => inside(o, x, z));
      const same = (x: number, z: number) => rects.some((o) => o !== r && o.floor === r.floor && inside(o, x, z));
      const base = Math.min(...below.map((o) => o.top)) + 0.05;
      for (const e of freeEdges(r, (x, z, nx, nz) => !same(x + nx * 0.4, z + nz * 0.4) && (under(x - nx * 0.2, z - nz * 0.2)?.top ?? 0) < r.floor - 0.1)) {
        parts.push(box(e.x0 - (e.nx ? 0.16 : 0.158), e.x1 + (e.nx ? 0.16 : 0.158), base, r.floor + 0.02, e.z0 - (e.nz ? 0.16 : 0), e.z1 + (e.nz ? 0.16 : 0), trim));
      }
    }
  }
  if (parts.length) {
    const mesh = partsMesh(parts);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return root;
}
