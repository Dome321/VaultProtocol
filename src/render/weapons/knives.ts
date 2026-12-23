import * as THREE from 'three';
import type { KnifeId } from '../../core/weapons';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roundProfile, type Forge, type Part, type Pt } from './forge';
import type { Att, Spot } from './kit';

/** Messer. f = 0 ist die Parierstange, die Klinge zeigt nach vorn, die Schneide nach unten. */
export interface KnifeMounts {
  blade: Spot;
  handle: Spot;
  skin: Spot;
  tip: Spot;
  hand: Spot;
  glow: readonly (readonly [f0: number, f1: number, y: number, w: number])[];
}

/**
 * Geschliffene Klinge: `spine` = Rückenlinie, `edge` = Schneidenlinie, beide von hinten nach vorn mit gleich vielen Punkten.
 * Querschnitt: voller Rücken bis zur Schleifkante bei `grind`, dann läuft er auf null zu.
 */
function blade(k: Forge, part: Part, a: Att, spine: readonly (readonly [number, number])[], edge: readonly (readonly [number, number])[], thick: number, grind = 0.45, o: { double?: boolean } = {}): void {
  const n = spine.length;
  const h = thick / 2;
  const rings = spine.map(([sf, sy], i) => {
    const [ef, ey] = edge[i];
    const at = (t: number): [number, number] => [sf + (ef - sf) * t, sy + (ey - sy) * t];
    const taper = i === n - 1 ? 0.12 : 1 - 0.35 * (i / (n - 1));
    return o.double
      ? ([[...at(0), 0], [...at(0.3), h * taper], [...at(0.7), h * taper], [...at(1), 0]] as [number, number, number][])
      : ([[...at(0), h * taper * 0.8], [...at(0.05), h * taper], [...at(grind), h * taper], [...at(1), 0]] as [number, number, number][]);
  });
  const body: number[] = [];
  const bevel: number[] = [];
  const quad = (out: number[], a1: number[], b1: number[], c1: number[], d1: number[]) => out.push(...a1, ...b1, ...c1, ...a1, ...c1, ...d1);
  const flip = ([x, y, z]: number[]) => [x, y, -z];
  for (let i = 0; i < n - 1; i++) {
    const p = rings[i];
    const q = rings[i + 1];
    for (let j = 0; j < 3; j++) {
      const out = j === 2 || (o.double && j === 0) ? bevel : body;
      quad(out, p[j + 1], q[j + 1], q[j], p[j]);
      quad(out, flip(p[j]), flip(q[j]), flip(q[j + 1]), flip(p[j + 1]));
    }
    if (!o.double) quad(body, p[0], q[0], flip(q[0]), flip(p[0]));
  }
  const first = rings[0];
  const last = rings[n - 1];
  for (const [r, s] of [[first, 1], [last, -1]] as const) for (let j = 0; j < 3; j++) {
    const v = [r[j], r[j + 1], flip(r[j + 1]), flip(r[j])];
    if (s > 0) quad(body, v[0], v[3], v[2], v[1]);
    else quad(body, v[0], v[1], v[2], v[3]);
  }
  const geo = (list: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
    return toCreasedNormals(g, 0.45);
  };
  const black = a.blade === 'blackblade';
  k.raw(part, 'H', geo(body), black ? { color: 0x17191b } : {});
  k.raw(part, 'C', geo(bevel), { color: black ? 0x5a6067 : 0xdde2e6 });
  if (a.blade === 'serrated') {
    // Zähne an der hinteren Schneide
    for (let i = 0; i < 9; i++) {
      const t = 0.06 + i * 0.045;
      const x = t * (n - 1);
      const j = Math.min(n - 2, Math.floor(x));
      const f = edge[j][0] + (edge[j + 1][0] - edge[j][0]) * (x - j);
      const y = edge[j][1] + (edge[j + 1][1] - edge[j][1]) * (x - j);
      const s = (edge[n - 1][0] - edge[0][0]) * 0.02;
      k.e(part, 'C', 1.1, [[f - s, y + 3], [f + s, y + 3], [f + s * 0.2, y - 2.8]], { bevel: 0.3, color: 0xeef1f3 });
    }
  }
}

