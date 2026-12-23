import type { Forge, Pt, Tag } from './forge';
import { guard, handGripMod, muzzleDevice, railMod, round, trigger, type Att, type GunBuilder } from './kit';

/**
 * Pistolen und Revolver. y = 0 ist die Unterkante des Schlittens, f = 0 der Abzug.
 * Selbstladepistolen teilen sich `semi()`; jede bringt ihre eigenen Umrisse und Bedienteile mit.
 */

interface SemiSpec {
  slide: readonly Pt[];
  slideW: number;
  /** Laufachse, Halbmesser, Mündung. */
  bore: readonly [y: number, r: number, tip: number];
  /** Auswurffenster: von, bis, Unterkante, Oberkante des Schlittens. */
  port: readonly [f0: number, f1: number, y0: number, top: number];
  serr: readonly (readonly [f0: number, f1: number, n: number, slant: number])[];
  serrY: readonly [number, number];
  frame: readonly Pt[];
  frameW: number;
  frameTag: Tag;
  /** Griffstück als eigenes, breiteres Teil (Kunststoffrahmen) oder als aufgesetzte Schalen. */
  grip: readonly Pt[];
  gripW: number;
  gripTag: Tag;
  gripStyle: 'stipple' | 'diamond' | 'ribs' | 'wood';
  /** Griffachse oben und unten (für Magazin und Griffauflagen). */
  axis: readonly [f0: number, y0: number, f1: number, y1: number];
  guard: readonly [f0: number, f1: number, y: number, depth: number, square?: boolean];
  guardTag?: Tag;
  trig: readonly [y: number, len: number, straight?: boolean];
  hammer?: readonly [f: number, y: number, style: 'spur' | 'ring'];
  sights: readonly [rear: number, front: number, y: number];
  rail?: readonly [f0: number, f1: number, y: number];
  /** Schlittenfang, Sicherung, Magazinknopf (vorn, oben). */
  stop: readonly [number, number];
  safety?: readonly [number, number];
  release: readonly [number, number];
  magFoot: readonly Pt[];
  extra?: (k: Forge, a: Att) => void;
}

function gripTexture(k: Forge, s: SemiSpec): void {
  const [f0, y0, f1, y1] = s.axis;
  const w = s.gripW + 0.8;
  const at = (t: number, off: number): [number, number] => [f0 + (f1 - f0) * t + off, y0 + (y1 - y0) * t];
  if (s.gripStyle === 'ribs') {
    for (let i = 0; i < 11; i++) {
      const [f, y] = at(0.24 + i * 0.062, 0);
      k.b('body', 'P', f - 15, f + 13, y - 1.3, y + 1.3, w, { bevel: 0.5, color: 0x141517 });
    }
  } else if (s.gripStyle === 'stipple') {
    for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) {
      const [f, y] = at(0.26 + i * 0.072, -10 + j * 6.6 + (i % 2 ? 1.6 : -1.6));
      k.b('body', s.gripTag, f - 2.6, f + 2.6, y - 2.2, y + 2.2, w, { bevel: 0.7 });
    }
  } else {
    // Fischhaut: gekreuzte feine Stege
    for (const dir of [-1, 1]) for (let i = 0; i < 11; i++) {
      const [f, y] = at(0.2 + i * 0.062, 0);
      k.e('body', s.gripTag, w, [[f - 10, y - dir * 8 - 0.6], [f + 10, y + dir * 8 - 0.6], [f + 10, y + dir * 8 + 0.6], [f - 10, y - dir * 8 + 0.6]], { bevel: 0.3 });
    }
  }
}

