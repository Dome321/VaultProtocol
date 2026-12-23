import { isDateKey } from './daily';
import type { Difficulty } from './difficulty';

/** Plätze pro Mission. */
export const LEADERBOARD_SIZE = 5;

export type Rank = 'S' | 'A' | 'B' | 'C' | 'D';
const RANKS: Rank[] = ['S', 'A', 'B', 'C', 'D'];
const DIFFS: Difficulty[] = ['normal', 'hard', 'pro'];

/** Ein geglückter Einsatz in der lokalen Bestenliste. */
export interface LeaderEntry {
  rank: Rank;
  /** Ausgezahlte Beute (inkl. Schwierigkeits-Faktor). */
  loot: number;
  /** Einsatzdauer in Sekunden. */
  time: number;
  ghost: boolean;
  difficulty: Difficulty;
  /** Spieltag „JJJJ-MM-TT“ oder '' wenn unbekannt. */
  date: string;
}

/** Reihenfolge: besserer Rang, dann mehr Beute, dann kürzere Zeit. Negativ = a vor b. */
export function compareEntries(a: LeaderEntry, b: LeaderEntry): number {
  return RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank) || b.loot - a.loot || a.time - b.time;
}

/**
 * Eintrag einsortieren. Liefert den erreichten Platz (1-basiert) oder null, wenn er nicht in die Top-Liste kommt.
 * Gleichwertige ältere Einträge bleiben vorn.
 */
export function insertEntry(list: LeaderEntry[], e: LeaderEntry): number | null {
  let i = list.findIndex((x) => compareEntries(e, x) < 0);
  if (i === -1) i = list.length;
  if (i >= LEADERBOARD_SIZE) return null;
  list.splice(i, 0, e);
  list.length = Math.min(list.length, LEADERBOARD_SIZE);
  return i + 1;
}

/** Aus einem Spielstand gelesene Bestenlisten bereinigen (kaputte Einträge verwerfen, sortieren, kürzen). */
export function sanitizeBoards(raw: unknown): Record<string, LeaderEntry[]> {
  const out: Record<string, LeaderEntry[]> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const clean = list.filter(isEntry).map((e) => ({ ...e, loot: Math.floor(e.loot), time: Math.floor(e.time) }));
    clean.sort(compareEntries);
    if (clean.length) out[id] = clean.slice(0, LEADERBOARD_SIZE);
  }
  return out;
}

function isEntry(v: unknown): v is LeaderEntry {
  if (!v || typeof v !== 'object') return false;
  const e = v as Record<string, unknown>;
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  return (
    RANKS.includes(e.rank as Rank) &&
    num(e.loot) &&
    num(e.time) &&
    typeof e.ghost === 'boolean' &&
    DIFFS.includes(e.difficulty as Difficulty) &&
    (e.date === '' || isDateKey(e.date))
  );
}
