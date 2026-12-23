import { describe, expect, it } from 'vitest';
import type { Debrief } from './heist';
import { applyDebrief, campaignSummary, deserialize, MISSIONS, newCampaign, serialize } from './campaign';

function debrief(extra: Partial<Debrief> = {}): Debrief {
  return {
    missionId: 'm01-lindenhof', timeSeconds: 900, loot: 50000, maxLoot: 175000, ghost: false, timesSpotted: 1,
    takedowns: 1, pagersUsed: 0, kills: 0, civiliansKilled: 0, hostages: 0, policeStage: 1, failed: false, failReason: null, escapeRoute: 'main',
    objectivesDone: [], rank: 'B', ...extra,
  };
}

const U = { ziptiesUsed: 0 };

describe('Bestwerte pro Mission', () => {
  it('erster Abschluss setzt Bestzeit ohne Rekord-Meldung, bessere Läufe melden Rekorde', () => {
    const s = newCampaign();
    const first = applyDebrief(s, debrief({ timeSeconds: 600, loot: 50000 }), U);
    expect(first.records).toEqual({ time: false, loot: false });
    expect(s.missions['m01-lindenhof'].bestTime).toBe(600);
    const better = applyDebrief(s, debrief({ timeSeconds: 480.4, loot: 90000 }), U);
    expect(better.records).toEqual({ time: true, loot: true });
    expect(s.missions['m01-lindenhof'].bestTime).toBe(480);
    const worse = applyDebrief(s, debrief({ timeSeconds: 700, loot: 10000 }), U);
    expect(worse.records).toEqual({ time: false, loot: false });
    expect(s.missions['m01-lindenhof']).toMatchObject({ bestTime: 480, bestLoot: 90000, attempts: 3 });
  });

  it('Fehlschlag zählt als Versuch, ändert aber keine Bestzeit', () => {
    const s = newCampaign();
    applyDebrief(s, debrief({ failed: true, failReason: 'arrested', timeSeconds: 100 }), U);
    expect(s.missions['m01-lindenhof']).toMatchObject({ completed: false, bestTime: null, attempts: 1 });
  });

  it('Bestzeit übersteht Speichern/Laden, Unsinn wird verworfen', () => {
    const s = newCampaign();
    applyDebrief(s, debrief({ timeSeconds: 321 }), U);
    expect(deserialize(serialize(s)).missions['m01-lindenhof'].bestTime).toBe(321);
    const raw = JSON.parse(serialize(s));
    raw.missions['m01-lindenhof'].bestTime = -5;
    expect(deserialize(JSON.stringify(raw)).missions['m01-lindenhof'].bestTime).toBeNull();
  });

  it('Übersicht zählt Missionen, Ränge, Ghosts und Bestzeiten', () => {
    const s = newCampaign();
    applyDebrief(s, debrief({ timeSeconds: 300, ghost: true, rank: 'S' }), U);
    applyDebrief(s, debrief({ missionId: 'm02-konvoi', timeSeconds: 200, rank: 'B' }), U);
    applyDebrief(s, debrief({ missionId: 'm03-kronberg', failed: true, failReason: 'arrested' }), U);
    const sum = campaignSummary(s);
    expect(sum).toMatchObject({ missionsDone: 2, missionsTotal: MISSIONS.length, ghostMissions: 1, bestTimeTotal: 500 });
    expect(sum.ranks).toEqual({ S: 1, A: 0, B: 1, C: 0, D: 0 });
    expect(sum.stats.heists).toBe(3);
  });
});
