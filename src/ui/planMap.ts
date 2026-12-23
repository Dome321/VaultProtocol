import type { MissionDefinition } from '../core/mission';
import { PLAN_COLORS, type MissionPlan, type PlanMark, type PlanSymbol } from '../core/planboard';

/** Grundriss samt Planung auf einer 2D-Fläche: Planungstafel, Karte im Einsatz und Bild auf der Tafel im Hauptquartier. */

/** Umriss- und Füllform je Symbol auf 24 × 24. */
const ICONS: Record<Exclude<PlanSymbol, 'p1' | 'p2' | 'p3' | 'p4'>, readonly [stroke: string, fill: string]> = {
  warten: ['', 'M6 4h4.5v16H6zM13.5 4H18v16h-4.5z'],
  spaehen: ['M2 12C6 5 18 5 22 12C18 19 6 19 2 12Z', 'M12 8.6a3.4 3.4 0 1 0 .01 0z'],
  leise: ['', 'M7.4 2.5c3 0 3.6 4.2 2.5 8.2H5.6C4.5 6.700 4.400 2.500 7.400 2.500zM5.700 12.500h4V15c0 2.200-4 2.200-4 0zM16.600 7.500c3 0 3.600 4.200 2.500 8.200h-4.300c-1.100-4-1.200-8.200 1.800-8.200zM14.900 17.500h4V20c0 2.200-4 2.200-4 0z'],
  laut: ['', 'M12 1l2.600 6.200L21 5l-2.600 6 5.600 2.500-6 1.700.800 6.300-5-3.700L9.500 23l-.700-6L2 17.200l4-4.700L1 8l6.400.300z'],
  treffpunkt: ['M6 22V3', 'M6 3h14l-4.500 5L20 13H6z'],
  flucht: ['M11 3H3v18h8M9 12h11M15 6l6 6-6 6', ''],
  deckung: ['', 'M12 2l8.500 3v6.500c0 5-3.500 8.500-8.500 10.500-5-2-8.500-5.500-8.500-10.500V5z'],
  wache: ['M3 3l18 18', 'M12 2.500a4 4 0 1 0 .010 0zM4 21c0-6 3.500-8.500 8-8.500s8 2.500 8 8.500z'],
  geisel: ['M4 3v6l5 3.500h6L20 9V3M9 12.500V22M15 12.500V22', 'M12 3a3.200 3.200 0 1 0 .010 0z'],
  kamera: ['', 'M2 6.500h13.500v10H2zM17 10.500l5.500-3.500v9.500L17 13z'],
  knacken: ['M7.500 12a4.600 4.600 0 1 0 .010 0zM11 13.500L20.500 4M15.500 9l3.200 3.200M18.500 6l2.700 2.700', ''],
  hacken: ['M2.500 4h19v13h-19zM8 21h8M7 7.500l3 3-3 3M12.500 13.500H17', ''],
  bohrer: ['M16 9.500h7', 'M2.500 5.500H12v8H2.500zM5 13.500h4.500V22H5zM12 7.500h4v4h-4z'],
  beute: ['M8.500 9V4.500h7V9', 'M4.500 8.500h15L22 21.500H2z'],
  ablenken: ['M16.500 8.500c2 2 2 5 0 7M19.500 5c4 4 4 10 0 14', 'M2.500 9v6H7l6 5V4L7 9z'],
  gefahr: ['M12 9v5.500', 'M12 1.500L23.500 21.500H.500zM10.700 16.500h2.600v2.600h-2.600z'],
};
const cache = new Map<string, Path2D>();
const path = (d: string): Path2D => {
  let p = cache.get(d);
  if (!p) cache.set(d, (p = new Path2D(d)));
  return p;
};

