import * as THREE from 'three';
import { boxModel, type BoxPart } from './boxModel';

/**
 * Boden und Straßennetz rund um den Tatort. Aus den vorhandenen Straßen entsteht ein Raster mit Häuserblöcken; Fahrbahn, Gehwege,
 * Zufahrten und Grünflächen werden einmal in eine Karte gezeichnet. So liegt das Gebäude in einer Stadt statt in einer leeren Fläche.
 */
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Road {
  axis: 'x' | 'z';
  /** Lage der Mitte quer zur Fahrtrichtung. */
  at: number;
  width: number;
  /** Schon vorhandene Straße mit eigenen Laternen und Verkehr. */
  own: boolean;
}

export interface CityPlan {
  roads: Road[];
  houses: { x: number; z: number; w: number; d: number; tall: number; shop: boolean }[];
  trees: { x: number; z: number; scale: number }[];
  hedges: (Rect & { h: number })[];
  lamps: { x: number; z: number; armX: number; armZ: number }[];
  parked: { x: number; z: number; rotY: number }[];
  /** Zufahrten vom Vorplatz zur Straße. */
  aprons: Rect[];
  /** Das eigene Grundstück bis zu den Gehwegen. */
  lot: Rect;
}

export interface CityInput {
  roads: Road[];
  /** Böden der Mission im Erdgeschoss; `drive` = befahrbarer Vorplatz. */
  floors: (Rect & { drive: boolean })[];
  /** Schon belegte Flächen (handgesetzte Häuser, Bahndamm …). */
  taken: Rect[];
  /** Rasen um das Haus statt gepflastertem Platz. */
  lawn: boolean;
  /** Größeres Grundstück als nur die Böden (Museumspark). */
  site?: Rect;
  /** So weit reicht das Land (Hafen). */
  maxZ?: number;
  rng: () => number;
}

export const WALK = 3;
const GRID = 46;
const REACH = 128;

const overlaps = (a: Rect, b: Rect, gap = 0) => a.x0 < b.x1 + gap && a.x1 > b.x0 - gap && a.z0 < b.z1 + gap && a.z1 > b.z0 - gap;
const bounds = (rects: readonly Rect[]): Rect => ({
  x0: Math.min(...rects.map((r) => r.x0)), x1: Math.max(...rects.map((r) => r.x1)), z0: Math.min(...rects.map((r) => r.z0)), z1: Math.max(...rects.map((r) => r.z1)),
});
export const roadRect = (r: Road, reach = 232): Rect => (r.axis === 'x'
  ? { x0: -reach, x1: reach, z0: r.at - r.width / 2, z1: r.at + r.width / 2 }
  : { x0: r.at - r.width / 2, x1: r.at + r.width / 2, z0: -reach, z1: reach });

/** Straßen auf beiden Seiten ergänzen, bis das Raster den sichtbaren Bereich füllt; das Grundstück bleibt frei. */
function fillRoads(given: Road[], lot: Rect): Road[] {
  const out = [...given];
  for (const axis of ['x', 'z'] as const) {
    const [lo, hi] = axis === 'x' ? [lot.z0, lot.z1] : [lot.x0, lot.x1];
    const own = () => out.filter((r) => r.axis === axis).map((r) => r.at).sort((a, b) => a - b);
    // Erst je eine Straße neben dem Grundstück, dann im festen Abstand weiter
    if (!own().some((a) => a < lo)) out.push({ axis, at: lo - 17, width: 9, own: false });
    if (!own().some((a) => a > hi)) out.push({ axis, at: hi + 17, width: 9, own: false });
    for (let a = own()[0] - GRID; a > -REACH - 20; a -= GRID) out.push({ axis, at: a, width: 9, own: false });
    for (let a = own().at(-1)! + GRID; a < REACH + 20; a += GRID) out.push({ axis, at: a, width: 9, own: false });
  }
  return out;
}

