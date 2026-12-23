import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleId } from '../../core/headquarters';
import { roundProfile, studioEnvironment, type Pt } from '../weapons/forge';

/**
 * Fahrzeuge aus durchgehenden Blechflächen: Unterteil und Kabine entstehen als Querschnitte entlang der Länge
 * (mit echten Radläufen), Scheiben, Fugen und Leuchten liegen genau auf diesen Flächen.
 * Ursprung = Boden unter der Wagenmitte, Front nach +z. Eigene Entwürfe ohne Vorbildmarke.
 */

export type CarId = VehicleId | 'streife';
type P2 = readonly [number, number];
type Mat = 'paint' | 'glass' | 'metal' | 'matte' | 'head' | 'tail' | 'blue' | 'cargo';

interface CarSpec {
  color: string;
  l: number;
  w: number;
  sill: number;
  /** Oberkante des Unterteils (Haube, Schulter, Heck) von hinten nach vorn. */
  top: P2[];
  /** Radmitte vorn und hinten, Radhalbmesser. */
  axles: P2;
  wheel: number;
  /** Kabine: Fuß/Dach hinten, Dach/Fuß vorn. */
  cab: readonly [rearFoot: number, rearTop: number, frontTop: number, frontFoot: number];
  roof: number;
  /** Halbe Breite der Kabine an Gürtellinie und Dach. */
  cabW: P2;
  windows: Pt[][];
  /** Türfugen (z) und Griffe (z). */
  seams: number[];
  handles: number[];
  rim: 'steel' | 'spoke' | 'disc' | 'rally';
}

const SPECS: Record<CarId, CarSpec> = {
  kastenwagen: {
    color: '#b9bdb8', l: 4.95, w: 1.96, sill: 0.3, wheel: 0.34, axles: [1.62, -1.48], roof: 2.18, cabW: [0.95, 0.86],
    top: [[-2.47, 1.12], [1.35, 1.14], [1.75, 1.1], [2.2, 1.03], [2.38, 0.97], [2.45, 0.9], [2.475, 0.84]],
    cab: [-2.46, -2.4, 0.85, 1.78],
    windows: [[[0.32, 1.22, 0.03], [1.42, 1.22, 0.05], [0.86, 1.86, 0.06], [0.32, 1.86, 0.04]]],
    seams: [0.24, 1.36, -1.12], handles: [0.42, -0.02], rim: 'steel',
  },
  kombi: {
    color: '#41614f', l: 4.66, w: 1.8, sill: 0.26, wheel: 0.325, axles: [1.44, -1.32], roof: 1.47, cabW: [0.82, 0.64],
    top: [[-2.33, 0.86], [-2.2, 0.9], [0.95, 0.92], [1.6, 0.885], [2.05, 0.83], [2.24, 0.77], [2.31, 0.71], [2.33, 0.66]],
    cab: [-2.26, -1.92, 0.02, 0.98],
    windows: [[[-0.02, 0.96, 0.02], [0.78, 0.96, 0.06], [0.1, 1.36, 0.07], [-0.02, 1.37, 0.02]], [[-0.98, 0.96, 0.02], [-0.1, 0.96, 0.02], [-0.1, 1.37, 0.02], [-0.98, 1.37, 0.02]], [[-2.0, 0.98, 0.04], [-1.06, 0.96, 0.02], [-1.06, 1.37, 0.02], [-1.82, 1.36, 0.06]]],
    seams: [0.9, -0.06, -1.02], handles: [0.08, -0.86], rim: 'spoke',
  },
  limousine: {
    color: '#15171c', l: 5.22, w: 1.92, sill: 0.25, wheel: 0.35, axles: [1.66, -1.46], roof: 1.45, cabW: [0.86, 0.66],
    top: [[-2.61, 0.84], [-2.5, 0.93], [-1.6, 0.96], [0.95, 0.94], [1.8, 0.92], [2.3, 0.87], [2.52, 0.82], [2.59, 0.76], [2.61, 0.71]],
    cab: [-1.78, -0.98, 0.12, 1.02],
    windows: [[[0.0, 0.99, 0.02], [0.8, 0.98, 0.06], [0.16, 1.35, 0.07], [0.0, 1.36, 0.02]], [[-0.98, 1.0, 0.02], [-0.07, 0.99, 0.02], [-0.07, 1.36, 0.02], [-0.86, 1.35, 0.07]], [[-1.42, 1.02, 0.03], [-1.05, 1.0, 0.02], [-0.95, 1.29, 0.04]]],
    seams: [0.96, -0.03, -1.05], handles: [0.12, -0.84], rim: 'disc',
  },
  rallye: {
    color: '#c23a20', l: 4.22, w: 1.82, sill: 0.28, wheel: 0.335, axles: [1.3, -1.24], roof: 1.4, cabW: [0.82, 0.62],
    top: [[-2.11, 0.84], [-2.0, 0.93], [-1.4, 0.93], [0.75, 0.9], [1.45, 0.85], [1.85, 0.79], [2.02, 0.73], [2.09, 0.67], [2.11, 0.62]],
    cab: [-1.94, -1.05, -0.1, 0.78],
    windows: [[[-0.42, 0.95, 0.02], [0.58, 0.94, 0.06], [-0.04, 1.3, 0.07], [-0.42, 1.31, 0.02]], [[-1.34, 0.98, 0.05], [-0.5, 0.95, 0.02], [-0.5, 1.31, 0.02], [-1.0, 1.29, 0.06]]],
    seams: [0.7, -0.46], handles: [-0.3], rim: 'rally',
  },
  streife: {
    color: '#e6e8ea', l: 4.76, w: 1.84, sill: 0.25, wheel: 0.335, axles: [1.48, -1.36], roof: 1.48, cabW: [0.84, 0.66],
    top: [[-2.38, 0.88], [-2.26, 0.93], [0.95, 0.94], [1.65, 0.9], [2.1, 0.84], [2.29, 0.78], [2.36, 0.72], [2.38, 0.67]],
    cab: [-2.32, -1.98, 0.02, 1.02],
    windows: [[[-0.02, 0.98, 0.02], [0.8, 0.98, 0.06], [0.1, 1.37, 0.07], [-0.02, 1.38, 0.02]], [[-0.98, 0.98, 0.02], [-0.1, 0.98, 0.02], [-0.1, 1.38, 0.02], [-0.98, 1.38, 0.02]], [[-2.06, 1.0, 0.04], [-1.06, 0.98, 0.02], [-1.06, 1.38, 0.02], [-1.88, 1.37, 0.06]]],
    seams: [0.92, -0.06, -1.02], handles: [0.08, -0.86], rim: 'spoke',
  },
};

const DARK = '#15171a';
const TRIM = '#24272b';
const CHROME = '#c3c8cd';