/** Wicklung rundum: ein Ring mit abgeschrägten Ecken. */
function wrap(k: Forge, part: Part, f0: number, f1: number, y0: number, y1: number, w: number, c: number, color: number): void {
  const h = w / 2;
  k.n(part, 'P', f0, f1, [[-h + c, y0], [h - c, y0], [h, y0 + c], [h, y1 - c], [h - c, y1], [-h + c, y1], [-h, y1 - c], [-h, y0 + c]], { bevel: 0.9, color });
}

/** Griffaufsätze: Fingerringe oder Schnurwicklung. */
function handleMod(k: Forge, a: Att, part: Part, f0: number, f1: number, y: number, h: number, w: number): void {
  if (a.handle === 'ringhandle') {
    const len = (f0 - f1) / 4;
    const holes = [0, 1, 2, 3].map((i): Pt[] => {
      const c = f0 - len * (i + 0.5);
      return Array.from({ length: 14 }, (_, j) => [c + Math.cos((j / 14) * Math.PI * 2) * 9.5, y - h / 2 - 11 + Math.sin((j / 14) * Math.PI * 2) * 9.5] as const);
    });
    k.e(part, 'A', w * 0.72, [[f0 + 3, y - h / 2 + 4, 3], [f0 + 4, y - h / 2 - 16, 9], [f0 - 10, y - h / 2 - 27, 7], [f1 + 10, y - h / 2 - 27, 7], [f1 - 4, y - h / 2 - 16, 9], [f1 - 3, y - h / 2 + 4, 3]], { bevel: 1.6, holes });
    for (let i = 0; i < 4; i++) {
      const c = f0 - len * (i + 0.5);
      k.e(part, 'A', w * 0.6, [[c - 7, y - h / 2 - 25], [c + 7, y - h / 2 - 25], [c, y - h / 2 - 35, 1]], { bevel: 1.4 });
    }
  } else if (a.handle === 'cordhandle') {
    const n = Math.round((f0 - f1) / 7.5);
    const s = (f0 - f1) / n;
    for (let i = 0; i < n; i++) for (const d of [-1, 1]) {
      const f = f1 + i * s;
      k.e(part, 'A', w + 1.6 + d * 0.3, [[f + (d > 0 ? 0 : s), y - h / 2 - 1.2], [f + (d > 0 ? 0 : s) + s * 0.55, y - h / 2 - 1.2], [f + (d > 0 ? s : 0) + s * 0.55, y + h / 2 + 1.2], [f + (d > 0 ? s : 0), y + h / 2 + 1.2]], { bevel: 0.8, color: d > 0 ? 0x5d6b45 : 0x4a5638 });
    }
    k.ring(part, 'A', 7, 1.8, f1 - 12, y, { color: 0x5d6b45 });
  }
}

const curve = (fn: (t: number) => readonly [number, number], n = 12): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [...fn(i / n)] as [number, number]);