export function planCity(input: CityInput): CityPlan {
  const { floors, taken, rng, lawn, maxZ = Infinity } = input;
  const site = input.site ?? bounds(floors);
  const roads = fillRoads(input.roads, site);
  const xs = roads.filter((r) => r.axis === 'z').sort((a, b) => a.at - b.at);
  const zs = roads.filter((r) => r.axis === 'x').sort((a, b) => a.at - b.at);
  const plan: CityPlan = { roads, houses: [], trees: [], hedges: [], lamps: [], parked: [], aprons: [], lot: site };
  const roadRects = roads.map((r) => roadRect(r));
  const onRoad = (r: Rect, gap = 0) => roadRects.some((q) => overlaps(r, q, gap));

  // Zufahrt: vom befahrbaren Vorplatz auf dem kürzesten Weg zur nächsten Straße
  for (const f of floors) {
    if (!f.drive) continue;
    const ways = roads.flatMap((r) => {
      if (r.axis === 'x') return [r.at < f.z0 ? { d: f.z0 - r.at, a: { x0: f.x0, x1: f.x1, z0: r.at + r.width / 2, z1: f.z0 } } : { d: r.at - f.z1, a: { x0: f.x0, x1: f.x1, z0: f.z1, z1: r.at - r.width / 2 } }];
      return [r.at < f.x0 ? { d: f.x0 - r.at, a: { x0: r.at + r.width / 2, x1: f.x0, z0: f.z0, z1: f.z1 } } : { d: r.at - f.x1, a: { x0: f.x1, x1: r.at - r.width / 2, z0: f.z0, z1: f.z1 } }];
    }).filter((w) => w.d > 0 && !floors.some((o) => o !== f && !o.drive && overlaps(w.a, o, -0.3)));
    const best = ways.sort((a, b) => a.d - b.d)[0];
    if (!best) continue;
    // Höchstens 11 m breit, damit der Gehweg nicht ganz verschwindet
    const a = best.a;
    const alongX = a.z1 - a.z0 < best.d && (a.z0 >= f.z1 - 0.01 || a.z1 <= f.z0 + 0.01);
    const [p, q] = alongX ? (['x0', 'x1'] as const) : (['z0', 'z1'] as const);
    const mid = (a[p] + a[q]) / 2;
    const half = Math.min(5.5, (a[q] - a[p]) / 2);
    if (a.x1 - a.x0 > 0.05 && a.z1 - a.z0 > 0.05) plan.aprons.push({ ...a, [p]: mid - half, [q]: mid + half });
  }

  const free = (r: Rect, gap = 0) => r.z1 < maxZ && !floors.some((f) => overlaps(r, f, gap)) && !taken.some((t) => overlaps(r, t, 0.4)) && !plan.aprons.some((a) => overlaps(r, a, 0.6));

  // ---------- Häuserblöcke ----------
  for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < zs.length; k++) {
    const block: Rect = { x0: xs[i].at + xs[i].width / 2 + WALK, x1: xs[i + 1].at - xs[i + 1].width / 2 - WALK, z0: zs[k].at + zs[k].width / 2 + WALK, z1: zs[k + 1].at - zs[k + 1].width / 2 - WALK };
    const mine = overlaps(block, site);
    if (mine) {
      plan.lot = overlaps(plan.lot, block) ? { x0: Math.min(plan.lot.x0, block.x0), x1: Math.max(plan.lot.x1, block.x1), z0: Math.min(plan.lot.z0, block.z0), z1: Math.max(plan.lot.z1, block.z1) } : plan.lot;
      continue;
    }
    const w = block.x1 - block.x0;
    const d = block.z1 - block.z0;
    if (w < 7 || d < 7) continue;
    const near = Math.hypot((block.x0 + block.x1) / 2 - (site.x0 + site.x1) / 2, (block.z0 + block.z1) / 2 - (site.z0 + site.z1) / 2);
    // Randbebauung: Häuser Wand an Wand entlang der Gehwege, dahinter ein Hof
    const depth = Math.min(12, w / 2, d / 2);
    const row = (alongX: boolean, from: number, to: number, line: number) => {
      for (let a = from; a < to - 5;) {
        let len = 9 + Math.floor(rng() * 4) * 2.4;
        if (to - a - len < 7) len = to - a;
        const dep = depth - (rng() < 0.3 ? 1.2 : 0);
        const r: Rect = alongX
          ? { x0: a, x1: a + len, z0: line > 0 ? block.z0 : block.z1 - dep, z1: line > 0 ? block.z0 + dep : block.z1 }
          : { x0: line > 0 ? block.x0 : block.x1 - dep, x1: line > 0 ? block.x0 + dep : block.x1, z0: a, z1: a + len };
        a += len;
        if (!free(r, 7) || rng() < 0.06) continue;
        // In der Nähe niedriger, zur Innenstadt hin höher: der Himmel bleibt sichtbar
        plan.houses.push({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, w: r.x1 - r.x0 - 0.06, d: r.z1 - r.z0 - 0.06, tall: Math.min(1, Math.max(0, (near - 45) / 90)) * (0.4 + rng() * 0.6) + rng() * 0.16, shop: rng() < 0.55 });
      }
    };
    row(true, block.x0, block.x1, 1);
    row(true, block.x0, block.x1, -1);
    if (d > depth * 2 + 8) {
      row(false, block.z0 + depth, block.z1 - depth, 1);
      row(false, block.z0 + depth, block.z1 - depth, -1);
    }
  }

  // ---------- Straßenraum: Laternen, Bäume, parkende Wagen ----------
  const crossing = (r: Road, along: number, gap: number) => roads.some((o) => o.axis !== r.axis && Math.abs(o.at - along) < o.width / 2 + gap);
  for (const r of roads) for (const side of [-1, 1]) {
    const line = r.at + side * (r.width / 2 + 0.75);
    for (let a = -90, n = 0; a <= 90; a += 5.6, n++) {
      const [x, z] = r.axis === 'x' ? [a, line] : [line, a];
      if (z > maxZ - 2 || Math.hypot(x, z) > 96 || crossing(r, a, 3.5)) continue;
      const spot: Rect = { x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 };
      if (!free(spot, 0.6) || onRoad(spot)) continue;
      const kind = (n + (side > 0 ? 2 : 0)) % 4;
      if (kind === 0) plan.lamps.push({ x, z, armX: r.axis === 'z' ? -side * 0.75 : 0, armZ: r.axis === 'x' ? -side * 0.75 : 0 });
      else if (kind === 2) plan.trees.push({ x, z, scale: 0.85 + rng() * 0.35 });
      if (kind !== 1 && !r.own && rng() < 0.5) {
        const lane = r.at + side * (r.width / 2 - 1.15);
        plan.parked.push(r.axis === 'x' ? { x: a, z: lane, rotY: side > 0 ? Math.PI / 2 : -Math.PI / 2 } : { x: lane, z: a, rotY: side > 0 ? 0 : Math.PI });
      }
    }
  }

  // ---------- Eigenes Grundstück: Hecke am Rand, Bäume auf dem Rasen ----------
  const lot = plan.lot;
  for (const [alongX, line] of [[true, lot.z0 + 0.5], [true, lot.z1 - 0.5], [false, lot.x0 + 0.5], [false, lot.x1 - 0.5]] as const) {
    const [from, to] = alongX ? [lot.x0, lot.x1] : [lot.z0, lot.z1];
    for (let a = from + 1; a + 3.6 < to; a += 4.4) {
      const h: Rect = alongX ? { x0: a, x1: a + 3.6, z0: line - 0.35, z1: line + 0.35 } : { x0: line - 0.35, x1: line + 0.35, z0: a, z1: a + 3.6 };
      if (free(h, 1.6) && !onRoad(h)) plan.hedges.push({ ...h, h: 0.85 });
    }
  }
  for (let n = 0; n < (input.site ? 70 : lawn ? 26 : 12); n++) {
    const x = lot.x0 + 2.5 + rng() * (lot.x1 - lot.x0 - 5);
    const z = lot.z0 + 2.5 + rng() * (lot.z1 - lot.z0 - 5);
    const t: Rect = { x0: x - 1.3, x1: x + 1.3, z0: z - 1.3, z1: z + 1.3 };
    if (free(t, 2.2) && !onRoad(t, 0.5) && !plan.trees.some((o) => Math.hypot(o.x - x, o.z - z) < 4.6)) plan.trees.push({ x, z, scale: 1 + rng() * 0.4 });
  }
  return plan;
}

