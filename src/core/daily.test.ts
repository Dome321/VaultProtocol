import { describe, expect, it } from 'vitest';
import type { Debrief } from './heist';
import { applyDebrief, deserialize, newCampaign, serialize } from './campaign';
import { DAILY_BONUS, dailySeed, dateKey } from './daily';

function debrief(extra: Partial<Debrief> = {}): Debrief {
  return {
    missionId: 'm01-lindenhof', timeSeconds: 900, loot: 50000, maxLoot: 175000, ghost: false, timesSpotted: 1,
    takedowns: 1, pagersUsed: 0, kills: 0, civiliansKilled: 0, hostages: 0, policeStage: 1, failed: false, failReason: null, escapeRoute: 'main',
    objectivesDone: [], rank: 'B', ...extra,
  };
}

describe('Tages-Variante', () => {
  it('Seed ist pro Tag und Mission fest, wechselt aber mit Tag und Mission', () => {
    expect(dateKey(new Date(2026, 11, 3, 23, 59))).toBe('2026-12-03');
    expect(dailySeed('2026-12-20', 'm01-lindenhof')).toBe(dailySeed('2026-12-20', 'm01-lindenhof'));
    expect(dailySeed('2026-12-20', 'm01-lindenhof')).not.toBe(dailySeed('2026-12-21', 'm01-lindenhof'));
    expect(dailySeed('2026-12-20', 'm01-lindenhof')).not.toBe(dailySeed('2026-12-20', 'm03-kronberg'));
  });

  it('erster Abschluss des Tages zahlt den Bonus, der zweite nicht, am nächsten Tag wieder', () => {
    const s = newCampaign();
    const a = applyDebrief(s, debrief(), { ziptiesUsed: 0, dailyDate: '2026-12-20' });
    expect(a.dailyBonus).toBe(Math.round(20000 * DAILY_BONUS)); // Bonus auf den Anteil nach dem Hehler
    expect(applyDebrief(s, debrief(), { ziptiesUsed: 0, dailyDate: '2026-12-20' }).dailyBonus).toBe(0);
    expect(applyDebrief(s, debrief(), { ziptiesUsed: 0, dailyDate: '2026-12-21' }).dailyBonus).toBeGreaterThan(0);
    expect(s.daily).toEqual({ date: '2026-12-21', done: ['m01-lindenhof'] });
  });

  it('kein Bonus ohne Tages-Modus oder bei Fehlschlag', () => {
    const s = newCampaign();
    expect(applyDebrief(s, debrief(), { ziptiesUsed: 0 }).dailyBonus).toBe(0);
    expect(applyDebrief(s, debrief({ failed: true, failReason: 'arrested' }), { ziptiesUsed: 0, dailyDate: '2026-12-20' }).dailyBonus).toBe(0);
    expect(s.daily.done).toEqual([]);
  });

  it('Spielstand: Tagesstand bleibt erhalten, Unsinn wird verworfen', () => {
    const s = newCampaign();
    applyDebrief(s, debrief(), { ziptiesUsed: 0, dailyDate: '2026-12-20' });
    expect(deserialize(serialize(s)).daily).toEqual({ date: '2026-12-20', done: ['m01-lindenhof'] });
    const bad = JSON.parse(serialize(s));
    bad.daily = { date: 'gestern', done: ['x'] };
    expect(deserialize(JSON.stringify(bad)).daily).toEqual({ date: '', done: [] });
    bad.daily = { date: '2026-12-20', done: ['m99', 'm01-lindenhof', 'm01-lindenhof'] };
    expect(deserialize(JSON.stringify(bad)).daily.done).toEqual(['m01-lindenhof']);
  });
});
