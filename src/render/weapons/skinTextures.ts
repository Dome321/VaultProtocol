import * as THREE from 'three';
import type { SkinDef, SkinPattern } from '../../core/weaponSkins';

/**
 * Malt die Tarnungen aus `core/weaponSkins.ts` als nahtlos wiederholbare Texturen (512 px, ein Kachelmaß = `TILE` Meter Waffe).
 * Jede Tarnung wird einmal gemalt und danach wiederverwendet.
 */
export const TILE = 0.26;
const S = 512;

export interface SkinSurface {
  map: THREE.Texture | null;
  emissive: THREE.Texture | null;
  roughness: number;
  metalness: number;
  /** Leuchtstärke der Leuchttextur. */
  glow: number;
}

type Ctx = CanvasRenderingContext2D;
interface Paint {
  g: Ctx;
  /** Leuchtschicht (schwarz = dunkel), erst bei Bedarf angelegt. */
  e: () => Ctx;
  r: () => number;
  a: string;
  b: string;
  c: string;
}

const css = (n: number): string => `#${(n >>> 0).toString(16).padStart(6, '0')}`;
const mix = (x: string, y: string, t: number): string => `#${new THREE.Color(x).lerp(new THREE.Color(y), t).getHexString()}`;

function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Zeichnet dasselbe an allen Nachbarkacheln, damit nichts an der Kante abreißt. */
function tiled(g: Ctx, x: number, y: number, reach: number, draw: (g: Ctx) => void): void {
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
    if (x + ox + reach < 0 || x + ox - reach > S || y + oy + reach < 0 || y + oy - reach > S) continue;
    g.save();
    g.translate(x + ox, y + oy);
    draw(g);
    g.restore();
  }
}

/** Unregelmäßiger Fleck um den Ursprung. */
function blob(g: Ctx, r: () => number, size: number, stretch = 1, n = 11, rough = 0.55): void {
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const d = size * (1 - rough + r() * rough);
    return [Math.cos(a) * d * stretch, Math.sin(a) * d] as const;
  });
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2;
    const my = (p[1] + q[1]) / 2;
    if (i === 0) {
      const l = pts[n - 1];
      g.moveTo((l[0] + p[0]) / 2, (l[1] + p[1]) / 2);
    }
    g.quadraticCurveTo(p[0], p[1], mx, my);
  }
  g.closePath();
  g.fill();
}

/** Wertrauschen, an den Rändern nahtlos. */
function noise(r: () => number, cells: number, rows = cells): (x: number, y: number) => number {
  const v = Array.from({ length: cells * rows }, r);
  const at = (i: number, k: number) => v[(((k % rows) + rows) % rows) * cells + (((i % cells) + cells) % cells)];
  const f = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const u = (x / S) * cells;
    const w = (y / S) * rows;
    const i = Math.floor(u);
    const k = Math.floor(w);
    const p = f(u - i);
    const q = f(w - k);
    return (at(i, k) * (1 - p) + at(i + 1, k) * p) * (1 - q) + (at(i, k + 1) * (1 - p) + at(i + 1, k + 1) * p) * q;
  };
}

/** Mehrere Rauschlagen übereinander, 0..1. */
function fractal(r: () => number, cells: number, octaves: number, rows = cells): (x: number, y: number) => number {
  const n = Array.from({ length: octaves }, (_, i) => noise(r, cells << i, rows << i));
  const sum = 2 - 2 ** (1 - octaves);
  return (x, y) => n.reduce((v, f, i) => v + f(x, y) * 0.5 ** i, 0) / sum;
}