// ---------------------------------------------------------------------------
// Zeichnen
// ---------------------------------------------------------------------------

function draw(plan: CityPlan, input: CityInput, half: number, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  const s = px / (half * 2);
  const { rng, floors, lawn } = input;
  g.setTransform(s, 0, 0, s, half * s, half * s);
  const fill = (r: Rect, color: string, grow = 0) => {
    g.fillStyle = color;
    g.fillRect(r.x0 - grow, r.z0 - grow, r.x1 - r.x0 + grow * 2, r.z1 - r.z0 + grow * 2);
  };
  const fine = s > 8;
  // Höfe der Häuserblöcke
  fill({ x0: -half, x1: half, z0: -half, z1: half }, '#45474a');
  const walks = '#77787a';
  const roads = plan.roads;
  // Gehwege als Band um jede Fahrbahn, Platten mit Fugen
  for (const r of roads) fill(roadRect(r, half), walks, WALK);
  // Grundstück: Rasen oder Platz, um das Haus ein Plattenstreifen
  fill(plan.lot, lawn ? '#3a5534' : '#6c6a66');
  if (fine && lawn) for (let n = 0; n < 2600; n++) {
    const x = plan.lot.x0 + rng() * (plan.lot.x1 - plan.lot.x0);
    const z = plan.lot.z0 + rng() * (plan.lot.z1 - plan.lot.z0);
    g.fillStyle = rng() < 0.5 ? 'rgba(20,40,18,.35)' : 'rgba(110,140,80,.22)';
    g.fillRect(x, z, 0.12 + rng() * 0.5, 0.12 + rng() * 0.3);
  }
  for (const f of floors) fill(f, walks, 2.2);
  for (const h of plan.hedges) fill(h, '#2b2620', 0.25);
  for (const t of plan.trees) {
    g.fillStyle = '#2b2620';
    g.fillRect(t.x - 0.7, t.z - 0.7, 1.4, 1.4);
  }
  // Fugen nur auf den Platten: alles, was nicht Rasen oder Hof ist
  if (fine) {
    g.save();
    g.beginPath();
    for (const r of roads) {
      const q = roadRect(r, half);
      g.rect(q.x0 - WALK, q.z0 - WALK, q.x1 - q.x0 + WALK * 2, q.z1 - q.z0 + WALK * 2);
    }
    for (const f of floors) g.rect(f.x0 - 2.2, f.z0 - 2.2, f.x1 - f.x0 + 4.4, f.z1 - f.z0 + 4.4);
    if (!lawn) g.rect(plan.lot.x0, plan.lot.z0, plan.lot.x1 - plan.lot.x0, plan.lot.z1 - plan.lot.z0);
    g.clip();
    for (let n = 0; n < 1500; n++) {
      const x = Math.floor((rng() * 2 - 1) * half);
      const z = Math.floor((rng() * 2 - 1) * half);
      g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.06)';
      g.fillRect(x, z, 1, 1);
    }
    g.strokeStyle = 'rgba(28,30,34,.2)';
    g.lineWidth = 0.05;
    g.beginPath();
    for (let a = -Math.floor(half); a <= half; a++) {
      g.moveTo(a, -half);
      g.lineTo(a, half);
      g.moveTo(-half, a);
      g.lineTo(half, a);
    }
    g.stroke();
    g.restore();
    // Kante zwischen Platten und Rasen
    if (lawn) {
    g.strokeStyle = '#8f9092';
    g.lineWidth = 0.14;
    for (const f of floors) g.strokeRect(f.x0 - 2.2, f.z0 - 2.2, f.x1 - f.x0 + 4.4, f.z1 - f.z0 + 4.4);
    for (const f of floors) fill(f, walks, 2.12);
    }
  }
  // Fahrbahnen: Bordrinne, Asphalt, Flicken, Markierung
  for (const r of roads) fill(roadRect(r, half), '#232529');
  for (const r of roads) fill(roadRect({ ...r, width: r.width - 0.7 }, half), '#33363a');
  for (const a of plan.aprons) fill(a, '#3b3d40');
  if (fine) {
    for (const r of roads) {
      const q = roadRect(r, half);
      g.save();
      g.beginPath();
      g.rect(q.x0, q.z0, q.x1 - q.x0, q.z1 - q.z0);
      g.clip();
      for (let n = 0; n < 70; n++) {
        const a = (rng() * 2 - 1) * half;
        const b = r.at + (rng() - 0.5) * r.width;
        const long = 1 + rng() * 6;
        const thin = 0.5 + rng() * 1.6;
        g.fillStyle = rng() < 0.6 ? 'rgba(18,19,22,.4)' : 'rgba(120,122,126,.12)';
        if (r.axis === 'x') g.fillRect(a, b, long, thin);
        else g.fillRect(b, a, thin, long);
      }
      // Reifenspuren
      g.fillStyle = 'rgba(12,13,15,.22)';
      for (const off of [-2.9, -1.4, 1.4, 2.9]) {
        if (r.axis === 'x') g.fillRect(-half, r.at + off - 0.2, half * 2, 0.4);
        else g.fillRect(r.at + off - 0.2, -half, 0.4, half * 2);
      }
      g.restore();
    }
  }
  const crosses = (r: Road, a: number, gap = 0) => roads.some((o) => o.axis !== r.axis && Math.abs(o.at - a) < o.width / 2 + gap);
  g.fillStyle = '#b9bab6';
  const bar = (r: Road, a: number, b: number, long: number, thin: number) => (r.axis === 'x' ? g.fillRect(a, b, long, thin) : g.fillRect(b, a, thin, long));
  for (const r of roads) {
    for (let a = -half; a < half; a += 6) if (!crosses(r, a + 1.5, 5)) bar(r, a, r.at - 0.07, 3, 0.14);
    // Zebrastreifen und Haltelinie an jeder Kreuzung
    for (const o of roads) {
      if (o.axis === r.axis) continue;
      for (const side of [-1, 1]) {
        const a = o.at + side * (o.width / 2 + 1.7);
        for (let b = r.at - r.width / 2 + 0.7; b < r.at + r.width / 2 - 0.6; b += 1) bar(r, a - 1.1, b, 2.2, 0.5);
        bar(r, a + side * 1.9 - 0.15, side > 0 ? r.at - r.width / 2 + 0.4 : r.at + 0.1, 0.3, r.width / 2 - 0.5);
      }
    }
  }
  if (fine) {
    // Kanaldeckel
    for (const r of roads) for (let a = -half + 9; a < half; a += 23) {
      if (crosses(r, a, 4)) continue;
      const [x, z] = r.axis === 'x' ? [a, r.at + 1.9] : [r.at + 1.9, a];
      g.fillStyle = '#1c1d20';
      g.beginPath();
      g.arc(x, z, 0.36, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#4b4d51';
      g.lineWidth = 0.05;
      g.stroke();
    }
    // Schmutzfahne am Fuß des Hauses: Gebäude steht auf dem Boden statt darüber zu schweben
    for (const f of floors) {
      if (f.drive) continue;
      for (let n = 5; n > 0; n--) fill(f, 'rgba(10,11,14,.07)', n * 0.16);
    }
    for (const h of plan.houses) for (let n = 4; n > 0; n--) fill({ x0: h.x - h.w / 2, x1: h.x + h.w / 2, z0: h.z - h.d / 2, z1: h.z + h.d / 2 }, 'rgba(10,11,14,.09)', n * 0.2);
  }
  return c;
}

