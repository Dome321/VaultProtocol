import type { AttachmentId, AttachmentSlot, WeaponBuild } from '../../core/weapons';
import type { Forge, Part, Pt, Tag } from './forge';

/** Gemeinsame Baugruppen: Abzug, Griffe, Magazine, Läufe, Schäfte und alle Aufsätze. Maße in Millimetern, siehe `forge.ts`. */

/** Punkt (vorn, oben, rechts). */
export type Spot = readonly [f: number, y: number, x?: number];

export interface Mounts {
  /** Auflage der Optik (Mitte, Oberkante der Schiene). */
  sight: Spot;
  /** Ziellinie über Kimme und Korn; `f` = Kimme. */
  aim: Spot;
  muzzle: Spot;
  /** Halbmesser des Laufs an der Mündung. */
  muzzleR: number;
  barrel: Spot;
  mag: Spot;
  /** Bewegungsrichtung beim Herausnehmen (vorn, oben). */
  magDir: readonly [number, number];
  grip: Spot;
  rail: Spot;
  stock?: Spot;
  eject: Spot;
  /** Griff der rechten und der linken Hand. */
  hand: Spot;
  support?: Spot;
  /** Leuchtstreifen der Mutation: von, bis, Höhe, Breite der Waffe dort. */
  glow: readonly (readonly [f0: number, f1: number, y: number, w: number])[];
}

export type Att = Partial<Record<AttachmentSlot, AttachmentId>>;
export type GunBuilder = (k: Forge, a: Att) => Mounts;

export const has = (b: WeaponBuild | Att, slot: AttachmentSlot): boolean => !!('attachments' in b ? b.attachments : b)[slot];

// ── Abzug und Griffe ────────────────────────────────────────────────────────

/** Abzugsbügel zwischen `f0` und `f1`, hängt von `y` bis `y − depth`. */
export function guard(k: Forge, tag: Tag, f0: number, f1: number, y: number, depth: number, o: { w?: number; square?: boolean; thick?: number } = {}): void {
  const t = o.thick ?? 3.4;
  const r = o.square ? 5 : 15;
  k.e('body', tag, o.w ?? 11, [[f0, y + 5], [f1, y + 5], [f1 + (o.square ? 3 : 0), y - depth, r], [f0, y - depth, r * 0.7]], {
    bevel: 1.2, holes: [[[f0 + t, y - 0.2], [f1 - t, y - 0.2], [f1 - t + (o.square ? 2 : 0), y - depth + t, r * 0.8], [f0 + t, y - depth + t, r * 0.5]]],
  });
}

export function trigger(k: Forge, y: number, len = 24, tag: Tag = 'M', straight = false): void {
  k.pivot('trigger', 2, y);
  k.e('trigger', tag, 6.5, straight
    ? [[-3, y + 2], [5, y + 2], [7, y - len, 1], [2, y - len, 1]]
    : [[-4, y + 2], [6, y + 2], [3.5, y - len * 0.5, 7], [8, y - len, 1.5], [3.5, y - len - 1, 1], [-2.5, y - len * 0.5, 7]], { bevel: 1.4 });
}

/** Pistolengriff für Langwaffen: hängt an (`f`, `y`), geriffelte Vorderseite, Fingermulde. */
export function pistolGrip(k: Forge, tag: Tag, f: number, y: number, o: { w?: number; len?: number; lean?: number; cap?: boolean } = {}): void {
  const len = o.len ?? 98;
  const lean = o.lean ?? 34;
  const w = o.w ?? 29;
  const p = (t: number, off: number): [number, number] => [f - lean * t + off, y - len * t];
  k.e('body', tag, w, [
    [...p(0, 0), 2], [...p(0.18, -3), 5], [...p(0.36, 1.5), 7], [...p(0.6, -2), 7], [...p(0.97, 1), 4], [...p(1, -8), 2],
    [...p(1.03, -44), 5], [...p(0.62, -46), 14], [...p(0.2, -43), 12], [...p(0.02, -48), 5], [...p(0, -44)],
  ], { bevel: 4.5 });
  // Riffelung auf beiden Seiten
  for (let i = 0; i < 6; i++) {
    const t = 0.26 + i * 0.105;
    const [pf, py] = p(t, -8);
    k.e('body', 'P', w + 0.9, [[pf, py], [pf - 27, py - 2], [pf - 28, py - 5], [pf - 1, py - 3]], { bevel: 0.4 });
  }
  if (o.cap !== false) {
    const [cf, cy] = p(1, -3);
    k.b('body', 'P', cf - 41, cf - 2, cy - 5, cy, w - 2, { r: 2 });
  }
}

