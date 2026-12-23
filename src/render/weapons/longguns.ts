import type { Forge } from './forge';
import { barrel, bipod, birdcage, boxMag, flipSights, guard, handGripMod, muzzleDevice, peep, pistolGrip, railMod, round, stockMod, trigger, underGrip, type GunBuilder } from './kit';

/** Langwaffen. y = 0 ist die Unterkante des Gehäuses am Abzug, f = 0 der Abzug. */

/** Auswurffenster rechts mit sichtbarem Verschluss (Verschluss bewegt sich mit `slide`). */
function port(k: Forge, f0: number, f1: number, y0: number, y1: number, w: number): void {
  k.b('body', 'P', f0, f1, y0, y1, 2, { x: w / 2 - 0.7, r: 1.5, bevel: 0.3, color: 0x070708 });
  k.b('slide', 'C', f0 + 3, f1 - 3, y0 + 2, y1 - 2, 2.4, { x: w / 2 - 0.6, r: 1.5, bevel: 0.5, color: 0x9198a0 });
  k.b('slide', 'M', f0 + 5, f0 + 10, y0 + 3, y1 - 5, 2.8, { x: w / 2 - 0.5, bevel: 0.4 });
}

const pins = (k: Forge, w: number, ...at: readonly (readonly [number, number])[]): void => {
  for (const [f, y] of at) k.x('body', 'C', 2.6, w + 0.8, f, y, { seg: 12, color: 0x565d64 });
};

/** Lüftungsschlitze auf beiden Seiten. */
function vents(k: Forge, f0: number, f1: number, n: number, y0: number, y1: number, w: number, slant = 0): void {
  const s = (f1 - f0) / n;
  for (let i = 0; i < n; i++) k.b('body', 'P', f0 + i * s + s * 0.2, f0 + (i + 1) * s - s * 0.2, y0, y1, w + 0.6, { r: Math.min(3, Math.abs(y1 - y0) * 0.4), bevel: 0.2, slant, color: 0x0a0b0c });
}

const wespe: GunBuilder = (k, a) => {
  const by = 40;
  k.e('body', 'H', 40, [[-120, 4, 5], [-126, 30, 6], [-120, 62, 5], [96, 62, 4], [150, 58, 6], [156, 44, 5], [150, 24, 6], [96, 18, 4], [88, 0, 4], [-40, 0, 4]], { bevel: 3 });
  k.e('body', 'P', 41, [[-108, 10, 3], [-50, 10, 3], [-44, 20, 3], [-104, 20, 3]], { bevel: 0.4, color: 0x121315 });
  k.b('body', 'A', -104, 90, 23, 25, 41, { bevel: 0.4 });
  vents(k, 100, 150, 4, 28, 40, 40, 4);
  port(k, 14, 66, 34, 54, 40);
  k.rail('body', -112, 142, 61.6, 21);
  k.b('slide', 'M', 74, 92, 48, 56, 56, { r: 2.5 });
  const tip = barrel(k, a, 8, 150, 196, by, { short: 34, long: 70 });
  k.t('body', 'M', 13, 148, 160, by);
  // Magazinschacht vor dem Abzug
  k.e('body', 'H', 34, [[44, 6], [88, 6], [86, -40, 4], [46, -40, 4]], { bevel: 2.4 });
  k.ribs('body', 'P', 50, 84, 5, -34, -6, 34.8);
  k.x('body', 'M', 5, 6, 40, -14, { x: 13, seg: 14 });
  boxMag(k, a, { f: 66, y: 4, d: 33, w: 23, len: 172, lean: 8, curve: 8, round: 4.6 });
  pistolGrip(k, 'F', -20, 2, { w: 31, len: 96, lean: 30 });
  handGripMod(k, a, -22, -4, 88, 28, 31);
  guard(k, 'H', -20, 44, 1, 40, { square: true, w: 14 });
  trigger(k, 0, 25);
  k.e('body', 'M', 3, [[-44, 12, 2], [-26, 13, 2], [-26, 17, 2], [-44, 17, 2]], { x: -21, bevel: 0.7 });
  k.x('body', 'M', 5, 43, -44, 14, { seg: 14 });
  pins(k, 40, [-70, 40], [30, 10], [-14, 8]);
  k.e('body', 'F', 34, [[90, 16], [146, 22], [142, -2, 5], [100, -8, 6]], { bevel: 3.5 });
  if (!stockMod(k, a, -122, 34, 205)) {
    k.b('body', 'M', -140, -122, 12, 54, 32, { r: 3 });
    for (const y of [48, 20]) k.b('body', 'M', -304, -134, y - 3.4, y + 3.4, 10, { bevel: 1.4 });
    k.e('body', 'P', 34, [[-316, 62, 6], [-300, 60, 4], [-298, -36, 4], [-310, -40, 6]], { bevel: 3 });
    k.b('body', 'P', -250, -180, 50, 58, 20, { r: 3 });
  }
  if (!a.sight) flipSights(k, -90, 128, 67);
  underGrip(k, a, 118, -6);
  railMod(k, a, [124, 40, 30]);
  const m = muzzleDevice(k, a, tip, by, 8);
  return {
    sight: [-10, 67], aim: [-90, 87], muzzle: [m, by], muzzleR: 8, barrel: [168, by], mag: [70, -140], magDir: [0.08, -1], grip: a.grip === 'lightgrip' ? [118, -30] : [118, -8], rail: [124, 40, 22], stock: [-134, 34],
    eject: [40, 46, 20], hand: [-44, -38], support: [118, -14], glow: [[-100, 92, 28, 40], [100, 146, 52, 37]],
  };
};

const uzi: GunBuilder = (k, a) => {
  const by = 38;
  // Blechkasten mit Sicken
  k.e('body', 'H', 44, [[-150, 0, 3], [-152, 60, 4], [-146, 66, 4], [130, 66, 4], [136, 58, 5], [136, 14, 4], [128, 0, 4]], { bevel: 3 });
  for (const y of [14, 48]) k.b('body', 'H', -140, -10, y, y + 5, 46.4, { r: 2, bevel: 1.6 });
  k.b('body', 'H', 60, 126, 48, 53, 46.4, { r: 2, bevel: 1.6 });
  port(k, 4, 56, 30, 56, 44);
  k.b('body', 'M', -138, 118, 65.5, 69, 24, { bevel: 1.4 });
  k.b('body', 'P', -30, 90, 68.6, 69.4, 8, { bevel: 0.1, color: 0x060607 });
  k.v('slide', 'M', 8, 69, 82, 28, { r2: 10, seg: 16 });
  k.b('slide', 'P', 26.6, 29.4, 78, 82.6, 21, { bevel: 0.2, color: 0x060607 });
  k.t('body', 'M', 18, 136, 154, by, { seg: 12 });
  for (let i = 0; i < 6; i++) k.b('body', 'P', 139, 151, by + 17 * Math.cos((i / 6) * 6.283) - 1.4, by + 17 * Math.cos((i / 6) * 6.283) + 1.4, 3, { x: Math.sin((i / 6) * 6.283) * 17.2, bevel: 0.3 });
  const tip = barrel(k, a, 8, 150, 196, by, { short: 32, long: 80 });
  // Griff in der Mitte, Magazin läuft hindurch
  k.e('body', 'F', 34, [[-76, 2], [-22, 2], [-22, -14, 4], [-28, -100, 5], [-32, -108, 3], [-76, -104, 4], [-72, -40, 14], [-70, -12, 8]], { bevel: 4.5 });
  for (let i = 0; i < 8; i++) k.b('body', 'P', -66 + i * 0.4, -34 + i * 0.4 - i, -26 - i * 8.6, -22 - i * 8.6, 34.8, { bevel: 0.5, color: 0x121315 });
  k.b('body', 'M', -80, -72, -52, -8, 14, { r: 3 });
  handGripMod(k, a, -24, -4, 92, 8, 34);
  boxMag(k, a, { f: -50, y: 0, d: 31, w: 22, len: 172, lean: -6, ribs: 2, round: 4.6 });
  guard(k, 'M', -20, 42, 1, 44, { w: 13 });
  trigger(k, 0, 26);
  k.b('body', 'M', -42, -22, 6, 11, 4, { x: -23, r: 1.5 });
  // Handschutz
  k.e('body', 'F', 48, [[44, 20, 4], [128, 20, 4], [128, -6, 6], [116, -20, 8], [58, -20, 8], [44, -4, 5]], { bevel: 5 });
  for (let i = 0; i < 6; i++) k.b('body', 'P', 56 + i * 11, 60 + i * 11, -14, 14, 48.8, { r: 2, bevel: 0.5, color: 0x121315 });
  k.screw('body', 86, 13, 48.6);
  if (!stockMod(k, a, -150, 34, 200)) {
    k.x('body', 'M', 9, 34, -158, 12, { seg: 16 });
    for (const x of [-13, 13]) {
      k.e('body', 'M', 4, [[-156, 18], [-156, 6], [-236, -10, 4], [-330, 8], [-330, 18], [-236, 2, 4]], { x, bevel: 1 });
    }
    k.e('body', 'M', 36, [[-338, 46, 6], [-328, 46, 4], [-326, -44, 4], [-336, -48, 6]], { bevel: 2.4 });
    for (let i = 0; i < 6; i++) k.b('body', 'P', -339, -336, -36 + i * 13, -30 + i * 13, 30, { bevel: 0.5 });
  }
  if (!a.sight) {
    k.b('body', 'M', -138, -116, 68, 74, 26, { r: 2 });
    for (const x of [-9, 9]) k.e('body', 'M', 3, [[-136, 72], [-118, 72], [-122, 92, 4], [-132, 92, 4]], { x, bevel: 0.7 });
    peep(k, -128, -124, 72, 83);
    for (const x of [-9, 9]) k.e('body', 'M', 3, [[100, 68], [120, 68], [116, 92, 4], [104, 92, 4]], { x, bevel: 0.7 });
    k.v('body', 'M', 1.7, 68, 83, 110, { seg: 10 });
  } else k.rail('body', -60, 60, 68.4, 21);
  underGrip(k, a, 86, -20);
  railMod(k, a, [96, 38, 33]);
  const m = muzzleDevice(k, a, tip, by, 8);
  return {
    sight: [-20, 73.6], aim: [-126, 83], muzzle: [m, by], muzzleR: 8, barrel: [172, by], mag: [-60, -160], magDir: [-0.06, -1], grip: [86, -20], rail: [96, 38, 24], stock: [-156, 26],
    eject: [30, 43, 22], hand: [-46, -44], support: [86, -26], glow: [[-136, 0, 32, 44], [66, 128, 36, 44]],
  };
};

