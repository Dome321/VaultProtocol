import { dice, evenly, type Build, type Part } from './modelParts';

/** Ware und Ausstattung einzelner Läden: Technik, Pfandstücke, Pakete, Hotelflur, Rolltor. Vorderseite +z, Ursprung = Bodenmitte. */
const DARK = '#1d2023';
const STEEL = '#9aa1a6';
const GOLD = '#c8a55a';

/** Regalgerüst; ab 0,7 m Tiefe von beiden Seiten bestückt. `fill` liefert die Ware eines Fachs (x-Mitte, Breite, Bodenhöhe, Fachhöhe). */
function rack(w: number, h: number, d: number, levels: number, step: number, colors: [string, string], fill: (x: number, n: number, y: number, room: number) => Part[]): Part[] {
  const both = d > 0.7;
  const solid: Part[] = [[0, h / 2, both ? 0 : -d / 2 + 0.02, w - 0.04, h, 0.035, colors[1]], [0, 0.07, 0, w, 0.14, d, DARK], ...[-1, 1].map((s): Part => [s * (w / 2 - 0.02), h / 2, 0, 0.04, h, d, colors[0]])];
  const room = (h - 0.15) / levels;
  const deep = both ? d / 2 - 0.05 : d - 0.08;
  for (let l = 0; l < levels; l++) for (const s of both ? [-1, 1] : [1]) {
    const z = both ? s * (d / 4 + 0.01) : 0.02;
    const y = 0.15 + l * room;
    if (l) solid.push([0, y - 0.012, z, w - 0.08, 0.024, deep, colors[0]]);
    for (const [x, n] of evenly(w - 0.16, step)) for (const p of fill(x, n, y, room - 0.05)) solid.push([p[0], p[1], z + p[2] * s, p[3], p[4], p[5], p[6], (p[7] ?? 0) * s, p[8] ?? 0]);
  }
  return solid;
}