/** Griffauflagen: Gummi- oder Leichtgriff ersetzen das Aussehen der Handstücke. */
export function handGripMod(k: Forge, a: Att, f: number, y: number, len: number, lean: number, w: number): void {
  if (a.grip === 'rubbergrip') {
    // Übergezogene Gummihülle mit Fingermulden
    const at = (t: number, off: number, r: number): Pt => [f - lean * t + off, y - len * t, r];
    k.e('body', 'P', w + 4, [at(0.08, 3, 4), at(0.24, 6, 7), at(0.38, 1.5, 6), at(0.52, 6, 7), at(0.66, 1.5, 6), at(0.8, 5.5, 7), at(0.92, 1, 4), at(0.92, -44, 5), at(0.5, -47, 12), at(0.12, -45, 5)], { bevel: 5, color: 0x1d2023 });
    for (let i = 0; i < 9; i++) {
      const t = 0.18 + i * 0.08;
      k.e('body', 'P', w + 4.8, [[f - lean * t - 6, y - len * t], [f - lean * t - 34, y - len * t - 1], [f - lean * t - 34, y - len * t - 3.4], [f - lean * t - 6, y - len * t - 2.4]], { bevel: 0.6, color: 0x2c3034 });
    }
  } else if (a.grip === 'lightgrip') {
    // Gelochte Griffschalen aus blankem Metall
    k.e('body', 'A', w + 2, [[f - 4, y - 4, 4], [f - 40, y - 4, 4], [f - 42 - lean * 0.85, y - len * 0.85, 4], [f - 8 - lean * 0.85, y - len * 0.85, 4]], {
      bevel: 0.8,
      holes: [0.14, 0.36, 0.58].map((t) => [[f - 13 - lean * t, y - len * t - 2, 3], [f - 33 - lean * t, y - len * t - 2, 3], [f - 34 - lean * (t + 0.15), y - len * (t + 0.15) - 2, 3], [f - 14 - lean * (t + 0.15), y - len * (t + 0.15) - 2, 3]]),
    });
  }
}

/** Griffe unter dem Vorderschaft. */
export function underGrip(k: Forge, a: Att, f: number, y: number): void {
  const g = a.grip;
  if (g === 'vertgrip') {
    k.b('body', 'M', f - 24, f + 24, y - 7, y, 22, { r: 1.5 });
    k.v('body', 'P', 13.5, y - 84, y - 6, f, { r2: 15, seg: 12, color: 0x25282c });
    for (let i = 0; i < 6; i++) k.v('body', 'P', 15.6, y - 22 - i * 10, y - 18 - i * 10, f, { seg: 12 });
    k.v('body', 'M', 14.5, y - 90, y - 83, f, { r2: 16, seg: 12 });
    k.screw('body', f - 16, y - 3.5, 22, 2.2);
  } else if (g === 'anglegrip') {
    k.e('body', 'P', 25, [[f - 48, y], [f + 44, y], [f + 44, y - 8, 3], [f + 26, y - 16, 8], [f - 28, y - 44, 5], [f - 38, y - 42, 5], [f - 46, y - 10, 6]], { bevel: 3, color: 0x25282c });
    for (let i = 0; i < 5; i++) k.b('body', 'M', f - 20 + i * 9, f - 16 + i * 9, y - 34 + i * 4.6, y - 10, 26, { bevel: 0.5, slant: 4 });
  } else if (g === 'lightgrip') {
    k.b('body', 'M', f - 20, f + 20, y - 6, y, 20, { r: 1.5 });
    k.e('body', 'A', 16, [[f - 15, y - 5], [f + 15, y - 5], [f + 11, y - 62, 5], [f - 11, y - 62, 5]], {
      bevel: 1.5, holes: [[[f - 8, y - 12, 3], [f + 8, y - 12, 3], [f + 6.5, y - 30, 3], [f - 6.5, y - 30, 3]], [[f - 6, y - 35, 3], [f + 6, y - 35, 3], [f + 5, y - 55, 3], [f - 5, y - 55, 3]]],
    });
  }
}

// ── Läufe und Mündung ───────────────────────────────────────────────────────

/** Lauf mit den drei Lauf-Varianten; liefert die tatsächliche Mündung. */
export function barrel(k: Forge, a: Att, r: number, f0: number, f1: number, y: number, o: { tag?: Tag; bore?: number; short?: number; long?: number } = {}): number {
  const tag = o.tag ?? 'M';
  const b = a.barrel;
  const tip = b === 'longbarrel' ? f1 + (o.long ?? 70) : b === 'shortbarrel' ? f1 - (o.short ?? 60) : b === 'heavybarrel' ? f1 + 8 : f1;
  const bore = o.bore ?? r * 0.55;
  if (b === 'heavybarrel') {
    k.t('body', 'C', r * 1.32, f0, tip, y, { bore, color: 0x8d949b, seg: 20 });
    // Längsnuten
    for (const s of [-1, 1]) for (const v of [-0.5, 0.5]) k.b('body', 'P', f0 + 12, tip - 26, y + v * r * 1.5 - 1.2, y + v * r * 1.5 + 1.2, 1.6, { x: s * r * 1.12, bevel: 0.3, color: 0x1a1c1f });
    k.t('body', 'M', r * 1.42, tip - 14, tip - 9, y, { seg: 20 });
  } else {
    k.t('body', tag, r, f0, tip, y, { bore });
    if (b === 'longbarrel') {
      k.t('body', 'C', r * 1.12, f1 - 4, f1 + 5, y, { color: 0x6b7279 });
      k.t('body', 'M', r * 1.08, tip - 16, tip - 3, y, { seg: 20 });
    }
  }
  return tip;
}