function curve(pts: readonly P2[], z: number): number {
  if (z <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [z1, y1] = pts[i];
    if (z > z1) continue;
    const [z0, y0] = pts[i - 1];
    return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
  }
  return pts[pts.length - 1][1];
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Sammelt Flächen je Material; Farben stecken in den Ecken, damit ein Wagen mit wenigen Zeichenaufrufen auskommt. */
class CarBody {
  private readonly parts = new Map<Mat, THREE.BufferGeometry[]>();
  readonly group = new THREE.Group();

  /** Solange gesetzt, zeigen neue Flächen nach innen (Innenseite der Karosserie). */
  inward = false;

  constructor(readonly s: CarSpec) {}

  add(mat: Mat, g: THREE.BufferGeometry, color = '#ffffff'): void {
    const flat = g.index ? g.toNonIndexed() : g;
    if (!flat.attributes.normal) flat.computeVertexNormals();
    for (const k of Object.keys(flat.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') flat.deleteAttribute(k);
    if (!flat.attributes.color) {
      const c = new THREE.Color(color);
      const n = flat.attributes.position.count;
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(a, i * 3);
      flat.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    if (this.inward) turnInside(flat);
    this.parts.set(mat, [...(this.parts.get(mat) ?? []), flat]);
  }

  box(mat: Mat, x: number, y: number, z: number, w: number, h: number, d: number, color: string, ry = 0, rx = 0): void {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    this.add(mat, g.translate(x, y, z), color);
  }

  /** Gleiches Teil links und rechts. */
  pair(mat: Mat, x: number, y: number, z: number, w: number, h: number, d: number, color: string, ry = 0, rx = 0): void {
    this.box(mat, x, y, z, w, h, d, color, ry, rx);
    this.box(mat, -x, y, z, w, h, d, color, -ry, rx);
  }

  /** Abgerundete Platte in der Vorderansicht (x, y), nach vorn gezogen. */
  plate(mat: Mat, pts: readonly Pt[], z: number, depth: number, color: string, mirror = false, ry = 0): void {
    const shape = new THREE.Shape(roundProfile(pts).map(([x, y]) => new THREE.Vector2(x, y)));
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
    for (const m of mirror ? [1, -1] : [1]) {
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelOffset: -0.006, bevelSegments: 1, curveSegments: 1 });
      g.translate(-cx, 0, 0).rotateY(ry).translate(cx, 0, z);
      if (m < 0) this.add(mat, mirrorX(g), color);
      else this.add(mat, g, color);
    }
  }

  // ── Flächen ────────────────────────────────────────────────────────────

  /** Halbe Breite an der Stelle z: Bug und Heck laufen eingezogen zu. */
  half(z: number): number {
    const { w, l } = this.s;
    const t = clamp01((Math.abs(z) - (l / 2 - 0.55)) / 0.55);
    return (w / 2) * (1 - 0.13 * t ** 2.4);
  }

  bottom(z: number): number {
    const { sill, axles, wheel, l } = this.s;
    const r = wheel + 0.065;
    let y = sill + 0.1 * clamp01((Math.abs(z) - (l / 2 - 0.35)) / 0.35);
    for (const a of axles) if (Math.abs(z - a) < r) y = Math.max(y, wheel + Math.sqrt(r * r - (z - a) ** 2));
    return y;
  }

  section(z: number): [number, number][] {
    const hw = this.half(z);
    const yb = this.bottom(z);
    const yt = curve(this.s.top, z);
    const ys = yt - 0.035;
    const h = curve(this.s.top, 0) - this.s.sill;
    const at = (f: number): number => Math.min(ys - 0.02, Math.max(yb + 0.004, this.s.sill + h * f));
    return [[hw * 0.7, yb], [hw * 0.965, yb], [hw * 0.985, at(0.12)], [hw * 0.998, at(0.42)], [hw, at(0.7)], [hw * 0.982, at(0.76)], [hw * 0.97, Math.max(at(0.88), ys - 0.03)], [hw * 0.93, ys + 0.018], [hw * 0.8, yt], [hw * 0.4, yt + 0.012], [0, yt + 0.018]];
  }

  /** Seitenblech: x zur Höhe y. */
  side(z: number, y: number): number {
    const s = this.section(z);
    for (let i = 2; i < 8; i++) {
      const [x0, y0] = s[i - 1];
      const [x1, y1] = s[i];
      if (y <= y1 && y1 > y0) return x0 + (x1 - x0) * clamp01((y - y0) / (y1 - y0));
    }
    return s[7][0];
  }

  cabX(y: number): number {
    const base = curve(this.s.top, this.s.cab[3]);
    const [a, b] = this.s.cabW;
    return a + (b - a) * ((y - base) / (this.s.roof - base));
  }

  loft(zs: readonly number[], section: (z: number) => [number, number][], color: (i: number) => string, crease = 0.5, skip: ((i: number, z: number) => boolean) | null = null, tailCap = true): THREE.BufferGeometry {
    const pos: number[] = [];
    const col: number[] = [];
    const c = new THREE.Color();
    const rings = zs.map((z) => {
      const h = section(z);
      return [...h.map(([x, y], i) => [x, y, z, i]), ...h.slice(0, -1).reverse().map(([x, y], i) => [-x, y, z, h.length - 2 - i])];
    });
    const tri = (a: number[], b: number[], d: number[], k: number): void => {
      c.set(color(k));
      for (const p of [a, b, d]) {
        pos.push(p[0], p[1], p[2]);
        col.push(c.r, c.g, c.b);
      }
    };
    const n = rings[0].length;
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i + 1 < n; i++) {
      const [a, b, d, e] = [rings[r][i], rings[r][i + 1], rings[r + 1][i + 1], rings[r + 1][i]];
      const k = Math.min(a[3], b[3]);
      if (skip?.(k, d[2])) continue;
      tri(a, b, d, k);
      tri(a, d, e, k);
    }
    // Stirnflächen
    for (const [ring, flip] of [[rings[0], true], [rings[rings.length - 1], false]] as const) {
      if (flip && !tailCap) continue;
      const m = [0, (ring[0][1] + ring[(n - 1) / 2][1]) / 2, ring[0][2], 0];
      for (let i = 0; i < n; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % n];
        if (flip) tri(m, b, a, 4);
        else tri(m, a, b, 4);
      }
    }
    let g: THREE.BufferGeometry = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g = toCreasedNormals(g, crease);
    return g;
  }

  /** Stück Seitenblech (z0…z1 × y0…y1) knapp über der Fläche, z. B. für Fugen, Streifen und Schriftzüge. */
  patch(z0: number, z1: number, y0: number, y1: number, lift = 0.003, nz = 6, ny = 5): THREE.BufferGeometry {
    const g = new THREE.PlaneGeometry(1, 1, nz, ny);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = z0 + (0.5 - p.getX(i)) * (z1 - z0);
      const y = y0 + (p.getY(i) + 0.5) * (y1 - y0);
      p.setXYZ(i, this.side(z, y) + lift, y, z);
    }
    g.computeVertexNormals();
    return g;
  }

  patchPair(mat: Mat, color: string, z0: number, z1: number, y0: number, y1: number, lift = 0.003): void {
    const r = this.s.wheel + 0.1;
    const hit = z1 - z0 > 0.3 && y0 < this.s.wheel + r ? this.s.axles.find((a) => a + r > z0 && a - r < z1) : undefined;
    if (hit !== undefined) {
      if (hit - r > z0) this.patchPair(mat, color, z0, hit - r, y0, y1, lift);
      if (hit + r < z1) this.patchPair(mat, color, hit + r, z1, y0, y1, lift);
      return;
    }
    const g = this.patch(z0, z1, y0, y1, lift, Math.max(2, Math.ceil(Math.abs(z1 - z0) / 0.12)));
    this.add(mat, mirrorX(g), color);
    this.add(mat, g, color);
  }

  /** Fläche auf der Kabinenseite. */
  pane(mat: Mat, color: string, pts: readonly Pt[], lift: number): void {
    const g = new THREE.ShapeGeometry(new THREE.Shape(roundProfile(pts).map(([z, y]) => new THREE.Vector2(z, y))));
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getX(i);
      const y = p.getY(i);
      p.setXYZ(i, this.cabX(y) + lift, y, z);
    }
    const idx = g.index!;
    // Zeichenebene (z, y) blickt nach −x: Drehsinn umkehren
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i);
      idx.setX(i, idx.getX(i + 1));
      idx.setX(i + 1, a);
    }
    g.computeVertexNormals();
    this.add(mat, mirrorX(g), color);
    this.add(mat, g, color);
  }

  /** Front- oder Heckscheibe zwischen Fuß und Dach. */
  screen(foot: number, top: number, t0: number, t1: number, inset: number, mat: Mat, color: string, lift: number): void {
    const y0 = curve(this.s.top, foot);
    const front = foot > top;
    const at = (t: number): [number, number] => [y0 + (this.s.roof - y0) * t, foot + (top - foot) * t];
    const [ya, za] = at(t0);
    const [yb, zb] = at(t1);
    const len = Math.hypot(yb - ya, zb - za) || 1;
    const ny = (Math.abs(zb - za) / len) * lift;
    const nz = ((yb - ya) / len) * lift * (front ? 1 : -1);
    const xa = this.cabX(ya) - inset;
    const xb = this.cabX(yb) - inset;
    const v = [[-xa, ya + ny, za + nz], [xa, ya + ny, za + nz], [xb, yb + ny, zb + nz], [-xb, yb + ny, zb + nz]];
    const order = front ? [0, 1, 2, 0, 2, 3] : [1, 0, 3, 1, 3, 2];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => v[i]), 3));
    this.add(mat, g, color);
  }

  /** Streifen auf Haube oder Heckdeckel. */
  deck(mat: Mat, color: string, x0: number, x1: number, z0: number, z1: number, lift = 0.024): void {
    const n = 8;
    const g = new THREE.PlaneGeometry(1, 1, 1, n).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = z0 + (p.getZ(i) + 0.5) * (z1 - z0);
      p.setXYZ(i, x0 + (p.getX(i) + 0.5) * (x1 - x0), curve(this.s.top, z) + lift, z);
    }
    g.computeVertexNormals();
    this.add(mat, g, color);
  }

  // ── Räder ──────────────────────────────────────────────────────────────

  /** `rearTop`: höchste Kante des Radhausblocks hinten, damit er nicht durch den Kofferraumboden ragt. */
  wheels(rearTop = Infinity): void {
    const { axles, wheel: r, rim } = this.s;
    for (const z of axles) for (const m of [1, -1]) {
      const out: [Mat, THREE.BufferGeometry, string][] = [];
      const w = 0.21;
      const k = rim === 'steel' ? 0.6 : 0.68;
      const tyre = [[r * k, -w / 2], [r * 0.93, -w / 2], [r, -w / 2 + 0.03], [r, w / 2 - 0.03], [r * 0.93, w / 2], [r * k, w / 2 - 0.004]];
      out.push(['matte', new THREE.LatheGeometry(tyre.map(([a, b]) => new THREE.Vector2(a, b)), 28), '#17181a']);
      out.push(['matte', new THREE.LatheGeometry([[r * k, w / 2 - 0.004], [r * k * 0.95, w / 2 - 0.09], [0.01, w / 2 - 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 28), '#0d0e10']);
      out.push(['metal', new THREE.CylinderGeometry(r * 0.44, r * 0.44, 0.015, 24).translate(0, w / 2 - 0.085, 0), '#7d8287']);
      const rimC = rim === 'steel' ? '#8b9095' : rim === 'rally' ? '#d9d4c6' : '#aeb4ba';
      out.push(['metal', new THREE.LatheGeometry([[r * k * 0.9, w / 2 - 0.02], [r * k + 0.004, w / 2 - 0.002], [r * k + 0.006, w / 2 - 0.012]].map(([a, b]) => new THREE.Vector2(a, b)), 28), rim === 'steel' ? '#9aa0a5' : rimC]);
      out.push(['metal', new THREE.CylinderGeometry(r * 0.17, r * 0.2, 0.03, 16).translate(0, w / 2 - 0.02, 0), rimC]);
      const spokes = { steel: 8, spoke: 5, disc: 10, rally: 6 }[rim];
      const sw = { steel: 0.075, spoke: 0.06, disc: 0.034, rally: 0.075 }[rim];
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI * 2;
        const parts = rim === 'spoke' ? [-0.13, 0.13] : [0];
        for (const d of parts) {
          const g = new THREE.BoxGeometry(r * k * 0.86, 0.02, rim === 'spoke' ? 0.036 : sw);
          g.translate(r * k * 0.52, w / 2 - 0.026, 0).rotateY(a + d);
          out.push(['metal', g, rimC]);
        }
        if (i % 2 === 0 || spokes < 7) out.push(['metal', new THREE.CylinderGeometry(0.009, 0.009, 0.012, 6).translate(Math.cos(a + 0.6) * r * 0.12, w / 2 - 0.002, Math.sin(a + 0.6) * r * 0.12), '#5c6166']);
      }
      for (const [mat, g, c] of out) {
        g.rotateZ(-Math.PI / 2).translate(this.half(z) - w / 2 - 0.012, r, z);
        this.add(mat, m < 0 ? mirrorX(g) : g, c);
      }
    }
    // Radhäuser und Unterboden
    const { l, w, sill } = this.s;
    const under = Math.min(sill + 0.34, rearTop);
    this.box('matte', 0, (sill - 0.08 + under) / 2, 0, w - 0.52, under - sill + 0.08, l - 0.5, DARK);
    for (const z of axles) {
      const y1 = Math.min(r * 1.8 + 0.12, z < 0 ? rearTop : Infinity);
      this.box('matte', 0, (r * 0.2 + 0.12 + y1) / 2, z, w - 0.5, y1 - r * 0.2 - 0.12, r * 2.5, '#0b0c0e');
    }
  }

  /** Lippe am Radlauf. */
  arches(width: number, out: number, color: string, mat: Mat): void {
    const r = this.s.wheel + 0.06;
    for (const z of this.s.axles) {
      const shape = new THREE.Shape();
      const n = 18;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI;
        shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * (r + width), Math.sin(a) * (r + width));
      }
      for (let i = n; i >= 0; i--) {
        const a = (i / n) * Math.PI;
        shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.05 + out, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 1 });
      // (x, y, Tiefe) → (Länge, Höhe, quer)
      g.rotateY(Math.PI / 2).translate(this.half(z) - 0.05, this.s.wheel, z);
      this.add(mat, mirrorX(g), color);
      this.add(mat, g, color);
    }
  }

  finish(head: THREE.Material, tail: THREE.Material): THREE.Group {
    for (const [mat, list] of this.parts) {
      const geo = mergeGeometries(list)!;
      for (const g of list) g.dispose();
      const mesh = new THREE.Mesh(geo, mat === 'head' ? head : mat === 'tail' ? tail : carMaterial(mat));
      mesh.name = `car-${mat}`;
      mesh.castShadow = mat === 'paint' || mat === 'matte';
      mesh.receiveShadow = mat !== 'glass' && mat !== 'head' && mat !== 'tail';
      this.group.add(mesh);
    }
    return this.group;
  }
}

