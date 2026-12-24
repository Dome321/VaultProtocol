import type { KnifeId } from '../../core/weapons';
import { roundProfile, type Forge, type Part, type Pt } from './forge';
import type { Att } from './kit';
import type { KnifeMounts } from './knives';

/** Schockstäbe der Web-Fassung, je einer an der Stelle eines Messers. f = 0 ist die Vorderkante des Griffs, die Kontakte zeigen nach vorn. */

const GRIP = 0x141619;

/** Kopf mit zwei Kontakten und Spannungsring. `f` = Hinterkante. */
function head(k: Forge, part: Part, a: Att, f: number, y: number, r: number): void {
  k.t(part, 'P', r + 1.4, f, f + 9, y, { seg: 16, color: 0x0c0d0f });
  k.t(part, 'X', r + 1.9, f + 10.5, f + 14.5, y, { seg: 16 });
  k.t(part, 'P', r + 1.4, f + 16, f + 23, y, { seg: 16, color: 0x0c0d0f });
  const pins = a.blade === 'serrated' ? [-1, 0, 1] : [-1, 1];
  for (const s of pins) {
    k.b(part, 'C', f + 22, f + 33, y + s * r * 0.62 - 1.5, y + s * r * 0.62 + 1.5, 3, { bevel: 0.6, color: a.blade === 'blackblade' ? 0x3a4047 : 0xe4e9ed });
    k.b(part, 'X', f + 30.5, f + 33.6, y + s * r * 0.62 - 1.8, y + s * r * 0.62 + 1.8, 3.6, { bevel: 0.5 });
  }
}

/** Runder Griff mit Rippen, Schalter und Schlaufe. */
function handle(k: Forge, part: Part, a: Att, f0: number, f1: number, y: number, r: number, leather = false): void {
  k.t(part, 'F', r, f1, f0, y, { seg: 18 });
  const n = Math.floor((f0 - f1 - 16) / 9);
  for (let i = 0; i < n; i++) k.t(part, 'P', r + 0.9, f1 + 8 + i * 9, f1 + 13 + i * 9, y, { seg: 18, color: leather ? 0x3a2417 : a.handle === 'cordhandle' ? (i % 2 ? 0x5d6b45 : 0x4a5638) : GRIP });
  k.t(part, 'M', r + 2.4, f0 - 3, f0 + 3, y, { seg: 18 });
  k.t(part, 'M', r + 1.6, f1 - 5, f1 + 2, y, { seg: 18 });
  k.b(part, 'A', f0 - 15, f0 - 6, y + r - 1, y + r + 2.4, 6, { r: 1.4, bevel: 0.7 });
  if (a.handle === 'ringhandle') {
    // Handschutz: Bügel unter den Fingern
    k.e(part, 'A', 7, [[f0 + 2, y - r + 1, 2], [f0 + 2, y - r - 26, 10], [f1 + 4, y - r - 26, 10], [f1 + 4, y - r + 1, 2]], {
      bevel: 1.6, holes: [[[f0 - 5, y - r - 1, 2], [f0 - 5, y - r - 19, 6], [f1 + 11, y - r - 19, 6], [f1 + 11, y - r - 1, 2]]],
    });
  }
}

const kampfmesser = (k: Forge, a: Att): KnifeMounts => {
  handle(k, 'body', a, 0, -118, 0, 13.5, true);
  k.t('body', 'H', 10, 3, 128, 0, { seg: 18 });
  for (let i = 0; i < 4; i++) k.t('body', 'A', 10.7, 16 + i * 26, 19 + i * 26, 0, { seg: 18 });
  head(k, 'body', a, 126, 0, 10);
  return { blade: [150, 0], handle: [-60, -8], skin: [60, 6], tip: [160, 0], hand: [-56, 0], glow: [[24, 100, 0, 20.4]] };
};

const springer = (k: Forge, a: Att): KnifeMounts => {
  handle(k, 'body', a, 0, -112, 0, 11.5);
  k.pivot('blade', 0, 0);
  k.t('blade', 'H', 8.6, -96, 46, 0, { seg: 16 });
  k.t('blade', 'C', 6.6, 44, 92, 0, { seg: 16 });
  for (const f of [44, 90]) k.t('blade', 'M', f < 60 ? 9.2 : 7.4, f - 3, f + 2, 0, { seg: 16 });
  head(k, 'blade', a, 92, 0, 6.4);
  return { blade: [116, 0], handle: [-60, -6], skin: [22, 5], tip: [126, 0], hand: [-58, 0], glow: [[8, 38, 0, 17.6]] };
};