const mp5: GunBuilder = (k, a) => {
  const by = 36;
  // Rohrgehäuse aus zwei Zylindern, darunter das Griffstück
  k.t('body', 'H', 19, -146, 128, by, { seg: 26 });
  k.t('body', 'H', 11.5, 40, 262, by + 27, { seg: 20 });
  k.b('body', 'H', -146, 126, by + 8, by + 27, 21, { bevel: 4 });
  k.b('body', 'H', -140, 40, by + 24, by + 34, 17, { r: 3, bevel: 3 });
  for (const f of [-120, -84, -48]) k.b('body', 'P', f, f + 22, by + 12, by + 15, 22, { r: 1.5, bevel: 0.3, color: 0x121315 });
  k.e('body', 'H', 27, [[-140, 24], [-146, 6, 4], [-120, 0, 4], [66, 0, 3], [66, 24]], { bevel: 3 });
  port(k, 20, 66, 34, 50, 38.5);
  // Ladehebel links vorn
  k.b('slide', 'M', 196, 208, by + 22, by + 32, 14, { x: -14, r: 3 });
  k.v('slide', 'P', 5, by + 18, by + 36, 202, { x: -22, seg: 14 });
  k.b('body', 'P', 60, 250, by + 26, by + 29, 2, { x: -11, bevel: 0.2, color: 0x060607 });
  // Magazinschacht
  k.e('body', 'H', 27, [[64, 20], [110, 24], [112, -10, 4], [106, -26, 3], [68, -24, 3]], { bevel: 2 });
  boxMag(k, a, { f: 88, y: 0, d: 32, w: 21, len: 168, lean: 10, curve: 26, round: 4.6 });
  k.b('body', 'M', 52, 64, -14, 2, 11, { r: 3 });
  // Handschutz
  k.e('body', 'F', 44, [[118, by + 16, 6], [258, by + 14, 8], [264, by - 2, 6], [256, by - 24, 10], [126, by - 34, 10], [118, by - 20, 5]], { bevel: 8 });
  for (let i = 0; i < 11; i++) k.b('body', 'P', 134 + i * 10.6, 138 + i * 10.6, by - 24, by + 4, 44.6, { r: 2, bevel: 0.7, color: 0x121315 });
  const tip = barrel(k, a, 7.4, 256, 322, by, { short: 26, long: 74 });
  for (let i = 0; i < 3; i++) k.b('body', 'M', 300, 306, by - 9, by + 9, 5, { x: [-7, 0, 7][i], bevel: 1 });
  // Kornring
  k.b('body', 'M', 262, 282, by - 4, by + 34, 22, { r: 4, bevel: 2 });
  if (!a.sight) {
    k.h('body', 'M', 13.5, 10.6, 264, 278, by + 46);
    k.b('body', 'M', 269, 273, by + 34, by + 46, 2.4, { bevel: 0.5 });
    k.b('body', 'M', -128, -92, by + 32, by + 40, 18, { r: 2 });
    k.x('body', 'M', 5.5, 24, -104, by + 38, { seg: 14 });
    peep(k, -122, -116, by + 38, by + 46);
  } else k.rail('body', -80, 40, by + 33.6, 21);
  // Griffstück mit Feuerwahlhebel
  pistolGrip(k, 'F', -18, 4, { w: 33, len: 104, lean: 32 });
  handGripMod(k, a, -20, -4, 94, 30, 33);
  k.e('body', 'F', 34, [[-90, 22, 4], [62, 22, 3], [60, 6, 3], [30, 0, 4], [-80, 0, 6]], { bevel: 3 });
  guard(k, 'F', -20, 50, 2, 42, { w: 16, square: true });
  trigger(k, 0, 26);
  k.x('body', 'M', 6, 37, -38, 11, { seg: 16 });
  k.e('body', 'M', 3, [[-40, 14, 2], [-20, 9, 1.5], [-20, 6, 1.5], [-40, 8, 2]], { x: -18, bevel: 0.7 });
  for (const [i, col] of [[0, 0xf4f4f4], [1, 0xe5341d], [2, 0xe5341d]] as const) k.b('body', 'S', -14 + i * 6, -11 + i * 6, 13, 16, 34.6, { bevel: 0.1, color: col });
  pins(k, 34, [54, 12], [-76, 12]);
  if (!stockMod(k, a, -146, 28, 205)) {
    k.e('body', 'F', 34, [[-138, 52, 6], [-150, 0, 6], [-190, 2, 20], [-262, -44, 14], [-348, -78, 5], [-352, 36, 5], [-336, 42, 5], [-200, 46, 20]], { bevel: 7 });
    k.b('body', 'P', -360, -347, -80, 40, 34, { r: 4, bevel: 3 });
    for (let i = 0; i < 9; i++) k.b('body', 'P', -361.5, -358, -72 + i * 12, -67 + i * 12, 30, { bevel: 0.6 });
  }
  underGrip(k, a, 190, by - 32);
  railMod(k, a, [214, by, 30]);
  const m = muzzleDevice(k, a, tip, by, 7.4);
  return {
    sight: [-20, by + 39], aim: [-119, by + 46], muzzle: [m, by], muzzleR: 7.4, barrel: [296, by], mag: [112, -132], magDir: [0.25, -1], grip: [190, by - 34], rail: [214, by, 22], stock: [-166, 26],
    eject: [44, 42, 19], hand: [-44, -40], support: [186, by - 38], glow: [[-134, 10, 27, 38.6], [56, 116, 63, 23]],
  };
};

const p90: GunBuilder = (k, a) => {
  const by = 34;
  // Bullpup-Gehäuse mit zwei großen Griffschlaufen
  k.e('body', 'F', 46, [[-300, 62, 8], [-306, -46, 10], [-262, -58, 12], [-160, -52, 26], [-120, -84, 16], [-86, -90, 14], [-52, -76, 14], [-30, -72, 12], [0, -84, 14], [44, -86, 16], [78, -66, 16], [96, -30, 14], [104, 6, 8], [96, 56, 8]], {
    bevel: 7, holes: [
      [[-148, 6, 18], [-60, 12, 14], [-50, -18, 12], [-58, -58, 14], [-92, -66, 16], [-122, -58, 18], [-150, -30, 18]],
      [[-26, 8, 10], [54, 8, 14], [66, -14, 14], [56, -48, 18], [26, -62, 16], [-4, -58, 14], [-22, -36, 12]],
    ],
  });
  k.b('body', 'P', -308, -296, -44, 56, 44, { r: 5, bevel: 3 });
  for (let i = 0; i < 7; i++) k.b('body', 'P', -309.5, -305, -36 + i * 12, -30 + i * 12, 38, { bevel: 0.7 });
  // Oberteil mit Schiene
  k.e('body', 'H', 38, [[-288, 60, 4], [-284, 78, 6], [110, 78, 5], [120, 66, 5], [120, 24, 6], [104, 16, 4], [96, 58]], { bevel: 3 });
  // Transparentes Magazin quer auf dem Rücken
  k.b('mag', 'P', -270, 96, 78.5, 84, 36, { r: 2, color: 0x1a1c1f });
  k.b('mag', 'L', -268, 60, 83, 99, 34, { r: 3, bevel: 2 });
  for (let i = 0; i < 34; i++) k.x('mag', 'R', 3.6, 26, -258 + i * 9, 91, { seg: 10 });
  for (let i = 0; i < 34; i++) k.x('mag', 'A', 1.7, 5, -258 + i * 9, 91, { x: -15, seg: 8, color: 0xb0683c });
  k.b('mag', 'P', 58, 98, 82, 99, 36, { r: 4, bevel: 2.4, color: a.magazine === 'apmag' ? 0xb3261e : 0x1f2225 });
  k.t('mag', 'P', 17, -282, -262, 88, { seg: 20 });
  if (a.magazine === 'extmag' || a.magazine === 'drum') k.b('mag', 'A', -262, 56, 98, a.magazine === 'drum' ? 118 : 108, 34, { r: 4, bevel: 2.4 });
  if (a.magazine === 'quickmag') k.e('mag', 'A', 12, [[62, 98], [94, 98], [88, 120, 8], [68, 120, 8]], { bevel: 2, holes: [[[70, 100], [87, 100], [83, 114, 5], [73, 114, 5]]] });
  if (a.magazine === 'apmag') k.b('mag', 'A', -120, -112, 82, 100, 35, { bevel: 0.6, color: 0xb3261e });
  // Brücke für die Optik
  k.e('body', 'H', 30, [[-34, 98], [104, 98], [116, 76, 5], [122, 76], [122, 108, 6], [-34, 108, 4]], { bevel: 2.4 });
  for (const s of [-1, 1]) k.e('body', 'H', 4, [[-34, 74], [-10, 74], [-14, 106], [-32, 106]], { x: s * 19.4, bevel: 1 });
  k.rail('body', -30, 100, 107.6, 21);
  const tip = barrel(k, a, 7.6, 112, 176, by, { short: 34, long: 80 });
  k.t('body', 'M', 14, 116, 130, by);
  const end = a.muzzle ? tip : birdcage(k, tip, by, 10);
  trigger(k, 2, 26, 'M', true);
  for (const s of [-1, 1]) k.b('slide', 'M', 70, 84, 60, 70, 8, { x: s * 23, r: 3 });
  for (const y of [28, 44]) k.b('body', 'P', -230, -150, y, y + 5, 46.8, { r: 2, bevel: 0.4, color: 0x121315 });
  pins(k, 46, [-180, 12], [84, 20], [-270, 20]);
  handGripMod(k, a, -34, -6, 60, 6, 46);
  if (!a.sight) {
    peep(k, -22, -16, 112, 121);
    k.v('body', 'M', 1.5, 112, 121, 90, { seg: 8 });
    for (const x of [-7, 7]) k.b('body', 'M', 86, 94, 112, 126, 2, { x, r: 1, bevel: 0.4 });
  }
  // Schaftaufsätze werden hinten angesetzt
  if (a.stock) {
    k.e('body', a.stock === 'heavystock' ? 'F' : 'A', a.stock === 'heavystock' ? 44 : 30, [[-304, 58, 5], [-338, 58, 6], [-340, -52, 6], [-304, -44, 5]], { bevel: 3, holes: a.stock === 'heavystock' ? [] : [[[-312, 46, 4], [-328, 46, 4], [-329, -38, 4], [-312, -34, 4]]] });
    k.b('body', 'P', -350, -338, -52, 60, 42, { r: 4, bevel: 3 });
  }
  if (a.grip && a.grip !== 'rubbergrip') underGrip(k, a, 40, -84);
  railMod(k, a, [84, 44, 30]);
  const m = muzzleDevice(k, a, end, by, 7.6);
  return {
    sight: [30, 113], aim: [-19, 121], muzzle: [m, by], muzzleR: 7.6, barrel: [142, by], mag: [-120, 96], magDir: [0.2, 1], grip: [44, -80], rail: [84, 44, 23], stock: [-300, 10],
    eject: [-190, -40, 0], hand: [-54, -34], support: [30, -76], glow: [[-280, 90, 68, 38], [-280, -170, -22, 46]],
  };
};