function mirrorX(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g.clone();
  f.scale(-1, 1, 1);
  for (const a of Object.values(f.attributes) as THREE.BufferAttribute[]) {
    const s = a.itemSize;
    const v = a.array as Float32Array;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) {
      const t = v[(i + 1) * s + k];
      v[(i + 1) * s + k] = v[(i + 2) * s + k];
      v[(i + 2) * s + k] = t;
    }
  }
  return f;
}

const shared = new Map<Mat, THREE.Material>();
function carMaterial(mat: Mat): THREE.Material {
  let m = shared.get(mat);
  if (!m) {
    const env = typeof document === 'undefined' ? null : studioEnvironment();
    if (mat === 'paint') m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08, envMap: env, envMapIntensity: 0.75 });
    else if (mat === 'glass') m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.7, envMap: env, envMapIntensity: 1.3 });
    else if (mat === 'metal') m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.85, envMap: env, envMapIntensity: 0.9 });
    else if (mat === 'cargo') m = new THREE.MeshBasicMaterial({ vertexColors: true });
    else if (mat === 'blue') m = new THREE.MeshBasicMaterial({ color: 0x2f7bff });
    else m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 });
    shared.set(mat, m);
  }
  return m;
}

let plateTex: THREE.Texture | null = null;
let policeTex: THREE.Texture | null = null;
function label(text: string, w: number, h: number, fg: string, bg: string | null, font: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#23459c';
    g.fillRect(0, 0, w * 0.08, h);
    g.strokeStyle = '#111';
    g.lineWidth = 4;
    g.strokeRect(2, 2, w - 4, h - 4);
  }
  g.fillStyle = fg;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w * (bg ? 0.54 : 0.5), h * 0.54);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** `open`: Heckklappe bzw. Hecktüren offen (Wagen wartet am Fluchtpunkt). */