const semi = (spec: SemiSpec): GunBuilder => (k, a) => {
  const s = spec;
  const [by, br, tip0] = s.bore;
  // Schlitten
  k.e('slide', 'H', s.slideW, s.slide, { bevel: 2.4 });
  for (const [f0, f1, n, slant] of s.serr) k.ribs('slide', 'P', f0, f1, n, s.serrY[0], s.serrY[1], s.slideW + 0.7, slant);
  const [p0, p1, py, top] = s.port;
  k.b('slide', 'P', p0 - 1, p1 + 1, py - 1, top + 0.25, s.slideW * 0.62, { x: s.slideW * 0.21, bevel: 0.2, color: 0x0a0b0c });
  k.b('body', 'C', p0 + 1, p1 - 1, py, top + 0.45, s.slideW * 0.62, { x: s.slideW * 0.215, bevel: 0.6, color: 0x9aa1a8 });
  k.b('slide', 'M', p0 - 12, p0 - 2, by - 1, by + 3, 2, { x: s.slideW * 0.47, bevel: 0.5 });
  // Lauf, Federführung
  const threaded = a.muzzle ? 14 : 0;
  const tip = a.barrel === 'longbarrel' ? tip0 + 36 : a.barrel === 'heavybarrel' ? tip0 + 16 : tip0 + threaded;
  const r = a.barrel === 'heavybarrel' ? br * 1.22 : br;
  k.t('body', 'C', r, p1, tip, by, { bore: br * 0.62, color: a.barrel === 'heavybarrel' ? 0xc3c8cd : 0x83898f });
  if (a.barrel === 'longbarrel') for (let i = 0; i < 5; i++) k.t('body', 'M', r + 0.5, tip - 14 + i * 2.4, tip - 12.8 + i * 2.4, by);
  if (a.barrel === 'heavybarrel') k.t('body', 'A', r + 0.8, tip - 6, tip - 3, by);
  const front = Math.max(...s.slide.map((p) => p[0]));
  k.t('slide', 'P', br + 1.6, front - 1, front + 0.5, by, { color: 0x0a0b0c });
  k.t('slide', 'C', 3.4, front - 2, front + 1.6, by - br - 5, { seg: 12, color: 0x6f767d });
  // Rahmen, Griff
  k.e('body', s.frameTag, s.frameW, s.frame, { bevel: 2 });
  k.e('body', s.gripTag, s.gripW, s.grip, { bevel: s.gripStyle === 'stipple' ? 5 : 2.6 });
  gripTexture(k, s);
  handGripMod(k, a, s.axis[0] + 22, s.axis[1] - 6, -(s.axis[3] - s.axis[1]) - 10, s.axis[0] - s.axis[2], s.gripW);
  guard(k, s.guardTag ?? s.frameTag, s.guard[0], s.guard[1], s.guard[2], s.guard[3], { square: s.guard[4], w: 12 });
  trigger(k, s.trig[0], s.trig[1], 'M', s.trig[2]);
  // Bedienteile
  k.e('body', 'M', 2.4, [[s.stop[0] - 16, s.stop[1] - 2, 1], [s.stop[0] + 8, s.stop[1] - 4, 2], [s.stop[0] + 8, s.stop[1] + 3, 2], [s.stop[0] - 16, s.stop[1] + 3, 1]], { x: -s.frameW / 2 - 0.9, bevel: 0.6 });
  k.ribs('body', 'P', s.stop[0] - 15, s.stop[0] - 6, 4, s.stop[1] - 0.5, s.stop[1] + 3.2, 3.6, 0);
  k.x('body', 'C', 2.1, s.frameW + 1.2, s.stop[0] + 5, s.stop[1] - 0.5, { color: 0x5d646b });
  k.x('body', 'C', 1.7, s.frameW + 1, -24, -9, { color: 0x5d646b });
  k.x('body', 'M', 4, 3, s.release[0], s.release[1], { x: -s.gripW / 2 - 0.6, seg: 12 });
  if (s.safety) {
    k.e('body', 'M', 3, [[s.safety[0] - 7, s.safety[1] - 4, 3], [s.safety[0] + 18, s.safety[1] + 1, 1.5], [s.safety[0] + 18, s.safety[1] + 5, 1.5], [s.safety[0] - 5, s.safety[1] + 5, 3]], { x: -s.slideW / 2 - 1.6, bevel: 0.8 });
    k.b('body', 'S', s.safety[0] - 2, s.safety[0], s.safety[1] - 0.8, s.safety[1] + 1.2, 3.3, { x: -s.slideW / 2 - 1.6, bevel: 0.1, color: 0xe5341d });
  }
  if (s.hammer) {
    const [hf, hy, style] = s.hammer;
    k.pivot('hammer', hf + 6, hy - 14);
    if (style === 'ring') k.e('hammer', 'M', 8, [[hf + 2, hy - 16], [hf + 10, hy - 16], [hf + 5, hy - 3, 2], [hf + 2, hy + 6, 5], [hf - 8, hy + 6, 5], [hf - 8, hy - 5, 5], [hf - 1, hy - 6, 2]], { bevel: 1.2, holes: [[[hf - 1, hy + 2.5, 2], [hf - 5, hy + 2.5, 2], [hf - 5, hy - 1.5, 2], [hf - 1, hy - 1.5, 2]]] });
    else k.e('hammer', 'M', 8, [[hf + 2, hy - 16], [hf + 10, hy - 16], [hf + 6, hy, 2], [hf - 3, hy + 8, 2], [hf - 14, hy + 9, 1.5], [hf - 14, hy + 5, 1.5], [hf - 3, hy + 1, 3]], { bevel: 1.2 });
  }
  // Schiene unter dem Lauf
  if (s.rail) {
    const [r0, r1, ry] = s.rail;
    k.b('body', 'P', r0, r1, ry - 4.5, ry, 20, { bevel: 1.2, color: 0x17191b });
    for (let i = 0; i < 3; i++) k.b('body', 'P', r0 + 7 + i * 12, r0 + 11 + i * 12, ry - 5, ry - 2, 21, { bevel: 0.3, color: 0x060607 });
  }
  // Magazin im Griff
  const [ax, ay, bx, byy] = s.axis;
  const ext = a.magazine === 'extmag' ? 46 : 0;
  const dx = (bx - ax) / (byy - ay);
  const low = byy - ext;
  k.e('mag', 'M', 19, [[ax - 15, ay - 2], [ax + 15, ay - 2], [bx + 15 - ext * dx, low - 4], [bx - 15 - ext * dx, low]], { bevel: 1.6, color: 0x3f444a });
  round(k, 'mag', ax - 13, ay + 1, 27, 4.6);
  const foot = s.magFoot.map(([f, y, q]) => [f - ext * dx, y - ext, q] as Pt);
  if (a.magazine === 'drum') {
    k.t('mag', 'M', 38, bx - 24, bx + 24, byy - 44, { seg: 28 });
    for (const e of [-1, 1]) {
      k.t('mag', 'C', 30, bx + e * 24 - 1, bx + e * 24 + 1, byy - 44, { seg: 28, color: 0x585f66 });
      k.t('mag', 'A', 9, bx + e * 25 - 1.5, bx + e * 25 + 1.5, byy - 44, { seg: 6 });
    }
    k.b('mag', 'M', bx - 18, bx + 18, byy - 16, byy, 24, { r: 2 });
  } else {
    k.e('mag', a.magazine === 'extmag' ? 'A' : 'P', s.gripW - 1, foot, { bevel: 1.6, color: a.magazine === 'apmag' ? 0xb3261e : undefined });
    if (a.magazine === 'quickmag') k.e('mag', 'A', 10, [[bx - 14, byy - 6], [bx + 14, byy - 6], [bx + 10, byy - 30, 9], [bx - 12, byy - 30, 9]], { bevel: 2.4, holes: [[[bx - 9, byy - 9], [bx + 9, byy - 9], [bx + 6, byy - 25, 6], [bx - 8, byy - 25, 6]]] });
  }
  // Kimme und Korn
  const [rear, fr, sy] = s.sights;
  if (!a.sight || a.sight === 'reflex') {
    k.n('slide', 'M', rear - 4, rear + 5, [[-9, sy - 7], [9, sy - 7], [8, sy, 1], [2.2, sy], [2.2, sy - 3.6], [-2.2, sy - 3.6], [-2.2, sy], [-8, sy, 1]], { bevel: 0.7 });
    for (const x of [-5, 5]) k.x('slide', 'S', 1, 0.1, rear - 4, sy - 2.6, { x });
    for (const x of [-5, 5]) k.t('slide', 'S', 1.1, rear - 4.4, rear - 3.8, sy - 2.6, { x, seg: 8 });
    k.e('slide', 'M', 3.6, [[fr - 5, sy - 7], [fr + 6, sy - 7], [fr + 4, sy, 1], [fr - 1, sy, 1]], { bevel: 0.5 });
    k.t('slide', 'S', 1.1, fr - 3.4, fr - 2, sy - 2.4, { seg: 8 });
  }
  s.extra?.(k, a);
  const m = muzzleDevice(k, a, tip, by, r);
  railMod(k, a, [s.guard[1] + 22, (s.rail?.[2] ?? -8) - 14]);
  const low2 = Math.min(...s.grip.map((p) => p[1]));
  return {
    sight: [rear + 22, Math.max(...s.slide.map((p) => p[1]))], aim: [rear, sy - 1], muzzle: [m, by], muzzleR: r, barrel: [front - 24, by], mag: [bx, low2 - 4], magDir: [dx * -1, -1],
    grip: [s.axis[0] - 8, (s.axis[1] + s.axis[3]) / 2], rail: [s.guard[1] + 22, (s.rail?.[2] ?? -8) - 8], eject: [(p0 + p1) / 2, py + 6, s.slideW / 2], hand: [s.axis[0] - 2, -32],
    glow: [[p1 + 6, front - 8, by - 6, s.slideW], [s.guard[1] - 30, s.guard[1] + 26, -6, s.frameW]],
  };
};