const hammer: GunBuilder = (k, a) => {
  const by = 40;
  k.e('body', 'H', 38, [[-120, 34, 10], [-124, 10, 8], [-104, 0, 5], [96, 0, 4], [104, 8, 4], [104, 52, 5], [-60, 58, 12]], { bevel: 5 });
  port(k, 14, 80, 24, 44, 38);
  k.b('body', 'P', 20, 88, -0.8, 2, 22, { r: 3, bevel: 0.3, color: 0x070708 });
  k.b('body', 'A', -96, 6, 8, 10, 38.6, { bevel: 0.3 });
  pins(k, 38, [-46, 10], [10, 8]);
  k.x('body', 'M', 5, 40, -28, 8, { seg: 14 });
  const tip = barrel(k, a, 11.4, 100, 480, by, { short: 130, long: 80, bore: 8.6 });
  const tube = a.magazine === 'extmag' ? 460 : 380;
  k.t('body', 'M', 11.4, 100, tube, 15, { seg: 20 });
  k.t('mag', 'M', 13, tube - 6, tube + 14, 15, { r2: 12, seg: 20 });
  k.t('mag', 'C', 5, tube + 13, tube + 17, 15, { seg: 12 });
  if (a.magazine === 'apmag') k.t('mag', 'A', 13.4, tube - 2, tube + 3, 15, { seg: 20, color: 0xb3261e });
  k.b('body', 'M', tube - 40, tube - 26, 10, by + 4, 16, { r: 4 });
  k.b('body', 'M', 104, tip - 20, by + 11, by + 14, 7, { bevel: 0.6 });
  for (let f = 120; f < tip - 24; f += 26) k.b('body', 'P', f, f + 14, by + 11.5, by + 12.8, 7.6, { bevel: 0.1, color: 0x070708 });
  // Vorderschaft: bewegt sich beim Repetieren
  k.e('slide', 'F', 46, [[180, 28, 6], [330, 28, 6], [334, 8, 8], [322, -10, 9], [192, -12, 9], [178, 6, 8]], { bevel: 8 });
  for (let i = 0; i < 11; i++) k.b('slide', 'P', 194 + i * 11.4, 199 + i * 11.4, -9, 22, 46.6, { r: 2, bevel: 0.8, color: 0x1a1512 });
  for (const s of [-1, 1]) k.b('slide', 'M', 88, 184, 12, 18, 2.4, { x: s * 16, bevel: 0.6 });
  // Patronenhalter an der Seite
  for (let i = 0; i < 5; i++) {
    k.v('body', 'A', 7.4, 14, 42, -72 + i * 17, { x: -26, seg: 14, color: 0xa3211c });
    k.v('body', 'R', 7.7, 8, 16, -72 + i * 17, { x: -26, seg: 14 });
  }
  k.b('body', 'P', -84, 6, 18, 34, 5, { x: -20.5, r: 3 });
  guard(k, 'M', -24, 46, 1, 36, { w: 13 });
  trigger(k, 0, 24);
  if (!stockMod(k, a, -112, 28, 220)) {
    k.e('body', 'F', 40, [[-96, 48, 6], [-96, 2, 4], [-118, -22, 14], [-150, -34, 14], [-168, -24, 14], [-206, -34, 20], [-336, -86, 6], [-344, 16, 6], [-200, 22, 30], [-150, 26, 16]], { bevel: 9 });
    for (const dir of [-1, 1]) for (let i = 0; i < 7; i++) k.e('body', 'F', 40.8, [[-150, -12 + i * 4 - dir * 6], [-124, -4 + i * 4 + dir * 6], [-124, -3 + i * 4 + dir * 6], [-150, -11 + i * 4 - dir * 6]], { bevel: 0.3 });
    k.b('body', 'P', -356, -340, -86, 16, 36, { r: 5, bevel: 3, color: 0x6b231c });
    for (let i = 0; i < 6; i++) k.b('body', 'P', -357.5, -354, -76 + i * 15, -68 + i * 15, 30, { r: 2, bevel: 0.6 });
  } else pistolGrip(k, 'F', -38, 2, { w: 32 });
  if (!a.sight) {
    k.n('body', 'M', -40, -30, [[-7, 54], [7, 54], [6, 64, 1.5], [2, 64], [2, 60], [-2, 60], [-2, 64], [-6, 64, 1.5]], { bevel: 0.6 });
    k.v('body', 'R', 2.4, by + 13, by + 23.4, tip - 12, { seg: 12 });
  } else k.rail('body', -50, 86, 55, 21);
  underGrip(k, a, 256, -12);
  railMod(k, a, [380 > tip - 40 ? tip - 60 : 380, by - 4, 27]);
  const m = muzzleDevice(k, a, tip, by, 11.4);
  return {
    sight: [10, 60.4], aim: [-35, 62], muzzle: [m, by], muzzleR: 11.4, barrel: [tip - 90, by], mag: [tube, 15], magDir: [1, 0], grip: [256, -14], rail: [Math.min(380, tip - 60), by - 4, 18], stock: [-150, 0],
    eject: [48, 34, 19], hand: [-74, -14], support: [256, -20], glow: [[-100, 6, 46, 37], [110, Math.min(320, tip - 60), by, 23.4]],
  };
};

const spas12: GunBuilder = (k, a) => {
  const by = 44;
  k.e('body', 'H', 42, [[-130, 50, 8], [-134, 6, 6], [-110, 0, 5], [100, 0, 4], [106, 10, 4], [106, 60, 5], [-90, 62, 8]], { bevel: 4 });
  port(k, 6, 78, 26, 50, 42);
  k.x('slide', 'M', 5, 16, 14, 36, { x: 26, seg: 14 });
  k.b('body', 'P', -120, -30, 38, 42, 42.8, { r: 1.5, bevel: 0.3, color: 0x101113 });
  k.b('body', 'P', -120, -30, 46, 50, 42.8, { r: 1.5, bevel: 0.3, color: 0x101113 });
  pins(k, 42, [-60, 12], [22, 10], [-104, 24]);
  const tip = barrel(k, a, 11.6, 100, 440, by, { short: 90, long: 80, bore: 8.6 });
  const tube = a.magazine === 'extmag' ? 430 : 372;
  k.t('body', 'M', 12, 100, tube, 17, { seg: 20 });
  k.t('mag', 'M', 14, tube - 8, tube + 16, 17, { seg: 8 });
  if (a.magazine === 'apmag') k.t('mag', 'A', 14.4, tube, tube + 4, 17, { seg: 8, color: 0xb3261e });
  // Hitzeschild mit Lochreihen
  k.n('body', 'H', 106, Math.min(330, tip - 60), [[-17, by - 8, 4], [-19, by + 8, 6], [-12, by + 20, 6], [12, by + 20, 6], [19, by + 8, 6], [17, by - 8, 4], [14, by - 8], [15.4, by + 7, 5], [10, by + 17, 5], [-10, by + 17, 5], [-15.4, by + 7, 5], [-14, by - 8]], { bevel: 0.8 });
  for (let f = 122; f < Math.min(330, tip - 60) - 16; f += 22) {
    k.x('body', 'P', 4.4, 38.6, f, by + 4, { seg: 14, color: 0x070708 });
    k.v('body', 'P', 4, by + 19, by + 20.6, f + 11, { seg: 14, color: 0x070708 });
  }
  k.e('slide', 'F', 50, [[150, 34, 5], [316, 34, 5], [322, 14, 8], [312, -12, 10], [168, -14, 10], [148, 8, 8]], { bevel: 8 });
  for (let i = 0; i < 9; i++) k.b('slide', 'P', 170 + i * 15, 178 + i * 15, -9, 26, 50.6, { r: 3, bevel: 1, color: 0x101113 });
  k.x('slide', 'M', 5, 51.4, 306, 24, { seg: 14 });
  pistolGrip(k, 'F', -24, 4, { w: 34, len: 104, lean: 36 });
  handGripMod(k, a, -26, -4, 94, 34, 34);
  guard(k, 'F', -22, 48, 2, 42, { w: 15, square: true });
  trigger(k, 0, 26);
  k.e('body', 'M', 4, [[-50, 8, 3], [-30, 6, 2], [-30, 11, 2], [-50, 14, 3]], { x: -22, bevel: 0.8 });
  if (!stockMod(k, a, -132, 34, 215)) {
    // Blechschaft mit Haken
    for (const x of [-20, 20]) k.e('body', 'M', 4, [[-116, 48, 4], [-116, 30, 4], [-316, 24, 5], [-316, 44, 5]], { x, bevel: 1 });
    k.x('body', 'M', 9, 46, -122, 40, { seg: 18 });
    k.e('body', 'M', 42, [[-320, 52, 6], [-308, 52, 4], [-306, -30, 4], [-316, -34, 6]], { bevel: 2 });
    k.e('body', 'M', 10, [[-316, -26, 4], [-306, -26, 4], [-300, -54, 10], [-320, -72, 12], [-344, -66, 10], [-346, -56, 4], [-324, -60, 8], [-312, -50, 6]], { bevel: 1.6 });
    k.b('body', 'P', -324, -317, -26, 46, 36, { r: 2, bevel: 1.6 });
  }
  if (!a.sight) {
    peep(k, -110, -102, 58, 68);
    k.e('body', 'M', 4, [[tip - 26, by + 10], [tip - 4, by + 10], [tip - 8, by + 24, 1], [tip - 14, by + 26, 1]], { bevel: 0.7 });
  } else k.rail('body', -80, 90, 60, 21);
  underGrip(k, a, 244, -14);
  railMod(k, a, [Math.min(360, tip - 50), by - 6, 28]);
  const m = muzzleDevice(k, a, tip, by, 11.6);
  return {
    sight: [0, 65.4], aim: [-106, 69], muzzle: [m, by], muzzleR: 11.6, barrel: [tip - 70, by], mag: [tube + 4, 17], magDir: [1, 0], grip: [244, -16], rail: [Math.min(360, tip - 50), by - 6, 18], stock: [-170, 36],
    eject: [42, 38, 21], hand: [-48, -42], support: [240, -22], glow: [[-120, 0, 32, 42], [112, Math.min(320, tip - 70), by + 14, 32]],
  };
};