export function createCar(id: CarId, opts: { open?: boolean } = {}): THREE.Group {
  const s = SPECS[id];
  const van = id === 'kastenwagen';
  const boot = id === 'limousine';
  const b = new CarBody(s);
  const hold = opts.open && id !== 'streife' ? HOLDS[id] : null;
  const paint = s.color;
  const L = s.l / 2;
  const [rearFoot, rearTop, frontTop, frontFoot] = s.cab;

  // Unterteil
  const zs = new Set<number>([-L, L, 0]);
  for (let z = -L; z < L; z += 0.14) zs.add(z);
  for (const [z] of s.top) zs.add(z);
  for (const d of [0.03, 0.08, 0.16, 0.26, 0.38, 0.55]) zs.add(L - d).add(-L + d);
  const r = s.wheel + 0.065;
  for (const a of s.axles) for (let i = 0; i <= 14; i++) zs.add(a - Math.cos((i / 14) * Math.PI) * (r + 1e-4));
  const stations = [...zs].sort((a, c) => a - c).filter((z, i, all) => i === 0 || z - all[i - 1] > 1e-3 || Math.abs(z) === L);
  const hatch = hold && !van && !boot;
  // Bei offener Klappe fehlt das Deck über dem Kofferraum, beim Kombi auch unter der Kabine (sonst sähe man es innen)
  const deckOpen = hold && ((i: number, z: number): boolean => i >= 7 && z <= (hatch ? s.cab[3] - 0.12 : hold.z1 + 0.15));
  b.add('paint', b.loft(stations, (z) => b.section(z), (i) => (i === 0 ? DARK : i === 1 && !boot ? TRIM : paint), 0.5, deckOpen, !(hold && van)));

  // Kabine
  const foot = (z: number): number => curve(s.top, z);
  const topAt = (z: number): number => {
    if (z < rearTop) return foot(rearFoot) + ((s.roof - foot(rearFoot)) * (z - rearFoot)) / (rearTop - rearFoot);
    if (z > frontTop) return foot(frontFoot) + ((s.roof - foot(frontFoot)) * (frontFoot - z)) / (frontFoot - frontTop);
    return s.roof;
  };
  const cz = [...(hold && van ? [] : [rearFoot, rearFoot + (rearTop - rearFoot) * 0.5]), rearTop - (hold && van ? 0 : 0.03), rearTop + 0.05, rearTop + 0.2, (rearTop + frontTop) / 2, frontTop - 0.2, frontTop - 0.05, frontTop + 0.04, (frontTop + frontFoot) / 2, frontFoot];
  const shell = (z: number): [number, number][] => {
    const y = Math.max(foot(z) - 0.02, topAt(z));
    const base = foot(z) - 0.06;
    const crown = 0.035 * clamp01(Math.min(z - rearTop, frontTop - z) / 0.2);
    const up = Math.max(base + 0.01, y - 0.045);
    return [[b.cabX(base), base], [b.cabX(up), up], [b.cabX(y) - 0.018, y - 0.014], [b.cabX(y) - 0.06, y], [b.cabX(y) * 0.45, y + crown * 0.8], [0, y + crown]];
  };
  const hatchOpen = hatch ? (i: number, z: number): boolean => i >= 2 && z <= rearTop + 0.06 : null;
  b.add('paint', b.loft(cz, shell, () => paint, 0.45, hatchOpen, !hold || boot));
  if (hold && !van) {
    // Innenseite der Karosserie, sonst sähe man durch die offene Klappe hindurch ins Freie
    b.inward = true;
    b.add('cargo', b.loft(stations, (z) => b.section(z), () => '#34373b', 0.5, deckOpen, true));
    if (hatch) {
      b.add('cargo', b.loft(cz, shell, (i) => (i >= 2 ? '#6b6862' : '#4a4c50'), 0.45, hatchOpen, false));
      for (const w of s.windows) b.pane('cargo', '#2c3a47', w, -0.006);
      b.screen(frontFoot, frontTop, 0.09, 0.93, 0.07, 'cargo', '#34465a', -0.008);
    }
    b.inward = false;
  }

  // Scheiben mit schwarzer Einfassung
  const all = s.windows.flat();
  if (!van) {
    const zMin = Math.min(...all.map((p) => p[0]));
    const zMax = Math.max(...all.map((p) => p[0]));
    const low = Math.min(...all.map((p) => p[1])) - 0.022;
    const high = Math.max(...all.map((p) => p[1])) + 0.018;
    const first = s.windows[0];
    const last = s.windows[s.windows.length - 1];
    b.pane('matte', DARK, [[zMin - 0.03, low, 0.03], [zMax + 0.05, low, 0.05], [first[2][0] + 0.02, high, 0.08], [last[last.length - 1][0] - 0.02, high, 0.08]], 0.003);
  } else b.pane('matte', DARK, [[0.29, 1.19, 0.03], [1.49, 1.19, 0.05], [0.88, 1.89, 0.07], [0.29, 1.89, 0.04]], 0.003);
  for (const w of s.windows) b.pane('glass', '#34474f', w, 0.007);
  b.screen(frontFoot, frontTop, 0.02, van ? 0.86 : 0.97, 0.035, 'matte', DARK, 0.006);
  b.screen(frontFoot, frontTop, 0.09, van ? 0.82 : 0.93, 0.07, 'glass', '#3a4f5c', 0.011);
  if (!van) {
    if (!hold || boot) b.screen(rearFoot, rearTop, 0.1, 0.96, 0.05, 'matte', DARK, 0.006);
    if (!opts.open || boot) b.screen(rearFoot, rearTop, 0.17, 0.9, 0.09, 'glass', '#34474f', 0.011);
  }
  // Scheibenwischer
  const wy = foot(frontFoot);
  const rake = Math.atan2(s.roof - wy, frontFoot - frontTop);
  for (const x of [-0.05, 0.42]) {
    const g = new THREE.BoxGeometry(0.5, 0.012, 0.016).rotateZ(0.1);
    g.rotateX(-(Math.PI / 2 - rake)).translate(x - 0.12, wy + 0.075, frontFoot - 0.05);
    b.add('matte', g, DARK);
  }

  // Fugen, Griffe, Zierleisten
  const belt = foot(0) - 0.05;
  for (const z of s.seams) {
    b.patchPair('matte', DARK, z - 0.005, z + 0.005, Math.max(s.sill + 0.05, b.bottom(z) + 0.01), belt, 0.002);
  }
  b.patchPair('matte', DARK, s.seams[s.seams.length - 1], s.seams[0], s.sill + 0.075, s.sill + 0.083, 0.002);
  for (const z of s.handles) {
    b.patchPair('matte', DARK, z - 0.09, z + 0.09, belt - 0.12, belt - 0.07, 0.002);
    const x = b.side(z, belt - 0.09) + 0.016;
    b.pair(boot ? 'metal' : 'paint', x, belt - 0.085, z, 0.018, 0.022, 0.16, boot ? CHROME : paint);
  }
  // Außenspiegel
  const mz = frontFoot - (van ? 0.42 : 0.26);
  const my = foot(frontFoot) + (van ? 0.22 : 0.11);
  const mx = b.cabX(my) + 0.13;
  b.pair('matte', mx - 0.09, my - 0.05, mz, 0.12, 0.03, 0.05, DARK);
  const mirror = new THREE.ExtrudeGeometry(new THREE.Shape(roundProfile([[-0.1, -0.06, 0.03], [0.1, -0.05, 0.03], [0.085, 0.065, 0.03], [-0.09, 0.065, 0.03]]).map(([x, y]) => new THREE.Vector2(x, y * (van ? 1.7 : 1)))), { depth: 0.06, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 1 });
  mirror.translate(mx, my, mz - 0.03);
  b.add('paint', mirrorX(mirror), van ? TRIM : paint);
  b.add('paint', mirror, van ? TRIM : paint);
  b.pair('metal', mx, my, mz - 0.052, 0.15, van ? 0.17 : 0.09, 0.004, '#8fa0aa');

  // ── Front ──
  const nose = L;
  const fTop = foot(L);
  const fx = b.half(L);
  b.plate('matte', [[-fx * 0.86, s.sill + 0.03, 0.03], [fx * 0.86, s.sill + 0.03, 0.03], [fx * 0.8, s.sill + 0.17, 0.03], [-fx * 0.8, s.sill + 0.17, 0.03]], nose - 0.01, 0.035, DARK);
  const gy0 = fTop - (van ? 0.22 : 0.15);
  b.plate('matte', [[-fx * 0.5, gy0, 0.03], [fx * 0.5, gy0, 0.03], [fx * 0.52, fTop - 0.025, 0.03], [-fx * 0.52, fTop - 0.025, 0.03]], nose - 0.005, 0.02, DARK);
  b.plate('matte', [[-fx * 0.4, s.sill + 0.19, 0.02], [fx * 0.4, s.sill + 0.19, 0.02], [fx * 0.44, gy0 - 0.045, 0.02], [-fx * 0.44, gy0 - 0.045, 0.02]], nose - 0.015, 0.02, DARK);
  for (const x of [-0.66, 0.66]) b.add('head', new THREE.CylinderGeometry(0.036, 0.036, 0.02, 14).rotateX(Math.PI / 2).translate(x * fx * 1.12, s.sill + 0.1, nose + 0.028), '#ffffff');
  const bars = boot ? 11 : 4;
  for (let i = 0; i < bars; i++) {
    if (boot) b.box('metal', -fx * 0.42 + (i / (bars - 1)) * fx * 0.84, (gy0 + fTop) / 2 - 0.01, nose + 0.02, 0.012, fTop - gy0 - 0.045, 0.012, CHROME);
    else b.box('metal', 0, gy0 + 0.03 + (i / (bars - 1)) * (fTop - gy0 - 0.08), nose + 0.02, fx * 0.9, 0.01, 0.012, '#4c5157');
  }
  if (boot) b.box('metal', 0, fTop - 0.02, nose + 0.012, fx * 1.0, 0.018, 0.03, CHROME);
  // Scheinwerfer: vorn flach, seitlich um die Ecke gezogen
  const lampH = van ? 0.21 : 0.125;
  const hy = fTop - 0.03 - lampH / 2;
  const lampW = van ? 0.3 : 0.36;
  const lens = (d: number): Pt[] => [[fx - lampW + d, hy - lampH * 0.36 + d, 0.02], [fx - 0.012 - d * 0.4, hy - lampH / 2 + d, 0.012], [fx - 0.012 - d * 0.4, hy + lampH / 2 - d, 0.02], [fx - lampW * 0.94 + d, hy + lampH * 0.44 - d, 0.02]];
  b.plate('matte', lens(0), nose - 0.022, 0.03, DARK, true);
  b.plate('head', lens(0.022), nose - 0.016, 0.03, '#ffffff', true);
  b.patchPair('matte', DARK, nose - 0.17, nose - 0.004, hy - lampH / 2, hy + lampH / 2, 0.004);
  b.patchPair('head', '#ffffff', nose - 0.13, nose - 0.004, hy - lampH * 0.3, hy + lampH * 0.3, 0.007);
  b.patchPair('matte', '#d98a1e', nose - 0.165, nose - 0.135, hy - lampH * 0.3, hy + lampH * 0.3, 0.007);
  // ── Heck ──
  const tail = -L;
  const tTop = foot(-L);
  const tx = b.half(-L);
  if (van) {
    b.pair('matte', tx - 0.055, 1.05, tail - 0.004, 0.1, 0.42, 0.02, DARK);
    b.pair('tail', tx - 0.055, 1.05, tail - 0.012, 0.075, 0.38, 0.02, '#ffffff');
  } else {
    const ty = tTop - 0.1;
    const w = boot ? 0.4 : 0.26;
    b.pair('matte', tx - w / 2 + 0.01, ty, tail + 0.018, w, 0.13, 0.05, DARK, -0.12);
    b.pair('tail', tx - w / 2 + 0.01, ty, tail + 0.008, w * 0.9, 0.085, 0.05, '#ffffff', -0.12);
    if (boot) b.box('metal', 0, ty + 0.055, tail - 0.004, tx * 1.1, 0.014, 0.02, CHROME);
  }
  b.plate('matte', [[-tx * 0.9, s.sill + 0.06, 0.03], [tx * 0.9, s.sill + 0.06, 0.03], [tx * 0.88, s.sill + 0.2, 0.03], [-tx * 0.88, s.sill + 0.2, 0.03]], tail - 0.035, 0.05, DARK);
  if (!van) b.box('matte', 0, tTop - 0.31, tail - 0.002, 1.2, 0.006, 0.006, DARK);
  for (const x of boot ? [-0.5, 0.5] : [0.52]) {
    b.add('metal', new THREE.CylinderGeometry(0.036, 0.036, 0.12, 14, 1).rotateX(Math.PI / 2).translate(x, s.sill + 0.03, tail - 0.02), CHROME);
    b.add('matte', new THREE.CircleGeometry(0.03, 14).rotateY(Math.PI).translate(x, s.sill + 0.03, tail - 0.082), '#050505');
  }

  // ── Eigenheiten je Wagen ──
  if (van) {
    // Laderaumwand mit Sicken, Schiebetürschiene, Dachrippen, Hecktüren
    for (const y of [1.28, 1.86]) b.pane('matte', '#8e938f', [[-2.3, y, 0], [0.16, y, 0], [0.16, y + 0.012, 0], [-2.3, y + 0.012, 0]], 0.004);
    b.pane('matte', DARK, [[-2.2, 1.2, 0], [-0.98, 1.2, 0], [-0.98, 1.225, 0], [-2.2, 1.225, 0]], 0.006);
    for (const z of [0.24, -1.12]) b.pane('matte', DARK, [[z - 0.005, 1.1, 0], [z + 0.005, 1.1, 0], [z + 0.005, 2.05, 0], [z - 0.005, 2.05, 0]], 0.003);
    for (let i = 0; i < 6; i++) b.box('paint', -0.6 + i * 0.24, s.roof + 0.032, -0.85, 0.05, 0.018, 2.7, paint);
    b.patchPair('matte', TRIM, -2.35, 2.2, s.sill + 0.28, s.sill + 0.35, 0.012);
    b.arches(0.035, 0.012, TRIM, 'matte');
    if (!opts.open) {
      b.box('matte', 0, 1.22, tail - 0.012, 0.012, 1.7, 0.006, DARK);
      b.pair('matte', 0.4, 1.62, tail + 0.03, 0.56, 0.42, 0.012, DARK, 0, -0.04);
      b.pair('glass', 0.4, 1.62, tail + 0.022, 0.5, 0.36, 0.012, '#34474f', 0, -0.04);
      b.pair('metal', 0.07, 1.05, tail - 0.02, 0.03, 0.16, 0.02, '#5a5f64');
    }
  } else if (id === 'kombi' || id === 'streife') {
    b.arches(0.022, 0.004, id === 'streife' ? paint : TRIM, id === 'streife' ? 'paint' : 'matte');
    b.pair('metal', b.cabX(s.roof) - 0.05, s.roof + 0.055, -0.95, 0.028, 0.022, 1.75, '#6c7278');
    for (const z of [-1.8, -0.95, -0.1]) b.pair('metal', b.cabX(s.roof) - 0.05, s.roof + 0.03, z, 0.028, 0.045, 0.07, '#6c7278');
  } else if (boot) {
    b.patchPair('metal', CHROME, -2.0, 2.1, s.sill + 0.2, s.sill + 0.222, 0.008);
    b.pane('metal', CHROME, [[-1.5, 0.962, 0], [0.92, 0.952, 0], [0.92, 0.966, 0], [-1.5, 0.976, 0]], 0.009);
    b.arches(0.016, 0.003, CHROME, 'metal');
  } else {
    // Rallye: Verbreiterungen, Heckflügel, Zusatzscheinwerfer, Hutze, Streifen, Schmutzfänger
    b.arches(0.075, 0.05, '#a93019', 'paint');
    // Der Flügel sitzt auf der Heckklappe: Bei offener Klappe zeichnet ihn `openTailgate`
    if (!hold) {
      b.pair('matte', 0.58, 1.08, -1.88, 0.03, 0.3, 0.16, DARK);
      b.box('paint', 0, 1.24, -1.9, 1.5, 0.028, 0.3, DARK, 0, 0.12);
      b.pair('paint', 0.755, 1.22, -1.9, 0.02, 0.16, 0.34, '#c23a20');
    }
    b.box('matte', 0, s.roof + 0.05, -0.35, 0.34, 0.13, 0.4, DARK, 0, -0.08);
    b.box('matte', 0, 0.87, 1.42, 0.4, 0.05, 0.24, DARK, 0, 0.1);
    b.box('metal', 0, 0.62, nose + 0.07, 1.16, 0.03, 0.03, '#6c7278');
    for (const x of [-0.45, -0.16, 0.16, 0.45]) {
      b.add('matte', new THREE.CylinderGeometry(0.1, 0.085, 0.07, 18).rotateX(Math.PI / 2).translate(x, 0.73, nose + 0.06), DARK);
      b.add('head', new THREE.CircleGeometry(0.085, 18).translate(x, 0.73, nose + 0.097));
    }
    for (const z of s.axles) b.pair('matte', b.half(z) - 0.1, 0.24, z - s.wheel - 0.1, 0.24, 0.3, 0.012, '#8f2414', 0, 0.12);
    for (const [y0, y1, c] of [[0.46, 0.56, '#ece4d2'], [0.57, 0.61, '#e2a62e']] as const) for (const [z0, z1] of [[-2.02, -1.7], [-0.78, 0.84], [1.76, 1.96]] as const) b.patchPair('paint', c, z0, z1, y0, y1, 0.004);
    for (const x of [-0.22, 0.22]) {
      b.box('paint', x, s.roof + 0.033, -0.58, 0.16, 0.006, 0.86, '#ece4d2');
      b.deck('paint', '#ece4d2', x - 0.08, x + 0.08, 0.82, 1.98);
    }
  }

  // Offene Ladung: Klappe hoch bzw. Türen auf, dahinter der Laderaum
  if (hold) cargoHold(b, hold, van);
  if (opts.open) {
    if (van) {
      b.box('metal', 0, 0.52, tail - 0.03, 1.62, 0.03, 0.1, '#6c7278');
      for (const m of [1, -1]) {
        const g = new THREE.BoxGeometry(0.035, 1.66, 0.8);
        b.add('paint', g.translate(m * 0.9, 1.32, tail - 0.42), paint);
        b.box('matte', m * 0.878, 1.32, tail - 0.42, 0.012, 1.5, 0.68, '#3a3d40');
        b.box('matte', m * 0.922, 1.62, tail - 0.42, 0.008, 0.42, 0.56, '#34474f');
      }
    } else if (hold) openTailgate(b, hold, id);
  }
  b.wheels(hold && !van ? hold.floor - 0.07 : undefined);

  // Streifenwagen: Blaulichtbalken und Folierung
  const extras: THREE.Object3D[] = [];
  if (id === 'streife') {
    b.patchPair('paint', '#1f4fa8', -2.2, 2.0, 0.5, 0.74, 0.004);
    b.patchPair('paint', '#e5d43a', -2.2, 2.0, 0.455, 0.495, 0.004);
    b.deck('paint', '#1f4fa8', -0.56, 0.56, 1.1, 1.62);
    b.box('matte', 0, s.roof + 0.07, -0.3, 1.2, 0.04, 0.26, DARK);
    b.box('matte', 0, s.roof + 0.12, -0.3, 0.26, 0.08, 0.22, '#d7dade');
    if (typeof document !== 'undefined') {
      policeTex ??= label('POLIZEI', 512, 112, '#ffffff', null, 'bold 104px Arial, sans-serif');
      const mat = new THREE.MeshStandardMaterial({ map: policeTex, transparent: true, alphaTest: 0.4, roughness: 0.4 });
      const g = b.patch(0.82, -0.82, 0.52, 0.72, 0.007, 12);
      // rechte Seite liest von vorn nach hinten, linke umgekehrt
      const right = new THREE.Mesh(flipU(g), mat);
      const left = new THREE.Mesh(g.clone().scale(-1, 1, 1), mat);
      for (const m of [right, left]) (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      extras.push(right, left);
      const hood = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.2), mat);
      hood.rotation.set(-Math.PI / 2 + 0.06, 0, 0);
      hood.position.set(0, 0.958, 1.36);
      extras.push(hood);
    }
    const beacon = new THREE.MeshBasicMaterial({ color: 0x2f7bff });
    for (const m of [1, -1]) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.085, 0.22), m > 0 ? beacon : beacon.clone());
      g.position.set(m * 0.36, s.roof + 0.13, -0.3);
      g.name = m > 0 ? 'beacon-l' : 'beacon-r';
      g.userData.noBatch = true;
      extras.push(g);
    }
  }

  const head = new THREE.MeshBasicMaterial({ color: 0xfff1cf });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xc42a22 });
  const group = b.finish(head, tailMat);
  // Kennzeichen
  if (typeof document !== 'undefined') {
    plateTex ??= label('VP · 4711', 256, 56, '#111', '#f2f2ee', 'bold 40px Arial, sans-serif');
    const m = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.6 });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.11), m);
    f.position.set(0, s.sill + 0.1, L + 0.034);
    const h = new THREE.Mesh(f.geometry, m);
    h.rotation.y = Math.PI;
    // Außen auf dem Heckstoßfänger
    h.position.set(0, s.sill + 0.13, -L - 0.045);
    extras.push(f, h);
  }
  group.add(...extras);
  group.userData.lamps = { head, tail: tailMat };
  group.userData.length = s.l;
  if (hold) group.userData.hold = hold;
  return group;
}

