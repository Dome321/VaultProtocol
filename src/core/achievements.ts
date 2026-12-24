import { WEB } from '../edition';
import { CONTRACTS, heistById, MISSIONS, QUICK_HEISTS, type CampaignState } from './campaign';
import { characterItem } from './character';
import type { Debrief } from './heist';
import { levelOf } from './level';

/**
 * Erfolge: einmalig, unabhängig von der Karte. Geprüft wird nach jedem Einsatz und nach jedem Kauf;
 * `d` fehlt, wenn gerade kein Einsatz zu Ende ging. Die IDs bleiben fest, sie werden später auch Steam-Erfolge.
 */
export interface AchievementFacts {
  s: CampaignState;
  d?: Debrief;
  /** Spieler in der Partie. */
  players?: number;
  /** In dieser Partie erledigte Funkaufträge. */
  contracts?: number;
}

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  test: (f: AchievementFacts) => boolean;
  /** Stand für die Anzeige: erreicht, nötig. */
  progress?: (s: CampaignState) => [number, number];
}

export const ACHIEVEMENT_XP = 50;

const count = (have: (s: CampaignState) => number, need: number): Pick<Achievement, 'test' | 'progress'> => ({
  test: ({ s }) => have(s) >= need,
  progress: (s) => [Math.min(need, have(s)), need],
});
const won = (test: (d: Debrief, f: AchievementFacts) => boolean): Pick<Achievement, 'test'> => ({ test: (f) => !!f.d && !f.d.failed && test(f.d, f) });
const done = (ids: readonly { id: string }[]) => (s: CampaignState): number => ids.filter((m) => s.missions[m.id]?.completed).length;
const guns = (s: CampaignState): string[] => Object.keys(s.arsenal.weapons);