const falke: GunBuilder = (k, a) => {
  const by = 42;
  k.e('body', 'H', 42, [[-150, 14, 5], [-154, 58, 6], [-146, 66, 4], [130, 66, 4], [130, 26, 5], [92, 20, 5], [90, 6, 4], [40, 0, 4], [-60, 0, 4], [-128, 8, 5]], { bevel: 3.5 });
  k.e('body', 'A', 42.8, [[-138, 32, 2], [-20, 32, 2], [-10, 38, 2], [-138, 38, 2]], { bevel: 0.5 });
  port(k, 12, 76, 34, 56, 42);
  k.b('body', 'H', 78, 86, 32, 60, 47, { r: 3, bevel: 2 });
  k.rail('body', -140, 316, 65.6, 21);
  k.b('slide', 'M', -100, -84, 50, 60, 60, { r: 3 });
  // Vorderschaft mit Schlitzen
  k.e('body', 'F', 46, [[126, 64, 4], [312, 62, 5], [322, 50, 6], [318, 24, 7], [300, 12, 7], [136, 10, 7], [126, 22, 4]], { bevel: 5 });
  vents(k, 142, 306, 6, 40, 54, 46, 6);
  for (let i = 0; i < 6; i++) k.b('body', 'M', 146 + i * 26, 162 + i * 26, 20, 30, 47, { r: 3, bevel: 0.8 });
  k.rail('body', 160, 300, 4, 20);
  const tip = barrel(k, a, 8, 316, 430, by, { short: 70, long: 80 });
  k.b('body', 'M', 330, 352, by - 10, by + 16, 18, { r: 4, bevel: 2 });
  k.t('body', 'M', 5.4, 310, 344, by + 13, { seg: 14 });
  const end = a.muzzle ? tip : birdcage(k, tip, by, 11);
  k.e('body', 'H', 32, [[36, 8], [92, 14], [90, -30, 5], [40, -34, 5]], { bevel: 2.4 });
  k.ribs('body', 'P', 46, 86, 5, -26, 0, 32.8, 2);
  boxMag(k, a, { f: 64, y: -4, d: 58, w: 25, len: 158, lean: 12, curve: 22, tag: 'P', color: 0x25282c, round: 5 });
  pistolGrip(k, 'F', -22, 4, { w: 31 });
  handGripMod(k, a, -24, -2, 90, 32, 31);
  guard(k, 'H', -22, 40, 2, 40, { square: true, w: 14 });
  trigger(k, 0, 25);
  k.x('body', 'M', 5.4, 45, -40, 14, { seg: 14 });
  k.e('body', 'M', 3, [[-42, 17, 2], [-24, 12, 1.5], [-24, 9, 1.5], [-42, 11, 2]], { x: -22.4, bevel: 0.7 });
  pins(k, 42, [-120, 22], [96, 28], [-14, 10], [24, 10]);
  if (!stockMod(k, a, -150, 40, 205)) {
    k.t('body', 'M', 15, -270, -146, 44, { seg: 20 });
    k.e('body', 'F', 40, [[-196, 66, 5], [-200, 28, 5], [-262, 14, 12], [-322, -34, 8], [-346, -34, 5], [-350, 66, 5]], { bevel: 5, holes: [[[-232, 28, 5], [-282, 18, 8], [-318, -8, 6], [-318, 28, 5]]] });
    k.b('body', 'P', -362, -347, -38, 68, 38, { r: 5, bevel: 3 });
    for (let i = 0; i < 7; i++) k.b('body', 'P', -363.5, -360, -30 + i * 14, -23 + i * 14, 32, { bevel: 0.7 });
    k.b('body', 'P', -330, -214, 65, 74, 30, { r: 4, bevel: 3 });
  }
  if (!a.sight) flipSights(k, -116, 288, 71);
  underGrip(k, a, 230, 4);
  railMod(k, a, [282, 44, 33]);
  const m = muzzleDevice(k, a, end, by, 8);
  return {
    sight: [-30, 71], aim: [-116, 91], muzzle: [m, by], muzzleR: 8, barrel: [372, by], mag: [78, -140], magDir: [0.2, -1], grip: [230, 2], rail: [282, 44, 24], stock: [-190, 42],
    eject: [44, 46, 21], hand: [-46, -40], support: [226, -2], glow: [[-134, 6, 25, 42], [132, 312, 59, 43]],
  };
};

const ak47: GunBuilder = (k, a) => {
  const by = 38;
  // Gehäuse und gerippter Deckel
  k.e('body', 'H', 34, [[-146, 4, 4], [-150, 42, 4], [96, 42, 3], [102, 30, 3], [102, 4, 4], [88, 0, 4], [-120, 0, 4]], { bevel: 2 });
  k.e('body', 'H', 33, [[-144, 40], [-140, 60, 12], [-118, 66, 10], [54, 66, 4], [56, 40]], { bevel: 7 });
  for (let i = 0; i < 6; i++) k.b('body', 'H', -116 + i * 27, -110 + i * 27, 44, 67, 34, { r: 2, bevel: 5 });
  port(k, 0, 74, 38, 54, 34);
  k.e('slide', 'C', 12, [[52, 44, 3], [62, 44, 3], [62, 52, 3], [52, 52, 3]], { x: 24, bevel: 2, color: 0x9aa1a8 });
  k.e('body', 'M', 3, [[-22, 20, 3], [66, 30, 3], [70, 38, 2], [60, 40, 2], [-24, 27, 3]], { x: 18.4, bevel: 0.7 });
  k.x('body', 'M', 7, 38, -22, 22, { seg: 16 });
  k.b('body', 'P', 14, 60, 10, 24, 34.6, { r: 4, bevel: 0.4, color: 0x24272b });
  pins(k, 34, [-34, 12], [-8, 10], [-124, 14], [88, 14]);
  // Visierblock, Gaskolben, Handschutz
  k.b('body', 'M', 92, 126, 24, 62, 30, { r: 4, bevel: 2 });
  k.e('body', 'F', 44, [[120, 40, 4], [266, 40, 5], [270, 20, 6], [258, 6, 9], [140, 4, 9], [120, 12, 6]], { bevel: 8 });
  k.e('body', 'F', 34, [[128, 46, 3], [254, 46, 3], [250, 68, 9], [134, 68, 9]], { bevel: 8 });
  for (const f of [156, 196]) k.b('body', 'P', f, f + 26, 50, 58, 34.6, { r: 3, bevel: 0.3, color: 0x0b0a09 });
  k.t('body', 'M', 9, 120, 344, 58, { seg: 18 });
  k.b('body', 'M', 262, 276, 6, 66, 32, { r: 4, bevel: 2 });
  k.e('body', 'M', 20, [[330, 26, 4], [352, 26, 4], [366, 62, 5], [336, 68, 5]], { bevel: 2 });
  const tip = barrel(k, a, 8, 262, 470, by, { short: 90, long: 70 });
  k.t('body', 'C', 2.6, 268, Math.min(tip, 470) - 14, 18, { seg: 10, color: 0x5d646b });
  // Kornträger
  k.e('body', 'M', 18, [[tip - 44, by - 13, 3], [tip - 20, by - 13, 3], [tip - 22, by + 14], [tip - 26, by + 34, 3], [tip - 40, by + 34, 3], [tip - 42, by + 14]], { bevel: 2 });
  let end = tip;
  if (!a.muzzle) {
    // schräg abgeschnittene Mündungskappe
    k.e('body', 'M', 21, [[tip - 4, by - 10.5, 3], [tip + 24, by - 10.5, 1], [tip + 12, by + 10.5, 1], [tip - 4, by + 10.5, 3]], { bevel: 5 });
    k.t('body', 'P', 5.4, tip + 14, tip + 20, by, { color: 0x050506 });
    end = tip + 22;
  }
  if (!a.sight) {
    k.e('body', 'M', 14, [[98, 62], [124, 62], [122, 74, 2], [80, 78, 2], [80, 74, 2]], { bevel: 1 });
    k.n('body', 'M', 80, 86, [[-7, 74], [7, 74], [7, 82, 1], [1.6, 82], [1.6, 79], [-1.6, 79], [-1.6, 82], [-7, 82, 1]], { bevel: 0.5 });
    for (const x of [-7, 7]) k.e('body', 'M', 3, [[tip - 40, by + 32], [tip - 24, by + 32], [tip - 26, by + 48, 3], [tip - 37, by + 48, 3]], { x, bevel: 0.7 });
    k.v('body', 'M', 1.6, by + 32, by + 43, tip - 32, { seg: 8 });
  } else {
    // Seitenmontage über dem Deckel
    k.e('body', 'M', 5, [[-60, 14, 3], [20, 14, 3], [10, 70, 3], [-50, 70, 3]], { x: -19.6, bevel: 1, holes: [[[-40, 24, 4], [2, 24, 4], [-4, 56, 4], [-34, 56, 4]]] });
    k.rail('body', -84, 50, 69, 21);
    k.b('body', 'M', -70, 36, 64, 70, 40, { x: -2, r: 2 });
  }
  // Magazin: stark gebogen
  boxMag(k, a, { f: 58, y: 6, d: 60, w: 25, len: 176, lean: 14, curve: 62, ribs: 3, round: 5.4 });
  k.b('body', 'M', 18, 28, -18, 2, 10, { r: 3 });
  pistolGrip(k, 'F', -28, 2, { w: 28, len: 92, lean: 30 });
  handGripMod(k, a, -30, -2, 84, 28, 28);
  guard(k, 'M', -28, 30, 1, 38, { w: 14, thick: 2.4 });
  trigger(k, 0, 26, 'C');
  if (!stockMod(k, a, -146, 24, 220)) {
    k.e('body', 'F', 38, [[-140, 40, 3], [-140, 4, 3], [-186, -4, 20], [-346, -78, 6], [-358, 22, 5], [-200, 32, 40]], { bevel: 9 });
    k.b('body', 'M', -365, -354, -78, 22, 36, { r: 3, bevel: 2 });
    k.x('body', 'M', 6, 38.4, -300, -20, { seg: 14 });
    k.b('body', 'M', -148, -134, 2, 40, 33, { r: 3, bevel: 2 });
  }
  underGrip(k, a, 200, 5);
  railMod(k, a, [246, 22, 32]);
  const m = muzzleDevice(k, a, end, by, 8);
  return {
    sight: [-14, 74.4], aim: [83, 81], muzzle: [m, by], muzzleR: 8, barrel: [Math.min(400, tip - 60), by], mag: [104, -130], magDir: [0.45, -1], grip: [200, 4], rail: [246, 22, 22], stock: [-190, 12],
    eject: [38, 46, 17], hand: [-48, -38], support: [196, 0], glow: [[-136, -30, 30, 34], [272, tip - 48, by, 16.6]],
  };
};

