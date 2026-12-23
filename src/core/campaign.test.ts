import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import {
  applyDebrief, buildLoadout, buy, deserialize, heatArrivalPenalty, isLegacySave, isMissionUnlocked, newCampaign, serialize,
  MISSIONS, requiredMission, SAVE_VERSION, START_BALANCE, toggleEquip, unlockHint,
} from './campaign';
import { HeistSession, type Debrief } from './heist';

function debrief(extra: Partial<Debrief> = {}): Debrief {
  return {
    missionId: 'm01-lindenhof', timeSeconds: 900, loot: 50000, maxLoot: 175000, ghost: false, timesSpotted: 1,
    takedowns: 1, pagersUsed: 0, kills: 0, civiliansKilled: 0, hostages: 0, policeStage: 1, failed: false, failReason: null, escapeRoute: 'main',
    objectivesDone: [], rank: 'B', ...extra,
  };
}

describe('Kampagne', () => {
  it('Start: Mission 1 offen, Werkzeug zu teuer, Mission 2 gesperrt', () => {
    const s = newCampaign();
    expect(s.balance).toBe(START_BALANCE);
    expect(isMissionUnlocked(s, 'm01-lindenhof')).toBe(true);
    expect(isMissionUnlocked(s, 'm03-kronberg')).toBe(false);
    expect(buy(s, 'drill')).toBe('insufficientFunds');
    expect(isMissionUnlocked(s, 'm02-konvoi')).toBe(false);
    expect(unlockHint(s, 'm02-konvoi')).toBe('Benötigt: Mission 1 abschließen + Schneidbrenner');
  });

  it('Beute finanziert den Schneidbrenner, der Mission 2 freischaltet', () => {
    const s = newCampaign();
    const p = applyDebrief(s, debrief({ loot: 50000 }), { ziptiesUsed: 0 });
    expect(p.total).toBe(20000); // Hehler behält 60 %
    expect(s.balance).toBe(START_BALANCE + 20000);
    expect(buy(s, 'torch')).toBe('ok');
    expect(buy(s, 'torch')).toBe('alreadyOwned');
    expect(isMissionUnlocked(s, 'm02-konvoi')).toBe(true);
    expect(buildLoadout(s).items).toContain('torch');
  });

  it('Ghost-Bonus, Zivilisten-Abzug und Fahndungsdruck', () => {
    const s = newCampaign();
    const ghost = applyDebrief(s, debrief({ loot: 100000, ghost: true, policeStage: 0 }), { ziptiesUsed: 0 });
    expect(ghost.ghostBonus).toBe(4000);
    expect(s.heat).toBe(0); // nicht unter 0
    const loud = applyDebrief(s, debrief({ loot: 20000, civiliansKilled: 1, policeStage: 3 }), { ziptiesUsed: 0 });
    expect(loud.civilianPenalty).toBe(3000);
    expect(loud.total).toBe(3400); // 20.000 × 40 % × 80 % (Wiederholung) − 3.000
    expect(s.heat).toBe(3); // Zugriff +2, Zivilist +1
    expect(heatArrivalPenalty(s)).toBe(6);
  });

  it('Festnahme: keine Beute, Kabelbinder weg, Mission nicht abgeschlossen', () => {
    const s = newCampaign();
    const p = applyDebrief(s, debrief({ failed: true, loot: 0, rank: 'D' }), { ziptiesUsed: 2 });
    expect(p.total).toBe(0);
    expect(s.stock.zipties).toBe(2);
    expect(s.missions['m01-lindenhof'].completed).toBe(false);
    expect(s.missions['m01-lindenhof'].attempts).toBe(1);
  });

  it('Konvoi entkommen: gescheitert, aber kein Fahndungsdruck', () => {
    const s = newCampaign();
    applyDebrief(s, debrief({ missionId: 'm02-konvoi', failed: true, failReason: 'targetEscaped', loot: 0, rank: 'D', policeStage: 0 }), { ziptiesUsed: 0 });
    expect(s.heat).toBe(0);
    expect(s.missions['m02-konvoi'].completed).toBe(false);
  });

  it('Bester Rang bleibt erhalten', () => {
    const s = newCampaign();
    applyDebrief(s, debrief({ rank: 'A' }), { ziptiesUsed: 0 });
    applyDebrief(s, debrief({ rank: 'C' }), { ziptiesUsed: 0 });
    expect(s.missions['m01-lindenhof'].bestRank).toBe('A');
  });

  it('Ausrüstung abwählen nimmt sie nicht mit in den Einsatz', () => {
    const s = newCampaign();
    expect(buildLoadout(s)).toMatchObject({ items: ['zipties'], zipties: 4 });
    toggleEquip(s, 'zipties');
    expect(buildLoadout(s)).toMatchObject({ items: [], zipties: 0 });
    expect(toggleEquip(s, 'drill')).toBe(false); // nicht im Besitz
  });

  it('Speicherstand: Hin und zurück, kaputte Daten ergeben neue Kampagne', () => {
    const s = newCampaign();
    s.balance = 99000;
    buy(s, 'armor');
    const back = deserialize(serialize(s));
    expect(back).toEqual(s);
    expect(deserialize('{kaputt')).toEqual(newCampaign());
    expect(deserialize('[1,2]')).toEqual(newCampaign());
    expect(deserialize(JSON.stringify({ version: 2 }))).toEqual(newCampaign());
    // Neuere Version: so gut wie möglich lesen statt Fortschritt wegwerfen
    expect(deserialize(JSON.stringify({ version: 999, balance: 5 })).balance).toBe(5);
    const evil = deserialize(JSON.stringify({ ...s, owned: ['armor', 'laserkanone'], balance: -50, heat: 99 }));
    expect(evil.owned).toEqual(['armor']);
    expect(evil.balance).toBe(0);
    expect(evil.heat).toBe(5);
  });
});