/** Fläche ohne die ausgesparten Rechtecke, UV nach Weltkoordinaten. */
export function cutPlane(area: Rect, holes: readonly Rect[], y: number, half: number): THREE.BufferGeometry {
  const cuts = (lo: number, hi: number, vals: number[]) => [...new Set([lo, hi, ...vals.filter((v) => v > lo && v < hi)])].sort((a, b) => a - b);
  const xs = cuts(area.x0, area.x1, holes.flatMap((h) => [h.x0, h.x1]));
  const zs = cuts(area.z0, area.z1, holes.flatMap((h) => [h.z0, h.z1]));
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < zs.length; k++) {
    const mx = (xs[i] + xs[i + 1]) / 2;
    const mz = (zs[k] + zs[k + 1]) / 2;
    if (holes.some((h) => mx > h.x0 && mx < h.x1 && mz > h.z0 && mz < h.z1)) continue;
    const n = pos.length / 3;
    for (const [x, z] of [[xs[i], zs[k]], [xs[i], zs[k + 1]], [xs[i + 1], zs[k + 1]], [xs[i + 1], zs[k]]]) {
      pos.push(x, y, z);
      uv.push((x + half) / (half * 2), 1 - (z + half) / (half * 2));
      nor.push(0, 1, 0);
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Körnung für die Nähe: die Karte allein wäre dort verwaschen. */
function grain(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 178 + Math.random() * 66 - (Math.random() < 0.05 ? 60 : 0);
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const NEAR = 84;
const FAR = 232;
/** Oberkante des Bodens: bündig unter den Böden der Mission, damit am Gebäude keine Stufe entsteht. */
export const GROUND_Y = -0.012;
export const ROAD_Y = -0.07;

/** Nah- und Fernkarte samt Bordsteinen als fertige Gruppe. */
export function buildCityGround(plan: CityPlan, input: CityInput, disposables: { dispose(): void }[]): THREE.Group {
  const group = new THREE.Group();
  const holes = input.floors;
  const maxZ = input.maxZ ?? FAR;
  const detail = grain();
  const material = (half: number, px: number) => {
    const map = new THREE.CanvasTexture(draw(plan, input, half, px));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0 });
    m.customProgramCacheKey = () => 'cityGround';
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGrain = { value: detail };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;\nuniform sampler2D uGrain;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= texture2D(uGrain, vGround * 0.62).r * texture2D(uGrain, vGround * 0.071).r * 1.7;');
    };
    disposables.push(map, m);
    return m;
  };
  const near = material(NEAR, 2048);
  const far = material(FAR, 1024);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.receiveShadow = true;
    mesh.userData.noBatch = true;
    group.add(mesh);
    disposables.push(geo);
  };
  const roads = plan.roads.map((r) => roadRect(r, FAR));
  const area = (h: number): Rect => ({ x0: -h, x1: h, z0: -h, z1: Math.min(h, maxZ) });
  // Fahrbahnen liegen tiefer als Gehweg und Grundstück
  add(cutPlane(area(NEAR), [...holes, ...roads], GROUND_Y, NEAR), near);
  add(cutPlane(area(NEAR), holes, ROAD_Y, NEAR), near);
  add(cutPlane(area(FAR), [area(NEAR)], ROAD_Y, FAR), far);
  disposables.push(detail);
  return group;
}

