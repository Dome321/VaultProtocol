import { CONTRACTS, SHOP_ITEMS } from './campaign';
import { CHARACTER_ITEMS } from './character';
import { levelOf, MAX_LEVEL, xpAt } from './level';
import { CONTRACT_LEVEL, LEVEL_GATE } from './levelgate';
import { WEAPONS } from './weapons';

export type UnlockKind = 'weapon' | 'tool' | 'wear' | 'map';
export interface Unlock { id: string; kind: UnlockKind; name: string }

const BY_LEVEL: ReadonlyMap<number, readonly Unlock[]> = (() => {
  const out = new Map<number, Unlock[]>();
  const add = (level: number | undefined, u: Unlock) => {
    if (level) out.set(level, [...(out.get(level) ?? []), u]);
  };
  for (const m of CONTRACTS) add(CONTRACT_LEVEL[m.id], { id: m.id, kind: 'map', name: m.name });
  for (const w of WEAPONS) add(LEVEL_GATE[w.id], { id: w.id, kind: 'weapon', name: w.name });
  for (const i of SHOP_ITEMS) add(LEVEL_GATE[i.id], { id: i.id, kind: 'tool', name: i.name });
  for (const i of CHARACTER_ITEMS) add(LEVEL_GATE[i.id], { id: i.id, kind: 'wear', name: i.name });
  return out;
})();

/** Was mit genau dieser Stufe neu dazukommt. */
export const unlocksAt = (level: number): readonly Unlock[] => BY_LEVEL.get(level) ?? [];

/** Alle Stufen mit Freischaltungen, aufsteigend. */
export const unlockLevels = (): number[] => [...BY_LEVEL.keys()].sort((a, b) => a - b);

export interface NextGoal {
  level: number;
  /** Fehlende Punkte. */
  missing: number;
  unlocks: readonly Unlock[];
}

/** Das nächste Ziel: die nächste Stufe und was sie bringt. Null auf der höchsten Stufe. */
export function nextGoal(xp: number): NextGoal | null {
  const level = levelOf(xp) + 1;
  if (level > MAX_LEVEL) return null;
  return { level, missing: Math.max(0, Math.ceil(xpAt(level) - xp)), unlocks: unlocksAt(level) };
}

/** Kurzfassung für Menü und Abrechnung. */
export function unlockNames(list: readonly Unlock[], max = 3): string {
  const shown = list.slice(0, max).map((u) => u.name);
  return list.length > max ? `${shown.join(', ')} und ${list.length - max} mehr` : shown.join(', ');
}