/** Aufsatz vor der Mündung; liefert die neue Mündung. */
export function muzzleDevice(k: Forge, a: Att, f: number, y: number, r: number): number {
  const m = a.muzzle;
  if (m === 'suppressor') {
    const R = Math.max(15, r * 1.9);
    const len = r > 9 ? 190 : r > 7 ? 165 : 135;
    k.t('body', 'M', r * 1.25, f - 12, f + 2, y);
    k.t('body', 'M', R * 0.86, f - 2, f + 14, y, { r2: R });
    for (let i = 0; i < 4; i++) k.t('body', 'C', R + 0.5, f + 2 + i * 3, f + 3.4 + i * 3, y, { color: 0x50565c });
    k.t('body', 'P', R, f + 14, f + len - 6, y, { color: 0x202326, seg: 24 });
    k.t('body', 'M', R, f + len - 6, f + len, y, { r2: R - 2.5, bore: Math.max(3.8, r * 0.55), seg: 24 });
    for (const s of [0.36, 0.7]) k.t('body', 'M', R + 0.35, f + len * s, f + len * s + 1.6, y, { seg: 24 });
    return f + len;
  }
  if (m === 'compensator') {
    const w = Math.max(20, r * 2.7);
    k.e('body', 'M', w, [[f - 4, y - w * 0.5, 2], [f + 42, y - w * 0.5, 2], [f + 46, y - w * 0.3, 2], [f + 46, y + w * 0.32, 2], [f + 42, y + w * 0.52, 2], [f - 4, y + w * 0.52, 2]], { bevel: 2.2 });
    for (let i = 0; i < 3; i++) k.b('body', 'P', f + 8 + i * 11, f + 14 + i * 11, y + w * 0.12, y + w * 0.54, w + 0.7, { bevel: 0.4, slant: -3, color: 0x070708 });
    k.t('body', 'P', r * 0.7, f + 44, f + 46.4, y, { color: 0x050506 });
    return f + 46;
  }
  if (m === 'brake') {
    const w = Math.max(24, r * 3);
    k.t('body', 'M', r * 1.3, f - 4, f + 16, y);
    k.e('body', 'M', w, [[f + 10, y - r * 1.4, 2], [f + 62, y - r * 1.4, 2], [f + 62, y + r * 1.4, 2], [f + 10, y + r * 1.4, 2]], { bevel: 3 });
    for (let i = 0; i < 3; i++) k.e('body', 'P', w + 0.8, [[f + 17 + i * 15, y - r], [f + 25 + i * 15, y - r], [f + 21 + i * 15, y + r], [f + 13 + i * 15, y + r]], { bevel: 0.4, color: 0x070708 });
    k.t('body', 'P', r * 0.75, f + 61, f + 62.5, y, { color: 0x050506 });
    return f + 62;
  }
  if (m === 'choke') {
    k.t('body', 'M', r * 1.18, f - 6, f + 34, y, { r2: r * 1.04 });
    for (let i = 0; i < 5; i++) k.t('body', 'C', r * 1.24, f + 2 + i * 5, f + 4 + i * 5, y, { color: 0x787f86 });
    k.t('body', 'P', r * 0.72, f + 33, f + 34.5, y, { color: 0x050506 });
    return f + 34;
  }
  return f;
}

/** Vogelkäfig-Mündungsfeuerdämpfer ab Werk. */
export function birdcage(k: Forge, f: number, y: number, r = 11): number {
  k.t('body', 'M', r, f - 4, f + 40, y, { r2: r * 0.96, bore: r * 0.5 });
  for (const s of [-1, 1]) for (const v of [-0.42, 0.42]) k.b('body', 'P', f + 10, f + 34, y + v * r * 1.3 - 1.3, y + v * r * 1.3 + 1.3, 2, { x: s * r * 0.84, bevel: 0.3, color: 0x070708 });
  k.b('body', 'P', f + 10, f + 34, y + r * 0.84, y + r + 0.25, 3, { bevel: 0.3, color: 0x070708 });
  return f + 40;
}

// ── Magazine ────────────────────────────────────────────────────────────────

/** Patrone im Profil, `f` = Boden. */
export function round(k: Forge, part: Part, f: number, y: number, len: number, r: number, x = 0): void {
  k.t(part, 'R', r, f, f + len * 0.62, y, { x, seg: 10 });
  k.t(part, 'R', r, f + len * 0.62, f + len * 0.72, y, { x, r2: r * 0.68, seg: 10 });
  k.t(part, 'A', r * 0.66, f + len * 0.72, f + len, y, { x, r2: r * 0.12, seg: 10, color: 0xb0683c });
}

/**
 * Stangenmagazin: oberes Ende (`f`, `y`), Tiefe `d`, Länge `len`, `lean` nach vorn (mm je 100), `curve` = zusätzliche Krümmung nach vorn am Ende.
 * Die Magazin-Aufsätze verändern Länge, Boden und Form.
 */
