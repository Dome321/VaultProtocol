import { dice, evenly, type Build, type Part } from './modelParts';

/** Einrichtung für Hotel, Pausenräume und Depot. Vorderseite +z, Ursprung = Bodenmitte. */
const DARK = '#1d2023';
const STEEL = '#9aa1a6';
const WOOD = '#6b4630';
const LINEN = '#e6e1d6';

export const HOTEL_MODELS: Record<string, Build> = {
  // Kopfteil hinten, Füße vorn, zwei Nachttische
  bett: (w, h, d) => {
    const bw = Math.min(w - 0.7, 1.8);
    return {
      solid: [
        [0, 0.17, 0.03, bw, 0.18, d - 0.12, WOOD], [0, 0.37, 0.05, bw - 0.06, 0.22, d - 0.18, LINEN], [0, h * 0.55, -d / 2 + 0.05, bw + 0.12, h * 1.1, 0.1, '#5b2636'],
        [0, 0.5, d * 0.14, bw - 0.02, 0.07, d * 0.58, '#7a2f42'], [0, 0.545, d * 0.32, bw, 0.03, 0.34, '#c8a55a'],
        ...[-1, 1].flatMap((s): Part[] => [[s * bw * 0.24, 0.55, -d / 2 + 0.36, bw * 0.4, 0.14, 0.4, '#f4f1ea', 0.14], [s * (bw / 2 + 0.2), 0.25, -d / 2 + 0.25, 0.3, 0.5, 0.36, WOOD], [s * (bw / 2 + 0.2), 0.6, -d / 2 + 0.25, 0.05, 0.2, 0.05, '#c8a55a']]),
      ],
      glow: [-1, 1].map((s): Part => [s * (bw / 2 + 0.2), 0.78, -d / 2 + 0.25, 0.2, 0.18, 0.2, '#ffd9a0']),
    };
  },
  // Tisch mit vier Stühlen
  esstisch: (w, h, d, seed) => {
    const r = dice(seed);
    const t = Math.min(w, d) * 0.5;
    const solid: Part[] = [[0, h - 0.03, 0, t, 0.05, t, WOOD], [0, h, 0, t * 0.86, 0.014, t * 0.86, LINEN], [0, h / 2, 0, 0.1, h - 0.06, 0.1, DARK], [0, 0.03, 0, 0.5, 0.05, 0.5, DARK]];
    for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const cx = sx * (t / 2 + 0.2);
      const cz = sz * (t / 2 + 0.2);
      solid.push([cx, 0.45, cz, 0.4, 0.06, 0.4, '#7a2f42'], [cx + sx * 0.19, 0.72, cz + sz * 0.19, sx ? 0.05 : 0.4, 0.5, sz ? 0.05 : 0.4, WOOD]);
      for (const a of [-0.16, 0.16]) for (const b of [-0.16, 0.16]) solid.push([cx + a, 0.21, cz + b, 0.04, 0.42, 0.04, WOOD]);
      solid.push([sx * t * 0.3, h + 0.014, sz * t * 0.3, 0.2, 0.014, 0.2, '#f7f5ef'], [sx * t * 0.3 + 0.14, h + 0.06, sz * t * 0.3 + 0.1, 0.05, 0.1, 0.05, r() < 0.5 ? '#7c2f35' : '#d9c07a']);
    }
    return { solid, glow: [[0, h + 0.07, 0, 0.06, 0.12, 0.06, '#ffcf87']] };
  },
  kuechenzeile: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, h / 2, 0, w, h - 0.1, d - 0.08, STEEL], [0, 0.05, 0, w - 0.06, 0.1, d - 0.16, DARK], [0, h - 0.025, 0, w + 0.03, 0.05, d, '#c3c9cc']];
    const glow: Part[] = [];
    evenly(w, 1).forEach(([x, n], i) => {
      solid.push([x, h * 0.48, d / 2 - 0.03, n - 0.05, h * 0.66, 0.025, '#b3babe'], [x, h * 0.76, d / 2 - 0.005, n * 0.6, 0.03, 0.03, DARK]);
      if (i % 3 === 0) {
        for (const a of [-0.22, 0.22]) for (const b of [-0.18, 0.18]) solid.push([x + a, h + 0.012, b, 0.26, 0.022, 0.26, DARK]);
        solid.push([x - 0.22, h + 0.12, 0.18, 0.26, 0.2, 0.26, '#7d868c'], [x - 0.22, h + 0.225, 0.18, 0.28, 0.015, 0.28, '#5d666c']);
        glow.push([x + 0.22, h + 0.026, -0.18, 0.18, 0.008, 0.18, '#e8683a']);
      } else if (i % 3 === 1) {
        solid.push([x, h + 0.02, 0.05, 0.5, 0.035, 0.34, '#b98a55'], [x + 0.05, h + 0.07, 0.05, 0.2, 0.07, 0.12, ['#c2382b', '#4d9360', '#d9a441'][Math.floor(r() * 3)]]);
      } else solid.push([x, h + 0.006, 0, 0.6, 0.012, 0.42, '#5d666c'], [x, h + 0.16, -d / 2 + 0.12, 0.04, 0.3, 0.04, '#dfe4e6'], [x, h + 0.3, -d / 2 + 0.22, 0.04, 0.04, 0.22, '#dfe4e6']);
    });
    return { solid, glow };
  },
  // Flaschenböden zeigen nach vorn und hinten
  weinregal: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, h / 2, 0, w, h, 0.04, '#3c2219'], ...evenly(w, 1.2).flatMap(([x, n]): Part[] => [-1, 1].map((s): Part => [x + (s * n) / 2, h / 2, 0, 0.05, h, d, WOOD])), [0, h - 0.03, 0, w, 0.06, d, WOOD]];
    for (let y = 0.1; y < h - 0.2; y += 0.24) {
      solid.push([0, y, 0, w, 0.03, d - 0.04, WOOD]);
      for (let x = -w / 2 + 0.12; x < w / 2 - 0.08; x += 0.17) for (const s of [-1, 1]) if (r() > 0.18) solid.push([x, y + 0.07, s * d * 0.26, 0.09, 0.09, d * 0.4, ['#23402c', '#3a1a1e', '#5a4a22'][Math.floor(r() * 3)]]);
    }
    return { solid };
  },
  // Gepanzerter Geldtransporter, Front nach vorn
  transporter: (w, h, d) => {
    const body = '#59656e';
    const z1 = d / 2;
    return {
      solid: [
        [0, h * 0.57, -d * 0.14, w - 0.06, h * 0.82, d * 0.7, body], [0, h * 0.4, z1 - d * 0.16, w - 0.1, h * 0.46, d * 0.3, body], [0, h * 0.76, z1 - d * 0.225, w - 0.16, h * 0.28, d * 0.15, body],
        [0, h * 0.45, -d * 0.14, w - 0.03, 0.2, d * 0.7, '#d9a441'], [0, 0.32, 0, w - 0.24, 0.24, d - 0.2, DARK], [0, 0.36, z1 - 0.05, w, 0.26, 0.12, DARK], [0, 0.36, -z1 + 0.05, w, 0.22, 0.1, DARK],
        [0, h * 0.42, z1 - 0.045, w * 0.5, 0.26, 0.03, DARK], [0, h * 0.77, z1 - d * 0.148, w - 0.4, h * 0.2, 0.02, '#27323a'],
        ...[-1, 1].flatMap((s): Part[] => [
          [s * (w / 2 - 0.075), h * 0.77, z1 - d * 0.225, 0.02, h * 0.18, d * 0.11, '#27323a'], [s * (w / 2 - 0.02), h * 0.72, z1 - d * 0.14, 0.12, 0.24, 0.1, DARK],
          [s * 0.02 + s * w * 0.23, h * 0.56, -z1 + d * 0.005 + 0.0, w * 0.44, h * 0.68, 0.03, '#6b7780'], [s * 0.1, h * 0.52, -z1 - 0.0, 0.05, 0.4, 0.05, STEEL],
          ...[-0.3, 0.3].flatMap((k): Part[] => [[s * (w / 2 - 0.14), 0.4, k * d, 0.26, 0.76, 0.42, '#15171a'], [s * (w / 2 - 0.14), 0.4, k * d, 0.25, 0.42, 0.76, '#15171a'], [s * (w / 2 - 0.02), 0.4, k * d, 0.03, 0.34, 0.34, STEEL]]),
        ]),
      ],
      glow: [-1, 1].map((s): Part => [s * (w / 2 - 0.3), h * 0.38, z1 - 0.005, 0.26, 0.14, 0.02, '#e9edf0']),
      signs: [['WERTTRANSPORT WEST', w / 2 - 0.012, h * 0.72, -d * 0.14, d * 0.52, 0.34, '#f3efe4', body, Math.PI / 2], ['WERTTRANSPORT WEST', -w / 2 + 0.012, h * 0.72, -d * 0.14, d * 0.52, 0.34, '#f3efe4', body, -Math.PI / 2]],
    };
  },
};