/** Farbe je Bildpunkt; `fn` liefert r, g, b (0..255). */
function pixels(g: Ctx, fn: (x: number, y: number) => readonly [number, number, number]): void {
  const img = g.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = fn(x, y);
    const i = (y * S + x) * 4;
    img.data[i] = c[0];
    img.data[i + 1] = c[1];
    img.data[i + 2] = c[2];
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
const rgb = (c: string): [number, number, number] => {
  const n = parseInt(c.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const lerp3 = (p: readonly number[], q: readonly number[], t: number): [number, number, number] => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
const fill = (g: Ctx, c: string) => {
  g.fillStyle = c;
  g.fillRect(0, 0, S, S);
};

function polyline(g: Ctx, pts: readonly (readonly [number, number])[]): void {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

/** Blitz- oder Rissmuster: verzweigte Linie vom Ursprung aus. */
function crack(g: Ctx, r: () => number, len: number, angle: number, width: number, depth = 0): void {
  let x = 0;
  let y = 0;
  let a = angle;
  const steps = Math.max(3, Math.round(len / 16));
  for (let i = 0; i < steps; i++) {
    const nx = x + Math.cos(a) * (len / steps);
    const ny = y + Math.sin(a) * (len / steps);
    g.lineWidth = Math.max(0.8, width * (1 - i / steps));
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(nx, ny);
    g.stroke();
    x = nx;
    y = ny;
    a += (r() - 0.5) * 1.1;
    if (depth < 2 && r() < 0.28) {
      g.save();
      g.translate(x, y);
      crack(g, r, len * 0.45, a + (r() < 0.5 ? -0.9 : 0.9), width * 0.6, depth + 1);
      g.restore();
    }
  }
}

function camoBlobs({ g, r, b, c, a }: Paint, count: number, size: number, stretch: number): void {
  fill(g, a);
  for (const [col, n, s] of [[b, count, size], [c, Math.round(count * 0.8), size * 0.72], [mix(a, b, 0.5), Math.round(count * 0.7), size * 0.6]] as const) {
    for (let i = 0; i < n; i++) {
      const x = r() * S;
      const y = r() * S;
      const seed = r() * 1e9;
      const turn = r() * 0.9 - 0.45;
      const z = s * (0.6 + r() * 0.8);
      tiled(g, x, y, z * stretch * 1.2, (k) => {
        k.rotate(turn);
        k.fillStyle = col;
        blob(k, random(seed), z, stretch);
      });
    }
  }
}

const PAINT: Partial<Record<SkinPattern, (p: Paint) => void>> = {
  stripes: ({ g, a, b, c }) => {
    fill(g, a);
    // Schräge Bahnen, die an der Kachelkante wieder aufeinandertreffen
    for (let k = -4; k < 8; k++) {
      const x = k * 128;
      const band = (off: number, w: number, col: string) => {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(x + off, S);
        g.lineTo(x + off + w, S);
        g.lineTo(x + off + w + S, 0);
        g.lineTo(x + off + S, 0);
        g.fill();
      };
      band(0, 44, b);
      band(52, 9, c);
    }
  },
  camo: (p) => {
    const { g, r, a, b, c } = p;
    fill(g, a);
    for (let i = 0; i < 46; i++) {
      const col = [b, c, mix(a, b, 0.45), mix(a, c, 0.4)][i % 4];
      const x = r() * S;
      const y = r() * S;
      const w = 40 + r() * 70;
      const h = 22 + r() * 46;
      const k = [r(), r(), r(), r()].map((v) => 0.55 + v * 0.45);
      tiled(g, x, y, w, (q) => {
        q.fillStyle = col;
        q.beginPath();
        q.moveTo(-w * k[0], -h * 0.3);
        q.lineTo(w * 0.1, -h * k[1]);
        q.lineTo(w * k[2], -h * 0.1);
        q.lineTo(w * 0.35, h * k[3]);
        q.lineTo(-w * 0.55, h * 0.6);
        q.closePath();
        q.fill();
      });
    }
  },
  woodland: (p) => camoBlobs(p, 26, 46, 1.7),
  digital: ({ g, r, a, b, c }) => {
    const n = fractal(r, 5, 3);
    const m = fractal(r, 7, 3);
    const cols = [a, b, c, mix(a, b, 0.55)];
    const px = 12.8;
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
      const v = n(x * px, y * px) + (r() - 0.5) * 0.07;
      const w = m(x * px, y * px) + (r() - 0.5) * 0.07;
      g.fillStyle = v > 0.57 ? cols[1] : w > 0.59 ? cols[2] : w < 0.42 ? cols[3] : cols[0];
      g.fillRect(x * px, y * px, px + 0.6, px + 0.6);
    }
  },
  tiger: ({ g, r, a, b, c }) => {
    fill(g, a);
    for (let i = 0; i < 44; i++) {
      const x = r() * S;
      const y = (i / 44) * S;
      const len = 80 + r() * 120;
      const w = 9 + r() * 12;
      const bend = (r() - 0.5) * 60;
      const col = i % 4 === 3 ? c : b;
      tiled(g, x, y, len, (q) => {
        q.fillStyle = col;
        q.beginPath();
        q.moveTo(-len / 2, -bend * 0.4);
        q.quadraticCurveTo(0, bend - w, len / 2, -bend * 0.2);
        q.quadraticCurveTo(len * 0.1, bend + w * 0.9, -len / 2, -bend * 0.4);
        q.fill();
      });
    }
  },
  leaf: ({ g, r, a, b, c }) => {
    fill(g, a);
    for (let i = 0; i < 170; i++) {
      const x = r() * S;
      const y = r() * S;
      const len = 44 + r() * 52;
      const turn = r() * Math.PI * 2;
      const col = [b, c, mix(a, c, 0.5), mix(b, c, 0.35)][i % 4];
      tiled(g, x, y, len, (q) => {
        q.rotate(turn);
        q.fillStyle = col;
        q.beginPath();
        q.moveTo(-len / 2, 0);
        for (let k = 0; k < 5; k++) q.quadraticCurveTo(-len / 2 + len * (k / 5) + 2, -len * 0.3, -len / 2 + len * ((k + 1) / 5), k === 4 ? 0 : -len * 0.13);
        for (let k = 4; k >= 0; k--) q.quadraticCurveTo(-len / 2 + len * (k / 5) + len * 0.12, len * 0.3, -len / 2 + len * (k / 5), k === 0 ? 0 : len * 0.13);
        q.fill();
        q.strokeStyle = mix(col, '#000000', 0.35);
        q.lineWidth = 1.4;
        polyline(q, [[-len / 2, 0], [len * 0.45, 0]]);
      });
    }
  },
  splinter: ({ g, r, a, b, c }) => {
    fill(g, a);
    for (let i = 0; i < 44; i++) {
      const x = r() * S;
      const y = r() * S;
      const len = 60 + r() * 120;
      const w = 12 + r() * 38;
      const turn = r() * Math.PI;
      const col = [b, c, mix(a, b, 0.5), mix(a, c, 0.45)][i % 4];
      tiled(g, x, y, len, (q) => {
        q.rotate(turn);
        q.fillStyle = col;
        q.beginPath();
        q.moveTo(-len * 0.6, 0);
        q.lineTo(len * 0.1, -w * 0.6);
        q.lineTo(len * 0.6, w * 0.2);
        q.lineTo(-len * 0.05, w * 0.5);
        q.fill();
      });
    }
  },
  facets: ({ g, r, a, b, c }) => {
    // Geschliffene Dreiecke auf verschobenem Raster, jedes mit eigenem Lichteinfall
    const n = 8;
    const step = S / n;
    const jx = Array.from({ length: n * n }, () => (r() - 0.5) * step * 0.55);
    const jy = Array.from({ length: n * n }, () => (r() - 0.5) * step * 0.55);
    const p = (i: number, k: number): [number, number] => {
      const id = ((k + n) % n) * n + ((i + n) % n);
      return [i * step + jx[id], k * step + jy[id]];
    };
    const tone = Array.from({ length: n * n * 2 }, () => r());
    const tri = (q: [number, number][], t: number) => {
      g.fillStyle = t < 0.62 ? mix(b, a, t / 0.62) : mix(a, c, (t - 0.62) / 0.55);
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 1.2;
      g.beginPath();
      q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
      g.stroke();
    };
    for (let k = -1; k <= n; k++) for (let i = -1; i <= n; i++) {
      const id = (((k + n) % n) * n + ((i + n) % n)) * 2;
      tri([p(i, k), p(i + 1, k), p(i, k + 1)], tone[id]);
      tri([p(i + 1, k), p(i + 1, k + 1), p(i, k + 1)], tone[id + 1]);
    }
  },
  glow: (p) => {
    const { g, a, b, c, r } = p;
    fill(g, mix(a, b, 0.4));
    g.fillStyle = a;
    for (let i = 0; i < 4; i++) g.fillRect(0, i * 128 + 10, S, 92);
    const lines: [number, number][][] = [];
    for (let i = 0; i < 4; i++) {
      const y = i * 128 + 56;
      const up = i % 2 ? 26 : -26;
      const k = 90 + r() * 120;
      lines.push([[0, y], [k, y], [k + 26, y + up], [k + 170, y + up], [k + 196, y], [S, y]]);
    }
    for (const t of [g, p.e()]) {
      t.strokeStyle = c;
      t.fillStyle = c;
      t.lineWidth = 6;
      for (const l of lines) {
        polyline(t, l);
        t.fillRect(l[2][0] - 7, l[2][1] - 7, 14, 14);
      }
      t.lineWidth = 2;
      for (const l of lines) polyline(t, l.map(([x, y]) => [x, y + 16]));
    }
  },
  carbon: ({ g, a, b, c }) => {
    fill(g, b);
    const n = 32;
    const s = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const over = ((x + y) >> 1) % 2 === 0;
      const gr = over ? g.createLinearGradient(x * s, 0, (x + 1) * s, 0) : g.createLinearGradient(0, y * s, 0, (y + 1) * s);
      gr.addColorStop(0, b);
      gr.addColorStop(0.5, over ? c : a);
      gr.addColorStop(1, b);
      g.fillStyle = gr;
      g.fillRect(x * s, y * s, s, s);
    }
  },
  damascus: ({ g, r, a, b, c }) => {
    const n = fractal(r, 3, 4);
    const [p, q, k] = [rgb(a), rgb(b), rgb(c)];
    pixels(g, (x, y) => {
      const v = Math.sin((n(x, y) * 11 + Math.sin((y / S) * Math.PI * 2) * 0.35) * Math.PI * 2);
      return v > 0 ? lerp3(p, k, v ** 3) : lerp3(p, q, Math.min(1, -v * 1.3));
    });
  },
  brushed: ({ g, r, a, b, c }) => {
    fill(g, a);
    for (let i = 0; i < 2600; i++) {
      const y = r() * S;
      const x = r() * S;
      const len = 60 + r() * 300;
      g.globalAlpha = 0.05 + r() * 0.12;
      g.fillStyle = r() < 0.5 ? b : c;
      g.fillRect(x, y, len, 1);
      g.fillRect(x - S, y, len, 1);
    }
    g.globalAlpha = 1;
  },
  wood: ({ g, r, a, b, c }) => {
    const n = fractal(r, 1, 4, 3);
    const f = noise(r, 6, 170);
    const [p, q, k] = [rgb(a), rgb(b), rgb(c)];
    pixels(g, (x, y) => {
      const ring = Math.abs(Math.sin((n(x, y) * 8 + (y / S) * 5) * Math.PI));
      const grain = f(x, y) * 0.45;
      const v = Math.min(1, ring * 0.8 + grain);
      return v < 0.4 ? lerp3(q, p, v / 0.4) : lerp3(p, k, (v - 0.4) / 0.6);
    });
  },
  rust: ({ g, r, a, b, c }) => {
    const n = fractal(r, 4, 5);
    const d = fractal(r, 24, 2);
    const [p, q, k] = [rgb(a), rgb(b), rgb(c)];
    pixels(g, (x, y) => {
      const v = n(x, y);
      const fine = d(x, y);
      if (v < 0.5) return lerp3(p, [p[0] * 0.72, p[1] * 0.72, p[2] * 0.72], fine * 0.7);
      return lerp3(lerp3(p, q, Math.min(1, (v - 0.5) * 16)), k, Math.min(1, Math.max(0, (v - 0.56) * 5) * (0.4 + fine)));
    });
  },
  hex: ({ g, a, b, c, r }) => {
    fill(g, b);
    const n = 8;
    const w = S / n;
    const h = S / 8;
    const rad = w * 0.55;
    for (let k = -1; k <= 8; k++) for (let i = -1; i <= n; i++) {
      const x = (i + (k % 2 ? 0.5 : 0)) * w + w / 2;
      const y = k * h + h / 2;
      const hex = (s: number) => {
        g.beginPath();
        for (let q = 0; q < 6; q++) {
          const t = (q / 6) * Math.PI * 2 + Math.PI / 6;
          const px = x + Math.cos(t) * rad * s;
          const py = y + Math.sin(t) * rad * s;
          if (q) g.lineTo(px, py);
          else g.moveTo(px, py);
        }
        g.closePath();
      };
      hex(0.92);
      // Randkacheln bekommen beidseits dieselbe Farbe
      const id = (((k + 8) % 8) * 31 + ((i + n) % n) * 17) % 7;
      g.fillStyle = id === 0 ? c : id < 3 ? mix(a, b, 0.55) : mix(a, b, id * 0.04);
      g.fill();
      hex(0.62);
      g.strokeStyle = mix(a, c, 0.4);
      g.globalAlpha = 0.35;
      g.lineWidth = 2;
      g.stroke();
      g.globalAlpha = 1;
    }
    void r;
  },
  scales: ({ g, a, b, c }) => {
    fill(g, b);
    const n = 10;
    const w = S / n;
    for (let k = 21; k >= -1; k--) for (let i = -1; i <= n; i++) {
      const x = (i + (k % 2 ? 0.5 : 0)) * w + w / 2;
      const y = (k * S) / 20;
      const gr = g.createLinearGradient(x, y - w * 0.2, x, y + w * 0.62);
      gr.addColorStop(0, b);
      gr.addColorStop(0.6, a);
      gr.addColorStop(1, c);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x - w * 0.5, y - w * 0.2);
      g.quadraticCurveTo(x - w * 0.5, y + w * 0.35, x, y + w * 0.62);
      g.quadraticCurveTo(x + w * 0.5, y + w * 0.35, x + w * 0.5, y - w * 0.2);
      g.closePath();
      g.fill();
      g.strokeStyle = mix(b, '#000000', 0.4);
      g.lineWidth = 2;
      g.stroke();
    }
  },
  snake: ({ g, a, b, c }) => {
    fill(g, a);
    // Rautenbänder mit hellem Rand, dazwischen Schuppen
    for (let k = 0; k < 2; k++) for (let i = -1; i <= 4; i++) {
      const x = i * 128 + 64 + (k ? 64 : 0);
      const y = k * 256 + 128;
      for (const [s, col] of [[1, c], [0.84, b], [0.5, mix(a, b, 0.4)]] as const) {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(x - 62 * s, y);
        g.lineTo(x, y - 104 * s);
        g.lineTo(x + 62 * s, y);
        g.lineTo(x, y + 104 * s);
        g.fill();
      }
    }
    g.strokeStyle = 'rgba(0,0,0,0.33)';
    g.lineWidth = 1.6;
    for (let k = 0; k <= 32; k++) for (let i = 0; i <= 32; i++) {
      const x = i * 16 + (k % 2 ? 8 : 0);
      const y = k * 16;
      polyline(g, [[x - 8, y], [x, y - 9], [x + 8, y], [x, y + 9], [x - 8, y]]);
    }
  },
  marble: ({ g, r, a, b, c }) => {
    const n = fractal(r, 3, 5);
    const m = fractal(r, 4, 4);
    const [p, q, k] = [rgb(a), rgb(b), rgb(c)];
    pixels(g, (x, y) => {
      const v = 1 - Math.abs(n(x, y) - 0.5) * 2;
      const gold = 1 - Math.abs(m(x, y) - 0.5) * 2;
      const base = lerp3(p, q, Math.min(1, v ** 14 * 0.9 + (1 - v) * 0.18));
      return gold > 0.965 ? lerp3(base, k, Math.min(1, (gold - 0.965) * 60)) : base;
    });
  },
  topo: ({ g, r, a, b, c }) => {
    const n = fractal(r, 3, 3);
    const [p, q, k] = [rgb(a), rgb(b), rgb(c)];
    pixels(g, (x, y) => {
      const v = n(x, y) * 16;
      const f = v - Math.floor(v);
      const base = lerp3(p, k, (Math.floor(v) % 6) / 6);
      const major = Math.floor(v) % 4 === 0;
      const line = Math.min(1, Math.max(0, 1 - Math.min(f, 1 - f) * (major ? 7 : 13)));
      return lerp3(base, q, line * (major ? 1 : 0.7));
    });
  },
  fade: ({ g, r, a, b, c }) => {
    const n = fractal(r, 2, 2);
    const [p, q, k] = [rgb(a), rgb(b), rgb(c)];
    pixels(g, (x, y) => {
      const t = 0.5 - 0.5 * Math.cos(((x + n(x, y) * 60) / S) * Math.PI * 2);
      return t < 0.5 ? lerp3(p, q, t * 2) : lerp3(q, k, t * 2 - 1);
    });
  },
  splatter: ({ g, r, a, b, c }) => {
    fill(g, a);
    const cols = [b, c, mix(b, c, 0.5), mix(b, '#ffffff', 0.25), '#141516'];
    for (let i = 0; i < 30; i++) {
      const x = r() * S;
      const y = r() * S;
      const z = 14 + r() * 40;
      const seed = r() * 1e9;
      const col = cols[i % cols.length];
      tiled(g, x, y, z * 3.2, (q) => {
        const k = random(seed);
        q.fillStyle = col;
        blob(q, k, z, 1, 14, 0.5);
        for (let d = 0; d < 13; d++) {
          const t = k() * Math.PI * 2;
          const dist = z * (1 + k() * 1.9);
          const s = 1.5 + k() * z * 0.16;
          q.beginPath();
          q.ellipse(Math.cos(t) * dist, Math.sin(t) * dist, s * (1 + k() * 1.6), s, t, 0, Math.PI * 2);
          q.fill();
        }
        if (k() < 0.5) q.fillRect(-2.5, 0, 5, z * (1.3 + k() * 1.6));
      });
    }
  },
  comic: ({ g, a, b, c }) => {
    fill(g, a);
    g.fillStyle = mix(a, c, 0.55);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      g.beginPath();
      g.arc(x * 16 + (y % 2 ? 8 : 0), y * 16, 1.5 + (y / 32) * 5.5, 0, Math.PI * 2);
      g.fill();
    }
    const star = (x: number, y: number, s: number, n: number, txt: string) => tiled(g, x, y, s * 1.4, (q) => {
      for (const [k, col] of [[1.16, b], [1, '#ffffff'], [0.78, c]] as const) {
        q.fillStyle = col;
        q.beginPath();
        for (let i = 0; i < n * 2; i++) {
          const t = (i / (n * 2)) * Math.PI * 2;
          const d = s * k * (i % 2 ? 0.62 : 1);
          if (i) q.lineTo(Math.cos(t) * d, Math.sin(t) * d * 0.78);
          else q.moveTo(d, 0);
        }
        q.fill();
      }
      q.font = `900 ${Math.round(s * 0.5)}px Impact, sans-serif`;
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.rotate(-0.14);
      q.lineWidth = s * 0.1;
      q.strokeStyle = b;
      q.strokeText(txt, 0, 0);
      q.fillStyle = '#ffffff';
      q.fillText(txt, 0, 0);
    });
    star(140, 130, 104, 11, 'RUMS');
    star(384, 372, 120, 12, 'KRACH');
    star(400, 110, 66, 9, 'PENG');
    star(110, 384, 74, 10, 'ZACK');
  },
  neon: (p) => {
    const { g, r, a, b, c } = p;
    fill(g, a);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = mix(a, '#000000', 0.45);
      const w = 22 + r() * 34;
      const h = 60 + r() * 190;
      g.fillRect((i / 26) * S, S - h, w, h);
    }
    for (const t of [g, p.e()]) {
      const k = random(77);
      for (let i = 0; i < 17; i++) {
        t.strokeStyle = i % 3 === 0 ? c : b;
        t.lineWidth = i % 4 === 0 ? 7 : 3;
        const y = k() * S;
        const x = k() * S;
        const len = 60 + k() * 190;
        tiled(t, x, y, len, (q) => polyline(q, i % 5 === 0 ? [[0, 0], [len * 0.4, 0], [len * 0.55, -34], [len, -34]] : [[0, 0], [len, 0]]));
      }
      for (let i = 0; i < 60; i++) {
        t.fillStyle = i % 2 ? b : c;
        t.fillRect(Math.floor(k() * 64) * 8, S - Math.floor(k() * 20) * 9 - 12, 4, 5);
      }
    }
  },
  circuit: (p) => {
    const { g, a, b, c } = p;
    fill(g, a);
    const draw = (t: Ctx, col: string, w: number) => {
      const k = random(5);
      t.strokeStyle = col;
      t.fillStyle = col;
      t.lineWidth = w;
      for (let i = 0; i < 40; i++) {
        const x = Math.floor(k() * 32) * 16;
        const y = Math.floor(k() * 32) * 16;
        const l1 = (2 + Math.floor(k() * 7)) * 16;
        const l2 = (1 + Math.floor(k() * 3)) * 16 * (k() < 0.5 ? -1 : 1);
        const l3 = (1 + Math.floor(k() * 5)) * 16;
        tiled(t, x, y, 260, (q) => {
          polyline(q, [[0, 0], [l1, 0], [l1 + Math.abs(l2), l2], [l1 + Math.abs(l2) + l3, l2]]);
          for (const [px, py] of [[0, 0], [l1 + Math.abs(l2) + l3, l2]]) {
            q.beginPath();
            q.arc(px, py, w * 1.7, 0, Math.PI * 2);
            q.fill();
          }
        });
      }
    };
    draw(g, b, 9);
    draw(g, c, 3);
    draw(p.e(), mix(c, '#000000', 0.25), 3);
    g.fillStyle = '#0a0c0b';
    for (const [x, y, w, h] of [[70, 90, 84, 60], [330, 60, 60, 60], [240, 330, 110, 70], [60, 370, 50, 80]]) {
      g.fillRect(x, y, w, h);
      g.fillStyle = '#b9bec2';
      for (let i = 4; i < w - 4; i += 11) {
        g.fillRect(x + i, y - 6, 5, 6);
        g.fillRect(x + i, y + h, 5, 6);
      }
      g.fillStyle = '#0a0c0b';
    }
  },
  lava: (p) => {
    const { g, r, a, b, c } = p;
    const n = fractal(r, 5, 4);
    const [s, q, k] = [rgb(a), rgb(b), rgb(c)];
    const heat = (x: number, y: number) => Math.max(0, 1 - Math.abs(n(x, y) - 0.5) * 19);
    pixels(g, (x, y) => {
      const h = heat(x, y);
      const rock = lerp3(s, [s[0] * 1.9, s[1] * 1.9, s[2] * 1.9], n(y, x));
      return h > 0.55 ? lerp3(q, k, (h - 0.55) / 0.45) : lerp3(rock, q, h / 0.55);
    });
    pixels(p.e(), (x, y) => {
      const h = heat(x, y);
      return h > 0.5 ? lerp3(q, k, (h - 0.5) * 2) : [q[0] * h * 1.4, q[1] * h * h, q[2] * h * h];
    });
  },
  galaxy: (p) => {
    const { g, r, a, b, c } = p;
    const n = fractal(r, 3, 5);
    const m = fractal(r, 2, 4);
    const [s, q, k] = [rgb(a), rgb(b), rgb(c)];
    const cloud = (x: number, y: number) => lerp3(lerp3(s, q, Math.max(0, (n(x, y) - 0.42) * 3.2)), k, Math.max(0, (m(x, y) - 0.56) * 4));
    pixels(g, cloud);
    pixels(p.e(), (x, y) => cloud(x, y).map((v, i) => Math.max(0, v - s[i]) * 0.55) as [number, number, number]);
    for (const t of [g, p.e()]) {
      const z = random(9);
      for (let i = 0; i < 260; i++) {
        t.fillStyle = z() < 0.75 ? '#ffffff' : c;
        t.globalAlpha = 0.4 + z() * 0.6;
        const w = z() < 0.93 ? 1 + z() * 1.6 : 3.4;
        t.fillRect(z() * S, z() * S, w, w);
      }
      t.globalAlpha = 1;
    }
  },
  ice: ({ g, r, a, b, c }) => {
    const n = fractal(r, 4, 4);
    const [p, q, k] = [rgb(a), rgb(b), rgb(c)];
    pixels(g, (x, y) => {
      const v = n(x, y);
      return v < 0.5 ? lerp3(q, p, v * 2) : lerp3(p, k, (v - 0.5) * 1.6);
    });
    g.strokeStyle = c;
    for (let i = 0; i < 13; i++) {
      const x = r() * S;
      const y = r() * S;
      const seed = r() * 1e9;
      const t = r() * 7;
      g.globalAlpha = 0.85;
      tiled(g, x, y, 210, (z) => crack(z, random(seed), 190, t, 4));
    }
    g.globalAlpha = 1;
  },
  koi: ({ g, r, a, b, c }) => {
    fill(g, a);
    g.strokeStyle = mix(a, '#ffffff', 0.22);
    g.lineWidth = 2.5;
    for (let i = 0; i < 9; i++) {
      const x = r() * S;
      const y = r() * S;
      for (let k = 1; k < 5; k++) tiled(g, x, y, k * 15, (q) => {
        q.beginPath();
        q.ellipse(0, 0, k * 14, k * 8, 0, 0, Math.PI * 2);
        q.stroke();
      });
    }
    for (let i = 0; i < 8; i++) {
      const x = ((i * 0.618) % 1) * S;
      const y = ((i + 0.5) / 8) * S;
      const turn = r() * Math.PI * 2;
      const l = 62 + r() * 24;
      const seed = r() * 1e9;
      const [body, spots] = i % 3 === 0 ? [b, c] : [c, b];
      tiled(g, x, y, l * 1.3, (q) => {
        const k = random(seed);
        q.rotate(turn);
        q.fillStyle = body;
        q.beginPath();
        q.moveTo(l * 0.6, 0);
        q.bezierCurveTo(l * 0.4, -l * 0.26, -l * 0.2, -l * 0.22, -l * 0.5, -l * 0.03);
        q.lineTo(-l * 0.86, -l * 0.24);
        q.lineTo(-l * 0.74, 0);
        q.lineTo(-l * 0.86, l * 0.24);
        q.lineTo(-l * 0.5, l * 0.03);
        q.bezierCurveTo(-l * 0.2, l * 0.22, l * 0.4, l * 0.26, l * 0.6, 0);
        q.fill();
        q.beginPath();
        q.moveTo(l * 0.2, -l * 0.17);
        q.lineTo(-l * 0.02, -l * 0.42);
        q.lineTo(-l * 0.06, -l * 0.15);
        q.moveTo(l * 0.2, l * 0.17);
        q.lineTo(-l * 0.02, l * 0.42);
        q.lineTo(-l * 0.06, l * 0.15);
        q.fill();
        q.fillStyle = spots;
        for (let s = 0; s < 4; s++) {
          q.save();
          q.translate(l * (0.32 - s * 0.22), (k() - 0.5) * l * 0.16);
          blob(q, k, l * (0.08 + k() * 0.07), 1.3, 8, 0.4);
          q.restore();
        }
        q.fillStyle = '#101214';
        q.fillRect(l * 0.42, -l * 0.1, 3.5, 3.5);
        q.fillRect(l * 0.42, l * 0.07, 3.5, 3.5);
      });
    }
  },
};