const glock17 = semi({
  slide: [[-76, 1], [-79, 4], [-79, 23, 3], [-75, 27, 2], [104, 27, 2], [110, 21, 5], [110, 6, 5], [103, 1]], slideW: 25.5,
  bore: [15, 6.8, 113], port: [8, 40, 15, 27], serr: [[-74, -44, 8, 0]], serrY: [4, 23],
  frame: [[-79, 0], [-84, -5, 3], [-72, -14, 5], [-30, -18], [-14, -17], [38, -15], [52, -13], [102, -12, 3], [106, 0]], frameW: 27, frameTag: 'F',
  grip: [[-80, -4, 3], [-69, -18, 9], [-70, -36, 20], [-90, -96, 14], [-93, -110, 3], [-54, -114, 3], [-46, -103, 5], [-43, -88, 4], [-36, -78, 5], [-36, -64, 5], [-29, -54, 5], [-28, -40, 5], [-19, -16, 5], [-20, -4]], gripW: 31, gripTag: 'F', gripStyle: 'stipple',
  axis: [-46, -4, -74, -108], guard: [-17, 40, -13, 31, true], trig: [-12, 23],
  sights: [-68, 102, 32.5], rail: [52, 96, -11.5], stop: [-22, 0], release: [-24, -27],
  magFoot: [[-96, -110, 2], [-52, -114, 2], [-50, -120, 3], [-97, -118, 3]],
  extra: (k) => {
    k.b('trigger', 'P', 2.6, 6.4, -31, -17, 2.4, { bevel: 0.6, color: 0x3a3e43 });
    k.b('slide', 'M', -80, -78.4, 4, 24, 20, { bevel: 0.4 });
  },
});