/** Laderaum bei offener Klappe: Boden, halbe Breite unten/oben, Decke, hinten (z0) bis vorn (z1). */
export interface CargoHold { floor: number; half: number; halfTop: number; top: number; z0: number; z1: number }
const HOLDS: Record<Exclude<CarId, 'streife'>, CargoHold> = {
  kastenwagen: { floor: 0.6, half: 0.86, halfTop: 0.83, top: 2.1, z0: -2.44, z1: -0.2 },
  kombi: { floor: 0.5, half: 0.7, halfTop: 0.7, top: 0.86, z0: -2.26, z1: -1.1 },
  limousine: { floor: 0.45, half: 0.72, halfTop: 0.72, top: 0.9, z0: -2.5, z1: -1.76 },
  rallye: { floor: 0.5, half: 0.7, halfTop: 0.7, top: 0.86, z0: -2.02, z1: -1.12 },
};

/** Innenwände mit eingerechneter Helligkeit (kein zusätzliches Licht): nach vorn und unten dunkler, unter der Lampe hell. */
function cargoHold(b: CarBody, h: CargoHold, van: boolean): void {
  const len = h.z1 - h.z0;
  const mid = (h.z0 + h.z1) / 2;
  const tall = h.top - h.floor;
  b.box('cargo', 0, h.floor - 0.03, mid, h.half * 2, 0.06, len, van ? '#5b5147' : '#33363a');
  b.box('cargo', 0, h.floor + tall / 2, h.z1, h.half * 2, tall, 0.04, van ? '#565b60' : '#26292c');
  for (const m of [1, -1]) b.box('cargo', m * ((h.half + h.halfTop) / 2), h.floor + tall / 2, mid, 0.03, tall, len, van ? '#6d7277' : '#2f3236');
  if (!van) return trunkTrim(b, h);
  b.box('cargo', 0, h.top, mid, h.halfTop * 2, 0.03, len, '#7c8186');
  // Holme, Zurrschienen, Radkästen, Lampe
  for (const m of [1, -1]) {
    for (const z of [-2.0, -1.1, -0.5]) b.box('cargo', m * (h.half - 0.045), h.floor + tall / 2, z, 0.05, tall, 0.06, '#83898e');
    b.box('cargo', m * (h.half - 0.03), 1.25, mid, 0.03, 0.05, len, '#969ba0');
    b.box('cargo', m * (h.half - 0.1), h.floor + 0.09, -1.48, 0.2, 0.18, 0.86, '#4a4e52');
    b.box('matte', m * 0.905, 1.35, h.z0 - 0.005, 0.09, 1.56, 0.05, DARK);
  }
  b.box('matte', 0, 2.117, h.z0 - 0.005, 1.78, 0.07, 0.05, DARK);
  for (let i = 0; i < 6; i++) b.box('cargo', (i - 2.5) * 0.27, h.floor + 0.004, mid, 0.02, 0.012, len - 0.1, '#46403a');
  b.box('cargo', 0, h.top - 0.025, -1.5, 0.5, 0.03, 0.12, '#fff3d6');
}