const ALL: readonly Achievement[] = [
  { id: 'erste-beute', name: 'Erste Beute', desc: 'Entkomm bei einem Überfall.', ...won(() => true) },
  { id: 'unsichtbar', name: 'Unsichtbar', desc: 'Schaff einen Überfall ohne Alarm.', ...won((d) => d.ghost) },
  { id: 'schatten', name: 'Wie ein Schatten', desc: 'Schaff zehn Überfälle ohne Alarm.', ...count((s) => s.stats.ghosts, 10) },
  { id: 'saubere-haende', name: 'Saubere Hände', desc: 'Raub eine Bank oder ein Lager aus, ohne jemanden zu überwältigen oder zu verletzen.', ...won((d) => heistById(d.missionId)?.cls !== 'schnell' && d.takedowns === 0 && d.kills === 0 && d.civiliansKilled === 0) },
  { id: 'blitzbesuch', name: 'Blitzbesuch', desc: 'Schließ einen schnellen Überfall in unter 90 Sekunden ab.', ...won((d) => heistById(d.missionId)?.cls === 'schnell' && d.timeSeconds < 90) },
  { id: 'besenrein', name: 'Besenrein', desc: 'Nimm alles mit, was es auf einer Karte zu holen gibt.', ...won((d) => d.maxLoot > 0 && d.loot >= d.maxLoot) },
  { id: 'gute-nerven', name: 'Gute Nerven', desc: 'Entkomm während eines Großeinsatzes der Polizei, ohne einen Schuss abzugeben, der tötet.', ...won((d) => d.policeStage >= 3 && d.kills === 0) },
  { id: 'belagert', name: 'Belagert', desc: 'Entkomm aus der höchsten Polizeistufe.', ...won((d) => d.policeStage >= 4) },
  { id: 'hinsetzen', name: 'Alle hinsetzen', desc: 'Nimm in einem Überfall fünf Geiseln und entkomm, ohne dass einer etwas geschieht.', ...won((d) => d.hostages >= 5 && d.civiliansKilled === 0) },
  { id: 'profi', name: 'Profi', desc: 'Schaff einen Überfall auf der höchsten Härte.', ...won((d) => d.difficulty === 'pro') },
  { id: 'bestnote', name: 'Bestnote', desc: 'Erreich Rang S.', ...won((d) => d.rank === 'S') },
  { id: 'streber', name: 'Streber', desc: 'Erreich Rang S auf fünf Karten.', ...count((s) => Object.values(s.missions).filter((m) => m.bestRank === 'S').length, 5) },
  { id: 'funkdisziplin', name: 'Funkdisziplin', desc: 'Erledige drei Funkaufträge in einem Überfall.', ...won((_, f) => (f.contracts ?? 0) >= 3) },
  { id: 'gemeinsam', name: 'Gemeinsam', desc: 'Entkomm zusammen mit mindestens einem Freund.', ...won((_, f) => (f.players ?? 1) > 1) },
  { id: 'niemand-zurueck', name: 'Niemand bleibt zurück', desc: 'Entkomm zu viert, ohne jemanden zurückzulassen.', ...won((d, f) => (f.players ?? 1) >= 4 && !d.operativesLeftBehind) },
  { id: 'passiert', name: 'Passiert den Besten', desc: 'Lass dich festnehmen.', test: (f) => f.d?.failReason === 'arrested' },
  { id: 'kleingeld', name: 'Kleingeld', desc: 'Schaff alle schnellen Überfälle.', ...count(done(QUICK_HEISTS), QUICK_HEISTS.length) },
  { id: 'nebenjobs', name: 'Nebenjobs', desc: 'Schaff alle Sonderaufträge.', ...count(done(CONTRACTS), CONTRACTS.length) },
  { id: 'halbzeit', name: 'Halbzeit', desc: 'Schaff fünf Missionen der Kampagne.', ...count(done(MISSIONS), 5) },
  { id: 'meisterdieb', name: 'Meisterdieb', desc: 'Schaff alle Missionen der Kampagne.', ...count(done(MISSIONS), MISSIONS.length) },
  { id: 'stammgast', name: 'Stammgast', desc: 'Schaff sieben verschiedene Überfälle des Tages.', ...count((s) => s.specials.days, 7) },
  { id: 'wochenwerk', name: 'Wochenwerk', desc: 'Schaff einen Überfall der Woche.', ...count((s) => s.specials.weeks, 1) },
  { id: 'millionaer', name: 'Millionär', desc: 'Erbeute insgesamt eine Million Dollar.', ...count((s) => s.stats.totalLoot, 1_000_000) },
  { id: 'sammler', name: 'Sammler', desc: 'Besitz zehn Waffen.', ...count((s) => guns(s).length, 10) },
  { id: 'eigenbau', name: 'Eigenbau', desc: 'Bau fünf Teile an eine Waffe.', ...count((s) => Math.max(0, ...Object.values(s.arsenal.weapons).map((w) => Object.values(w?.fitted ?? {}).filter(Boolean).length)), 5) },
  { id: 'mutation', name: 'Nicht von dieser Welt', desc: 'Kauf die Mutation einer Waffe.', ...count((s) => Object.values(s.arsenal.weapons).filter((w) => w?.mutation).length, 1) },
  { id: 'umzug', name: 'Umzug', desc: 'Kauf ein zweites Hauptquartier.', ...count((s) => s.hq.owned.length, 2) },
  { id: 'maskenball', name: 'Maskenball', desc: 'Besitz fünf gekaufte Masken.', ...count((s) => s.character.owned.filter((id) => characterItem(id)?.slot === 'mask').length, 5) },
  { id: 'stufe10', name: 'Bekannt in der Stadt', desc: 'Erreich Stufe 10.', ...count((s) => levelOf(s.xp), 10) },
  { id: 'stufe25', name: 'Legende im Viertel', desc: 'Erreich Stufe 25.', ...count((s) => levelOf(s.xp), 25) },
];

/** Ohne Koop (Web-Fassung) fallen die Erfolge für Gruppen weg. */
export const ACHIEVEMENTS = WEB ? ALL.filter((a) => a.id !== 'gemeinsam' && a.id !== 'niemand-zurueck') : ALL;

/** Trägt neu erreichte Erfolge ein und liefert sie. Die Punkte bucht der Aufrufer. */
export function collectAchievements(f: AchievementFacts): Achievement[] {
  const fresh = ACHIEVEMENTS.filter((a) => !f.s.achievements.includes(a.id) && a.test(f));
  f.s.achievements.push(...fresh.map((a) => a.id));
  return fresh;
}
