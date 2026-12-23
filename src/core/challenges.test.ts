import { describe, expect, it } from 'vitest';
import { CHALLENGES, challengesFor, evaluateChallenges } from './challenges';
import { applyDebrief, deserialize, MISSIONS, newCampaign, serialize } from './campaign';
import type { Debrief } from './heist';

function debrief(extra: Partial<Debrief> = {}): Debrief {
  return {
    missionId: 'm01-lindenhof', timeSeconds: 900, loot: 50000, maxLoot: 175000, ghost: false, timesSpotted: 1,
    takedowns: 1, pagersUsed: 0, kills: 0, civiliansKilled: 0, hostages: 0, policeStage: 1, failed: false, failReason: null,
    escapeRoute: 'main', objectivesDone: [], rank: 'B', ...extra,
  };
}

describe('Missions-Herausforderungen', () => {
  it('jede Mission hat genau 3 Herausforderungen mit eindeutigen IDs', () => {
    for (const m of MISSIONS) expect(challengesFor(m.id).length, m.id).toBe(3);
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(CHALLENGES.length);
  });

  it('Auswertung aus dem Debriefing', () => {
    const ids = (d: Debrief) => evaluateChallenges(d).map((c) => c.id);
    expect(ids(debrief())).toEqual([]);
    expect(ids(debrief({ ghost: true, takedowns: 0, timeSeconds: 400 }))).toEqual([
      'm01-lindenhof:ghost', 'm01-lindenhof:notakedown', 'm01-lindenhof:time8',
    ]);
    expect(ids(debrief({ ghost: true, failed: true, failReason: 'arrested' }))).toEqual([]);
    expect(ids(debrief({ missionId: 'm10-reserve', escapeRoute: 'roof' }))).toEqual(['m10-reserve:route-roof']);
    expect(ids(debrief({ missionId: 'm08-belvedere', loot: 275000, maxLoot: 275000 }))).toEqual(['m08-belvedere:allloot']);
  });

  it('Bonus nur beim ersten Erfüllen, erscheint in der Auszahlung', () => {
    const s = newCampaign();
    const p1 = applyDebrief(s, debrief({ ghost: true }), { ziptiesUsed: 0 });
    expect(p1.newChallenges.map((c) => c.id)).toEqual(['m01-lindenhof:ghost']);
    expect(p1.challengeBonus).toBe(2250);
    expect(p1.total).toBe(20000 + 2000 + 2250); // 40 % der Beute + Ghost-Bonus 10 % + Herausforderung
    const p2 = applyDebrief(s, debrief({ ghost: true }), { ziptiesUsed: 0 });
    expect(p2.challengeBonus).toBe(0);
    expect(s.challenges).toEqual(['m01-lindenhof:ghost']);
  });

  it('Spielstand: Herausforderungen bleiben erhalten, fehlende Liste ist leer, Unbekanntes fällt weg', () => {
    const s = newCampaign();
    applyDebrief(s, debrief({ ghost: true }), { ziptiesUsed: 0 });
    expect(deserialize(serialize(s)).challenges).toEqual(['m01-lindenhof:ghost']);
    const bare = JSON.parse(serialize(s));
    delete bare.challenges;
    expect(deserialize(JSON.stringify(bare)).challenges).toEqual([]);
    const junk = { ...JSON.parse(serialize(s)), challenges: ['m01-lindenhof:ghost', 'erfunden', 7, 'm01-lindenhof:ghost'] };
    expect(deserialize(JSON.stringify(junk)).challenges).toEqual(['m01-lindenhof:ghost']);
  });
});

describe('Mara-Herausforderung', () => {
  const ids = (d: Debrief) => evaluateChallenges(d).map((c) => c.id);
  it('ab Mission 5: zählt, wenn Mara mindestens ein Viertel der Beute gesichert hat', () => {
    const m5 = { missionId: 'm05-vandenberg', loot: 100000, maxLoot: 300000, takedowns: 2 };
    expect(ids(debrief({ ...m5, crewLoot: 25000 }))).toEqual(['m05-vandenberg:crewhaul']);
    expect(ids(debrief({ ...m5, crewLoot: 24000 }))).toEqual([]);
    expect(ids(debrief({ ...m5, loot: 0, crewLoot: 0 }))).toEqual([]);
  });
  it('frühe Missionen haben keine Mara-Herausforderung', () => {
    for (const id of ['m01-lindenhof', 'm02-konvoi', 'm03-kronberg', 'm04-sektor4'])
      expect(challengesFor(id).some((c) => c.id.endsWith('crewhaul')), id).toBe(false);
  });
});
