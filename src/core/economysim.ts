import { buyAttachment, buyMutation, buyWeapon } from './arsenal';
import { applyDebrief, buy, hasItem, heistById, isMissionUnlocked, MISSIONS, newCampaign, type CampaignState } from './campaign';
import { fenceShare, LOOT_SCALE, repeatFactor } from './economy';
import type { Debrief } from './heist';
import { gainXp, xpLines } from './level';

/**
 * Rechnet eine typische Laufbahn bis zur ersten Mutation durch (für den Balance-Test).
 * Annahmen: 70 % der Beute, jeder dritte Einsatz scheitert nach gut der halben Zeit, 4 Minuten Planung je Einsatz.
 */
const TYPICAL: Record<string, { loot: number }> = {
  'm01-lindenhof': { loot: 175000 }, 'm02-konvoi': { loot: 145000 },
  'm03-kronberg': { loot: 215000 }, 'm04-sektor4': { loot: 215000 },
  'm05-vandenberg': { loot: 230000 }, 'm06-coldvault': { loot: 220000 },
  'm07-mirage': { loot: 380000 }, 'm08-belvedere': { loot: 275000 },
  'm09-muenzamt': { loot: 550000 }, 'm10-reserve': { loot: 770000 },
};
const minutesOf = (id: string) => heistById(id)!.minutes;
const TAKE = 0.7;
const PLANNING = 4;
const FAIL_EVERY = 3;
const FAIL_TIME = 0.6;

export interface CareerResult {
  /** Spielstunden bis zu jedem Meilenstein. */
  hours: Record<string, number>;
  runs: number;
}

export function simulateCareer(): CareerResult {
  const s: CampaignState = newCampaign();
  const hours: Record<string, number> = {};
  let minutes = 0;
  let runs = 0;
  const mark = (k: string) => (hours[k] ??= Math.round((minutes / 60) * 10) / 10);
  // Einkaufsliste in typischer Reihenfolge; Pflicht-Werkzeuge der nächsten Mission gehen vor
  const wishes: [string, () => string][] = [
    ['wespe', () => buyWeapon(s, s.arsenal, 'wespe')],
    ['schalldaempfer', () => buyAttachment(s, s.arsenal, 'wespe', 'suppressor')],
    ['falke', () => buyWeapon(s, s.arsenal, 'falke')],
    ['fernrohr', () => buyAttachment(s, s.arsenal, 'falke', 'scope3')],
    ['kompensator', () => buyAttachment(s, s.arsenal, 'falke', 'compensator')],
    ['mutation', () => buyMutation(s, s.arsenal, 'k9')],
  ];
  while (wishes.length && runs < 2000) {
    const next = MISSIONS.find((m) => !s.missions[m.id]?.completed);
    const missing = (next?.requiresItems ?? []).filter((i) => !hasItem(s, i));
    for (const i of missing) if (buy(s, i) === 'ok') mark(i);
    if (!missing.some((i) => !hasItem(s, i))) while (wishes.length && wishes[0][1]() === 'ok') mark(wishes.shift()![0]);
    // Neue Mission zuerst, sonst die mit dem besten Stundenlohn
    const open = MISSIONS.filter((m) => isMissionUnlocked(s, m.id));
    const wage = (id: string, num: number) =>
      (TYPICAL[id].loot * LOOT_SCALE * fenceShare(num) * repeatFactor(s.repeat.missionId === id ? s.repeat.count : 0)) / (minutesOf(id) + PLANNING);
    const pick = open.find((m) => !s.missions[m.id]?.completed) ?? [...open].sort((a, b) => wage(b.id, b.num) - wage(a.id, a.num))[0];
    const t = { ...TYPICAL[pick.id], minutes: pick.minutes };
    runs++;
    const failed = runs % FAIL_EVERY === 0;
    minutes += PLANNING + t.minutes * (failed ? FAIL_TIME : 1);
    const loot = failed ? 0 : Math.round(t.loot * LOOT_SCALE * TAKE);
    const d: Debrief = {
      missionId: pick.id, timeSeconds: t.minutes * 60, loot, maxLoot: Math.round(t.loot * LOOT_SCALE), ghost: runs % 2 === 0, timesSpotted: 1, takedowns: 1,
      pagersUsed: 1, kills: 0, civiliansKilled: 0, hostages: 0, policeStage: 1, failed, failReason: failed ? 'arrested' : null,
      escapeRoute: 'main', objectivesDone: [], rank: 'B',
    };
    const thermite = pick.requiresItems?.includes('thermite') ? 1 : 0;
    applyDebrief(s, d, { ziptiesUsed: 0, thermiteUsed: thermite });
    gainXp(s, xpLines(d, runs % 2));
    if (!failed) mark(pick.id);
  }
  return { hours, runs };
}