const m4a1: GunBuilder = (k, a) => {
  const by = 48;
  // Ober- und Untergehäuse
  k.e('body', 'H', 34, [[-124, 32, 3], [-124, 62, 4], [-110, 72, 3], [100, 72, 3], [104, 62, 3], [104, 30, 3], [-20, 26, 3], [-90, 28, 3]], { bevel: 2.4 });
  k.e('body', 'H', 30, [[-128, 30, 4], [-128, 12, 8], [-96, 0, 6], [40, 0, 3], [42, -26, 4], [94, -26, 4], [96, 26, 3], [30, 28]], { bevel: 2.4 });
  port(k, 16, 74, 38, 56, 34);
  k.e('body', 'M', 2, [[18, 36, 1], [72, 36, 1], [72, 26, 2], [18, 26, 2]], { x: 17.8, bevel: 0.5 });
  k.x('body', 'M', 7, 14, -40, 50, { x: 20, seg: 16 });
  k.e('body', 'H', 6, [[-10, 38, 3], [10, 38, 3], [14, 58, 3], [-10, 56, 3]], { x: 19, bevel: 1.6 });
  k.rail('body', -114, 98, 71.6, 21);
  // Ladehebel
  k.b('slide', 'M', -140, -116, 62, 70, 16, { r: 2 });
  k.b('slide', 'M', -140, -130, 62, 70, 40, { r: 3 });
  k.ribs('body', 'P', 48, 90, 5, -22, 6, 30.8, 2);
  // Handschutz: gerippte Doppelschale, Gasblock mit Kornturm
  k.t('body', 'M', 24, 100, 112, by, { seg: 24 });
  k.n('body', 'F', 112, 292, [[-20, by - 20, 9], [20, by - 20, 9], [25, by, 10], [19, by + 20, 9], [-19, by + 20, 9], [-25, by, 10]], { bevel: 3 });
  for (let i = 0; i < 12; i++) k.b('body', 'F', 120 + i * 14, 127 + i * 14, by - 21.5, by + 21.5, 47, { r: 10, bevel: 4 });
  for (let i = 0; i < 6; i++) k.b('body', 'P', 124 + i * 28, 138 + i * 28, by + 19.6, by + 22, 6, { r: 2, bevel: 0.2, color: 0x070708 });
  k.t('body', 'M', 21, 290, 298, by, { seg: 24 });
  const tip = barrel(k, a, 7.8, 296, 450, by, { short: 90, long: 80 });
  if (a.barrel !== 'shortbarrel') k.t('body', 'M', 9, 372, 380, by, { seg: 20 });
  k.e('body', 'M', 15, [[312, by - 11, 3], [348, by - 11, 3], [346, by + 12], [334, by + 52, 3], [326, by + 52, 3], [314, by + 12]], { bevel: 1.8, holes: [[[323, by + 14, 3], [338, by + 14, 3], [331, by + 40, 2]]] });
  const end = a.muzzle ? tip : birdcage(k, tip, by, 11);
  boxMag(k, a, { f: 68, y: -14, d: 60, w: 23, len: 150, lean: 8, curve: 13, ribs: 3, color: 0x545a61, round: 5 });
  pistolGrip(k, 'F', -22, 6, { w: 29, len: 96, lean: 36 });
  handGripMod(k, a, -24, 0, 88, 34, 29);
  guard(k, 'M', -20, 42, 2, 36, { w: 11, square: true, thick: 2.6 });
  trigger(k, 2, 25);
  k.e('body', 'M', 3, [[-44, 20, 2], [-22, 16, 1.5], [-22, 13, 1.5], [-44, 14, 2]], { x: -16.4, bevel: 0.7 });
  k.x('body', 'M', 5, 32.6, -44, 17, { seg: 14 });
  k.b('body', 'M', 28, 38, 2, 22, 3, { x: -16.4, r: 2 });
  k.x('body', 'M', 4.6, 5, 40, 8, { x: 16.4, seg: 14 });
  pins(k, 30, [-112, 20], [90, 20], [-12, 10], [12, 10]);
  if (!stockMod(k, a, -124, 50, 205)) {
    k.t('body', 'M', 15, -300, -122, 50, { seg: 22 });
    k.t('body', 'M', 19, -132, -124, 50, { seg: 20 });
    k.e('body', 'F', 38, [[-204, 70, 5], [-206, 30, 5], [-240, 26, 10], [-312, -34, 8], [-330, -36, 4], [-334, 70, 5]], { bevel: 5, holes: [[[-262, 30, 4], [-316, 26, 4], [-314, -8, 6]]] });
    k.b('body', 'P', -342, -331, -38, 70, 36, { r: 4, bevel: 3 });
    for (let i = 0; i < 8; i++) k.b('body', 'P', -343.4, -340, -30 + i * 12, -25 + i * 12, 30, { bevel: 0.6 });
    k.b('body', 'M', -270, -240, 18, 28, 14, { r: 3 });
  }
  if (!a.sight) {
    k.b('body', 'M', -96, -66, 76, 84, 24, { r: 2 });
    peep(k, -84, -78, 82, by + 50);
    k.x('body', 'M', 6.5, 8, -74, 86, { x: 14, seg: 16 });
  }
  for (const x of [-7, 7]) k.e('body', 'M', 2.4, [[324, by + 48], [336, by + 48], [335, by + 60, 3], [326, by + 60, 3]], { x, bevel: 0.6 });
  k.v('body', 'M', 1.5, by + 50, by + 56, 330, { seg: 8 });
  underGrip(k, a, 216, by - 20);
  railMod(k, a, [270, by, 34]);
  const m = muzzleDevice(k, a, end, by, 7.8);
  return {
    sight: [-24, 77], aim: [-81, by + 50], muzzle: [m, by], muzzleR: 7.8, barrel: [400, by], mag: [86, -138], magDir: [0.18, -1], grip: [216, by - 22], rail: [270, by, 25], stock: [-200, 50],
    eject: [44, 47, 17], hand: [-46, -36], support: [204, by - 26], glow: [[-104, 6, 33, 34], [352, tip - 8, by, 16.4]],
  };
};

const aug: GunBuilder = (k, a) => {
  const by = 40;
  // Kunststoffkörper in einem Stück, großer Handschutzbügel
  k.e('body', 'F', 44, [[-330, 60, 8], [-336, -52, 10], [-312, -62, 8], [-232, -40, 16], [-206, -36, 8], [-116, -36, 8], [-98, -20, 10], [-76, -24, 12], [-86, -84, 12], [-90, -112, 6], [-46, -118, 8], [-34, -92, 12], [0, -96, 10], [52, -92, 14], [64, -60, 14], [62, 4, 8], [96, 14, 8], [98, 52, 6], [-120, 58, 20]], {
    bevel: 7, holes: [[[-34, 0, 8], [44, 0, 10], [48, -40, 12], [36, -78, 12], [-20, -80, 12], [-32, -50, 12]]],
  });
  for (const f of [-300, -286, -272]) k.b('body', 'P', f, f + 7, -40, 40, 44.6, { r: 3, bevel: 0.6, color: 0x1b1e20 });
  k.b('body', 'P', -342, -330, -52, 58, 42, { r: 6, bevel: 3 });
  // Verschlussgehäuse mit Optikträger
  k.e('body', 'H', 34, [[-116, 54], [-110, 70, 6], [112, 70, 5], [124, 56, 5], [124, 26, 5], [94, 22, 4], [90, 52]], { bevel: 3 });
  port(k, -206, -146, 22, 42, 44);
  k.b('slide', 'M', 60, 78, 58, 68, 16, { x: -22, r: 3 });
  k.e('body', 'H', 20, [[-70, 68], [-50, 68], [-44, 88, 5], [54, 88, 5], [66, 68], [84, 68], [72, 98, 6], [-60, 98, 6]], { bevel: 2 });
  k.rail('body', -56, 66, 97.6, 21);
  if (!a.sight) {
    // Werksoptik: kurzes offenes Rohr mit Kornspitze
    k.h('body', 'H', 14.5, 12.4, -52, 58, 119, { seg: 22 });
    for (const [f0, f1] of [[-54, -44], [48, 60]]) k.h('body', 'M', 16.4, 13, f0, f1, 119);
    k.v('body', 'M', 1.3, 105, 118, 50, { seg: 8 });
    for (const f of [-30, 34]) k.b('body', 'M', f - 7, f + 7, 101, 108, 16, { r: 2 });
  }
  const tip = barrel(k, a, 8, 120, 380, by, { short: 90, long: 70 });
  k.t('body', 'M', 14, 122, 146, by, { seg: 20 });
  k.t('body', 'M', 7, 122, 214, by + 18, { seg: 16 });
  k.b('body', 'M', 196, 222, by - 10, by + 26, 18, { r: 4, bevel: 2 });
  // klappbarer Vordergriff
  if (!a.grip || a.grip === 'rubbergrip') {
    k.b('body', 'M', 150, 184, by - 20, by - 6, 18, { r: 3 });
    k.v('body', 'F', 12, by - 96, by - 16, 167, { r2: 14, seg: 14 });
    for (let i = 0; i < 6; i++) k.v('body', 'P', 13.6, by - 34 - i * 10, by - 30 - i * 10, 167, { seg: 14 });
  } else underGrip(k, a, 160, by - 12);
  const end = a.muzzle ? tip : birdcage(k, tip, by, 11);
  // Magazin hinter dem Griff, halb durchsichtig
  boxMag(k, a, { f: -164, y: -24, d: 60, w: 25, len: 132, lean: 10, curve: 24, tag: 'P', color: 0x3a4038, ribs: 4, round: 5 });
  k.b('body', 'P', -204, -122, -46, -34, 42, { r: 4, bevel: 3 });
  trigger(k, 4, 28);
  k.x('body', 'M', 5, 47, -58, 4, { seg: 14 });
  handGripMod(k, a, -44, -26, 82, 6, 44);
  pins(k, 44, [-110, 22], [80, 26], [-250, 10]);
  if (a.stock) {
    k.e('body', a.stock === 'heavystock' ? 'F' : 'A', a.stock === 'heavystock' ? 42 : 28, [[-338, 58, 5], [-372, 58, 6], [-374, -56, 6], [-338, -50, 5]], { bevel: 3, holes: a.stock === 'heavystock' ? [] : [[[-346, 46, 4], [-362, 46, 4], [-363, -42, 4], [-346, -38, 4]]] });
    k.b('body', 'P', -384, -372, -56, 60, 40, { r: 5, bevel: 3 });
  }
  railMod(k, a, [104, 44, 29]);
  const m = muzzleDevice(k, a, end, by, 8);
  return {
    sight: [6, 103], aim: [-54, 119], muzzle: [m, by], muzzleR: 8, barrel: [280, by], mag: [-146, -140], magDir: [0.2, -1], grip: [167, by - 20], rail: [104, 44, 20], stock: [-330, 6],
    eject: [-176, 32, 22], hand: [-62, -56], support: [167, -26], glow: [[-104, 108, 62, 34], [226, tip - 10, by, 16.6]],
  };
};