export const STOCK_MODELS: Record<string, Build> = {
  // Fernseher, Lautsprecher, Gerätekartons
  technikregal: (w, h, d, seed) => {
    const r = dice(seed);
    const screens: Part[] = [];
    const both = d > 0.7;
    const solid = rack(w, h, d, 3, 0.85, ['#c3c9cf', '#39434e'], (x, n, y, room) => {
      const k = r();
      const bh = room * 0.84;
      if (k < 0.45) return [[x, y + 0.02, 0.02, 0.26, 0.03, 0.14, DARK], [x, y + 0.05 + bh * 0.46, 0.03, n - 0.12, bh * 0.86, 0.035, '#0e1114'], [x, y + 0.05 + bh * 0.46, 0.05, n - 0.17, bh * 0.76, 0.006, ['#2f8fc4', '#6b4fb0', '#2f9a7a', '#c46a2f'][Math.floor(r() * 4)]], [x + n * 0.1, y + 0.05 + bh * 0.4, 0.055, n * 0.3, bh * 0.24, 0.004, '#d7e6f0']];
      if (k < 0.65) return [-0.2, 0.2].flatMap((o): Part[] => [[x + o * n, y + bh * 0.42, 0, 0.2, bh * 0.84, 0.18, '#22262a'], [x + o * n, y + bh * 0.24, 0.093, 0.13, 0.13, 0.012, '#59636a'], [x + o * n, y + bh * 0.62, 0.093, 0.07, 0.07, 0.012, '#59636a']]);
      const c = ['#e9ecee', '#28618a', '#33383d', '#d9dde0'][Math.floor(r() * 4)];
      return evenly(n - 0.06, 0.26).flatMap(([o, m]): Part[] => { const t = bh * (0.6 + r() * 0.35); return [[x + o, y + t / 2, 0, m - 0.02, t, 0.2, c], [x + o, y + t * 0.6, 0.102, m * 0.6, t * 0.36, 0.004, '#46b4ea']]; });
    });
    if (both) for (const s of [-1, 1]) screens.push([s * (w / 2 + 0.008), h * 0.84, 0, 0.012, h * 0.16, d * 0.7, '#46b4ea']);
    return { solid, glow: screens };
  },
  // Pfandstücke: Radios, Uhren, Koffer, Gitarren, Bilderrahmen
  pfandregal: (w, h, d, seed) => {
    const r = dice(seed);
    return {
      solid: rack(w, h, d, 3, 0.72, ['#6b4a30', '#4a3222'], (x, n, y, room) => {
        const k = Math.floor(r() * 6);
        const tag: Part = [x + n * 0.3, y + 0.05, 0.13, 0.07, 0.05, 0.004, '#f4ecd2'];
        if (k === 0) return [[x, y + 0.13, 0, 0.42, 0.26, 0.16, '#7a3d24'], [x - 0.1, y + 0.13, 0.082, 0.16, 0.16, 0.008, DARK], [x + 0.1, y + 0.17, 0.082, 0.14, 0.06, 0.008, '#ffdf9a'], [x + 0.1, y + 0.08, 0.085, 0.05, 0.05, 0.012, GOLD], tag];
        if (k === 1) return [[x, y + 0.17, 0, 0.24, 0.34, 0.14, '#5a3420'], [x, y + 0.23, 0.072, 0.17, 0.17, 0.008, '#f2ead6'], [x, y + 0.26, 0.078, 0.012, 0.07, 0.006, DARK], [x + 0.025, y + 0.23, 0.078, 0.06, 0.012, 0.006, DARK], [x, y + 0.07, 0.072, 0.06, 0.06, 0.008, GOLD], tag];
        if (k === 2) return [[x, y + 0.16, 0, n - 0.18, 0.32, 0.17, ['#6e2f2a', '#3a4a55', '#7b5b34'][Math.floor(r() * 3)]], [x, y + 0.34, 0, 0.14, 0.04, 0.04, DARK], ...[-0.13, 0.13].map((o): Part => [x + o, y + 0.23, 0.088, 0.04, 0.05, 0.01, GOLD]), tag];
        if (k === 3) return [[x, y + 0.1, 0.02, 0.24, 0.2, 0.07, '#b5702f', -0.12], [x, y + 0.24, 0, 0.18, 0.12, 0.07, '#b5702f', -0.12], [x, y + room * 0.68, -0.03, 0.045, room * 0.5, 0.03, '#3c2219', -0.12], [x, y + 0.14, 0.06, 0.07, 0.07, 0.01, DARK, -0.12], tag];
        if (k === 4) return [[x, y + 0.2, -0.02, 0.44, 0.38, 0.03, GOLD, -0.14], [x, y + 0.2, -0.002, 0.36, 0.3, 0.02, ['#3f6b7c', '#6b7c3f', '#7c4a3f'][Math.floor(r() * 3)], -0.14], [x + 0.05, y + 0.15, 0.012, 0.2, 0.1, 0.012, '#d8c79a', -0.14], tag];
        return [-0.16, 0, 0.16].flatMap((o): Part[] => [[x + o, y + 0.05, 0, 0.11, 0.1, 0.12, '#2a1a22'], [x + o, y + 0.13, 0, 0.06, 0.05, 0.05, GOLD], [x + o, y + 0.13, 0.028, 0.04, 0.035, 0.006, '#e9edf0']]);
      }),
    };
  },
  // Pakete mit Aufklebern, dazwischen gelbe Postkisten
  paketregal: (w, h, d, seed) => {
    const r = dice(seed);
    return {
      solid: rack(w, h, d, 4, 0.55, ['#7d868c', '#59636a'], (x, n, y, room) => {
        if (r() < 0.12) return [];
        if (r() < 0.25) return [[x, y + 0.12, 0, n - 0.06, 0.24, 0.3, '#d9a520'], [x, y + 0.2, 0.152, 0.14, 0.03, 0.006, DARK], [x, y + 0.25, 0, n - 0.14, 0.04, 0.22, '#efeadd']];
        const t = room * (0.45 + r() * 0.45);
        const bw = n * (0.6 + r() * 0.3);
        const c = ['#b98a55', '#a87a48', '#c79a66'][Math.floor(r() * 3)];
        return [[x, y + t / 2, 0, bw, t, 0.28, c], [x, y + t / 2, 0.142, 0.05, t, 0.004, '#d8b98a'], [x + bw * 0.2, y + t * 0.62, 0.146, bw * 0.34, t * 0.28, 0.004, '#f4f1e6'], [x + bw * 0.2, y + t * 0.58, 0.149, bw * 0.24, t * 0.06, 0.003, DARK]];
      }),
    };
  },
  waschmaschinen: (w, h, d) => ({
    solid: evenly(w, 0.95).flatMap(([x, n]): Part[] => [
      [x, h / 2, 0, n - 0.03, h, d - 0.06, '#d5d9da'], [x, h * 0.9, d / 2 - 0.025, n - 0.08, h * 0.13, 0.02, '#4c555b'], [x, h * 0.46, d / 2 - 0.02, 0.54, 0.4, 0.03, STEEL], [x, h * 0.46, d / 2 - 0.02, 0.4, 0.54, 0.03, STEEL],
      [x, h * 0.46, d / 2 - 0.002, 0.42, 0.3, 0.02, '#27323a'], [x, h * 0.46, d / 2 - 0.002, 0.3, 0.42, 0.02, '#27323a'], [x - 0.05, h * 0.42, d / 2 + 0.01, 0.2, 0.12, 0.006, '#e6e1d6'], [x + n * 0.28, h * 0.9, d / 2 - 0.01, 0.08, 0.08, 0.02, '#e9edf0'],
    ]),
    glow: evenly(w, 0.95).map(([x, n]): Part => [x - n * 0.22, h * 0.9, d / 2 - 0.012, 0.16, 0.06, 0.008, '#7fe0b8']),
  }),
  // Messingwagen mit Koffern
  gepaeckwagen: (w, h, d) => ({
    solid: [[0, 0.24, 0, w, 0.06, d, '#7a2f42'], [0, 0.2, 0, w + 0.03, 0.05, d + 0.03, GOLD], ...[-1, 1].flatMap((s): Part[] => [...[-1, 1].flatMap((t): Part[] => [[s * (w / 2 - 0.03), h * 0.55, t * (d / 2 - 0.03), 0.04, h * 0.9 - 0.2, 0.04, GOLD], [s * (w / 2 - 0.12), 0.09, t * (d / 2 - 0.08), 0.06, 0.18, 0.16, DARK]]), [s * (w / 2 - 0.03), h - 0.02, 0, 0.04, 0.04, d - 0.02, GOLD]]),
      [0, h - 0.02, 0, w - 0.06, 0.04, 0.04, GOLD], [-w * 0.18, 0.47, 0, w * 0.46, 0.4, d * 0.66, '#3a4a55'], [-w * 0.18, 0.69, 0, 0.16, 0.04, 0.04, DARK], [w * 0.26, 0.55, 0.02, w * 0.3, 0.56, d * 0.6, '#7b5b34'], [w * 0.26, 0.55, d * 0.31, w * 0.31, 0.05, 0.03, '#3c2a1a'], [-w * 0.16, 0.79, 0, w * 0.36, 0.2, d * 0.5, '#8a2f3a']],
  }),
  // Kübel mit kantigen Blättern
  pflanze: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, 0.22, 0, w * 0.6, 0.44, d * 0.6, '#d8d2c4'], [0, 0.43, 0, w * 0.66, 0.05, d * 0.66, GOLD], [0, 0.45, 0, w * 0.52, 0.03, d * 0.52, '#3a2a1e'], [0, h * 0.42, 0, 0.05, h * 0.5, 0.05, '#5b4630']];
    for (let i = 0; i < 16; i++) {
      const y = h * (0.42 + 0.5 * (i / 16));
      const len = w * 0.62 * (1.1 - i / 22);
      solid.push([0, y, 0, len, 0.025, 0.1, ['#2f6b46', '#3b7f52', '#27583a'][Math.floor(r() * 3)], (r() - 0.5) * 0.5, i * 1.1]);
    }
    return { solid };
  },
  saeule: (w, h, d) => ({
    solid: [[0, h / 2, 0, w * 0.74, h, d * 0.74, '#d8d0bf'], [0, 0.16, 0, w, 0.32, d, '#3b1a24'], [0, 0.35, 0, w * 0.9, 0.06, d * 0.9, GOLD], [0, h - 0.12, 0, w, 0.24, d, '#c7bda8'], [0, h - 0.28, 0, w * 0.9, 0.06, d * 0.9, GOLD], ...[-1, 1].flatMap((s): Part[] => [[s * w * 0.375, h / 2, 0, 0.02, h - 0.9, d * 0.34, '#c4baa4'], [0, h / 2, s * d * 0.375, w * 0.34, h - 0.9, 0.02, '#c4baa4']])],
  }),
  // Garagentor aus Lamellen mit Warnstreifen
  rolltor: (w, h, d, _seed, text) => ({
    solid: [
      ...Array.from({ length: Math.floor((h - 0.3) / 0.2) }, (_, i): Part => [0, 0.14 + i * 0.2, i % 2 ? 0 : 0.012, w - 0.2, 0.19, d * 0.6, i % 2 ? '#8f989d' : '#9aa3a8']),
      ...[-1, 1].map((s): Part => [s * (w / 2 - 0.05), h / 2, 0, 0.12, h, d, '#3a444b']), [0, h - 0.12, 0, w, 0.26, d + 0.04, '#3a444b'],
      ...evenly(w - 0.24, 0.3).map(([x, n], i): Part => [x, 0.09, d * 0.3 + 0.012, n, 0.16, 0.012, i % 2 ? DARK : '#d9a441']),
    ],
    signs: text ? [[text, 0, h * 0.68, d * 0.3 + 0.02, 0.9, 0.6, '#1d2023', '#d9a441']] : undefined,
  }),
};