/** Quadratisches Schild mit Symbol; Mitte bei x, y. */
export function drawSign(g: CanvasRenderingContext2D, symbol: PlanSymbol, x: number, y: number, size: number, color: string): void {
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.fillStyle = '#141516';
  g.fillRect(-size * 0.07, -size * 0.07, size * 1.14, size * 1.14);
  g.fillStyle = color;
  g.fillRect(0, 0, size, size);
  g.fillStyle = g.strokeStyle = '#141516';
  if (/^p[1-4]$/.test(symbol)) {
    g.font = `800 ${size * 0.86}px 'Barlow Condensed', sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(symbol[1], size / 2, size * 0.55);
  } else {
    const [stroke, fill] = ICONS[symbol as keyof typeof ICONS];
    g.translate(size * 0.12, size * 0.12);
    g.scale((size * 0.76) / 24, (size * 0.76) / 24);
    g.lineWidth = 2.6;
    if (fill) g.fill(path(fill), 'evenodd');
    if (symbol === 'wache') {
      g.strokeStyle = color;
      g.lineWidth = 6;
      g.stroke(path(stroke));
      g.strokeStyle = '#141516';
      g.lineWidth = 2.6;
    } else if (symbol === 'gefahr') g.strokeStyle = color;
    if (stroke) g.stroke(path(stroke));
  }
  g.restore();
}

export interface MapBounds {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Ausschnitt: Weltpunkt (cx, cz) in der Bildmitte, `scale` Pixel je Meter. */
export interface MapView {
  cx: number;
  cz: number;
  scale: number;
}

export function missionBounds(m: MissionDefinition): MapBounds {
  const solid = m.blocks.filter((b) => b.kind !== 'floor' && b.kind !== 'prop' && b.look !== 'open' && !b.spawnOn && b.size.y > 1);
  const walls = solid.flatMap((b) => [[b.pos.x - b.size.x / 2, b.pos.z - b.size.z / 2], [b.pos.x + b.size.x / 2, b.pos.z + b.size.z / 2]]);
  const ends = [[m.playerStart.x, m.playerStart.z], [m.extraction.pos.x, m.extraction.pos.z]];
  const around = (pts: number[][], edge: number): MapBounds => {
    const [xs, zs] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
    return { x0: Math.min(...xs) - edge, x1: Math.max(...xs) + edge, z0: Math.min(...zs) - edge, z1: Math.max(...zs) + edge };
  };
  const all = around([...walls, ...ends], 1.5);
  if (all.z1 - all.z0 < 70 && all.x1 - all.x0 < 70) return all;
  // Lange Straße: nur so weit, wie etwas passiert
  const used = around([...ends, ...m.interactables.map((i) => [i.pos.x, i.pos.z]), ...m.guards.map((g) => [g.pos.x, g.pos.z])], 6);
  return { x0: Math.max(all.x0, used.x0), x1: Math.min(all.x1, used.x1), z0: Math.max(all.z0, used.z0), z1: Math.min(all.z1, used.z1) };
}

export const fitView = (b: MapBounds, w: number, h: number): MapView => ({
  cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, scale: Math.min(w / (b.x1 - b.x0), h / (b.z1 - b.z0)),
});

export interface MapLayers {
  guards: boolean;
  cameras: boolean;
  targets: boolean;
}

export interface MapPlace {
  label: string;
  x: number;
  z: number;
  /** Einer von mehreren möglichen Fundorten. */
  maybe: boolean;
  goal: boolean;
}

/** Orte zum Benutzen; wechselnde Fundorte erscheinen an allen möglichen Stellen. */
export function missionPlaces(m: MissionDefinition): MapPlace[] {
  return m.interactables.filter((i) => !i.appearsOn).flatMap((i) => [i.pos, ...(i.altPositions ?? [])].map((p) => ({
    label: i.label, x: p.x, z: p.z, maybe: !!i.altPositions?.length, goal: !!(i.effect.completes || i.effect.loot || i.effect.spawnLoot),
  })));
}

const text = (g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center'): void => {
  g.font = `700 ${size}px 'Barlow Condensed', sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.lineJoin = 'miter';
  g.miterLimit = 2;
  g.strokeStyle = '#141516';
  g.lineWidth = size * 0.28;
  g.strokeText(s, x, y);
  g.fillStyle = color;
  g.fillText(s, x, y);
};

/** Festen Teil zeichnen: Boden, Wände, Türen, Wachen, Kameras, Orte. */
export function drawMission(g: CanvasRenderingContext2D, m: MissionDefinition, v: MapView, w: number, h: number, layers: MapLayers, u: number): void {
  const X = (x: number) => (x - v.cx) * v.scale + w / 2;
  const Y = (z: number) => (z - v.cz) * v.scale + h / 2;
  g.fillStyle = '#1b1d1f';
  g.fillRect(0, 0, w, h);
  const rect = (b: MissionDefinition['blocks'][number]) => g.fillRect(X(b.pos.x - b.size.x / 2), Y(b.pos.z - b.size.z / 2), Math.max(1, b.size.x * v.scale), Math.max(1, b.size.z * v.scale));
  g.fillStyle = '#2b2e31';
  for (const b of m.blocks) if (b.kind === 'floor' && b.pos.y < 1) rect(b);
  // Raster alle fünf Meter
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  g.lineWidth = 1;
  g.beginPath();
  for (let x = Math.ceil((v.cx - w / 2 / v.scale) / 5) * 5; X(x) < w; x += 5) g.moveTo(X(x), 0), g.lineTo(X(x), h);
  for (let z = Math.ceil((v.cz - h / 2 / v.scale) / 5) * 5; Y(z) < h; z += 5) g.moveTo(0, Y(z)), g.lineTo(w, Y(z));
  g.stroke();
  for (const b of m.blocks) {
    if (b.spawnOn || b.kind === 'floor' || b.pos.y - b.size.y / 2 > 2) continue;
    if (b.kind === 'prop') g.fillStyle = '#44494e';
    else if (b.look === 'open') continue;
    else if (b.look === 'glass') g.fillStyle = '#5fa8cf';
    else if (b.kind === 'wall') g.fillStyle = b.size.y > 1 ? '#c9ccd0' : '#5a5d61';
    else g.fillStyle = b.kind === 'vaultDoor' ? '#ffd400' : '#a8742f';
    rect(b);
  }
  if (layers.guards) {
    g.strokeStyle = g.fillStyle = '#e5341d';
    for (const gd of m.guards) {
      if (gd.spawnOn) continue;
      g.lineWidth = u * 2;
      g.setLineDash([u * 7, u * 5]);
      g.beginPath();
      [...gd.waypoints, gd.waypoints[0]].filter(Boolean).forEach((p, i) => (i ? g.lineTo(X(p.x), Y(p.z)) : g.moveTo(X(p.x), Y(p.z))));
      g.stroke();
      g.setLineDash([]);
      g.beginPath();
      g.arc(X(gd.pos.x), Y(gd.pos.z), u * 6, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (layers.cameras) {
    for (const c of m.cameras ?? []) {
      const [x, y] = [X(c.pos.x), Y(c.pos.z)];
      const reach = 6 * v.scale;
      g.fillStyle = 'rgba(255,212,0,0.16)';
      g.beginPath();
      g.moveTo(x, y);
      // yaw 0 = +z, also Bildschirm nach unten
      const mid = Math.PI / 2 - c.yaw;
      const half = 0.5 + c.sweep / 2;
      g.arc(x, y, reach, mid - half, mid + half);
      g.fill();
      g.fillStyle = '#ffd400';
      g.fillRect(x - u * 5, y - u * 5, u * 10, u * 10);
    }
  }
  if (layers.targets) {
    for (const p of missionPlaces(m)) {
      const [x, y] = [X(p.x), Y(p.z)];
      if (p.maybe) text(g, '?', x, y, u * 19, '#ffffff');
      else {
        g.save();
        g.translate(x, y);
        g.rotate(Math.PI / 4);
        g.fillStyle = '#141516';
        g.fillRect(-u * 6, -u * 6, u * 12, u * 12);
        g.fillStyle = p.goal ? '#ffffff' : '#8d9298';
        g.fillRect(-u * 4, -u * 4, u * 8, u * 8);
        g.restore();
      }
    }
  }
  g.strokeStyle = '#7fd18b';
  g.lineWidth = u * 2.5;
  g.beginPath();
  g.arc(X(m.extraction.pos.x), Y(m.extraction.pos.z), Math.max(u * 9, m.extraction.radius * v.scale), 0, Math.PI * 2);
  g.stroke();
  text(g, 'Flucht', X(m.extraction.pos.x), Y(m.extraction.pos.z), u * 15, '#7fd18b');
  if (Math.hypot(m.playerStart.x - m.extraction.pos.x, m.playerStart.z - m.extraction.pos.z) * v.scale > u * 40) text(g, 'Start', X(m.playerStart.x), Y(m.playerStart.z), u * 15, '#ffffff');
}

/** Größe der Schilder in Pixeln: wächst beim Heranzoomen etwas mit. */
export const signSize = (v: MapView, u: number): number => Math.min(u * 40, Math.max(u * 22, v.scale * 1.3));

export function drawMarks(g: CanvasRenderingContext2D, marks: readonly PlanMark[], v: MapView, w: number, h: number, u: number, hot?: string | null): void {
  const X = (x: number) => (x - v.cx) * v.scale + w / 2;
  const Y = (z: number) => (z - v.cz) * v.scale + h / 2;
  g.lineCap = g.lineJoin = 'round';
  for (const m of marks) {
    if (m.kind !== 'stroke') continue;
    const n = m.pts.length;
    g.beginPath();
    for (let i = 0; i < n; i += 2) g.lineTo(X(m.pts[i]), Y(m.pts[i + 1]));
    if (m.arrow) {
      // Spitze an der Richtung der letzten paar Pixel ausrichten, nicht am letzten Zittern
      const [ex, ey] = [X(m.pts[n - 2]), Y(m.pts[n - 1])];
      let i = n - 4;
      while (i > 0 && Math.hypot(ex - X(m.pts[i]), ey - Y(m.pts[i + 1])) < u * 16) i -= 2;
      const a = Math.atan2(ey - Y(m.pts[i + 1]), ex - X(m.pts[i]));
      for (const s of [-1, 1]) {
        g.moveTo(ex, ey);
        g.lineTo(ex - Math.cos(a + s * 0.5) * u * 17, ey - Math.sin(a + s * 0.5) * u * 17);
      }
    }
    g.strokeStyle = '#141516';
    g.lineWidth = u * 7.5;
    g.stroke();
    g.strokeStyle = PLAN_COLORS[m.color];
    g.lineWidth = u * (hot === m.id ? 6 : 4);
    g.stroke();
  }
  g.lineCap = 'butt';
  const size = signSize(v, u);
  for (const m of marks) {
    if (m.kind === 'sign') drawSign(g, m.symbol, X(m.x), Y(m.z), size * (hot === m.id ? 1.15 : 1), PLAN_COLORS[m.color]);
    if (m.kind === 'text') text(g, m.text, X(m.x), Y(m.z), u * (hot === m.id ? 23 : 21), PLAN_COLORS[m.color]);
  }
}

/** Ganzer Plan in ein Bild, z. B. für die Tafel im Hauptquartier. */
export function paintPlan(c: HTMLCanvasElement, m: MissionDefinition, plan: MissionPlan, layers: MapLayers): void {
  const g = c.getContext('2d')!;
  const v = fitView(missionBounds(m), c.width, c.height);
  const u = c.height / 620;
  drawMission(g, m, v, c.width, c.height, layers, u);
  drawMarks(g, plan.marks, v, c.width, c.height, u);
}