const butterfly = (k: Forge, a: Att): KnifeMounts => {
  // Griff und Stab sind getrennt: beim Wirbeln dreht sich alles um die Hand
  k.pivot('handleA', -4, 0);
  k.group('handleB');
  handle(k, 'handleA', a, -6, -112, 0, 10);
  k.t('body', 'H', 8, -2, 96, 0, { seg: 16 });
  k.t('body', 'M', 10.6, -4, 4, 0, { seg: 16 });
  for (let i = 0; i < 3; i++) k.t('body', 'P', 8.6, 14 + i * 24, 26 + i * 24, 0, { seg: 16, color: GRIP });
  head(k, 'body', a, 94, 0, 8);
  return { blade: [118, 0], handle: [-60, -6], skin: [32, 5], tip: [128, 0], hand: [-58, 0], glow: [[28, 37, 0, 16.6]] };
};

const karambit = (k: Forge, a: Att): KnifeMounts => {
  // Gebogener Stab: der Haken zeigt nach unten, hinten der Fingerring
  const grip: Pt[] = [[4, 13, 4], [-30, 12, 14], [-66, 2, 18], [-92, -14, 6], [-84, -36, 6], [-70, -26, 6], [-48, -19, 6], [-26, -13, 6], [-2, -13, 4]];
  k.e('body', 'F', 20, grip, { bevel: 5 });
  k.e('body', 'M', 6, roundProfile(grip).map(([f, y]) => [f, y + 0.6] as Pt), { bevel: 0.6 });
  if (a.handle) for (let i = 0; i < 5; i++) k.b('body', 'A', -24 - i * 7, -21 - i * 7, -12 - i * 1.6, 6 - i * 1.6, 20.6, { bevel: 0.5, slant: 5 });
  k.ring('body', 'H', 15, 4, -100, -36);
  const at = (t: number, r: number): Pt => [4 + Math.sin(t) * r, -60 + Math.cos(t) * r];
  const steps = 9;
  const outer = Array.from({ length: steps }, (_, i) => at((i / (steps - 1)) * 1.45, 72));
  const inner = Array.from({ length: steps }, (_, i) => at((1 - i / (steps - 1)) * 1.45, 50));
  k.e('body', 'H', 16, [...outer, ...inner], { bevel: 5 });
  const [f, y] = at(1.45, 61);
  k.b('body', 'X', f - 9, f + 9, y - 6, y - 2, 15, { bevel: 1 });
  for (const s of a.blade === 'serrated' ? [-1, 0, 1] : [-1, 1]) k.b('body', 'C', f + s * 6 - 1.6, f + s * 6 + 1.6, y - 16, y - 5, 3.2, { bevel: 0.6, color: 0xe4e9ed });
  return { blade: [f, y], handle: [-46, -18], skin: [24, 6], tip: [f, y - 16], hand: [-46, -8], glow: [[10, 40, -4, 16.8]] };
};

const machete = (k: Forge, a: Att): KnifeMounts => {
  handle(k, 'body', a, 0, -124, 0, 14);
  k.t('body', 'H', 11, 3, 270, 0, { seg: 18 });
  for (let i = 0; i < 6; i++) k.t('body', i % 2 ? 'A' : 'P', 11.8, 22 + i * 40, 34 + i * 40, 0, { seg: 18, ...(i % 2 ? {} : { color: GRIP }) });
  // Quergriff wie bei einem Tonfa
  k.b('body', 'P', -6, 10, -46, -10, 15, { r: 4, bevel: 4, color: GRIP });
  head(k, 'body', a, 268, 0, 11);
  return { blade: [292, 0], handle: [-60, -8], skin: [90, 6], tip: [302, 0], hand: [-58, 0], glow: [[40, 210, 0, 22.4]] };
};

export const BATONS: Record<KnifeId, (k: Forge, a: Att) => KnifeMounts> = { kampfmesser, springer, butterfly, karambit, machete };