const FINISH: Partial<Record<SkinPattern, [roughness: number, metalness: number, glow?: number]>> = {
  plain: [0.44, 0.62], brushed: [0.3, 0.62], damascus: [0.32, 0.6], fade: [0.24, 0.6], facets: [0.2, 0.6], scales: [0.32, 0.5], ice: [0.16, 0.35],
  carbon: [0.26, 0.2], marble: [0.22, 0.12], koi: [0.26, 0.12], comic: [0.34, 0.1], hex: [0.34, 0.4], rust: [0.82, 0.3], wood: [0.42, 0.04], snake: [0.5, 0.08],
  glow: [0.38, 0.5, 1.5], neon: [0.34, 0.4, 1.7], circuit: [0.4, 0.35, 1.1], lava: [0.6, 0.2, 1.7], galaxy: [0.26, 0.4, 0.8],
};

const cache = new Map<string, SkinSurface>();

function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const canvas = (): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  return c;
};

/** Oberfläche einer Tarnung. Ohne Browser (Tests) gibt es nur die Materialwerte. */
export function skinSurface(skin: SkinDef): SkinSurface {
  const known = cache.get(skin.id);
  if (known) return known;
  const [roughness, metalness, glow = 0] = FINISH[skin.pattern] ?? [0.58, 0.18];
  const out: SkinSurface = { map: null, emissive: null, roughness, metalness, glow };
  const paint = PAINT[skin.pattern];
  if (paint && typeof document !== 'undefined') {
    const base = canvas();
    let light: HTMLCanvasElement | null = null;
    paint({
      g: base.getContext('2d', { willReadFrequently: true })!,
      e: () => {
        if (!light) {
          light = canvas();
          fill(light.getContext('2d')!, '#000000');
        }
        return light.getContext('2d')!;
      },
      r: random([...skin.id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)),
      a: css(skin.colors[0]), b: css(skin.colors[1]), c: css(skin.colors[2]),
    });
    out.map = texture(base);
    if (light) out.emissive = texture(light);
  }
  cache.set(skin.id, out);
  return out;
}

/** Kleine Vorschau einer Tarnung für Listen (Daten-URL, zwischengespeichert). */
const swatches = new Map<string, string>();
export function skinSwatch(skin: SkinDef): string {
  let url = swatches.get(skin.id);
  if (!url) {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 60;
    const g = c.getContext('2d')!;
    const map = skinSurface(skin).map;
    if (map) g.drawImage(map.image as HTMLCanvasElement, 0, 0, 300, 188, 0, 0, 96, 60);
    else {
      skin.colors.forEach((col, i) => {
        g.fillStyle = css(col);
        g.fillRect([0, 56, 80][i], 0, [56, 24, 16][i], 60);
      });
    }
    url = c.toDataURL('image/png');
    swatches.set(skin.id, url);
  }
  return url;
}
