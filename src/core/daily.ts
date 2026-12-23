import { hashSeed } from './math';

/**
 * Tages-Variante: pro Kalendertag (lokale Zeit) und Mission ein fester Seed – alle Spieler, die am selben Tag
 * dieselbe Mission spielen, bekommen dieselbe Variante. Erster Abschluss des Tages zahlt DAILY_BONUS extra.
 */
export const DAILY_BONUS = 0.15;

/** Tagesschlüssel „JJJJ-MM-TT“ (lokale Zeit). */
export function dateKey(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function isDateKey(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

/** Fester Seed für Tag + Mission. */
export function dailySeed(day: string, missionId: string): number {
  return hashSeed(`daily:${day}:${missionId}`);
}

/** Stand der Tages-Varianten im Spielstand: nur der aktuelle Tag zählt. */
export interface DailyState {
  date: string;
  /** Am Tag `date` bereits abgeschlossene Missionen. */
  done: string[];
}

export function dailyDoneToday(d: DailyState, day: string, missionId: string): boolean {
  return d.date === day && d.done.includes(missionId);
}

/** Vermerkt den Abschluss; ein neuer Tag setzt die Liste zurück. */
export function markDailyDone(d: DailyState, day: string, missionId: string): void {
  if (d.date !== day) {
    d.date = day;
    d.done = [];
  }
  if (!d.done.includes(missionId)) d.done.push(missionId);
}