describe('Ausrüstung im Einsatz', () => {
  it('Schutzweste: 150 Lebenspunkte; Kabelbinder-Vorrat und Verbrauch', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false, undefined, { loadout: ['armor', 'zipties'], zipties: 6 });
    expect(s.player.maxHealth).toBe(150);
    expect(s.player.health).toBe(150);
    expect(s.zipties).toBe(6);
    expect(s.ziptiesUsed()).toBe(0);
  });

  it('Fahndungsdruck: Polizei kommt früher', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false, undefined, { policeArrivalPenalty: 6 });
    expect(s.police.cfg.arrival).toBe(14);
  });

  it('noch nicht spielbare Missionen blockieren die Kette nicht', () => {
    const s = newCampaign();
    s.balance = 1_000_000;
    // Mission 2 ist (noch) nicht spielbar → Mission 3 braucht direkt Mission 1
    expect(requiredMission('m03-kronberg')?.id).toBe(MISSIONS.find((m) => m.id === 'm02-konvoi')!.playable ? 'm02-konvoi' : 'm01-lindenhof');
    s.missions['m01-lindenhof'] = { ...s.missions['m01-lindenhof'], completed: true };
    buy(s, 'glasscutter');
    expect(isMissionUnlocked(s, 'm03-kronberg')).toBe(MISSIONS.find((m) => m.id === 'm02-konvoi')!.playable === false);
    expect(isMissionUnlocked(s, 'm04-sektor4')).toBe(false);
    expect(unlockHint(s, 'm04-sektor4')).toBe('Benötigt: Mission 3 abschließen + Thermobohrer');
  });

  it('alle 10 Missionen sind spielbar', () => {
    expect(MISSIONS.filter((m) => m.playable).map((m) => m.num)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});

describe('Spielstand-Robustheit', () => {
  const messy = {
    version: 4, balance: 250000, owned: ['drill', 'torch', 'drill', 'thermite', 'raketenwerfer'], stock: { zipties: 3, thermite: 2, emp: -4 },
    equipped: ['drill', 'thermite', 'cloner'], heat: 2.5,
    missions: {
      'm01-lindenhof': { completed: true, bestRank: 'A', bestLoot: 120000, ghost: true, attempts: 3 },
      'm02-konvoi': { completed: true, bestRank: 'Z', bestLoot: -5, ghost: 'ja', attempts: 1.7 },
      'm99-mond': { completed: true, bestRank: 'S', bestLoot: 1, ghost: true, attempts: 1 },
    },
  };

  it('Stände vor dem neuen Geldsystem beginnen neu und werden als alt erkannt', () => {
    for (const version of [1, 2, 3, undefined]) {
      const json = JSON.stringify({ ...messy, version });
      expect(isLegacySave(json)).toBe(true);
      expect(deserialize(json)).toEqual(newCampaign());
    }
    expect(isLegacySave(serialize(newCampaign()))).toBe(false);
    expect(isLegacySave(null)).toBe(false);
    expect(newCampaign().version).toBe(SAVE_VERSION);
  });

  it('bereinigt Gegenstände, Vorrat, Auswahl und Missionen', () => {
    const s = deserialize(JSON.stringify(messy));
    expect(s.owned).toEqual(['drill', 'torch']); // doppelt, Verbrauchsgut und Unbekanntes fallen weg
    expect(s.stock).toEqual({ zipties: 3, thermite: 2 });
    expect(s.equipped).toEqual(['drill', 'thermite']); // nicht besessener Kloner fällt weg
    expect(Object.keys(s.missions)).toEqual(['m01-lindenhof', 'm02-konvoi']);
    expect(s.missions['m02-konvoi']).toEqual({ completed: true, bestRank: null, bestLoot: 0, ghost: false, attempts: 1, bestTime: null });
  });

  it('Felder mit falschem Typ ergeben Standardwerte statt Absturz', () => {
    const s = deserialize(JSON.stringify({ version: 4, balance: 1000, owned: 'drill', stock: null, missions: [1], heat: 'heiß', stats: 'viel' }));
    expect(s.owned).toEqual([]);
    expect(s.stock).toEqual({});
    expect(s.missions).toEqual({});
    expect(s.heat).toBe(0);
    expect(s.stats).toEqual({ heists: 0, totalLoot: 0, ghosts: 0, arrests: 0, crewLost: 0, crewLoot: 0, camerasJammed: 0 });
  });

  it('Statistik zählt Einsätze, Beute, Ghosts und Festnahmen', () => {
    const s = newCampaign();
    applyDebrief(s, debrief({ loot: 80000, ghost: true }), { ziptiesUsed: 0 });
    applyDebrief(s, debrief({ loot: 50000, failed: true, failReason: 'arrested' }), { ziptiesUsed: 0 });
    expect(s.stats).toEqual({ heists: 2, totalLoot: 80000, ghosts: 1, arrests: 1, crewLost: 0, crewLoot: 0, camerasJammed: 0 });
    expect(deserialize(serialize(s))).toEqual(s);
  });
});
