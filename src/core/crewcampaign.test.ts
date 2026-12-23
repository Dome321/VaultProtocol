import { describe, expect, it } from 'vitest';
import type { Debrief } from './heist';
import { applyDebrief, CREW_NAME, crewFor, deserialize, newCampaign, serialize } from './campaign';

function debrief(extra: Partial<Debrief> = {}): Debrief {
  return {
    missionId: 'm01-lindenhof', timeSeconds: 900, loot: 50000, maxLoot: 175000, ghost: false, timesSpotted: 1,
    takedowns: 1, pagersUsed: 0, kills: 0, civiliansKilled: 0, hostages: 0, policeStage: 1, failed: false, failReason: null, escapeRoute: 'main',
    objectivesDone: [], rank: 'B', ...extra,
  };
}

const U = { ziptiesUsed: 0 };

describe('Komplizin zurückgelassen', () => {
  it('kostet Heat, sie fehlt beim nächsten Crew-Einsatz und ist danach zurück', () => {
    const s = newCampaign();
    applyDebrief(s, debrief({ missionId: 'm05-vandenberg', ghost: true }), U);
    const heatBefore = s.heat;
    applyDebrief(s, debrief({ missionId: 'm05-vandenberg', crewLeftBehind: true, ghost: true }), U);
    expect(s.heat).toBe(Math.max(0, heatBefore - 1) + 1); // Ghost senkt (min. 0), Zurücklassen hebt um 1
    expect(s.crewInjured).toBe(true);
    expect(s.stats.crewLost).toBe(1);
    expect(crewFor('m06-coldvault', s)).toBeNull();
    // Mission ohne Crew (Probelauf/früh) heilt sie nicht
    applyDebrief(s, debrief({ missionId: 'm02-konvoi' }), U);
    expect(s.crewInjured).toBe(true);
    // Den Crew-Einsatz sitzt sie aus, danach ist sie wieder dabei
    applyDebrief(s, debrief({ missionId: 'm06-coldvault' }), U);
    expect(s.crewInjured).toBe(false);
    expect(crewFor('m07-mirage', s)).toBe(CREW_NAME);
  });

  it('Spielstand merkt sich die Verletzung', () => {
    const s = newCampaign();
    applyDebrief(s, debrief({ missionId: 'm05-vandenberg', crewLeftBehind: true }), U);
    const back = deserialize(serialize(s));
    expect(back.crewInjured).toBe(true);
    expect(back.stats.crewLost).toBe(1);
  });
});

describe('Mara-Statistik', () => {
  it('zählt gesicherte Beute nur bei Flucht und gestörte Kameras immer', () => {
    const s = newCampaign();
    applyDebrief(s, debrief({ missionId: 'm05-vandenberg', crewLoot: 40000, crewJams: 1 }), U);
    applyDebrief(s, debrief({ missionId: 'm06-coldvault', failed: true, failReason: 'arrested', crewLoot: 9000, crewJams: 1 }), U);
    expect(s.stats.crewLoot).toBe(40000);
    expect(s.stats.camerasJammed).toBe(2);
    const back = deserialize(serialize(s));
    expect(back.stats.crewLoot).toBe(40000);
    expect(back.stats.camerasJammed).toBe(2);
  });
});