const kampfmesser = (k: Forge, a: Att): KnifeMounts => {
  blade(k, 'blade', a,
    [[2, 16], [40, 16], [90, 16], [112, 14.5], [140, 9], [160, 4], [176, 0.5]],
    [[2, -13], [40, -13], [90, -13], [112, -12.5], [140, -9.5], [160, -5], [177, -0.5]], 5, 0.5);
  // Blutrinne und Sägerücken
  k.b('blade', 'P', 12, 104, 5, 8.4, 5.2, { r: 1.6, bevel: 0.2, color: 0x24272b });
  for (let i = 0; i < 8; i++) k.e('blade', 'H', 3.6, [[20 + i * 6, 14.5], [26 + i * 6, 14.5], [21.5 + i * 6, 19]], { bevel: 0.4, color: a.blade === 'blackblade' ? 0x17191b : 0x7d848b });
  k.e('body', 'M', 11, [[-5, -24, 4], [4, -24, 4], [4, 26, 4], [-5, 26, 4]], { bevel: 1.6, holes: [[[-3, 19, 1.5], [1.5, 19, 1.5], [1.5, 23, 1.5], [-3, 23, 1.5]]] });
  k.e('body', 'F', 25, [[-4, 13, 3], [-34, 15, 14], [-66, 13, 14], [-110, 14, 5], [-110, -14, 5], [-66, -13, 14], [-34, -15, 14], [-4, -13, 3]], { bevel: 7 });
  if (a.handle !== 'cordhandle') for (let i = 0; i < 11; i++) wrap(k, 'body', -12 - i * 9, -8.6 - i * 9, -14 + Math.abs(i - 5) * -0.12, 14.6, 25.6, 7, 0x2b1c12);
  k.e('body', 'M', 23, [[-108, 13, 3], [-122, 12, 6], [-122, -12, 6], [-108, -13, 3]], { bevel: 4 });
  k.x('body', 'P', 2.8, 24, -117, 0, { seg: 10, color: 0x0a0b0c });
  handleMod(k, a, 'body', -10, -104, 0, 28, 25);
  return { blade: [92, 2], handle: [-60, -8], skin: [40, 10], tip: [177, 0], hand: [-56, 0], glow: [[14, 100, 1, 3.4]] };
};

const springer = (k: Forge, a: Att): KnifeMounts => {
  k.pivot('blade', -4, 0);
  blade(k, 'blade', a,
    [[-2, 6.5], [30, 7], [62, 6.5], [84, 4.5], [98, 1.6], [106, 0.3]],
    [[-2, -6.5], [30, -7], [62, -6.5], [84, -4.5], [98, -1.6], [106, -0.3]], 3.4, 0.5, { double: true });
  k.x('blade', 'M', 5, 6, -4, 0, { seg: 16 });
  k.b('blade', 'P', 10, 70, -0.7, 0.7, 3.6, { bevel: 0.2, color: 0x4a5057 });
  // Griffschalen mit Backen, Knopf, Clip
  for (const s of [-1, 1]) {
    k.e('body', 'F', 4.4, [[-16, 9.5, 2], [-60, 10.5, 20], [-104, 9, 3], [-104, -9, 3], [-60, -10, 20], [-16, -9.5, 2]], { x: s * 5, bevel: 1.8 });
    k.e('body', 'C', 4.6, [[4, 9, 3], [-17, 10, 1], [-17, -10, 1], [4, -9, 3]], { x: s * 5, bevel: 1.6 });
    k.e('body', 'C', 4.6, [[-102, 9.5, 1], [-120, 8, 5], [-120, -8, 5], [-102, -9.5, 1]], { x: s * 5, bevel: 1.6 });
    k.x('body', 'C', 2.2, 1.4, -10, 0, { x: s * 7.6, seg: 12, color: 0xd8dce0 });
    k.x('body', 'C', 2, 1.4, -98, 0, { x: s * 7.6, seg: 12, color: 0xd8dce0 });
  }
  k.b('body', 'M', -118, 2, 5.6, 9, 6, { bevel: 0.6 });
  k.x('body', 'A', 3.4, 5, -34, 0, { x: 7.4, seg: 14 });
  k.e('body', 'M', 2, [[-46, 3, 1], [-58, 3, 1], [-58, -3, 1], [-46, -3, 1]], { x: 7.8, bevel: 0.6 });
  for (let i = 0; i < 4; i++) k.b('body', 'P', -57 + i * 2.6, -56 + i * 2.6, -2.6, 2.6, 2.4, { x: 8, bevel: 0.2 });
  k.e('body', 'C', 1.4, [[-112, 5, 2], [-62, 4, 2], [-58, 0, 2], [-62, -4, 2], [-112, -5, 2]], { x: -9.4, bevel: 0.4, holes: [[[-104, 2], [-70, 1.6], [-70, -1.6], [-104, -2]]] });
  handleMod(k, a, 'body', -14, -100, 0, 19, 15);
  return { blade: [58, 0], handle: [-66, -5], skin: [-84, 4, 7], tip: [106, 0], hand: [-58, 0], glow: [[12, 66, 0, 2.8], [-100, -62, -6.5, 14.4]] };
};