const k9 = semi({
  slide: [[-76, 1], [-80, 6], [-77, 26, 3], [-64, 29, 3], [88, 29, 3], [106, 22, 3], [108, 8, 4], [100, 1]], slideW: 27,
  bore: [15.5, 7, 112], port: [6, 42, 15, 29], serr: [[-70, -42, 6, -5], [68, 90, 5, -5]], serrY: [4, 24],
  frame: [[-78, 0], [-86, -3, 3], [-73, -13, 6], [-30, -18], [-14, -17], [42, -15], [54, -14], [98, -14, 4], [104, 0]], frameW: 28, frameTag: 'F',
  grip: [[-82, -2, 3], [-70, -18, 9], [-72, -44, 16], [-91, -98, 10], [-93, -109, 3], [-55, -114, 3], [-47, -102, 6], [-38, -66, 14], [-29, -34, 8], [-18, -16, 5], [-20, -3]], gripW: 31.5, gripTag: 'F', gripStyle: 'ribs',
  axis: [-46, -4, -75, -108], guard: [-17, 42, -13, 32, true], trig: [-12, 23, true],
  sights: [-66, 90, 34.5], rail: [54, 96, -13.5], stop: [-20, 0], safety: [-66, 12], release: [-24, -26],
  magFoot: [[-96, -110, 2], [-52, -115, 2], [-50, -121, 3], [-97, -119, 3]],
  extra: (k) => {
    // Fenster im Schlitten, der Lauf glänzt durch
    for (let i = 0; i < 3; i++) k.e('slide', 'P', 27.6, [[46 + i * 7.5, 12], [50 + i * 7.5, 12], [55 + i * 7.5, 23], [51 + i * 7.5, 23]], { bevel: 0.3, color: 0x0a0b0c });
    k.b('body', 'A', -10, 34, -4.6, -3.2, 28.6, { bevel: 0.2 });
  },
});

const ppk = semi({
  slide: [[-60, 0], [-64, 5], [-62, 21, 5], [-54, 25, 3], [54, 25, 3], [72, 19, 6], [77, 12, 3], [76, 2, 3], [68, 0]], slideW: 22,
  bore: [13, 6, 81], port: [2, 30, 13, 25], serr: [[-58, -38, 9, 0]], serrY: [2, 21],
  frame: [[-62, 2], [-74, 1, 2], [-74, -5, 3], [-60, -13, 7], [-58, -32, 12], [-71, -74, 8], [-72, -84, 3], [-40, -88, 3], [-34, -78, 5], [-26, -42, 10], [-17, -14, 5], [28, -13], [44, -9, 8], [68, -8, 6], [74, 0]], frameW: 21, frameTag: 'H',
  grip: [[-57, -12, 4], [-56, -32, 12], [-69, -74, 6], [-70, -82, 3], [-41, -86, 3], [-35, -76, 5], [-27, -42, 10], [-21, -18, 6], [-34, -11, 5]], gripW: 27, gripTag: 'F', gripStyle: 'diamond',
  axis: [-40, -6, -55, -82], guard: [-17, 34, -11, 27], trig: [-10, 20],
  hammer: [-66, 10, 'ring'], sights: [-54, 66, 29], stop: [-20, -2], safety: [-52, 12], release: [-22, -20],
  magFoot: [[-74, -84, 2], [-40, -88, 2], [-28, -92, 4], [-24, -98, 2], [-40, -96, 3], [-74, -92, 3]],
  extra: (k) => {
    k.screw('body', -48, -48, 27.4, 2.8);
    k.b('slide', 'M', -52, 50, 24.6, 25.6, 9, { bevel: 0.2 });
    k.ribs('slide', 'P', -50, 48, 28, 25.4, 25.9, 7);
  },
});

const m92 = semi({
  slide: [[-78, 0], [-84, 6], [-82, 24, 5], [-72, 29, 3], [4, 29, 2], [12, 17, 4], [80, 17, 4], [87, 28, 2], [104, 28, 3], [110, 22, 3], [110, 4, 4], [102, 0]], slideW: 26,
  bore: [17, 7.4, 121], port: [-6, 8, 17, 29], serr: [[-72, -46, 9, 0]], serrY: [3, 22],
  frame: [[-80, 0], [-94, -2, 3], [-92, -8, 4], [-73, -16, 8], [-70, -40, 22], [-89, -100, 12], [-90, -112, 3], [-52, -117, 3], [-46, -104, 6], [-38, -66, 14], [-28, -30, 12], [-17, -14, 5], [46, -12], [60, -12, 5], [68, -9, 5], [98, -8, 4], [104, 0]], frameW: 26, frameTag: 'H',
  grip: [[-71, -20, 5], [-68, -40, 20], [-86, -98, 9], [-87, -109, 3], [-54, -113, 3], [-48, -102, 6], [-40, -66, 14], [-30, -32, 10], [-34, -14, 6], [-58, -13, 6]], gripW: 33, gripTag: 'F', gripStyle: 'diamond',
  axis: [-48, -4, -72, -110], guard: [-17, 46, -11, 34, true], guardTag: 'H', trig: [-10, 24],
  hammer: [-88, 14, 'ring'], sights: [-70, 100, 33.5], stop: [-18, -2], safety: [-68, 15], release: [-24, -26],
  magFoot: [[-93, -112, 2], [-52, -117, 2], [-50, -123, 3], [-94, -120, 3]],
  extra: (k) => {
    // offener Schlitten: Lauf und Verriegelungsblock liegen frei
    k.t('body', 'M', 8.6, 2, 26, 17);
    k.screw('body', -46, -28, 33.4, 3);
    k.screw('body', -72, -96, 33.4, 3);
    k.x('body', 'M', 5.4, 28, 26, -4, { seg: 14 });
    k.b('slide', 'S', -10, -4, 27.6, 29.4, 6, { bevel: 0.2, color: 0xe5341d });
  },
});

