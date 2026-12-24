import { dice, evenly, type Build, type Part } from './modelParts';

/** Einrichtung der großen Gebäude: Gelddruckerei, Tresorräume, Salon und Archiv. Vorderseite +z, Ursprung = Bodenmitte. */
const DARK = '#1d2023';
const STEEL = '#8a9096';
const MACHINE = '#5f7480';
const MACHINE_LIGHT = '#aeb9bd';
const YELLOW = '#f0b92a';
const NOTE = ['#7fa98a', '#8fb59a', '#739c86'];
const BINDERS = ['#7c2f35', '#2f4f6e', '#4b5b46', '#b08a3e', '#3a3f44', '#8b6b4d'];

/** Kantige Walze längs x (Achteck aus zwei Quadern). */
const roll = (x: number, y: number, z: number, len: number, r: number, color: string): Part[] => [[x, y, z, len, r * 1.84, r * 0.78, color], [x, y, z, len, r * 0.78, r * 1.84, color], [x, y, z, len * 0.998, r * 1.42, r * 1.42, color, Math.PI / 4]];

/** Gebündelte Scheine, flach gestapelt. */
function bundles(x0: number, x1: number, z0: number, z1: number, y0: number, layers: number, r: () => number): Part[] {
  const out: Part[] = [];
  for (let l = 0; l < layers; l++) {
    for (let x = x0 + 0.11; x < x1 - 0.08; x += 0.2) for (let z = z0 + 0.06; z < z1 - 0.04; z += 0.105) {
      if (l && l === layers - 1 && r() < 0.3) continue;
      const y = y0 + l * 0.085 + 0.04;
      out.push([x, y, z, 0.18, 0.078, 0.092, NOTE[Math.floor(r() * 3)], 0, (r() - 0.5) * 0.06], [x, y, z, 0.035, 0.081, 0.095, '#ece4c8']);
    }
  }
  return out;
}

