/**
 * Planungstafel: reiner Zustand und Änderungen (`PlanOp`). Solo wirkt eine Änderung sofort,
 * im Koop wendet sie der Server an und schickt sie allen weiter. Alles kommt von fremden Rechnern und wird geprüft.
 */

export const PLAN_SYMBOLS = [
  ['warten', 'Hier warten'], ['spaehen', 'Ausspähen'], ['leise', 'Leise durch'], ['laut', 'Laut rein'],
  ['treffpunkt', 'Treffpunkt'], ['flucht', 'Flucht'], ['deckung', 'Deckung'], ['wache', 'Ausschalten'],
  ['geisel', 'Geisel nehmen'], ['kamera', 'Kamera'], ['knacken', 'Schloss knacken'], ['hacken', 'Hacken'],
  ['bohrer', 'Bohrer ansetzen'], ['beute', 'Beute'], ['ablenken', 'Ablenken'], ['gefahr', 'Vorsicht'],
  ['p1', 'Spieler 1'], ['p2', 'Spieler 2'], ['p3', 'Spieler 3'], ['p4', 'Spieler 4'],
] as const;
export type PlanSymbol = (typeof PLAN_SYMBOLS)[number][0];
export const symbolLabel = (s: PlanSymbol): string => PLAN_SYMBOLS.find(([id]) => id === s)![1];

export const PLAN_APPROACHES = [
  ['leise', 'Leise', 'Niemand merkt etwas. Kameras umgehen, Wachen einzeln ausschalten.'],
  ['getarnt', 'Getarnt', 'Als Gäste rein, erst im Personalbereich loslegen.'],
  ['gemischt', 'Erst leise', 'Leise anfangen. Geht etwas schief, ziehen alle die Waffen.'],
  ['laut', 'Laut', 'Vordertür, Geiseln, Bohrer, raus.'],
] as const;
export type PlanApproach = (typeof PLAN_APPROACHES)[number][0];

export const PLAN_ROLES = [
  ['frei', 'Noch offen'], ['spaeher', 'Späher'], ['techniker', 'Technik'], ['traeger', 'Beute tragen'], ['aufpasser', 'Geiseln bewachen'], ['schuetze', 'Rücken freihalten'],
] as const;
export type PlanRole = (typeof PLAN_ROLES)[number][0];

/** Farben zum Zeichnen; die ersten vier sind die Spielerfarben. */
export const PLAN_COLORS = ['#d9a441', '#4fa3d9', '#7fd18b', '#d96b6b', '#ffffff', '#e5341d'] as const;

export interface PlanStroke {
  id: string;
  kind: 'stroke';
  color: number;
  arrow: boolean;
  /** x und z abwechselnd, in Metern. */
  pts: number[];
}
export interface PlanSign {
  id: string;
  kind: 'sign';
  color: number;
  symbol: PlanSymbol;
  x: number;
  z: number;
}
export interface PlanText {
  id: string;
  kind: 'text';
  color: number;
  text: string;
  x: number;
  z: number;
}
export type PlanMark = PlanStroke | PlanSign | PlanText;

export interface PlanStep {
  id: string;
  text: string;
  /** Wer es macht: Platz 0 bis 3, null = alle. */
  who: number | null;
}
export interface PlanNote {
  name: string;
  /** Platz in der Crew (Farbe). */
  by: number;
  text: string;
}
export interface MissionPlan {
  approach: PlanApproach | null;
  roles: PlanRole[];
  steps: PlanStep[];
  /** Was gilt, wenn es schiefgeht. */
  fallback: string;
  marks: PlanMark[];
  notes: PlanNote[];
}
export interface PlanBoard {
  mission: string;
  plans: Record<string, MissionPlan>;
}

export type PlanOp =
  | { do: 'mission'; mission: string }
  /** Neu oder, mit bekannter id, ersetzt (so sieht man Striche beim Zeichnen wachsen). */
  | { do: 'mark'; mark: PlanMark }
  | { do: 'erase'; ids: string[] }
  | { do: 'clear' }
  | { do: 'approach'; approach: PlanApproach | null }
  | { do: 'role'; slot: number; role: PlanRole }
  | { do: 'step'; step: PlanStep }
  | { do: 'dropStep'; id: string }
  | { do: 'moveStep'; id: string; by: 1 | -1 }
  | { do: 'fallback'; text: string }
  | { do: 'note'; text: string }
  | { do: 'clearNotes' }
  /** Kurz auf eine Stelle zeigen; wird nicht gespeichert. */
  | { do: 'point'; x: number; z: number };

export const PLAN_LIMITS = { marks: 400, points: 600, steps: 14, notes: 60, text: 40, step: 70, note: 160, plans: 20 } as const;

