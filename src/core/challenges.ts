import type { Debrief } from './heist';

/**
 * Missions-Herausforderungen (Wiederspielwert): optionale Zusatzziele je Mission, ausgewertet aus dem Debriefing.
 * Beim ersten Erfüllen gibt es einmalig Bonusgeld (Kampagne merkt sich erledigte IDs).
 * Vertrag: docs/vertrag_m5.md (Abschnitt 5)
 */
export interface Challenge {
  id: string;
  missionId: string;
  label: string;
  /** Einmaliger Bonus in $. */
  bonus: number;
  test: (d: Debrief) => boolean;
}

const ghost = (bonus: number) => ({ id: 'ghost', label: 'Lautlos: kein Alarm', bonus, test: (d: Debrief) => d.ghost });
const noTakedowns = (bonus: number) => ({ id: 'notakedown', label: 'Ohne Takedown', bonus, test: (d: Debrief) => d.takedowns === 0 });
const noKills = (bonus: number) => ({ id: 'nokills', label: 'Niemand stirbt', bonus, test: (d: Debrief) => d.kills === 0 && d.civiliansKilled === 0 });
const allLoot = (bonus: number, label = 'Alles mitnehmen') => ({ id: 'allloot', label, bonus, test: (d: Debrief) => d.maxLoot > 0 && d.loot >= d.maxLoot });
const underTime = (min: number, bonus: number) => ({
  id: `time${min}`, label: `Unter ${min} Minuten`, bonus, test: (d: Debrief) => d.timeSeconds < min * 60,
});
const noPagers = (bonus: number) => ({ id: 'nopager', label: 'Ohne Pager-Lüge', bonus, test: (d: Debrief) => d.pagersUsed === 0 });
const neverSeen = (bonus: number) => ({ id: 'unseen', label: 'Nie entdeckt', bonus, test: (d: Debrief) => d.timesSpotted === 0 });
/** Mara sichert mindestens ein Viertel der Beute (Crew-Missionen ab M5). */
const crewHaul = (bonus: number) => ({
  id: 'crewhaul', label: 'Teamarbeit: Mara sichert ein Viertel der Beute', bonus,
  test: (d: Debrief) => d.loot > 0 && (d.crewLoot ?? 0) * 4 >= d.loot,
});
const route = (id: string, label: string, bonus: number) => ({ id: `route-${id}`, label, bonus, test: (d: Debrief) => d.escapeRoute === id });

const PER_MISSION: Record<string, Omit<Challenge, 'missionId'>[]> = {
  'm01-lindenhof': [ghost(2250), noTakedowns(1500), underTime(8, 1500)],
  'm02-konvoi': [noKills(2250), allLoot(3000), underTime(6, 1500)],
  'm03-kronberg': [ghost(3000), noPagers(1500), underTime(10, 1500)],
  'm04-sektor4': [ghost(3000), allLoot(3750), noPagers(1500)],
  'm05-vandenberg': [ghost(3750), noTakedowns(3000), crewHaul(2250)],
  'm06-coldvault': [ghost(3750), underTime(12, 2250), crewHaul(2250)],
  'm07-mirage': [neverSeen(4500), allLoot(3750), crewHaul(3000)],
  'm08-belvedere': [ghost(4500), allLoot(5250, 'Kein Kratzer: alle Kunst unbeschädigt'), crewHaul(3000)],
  'm09-muenzamt': [ghost(6000), noKills(3750), crewHaul(3750)],
  's07-stadtbank': [ghost(2250), underTime(8, 1500)],
  's08-depot': [ghost(3000), noTakedowns(2250), allLoot(3000)],
  's09-hotel': [ghost(6000), neverSeen(4500), allLoot(4500)],
  'm10-reserve': [ghost(15000), route('sewer', 'Durch die Kanalisation entkommen', 4500), route('roof', 'Mit dem Helikopter entkommen', 4500)],
};

export const CHALLENGES: readonly Challenge[] = Object.entries(PER_MISSION).flatMap(([missionId, list]) =>
  list.map((c) => ({ ...c, id: `${missionId}:${c.id}`, missionId })),
);

export const challengesFor = (missionId: string): Challenge[] => CHALLENGES.filter((c) => c.missionId === missionId);

/** Erfüllte Herausforderungen eines Einsatzes (nur bei erfolgreicher Flucht). */
export function evaluateChallenges(d: Debrief): Challenge[] {
  if (d.failed) return [];
  return challengesFor(d.missionId).filter((c) => c.test(d));
}