export function boxMag(k: Forge, a: Att, s: { f: number; y: number; d: number; w: number; len: number; lean?: number; curve?: number; tag?: Tag; ribs?: number; color?: number; round?: number }): void {
  const m = a.magazine;
  const tag = s.tag ?? 'M';
  const lean = (s.lean ?? 0) / 100;
  const len = m === 'extmag' ? s.len * 1.42 : m === 'drum' ? Math.min(s.len, 62) : s.len;
  const curve = (s.curve ?? 0) * (m === 'extmag' ? 1.9 : m === 'drum' ? 0 : 1);
  const n = curve ? 6 : 1;
  const off = (t: number): number => lean * len * t + curve * t * t;
  const back: Pt[] = [];
  const front: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    back.push([s.f - s.d / 2 + off(t), s.y - len * t]);
    front.unshift([s.f + s.d / 2 + off(t), s.y - len * t + (lean + (2 * curve * t) / len) * s.d * 0.5]);
  }
  k.e('mag', tag, s.w, [...back, ...front], { bevel: 1.6, color: s.color });
  // Sicken und Schaulöcher
  const ribs = s.ribs ?? 3;
  for (let i = 0; i < ribs; i++) {
    const x = s.f + s.d * (-0.28 + (0.56 * i) / Math.max(1, ribs - 1));
    const q: Pt[] = [];
    const z: Pt[] = [];
    for (let j = 0; j <= n; j++) {
      const t = 0.14 + (0.74 * j) / n;
      q.push([x - 1.5 + off(t), s.y - len * t]);
      z.unshift([x + 1.5 + off(t), s.y - len * t]);
    }
    k.e('mag', tag, s.w + 1.3, [...q, ...z], { bevel: 0.6, color: s.color });
  }
  const b = off(1);
  const y1 = s.y - len;
  if (m === 'drum') {
    const R = Math.max(40, s.d * 1.05);
    const w = Math.max(44, s.d * 1.05);
    k.t('mag', 'M', R, s.f + b - w / 2, s.f + b + w / 2, y1 - R * 0.72, { seg: 28 });
    for (const e of [-1, 1]) {
      k.t('mag', 'C', R * 0.8, s.f + b + e * (w / 2) - 1, s.f + b + e * (w / 2) + 1, y1 - R * 0.72, { seg: 28, color: 0x585f66 });
      k.t('mag', 'A', R * 0.26, s.f + b + e * (w / 2) - 2.4, s.f + b + e * (w / 2) + 2.4, y1 - R * 0.72, { seg: 6 });
    }
    for (let i = 0; i < 3; i++) k.t('mag', 'M', R + 1.2, s.f + b - w * 0.3 + i * w * 0.26, s.f + b - w * 0.24 + i * w * 0.26, y1 - R * 0.72, { seg: 28 });
  } else {
    // Boden, dem Winkel des Magazins folgend
    const tilt = (lean + (curve ? (2 * curve) / len : 0)) * s.d;
    const f0 = s.f - s.d / 2 + b - 2.5;
    const f1 = s.f + s.d / 2 + b + 3;
    k.e('mag', m === 'extmag' || m === 'apmag' ? 'A' : 'P', s.w + 3, [[f0, y1 - 1.5], [f1, y1 + tilt * 0.5 - 1.5], [f1, y1 + tilt * 0.5 - 8, 2], [f0, y1 - 8, 2]], { bevel: 1.2, color: m === 'apmag' ? 0xb3261e : undefined });
    if (m === 'quickmag') {
      // Zuglasche
      k.e('mag', 'A', 9, [[f0 + 4, y1 - 7], [f1 - 4, y1 - 7], [f1 - 7, y1 - 32, 9], [f0 + 7, y1 - 32, 9]], { bevel: 2.5, holes: [[[f0 + 9, y1 - 10], [f1 - 9, y1 - 10], [f1 - 11, y1 - 27, 6], [f0 + 11, y1 - 27, 6]]] });
      k.b('mag', 'P', f0 - 0.5, f1 + 0.5, y1 + 8, y1 + 26, s.w + 2.4, { r: 1.5, color: 0x25282c });
    }
    if (m === 'apmag') k.b('mag', 'R', s.f - s.d / 2 + off(0.5) - 0.6, s.f + s.d / 2 + off(0.5) + 0.6, s.y - len * 0.56, s.y - len * 0.5, s.w + 1.5, { bevel: 0.4, color: 0xb3261e });
  }
  // Oberste Patronen
  const rr = s.round ?? Math.min(5, s.w * 0.24);
  round(k, 'mag', s.f - s.d * 0.42, s.y + rr * 0.4, s.d * 0.84, rr, 1.5);
  round(k, 'mag', s.f - s.d * 0.42, s.y - rr * 1.2, s.d * 0.84, rr, -1.5);
}

// ── Schulterstützen ─────────────────────────────────────────────────────────