/** Drehsinn und Normalen umkehren. */
function turnInside(g: THREE.BufferGeometry): void {
  for (const k of ['position', 'color', 'normal']) {
    const a = g.attributes[k] as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i += 3) {
      const p = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)];
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, p[0], p[1], p[2]);
    }
    if (k === 'normal') for (let i = 0; i < a.count; i++) a.setXYZ(i, -a.getX(i), -a.getY(i), -a.getZ(i));
  }
}

function flipU(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = g.clone();
  const uv = c.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  return c;
}

type V3 = readonly [number, number, number];

/** Stab zwischen zwei Punkten. */
function rod(b: CarBody, mat: Mat, p: V3, q: V3, w: number, d: number, color: string): void {
  const a = new THREE.Vector3(...p);
  const v = new THREE.Vector3(...q).sub(a);
  const g = new THREE.BoxGeometry(w, v.length(), d).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()));
  b.add(mat, g.translate(a.x + v.x / 2, a.y + v.y / 2, a.z + v.z / 2), color);
}

/** Verkleidung am Kofferraum von Kombi, Limousine und Rallyewagen: schließt jede Lücke zwischen Laderaum und Blech. */
function trunkTrim(b: CarBody, h: CargoHold): void {
  const { s } = b;
  const L = s.l / 2;
  const top = (z: number): number => curve(s.top, z) - 0.019;
  const strip = (x0: (z: number) => number, x1: (z: number) => number, z0: number, z1: number, color: string): void => {
    const pos: number[] = [];
    const n = Math.max(2, Math.ceil((z1 - z0) / 0.06));
    for (let i = 0; i < n; i++) {
      const [a, c] = [z0 + ((z1 - z0) * i) / n, z0 + ((z1 - z0) * (i + 1)) / n];
      const v = [[x0(a), top(a), a], [x0(c), top(c), c], [x1(c), top(c), c], [x1(a), top(a), a]];
      for (const k of [0, 1, 2, 0, 2, 3]) pos.push(...v[k]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    b.add('cargo', g, color);
  };
  const edge = (z: number): number => b.half(z) * 0.93 + 0.004;
  const inner = h.half - 0.016;
  // Seitliche Ablagen, Ladekante, Querblech vorn
  strip(() => inner, edge, h.z0, h.z1 + 0.16, '#404449');
  strip((z) => -edge(z), () => -inner, h.z0, h.z1 + 0.16, '#404449');
  strip((z) => -edge(z), edge, -L + 0.002, h.z0, '#4a4e53');
  if (s.cab[0] > h.z1 - 0.3) strip((z) => -edge(z), edge, h.z1, h.z1 + 0.16, '#2b2e31');
  // Wände bis an die Ablage hochziehen
  for (const m of [1, -1]) {
    const y1 = top(h.z1);
    if (y1 > h.top) b.box('cargo', m * h.half, (h.top + y1) / 2, (h.z0 + h.z1) / 2, 0.03, y1 - h.top + 0.004, h.z1 - h.z0, '#3a3e42');
  }
  const y0 = top(h.z0);
  b.box('cargo', 0, (h.floor + y0) / 2, h.z0 - 0.012, h.half * 2, y0 - h.floor - 0.006, 0.024, '#3a3e42');
  // Gummi auf der Ladekante, Schließbügel, Radkästen, Bodenklappe, Zurrösen, Leuchte
  b.box('matte', 0, y0 + 0.012, h.z0 - 0.02, h.half * 2, 0.018, 0.02, '#0c0d0f');
  b.box('metal', 0, y0 + 0.02, h.z0 - 0.05, 0.09, 0.025, 0.03, '#9aa0a5');
  const back = s.axles[1];
  const tub = Math.min(h.z1, back + s.wheel + 0.04);
  const tub0 = Math.max(h.z0, back - s.wheel - 0.04);
  for (const m of [1, -1]) {
    b.box('cargo', m * (h.half - 0.045), h.floor + 0.09, (tub + tub0) / 2, 0.06, 0.18, tub - tub0, '#2a2d30');
    b.box('metal', m * (h.half - 0.022), h.floor + 0.24, h.z0 + 0.12, 0.012, 0.05, 0.05, '#9aa0a5');
    b.box('cargo', m * (h.half - 0.018), h.top - 0.07, (h.z0 + h.z1) / 2 - 0.06, 0.008, 0.035, 0.12, '#fff0cc');
  }
  b.box('cargo', 0, h.floor + 0.003, h.z0 + 0.1, 0.16, 0.008, 0.05, '#1d1f22');
  for (const x of [-0.42, 0.42]) b.box('cargo', x, h.floor + 0.002, (h.z0 + h.z1) / 2, 0.008, 0.006, h.z1 - h.z0 - 0.04, '#222528');
}

/** Offene Heckklappe mit Rahmen, Fenster, Innenverkleidung und Gasfedern; beim Kombi dazu Rückbank und Cockpit. */
function openTailgate(b: CarBody, h: CargoHold, id: CarId): void {
  const { s } = b;
  const boot = id === 'limousine';
  const [rearFoot, rearTop, , frontFoot] = s.cab;
  const footY = curve(s.top, rearFoot);
  const hinge = boot ? { y: footY + 0.012, z: rearFoot - 0.03 } : { y: s.roof - 0.004, z: rearTop + 0.01 };
  const len = boot ? hinge.z + s.l / 2 - 0.02 : Math.hypot(s.roof - footY, rearTop - rearFoot);
  const open = boot ? 1.12 : id === 'kombi' ? 0.3 : 0.24;
  const [c, n] = [Math.cos(open), Math.sin(open)];
  const at = (x: number, u: number, k: number): V3 => [x, hinge.y + u * n + k * c, hinge.z - u * c + k * n];
  /** Platte in der Klappenebene: Ecken (quer, Abstand zum Scharnier), Dicke k0…k1. */
  const slab = (mat: Mat, color: string, q: readonly P2[], k0: number, k1: number): void => {
    const lo = q.map(([x, u]) => at(x, u, k0));
    const hi = q.map(([x, u]) => at(x, u, k1));
    const area = q.reduce((a, [x, u], i) => a + x * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * u, 0);
    const faces: V3[][] = [[hi[0], hi[1], hi[2], hi[3]], [lo[3], lo[2], lo[1], lo[0]], ...[0, 1, 2, 3].map((i) => [lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]])];
    const pos: number[] = [];
    for (const f of faces) for (const i of area > 0 ? [0, 1, 2, 0, 2, 3] : [2, 1, 0, 3, 2, 0]) pos.push(...f[i]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    b.add(mat, g, color);
  };
  const both = (mat: Mat, color: string, q: readonly P2[], k0: number, k1: number): void => {
    slab(mat, color, q, k0, k1);
    slab(mat, color, q.map(([x, u]): P2 => [-x, u]), k0, k1);
  };
  const rect = (mat: Mat, color: string, x0: number, x1: number, u0: number, u1: number, k0: number, k1: number): void => slab(mat, color, [[x0, u0], [x1, u0], [x1, u1], [x0, u1]], k0, k1);
  const wTop = boot ? b.half(hinge.z) * 0.9 : b.cabX(s.roof) - 0.045;
  const wEnd = boot ? b.half(-s.l / 2) * 0.93 : b.cabX(footY) - 0.03;
  const wide = (u: number): number => wTop + ((wEnd - wTop) * u) / len;

  if (boot) {
    slab('paint', s.color, [[-wTop, 0], [wTop, 0], [wEnd, len], [-wEnd, len]], 0, 0.026);
    slab('paint', s.color, [[-wEnd, len - 0.03], [wEnd, len - 0.03], [wEnd, len], [-wEnd, len]], -0.07, 0);
    slab('cargo', '#33373b', [[-wTop + 0.08, 0.05], [wTop - 0.08, 0.05], [wEnd - 0.08, len - 0.06], [-wEnd + 0.08, len - 0.06]], -0.02, -0.002);
    for (const x of [-0.3, 0.3]) rect('cargo', '#24272a', x - 0.2, x + 0.2, len * 0.22, len * 0.74, -0.028, -0.021);
    rod(b, 'metal', [0.6, footY - 0.12, hinge.z - 0.03], at(0.6, 0.2, -0.03), 0.02, 0.03, '#6c7278');
    rod(b, 'metal', [-0.6, footY - 0.12, hinge.z - 0.03], at(-0.6, 0.2, -0.03), 0.02, 0.03, '#6c7278');
  } else {
    const g0 = len * 0.13;
    const g1 = len * 0.7;
    const f = 0.11;
    // Außenblech als Rahmen um die Scheibe
    slab('paint', s.color, [[-wTop, 0], [wTop, 0], [wide(g0), g0], [-wide(g0), g0]], 0, 0.03);
    slab('paint', s.color, [[-wide(g1), g1], [wide(g1), g1], [wEnd, len], [-wEnd, len]], 0, 0.03);
    both('paint', s.color, [[wide(g0) - f, g0], [wide(g0), g0], [wide(g1), g1], [wide(g1) - f, g1]], 0, 0.03);
    slab('glass', '#34474f', [[-wide(g0) + f, g0], [wide(g0) - f, g0], [wide(g1) - f, g1], [-wide(g1) + f, g1]], 0.008, 0.02);
    // Innenverkleidung mit Gummi, Griffmulde, Leuchte und Warndreieck
    const t = 0.03;
    slab('cargo', '#3d4145', [[-wTop + t, 0.02], [wTop - t, 0.02], [wide(g0) - t, g0 - 0.012], [-wide(g0) + t, g0 - 0.012]], -0.024, -0.002);
    slab('cargo', '#3d4145', [[-wide(g1) + t, g1 + 0.012], [wide(g1) - t, g1 + 0.012], [wEnd - t, len - 0.02], [-wEnd + t, len - 0.02]], -0.024, -0.002);
    both('cargo', '#3d4145', [[wide(g0) - f + 0.014, g0 - 0.012], [wide(g0) - t, g0 - 0.012], [wide(g1) - t, g1 + 0.012], [wide(g1) - f + 0.014, g1 + 0.012]], -0.024, -0.002);
    rect('cargo', '#1d1f22', 0.2, 0.42, len * 0.8, len * 0.9, -0.03, -0.025);
    rect('cargo', '#b8322a', -0.46, -0.2, len * 0.82, len * 0.88, -0.044, -0.025);
    rect('cargo', '#fff0cc', -0.08, 0.08, len * 0.76, len * 0.8, -0.03, -0.025);
    // Wischer und dritte Bremsleuchte außen
    rect('matte', DARK, -0.02, 0.34, g1 - 0.06, g1 - 0.045, 0.021, 0.034);
    rect('tail', '#ffffff', -0.16, 0.16, g0 * 0.35, g0 * 0.65, 0.031, 0.037);
    for (const m of [1, -1]) {
      // Dachsäule mit Dichtung bis zur Dachkante
      const low: V3 = [m * (b.cabX(footY) - 0.016), footY - 0.03, rearFoot + 0.012];
      const high: V3 = [m * (b.cabX(s.roof) - 0.022), s.roof - 0.05, rearTop + 0.02];
      rod(b, 'paint', low, high, 0.044, 0.07, s.color);
      rod(b, 'matte', [low[0] - m * 0.03, low[1], low[2] + 0.012], [high[0] - m * 0.03, high[1], high[2] + 0.012], 0.018, 0.04, '#0c0d0f');
      // Gasfeder: Rohr am Aufbau, blanke Stange an der Klappe
      const p: V3 = [m * (b.cabX(footY) - 0.07), footY + (s.roof - footY) * 0.42, rearFoot + (rearTop - rearFoot) * 0.42 + 0.05];
      const q = at(m * (wide(len * 0.45) - 0.05), len * 0.45, -0.03);
      const half: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
      rod(b, 'matte', p, half, 0.026, 0.026, '#17191c');
      rod(b, 'metal', half, q, 0.013, 0.013, '#b9bfc4');
    }
    b.box('paint', 0, s.roof - 0.018, rearTop + 0.04, b.cabX(s.roof) * 2 - 0.05, 0.05, 0.06, s.color);
    b.box('matte', 0, s.roof - 0.05, rearTop + 0.045, b.cabX(s.roof) * 2 - 0.12, 0.018, 0.03, '#0c0d0f');
    if (id === 'rallye') {
      // Heckflügel fährt mit der Klappe hoch
      for (const x of [-0.58, 0.58]) rect('matte', DARK, x - 0.015, x + 0.015, len - 0.17, len - 0.03, 0.03, 0.24);
      rect('paint', DARK, -0.75, 0.75, len - 0.26, len + 0.03, 0.24, 0.268);
      for (const x of [-0.765, 0.765]) rect('paint', '#c23a20', x - 0.01, x + 0.01, len - 0.28, len + 0.05, 0.17, 0.33);
    }
    // Rückbank, Kopfstützen, Vordersitze, Armaturenbrett, Lenkrad, Innenspiegel
    const seat = '#45494e';
    const by = h.floor + 0.3;
    const bt = s.roof - 0.42;
    b.box('cargo', 0, (by + bt) / 2, h.z1 + 0.1, 1.5, bt - by, 0.13, seat);
    for (const x of [-0.25, 0.25]) b.box('cargo', x, (by + bt) / 2 + 0.06, h.z1 + 0.033, 0.01, bt - by - 0.16, 0.006, '#26292c');
    for (const x of [-0.5, 0, 0.5]) {
      b.box('cargo', x, bt + 0.075, h.z1 + 0.11, 0.24, 0.11, 0.08, '#393c41');
      b.box('metal', x, bt + 0.01, h.z1 + 0.11, 0.09, 0.03, 0.012, '#8d9297');
    }
    const fz = (s.seams[0] + s.seams[1]) / 2 - 0.42;
    for (const x of [-0.38, 0.38]) {
      b.box('cargo', x, 0.86, fz, 0.48, 0.56, 0.12, '#3b3f44', 0, -0.16);
      b.box('cargo', x, 1.2, fz - 0.05, 0.25, 0.14, 0.08, '#33363a');
    }
    b.box('cargo', 0, 0.86, frontFoot - 0.2, 1.46, 0.16, 0.3, '#26292d');
    b.add('cargo', new THREE.TorusGeometry(0.17, 0.016, 5, 12).rotateX(-0.35).translate(0.38, 0.98, frontFoot - 0.4), '#17191c');
    b.box('cargo', 0, s.roof - 0.1, s.cab[2] + 0.06, 0.24, 0.06, 0.02, '#17191c');
  }
}

/** Leuchten eines Wagens (`createCar`), je Wagen eigene Materialien. */
export function carLamps(car: THREE.Object3D): { head: THREE.MeshBasicMaterial; tail: THREE.MeshBasicMaterial } {
  return car.userData.lamps as { head: THREE.MeshBasicMaterial; tail: THREE.MeshBasicMaterial };
}