const butterfly = (k: Forge, a: Att): KnifeMounts => {
  // Klinge fest, die beiden Griffhälften drehen um ihre Bolzen
  blade(k, 'body', a,
    [[2, 9], [40, 9.5], [66, 9], [84, 5], [100, 1.2], [110, -2.5]],
    [[2, -9], [40, -10.5], [66, -10.5], [84, -9.5], [100, -7], [111, -3.2]], 3.6, 0.42);
  k.e('body', 'M', 4, [[4, 9.4, 1], [-8, 11, 3], [-10, 3, 2], [-7, 0, 2], [-10, -3, 2], [-8, -11, 3], [4, -9.4, 1]], { bevel: 0.7 });
  k.x('body', 'C', 2, 14, -16, 0, { seg: 12, color: 0xd8dce0 });
  for (const [part, s] of [['handleA', 1], ['handleB', -1]] as const) {
    const y = s * 6.4;
    k.pivot(part, -4, y);
    const holes: Pt[][] = [0, 1, 2, 3, 4].map((i) => [[-24 - i * 18, y - 2.6 + s * 0.4, 2.4], [-24 - i * 18, y + 2.6 + s * 0.4, 2.4], [-37 - i * 18, y + 2.6 + s * 0.4, 2.4], [-37 - i * 18, y - 2.6 + s * 0.4, 2.4]]);
    for (const x of [-1, 1]) {
      k.e(part, 'F', 2.6, [[2, y - 5.4, 3], [2, y + 5.4, 3], [-52, y + 5.4 + s * 1.2, 20], [-122, y + 5, 4], [-122, y - 5, 4], [-52, y - 5.4 + s * 1.2, 20]], { x: x * 4.4, bevel: 0.8, holes });
      k.x(part, 'C', 2.4, 1.6, -4, y, { x: x * 6, seg: 12, color: 0xd8dce0 });
      k.x(part, 'C', 1.7, 1.4, -115, y, { x: x * 6, seg: 12, color: 0xd8dce0 });
    }
    k.b(part, 'M', -121, -14, y + s * 3.4 - 1.3, y + s * 3.4 + 1.3, 7, { bevel: 0.4 });
    handleMod(k, a.handle === 'cordhandle' || s < 0 ? a : {}, part, -16, -116, y, 10.5, 12.5);
  }
  // Riegel
  k.b('handleB', 'M', -130, -120, -9, -3, 5, { r: 2, bevel: 1 });
  return { blade: [60, 0], handle: [-68, -8], skin: [30, 4, 2], tip: [111, -3], hand: [-58, 0], glow: [[10, 66, 1, 2.6]] };
};