const m1911 = semi({
  slide: [[-74, 0], [-77, 4], [-77, 21, 4], [-69, 27, 5], [108, 27, 4], [118, 20, 7], [118, 0, 5], [113, -7, 4], [68, -7, 2], [68, 0]], slideW: 23,
  bore: [14, 7.4, 121], port: [6, 42, 15, 27], serr: [[-72, -46, 11, 0]], serrY: [2, 22],
  frame: [[-74, 0], [-86, 5, 3], [-99, 4, 2], [-97, -1, 3], [-78, -12, 9], [-73, -30, 10], [-86, -98, 5], [-88, -110, 3], [-52, -114, 3], [-46, -96, 4], [-28, -22, 6], [-17, -13, 4], [48, -11], [62, -9, 5], [66, -1], [66, 0]], frameW: 22, frameTag: 'H',
  grip: [[-72, -16, 3], [-70, -32, 9], [-82, -94, 4], [-83, -106, 3], [-54, -109, 3], [-49, -94, 4], [-33, -30, 5], [-36, -14, 4]], gripW: 31, gripTag: 'F', gripStyle: 'wood',
  axis: [-50, -4, -70, -108], guard: [-17, 40, -11, 31], trig: [-10, 20, true],
  hammer: [-84, 14, 'spur'], sights: [-68, 106, 32], stop: [-14, -2], safety: [-66, 1], release: [-22, -24],
  magFoot: [[-88, -110, 1], [-52, -114, 1], [-51, -118, 2], [-88, -115, 2]],
  extra: (k) => {
    k.t('slide', 'C', 10.4, 114, 120, 14, { color: 0x6b7279 });
    k.screw('body', -46, -28, 31.6, 3);
    k.screw('body', -72, -94, 31.6, 3);
    for (const y of [-16, -20.5, -25]) k.x('trigger', 'P', 1.3, 6.9, 3.6, y, { seg: 8, color: 0x0a0b0c });
    k.e('body', 'M', 20, [[-82, -14, 3], [-76, -14], [-74, -46], [-79, -48, 3]], { bevel: 1.5 });
  },
});

const p226 = semi({
  slide: [[-76, 0], [-82, 6], [-80, 18, 6], [-70, 29, 5], [90, 29, 3], [108, 20, 6], [110, 6, 4], [102, 0]], slideW: 27,
  bore: [15.5, 7, 113], port: [4, 40, 15, 29], serr: [[-74, -46, 7, 3], [76, 94, 4, 3]], serrY: [3, 22],
  frame: [[-78, 0], [-90, -1, 3], [-88, -7, 4], [-72, -15, 8], [-69, -40, 20], [-87, -98, 10], [-89, -110, 3], [-52, -115, 3], [-46, -102, 6], [-37, -64, 14], [-27, -28, 10], [-17, -15, 5], [42, -13], [54, -13], [98, -13, 4], [104, 0]], frameW: 27, frameTag: 'H',
  grip: [[-73, -14, 4], [-67, -40, 18], [-86, -98, 8], [-87, -108, 3], [-54, -112, 3], [-47, -100, 6], [-38, -64, 14], [-28, -30, 10], [-24, -14, 5]], gripW: 34, gripTag: 'F', gripStyle: 'stipple',
  axis: [-47, -4, -72, -108], guard: [-17, 42, -12, 32, true], guardTag: 'H', trig: [-11, 24],
  hammer: [-84, 13, 'spur'], sights: [-68, 92, 34], rail: [54, 96, -12.5], stop: [-26, -1], release: [-24, -27],
  magFoot: [[-92, -110, 2], [-52, -115, 2], [-50, -122, 3], [-93, -119, 3]],
  extra: (k) => {
    k.e('body', 'M', 3, [[-10, -8, 2], [4, -9, 2], [2, -4, 2], [-12, -3, 2]], { x: -15, bevel: 0.7 });
    k.x('body', 'C', 3.4, 28, 26, -6, { color: 0x5d646b });
  },
});

