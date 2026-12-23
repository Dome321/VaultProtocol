import { DEFAULT_FIT } from './character';
import { describe, expect, it } from 'vitest';
import { applyDebrief, newCampaign } from './campaign';
import { NO_PERKS } from './headquarters';
import type { Debrief } from './heist';
import { contributionFrom, koopArrivalPenalty, koopLoadout, koopSettlement, mergeLoadouts, usageShare, withBasics, type KoopContribution } from './koopcampaign';

const debrief = (over: Partial<Debrief> = {}): Debrief => ({
  missionId: 'm01-lindenhof', timeSeconds: 300, loot: 90000, maxLoot: 175000, ghost: false, timesSpotted: 1, takedowns: 1,
  pagersUsed: 1, kills: 0, civiliansKilled: 0, hostages: 0, policeStage: 0, failed: false, failReason: null, escapeRoute: 'main',
  crewLeftBehind: false, crewLoot: 0, crewJams: 0, difficulty: 'normal', objectivesDone: [], rank: 'B', ...over,
});
const c = (items: string[], zipties = 0, heat = 0, extra: Partial<KoopContribution> = {}): KoopContribution => ({ items, zipties, heat, ...extra });

describe('Koop-Kampagne (C61)', () => {
  it('legt die Ausrüstung zusammen: Vereinigung der Gegenstände, Kabelbinder addiert', () => {
    expect(mergeLoadouts([c(['zipties', 'drill'], 4), c(['zipties', 'silencer'], 6), c(['cloner'])])).toEqual({
      items: ['cloner', 'drill', 'silencer', 'zipties'], zipties: 10,
    });
    expect(mergeLoadouts([c(['drill'], 3)])).toEqual({ items: ['drill'], zipties: 0 });
  });

  it('verteilt Verbrauch anteilig – keiner zahlt mehr, als er mitgebracht hat', () => {
    // 5 verbraucht, Beiträge 4 und 6 → 2 und 3
    expect([0, 1].map((i) => usageShare(5, [4, 6], i))).toEqual([2, 3]);
    // Summe stimmt immer, auch bei Resten
    for (const used of [0, 1, 2, 3, 7, 10, 99]) {
      const parts = [0, 1, 2].map((i) => usageShare(used, [1, 2, 4], i));
      expect(parts.reduce((a, b) => a + b, 0)).toBe(Math.min(used, 7));
      parts.forEach((p, i) => expect(p).toBeLessThanOrEqual([1, 2, 4][i]));
    }
    expect(usageShare(2, [0, 0], 0)).toBe(0);
  });

  it('jeder bekommt seinen Anteil der Beute; Kabelbinder zahlt, wer sie mitbrachte', () => {
    const team = { contributions: [c(['zipties'], 4), c(['drill'])], ziptiesUsed: 3, thermiteUsed: 0, empUsed: 0 };
    const a = newCampaign();
    const b = newCampaign();
    const balA = a.balance;
    const sa = koopSettlement(debrief(), team, 0, false);
    const sb = koopSettlement(debrief(), team, 1, false);
    const pa = applyDebrief(a, sa.debrief, sa.usage);
    const pb = applyDebrief(b, sb.debrief, sb.usage);
    expect(pa.loot).toBe(63900); // 71 % je Spieler zu zweit
    expect(pb.loot).toBe(63900);
    expect(a.balance - balA).toBe(pa.total); // Anteil + evtl. Herausforderungs-Bonus
    expect(a.stock.zipties).toBe(1);
    expect(b.stock.zipties).toBe(4); // Spieler 2 hatte keine dabei
    expect(a.missions['m01-lindenhof'].completed).toBe(true);
    expect(b.missions['m01-lindenhof'].completed).toBe(true);
  });

  it('wer kampfunfähig zurückblieb, gilt als festgenommen: keine Beute, mehr Fahndungsdruck', () => {
    const team = { contributions: [c([]), c([])], ziptiesUsed: 0, thermiteUsed: 0, empUsed: 0 };
    const s = newCampaign();
    const { debrief: d, usage } = koopSettlement(debrief({ ghost: true }), team, 1, true);
    expect(d.failed).toBe(true);
    const p = applyDebrief(s, d, usage);
    expect(p.loot).toBe(0);
    expect(s.heat).toBe(2);
    expect(s.stats.arrests).toBe(1);
    expect(s.missions['m01-lindenhof'].completed).toBe(false);
  });

  it('Thermit/EMP nach mitgebrachtem Vorrat abgerechnet; Beitrag kommt aus dem Spielstand', () => {
    const s = newCampaign();
    s.owned.push('drill');
    s.equipped.push('drill', 'thermite');
    s.stock.thermite = 2;
    s.heat = 3;
    expect(contributionFrom(s)).toEqual({
      items: ['zipties', 'drill', 'thermite'], zipties: 4, thermite: 2, emp: 0, heat: 3,
      weapons: [{ id: 'k9', attachments: {}, skin: null, mutated: false }],
      perks: NO_PERKS, fit: DEFAULT_FIT,
    });
    const team = { contributions: [contributionFrom(s), c([])], ziptiesUsed: 0, thermiteUsed: 1, empUsed: 0 };
    expect(koopSettlement(debrief(), team, 0, false).usage.thermiteUsed).toBe(1);
    expect(koopSettlement(debrief(), team, 1, false).usage.thermiteUsed).toBe(0);
  });

  it('Crew-Ausrüstung enthält Pflicht-Ausrüstung der Mission; Polizei richtet sich nach dem höchsten Fahndungsdruck', () => {
    const l = koopLoadout([c(['silencer']), c([])], 'm06-coldvault');
    expect(l.items).toContain('silencer');
    expect(koopArrivalPenalty([c([], 0, 1), c([], 0, 4)])).toBe(8);
  });
});


describe('withBasics', () => {
  it('behält die gewählten Waffen (sonst startet jeder Einsatz mit der Standardpistole)', () => {
    const weapons = [{ id: 'ak47' as const, attachments: {}, skin: null, mutated: false }];
    expect(withBasics({ items: [], zipties: 0, weapons }).weapons).toEqual(weapons);
  });
});
