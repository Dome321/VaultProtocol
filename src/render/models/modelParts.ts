/** Bausteine der Möbelmodelle: Quader mit Farbe, optional um x und y gedreht. */
export type Part = [x: number, y: number, z: number, w: number, h: number, d: number, color: string, rx?: number, ry?: number];
export interface Model {
  solid: Part[];
  glow?: Part[];
  glass?: Part[];
  /** Beschriftete Flächen: Text, Mitte, Breite × Höhe, Schrift, Grund. */
  signs?: [text: string, x: number, y: number, z: number, w: number, h: number, fg: string, bg: string, ry?: number][];
}

export type Build = (w: number, h: number, d: number, seed: number, text: string) => Model;

/** Reproduzierbarer Zufall, damit jedes Regal gleich, aber bunt aussieht. */
export function dice(seed: number): () => number {
  let s = (seed * 7919 + 13) % 2147483647;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Breite in etwa gleich große Felder teilen: [Mitte, Breite]. */
export function evenly(w: number, step: number): [number, number][] {
  const n = Math.max(1, Math.round(w / step));
  return Array.from({ length: n }, (_, i) => [-w / 2 + ((i + 0.5) * w) / n, w / n]);
}

/** Abstand, um den die kleinere von zwei deckungsgleichen Flächen vorsteht. */
const LIFT = 0.0025;

/**
 * Liegen zwei Quaderflächen in derselben Ebene übereinander, streiten sich beide um dieselbe Tiefe und flackern.
 * Hier wächst die jeweils kleinere Fläche um wenige Millimeter nach außen. Gedrehte Teile bleiben unberührt.
 */
export function separateFaces(parts: readonly Part[]): Part[] {
  const out = parts.map((p) => [...p] as Part);
  for (const axis of [0, 1, 2] as const) for (const side of [-1, 1] as const) {
    const [u, v] = [0, 1, 2].filter((k) => k !== axis) as [0 | 1 | 2, 0 | 1 | 2];
    const at = (p: Part): number => p[axis] + (side * p[(axis + 3) as 3 | 4 | 5]) / 2;
    const size = (p: Part, k: 0 | 1 | 2): number => p[(k + 3) as 3 | 4 | 5];
    const faces = parts.map((p, i) => ({ i, p, at: at(p), area: size(p, u) * size(p, v), lift: 0 })).filter((f) => !f.p[7] && !f.p[8]);
    faces.sort((a, b) => a.at - b.at);
    for (let from = 0; from < faces.length;) {
      let to = from + 1;
      while (to < faces.length && faces[to].at - faces[to - 1].at < 0.0012) to++;
      const plane = faces.slice(from, to).sort((a, b) => b.area - a.area);
      for (let j = 1; j < plane.length; j++) {
        const f = plane[j];
        let lift = 0;
        for (let k = 0; k < j; k++) {
          const o = plane[k];
          if (o.p[6] === f.p[6]) continue;
          if (Math.abs(o.p[u] - f.p[u]) >= (size(o.p, u) + size(f.p, u)) / 2 - 0.002 || Math.abs(o.p[v] - f.p[v]) >= (size(o.p, v) + size(f.p, v)) / 2 - 0.002) continue;
          lift = Math.max(lift, o.lift + LIFT);
        }
        if (!lift) continue;
        f.lift = lift;
        out[f.i][axis] += (side * lift) / 2;
        (out[f.i] as number[])[axis + 3] += lift;
      }
      from = to;
    }
  }
  return out;
}