/** Aufsätze am Schaft; `true`, wenn der Werksschaft ersetzt wurde. (`f`, `y`) = Gehäuseende, Mitte. */
export function stockMod(k: Forge, a: Att, f: number, y: number, len = 215): boolean {
  const s = a.stock;
  const b = f - len;
  if (s && len < 120) {
    // Kurzer Anbau an Gewehre mit durchgehendem Schaft
    const open = s !== 'heavystock';
    k.e('body', open ? 'A' : 'F', open ? 24 : 42, [[f + 2, y + 32, 4], [b, y + 34, 5], [b, y - 84, 6], [f + 2, y - 78, 4]], {
      bevel: 3, holes: open ? [[[f - len * 0.25, y + 20, 5], [b + len * 0.22, y + 20, 5], [b + len * 0.22, y - 66, 5], [f - len * 0.25, y - 64, 5]]] : [],
    });
    k.b('body', 'P', b - 14, b, y - 88, y + 37, 42, { r: 6, bevel: 3 });
    for (let i = 0; i < 7; i++) k.b('body', 'M', b - 15.4, b - 11, y - 76 + i * 15, y - 70 + i * 15, 34, { bevel: 0.6 });
    return true;
  }
  if (s === 'heavystock') {
    k.t('body', 'M', 14, b + 40, f + 4, y, { seg: 18 });
    k.e('body', 'F', 40, [[f - 34, y + 20, 5], [f - 30, y - 16, 6], [b + 74, y - 30, 14], [b + 40, y - 92, 10], [b + 8, y - 92, 4], [b + 4, y + 22, 5]], {
      bevel: 4, holes: [[[f - 62, y - 12, 5], [b + 80, y - 20, 6], [b + 54, y - 58, 6], [b + 38, y - 58, 5], [b + 36, y - 12, 5]]],
    });
    k.b('body', 'P', b + 34, f - 46, y + 19, y + 34, 34, { r: 5 });
    for (let i = 0; i < 4; i++) k.b('body', 'P', f - 78 - i * 16, f - 70 - i * 16, y + 33, y + 35, 30, { bevel: 0.5 });
    k.e('body', 'P', 42, [[b - 14, y + 24, 6], [b + 6, y + 24], [b + 10, y - 94], [b - 10, y - 96, 6]], { bevel: 3 });
    for (let i = 0; i < 8; i++) k.b('body', 'M', b - 15.5, b - 11, y + 12 - i * 13, y + 16 - i * 13, 36, { bevel: 0.6 });
    k.screw('body', f - 40, y + 4, 40);
    return true;
  }
  if (s === 'foldstock') {
    k.b('body', 'M', f - 20, f + 3, y - 18, y + 14, 27, { r: 3 });
    k.v('body', 'C', 5, y - 21, y + 17, f - 12, { seg: 12, x: -14 });
    for (const [h, t] of [[10, 5], [-14, 5]]) k.t('body', 'M', t, b + 6, f - 12, y + h, { seg: 12 });
    k.e('body', 'P', 32, [[b - 10, y + 22, 7], [b + 10, y + 20, 5], [b + 12, y - 60, 5], [b - 6, y - 64, 7]], { bevel: 3 });
    k.b('body', 'P', b + 60, f - 60, y + 13, y + 22, 24, { r: 3, color: 0x2a2d31 });
    return true;
  }
  if (s === 'skeletonstock') {
    k.b('body', 'M', f - 16, f + 3, y - 18, y + 16, 28, { r: 3 });
    k.e('body', 'A', 17, [[f - 6, y + 16, 4], [f - 6, y - 14, 4], [b + 64, y - 34, 12], [b + 34, y - 88, 8], [b + 6, y - 88, 3], [b + 4, y + 20, 5]], {
      bevel: 2, holes: [[[f - 26, y + 7, 4], [f - 24, y - 7, 4], [b + 78, y - 24, 6], [b + 60, y + 8, 5]], [[b + 48, y + 8, 5], [b + 62, y - 26, 5], [b + 30, y - 76, 5], [b + 18, y - 76, 4], [b + 16, y + 8, 4]]],
    });
    k.b('body', 'P', b + 50, f - 60, y + 15, y + 24, 25, { r: 3 });
    k.e('body', 'P', 30, [[b - 12, y + 24, 7], [b + 7, y + 22], [b + 9, y - 90], [b - 8, y - 92, 7]], { bevel: 3 });
    return true;
  }
  return false;
}

// ── Schiene: Laser und Laufgewicht ──────────────────────────────────────────