const karambit = (k: Forge, a: Att): KnifeMounts => {
  // Sichel: Mittelpunkt unterhalb, Schneide innen
  const arc = (r0: number, r1: number, cx: number, cy: number) => (t: number): readonly [number, number] => {
    const w = Math.PI * (0.56 - t * 0.62);
    const r = r0 + (r1 - r0) * t;
    return [cx + Math.cos(w) * r, cy + Math.sin(w) * r];
  };
  blade(k, 'blade', a, curve(arc(66, 58, 14, -52)), curve(arc(38, 57.2, 14, -52)), 4.4, 0.5);
  for (let i = 0; i < 4; i++) k.x('blade', 'P', 2.6, 4.6, 14 + Math.cos(1.35 - i * 0.2) * 58, -52 + Math.sin(1.35 - i * 0.2) * 58, { seg: 12, color: 0x0a0b0c });
  k.e('body', 'M', 5, [[10, 14, 3], [-14, 12, 3], [-14, -16, 3], [6, -14, 3]], { bevel: 1 });
  // geschwungener Griff mit Fingermulden
  const grip: Pt[] = [[4, 14, 4], [-30, 12, 14], [-66, 2, 18], [-92, -14, 6], [-84, -36, 6], [-70, -26, 6], [-60, -29, 5], [-48, -19, 6], [-37, -21, 5], [-26, -13, 6], [-14, -17, 5], [-2, -14, 4]];
  k.e('body', 'F', 19, grip, { bevel: 5 });
  k.e('body', 'M', 5.4, roundProfile(grip).map(([f, y]) => [f, y + 0.6] as Pt), { bevel: 0.6 });
  for (const [f, y] of [[-14, -1], [-40, -6], [-70, -18]]) k.screw('body', f, y, 19.6, 2.6);
  for (let i = 0; i < 5; i++) k.b('body', 'P', -24 - i * 7, -21 - i * 7, -12 - i * 1.6, 6 - i * 1.6, 19.5, { bevel: 0.5, slant: 5, color: 0x101113 });
  k.ring('body', 'H', 15, 4, -100, -36);
  k.ring('body', 'M', 15, 4.6, -100, -36, { x: 0.01 });
  if (a.handle === 'cordhandle') handleMod(k, a, 'body', -10, -60, -3, 24, 19);
  else if (a.handle === 'ringhandle') {
    for (let i = 0; i < 3; i++) k.ring('body', 'A', 11.5, 3, -16 - i * 23, -26 - i * 8);
  }
  return { blade: [58, -4], handle: [-46, -18], skin: [20, 6, 2], tip: [71, -60], hand: [-46, -8], glow: [[12, 44, 2, 3.4]] };
};

const machete = (k: Forge, a: Att): KnifeMounts => {
  blade(k, 'blade', a,
    [[0, 15], [60, 16], [150, 20], [230, 27], [286, 31], [318, 30], [340, 20]],
    [[0, -14], [60, -15], [150, -20], [230, -29], [286, -34], [318, -28], [342, 14]], 4, 0.72);
  k.x('blade', 'P', 5, 4.4, 318, 18, { seg: 14, color: 0x0a0b0c });
  k.b('blade', 'P', 14, 190, 8.5, 10.6, 4.2, { bevel: 0.2, color: 0x3a3f45 });
  k.e('body', 'M', 7, [[6, 17, 3], [-8, 17, 2], [-8, -17, 2], [6, -17, 3]], { bevel: 1.4 });
  k.e('body', 'F', 26, [[-2, 14, 4], [-40, 15, 18], [-80, 11, 18], [-116, 14, 7], [-130, 4, 7], [-128, -24, 8], [-114, -22, 8], [-84, -13, 16], [-44, -16, 18], [-14, -14, 6], [-2, -16, 4]], { bevel: 7 });
  for (const f of [-22, -62, -100]) k.x('body', 'R', 4, 26.6, f, 0, { seg: 14 });
  for (let i = 0; i < 6; i++) k.b('body', 'P', -32 - i * 12, -30 - i * 12, -7, 7, 26.5, { bevel: 0.4, color: 0x140d0a });
  k.ring('body', 'F', 20, 1.8, -146, -18, { color: 0x4a3524 });
  handleMod(k, a, 'body', -10, -108, 0, 28, 26);
  return { blade: [210, 0], handle: [-60, -8], skin: [100, 4, 2], tip: [342, 14], hand: [-58, 0], glow: [[20, 230, 3, 2.8]] };
};

export const KNIVES: Record<KnifeId, (k: Forge, a: Att) => KnifeMounts> = { kampfmesser, springer, butterfly, karambit, machete };
