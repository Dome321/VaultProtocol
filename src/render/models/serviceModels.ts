import { evenly, type Build, type Part } from './modelParts';

/** Was an echten Tankstellen und in Bankfilialen herumsteht: Preismast, Luft und Wasser, Kundenführung, SB-Geräte. Vorderseite +z, Ursprung = Bodenmitte. */
const DARK = '#1d2023';
const STEEL = '#9aa1a6';
const LIGHT = '#dfe3e2';
const RED = '#c2382b';
const YELLOW = '#f0b92a';
const PAPER = '#efeadd';

const PRICES = [['SUPER E5', '1.89'], ['SUPER E10', '1.83'], ['DIESEL', '1.74']] as const;

export const SERVICE_MODELS: Record<string, Build> = {
  /** Preismast an der Einfahrt, von beiden Fahrtrichtungen lesbar. */
  preismast: (w, h, d) => {
    const panel = h * 0.62;
    const y0 = h - panel;
    const row = panel * 0.22;
    return {
      solid: [
        [0, 0.1, 0, w + 0.3, 0.2, d + 0.3, '#8d9290'], ...[-1, 1].map((s): Part => [s * (w / 2 - 0.16), y0 / 2, 0, 0.16, y0, 0.16, STEEL]),
        [0, y0 + panel / 2, 0, w, panel, d * 0.7, '#22262b'], [0, h - panel * 0.13, 0, w + 0.06, panel * 0.26, d * 0.76, RED],
      ],
      signs: [1, -1].flatMap((s) => {
        const ry = s > 0 ? 0 : Math.PI;
        const z = s * (d * 0.35 + 0.012);
        return [
          ['NORDRING', 0, h - panel * 0.13, s * (d * 0.38 + 0.012), w - 0.1, panel * 0.2, '#ffffff', RED, ry] as const,
          ...PRICES.flatMap(([name, price], i) => {
            const y = h - panel * 0.26 - row * (i + 0.6);
            return [[name, -s * w * 0.22, y, z, w * 0.46, row * 0.5, '#dfe3e2', '#22262b', ry] as const, [price, s * w * 0.25, y, z, w * 0.4, row * 0.78, '#ffd400', '#101214', ry] as const];
          }),
        ].map((a) => [...a]) as never;
      }),
    };
  },
  /** Säule für Reifenluft und Wasser mit aufgehängtem Schlauch. */
  luftwasser: (w, h, d) => ({
    solid: [
      [0, 0.05, 0, w + 0.2, 0.1, d + 0.2, '#8d9290'], [0, h / 2 + 0.05, 0, w, h - 0.1, d, LIGHT], [0, h - 0.12, 0, w + 0.03, 0.24, d + 0.03, '#28618a'], [0, h * 0.64, d / 2 + 0.01, w * 0.7, 0.2, 0.02, DARK],
      // Schlauch als eckige Schlaufe, Griffstück, Eimer mit Abzieher
      ...[-1, 1].map((s): Part => [s * w * 0.27, h * 0.33, d / 2 + 0.05, 0.05, h * 0.3, 0.05, DARK]), [0, h * 0.2, d / 2 + 0.05, w * 0.6, 0.05, 0.05, DARK], [0, h * 0.47, d / 2 + 0.05, w * 0.6, 0.05, 0.05, DARK], [w * 0.27, h * 0.5, d / 2 + 0.07, 0.07, 0.14, 0.08, YELLOW],
    ],
    glow: [[0, h * 0.64, d / 2 + 0.024, w * 0.5, 0.1, 0.008, '#7fd0ff']],
    signs: [['LUFT + WASSER', 0, h - 0.12, d / 2 + 0.024, w * 0.92, 0.16, '#ffffff', '#28618a']],
  }),
  /** Eiswürfeltruhe vor dem Laden. */
  eistruhe: (w, h, d) => ({
    solid: [
      [0, 0.06, 0, w - 0.08, 0.12, d - 0.08, DARK], [0, h / 2 + 0.04, 0, w, h - 0.16, d - 0.06, LIGHT], ...[-1, 1].flatMap((s): Part[] => [[s * w * 0.245, h * 0.4, d / 2 - 0.02, w * 0.46, h * 0.6, 0.03, '#f2f5f6'], [s * 0.07, h * 0.42, d / 2 + 0.02, 0.035, 0.34, 0.05, STEEL]]),
    ],
    signs: [['EISWÜRFEL', 0, h * 0.84, d / 2 - 0.026, w * 0.94, h * 0.2, '#ffffff', '#2c78b4'], ...[-1, 1].map((s) => ['2 KG', s * w * 0.25, h * 0.5, d / 2 - 0.002, w * 0.26, 0.18, '#2c78b4', '#f2f5f6'] as [string, number, number, number, number, number, string, string])],
  }),
  /** Gitterkäfig mit Gasflaschen. */
  gasflaschen: (w, h, d) => {
    const n = Math.max(3, Math.floor(w / 0.42));
    const solid: Part[] = [[0, 0.04, 0, w, 0.08, d, STEEL], [0, h * 0.5, 0, w - 0.06, 0.04, d - 0.06, STEEL], [0, h - 0.03, 0, w, 0.06, d, STEEL], ...[-1, 1].flatMap((s) => [-1, 1].map((k): Part => [s * (w / 2 - 0.025), h / 2, k * (d / 2 - 0.025), 0.05, h - 0.1, 0.05, STEEL]))];
    for (const y of [0.08, h * 0.5 + 0.02]) for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * (w - 0.16);
      const c = (i + (y > 0.5 ? 1 : 0)) % 3 ? '#8f3030' : '#6d7479';
      solid.push([x, y + 0.24, 0, 0.27, 0.46, 0.27, c], [x, y + 0.24, 0, 0.27, 0.46, 0.27, c, 0, Math.PI / 4], [x, y + 0.53, 0, 0.15, 0.1, 0.15, c], [x, y + 0.62, 0, 0.07, 0.07, 0.07, YELLOW]);
    }
    for (let i = 1; i < Math.round(w / 0.16); i++) solid.push([-w / 2 + i * 0.16, h / 2, d / 2 - 0.02, 0.014, h - 0.12, 0.014, STEEL]);
    return { solid, signs: [['FLÜSSIGGAS', 0, h - 0.14, d / 2 + 0.002, w * 0.6, 0.18, '#1d2023', YELLOW]] };
  },
  /** Abfallkorb mit Handschuhspender, Eimer und Abzieher zwischen den Zapfsäulen. */
  putzstation: (w, h, d) => ({
    solid: [
      [0, h * 0.36, 0, w, h * 0.72, d, '#3a3f44'], [0, h * 0.74, 0, w + 0.03, 0.05, d + 0.03, DARK], [0, h * 0.88, -d * 0.3, w * 0.8, h * 0.24, d * 0.3, '#2c78b4'], ...[1, -1].map((s): Part => [0, h * 0.55, s * (d / 2 + 0.004), w * 0.6, 0.12, 0.012, DARK]),
      [w * 0.2, h * 0.82, d * 0.2, 0.16, 0.12, 0.14, '#4d9360'], [w * 0.2, h * 0.98, d * 0.2, 0.025, 0.3, 0.025, STEEL, 0.2], [w * 0.2, h * 1.09, d * 0.26, 0.17, 0.03, 0.04, DARK, 0.2],
    ],
  }),
  /** Kundenführung vor dem Schalter: Pfosten mit Gurtband. */
  absperrband: (w, h, d) => {
    const posts = evenly(w, 1.3);
    const xs = [...posts.map(([x, pw]) => x - pw / 2 + 0.04), w / 2 - 0.04];
    return {
      solid: [
        ...xs.flatMap((x): Part[] => [[x, 0.02, 0, 0.3, 0.04, 0.3, DARK], [x, h / 2, 0, 0.05, h - 0.04, 0.05, STEEL], [x, h - 0.05, 0, 0.075, 0.12, 0.075, DARK]]),
        ...posts.map(([x, pw]): Part => [x, h - 0.06, 0, pw - 0.08, 0.05, Math.min(0.012, d), '#1f5a48']),
      ],
    };
  },
  /** Kontoauszugsdrucker: schmales SB-Gerät mit Bildschirm und Ausgabefach. */
  auszugdrucker: (w, h, d) => ({
    solid: [
      [0, 0.05, 0, w - 0.05, 0.1, d - 0.05, DARK], [0, h * 0.34, 0, w, h * 0.6, d, '#c9cecd'], [0, h * 0.8, -d * 0.12, w, h * 0.38, d * 0.76, '#2f6d5a'], [0, h * 0.655, d * 0.18, w - 0.04, 0.04, d * 0.6, STEEL, 0.25],
      [0, h * 0.5, d / 2 + 0.005, w * 0.62, 0.05, 0.02, DARK], [0, h * 0.488, d / 2 + 0.03, w * 0.5, 0.008, 0.08, PAPER], [w * 0.28, h * 0.6, d / 2 + 0.005, 0.08, 0.02, 0.02, '#4fd08a'],
    ],
    glow: [[0, h * 0.8, d * 0.26 + 0.008, w * 0.72, h * 0.17, 0.01, '#9fd8ff']],
    signs: [['KONTOAUSZÜGE', 0, h * 0.94, d * 0.26 + 0.012, w * 0.92, 0.1, '#ffffff', '#2f6d5a']],
  }),
  /** Prospektständer mit gestaffelten Fächern. */
  prospekte: (w, h, d) => {
    const cols = ['#2f6d5a', '#c4473a', '#2c78b4', '#e2b33a', '#7b5a94', '#d9793a'];
    const solid: Part[] = [[0, 0.03, 0, w, 0.06, d, DARK], [0, h / 2, -d / 2 + 0.03, w, h, 0.04, '#c9cecd']];
    for (let k = 0; k < 4; k++) {
      const y = 0.34 + k * ((h - 0.42) / 4);
      const z = d * 0.24 - k * d * 0.12;
      solid.push([0, y, z, w - 0.02, 0.1, 0.03, STEEL], [0, y - 0.05, (z - d / 2) / 2 + 0.02, w - 0.02, 0.02, z + d / 2 - 0.02, STEEL]);
      for (let i = 0; i < 3; i++) solid.push([(i - 1) * (w / 3 - 0.01), y + 0.07, z - 0.045, w / 3 - 0.05, 0.22, 0.03, cols[(i + k * 2) % 6], -0.12], [(i - 1) * (w / 3 - 0.01), y + 0.12, z - 0.026, w / 3 - 0.09, 0.035, 0.008, PAPER, -0.12]);
    }
    return { solid };
  },
  /** Stehpult zum Ausfüllen, mit Formularfächern und Briefschlitz. */
  schreibpult: (w, h, d) => ({
    solid: [
      [0, h - 0.03, 0, w, 0.05, d, '#8a6540'], [0, h * 0.48, -d * 0.14, w - 0.16, h * 0.9, d * 0.55, '#c9cecd'], [0, 0.04, 0, w - 0.06, 0.08, d - 0.06, DARK], [0, h + 0.09, -d / 2 + 0.08, w * 0.9, 0.18, 0.14, '#2f6d5a'],
      ...[-0.3, -0.1, 0.1, 0.3].map((k): Part => [k * w, h + 0.13, -d / 2 + 0.165, w * 0.17, 0.15, 0.02, PAPER, -0.15]), [-w * 0.18, h, d * 0.12, 0.21, 0.006, 0.15, PAPER, 0, 0.2], [w * 0.12, h + 0.004, d * 0.14, 0.14, 0.012, 0.012, '#22335a', 0, 0.5],
      [0, h * 0.72, d * 0.14, w * 0.4, 0.03, 0.02, DARK],
    ],
  }),
  /** Leuchttafel mit Wechselkursen, hängt an der Wand. */
  kurstafel: (w, h, d) => ({
    solid: [[0, h / 2, 0, w, h, d, DARK]],
    signs: [['WECHSELKURSE', 0, h * 0.87, d / 2 + 0.012, w - 0.08, h * 0.18, '#ffffff', '#2f6d5a'], ...[['USD   1.08   1.12', 0.65], ['GBP   0.84   0.88', 0.45], ['CHF   0.93   0.97', 0.25]].map(([t, y]) => [t, 0, (y as number) * h - 0.02, d / 2 + 0.012, w - 0.12, h * 0.17, '#ffd98a', '#14171a'] as [string, number, number, number, number, number, string, string])],
  }),
};