/** Liefert den Austrittspunkt des Laserstrahls. */
export function railMod(k: Forge, a: Att, [f, y, x = 0]: Spot): Spot | null {
  const m = a.rail;
  if (m === 'laser' || m === 'greenlaser') {
    const col = m === 'laser' ? 0xff2a1f : 0x3bff5a;
    k.e('body', 'P', 20, [[f - 34, y - 9, 3], [f + 26, y - 9, 3], [f + 32, y - 5, 2], [f + 32, y + 6, 2], [f + 26, y + 10, 3], [f - 34, y + 10, 3]], { x, bevel: 2.2, color: 0x24272b });
    k.t('body', 'M', 6.4, f + 28, f + 37, y, { x, seg: 16 });
    k.t('body', 'S', 3, f + 36.4, f + 37.6, y, { x, seg: 12, color: col });
    for (const c of [-18, 4]) k.b('body', 'M', f + c - 4, f + c + 4, y + 8, y + 12.5, 21.5, { x, bevel: 0.8 });
    k.x('body', 'A', 2.6, 21.4, f - 24, y, { x });
    k.b('body', 'S', f - 8, f - 2, y - 3, y + 1, 20.6, { x, bevel: 0.2, color: col });
    return [f + 38, y, x];
  }
  if (m === 'counterweight') {
    k.e('body', 'C', 25, [[f - 36, y - 10, 3], [f + 34, y - 10, 3], [f + 42, y - 2, 3], [f + 42, y + 8, 2], [f - 36, y + 8, 2]], { x, bevel: 2.4, color: 0x8a9198 });
    for (let i = 0; i < 4; i++) k.b('body', 'P', f - 26 + i * 15, f - 21 + i * 15, y - 7, y + 5, 25.8, { x, bevel: 0.4, color: 0x141517 });
    k.screw('body', f + 34, y + 2, 24);
  }
  return null;
}

// ── Optiken ─────────────────────────────────────────────────────────────────

export interface Optic {
  /** Mitte der hinteren Linse. */
  lens: Spot;
  radius: number;
  /** Rechteckiges Fenster statt runder Linse: halbe Breite und Höhe. */
  rect?: readonly [number, number];
  /** Höhe der optischen Achse. */
  y: number;
}

const mountClaws = (k: Forge, f: number, y: number, h: number, w = 24): void => {
  k.e('body', 'M', w, [[f - 11, y - 1], [f + 11, y - 1], [f + 11, y + 5, 1.5], [f + 7, y + h], [f - 7, y + h], [f - 11, y + 5, 1.5]], { bevel: 1.4 });
  k.x('body', 'C', 4.2, w + 7, f, y + 3, { seg: 6, color: 0x5b6269 });
};

const turret = (k: Forge, f: number, y: number, r: number, h: number): void => {
  k.v('body', 'M', r + 1.5, y, y + h * 0.35, f, { seg: 18 });
  k.v('body', 'P', r, y + h * 0.35, y + h, f, { seg: 18, color: 0x232629 });
  k.v('body', 'A', r + 0.3, y + h * 0.36, y + h * 0.46, f, { seg: 18, color: 0xd8dade });
};

/** Fernrohr aus Okular, Rohr und Objektiv; alle Rohre sind hohl. */
function tubeScope(k: Forge, s: { f0: number; f1: number; y: number; eye: number; tube: number; front: number; eyeLen: number; frontLen: number; turretF: number; clear: boolean }): void {
  const { f0, f1, y } = s;
  const wall = s.clear ? 1.6 : 2.4;
  const inner = Math.min(s.eye, s.tube, s.front) - wall;
  const eyeIn = s.clear ? s.eye - wall : inner;
  k.h('body', 'P', s.eye, eyeIn, f0, f0 + s.eyeLen, y, { color: 0x1f2225 });
  k.h('body', 'M', s.eye + 1.6, s.eye - 0.4, f0, f0 + 5, y);
  for (let i = 0; i < 3; i++) k.h('body', 'P', s.eye + 0.9, s.eye - 0.4, f0 + s.eyeLen * 0.42 + i * 4, f0 + s.eyeLen * 0.42 + 2.2 + i * 4, y, { color: 0x34383d });
  if (s.tube !== s.eye) k.h('body', 'P', s.eye, inner, f0 + s.eyeLen, f0 + s.eyeLen + 9, y, { r2: s.tube, color: 0x1f2225 });
  k.h('body', 'P', s.tube, inner, f0 + s.eyeLen, f1 - s.frontLen, y, { color: 0x1f2225 });
  k.h('body', 'P', s.tube, inner, f1 - s.frontLen, f1 - s.frontLen * 0.45, y, { r2: s.front, color: 0x1f2225 });
  k.h('body', 'P', s.front, Math.max(inner, s.front - 3), f1 - s.frontLen * 0.45, f1, y, { color: 0x1f2225 });
  k.h('body', 'M', s.front + 1.2, s.front - 1, f1 - 5, f1, y);
  k.h('body', 'A', s.front + 0.5, s.front - 0.6, f1 - 12, f1 - 10, y);
  turret(k, s.turretF, y + s.tube - 2, 9, 15);
  // Seitenturm rechts
  k.x('body', 'M', 9.5, 5, s.turretF, y, { x: s.tube + 1.5, seg: 18 });
  k.x('body', 'P', 8.5, 11, s.turretF, y, { x: s.tube + 8, seg: 18, color: 0x232629 });
}