const nadel: GunBuilder = (k, a) => {
  const by = 44;
  k.e('body', 'H', 38, [[-130, 26, 5], [-134, 58, 7], [-120, 66, 5], [110, 66, 5], [118, 54, 5], [116, 22, 5], [-110, 22, 5]], { bevel: 5 });
  port(k, 0, 80, 40, 58, 38);
  k.rail('body', -110, 100, 65.6, 21);
  // Kammerstängel
  k.t('slide', 'C', 9, -150, -20, 50, { seg: 20, color: 0xa8aeb4 });
  k.t('slide', 'M', 11, -164, -146, 50, { seg: 20 });
  k.e('slide', 'C', 8, [[-84, 46, 3], [-74, 46, 3], [-80, 18, 3], [-92, 18, 3]], { x: 26, bevel: 2.4, color: 0xa8aeb4 });
  k.x('slide', 'P', 10.5, 18, -88, 16, { x: 34, seg: 12 });
  // Chassis aus Leichtmetall
  k.e('body', 'F', 44, [[-120, 26, 4], [-120, 0, 6], [36, -4, 4], [116, 0, 6], [330, 10, 8], [340, 22, 6], [336, 34, 6], [116, 30, 4]], { bevel: 5 });
  vents(k, 146, 322, 6, 14, 26, 43, 5);
  k.rail('body', 180, 320, 4, 20);
  const tip = barrel(k, a, 10, 112, 610, by, { short: 170, long: 80 });
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.b('body', 'P', 150, tip - 90, by + 4 - i * 8 - 1.4, by + 4 - i * 8 + 1.4, 1.4, { x: s * 9.2, bevel: 0.3, color: 0x101113 });
  const r = 10;
  if (!a.muzzle) {
    k.t('body', 'M', 14, tip - 6, tip + 46, by, { bore: 5.5, seg: 20 });
    for (let i = 0; i < 3; i++) k.b('body', 'P', tip + 6 + i * 12, tip + 12 + i * 12, by - 7, by + 7, 28.6, { r: 2, bevel: 0.3, slant: -3, color: 0x070708 });
  }
  boxMag(k, a, { f: 62, y: 2, d: 74, w: 28, len: 72, ribs: 3, round: 5.6 });
  k.b('body', 'M', 14, 24, -18, 0, 12, { r: 3 });
  pistolGrip(k, 'F', -26, 2, { w: 32, len: 102, lean: 26 });
  handGripMod(k, a, -28, -4, 92, 24, 32);
  guard(k, 'M', -26, 36, -1, 38, { w: 13, square: true });
  trigger(k, 0, 25, 'A');
  k.b('body', 'M', -112, -98, 52, 62, 42, { r: 3 });
  pins(k, 44, [-104, 12], [100, 14], [-10, 8]);
  if (!stockMod(k, a, -122, 30, 235)) {
    k.e('body', 'F', 38, [[-116, 40, 5], [-116, 2, 5], [-190, 4, 12], [-268, -44, 12], [-330, -72, 6], [-336, 26, 5], [-300, 30, 5]], { bevel: 6, holes: [[[-196, 24, 8], [-228, 0, 10], [-282, -30, 10], [-312, -40, 6], [-314, 12, 6]]] });
    k.b('body', 'P', -292, -190, 36, 52, 34, { r: 7, bevel: 4 });
    for (const f of [-210, -272]) k.v('body', 'C', 4, 26, 38, f, { seg: 12 });
    k.b('body', 'P', -352, -338, -74, 28, 38, { r: 5, bevel: 3 });
    for (let i = 0; i < 6; i++) k.b('body', 'P', -353.4, -350, -64 + i * 15, -56 + i * 15, 32, { bevel: 0.7 });
  }
  bipod(k, 300, 6, 190, false);
  underGrip(k, a, 210, 4);
  railMod(k, a, [310, 34, 31]);
  const m = muzzleDevice(k, a, tip, by, r) + (a.muzzle ? 0 : 46);
  return {
    sight: [4, 71], aim: [-40, 100], muzzle: [m, by], muzzleR: r, barrel: [470 > tip - 60 ? tip - 100 : 470, by], mag: [62, -66], magDir: [0, -1], grip: [210, 2], rail: [310, 34, 22], stock: [-170, 24],
    eject: [40, 50, 19], hand: [-46, -40], support: [180, -2], glow: [[-120, -6, 32, 41], [140, 330, 32, 42]],
  };
};

const svd: GunBuilder = (k, a) => {
  const by = 42;
  k.e('body', 'H', 34, [[-120, 4, 5], [-126, 40, 5], [-120, 62, 10], [92, 64, 5], [104, 52, 4], [104, 6, 4], [90, 0, 4], [-100, 0, 5]], { bevel: 4 });
  k.b('body', 'P', -112, 60, 38, 40, 34.6, { bevel: 0.3, color: 0x101113 });
  port(k, -4, 74, 40, 56, 34);
  k.e('slide', 'C', 12, [[48, 44, 3], [58, 44, 3], [58, 53, 3], [48, 53, 3]], { x: 23, bevel: 2, color: 0x9aa1a8 });
  k.e('body', 'M', 3, [[-30, 18, 3], [50, 28, 3], [54, 36, 2], [44, 37, 2], [-32, 25, 3]], { x: 18.2, bevel: 0.7 });
  // Holzhandschutz mit Lochreihe
  k.e('body', 'F', 42, [[108, 60, 5], [300, 58, 7], [306, 40, 6], [298, 18, 9], [116, 14, 9], [108, 26, 5]], { bevel: 8 });
  for (let i = 0; i < 6; i++) k.b('body', 'P', 128 + i * 27, 146 + i * 27, 44, 50, 42.6, { r: 2.6, bevel: 0.3, color: 0x0b0a09 });
  k.b('body', 'M', 100, 112, 14, 62, 34, { r: 4, bevel: 2 });
  k.b('body', 'M', 300, 312, 18, 60, 34, { r: 5, bevel: 2 });
  k.t('body', 'M', 7.6, 306, 440, by + 14, { seg: 16 });
  const tip = barrel(k, a, 8, 306, 640, by, { short: 150, long: 70 });
  k.b('body', 'M', 424, 450, by - 10, by + 24, 17, { r: 4, bevel: 2 });
  if (tip > 540) k.e('body', 'M', 14, [[tip - 74, by + 6], [tip - 50, by + 6], [tip - 54, by + 34, 3], [tip - 68, by + 34, 3]], { bevel: 1.4 });
  if (!a.muzzle) {
    k.t('body', 'M', 11.4, tip - 4, tip + 66, by, { r2: 10.4, bore: 5.6 });
    for (const s of [-1, 1]) for (const v of [-4, 4]) k.b('body', 'P', tip + 10, tip + 58, by + v - 1.4, by + v + 1.4, 2, { x: s * 9.8, bevel: 0.3, color: 0x070708 });
  }
  // Seitenschiene trägt das Fernrohr
  k.e('body', 'M', 5, [[-64, 14, 3], [26, 14, 3], [18, 70, 3], [-54, 70, 3]], { x: -19.4, bevel: 1, holes: [[[-44, 24, 4], [6, 24, 4], [0, 58, 4], [-38, 58, 4]]] });
  k.b('body', 'M', -70, 40, 65, 71, 40, { x: -2, r: 2 });
  k.rail('body', -84, 56, 70, 21);
  boxMag(k, a, { f: 56, y: 6, d: 78, w: 28, len: 92, lean: 6, curve: 8, ribs: 4, round: 5.6 });
  k.b('body', 'M', 6, 16, -18, 2, 11, { r: 3 });
  guard(k, 'M', -30, 28, 1, 38, { w: 13, thick: 2.6 });
  trigger(k, 0, 25, 'C');
  pins(k, 34, [-30, 10], [-92, 14], [92, 14]);
  if (!stockMod(k, a, -122, 26, 235)) {
    // Skelettschaft aus Schichtholz mit Daumenloch
    k.e('body', 'F', 38, [[-112, 44, 5], [-112, 2, 5], [-46, -2, 4], [-44, -22, 6], [-62, -96, 8], [-104, -100, 7], [-128, -46, 14], [-190, -36, 16], [-332, -92, 6], [-344, 22, 5], [-300, 30, 10], [-180, 32, 30]], {
      bevel: 7, holes: [[[-134, 14, 10], [-100, -4, 8], [-116, -26, 10], [-180, -14, 14], [-196, 10, 10]], [[-226, 6, 10], [-222, -20, 8], [-304, -54, 8], [-310, 0, 8]]],
    });
    k.b('body', 'P', -300, -200, 30, 44, 34, { r: 6, bevel: 4, color: 0x2a1f18 });
    k.b('body', 'P', -354, -340, -90, 22, 36, { r: 5, bevel: 3 });
  } else pistolGrip(k, 'F', -30, 2, { w: 30 });
  handGripMod(k, a, -46, -8, 84, 18, 38);
  underGrip(k, a, 214, 14);
  railMod(k, a, [286, 36, 30]);
  const m = muzzleDevice(k, a, tip, by, 8) + (a.muzzle ? 0 : 66);
  return {
    sight: [-10, 75.4], aim: [-60, 90], muzzle: [m, by], muzzleR: 8, barrel: [Math.min(500, tip - 80), by], mag: [66, -82], magDir: [0.1, -1], grip: [214, 12], rail: [286, 36, 21], stock: [-190, 6],
    eject: [34, 48, 17], hand: [-70, -40], support: [206, 8], glow: [[-110, -8, 33, 34], [316, Math.min(420, tip - 60), by, 17]],
  };
};