export const ANNEX_MODELS: Record<string, Build> = {
  druckmaschine: (w, h, d, seed) => {
    const r = dice(seed);
    const units = evenly(w - 1.9, 1.25).map(([x, uw]): [number, number] => [x - 0.15, uw]);
    const solid: Part[] = [[0, 0.12, 0, w, 0.24, d, DARK], [0, h * 0.2, 0, w - 0.1, h * 0.26, d - 0.12, '#46565f']];
    units.forEach(([x, uw], i) => {
      solid.push([x, h * 0.5, -0.05, uw - 0.12, h * 0.44, d - 0.3, MACHINE], [x, h * 0.78, -0.05, uw - 0.2, h * 0.2, d - 0.46, MACHINE_LIGHT], [x, h * 0.9, -0.05, uw - 0.4, h * 0.08, d - 0.6, MACHINE],
        // Wartungsklappe mit Griff, Farbwerk je Druckfarbe
        [x, h * 0.48, d / 2 - 0.19, uw - 0.3, h * 0.3, 0.03, MACHINE_LIGHT], [x + uw * 0.26, h * 0.48, d / 2 - 0.155, 0.03, 0.26, 0.035, DARK], [x - uw * 0.22, h * 0.96, -0.05, 0.22, 0.16, 0.3, ['#3d7a5a', '#8a3b58', '#2f5d8a', '#c98a2b'][i % 4]],
        ...roll(x + uw / 2, h * 0.7, 0.02, 0.1, 0.22, STEEL));
      for (let k = 0; k < 4; k++) solid.push([x - uw * 0.3 + k * 0.1, h * 0.28, d / 2 - 0.05, 0.05, 0.05, 0.02, k ? '#2b2f33' : '#c2382b']);
    });
    // Einzug mit Papierrolle links, Auslage mit Geldbogen rechts
    solid.push(...roll(-w / 2 + 0.55, h * 0.42, 0, d - 0.5, 0.42, '#efeadd').map((p): Part => [p[0], p[1], 0, p[5], p[4], p[3], p[6], 0, 0]), [-w / 2 + 0.55, h * 0.42, d / 2 - 0.12, 0.16, h * 0.7, 0.08, STEEL], [-w / 2 + 0.55, h * 0.42, -d / 2 + 0.12, 0.16, h * 0.7, 0.08, STEEL],
      [w / 2 - 0.5, h * 0.36, 0, 0.9, 0.06, d - 0.4, STEEL], [w / 2 - 0.5, h * 0.4, 0, 0.78, 0.08, d - 0.6, '#efeadd'], ...evenly(0.72, 0.18).flatMap(([x]) => evenly(d - 0.7, 0.26).map(([z]): Part => [w / 2 - 0.5 + x, h * 0.4 + 0.043, z, 0.15, 0.006, 0.22, NOTE[Math.floor(r() * 3)]])),
      // Laufsteg mit Geländer hinten, Warnstreifen, Bedienpult
      ...evenly(w - 1, 1.1).map(([x]): Part => [x, h * 0.9, -d / 2 + 0.05, 0.05, h * 0.5, 0.05, YELLOW]), [0, h * 1.13, -d / 2 + 0.05, w - 1, 0.05, 0.05, YELLOW], ...evenly(w, 0.4).map(([x], i): Part => [x, 0.2, d / 2 + 0.004, 0.2, 0.08, 0.01, i % 2 ? DARK : YELLOW]),
      [w / 2 - 1.25, h * 0.52, d / 2 - 0.08, 0.44, 0.34, 0.12, DARK]);
    return { solid, glow: [[w / 2 - 1.25, h * 0.54, d / 2 - 0.012, 0.36, 0.24, 0.01, '#7fe0b8'], ...units.map(([x], i): Part => [x, h * 1.0, 0.1, 0.09, 0.12, 0.09, i % 2 ? '#7fe0b8' : '#ffb347'])], signs: [['BANKNOTENDRUCK', -0.2, h * 0.79, d / 2 - 0.262, 1.7, 0.2, '#ffffff', '#46565f']] };
  },
  schneidemaschine: (w, h, d, seed) => ({
    solid: [[0, 0.4, 0, w, 0.8, d - 0.1, MACHINE], [0, 0.84, 0, w + 0.06, 0.06, d, STEEL], [-w / 2 + 0.12, h * 0.8, -0.1, 0.16, h * 0.42, 0.4, MACHINE], [w / 2 - 0.12, h * 0.8, -0.1, 0.16, h * 0.42, 0.4, MACHINE], [0, h - 0.06, -0.1, w, 0.2, 0.46, MACHINE_LIGHT], [0, h * 0.8, -0.1, w - 0.36, 0.2, 0.02, '#dfe6ea'],
      ...bundles(-0.6, 0.6, 0.12, 0.55, 0.87, 2, dice(seed)), ...evenly(w, 0.3).map(([x], i): Part => [x, h - 0.06, 0.135, 0.15, 0.08, 0.01, i % 2 ? DARK : YELLOW]), [w / 2 - 0.2, 0.55, d / 2 - 0.03, 0.2, 0.2, 0.05, DARK], [w / 2 - 0.2, 0.58, d / 2, 0.08, 0.08, 0.03, '#c2382b']],
    glow: [[-w / 2 + 0.3, h - 0.05, 0.135, 0.2, 0.08, 0.012, '#7fd0ff']],
  }),
  notenregal: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, h / 2, -d / 2 + 0.02, w, h, 0.03, '#59636a'], ...evenly(w, 1.3).flatMap(([x, n]): Part[] => [[x - n / 2 + 0.03, h / 2, 0, 0.05, h, d, STEEL]]), [w / 2 - 0.03, h / 2, 0, 0.05, h, d, STEEL]];
    for (let l = 0; l < 5; l++) {
      const y = 0.12 + (l * (h - 0.2)) / 5;
      solid.push([0, y, 0, w, 0.03, d - 0.04, '#aab2b6']);
      for (const [x, n] of evenly(w - 0.1, 0.62)) if (r() > 0.15) solid.push(...bundles(x - n / 2 + 0.06, x + n / 2 - 0.05, -d / 2 + 0.16, d / 2 - 0.06, y + 0.015, 1 + Math.floor(r() * 3), r));
    }
    return { solid };
  },
  notenstapel: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, 0.13, 0, w, 0.04, d, '#8a6540'], ...evenly(w, 0.6).map(([x]): Part => [x, 0.055, 0, 0.12, 0.11, d, '#6b4d30'])];
    for (const [x, n] of evenly(w, 0.95)) {
      const layers = Math.max(3, Math.floor(((h - 0.15) / 0.085) * (0.7 + r() * 0.3)));
      const top = 0.15 + (layers - 1) * 0.085;
      solid.push([x, (0.15 + top) / 2, 0, n - 0.1, top - 0.15, d - 0.12, NOTE[2]], ...bundles(x - n / 2 + 0.03, x + n / 2 - 0.03, -d / 2 + 0.04, d / 2 - 0.04, top, 1, r));
      for (let y = 0.19; y < top; y += 0.085) for (const s of [-1, 1]) solid.push([x, y, s * (d / 2 - 0.058), n - 0.12, 0.06, 0.012, NOTE[Math.floor(r() * 3)]]);
      for (const k of [-0.28, 0.28]) solid.push([x + k * n, (0.15 + top) / 2, 0, 0.035, top - 0.14, d - 0.09, '#ece4c8']);
    }
    return { solid };
  },
  papierrollen: (w, h, d) => {
    const solid: Part[] = [];
    for (const [x, n] of evenly(w, 1.5)) {
      for (const s of [-1, 1]) solid.push([x + s * (n / 2 - 0.04), h / 2, 0, 0.07, h, d - 0.1, '#c9772b']);
      for (let l = 0; l < 2; l++) {
        const y = 0.12 + l * (h / 2);
        const rad = Math.min(d / 2 - 0.1, h / 4 - 0.12);
        solid.push([x, y, 0, n, 0.1, d - 0.06, '#4f6f8c'], ...roll(x, y + 0.05 + rad, 0.02, n - 0.3, rad, '#ece7d8'), ...roll(x, y + 0.05 + rad, 0.02, n - 0.26, 0.09, '#8a6540'), [x, y + 0.05 + rad, 0.02 + rad * 0.93, 0.34, 0.2, 0.012, '#2f5d8a']);
      }
    }
    return { solid };
  },
  schliessfaecher: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, h / 2, -0.03, w, h, d - 0.06, '#59636a'], [0, 0.06, 0, w, 0.12, d, DARK]];
    for (const [x, n] of evenly(w - 0.06, 0.42)) for (let y = 0.14; y < h - 0.12; y += 0.24) {
      const open = r() < 0.04;
      solid.push([x, y + 0.12, d / 2 - 0.05, n - 0.025, 0.215, 0.03, open ? '#17191b' : ['#a9b1b5', '#b4bcbf', '#9ea7ab'][Math.floor(r() * 3)]]);
      if (open) solid.push([x - n / 2 + 0.02, y + 0.12, d / 2 + 0.12, 0.02, 0.2, 0.32, '#a9b1b5']);
      else solid.push([x + n * 0.3, y + 0.12, d / 2 - 0.028, 0.03, 0.05, 0.02, '#c8a55a'], [x - n * 0.15, y + 0.16, d / 2 - 0.033, 0.1, 0.035, 0.006, '#efeadd']);
    }
    return { solid };
  },
  goldregal: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, h / 2, -d / 2 + 0.02, w, h, 0.03, '#343b41'], ...[-1, 1].map((s): Part => [s * (w / 2 - 0.03), h / 2, 0, 0.06, h, d, '#4d5860'])];
    for (let l = 0; l < 4; l++) {
      const y = 0.14 + (l * (h - 0.2)) / 4;
      solid.push([0, y, 0, w, 0.05, d, '#59636a']);
      for (const [x] of evenly(w - 0.14, 0.3)) for (let k = 0; k < 3; k++) if (r() > k * 0.22) solid.push([x, y + 0.06 + k * 0.075, 0.03, 0.24, 0.066, d * 0.66, ['#e2b33a', '#efc552', '#d3a02c'][Math.floor(r() * 3)]], [x, y + 0.06 + k * 0.075, 0.03 + d * 0.332, 0.12, 0.024, 0.004, '#b58420']);
    }
    return { solid };
  },
  aktenregal: (w, h, d, seed) => {
    const r = dice(seed);
    const both = d > 0.6;
    const solid: Part[] = [[0, h / 2, both ? 0 : -d / 2 + 0.02, w, h, 0.03, '#5b4636'], [0, h - 0.02, 0, w, 0.04, d, '#6d5441'], ...[-1, 1].map((s): Part => [s * (w / 2 - 0.02), h / 2, 0, 0.04, h, d, '#6d5441'])];
    for (let l = 0; l < 5; l++) {
      const y = 0.06 + (l * (h - 0.1)) / 5;
      solid.push([0, y, 0, w, 0.03, d - 0.01, '#6d5441']);
      for (const s of both ? [-1, 1] : [1]) {
        const z = both ? s * d * 0.25 : 0.02;
        for (let x = -w / 2 + 0.08; x < w / 2 - 0.08;) {
          const bw = 0.06 + r() * 0.035;
          if (r() < 0.06) { x += 0.2; continue; }
          const bh = 0.28 + r() * 0.05;
          solid.push([x + bw / 2, y + 0.015 + bh / 2, z, bw - 0.006, bh, both ? d * 0.4 : d * 0.7, BINDERS[Math.floor(r() * 6)]], [x + bw / 2, y + 0.2, z + s * ((both ? d * 0.4 : d * 0.7) / 2 + 0.002), bw * 0.6, 0.09, 0.004, '#efeadd']);
          x += bw;
        }
      }
    }
    return { solid };
  },
  serverschrank: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [];
    const glow: Part[] = [];
    for (const [x, n] of evenly(w, 0.75)) {
      solid.push([x, h / 2, 0, n - 0.03, h, d - 0.04, '#23282d'], [x, h - 0.05, d / 2 - 0.01, n - 0.06, 0.06, 0.02, '#4d5860']);
      for (let y = 0.16; y < h - 0.16; y += 0.115) {
        solid.push([x, y, d / 2 - 0.012, n - 0.12, 0.095, 0.016, r() < 0.2 ? '#3f4a52' : '#343b41']);
        for (let k = 0; k < 3; k++) if (r() > 0.35) glow.push([x - n * 0.3 + k * 0.05, y, d / 2, 0.018, 0.018, 0.008, ['#5fe0a0', '#5fb8ff', '#ffb347'][Math.floor(r() * 3)]]);
      }
    }
    return { solid, glow };
  },
  // Schmelzofen: Kessel mit glühender Öffnung, Abzug und Bedienkasten
  schmelzofen: (w, h, d) => {
    const solid: Part[] = [[0, 0.15, 0, w, 0.3, d, DARK], [-w * 0.18, h * 0.42, -0.05, w * 0.6, h * 0.66, d - 0.2, '#5b4a42'], [-w * 0.18, h * 0.8, -0.05, w * 0.5, h * 0.14, d - 0.5, '#6f5b50'], [-w * 0.18, h * 0.93, -0.1, 0.7, h * 0.14, 0.7, STEEL]];
    // Rahmen der Ofenöffnung, Nieten, Rohre
    for (const s of [-1, 1]) solid.push([-w * 0.18 + s * 0.62, h * 0.4, d / 2 - 0.12, 0.14, 1, 0.12, DARK], [-w * 0.18, h * 0.4 + s * 0.5, d / 2 - 0.12, 1.38, 0.14, 0.12, DARK], [-w * 0.18 + s * 0.98, h * 0.4, d / 2 - 0.13, 0.08, 1.3, 0.06, STEEL]);
    solid.push([w * 0.34, h * 0.3, 0, w * 0.24, h * 0.42, d - 0.7, MACHINE], [w * 0.34, h * 0.46, d / 2 - 0.4, w * 0.2, 0.34, 0.2, MACHINE_LIGHT, -0.4], [w * 0.34, h * 0.68, -0.2, 0.24, h * 0.4, 0.24, STEEL], [w * 0.18, h * 0.86, -0.2, w * 0.34, 0.2, 0.2, STEEL]);
    for (let i = 0; i < 3; i++) solid.push([w * 0.34 - 0.24 + i * 0.24, h * 0.32, d / 2 - 0.33, 0.12, 0.12, 0.05, i === 1 ? YELLOW : '#c2382b']);
    return { solid, glow: [[-w * 0.18, h * 0.4, d / 2 - 0.14, 1.1, 0.86, 0.03, '#ff8a2a'], [-w * 0.18, h * 0.3, d / 2 - 0.115, 0.96, 0.4, 0.02, '#ffd070']] };
  },
  // Gießbett: Tisch mit Barrenformen und Gießrinne
  giessbett: (w, h, d) => {
    const solid: Part[] = [[0, h - 0.08, 0, w, 0.16, d, '#4a4f54'], [0, 0.3, 0, w - 0.5, 0.6, d - 0.5, MACHINE], [-w / 2 + 0.3, h + 0.1, 0, 0.5, 0.2, 0.4, DARK]];
    for (const [x] of evenly(w - 0.9, 0.42)) for (const z of [-0.3, 0.3]) solid.push([x + 0.3, h + 0.03, z, 0.34, 0.06, 0.18, '#2b2f33'], [x + 0.3, h + 0.062, z, 0.27, 0.012, 0.11, '#6b5a34']);
    return { solid, glow: [[-w / 2 + 0.3, h + 0.206, 0, 0.36, 0.012, 0.16, '#ff9a3a']] };
  },
  // Ermittlungswand: Fotos, Zettel und rote Fäden zwischen ihnen
  fallwand: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, h * 0.56, 0, w, h * 0.78, 0.06, '#8a6b48'], ...[-1, 1].map((s): Part => [s * (w / 2 - 0.05), h / 2, 0, 0.08, h, d * 0.6, DARK]), [0, h - 0.04, 0, w, 0.07, 0.1, DARK]];
    const pins: [number, number][] = [];
    for (const [x, n] of evenly(w - 0.5, 0.62)) for (const row of [0, 1, 2]) {
      const px = x + (r() - 0.5) * (n - 0.42);
      const py = h * 0.33 + row * 0.52 + (r() - 0.5) * 0.12;
      const photo = r() < 0.55;
      solid.push([px, py, 0.04, photo ? 0.3 : 0.22, photo ? 0.36 : 0.28, 0.012, photo ? '#f1ede2' : ['#f3df8a', '#d9e3ea', '#f1ede2'][Math.floor(r() * 3)]]);
      if (photo) solid.push([px, py + 0.03, 0.048, 0.25, 0.25, 0.01, '#4a5660'], [px, py - 0.02, 0.055, 0.13, 0.12, 0.01, '#b9896a'], [px, py + 0.06, 0.056, 0.14, 0.05, 0.012, ['#3a2a20', '#8b8f92', '#b08a3e'][Math.floor(r() * 3)]]);
      else for (let k = 0; k < 3; k++) solid.push([px, py + 0.07 - k * 0.06, 0.048, 0.15, 0.012, 0.006, '#50565b']);
      if (r() < 0.7) pins.push([px, py + (photo ? 0.16 : 0.12)]);
    }
    pins.forEach(([x, y], i) => {
      solid.push([x, y, 0.07, 0.035, 0.035, 0.03, '#c2382b']);
      const n = pins[i + 1];
      if (!n || Math.abs(n[0] - x) > 1.3) return;
      // Faden in kurzen Stücken, weil sich Teile nur um x und y drehen lassen
      const steps = 14;
      for (let k = 0; k < steps; k++) solid.push([x + ((n[0] - x) * (k + 0.5)) / steps, y + ((n[1] - y) * (k + 0.5)) / steps, 0.075, Math.abs(n[0] - x) / steps + 0.008, Math.abs(n[1] - y) / steps + 0.008, 0.006, '#c2382b']);
    });
    return { solid };
  },
  konsole: (w, h, d) => ({
    solid: [[0, 0.38, -0.05, w, 0.76, d - 0.2, '#3a444b'], [0, 0.8, 0.05, w + 0.04, 0.06, d - 0.05, '#7d888e'], [0, 0.86, 0.2, w - 0.3, 0.05, 0.34, DARK, 0.16], ...evenly(w - 0.5, 0.13).map(([x], i): Part => [x, 0.9, 0.16 + (i % 3) * 0.07, 0.06, 0.03, 0.04, ['#c2382b', '#d9dcd9', YELLOW, '#4d9360'][i % 4]]),
      ...evenly(w - 0.1, 0.8).flatMap(([x, n]): Part[] => [[x, h + 0.12, -0.22, n - 0.08, 0.5, 0.05, DARK, -0.08], [x, 0.92, -0.24, 0.08, 0.24, 0.06, DARK]])],
    glow: evenly(w - 0.1, 0.8).flatMap(([x, n], i): Part[] => [[x, h + 0.12, -0.19, n - 0.15, 0.42, 0.012, ['#4fa3c7', '#6fc79a', '#c79a4f'][i % 3], -0.08], ...[0.1, 0, -0.1].map((y, k): Part => [x - 0.08 + k * 0.05, h + 0.12 + y, -0.18, 0.3 - k * 0.07, 0.025, 0.012, '#eaf6ff', -0.08])]),
  }),
  spieltisch: (w, h, d, seed) => {
    const r = dice(seed);
    const chips = ['#c2382b', '#2f5d8a', '#17191b', '#4d9360', '#e2b33a'];
    const solid: Part[] = [[0, h - 0.09, 0, w, 0.14, d, '#5a3420'], [0, h - 0.015, 0, w - 0.24, 0.02, d - 0.24, '#1f6b4a'], [0, 0.36, 0, w * 0.55, 0.66, d * 0.42, '#43261a'], [0, 0.03, 0, w * 0.66, 0.06, d * 0.58, DARK], [0, h + 0.001, -d * 0.2, w * 0.78, 0.005, 0.02, '#e9dfae'],
      ...[-2, -1, 0, 1, 2].map((k): Part => [k * w * 0.16, h + 0.001, d * 0.12, 0.24, 0.005, 0.3, '#2b7f59'])];
    // Drehrad aus gedrehten Quadern, Chips und Karten
    for (let k = 0; k < 4; k++) solid.push([-w * 0.32, h + 0.02 + k * 0.001, -d * 0.12, 0.5, 0.05, 0.5, k % 2 ? '#7c2f35' : '#17191b', 0, (k * Math.PI) / 8]);
    solid.push([-w * 0.32, h + 0.07, -d * 0.12, 0.09, 0.09, 0.09, '#c8a55a'], [-w * 0.32, h + 0.055, -d * 0.12, 0.36, 0.02, 0.03, '#c8a55a', 0, 0.5]);
    for (let i = 0; i < 16; i++) { const n = 1 + Math.floor(r() * 6); solid.push([-0.1 + (i % 8) * 0.13, h + n * 0.008, -d * 0.24 + (i > 7 ? 0.36 : 0), 0.05, n * 0.016, 0.05, chips[Math.floor(r() * 5)], 0, r()]); }
    for (let i = 0; i < 6; i++) solid.push([0.05 + (i % 3) * 0.3, h + 0.004, d * 0.12 + Math.floor(i / 3) * 0.03, 0.07, 0.004, 0.1, '#f7f4ea', 0, r() * 0.5]);
    for (const k of [-0.32, 0, 0.32]) solid.push([k * w, 0.62, d / 2 + 0.34, 0.34, 0.07, 0.34, '#7c2f35'], [k * w, 0.3, d / 2 + 0.34, 0.06, 0.6, 0.06, '#c8a55a'], [k * w, 0.03, d / 2 + 0.34, 0.32, 0.04, 0.32, '#c8a55a']);
    return { solid };
  },
  barschrank: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, h / 2, -d / 2 + 0.02, w, h, 0.04, '#3c2219'], [0, 0.45, 0, w, 0.9, d, '#54301f'], [0, 0.92, 0.02, w + 0.04, 0.05, d + 0.04, '#17191b'], [0, h - 0.04, 0, w, 0.08, d, '#54301f'], ...evenly(w, 0.8).map(([x, n]): Part => [x, 0.45, d / 2 + 0.005, n - 0.08, 0.74, 0.02, '#6b4029'])];
    const glow: Part[] = [];
    for (let l = 0; l < 3; l++) {
      const y = 1.02 + l * 0.38;
      solid.push([0, y - 0.03, -0.02, w - 0.06, 0.02, d - 0.12, '#c8a55a']);
      glow.push([0, y - 0.012, -d / 2 + 0.06, w - 0.1, 0.012, 0.02, '#ffd38a']);
      for (let x = -w / 2 + 0.1; x < w / 2 - 0.08; x += 0.1 + r() * 0.05) { const bh = 0.16 + r() * 0.09; const c = ['#6d8f4a', '#a5642a', '#d9c07a', '#3f5f7c', '#7c2f35', '#e4e7e6'][Math.floor(r() * 6)]; solid.push([x, y + bh / 2 - 0.02, 0, 0.065, bh, 0.065, c], [x, y + bh + 0.02, 0, 0.025, 0.07, 0.025, c]); }
    }
    return { solid, glow };
  },
  sofa: (w, h, d) => ({
    solid: [[0, 0.24, 0, w, 0.26, d, '#4a1f2c'], [0, h * 0.62, -d / 2 + 0.1, w, h * 0.76, 0.2, '#5b2636'], ...[-1, 1].map((s): Part => [s * (w / 2 - 0.09), 0.42, 0, 0.18, 0.46, d, '#5b2636']), ...evenly(w - 0.4, 0.75).flatMap(([x, n]): Part[] => [[x, 0.42, 0.06, n - 0.03, 0.14, d - 0.3, '#6e3043'], [x, 0.66, -d / 2 + 0.26, n - 0.05, 0.34, 0.12, '#6e3043', -0.14]]), ...[-1, 1].flatMap((a) => [-1, 1].map((b): Part => [a * (w / 2 - 0.08), 0.055, b * (d / 2 - 0.08), 0.06, 0.11, 0.06, '#c8a55a'])), [-w * 0.28, 0.6, 0.06, 0.34, 0.3, 0.1, '#c8a55a', -0.3, 0.3]],
  }),
};