const deagle = semi({
  slide: [[-98, 0], [-102, 8], [-100, 34, 4], [-90, 40, 3], [4, 40, 2], [6, 20], [64, 18, 4], [66, 2, 3], [60, 0]], slideW: 33,
  bore: [25, 9, 160], port: [-22, 4, 22, 40], serr: [[-94, -62, 8, 0]], serrY: [4, 32],
  frame: [[-100, 0], [-110, -2, 3], [-106, -9, 4], [-78, -18, 8], [-76, -44, 22], [-98, -116, 12], [-100, -130, 3], [-54, -136, 3], [-46, -122, 6], [-38, -72, 16], [-28, -34, 12], [-17, -17, 5], [56, -14], [70, -12, 6], [152, -10, 6], [158, 0], [158, 6], [70, 6], [66, 0]], frameW: 31, frameTag: 'H',
  grip: [[-80, -16, 5], [-73, -44, 22], [-96, -116, 10], [-97, -128, 3], [-56, -133, 3], [-48, -120, 6], [-39, -72, 16], [-29, -36, 12], [-26, -16, 6]], gripW: 37, gripTag: 'F', gripStyle: 'ribs',
  axis: [-52, -4, -80, -126], guard: [-18, 54, -14, 38, true], guardTag: 'H', trig: [-13, 27],
  hammer: [-106, 20, 'spur'], sights: [-86, 150, 47], stop: [-14, -2], safety: [-84, 20], release: [-26, -32],
  magFoot: [[-103, -130, 2], [-54, -136, 2], [-52, -143, 3], [-104, -140, 3]],
  extra: (k) => {
    // feststehender, dreieckiger Laufblock mit Schiene
    k.n('body', 'H', 7, 160, [[-16, 8, 3], [16, 8, 3], [16, 22, 3], [9, 40, 2], [-9, 40, 2], [-16, 22, 3]], { bevel: 2 });
    k.rail('body', 24, 112, 39.6, 18);
    k.t('body', 'P', 6.2, 159, 160.8, 25, { color: 0x050506 });
    for (let i = 0; i < 3; i++) k.b('body', 'P', 124 + i * 9, 129 + i * 9, 30, 41, 20, { bevel: 0.3, slant: -4, color: 0x0a0b0c });
    k.t('body', 'C', 4, 157, 161.5, 1, { seg: 12, color: 0x6f767d });
  },
});

// ── Revolver ────────────────────────────────────────────────────────────────