const awm: GunBuilder = (k, a) => {
  const by = 46;
  // Verschlusshülse
  k.t('body', 'H', 19, -132, 118, by, { seg: 26 });
  k.b('body', 'H', -128, 112, 30, 50, 36, { r: 3, bevel: 3 });
  port(k, 0, 86, 42, 58, 37);
  k.rail('body', -110, 104, by + 17.6, 21);
  k.t('slide', 'C', 9.4, -170, -14, by + 1, { seg: 20, color: 0xa8aeb4 });
  for (let i = 0; i < 5; i++) k.t('slide', 'M', 9.9, -130 + i * 22, -120 + i * 22, by + 1, { seg: 20, color: 0x7b8289 });
  k.t('slide', 'M', 12, -184, -166, by + 1, { seg: 20 });
  k.e('slide', 'C', 8, [[-96, 48, 3], [-85, 48, 3], [-92, 16, 3], [-104, 16, 3]], { x: 26, bevel: 2.4, color: 0xa8aeb4 });
  k.v('slide', 'P', 11, 0, 18, -99, { x: 28, seg: 14 });
  // Schaft mit Daumenloch, zwei verschraubte Halbschalen
  k.e('body', 'F', 48, [[-126, 38, 4], [330, 38, 7], [338, 20, 8], [326, 4, 9], [120, -6, 10], [28, -6, 4], [-20, -6, 5], [-34, -22, 8], [-52, -96, 9], [-98, -98, 9], [-112, -42, 14], [-160, -34, 14], [-196, -46, 14], [-330, -84, 7], [-342, 30, 6], [-300, 42, 10], [-200, 40, 10], [-168, 22, 10], [-146, 24, 8]], {
    bevel: 8, holes: [[[-128, 16, 9], [-98, 8, 10], [-92, -14, 10], [-108, -28, 9], [-150, -20, 12], [-160, 2, 10]]],
  });
  for (const f of [-40, 40, 130, 220, 306]) k.screw('body', f, 16, 48.4, 3.4);
  for (const f of [-210, -300]) k.screw('body', f, -10, 48.4, 3.4);
  for (let i = 0; i < 8; i++) k.b('body', 'P', -92 + i * 0.6 - i * 1.6, -52 - i * 2.2, -30 - i * 8, -26 - i * 8, 48.8, { bevel: 0.7, color: 0x1a1c1a });
  k.b('body', 'P', -290, -196, 40, 58, 38, { r: 7, bevel: 5, color: 0x23262a });
  if (!stockMod(k, a, -330, 0, 40)) {
    k.b('body', 'P', -356, -340, -84, 30, 42, { r: 6, bevel: 3 });
    for (let i = 0; i < 7; i++) k.b('body', 'P', -357.4, -354, -74 + i * 14, -67 + i * 14, 36, { bevel: 0.7 });
  }
  const tip = barrel(k, a, 10.4, 114, 650, by, { short: 180, long: 80 });
  k.t('body', 'M', 15, 116, 146, by, { r2: 11.6, seg: 24 });
  for (const s of [-1, 1]) for (const v of [-4, 4]) k.b('body', 'P', 170, tip - 80, by + v - 1.5, by + v + 1.5, 1.4, { x: s * 9.4, bevel: 0.3, color: 0x101113 });
  if (!a.muzzle) {
    k.e('body', 'M', 30, [[tip - 4, by - 13, 3], [tip + 54, by - 13, 3], [tip + 60, by - 6, 2], [tip + 60, by + 6, 2], [tip + 54, by + 13, 3], [tip - 4, by + 13, 3]], { bevel: 5 });
    for (let i = 0; i < 2; i++) k.b('body', 'P', tip + 10 + i * 20, tip + 24 + i * 20, by - 8, by + 8, 30.6, { r: 3, bevel: 0.4, slant: -4, color: 0x070708 });
    k.t('body', 'P', 5.6, tip + 59, tip + 61, by, { color: 0x050506 });
  }
  boxMag(k, a, { f: 66, y: 0, d: 86, w: 30, len: 66, ribs: 3, round: 6 });
  guard(k, 'M', -22, 30, -4, 34, { w: 13, square: true });
  trigger(k, -4, 24, 'M');
  bipod(k, 306, 6, 210, false);
  handGripMod(k, a, -34, -22, 74, 20, 48);
  underGrip(k, a, 200, 0);
  railMod(k, a, [300, 26, 34]);
  const m = muzzleDevice(k, a, tip, by, 10.4) + (a.muzzle ? 0 : 60);
  return {
    sight: [2, by + 23], aim: [-50, 100], muzzle: [m, by], muzzleR: 10.4, barrel: [Math.min(500, tip - 100), by], mag: [66, -60], magDir: [0, -1], grip: [200, -2], rail: [300, 26, 24], stock: [-320, 0],
    eject: [42, 52, 18], hand: [-72, -44], support: [180, -6], glow: [[-120, 320, 30, 46], [170, Math.min(420, tip - 80), by, 21.4]],
  };
};

const m82: GunBuilder = (k, a) => {
  const by = 54;
  k.e('body', 'H', 46, [[-250, 34, 5], [-254, 74, 6], [-244, 86, 5], [250, 86, 5], [258, 76, 5], [258, 34, 5]], { bevel: 4 });
  k.e('body', 'H', 42, [[-250, 38], [-256, 8, 8], [-230, 0, 6], [120, 0, 4], [136, 16, 6], [252, 22, 6], [252, 38]], { bevel: 3 });
  for (let i = 0; i < 7; i++) k.b('body', 'P', 138 + i * 16, 148 + i * 16, 44, 66, 46.6, { r: 4, bevel: 0.4, color: 0x070708 });
  for (let i = 0; i < 6; i++) k.b('body', 'P', -230 + i * 26, -214 + i * 26, 58, 64, 46.6, { r: 2.6, bevel: 0.3, color: 0x101113 });
  port(k, 6, 112, 48, 72, 46);
  k.e('slide', 'C', 16, [[84, 50, 3], [98, 50, 3], [98, 62, 3], [84, 62, 3]], { x: 30, bevel: 3, color: 0x9aa1a8 });
  k.rail('body', -200, 200, 85.6, 21);
  // Rückstoßfedern am Lauf, Lauf mit Nuten
  const tip = barrel(k, a, 13, 250, 720, by, { short: 180, long: 70, bore: 8 });
  k.t('body', 'M', 20, 254, 276, by, { seg: 24 });
  for (const s of [-1, 1]) for (const v of [-5, 5]) k.b('body', 'P', 300, tip - 60, by + v - 1.8, by + v + 1.8, 1.4, { x: s * 11.7, bevel: 0.3, color: 0x101113 });
  for (const s of [-1, 1]) k.t('body', 'C', 3.6, 200, 330, by - 20, { x: s * 14, seg: 10, color: 0x6b7279 });
  k.b('body', 'M', 322, 338, by - 26, by + 12, 40, { r: 5, bevel: 2 });
  let end = tip;
  if (!a.muzzle) {
    // zweiflügelige Pfeilbremse
    for (const i of [0, 1]) {
      const f = tip + 6 + i * 44;
      k.n('body', 'M', f, f + 36, [[-34, by - 15, 3], [34, by - 15, 3], [34, by + 15, 3], [-34, by + 15, 3]], { bevel: 3 });
      k.e('body', 'P', 69, [[f + 12, by - 10, 2], [f + 26, by - 10, 2], [f + 20, by + 10, 2], [f + 6, by + 10, 2]], { bevel: 0.4, color: 0x070708 });
    }
    k.t('body', 'M', 17, tip - 6, tip + 88, by, { bore: 8, seg: 20 });
    end = tip + 88;
  }
  boxMag(k, a, { f: 64, y: 6, d: 122, w: 34, len: 112, ribs: 3, round: 8 });
  k.b('body', 'M', -4, 6, -20, 0, 14, { r: 3 });
  pistolGrip(k, 'F', -40, 4, { w: 34, len: 106, lean: 34 });
  handGripMod(k, a, -42, -2, 96, 32, 34);
  guard(k, 'M', -34, 22, 2, 42, { w: 15, square: true });
  trigger(k, 0, 27);
  k.x('body', 'M', 6, 47, -60, 18, { seg: 14 });
  pins(k, 46, [-190, 20], [110, 24], [-20, 12], [-236, 60]);
  // Tragegriff
  k.e('body', 'P', 22, [[118, 82, 4], [133, 82, 3], [140, 128, 6], [196, 128, 6], [203, 82, 3], [218, 82, 4], [210, 142, 10], [128, 142, 10]], { bevel: 5 });
  if (!stockMod(k, a, -252, 50, 90)) {
    k.e('body', 'F', 42, [[-248, 84, 5], [-248, 2, 5], [-312, -30, 8], [-326, -30, 4], [-326, 80, 6]], { bevel: 4 });
    k.b('body', 'P', -350, -324, -34, 84, 44, { r: 8, bevel: 5 });
    for (let i = 0; i < 7; i++) k.b('body', 'P', -352, -348, -24 + i * 15, -16 + i * 15, 36, { bevel: 0.8 });
    k.v('body', 'M', 9, -92, -18, -286, { seg: 14 });
    k.b('body', 'P', -298, -274, -100, -88, 30, { r: 3 });
  }
  bipod(k, 226, 20, 260, false);
  underGrip(k, a, 170, 18);
  railMod(k, a, [220, 40, 34]);
  const m = muzzleDevice(k, a, end, by, 13);
  return {
    sight: [-40, 91], aim: [-120, 110], muzzle: [m, by], muzzleR: 13, barrel: [Math.min(560, tip - 100), by], mag: [64, -100], magDir: [0, -1], grip: [170, 16], rail: [220, 40, 24], stock: [-270, 40],
    eject: [58, 60, 23], hand: [-66, -42], support: [168, 10], glow: [[-236, 0, 46, 46], [300, Math.min(520, tip - 80), by, 26.4]],
  };
};

/** Gurtstück aus Patronen quer zur Waffe. */
function belt(k: Forge, f: number, pts: readonly (readonly [x: number, y: number])[]): void {
  for (const [x, y] of pts) {
    round(k, 'mag', f, y, 56, 4.4, x);
    k.b('mag', 'M', f + 6, f + 20, y - 5, y - 2, 9, { x, bevel: 0.6 });
  }
}

