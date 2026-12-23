import type { CharacterFit } from './character';
import { buildLoadout, heistById, type CampaignState, type Loadout, type MissionUsage } from './campaign';
import { koopShare } from './economy';
import type { Debrief } from './heist';
import { hqPerks, type HqPerks } from './headquarters';
import type { WeaponBuild } from './weapons';

/**
 * Koop-Kampagne (C61): Jeder Spieler bucht den gemeinsamen Einsatz in seinen eigenen Spielstand.
 * - Ausrüstung: Vereinigung aller mitgebrachten Gegenstände, Kabelbinder werden zusammengelegt.
 * - Beute: jeder bekommt denselben Anteil (`koopShare`: 100, 71, 58, 50 % bei 1 bis 4 Spielern).
 * - Verbrauch (Kabelbinder, Thermit, EMP): zahlt anteilig, wer es mitgebracht hat.
 * - Kampfunfähig zurückgelassen: gilt für diesen Spieler als festgenommen.
 * Vertrag: docs/koop_bauplan.md
 */

/** Beitrag eines Spielers zur Crew-Ausrüstung. */
export interface KoopContribution {
  items: string[];
  zipties: number;
  /** Vorrat an Thermit-/EMP-Ladungen (nur wenn mitgebracht). */
  thermite?: number;
  emp?: number;
  /** Fahndungsdruck des Spielers (für die Polizei-Anrückzeit zählt der höchste). */
  heat: number;
  /** Eigene Waffen (Hauptwaffe zuerst). */
  weapons?: WeaponBuild[];
  /** Vorteile aus Hauptquartier und Fluchtwagen (im Einsatz zählt der beste Wert der Crew). */
  perks?: HqPerks;
  /** Was die eigene Figur trägt (Aussehen und Wirkung). */
  fit?: CharacterFit;
}

/** Beitrag aus dem eigenen Spielstand (angewählte Ausrüstung + Pflicht-Ausrüstung der Mission). */
export function contributionFrom(s: CampaignState, missionId?: string): KoopContribution {
  const l = buildLoadout(s, missionId);
  return {
    items: l.items,
    zipties: l.zipties,
    thermite: l.items.includes('thermite') ? (s.stock.thermite ?? 0) : 0,
    emp: l.items.includes('emp') ? (s.stock.emp ?? 0) : 0,
    heat: s.heat,
    weapons: l.weapons,
    perks: hqPerks(s.hq),
    fit: { ...s.character.fit },
  };
}

/** Ausrüstung der ganzen Crew. */
export function mergeLoadouts(list: readonly KoopContribution[]): Loadout {
  const items = [...new Set(list.flatMap((c) => c.items))].sort();
  const zipties = list.reduce((a, c) => a + Math.max(0, Math.floor(c.zipties)), 0);
  return { items, zipties: items.includes('zipties') ? zipties : 0 };
}

/** Kabelbinder hat jeder dabei; gekaufte kommen obendrauf. Sonst ließe sich mitten im Überfall niemand mehr fesseln. */
export const BASE_ZIPTIES = 8;
export function withBasics(l: Loadout): Loadout {
  return { ...l, items: [...new Set([...l.items, 'zipties'])].sort(), zipties: BASE_ZIPTIES + l.zipties };
}

/** Ausrüstung der Crew für eine Mission: alle Beiträge plus Pflicht-Ausrüstung der Mission (sonst unlösbar). */
export function koopLoadout(list: readonly KoopContribution[], missionId: string): Loadout {
  const merged = mergeLoadouts(list);
  const required = heistById(missionId)?.requiresItems ?? [];
  // Schnelle Überfälle: der Störsender liegt wie im Einzelspiel im Wagen
  const quick = heistById(missionId)?.cls === 'schnell' ? ['jammer'] : [];
  const items = [...new Set([...merged.items, ...required, ...quick])].sort();
  return withBasics({ items, zipties: merged.items.includes('zipties') ? merged.zipties : 0 });
}

/** Polizei-Anrückzeit: der höchste Fahndungsdruck der Crew zählt (wie `heatArrivalPenalty`). */
export function koopArrivalPenalty(list: readonly KoopContribution[]): number {
  return Math.max(0, ...list.map((c) => c.heat)) * 2;
}

/**
 * Verteilt `used` Stück anteilig auf die Beiträge (größter Rest zuerst, bei Gleichstand der niedrigere Platz)
 * und liefert den Anteil von Spieler `index`. Niemand zahlt mehr, als er mitgebracht hat.
 */
export function usageShare(used: number, brought: readonly number[], index: number): number {
  const total = brought.reduce((a, b) => a + b, 0);
  const n = Math.min(Math.max(0, Math.floor(used)), total);
  if (n === 0 || total === 0) return 0;
  const exact = brought.map((b) => (n * b) / total);
  const shares = exact.map(Math.floor);
  let rest = n - shares.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    if (shares[i] < brought[i]) {
      shares[i]++;
      rest--;
    }
  }
  return shares[index] ?? 0;
}

/** Debriefing und Verbrauch aus Sicht von Spieler `index` (für `applyDebrief`). */
export function koopSettlement(
  d: Debrief,
  team: { contributions: readonly KoopContribution[]; ziptiesUsed: number; thermiteUsed: number; empUsed: number },
  index: number,
  leftBehind: boolean,
): { debrief: Debrief; usage: Pick<MissionUsage, 'ziptiesUsed' | 'thermiteUsed' | 'empUsed' | 'lootShare'> } {
  const c = team.contributions;
  const stock = (item: 'thermite' | 'emp') => c.map((x) => (x.items.includes(item) ? Math.max(0, Math.floor(x[item] ?? 0)) : 0));
  const debrief: Debrief = leftBehind && !d.failed ? { ...d, failed: true, failReason: 'arrested', rank: 'D', ghost: false } : d;
  return {
    debrief,
    usage: {
      ziptiesUsed: usageShare(team.ziptiesUsed, c.map((x) => (x.items.includes('zipties') ? x.zipties : 0)), index),
      thermiteUsed: usageShare(team.thermiteUsed, stock('thermite'), index),
      empUsed: usageShare(team.empUsed, stock('emp'), index),
      lootShare: koopShare(c.length),
    },
  };
}