export const emptyPlan = (): MissionPlan => ({ approach: null, roles: ['frei', 'frei', 'frei', 'frei'], steps: [], fallback: '', marks: [], notes: [] });
export const newBoard = (mission: string): PlanBoard => ({ mission, plans: {} });
export const planOf = (b: PlanBoard, mission = b.mission): MissionPlan => b.plans[mission] ?? emptyPlan();
export const planEmpty = (p: MissionPlan): boolean => !p.approach && !p.steps.length && !p.fallback && !p.marks.length && !p.notes.length && p.roles.every((r) => r === 'frei');

const known = <T extends string>(list: readonly (readonly [T, ...unknown[]])[], v: unknown): T | null => (list.some(([id]) => id === v) ? (v as T) : null);
const pos = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 500 ? Math.round(v * 100) / 100 : null);
// Steuerzeichen würden die Anzeige zerlegen
// eslint-disable-next-line no-control-regex
const line = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
const key = (v: unknown): string | null => (typeof v === 'string' && v !== '__proto__' && /^[\w-]{1,24}$/.test(v) ? v : null);
const slotNo = (v: unknown): number | null => (v === 0 || v === 1 || v === 2 || v === 3 ? v : null);

function cleanMark(raw: unknown): PlanMark | null {
  const m = (raw ?? {}) as Record<string, unknown>;
  const id = key(m.id);
  const color = typeof m.color === 'number' && PLAN_COLORS[m.color] ? m.color : 0;
  if (!id) return null;
  if (m.kind === 'stroke') {
    if (!Array.isArray(m.pts) || m.pts.length < 4) return null;
    const pts = m.pts.slice(0, PLAN_LIMITS.points).map(pos);
    if (pts.length % 2 || pts.some((p) => p === null)) return null;
    return { id, kind: 'stroke', color, arrow: m.arrow === true, pts: pts as number[] };
  }
  const [x, z] = [pos(m.x), pos(m.z)];
  if (x === null || z === null) return null;
  if (m.kind === 'sign') {
    const symbol = known(PLAN_SYMBOLS, m.symbol);
    return symbol && { id, kind: 'sign', color, symbol, x, z };
  }
  const text = line(m.text, PLAN_LIMITS.text);
  return m.kind === 'text' && text ? { id, kind: 'text', color, text, x, z } : null;
}

function cleanStep(raw: unknown): PlanStep | null {
  const s = (raw ?? {}) as Record<string, unknown>;
  const id = key(s.id);
  const text = line(s.text, PLAN_LIMITS.step);
  return id && text ? { id, text, who: slotNo(s.who) } : null;
}

/** Nur Bekanntes durchlassen; null = verwerfen. */
export function cleanOp(raw: unknown): PlanOp | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  switch (o.do) {
    case 'mission': {
      const mission = key(o.mission);
      return mission ? { do: 'mission', mission } : null;
    }
    case 'mark': {
      const mark = cleanMark(o.mark);
      return mark && { do: 'mark', mark };
    }
    case 'erase': {
      const ids = Array.isArray(o.ids) ? o.ids.slice(0, PLAN_LIMITS.marks).map(key).filter((i): i is string => i !== null) : [];
      return ids.length ? { do: 'erase', ids } : null;
    }
    case 'clear': case 'clearNotes': return { do: o.do };
    case 'approach': return { do: 'approach', approach: known(PLAN_APPROACHES, o.approach) };
    case 'role': {
      const slot = slotNo(o.slot);
      const role = known(PLAN_ROLES, o.role);
      return slot !== null && role ? { do: 'role', slot, role } : null;
    }
    case 'step': {
      const step = cleanStep(o.step);
      return step && { do: 'step', step };
    }
    case 'dropStep': {
      const id = key(o.id);
      return id ? { do: 'dropStep', id } : null;
    }
    case 'moveStep': {
      const id = key(o.id);
      return id && (o.by === 1 || o.by === -1) ? { do: 'moveStep', id, by: o.by } : null;
    }
    case 'fallback': return { do: 'fallback', text: line(o.text, PLAN_LIMITS.step) };
    case 'note': {
      const text = line(o.text, PLAN_LIMITS.note);
      return text ? { do: 'note', text } : null;
    }
    case 'point': {
      const [x, z] = [pos(o.x), pos(o.z)];
      return x !== null && z !== null ? { do: 'point', x, z } : null;
    }
    default: return null;
  }
}