/** Optik auf die Schiene setzen. `eye` = Abstand der Augenlinse hinter der Mitte. */
export function optic(k: Forge, id: AttachmentId | 'factory', [f, y]: Spot): Optic | null {
  switch (id) {
    case 'reflex': {
      k.e('body', 'P', 27, [[f - 24, y], [f + 24, y], [f + 24, y + 8, 2], [f + 12, y + 10, 2], [f - 22, y + 8, 3]], { bevel: 1.8, color: 0x212427 });
      k.n('body', 'P', f + 8, f + 19, [[-14.5, y + 5], [14.5, y + 5], [15.5, y + 30, 5], [10, y + 36, 5], [-10, y + 36, 5], [-15.5, y + 30, 5]], {
        bevel: 1.4, color: 0x212427, holes: [[[-11.6, y + 10, 2], [11.6, y + 10, 2], [12.4, y + 29, 3.5], [8.8, y + 32.6, 3.5], [-8.8, y + 32.6, 3.5], [-12.4, y + 29, 3.5]]],
      });
      k.b('body', 'M', f - 14, f - 4, y + 8, y + 10.4, 14, { r: 1 });
      k.x('body', 'C', 3, 29, f - 14, y + 4.5, { color: 0x6c737a });
      k.b('body', 'S', f - 20, f - 16.5, y + 8.2, y + 10.2, 4, { bevel: 0.2, color: 0xff3b30 });
      for (const s of [-1, 1]) k.x('body', 'A', 2.2, 1.4, f + 13.5, y + 14, { x: s * 15.2, seg: 8 });
      return { lens: [f + 12.5, y + 21.3], radius: 12.4, rect: [12.2, 11.2], y: y + 21.3 };
    }
    case 'holo': {
      k.b('body', 'P', f - 42, f + 44, y, y + 11, 32, { r: 2, bevel: 2, color: 0x26292d });
      k.n('body', 'P', f - 2, f + 40, [[-21, y + 8], [21, y + 8], [21, y + 40, 6], [14, y + 46, 5], [-14, y + 46, 5], [-21, y + 40, 6]], {
        bevel: 2, color: 0x26292d, holes: [[[-15.5, y + 13, 2], [15.5, y + 13, 2], [15.5, y + 37, 4], [11.5, y + 40.5, 4], [-11.5, y + 40.5, 4], [-15.5, y + 37, 4]]],
      });
      k.b('body', 'M', f - 40, f - 4, y + 11, y + 16, 24, { r: 2 });
      for (const s of [-10, 0, 10]) k.x('body', 'A', 3, 33.2, f - 22 + s, y + 5.6, { seg: 12, color: 0x4a5057 });
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.b('body', 'M', f + 4 + i * 8, f + 8 + i * 8, y + 16, y + 34, 1.5, { x: s * 21.2, bevel: 0.4 });
      k.x('body', 'C', 5, 38, f + 30, y + 4, { seg: 6, color: 0x5b6269 });
      return { lens: [f + 4, y + 26.7], radius: 15.5, rect: [15.3, 13.6], y: y + 26.7 };
    }
    case 'scope2': {
      const c = y + 25;
      mountClaws(k, f, y, 12, 26);
      k.h('body', 'P', 19, 17.2, f - 38, f + 42, c, { color: 0x212427 });
      for (const [p, q] of [[-38, -30], [34, 42]]) k.h('body', 'M', 21, 18, f + p, f + q, c);
      k.h('body', 'M', 20.4, 18, f - 13, f + 13, c);
      turret(k, f, c + 18, 7, 10);
      k.x('body', 'M', 8, 9, f, c, { x: 22, seg: 16 });
      k.x('body', 'S', 1.6, 1, f, c, { x: 27, color: 0xff3b30 });
      return { lens: [f - 37.6, c], radius: 17.2, y: c };
    }
    case 'scope3': {
      const c = y + 28;
      mountClaws(k, f - 16, y, 15);
      mountClaws(k, f + 26, y, 15);
      for (const q of [-16, 26]) k.h('body', 'M', 17.6, 14.6, f + q - 8, f + q + 8, c);
      tubeScope(k, { f0: f - 66, f1: f + 84, y: c, eye: 19.5, tube: 15.2, front: 19, eyeLen: 38, frontLen: 34, turretF: f + 5, clear: true });
      return { lens: [f - 65.6, c], radius: 17.9, y: c };
    }
    case 'scope4': {
      const c = y + 29;
      k.b('body', 'M', f - 30, f + 30, y - 1, y + 8, 27, { r: 2 });
      for (const s of [-16, 16]) k.x('body', 'C', 6, 33, f + s, y + 4, { seg: 6, color: 0x5b6269 });
      // Prismengehäuse mit Fenster für das Zielbild
      k.n('body', 'P', f - 24, f + 32, [[-20, y + 6, 3], [20, y + 6, 3], [25, c, 7], [20, c + 23, 7], [-20, c + 23, 7], [-25, c, 7]], { bevel: 1.6, color: 0x26292d, holes: [[...ringPts(17, c)]] });
      k.h('body', 'P', 20, 18, f - 48, f - 23, c, { color: 0x1f2225 });
      k.h('body', 'M', 21.4, 19, f - 48, f - 42, c);
      k.h('body', 'P', 19, 17, f + 31, f + 58, c, { r2: 21, color: 0x1f2225 });
      k.h('body', 'M', 22, 19, f + 53, f + 59, c);
      k.t('body', 'S', 2.6, f - 14, f + 24, c + 23.6, { seg: 10, color: 0xff5a36 });
      k.b('body', 'P', f - 18, f + 28, c + 21, c + 24.6, 9, { bevel: 1, color: 0x141517 });
      k.x('body', 'M', 7, 10, f + 6, c, { x: 23, seg: 16 });
      return { lens: [f - 47.6, c], radius: 18.4, y: c };
    }
    case 'scope6':
    case 'factory': {
      const c = y + 32;
      const l = id === 'factory' ? 0.86 : 1;
      mountClaws(k, f - 42 * l, y, 18, 27);
      mountClaws(k, f + 46 * l, y, 18, 27);
      for (const q of [-42 * l, 46 * l]) k.h('body', 'M', 18, 14, f + q - 9, f + q + 9, c);
      tubeScope(k, { f0: f - 138 * l, f1: f + 150 * l, y: c, eye: 21, tube: 15.4, front: 25, eyeLen: 62 * l, frontLen: 66 * l, turretF: f + 2, clear: false });
      return { lens: [f - 137 * l, c], radius: 12, y: c };
    }
    case 'scope10': {
      const c = y + 38;
      mountClaws(k, f - 48, y, 22, 29);
      mountClaws(k, f + 52, y, 22, 29);
      for (const q of [-48, 52]) k.h('body', 'M', 20.5, 16, f + q - 10, f + q + 10, c);
      tubeScope(k, { f0: f - 158, f1: f + 168, y: c, eye: 22.5, tube: 17.4, front: 31, eyeLen: 70, frontLen: 78, turretF: f + 2, clear: false });
      k.h('body', 'P', 31, 28, f + 168, f + 214, c, { color: 0x1a1c1f });
      k.h('body', 'M', 32, 29, f + 209, f + 214, c);
      k.t('body', 'M', 3, f - 40, f + 44, c - 24, { seg: 10 });
      return { lens: [f - 157, c], radius: 13.5, y: c };
    }
    default:
      return null;
  }
}

