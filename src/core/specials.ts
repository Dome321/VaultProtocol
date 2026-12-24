import { ALL_HEISTS, heistById } from './campaign';
import { dateKey, isDateKey } from './daily';
import type { Difficulty } from './difficulty';
import type { Debrief } from './heist';
import { hashSeed, Rng } from './math';
import { MODES, TIME_LIMIT, type HeistMode } from './modes';
import type { WeaponId } from './weapons';

/**
 * Überfall des Tages und der Woche: Karte, Modus, Härte, Waffen und Ablauf stehen für alle gleich fest,
 * gespielt wird mit geliehener Ausrüstung ohne eigene Vorteile. Beliebig viele Versuche, die besten fünf zählen.
 */
export type SpecialKind = 'tag' | 'woche';

export interface Special {
  kind: SpecialKind;
  key: string;
  missionId: string;
  mode: HeistMode;
  difficulty: Difficulty;
  guns: WeaponId[];
  seed: number;
}

export interface SpecialRun { points: number; time: number; loot: number; ghost: boolean }
export interface SpecialBoard { key: string; runs: SpecialRun[]; /** Belohnung für diesen Zeitraum schon erhalten. */ paid: boolean }
export interface SpecialsState { tag: SpecialBoard; woche: SpecialBoard; /** Wie viele verschiedene geschafft wurden. */ days: number; weeks: number }

export const SPECIAL_LABEL: Record<SpecialKind, string> = { tag: 'Überfall des Tages', woche: 'Überfall der Woche' };
export const SPECIAL_REWARD: Record<SpecialKind, { cash: number; xp: number }> = { tag: { cash: 2500, xp: 100 }, woche: { cash: 9000, xp: 350 } };
const TOP = 5;
const GUNS: readonly WeaponId[] = ['bruno', 'kolibri', 'wespe', 'hammer', 'falke', 'm1911', 'deagle', 'uzi', 'mp5', 'spas12', 'ak47'];

/** Schlüssel des Zeitraums: der Tag oder der Montag der Woche. */
export function specialKey(kind: SpecialKind, now: Date): string {
  if (kind === 'tag') return dateKey(now);
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dateKey(d);
}

export function specialFor(kind: SpecialKind, key: string): Special {
  const seed = hashSeed(`${kind}:${key}`);
  const rng = new Rng(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rng.next() * list.length))];
  const mission = pick(ALL_HEISTS.filter((m) => m.playable && (kind === 'woche' ? m.cls === 'gross' : m.cls !== 'gross')));
  // Der Konvoi ist von sich aus laut und hat seine eigene Uhr
  const mode = mission.id === 'm02-konvoi' ? 'klassisch' : pick<HeistMode>(['klassisch', 'lautlos', 'zeit', 'sturm']);
  const difficulty = pick<Difficulty>(kind === 'woche' ? ['hard', 'pro'] : ['normal', 'normal', 'hard']);
  return { kind, key, missionId: mission.id, mode, difficulty, guns: ['k9', pick(GUNS)], seed };
}

/** Wertung: Beute, Tempo und Unauffälligkeit, höchstens etwa 2.700 Punkte. */
export function specialPoints(d: Pick<Debrief, 'failed' | 'loot' | 'maxLoot' | 'timeSeconds' | 'ghost' | 'civiliansKilled'>, s: Special): number {
  if (d.failed) return 0;
  const limit = TIME_LIMIT[heistById(s.missionId)!.cls];
  const loot = 1000 * Math.min(1.2, d.maxLoot > 0 ? d.loot / d.maxLoot : 0);
  const pace = 1000 * Math.max(0, 1 - d.timeSeconds / limit);
  return Math.max(0, Math.round(loot + pace + (d.ghost ? 500 : 0) - d.civiliansKilled * 250));
}

const empty = (): SpecialBoard => ({ key: '', runs: [], paid: false });
export const newSpecials = (): SpecialsState => ({ tag: empty(), woche: empty(), days: 0, weeks: 0 });

export interface SpecialResult { points: number; /** Platz in der eigenen Liste, null = nicht unter den besten. */ place: number | null; cash: number; xp: number }

/** Bucht einen Versuch. Geld und Punkte gibt es einmal je Zeitraum, beim ersten Erfolg. */
export function bookSpecial(st: SpecialsState, s: Special, d: Debrief): SpecialResult {
  // Über Mitternacht gespielt: Der neue Tag hat schon eine eigene Liste
  if (st[s.kind].key > s.key) return { points: specialPoints(d, s), place: null, cash: 0, xp: 0 };
  if (st[s.kind].key !== s.key) st[s.kind] = { ...empty(), key: s.key };
  const board = st[s.kind];
  const points = specialPoints(d, s);
  if (d.failed) return { points: 0, place: null, cash: 0, xp: 0 };
  const run: SpecialRun = { points, time: Math.round(d.timeSeconds), loot: d.loot, ghost: d.ghost };
  let at = board.runs.findIndex((r) => points > r.points);
  if (at < 0) at = board.runs.length;
  board.runs.splice(at, 0, run);
  board.runs.length = Math.min(TOP, board.runs.length);
  const first = !board.paid;
  board.paid = true;
  if (first) st[s.kind === 'tag' ? 'days' : 'weeks']++;
  const reward = first ? SPECIAL_REWARD[s.kind] : { cash: 0, xp: 0 };
  return { points, place: at < TOP ? at + 1 : null, ...reward };
}

export const runsOf = (st: SpecialsState, s: Special): readonly SpecialRun[] => (st[s.kind].key === s.key ? st[s.kind].runs : []);
export const modeLabel = (s: Special): string => MODES[s.mode].label;

export function sanitizeSpecials(raw: unknown): SpecialsState {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Partial<Record<keyof SpecialsState, unknown>>;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const board = (v: unknown): SpecialBoard => {
    const b = (typeof v === 'object' && v ? v : {}) as Partial<SpecialBoard>;
    if (!isDateKey(b.key)) return empty();
    const runs = (Array.isArray(b.runs) ? b.runs : []).filter((x) => typeof x === 'object' && x)
      .map((x) => ({ points: num(x.points), time: num(x.time), loot: num(x.loot), ghost: x.ghost === true }))
      .sort((a, c) => c.points - a.points).slice(0, TOP);
    return { key: b.key, runs, paid: b.paid === true };
  };
  return { tag: board(r.tag), woche: board(r.woche), days: num(r.days), weeks: num(r.weeks) };
}