const bruno: GunBuilder = (k, a) => {
  const by = 22;
  const cy = 9;
  // Rahmen mit Trommelfenster
  k.e('body', 'H', 17, [[-40, 30, 4], [-46, 18, 5], [-50, 2, 6], [-40, -16, 8], [-14, -18, 4], [48, -17, 4], [62, -12, 5], [68, 0, 3], [68, 33, 3], [10, 34, 3], [-22, 34, 4]], { bevel: 2, holes: [[[9, -12.5, 3], [54, -12.5, 3], [54, 29.5, 2], [9, 29.5, 2]]] });
  k.b('body', 'M', -34, 66, 33.4, 36, 9, { bevel: 0.6 });
  k.ribs('body', 'P', -26, 60, 24, 35.8, 36.3, 7);
  k.b('body', 'C', 5, 9.6, -8, 28, 15.5, { bevel: 0.4, color: 0x767d84 });
  // Trommel mit Hohlkehlen und Kammern
  k.pivot('cylinder', 31.5, cy);
  const R = 20.5;
  const outline: Pt[] = [];
  for (let i = 0; i < 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    const near = Math.abs(((t + Math.PI / 6 + Math.PI / 6) % (Math.PI / 3)) - Math.PI / 6);
    outline.push([Math.sin(t) * (R - (near < 0.24 ? 3.4 * Math.cos((near / 0.24) * 1.4) : 0)), cy + Math.cos(t) * (R - (near < 0.24 ? 3.4 * Math.cos((near / 0.24) * 1.4) : 0))]);
  }
  k.n('cylinder', 'H', 18, 53, outline, { bevel: 1.2, smooth: true });
  k.t('cylinder', 'H', R, 10.5, 19, cy, { seg: 30 });
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2;
    const [x, y] = [Math.sin(t) * 13, cy + Math.cos(t) * 13];
    k.t('cylinder', 'P', 5.4, 52.4, 53.6, y, { x, seg: 14, color: 0x060607 });
    k.t('cylinder', 'A', 4.4, 52, 53.9, y, { x, seg: 12, r2: 2.4, color: 0xa2623a });
    k.t('cylinder', 'R', 6, 9.6, 11, y, { x, seg: 14 });
    k.t('cylinder', 'C', 2, 9.3, 10, y, { x, seg: 10, color: 0xd8b26a });
    k.b('cylinder', 'P', 13, 18, y + Math.cos(t) * 6.6 - 1.4, y + Math.cos(t) * 6.6 + 1.4, 2.6, { x: x + Math.sin(t) * 6.6, bevel: 0.2, color: 0x0c0d0e });
  }
  k.t('cylinder', 'C', 3.4, 52, 66, cy, { seg: 12, color: 0x7b8289 });
  if (a.magazine === 'quickmag') {
    k.t('mag', 'A', 15, -2, 5, cy, { seg: 20 });
    k.t('mag', 'M', 6, -10, -2, cy, { seg: 12 });
  }
  if (a.magazine === 'apmag') k.t('cylinder', 'A', R + 0.5, 21, 24, cy, { seg: 30, color: 0xb3261e });
  // Lauf mit Unterzug und belüfteter Schiene
  const tip = a.barrel === 'longbarrel' ? 212 : a.barrel === 'shortbarrel' ? 112 : 160;
  const r = a.barrel === 'heavybarrel' ? 12.5 : 10;
  k.t('body', 'H', r, 66, tip, by, { bore: 5.2, seg: 22 });
  k.e('body', 'H', 13, [[64, -5, 3], [tip - 10, -5, 7], [tip - 4, 4, 4], [tip - 4, 18], [64, 18]], { bevel: 2.6 });
  k.b('body', 'C', 74, tip - 30, -0.5, 6, 4.8, { bevel: 0.6, color: 0x7b8289 });
  k.b('body', 'H', 66, tip - 3, 37, 41, 8, { bevel: 0.8 });
  for (let f = 72; f < tip - 10; f += 23) k.b('body', 'H', f, f + 8, 29, 38, 6.4, { bevel: 0.6, slant: 3 });
  k.t('body', 'C', r + 0.6, tip - 3, tip + 0.1, by, { bore: 5.2, color: 0x8d949b, seg: 22 });
  // Visier
  if (!a.sight) {
    k.n('body', 'M', -30, -20, [[-7, 35], [7, 35], [7, 43, 1], [2, 43], [2, 39.5], [-2, 39.5], [-2, 43], [-7, 43, 1]], { bevel: 0.6 });
    k.e('body', 'M', 3.2, [[tip - 26, 40], [tip - 5, 40], [tip - 9, 47], [tip - 13, 48, 1]], { bevel: 0.5 });
    k.b('body', 'S', tip - 22, tip - 14, 42, 45.6, 1.4, { bevel: 0.2, color: 0xe5341d, slant: 3 });
  }
  // Hahn, Abzug, Griff
  k.pivot('hammer', -34, 14);
  k.e('hammer', 'M', 8, [[-40, 12], [-28, 12], [-30, 28, 3], [-38, 34, 3], [-56, 44, 2], [-58, 40, 2], [-44, 28, 5]], { bevel: 1.4 });
  k.ribs('hammer', 'P', -56, -46, 4, 37, 42, 8.6, 0);
  guard(k, 'H', -14, 42, -14, 32, { w: 11 });
  trigger(k, -13, 25);
  k.e('body', 'F', 34, [[-36, 4, 6], [-52, 10, 6], [-64, 0, 9], [-62, -24, 20], [-86, -78, 16], [-96, -108, 6], [-88, -116, 5], [-56, -112, 6], [-50, -98, 9], [-40, -58, 16], [-33, -34, 8], [-20, -20, 6], [-24, -8, 5]], { bevel: 5 });
  k.e('body', 'M', 35, [[-50, -10, 3], [-30, -10, 3], [-34, -20, 3], [-48, -20, 3]], { bevel: 0.6 });
  for (const dir of [-1, 1]) for (let i = 0; i < 9; i++) {
    const y = -34 - i * 7;
    const f = -54 - i * 2.9;
    k.e('body', 'F', 34.8, [[f - 8, y - dir * 7 - 0.6], [f + 11, y + dir * 7 - 0.6], [f + 11, y + dir * 7 + 0.6], [f - 8, y - dir * 7 + 0.6]], { bevel: 0.3 });
  }
  k.screw('body', -62, -60, 35, 3.4);
  k.x('body', 'M', 5, 4, -30, 4, { x: -10, seg: 12 });
  k.ribs('body', 'P', -34, -26, 5, 1, 7, 4, 0);
  for (const [f, y] of [[-20, -6], [58, -8], [-20, 24]]) k.screw('body', f, y, 17.2, 2.2);
  handGripMod(k, a, -26, -12, 92, 34, 34);
  const m = muzzleDevice(k, a, tip, by, r);
  railMod(k, a, [92, -18]);
  return {
    sight: [14, 36], aim: [-24, 42], muzzle: [m, by], muzzleR: r, barrel: [tip - 40, by], mag: [31, cy - 16], magDir: [0, -1], grip: [-58, -60], rail: [92, -12],
    eject: [31, cy, 18], hand: [-52, -34], glow: [[72, tip - 12, 12, 14], [-40, -8, -10, 17.6]],
  };
};

// ── Kolibri: winzige Reihenfeuerpistole ─────────────────────────────────────