/** Geprüfte Änderung eintragen. Zu viel wird stillschweigend nicht mehr angenommen. */
export function applyPlan(b: PlanBoard, op: PlanOp, author: { index: number; name: string }): void {
  if (op.do === 'point') return;
  if (op.do === 'mission') {
    b.mission = op.mission;
    return;
  }
  if (!Object.hasOwn(b.plans, b.mission)) {
    if (Object.keys(b.plans).length >= PLAN_LIMITS.plans) return;
    b.plans[b.mission] = emptyPlan();
  }
  const p = b.plans[b.mission];
  const put = <T extends { id: string }>(list: T[], x: T, max: number): void => {
    const i = list.findIndex((y) => y.id === x.id);
    if (i >= 0) list[i] = x;
    else if (list.length < max) list.push(x);
  };
  switch (op.do) {
    case 'mark': return put(p.marks, op.mark, PLAN_LIMITS.marks);
    case 'erase': p.marks = p.marks.filter((m) => !op.ids.includes(m.id)); return;
    case 'clear': p.marks = []; return;
    case 'approach': p.approach = op.approach; return;
    case 'role': p.roles[op.slot] = op.role; return;
    case 'step': return put(p.steps, op.step, PLAN_LIMITS.steps);
    case 'dropStep': p.steps = p.steps.filter((s) => s.id !== op.id); return;
    case 'moveStep': {
      const i = p.steps.findIndex((s) => s.id === op.id);
      const j = i + op.by;
      if (i >= 0 && p.steps[j]) [p.steps[i], p.steps[j]] = [p.steps[j], p.steps[i]];
      return;
    }
    case 'fallback': p.fallback = op.text; return;
    case 'note':
      p.notes.push({ name: line(author.name, 20) || `Spieler ${author.index + 1}`, by: author.index, text: op.text });
      if (p.notes.length > PLAN_LIMITS.notes) p.notes.shift();
      return;
    case 'clearNotes': p.notes = []; return;
  }
}

/** Gespeicherte oder empfangene Tafel prüfen. */
export function cleanBoard(raw: unknown, fallbackMission: string): PlanBoard {
  const r = (raw ?? {}) as { mission?: unknown; plans?: unknown };
  const board = newBoard(key(r.mission) ?? fallbackMission);
  const plans = typeof r.plans === 'object' && r.plans ? Object.entries(r.plans as Record<string, unknown>) : [];
  for (const [id, v] of plans.slice(0, PLAN_LIMITS.plans)) {
    if (!key(id)) continue;
    const x = (v ?? {}) as Record<string, unknown>;
    const list = <T>(a: unknown, max: number, f: (e: unknown) => T | null): T[] => (Array.isArray(a) ? a.slice(0, max).map(f).filter((e): e is T => e !== null) : []);
    const roles = Array.isArray(x.roles) ? x.roles : [];
    board.plans[id] = {
      approach: known(PLAN_APPROACHES, x.approach),
      roles: [0, 1, 2, 3].map((i) => known(PLAN_ROLES, roles[i]) ?? 'frei'),
      steps: list(x.steps, PLAN_LIMITS.steps, cleanStep),
      fallback: line(x.fallback, PLAN_LIMITS.step),
      marks: list(x.marks, PLAN_LIMITS.marks, cleanMark),
      notes: list(x.notes, PLAN_LIMITS.notes, (n) => {
        const o = (n ?? {}) as Record<string, unknown>;
        const text = line(o.text, PLAN_LIMITS.note);
        return text ? { name: line(o.name, 20) || 'Unbekannt', by: slotNo(o.by) ?? 0, text } : null;
      }),
    };
  }
  return board;
}

/** Punkte auf fast gerader Linie weglassen, damit Striche klein bleiben. */
export function thinPoints(pts: readonly number[], tolerance = 0.08): number[] {
  const n = pts.length / 2;
  if (n < 3) return [...pts];
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, az] = [pts[a * 2], pts[a * 2 + 1]];
    const [dx, dz] = [pts[b * 2] - ax, pts[b * 2 + 1] - az];
    const len = Math.hypot(dx, dz);
    let [far, at] = [tolerance, -1];
    for (let i = a + 1; i < b; i++) {
      const [px, pz] = [pts[i * 2] - ax, pts[i * 2 + 1] - az];
      const d = len < 1e-6 ? Math.hypot(px, pz) : Math.abs(px * dz - pz * dx) / len;
      if (d > far) [far, at] = [d, i];
    }
    if (at >= 0) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i >> 1]);
}

/** Abstand einer Markierung zu einem Punkt (Radierer). */
export function markDistance(m: PlanMark, x: number, z: number): number {
  if (m.kind !== 'stroke') return Math.hypot(m.x - x, m.z - z);
  let best = Infinity;
  for (let i = 0; i + 3 < m.pts.length; i += 2) {
    const [ax, az, bx, bz] = m.pts.slice(i, i + 4);
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}