/** Kreis als Profilpunkte. */
export function ringPts(r: number, y: number, n = 20, x = 0): Pt[] {
  return Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r] as const);
}

/** Lochkimme als weiter Ring auf schmalem Steg: verdeckt fast nichts und rahmt den Leuchtpunkt am Korn. */
export function peep(k: Forge, f0: number, f1: number, base: number, y: number): void {
  k.n('body', 'M', f0, f1, ringPts(9.6, y, 20), { bevel: 0.6, holes: [ringPts(7.6, y, 20)] });
  if (y - 8 > base) k.b('body', 'M', f0, f1, base, y - 8, 7, { bevel: 0.6 });
}

/** Klappbares Visier vorn und hinten für Waffen mit Schiene. */
export function flipSights(k: Forge, rear: number, front: number, y: number, h = 20): void {
  k.b('body', 'M', rear - 9, rear + 9, y, y + 6, 22, { r: 1.5 });
  peep(k, rear - 3, rear + 2, y + 5, y + h);
  k.b('body', 'M', front - 9, front + 9, y, y + 6, 22, { r: 1.5 });
  k.n('body', 'M', front - 3, front + 3, [[-10, y + 5], [10, y + 5], [11, y + h + 6, 3], [7, y + h + 6, 2], [6, y + 11, 3], [-6, y + 11, 3], [-7, y + h + 6, 2], [-11, y + h + 6, 3]], { bevel: 0.8 });
  k.b('body', 'S', front - 1.2, front + 1.2, y + 8, y + h, 2, { bevel: 0.2, color: 0xe8e4d8 });
}

/** Zweibein, angeklappt nach vorn. */
export function bipod(k: Forge, f: number, y: number, len = 190, open = false): void {
  k.b('body', 'M', f - 12, f + 12, y - 12, y + 2, 26, { r: 2 });
  for (const s of [-1, 1]) {
    if (open) {
      k.v('body', 'M', 5.5, y - len, y - 8, f + 6, { x: s * 26, seg: 12 });
      k.v('body', 'C', 4, y - len - 26, y - len + 4, f + 6, { x: s * 26, seg: 12, color: 0x6b7279 });
      k.b('body', 'P', f - 3, f + 16, y - len - 34, y - len - 24, 18, { x: s * 26, r: 2 });
    } else {
      k.t('body', 'M', 5.5, f + 4, f + len * 0.72, y - 9, { x: s * 12, seg: 12 });
      k.t('body', 'C', 4, f + len * 0.7, f + len, y - 9, { x: s * 12, seg: 12, color: 0x6b7279 });
      k.b('body', 'P', f + len - 2, f + len + 12, y - 15, y - 3, 13, { x: s * 12, r: 2 });
    }
  }
}