const kolibri: GunBuilder = (k, a) => {
  const by = 24;
  k.e('body', 'H', 34, [[-112, 6, 4], [-112, 42, 5], [-100, 50, 4], [92, 50, 4], [104, 40, 6], [104, 8, 5], [92, 0, 5], [-100, 0, 5]], { bevel: 3 });
  k.b('body', 'P', -4, 44, 26, 44, 22, { x: 6.6, bevel: 0.6, color: 0x0b0c0d });
  k.b('slide', 'C', -2, 42, 28, 42, 21, { x: 7.2, bevel: 0.8, color: 0x8c9299 });
  k.ribs('body', 'P', -96, -52, 8, 10, 40, 34.8, 4);
  for (let i = 0; i < 4; i++) k.e('body', 'P', 34.8, [[52 + i * 12, 12, 2], [58 + i * 12, 12, 2], [64 + i * 12, 36, 2], [58 + i * 12, 36, 2]], { bevel: 0.3, color: 0x0b0c0d });
  k.rail('body', -84, 78, 49.6, 20);
  k.b('slide', 'M', -60, -46, 32, 38, 50, { r: 2 });
  k.ribs('slide', 'P', -59, -47, 4, 31.5, 38.5, 51);
  const base = a.barrel === 'shortbarrel' ? 112 : a.barrel === 'longbarrel' ? 188 : 134;
  const r = a.barrel === 'heavybarrel' ? 9.6 : 7.4;
  k.t('body', 'M', 14, 100, 110, by);
  k.t('body', a.barrel === 'heavybarrel' ? 'C' : 'M', r, 104, base, by, { bore: 4.4 });
  // Griff mit Magazinschacht
  k.e('body', 'F', 33, [[-78, 2], [-20, 2], [-20, -14, 5], [-26, -40, 9], [-36, -92, 5], [-40, -98, 3], [-78, -94, 4], [-72, -44, 16], [-68, -16, 9]], { bevel: 5 });
  for (let i = 0; i < 9; i++) k.b('body', 'P', -66 - i * 1.1, -34 - i * 1.1, -30 - i * 6.6, -27.4 - i * 6.6, 33.8, { bevel: 0.5, color: 0x141517 });
  handGripMod(k, a, -23, -6, 84, 14, 33);
  guard(k, 'F', -20, 42, 1, 42, { square: true, w: 14 });
  trigger(k, 0, 24);
  k.x('body', 'A', 4.4, 36, -28, 8, { seg: 12 });
  k.x('body', 'M', 3.4, 5, -30, -20, { x: -16.5 });
  const ext = a.magazine === 'extmag' ? 48 : 0;
  k.e('mag', 'M', 22, [[-70, 0], [-32, 0], [-40 - ext * 0.1, -118 - ext], [-76 - ext * 0.1, -116 - ext]], { bevel: 1.8 });
  for (let i = 0; i < 4; i++) k.x('mag', 'P', 1.8, 22.6, -57 - i * 1.6, -97 - i * 6 - ext * 0.6, { seg: 8, color: 0x0a0b0c });
  k.b('mag', a.magazine ? 'A' : 'P', -80 - ext * 0.1, -36 - ext * 0.1, -125 - ext, -115 - ext, 26, { r: 2.5, color: a.magazine === 'apmag' ? 0xb3261e : undefined });
  if (a.magazine === 'quickmag') k.e('mag', 'A', 9, [[-72, -124], [-44, -124], [-48, -146, 8], [-68, -146, 8]], { bevel: 2.4, holes: [[[-66, -127], [-50, -127], [-53, -141, 5], [-63, -141, 5]]] });
  round(k, 'mag', -64, 2, 27, 4.4);
  // Stütze: ab Werk ein Drahtbügel
  const stocked = !!a.stock;
  if (!stocked) {
    k.b('body', 'M', -122, -110, 12, 40, 26, { r: 3 });
    for (const x of [-12, 12]) k.t('body', 'C', 3.4, -250, -116, 30, { x, seg: 10, color: 0x6b7279 });
    k.b('body', 'P', -260, -248, -16, 44, 34, { r: 4, bevel: 2.4 });
  }
  underSmall(k, a);
  if (!a.sight) {
    k.n('body', 'M', -80, -72, [[-9, 54], [9, 54], [9, 64, 2], [2.4, 64], [2.4, 59], [-2.4, 59], [-2.4, 64], [-9, 64, 2]], { bevel: 0.7 });
    k.n('body', 'M', 66, 74, [[-9, 54], [9, 54], [9, 66, 3], [6, 66], [6, 57], [-6, 57], [-6, 66], [-9, 66, 3]], { bevel: 0.7 });
    k.b('body', 'S', 69, 71, 56, 63, 2, { bevel: 0.2, color: 0xe8e4d8 });
  }
  const m = muzzleDevice(k, a, base, by, r);
  return {
    sight: [-6, 55], aim: [-76, 62.5], muzzle: [m, by], muzzleR: r, barrel: [116, by], mag: [-58, -122 - ext], magDir: [-0.07, -1], grip: [76, -4], rail: [72, 22, 20], stock: [-116, 26],
    eject: [20, 36, 17], hand: [-48, -30], support: [72, -18], glow: [[-40, 88, 6, 34], [-90, -12, 46, 34]],
  };
};

function underSmall(k: Forge, a: Att): void {
  if (a.grip === 'vertgrip') {
    k.b('body', 'M', 58, 92, -6, 1, 22, { r: 2 });
    k.e('body', 'P', 22, [[64, -4], [88, -4], [86, -62, 7], [68, -62, 7]], { bevel: 4, color: 0x25282c });
    for (let i = 0; i < 5; i++) k.b('body', 'M', 65, 87.4, -18 - i * 9, -15 - i * 9, 22.8, { bevel: 0.5 });
  } else k.b('body', 'P', 50, 94, -5, 1, 20, { bevel: 1 });
  railMod(k, a, [72, 22, 25]);
}

export const PISTOLS = { k9, bruno, kolibri, ppk, glock17, m92, m1911, p226, deagle } satisfies Record<string, GunBuilder>;
