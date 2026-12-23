import type { Debrief } from './heist';

/** Ruf der Crew: jede Partie bringt Punkte, jede Stufe eine Prämie. Auch verlorene und geliehene Überfälle zählen. */
export const MAX_LEVEL = 50;
const TITLES = ['Anfänger', 'Taschendieb', 'Einbrecher', 'Kassenknacker', 'Tresorprofi', 'Drahtzieher', 'Meisterdieb', 'Phantom', 'Legende'];

/** Punkte, ab denen eine Stufe erreicht ist (Stufe 1 = 0). */
export const xpAt = (level: number): number => 75 * level * (level - 1);

export function levelOf(xp: number): number {
  let l = 1;
  while (l < MAX_LEVEL && xp >= xpAt(l + 1)) l++;
  return l;
}

export const titleOf = (level: number): string => TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 4))];
export const levelReward = (level: number): number => 4000 + level * 1000;

export interface XpLine { label: string; xp: number }

export function xpLines(d: Pick<Debrief, 'failed' | 'loot' | 'ghost' | 'timesSpotted' | 'civiliansKilled'>, contracts: number): XpLine[] {
  const out: XpLine[] = [{ label: d.failed ? 'Mut' : 'Entkommen', xp: d.failed ? 30 : 100 }];
  const loot = Math.min(d.failed ? 60 : 200, Math.round(d.loot / (d.failed ? 1500 : 500)));
  if (loot > 0) out.push({ label: 'Beute', xp: loot });
  if (contracts > 0) out.push({ label: contracts === 1 ? 'Funkauftrag' : `${contracts} Funkaufträge`, xp: contracts * 40 });
  if (!d.failed && d.ghost) out.push({ label: 'Unbemerkt', xp: 80 });
  if (!d.failed && d.civiliansKilled === 0) out.push({ label: 'Niemand verletzt', xp: 25 });
  return out;
}

export interface LevelGain { lines: XpLine[]; before: number; after: number; levelBefore: number; level: number; reward: number }

/** Bucht die Punkte und die Prämien aller neu erreichten Stufen. */
export function gainXp(s: { xp: number; balance: number }, lines: XpLine[]): LevelGain {
  const before = s.xp;
  const levelBefore = levelOf(before);
  s.xp += lines.reduce((n, l) => n + l.xp, 0);
  const level = levelOf(s.xp);
  let reward = 0;
  for (let l = levelBefore + 1; l <= level; l++) reward += levelReward(l);
  s.balance += reward;
  return { lines, before, after: s.xp, levelBefore, level, reward };
}

/** Anteil an der Beute, wenn die Ausrüstung nur geliehen war. */
export const lentShare = (loot: number): number => Math.min(20000, Math.round(loot / 4));