const ambos: GunBuilder = (k, a) => {
  const by = 50;
  k.e('body', 'H', 52, [[-168, 8, 6], [-172, 66, 6], [-160, 76, 6], [130, 76, 5], [138, 62, 5], [138, 12, 5], [120, 0, 5], [-140, 0, 6]], { bevel: 4 });
  k.e('body', 'H', 56, [[-70, 74, 4], [-66, 92, 8], [96, 92, 8], [110, 74, 4]], { bevel: 5 });
  k.ribs('body', 'P', -50, 88, 9, 90, 92.8, 40);
  k.b('body', 'A', -150, -16, 40, 43, 52.6, { bevel: 0.4 });
  port(k, 10, 84, 30, 50, 52);
  k.b('slide', 'M', -30, -14, 26, 36, 70, { r: 3 });
  pins(k, 52, [-144, 24], [116, 20], [-20, 12], [30, 12]);
  // Trommelkasten links, Gurt hinein
  const big = a.magazine === 'extmag' ? 1.22 : a.magazine === 'quickmag' ? 0.86 : 1;
  k.e('mag', 'M', 86, [[20, -8, 6], [118, -8, 6], [118, -8 - 92 * big, 10], [20, -8 - 92 * big, 10]], { x: -18, bevel: 4, color: 0x454c3c });
  for (let i = 0; i < 4; i++) k.b('mag', 'M', 32 + i * 20, 42 + i * 20, -20 - 72 * big, -20, 87.4, { x: -18, r: 3, bevel: 1.2, color: 0x3a4033 });
  k.b('mag', a.magazine ? 'A' : 'P', 30, 108, -14 - 92 * big, -4 - 92 * big, 80, { x: -18, r: 3, color: a.magazine === 'apmag' ? 0xb3261e : undefined });
  belt(k, 38, [[-50, 0], [-49, 11], [-46, 22], [-41, 32], [-34, 41], [-26, 49], [-17, 56]]);
  k.e('body', 'M', 14, [[28, 40, 3], [108, 40, 3], [108, 70, 3], [28, 70, 3]], { x: -31, bevel: 1.6 });
  // Laufmantel mit Löchern
  k.t('body', 'H', 21, 136, 320, by, { seg: 24 });
  for (let i = 0; i < 7; i++) {
    k.x('body', 'P', 6.4, 42.8, 156 + i * 24, by, { seg: 14, color: 0x070708 });
    k.v('body', 'P', 5.6, by + 20, by + 21.6, 168 + i * 24, { seg: 14, color: 0x070708 });
  }
  const tip = barrel(k, a, 10, 316, 470, by, { short: 90, long: 80 });
  if (!a.muzzle) k.t('body', 'M', 11, tip - 2, tip + 40, by, { r2: 16, bore: 9, seg: 20 });
  k.e('body', 'F', 44, [[140, 26, 5], [300, 26, 6], [306, 12, 7], [292, 0, 8], [150, -2, 8]], { bevel: 6 });
  k.e('body', 'P', 20, [[92, 70], [110, 70], [122, 128, 6], [200, 134, 8], [200, 148, 6], [112, 142, 10]], { x: 27, bevel: 4 });
  pistolGrip(k, 'F', -30, 2, { w: 34, len: 102 });
  handGripMod(k, a, -32, -4, 92, 32, 34);
  guard(k, 'M', -28, 26, 1, 40, { w: 15, square: true });
  trigger(k, 0, 26);
  if (!stockMod(k, a, -168, 36, 200)) {
    k.e('body', 'F', 44, [[-164, 70, 6], [-164, 6, 6], [-220, 0, 16], [-330, -60, 8], [-344, -58, 4], [-348, 66, 5]], { bevel: 7, holes: [[[-232, 44, 6], [-236, 18, 8], [-314, -22, 8], [-318, 42, 6]]] });
    k.b('body', 'P', -362, -346, -62, 68, 42, { r: 6, bevel: 4 });
    for (let i = 0; i < 8; i++) k.b('body', 'P', -363.6, -360, -52 + i * 14, -45 + i * 14, 34, { bevel: 0.7 });
  }
  if (!a.sight) {
    k.b('body', 'M', -124, -96, 74, 82, 24, { r: 2 });
    peep(k, -112, -106, 80, 97);
    k.b('body', 'M', 304, 318, by + 18, by + 42, 14, { r: 3 });
    for (const x of [-7, 7]) k.b('body', 'M', 305, 317, by + 40, by + 54, 2.4, { x, r: 1.4, bevel: 0.6 });
    k.v('body', 'M', 1.6, by + 40, by + 48, 311, { seg: 8 });
  } else k.rail('body', -60, 86, 91.6, 21);
  bipod(k, 326, 30, 200, false);
  underGrip(k, a, 224, 0);
  railMod(k, a, [270, 34, 33]);
  const m = muzzleDevice(k, a, tip, by, 10) + (a.muzzle ? 0 : 40);
  return {
    sight: [-6, 97], aim: [-109, 98], muzzle: [m, by], muzzleR: 10, barrel: [400, by], mag: [68, -90, -18], magDir: [0, -1], grip: [224, -2], rail: [270, 34, 24], stock: [-196, 36],
    eject: [48, 40, 26], hand: [-54, -40], support: [220, -8], glow: [[-156, -20, 58, 52], [146, 312, by + 12, 35]],
  };
};

const m249: GunBuilder = (k, a) => {
  const by = 48;
  k.e('body', 'H', 48, [[-150, 4, 5], [-154, 62, 6], [-146, 70, 5], [120, 70, 5], [128, 58, 5], [128, 6, 5], [112, 0, 4], [-120, 0, 5]], { bevel: 3 });
  for (const y of [22, 32]) k.b('body', 'P', -138, -44, y, y + 4, 48.6, { r: 1.6, bevel: 0.3, color: 0x101113 });
  // Deckel mit Scharnier, Schiene
  k.e('body', 'H', 44, [[-80, 69, 3], [-84, 80, 5], [92, 80, 5], [104, 69, 3]], { bevel: 3 });
  k.x('body', 'M', 5, 46, 100, 74, { seg: 14 });
  k.rail('body', -70, 84, 79.6, 21);
  port(k, 8, 76, 26, 46, 48);
  k.e('body', 'H', 12, [[24, 36, 3], [94, 36, 3], [94, 64, 3], [24, 64, 3]], { x: -28, bevel: 2 });
  k.b('slide', 'M', 40, 54, 14, 24, 62, { r: 3 });
  // Kunststoffkasten unten, Gurt links hoch
  const h = a.magazine === 'extmag' ? 132 : a.magazine === 'quickmag' ? 92 : 108;
  k.e('mag', 'P', 74, [[12, -4, 5], [104, -4, 5], [104, -4 - h, 12], [12, -4 - h, 12]], { x: -8, bevel: 5, color: 0x3b4035 });
  k.e('mag', 'P', 75, [[24, -22, 6], [92, -22, 6], [92, -h + 10, 8], [24, -h + 10, 8]], { x: -8, bevel: 0.8, color: 0x31352c });
  k.b('mag', a.magazine ? 'A' : 'P', 14, 102, -10 - h, 0 - h, 66, { x: -8, r: 4, color: a.magazine === 'apmag' ? 0xb3261e : undefined });
  belt(k, 30, [[-44, 2], [-44, 13], [-42, 24], [-38, 34], [-33, 44], [-26, 52]]);
  // Vorderteil: Handschutz, Gasrohr, Lauf mit Tragegriff
  k.e('body', 'F', 48, [[126, 56, 5], [276, 54, 6], [282, 36, 7], [270, 10, 9], [136, 6, 9], [126, 20, 5]], { bevel: 7 });
  for (let i = 0; i < 7; i++) k.b('body', 'P', 144 + i * 18, 154 + i * 18, 14, 40, 48.6, { r: 4, bevel: 0.8, color: 0x101113 });
  k.t('body', 'M', 9, 270, 400, 26, { seg: 18 });
  const tip = barrel(k, a, 9.4, 270, 520, by, { short: 110, long: 80 });
  if (tip > 420) k.b('body', 'M', 384, 410, 16, by + 14, 20, { r: 5, bevel: 2 });
  k.n('body', 'H', 262, Math.min(380, tip - 40), [[-15, by + 6], [-13, by + 16, 5], [13, by + 16, 5], [15, by + 6], [12, by + 6], [10, by + 13, 4], [-10, by + 13, 4], [-12, by + 6]], { bevel: 0.7 });
  const end = a.muzzle ? tip : birdcage(k, tip, by, 12);
  k.e('body', 'P', 20, [[128, 40, 3], [143, 40, 3], [152, 92, 6], [214, 98, 7], [214, 112, 6], [142, 106, 10]], { x: 27, bevel: 5 });
  pistolGrip(k, 'F', -28, 2, { w: 33, len: 102 });
  handGripMod(k, a, -30, -4, 92, 32, 33);
  guard(k, 'M', -26, 20, 1, 40, { w: 15, square: true });
  trigger(k, 0, 26);
  pins(k, 48, [-130, 14], [112, 14], [-16, 12]);
  if (!stockMod(k, a, -152, 34, 205)) {
    k.e('body', 'F', 42, [[-146, 62, 5], [-148, 10, 6], [-196, 4, 14], [-322, -66, 8], [-336, -64, 4], [-340, 56, 5], [-200, 60, 20]], { bevel: 7 });
    for (const [f, y] of [[-190, 30], [-300, 0]]) k.screw('body', f, y, 42.6, 3.2);
    k.b('body', 'M', -350, -336, -66, 58, 40, { r: 4, bevel: 3 });
  }
  if (!a.sight) {
    k.b('body', 'M', -118, -94, 68, 78, 24, { r: 2 });
    peep(k, -108, -102, 76, 91);
    k.b('body', 'M', 392, 402, by + 12, by + 34, 12, { r: 3 });
    for (const x of [-6.5, 6.5]) k.b('body', 'M', 392, 402, by + 32, by + 50, 2.4, { x, r: 1.4, bevel: 0.6 });
    k.v('body', 'M', 1.6, by + 32, by + 44, 397, { seg: 8 });
  }
  bipod(k, 292, 22, 220, false);
  underGrip(k, a, 206, 6);
  railMod(k, a, [256, 34, 34]);
  const m = muzzleDevice(k, a, end, by, 9.4);
  return {
    sight: [6, 85], aim: [-105, 92], muzzle: [m, by], muzzleR: 9.4, barrel: [450 > tip - 40 ? tip - 60 : 450, by], mag: [58, -100, -8], magDir: [0, -1], grip: [206, 4], rail: [256, 34, 25], stock: [-190, 34],
    eject: [42, 36, 24], hand: [-52, -40], support: [204, -2], glow: [[-138, -10, 46, 48], [286, Math.min(376, tip - 60), by, 19.6]],
  };
};

export const LONGGUNS = { wespe, uzi, mp5, p90, hammer, spas12, falke, ak47, m4a1, aug, nadel, svd, awm, m82, ambos, m249 } satisfies Record<string, GunBuilder>;
