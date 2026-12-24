import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, collectAchievements } from './achievements';
import { ALL_HEISTS, applyDebrief, deserialize, newCampaign, serialize } from './campaign';
import type { Debrief } from './heist';
import { bookSpecial, specialFor, specialKey, specialPoints } from './specials';
import { xpAt } from './level';

const debrief = (over: Partial<Debrief> = {}): Debrief => ({
  missionId: 'm01-lindenhof', timeSeconds: 300, loot: 9000, maxLoot: 21000, ghost: false, timesSpotted: 1, takedowns: 1, pagersUsed: 1, kills: 0,
  civiliansKilled: 0, hostages: 0, policeStage: 1, failed: false, failReason: null, escapeRoute: 'main', objectivesDone: [], rank: 'B', difficulty: 'normal', ...over,
});
const ids = (f: Parameters<typeof collectAchievements>[0]) => collectAchievements(f).map((a) => a.id);

describe('Erfolge', () => {
  it('30 Stück mit eindeutigen Namen', () => {
    expect(ACHIEVEMENTS).toHaveLength(30);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(30);
    expect(new Set(ACHIEVEMENTS.map((a) => a.name)).size).toBe(30);
  });

  it('ein neuer Spielstand hat keinen, und jeder kommt nur einmal', () => {
    const s = newCampaign();
    expect(ids({ s })).toEqual([]);
    expect(ids({ s, d: debrief() })).toEqual(['erste-beute']);
    expect(ids({ s, d: debrief() })).toEqual([]);
  });

  it('gescheiterte Einsätze zählen nur für die Festnahme', () => {
    expect(ids({ s: newCampaign(), d: debrief({ failed: true, failReason: 'arrested', ghost: true, rank: 'S' }) })).toEqual(['passiert']);
  });

  it('jeder Erfolg ist erreichbar', () => {
    const s = newCampaign();
    const all = new Set<string>();
    const add = (f: Parameters<typeof collectAchievements>[0]) => ids(f).forEach((i) => all.add(i));
    add({ s, d: debrief({ failed: true, failReason: 'arrested' }) });
    for (const m of ALL_HEISTS) {
      const d = debrief({ missionId: m.id, ghost: true, rank: 'S', loot: 100000, maxLoot: 100000, takedowns: 0, timeSeconds: 60, difficulty: 'pro' });
      applyDebrief(s, d, { ziptiesUsed: 0 });
      add({ s, d, players: 4, contracts: 3 });
    }
    add({ s, d: debrief({ policeStage: 4, hostages: 5 }) });
    s.specials.days = 7;
    s.specials.weeks = 1;
    s.stats.totalLoot = 1e6;
    s.xp = xpAt(25);
    s.hq.owned.push(s.hq.owned[0]);
    s.character.owned.push('tuch', 'clown', 'eimer', 'atem', 'gold');
    const w = s.arsenal.weapons.k9!;
    w.mutation = true;
    w.fitted = { sight: 'reflex', muzzle: 'suppressor', magazine: 'extmag', grip: 'lightgrip', rail: 'laser' };
    for (const id of ['bruno', 'wespe', 'falke', 'nadel', 'ambos', 'uzi', 'mp5', 'p90', 'aug'] as const) s.arsenal.weapons[id] = { ...w };
    add({ s });
    expect(ACHIEVEMENTS.map((a) => a.id).filter((i) => !all.has(i))).toEqual([]);
  });

  it('Anzeige des Stands überschreitet das Ziel nie, Spielstand bleibt erhalten', () => {
    const s = newCampaign();
    s.stats.ghosts = 400;
    ids({ s });
    for (const a of ACHIEVEMENTS) if (a.progress) expect(a.progress(s)[0]).toBeLessThanOrEqual(a.progress(s)[1]);
    expect(deserialize(serialize(s)).achievements).toEqual(['schatten']);
    expect(deserialize(JSON.stringify({ ...s, achievements: [1, 'x'.repeat(99), null, 'schatten'] })).achievements).toEqual(['schatten']);
  });
});

describe('Überfall des Tages und der Woche', () => {
  it('für alle gleich, jeden Tag anders, die Woche beginnt am Montag', () => {
    expect(specialFor('tag', '2026-12-24')).toEqual(specialFor('tag', '2026-12-24'));
    const month = Array.from({ length: 30 }, (_, i) => specialFor('tag', `2027-01-${String(i + 1).padStart(2, '0')}`));
    expect(new Set(month.map((s) => s.missionId)).size).toBeGreaterThan(8);
    expect(new Set(month.map((s) => s.mode)).size).toBe(4);
    expect(specialKey('woche', new Date(2026, 11, 24))).toBe('2026-12-21');
    expect(specialKey('woche', new Date(2026, 11, 27))).toBe('2026-12-21');
    expect(specialKey('woche', new Date(2026, 11, 28))).toBe('2026-12-28');
  });

  it('Belohnung einmal je Zeitraum, Liste nach Punkten, neuer Tag beginnt leer', () => {
    const st = newCampaign().specials;
    const s = specialFor('tag', '2026-12-24');
    expect(bookSpecial(st, s, debrief({ failed: true }))).toEqual({ points: 0, place: null, cash: 0, xp: 0 });
    expect(bookSpecial(st, s, debrief({ timeSeconds: 200 }))).toMatchObject({ place: 1, cash: 2500 });
    expect(bookSpecial(st, s, debrief({ timeSeconds: 100 }))).toMatchObject({ place: 1, cash: 0 });
    expect(bookSpecial(st, s, debrief({ timeSeconds: 220 }))).toMatchObject({ place: 3 });
    expect(st.days).toBe(1);
    bookSpecial(st, specialFor('tag', '2026-12-25'), debrief());
    expect([st.tag.key, st.tag.runs.length, st.days]).toEqual(['2026-12-25', 1, 2]);
    // Nachzügler von gestern räumt die neue Liste nicht ab
    bookSpecial(st, s, debrief());
    expect(st.tag.key).toBe('2026-12-25');
    const c = { ...newCampaign(), specials: st };
    expect(deserialize(serialize(c)).specials).toEqual(st);
  });

  it('mehr Beute, mehr Tempo und unbemerkt bringen mehr Punkte', () => {
    const s = specialFor('woche', '2026-12-21');
    const p = (o: Partial<Debrief>) => specialPoints(debrief(o), s);
    expect(p({ loot: 18000 })).toBeGreaterThan(p({ loot: 9000 }));
    expect(p({ timeSeconds: 100 })).toBeGreaterThan(p({ timeSeconds: 900 }));
    expect(p({ ghost: true })).toBe(p({}) + 500);
    expect(p({ civiliansKilled: 40 })).toBe(0);
  });
});