/** Bordsteine entlang der Fahrbahnen, unterbrochen an Kreuzungen und Zufahrten. */
export function kerbs(plan: CityPlan, input: CityInput): { x: number; y: number; z: number; sx: number; sy: number; sz: number; color: number }[] {
  const out: ReturnType<typeof kerbs> = [];
  for (const r of plan.roads) for (const side of [-1, 1]) {
    const line = r.at + side * (r.width / 2 + 0.08);
    const stops = [
      ...plan.roads.filter((o) => o.axis !== r.axis).map((o) => [o.at - o.width / 2, o.at + o.width / 2]),
      ...[...plan.aprons, ...input.floors].filter((a) => (r.axis === 'x' ? a.z0 - 0.3 < line && a.z1 + 0.3 > line : a.x0 - 0.3 < line && a.x1 + 0.3 > line)).map((a) => (r.axis === 'x' ? [a.x0, a.x1] : [a.z0, a.z1])),
    ].sort((a, b) => a[0] - b[0]);
    let from = -NEAR;
    const end = r.axis === 'z' ? Math.min(NEAR, input.maxZ ?? NEAR) : NEAR;
    if (r.axis === 'x' && line > (input.maxZ ?? Infinity)) continue;
    for (const [a, b] of [...stops, [end, end]]) {
      const to = Math.min(a, end);
      if (to - from > 0.3) {
        const mid = (from + to) / 2;
        out.push({ x: r.axis === 'x' ? mid : line, y: -0.03, z: r.axis === 'x' ? line : mid, sx: r.axis === 'x' ? to - from : 0.16, sy: 0.09, sz: r.axis === 'x' ? 0.16 : to - from, color: 0x8d8f92 });
      }
      from = Math.max(from, b);
    }
  }
  // Vorplatz einfassen: flache Steinkante zwischen Asphalt und Platten, offen zur Zufahrt und zum Haus
  for (const f of input.floors) {
    if (!f.drive) continue;
    const rest = [...plan.aprons, ...input.floors.filter((o) => o !== f)];
    for (const [alongX, line] of [[true, f.z0], [true, f.z1], [false, f.x0], [false, f.x1]] as const) {
      const [from, to] = alongX ? [f.x0, f.x1] : [f.z0, f.z1];
      const stops = rest.filter((o) => (alongX ? o.z0 - 0.3 < line && o.z1 + 0.3 > line : o.x0 - 0.3 < line && o.x1 + 0.3 > line)).map((o) => (alongX ? [o.x0, o.x1] : [o.z0, o.z1])).sort((a, b) => a[0] - b[0]);
      let at = from;
      for (const [a, b] of [...stops, [to, to]]) {
        const end = Math.min(a, to);
        if (end - at > 0.3) {
          const mid = (at + end) / 2;
          out.push({ x: alongX ? mid : line, y: -0.02, z: alongX ? line : mid, sx: alongX ? end - at + 0.2 : 0.2, sy: 0.07, sz: alongX ? 0.2 : end - at + 0.2, color: 0x9a9b9c });
        }
        at = Math.max(at, b);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Wagen und Passanten für die Kulisse
// ---------------------------------------------------------------------------

/** Karosserie mit Haube, Heck, Radkästen und Rädern in Metern; Lack kommt aus der Instanzfarbe, Reifen bleiben dunkel. Räder bei y = 0. */
export function streetCarGeometry(): THREE.BufferGeometry {
  const w = 0xffffff;
  const tyre = 0x101113;
  return boxModel([
    [0, 0.5, 0, 1.78, 0.36, 4.2, w], [0, 0.72, 1.45, 1.7, 0.14, 1.2, w], [0, 0.72, -1.55, 1.7, 0.16, 1.0, w], [0, 1.3, -0.25, 1.4, 0.06, 1.5, w], [0, 0.34, 0, 1.7, 0.16, 4.3, 0x2a2c30],
    [0, 0.42, 2.12, 1.6, 0.18, 0.1, 0x2a2c30], [0, 0.42, -2.12, 1.6, 0.18, 0.1, 0x2a2c30],
    ...[-0.82, 0.82].flatMap((x) => [1.32, -1.32].map((z) => [x, 0.32, z, 0.24, 0.64, 0.64, tyre] as BoxPart)),
  ]);
}

export function streetCabinGeometry(): THREE.BufferGeometry {
  const g = boxModel([[0, 1.04, -0.25, 1.5, 0.48, 2.1, 0xffffff]]);
  // Scheiben schräg: Dachkante schmaler als der Fuß
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.1) p.setXYZ(i, p.getX(i) * 0.9, p.getY(i), -0.25 + (p.getZ(i) + 0.25) * 0.72);
  g.computeVertexNormals();
  return g;
}

/** Einfache Figur mit Kopf, Mantel, Beinen und Armen; Mantel nimmt die Instanzfarbe an. */
export function streetPersonGeometry(): THREE.BufferGeometry {
  return boxModel([
    [0, 1.13, 0, 0.42, 0.62, 0.25, 0xffffff], [0, 0.78, 0, 0.4, 0.2, 0.26, 0xdddddd], [0, 1.62, 0, 0.2, 0.24, 0.22, 0xc99a7a], [0, 1.75, -0.02, 0.22, 0.09, 0.24, 0x2a211c],
    [-0.26, 1.08, 0.02, 0.1, 0.6, 0.14, 0xe8e8e8], [0.26, 1.08, -0.02, 0.1, 0.6, 0.14, 0xe8e8e8], [-0.1, 0.36, 0.07, 0.15, 0.72, 0.17, 0x23262c], [0.1, 0.36, -0.07, 0.15, 0.72, 0.17, 0x23262c],
  ]);
}
