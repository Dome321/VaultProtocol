import { describe, expect, it } from 'vitest';
import type { Debrief } from './heist';
import { applyDebrief, deserialize, newCampaign, serialize } from './campaign';
import { compareEntries, insertEntry, LEADERBOARD_SIZE, sanitizeBoards, type LeaderEntry } from './leaderboard';

function debrief(extra: Partial<Debrief> = {}): Debrief {
  return {
    missionId: 'm01-lindenhof', timeSeconds: 900, loot: 50000, maxLoot: 175000, ghost: false, timesSpotted: 1,
    takedowns: 1, pagersUsed: 0, kills: 0, civiliansKilled: 0, hostages: 0, policeStage: 1, failed: false, failReason: null, escapeRoute: 'main',
    objectivesDone: [], rank: 'B', ...extra,
  };
}

const e = (over: Partial<LeaderEntry> = {}): LeaderEntry => ({ rank: 'B', loot: 10000, time: 300, ghost: false, difficulty: 'normal', date: '', ...over });

describe('Bestenliste', () => {
  it('sortiert nach Rang, dann Beute, dann Zeit', () => {
    expect(compareEntries(e({ rank: 'A' }), e({ rank: 'B', loot: 99999 }))).toBeLessThan(0);
    expect(compareEntries(e({ loot: 20000 }), e({ loot: 10000, time: 1 }))).toBeLessThan(0);
    expect(compareEntries(e({ time: 100 }), e({ time: 200 }))).toBeLessThan(0);
  });

  it('hält höchstens fünf Plätze und meldet den erreichten Platz', () => {
    const list: LeaderEntry[] = [];
    for (let i = 0; i < LEADERBOARD_SIZE; i++) expect(insertEntry(list, e({ loot: 1000 * (i + 1) }))).toBe(1);
    expect(list.map((x) => x.loot)).toEqual([5000, 4000, 3000, 2000, 1000]);
    expect(insertEntry(list, e({ loot: 500 }))).toBeNull();
    expect(insertEntry(list, e({ loot: 3500 }))).toBe(3);
    expect(list).toHaveLength(LEADERBOARD_SIZE);
    expect(list.at(-1)!.loot).toBe(2000);
  });

  it('gleichwertiger neuer Eintrag landet hinter dem älteren', () => {
    const list = [e({ date: '2026-12-01' })];
    expect(insertEntry(list, e({ date: '2026-12-21' }))).toBe(2);
  });

  it('Kampagne trägt nur geglückte Einsätze ein, mit Schwierigkeits-Beute und Datum', () => {
    const s = newCampaign();
    const p1 = applyDebrief(s, debrief({ missionId: 'm01-lindenhof', loot: 20000, rank: 'A', difficulty: 'hard', timeSeconds: 245.4 }), { ziptiesUsed: 0, playedOn: '2026-12-21' });
    expect(p1.boardPlace).toBe(1);
    const p2 = applyDebrief(s, debrief({ missionId: 'm01-lindenhof', failed: true, failReason: 'arrested', rank: 'D' }), { ziptiesUsed: 0 });
    expect(p2.boardPlace).toBeNull();
    const board = s.boards['m01-lindenhof'];
    expect(board).toHaveLength(1);
    expect(board[0]).toMatchObject({ rank: 'A', loot: p1.loot, time: 245, difficulty: 'hard', date: '2026-12-21' });
    expect(deserialize(serialize(s)).boards).toEqual(s.boards);
  });

  it('bereinigt kaputte Spielstände', () => {
    const raw = { m01: [e({ loot: 1 }), { rank: 'X' }, e({ loot: 5, date: 'gestern' }), e({ loot: 9 })], m02: 'kaputt' };
    expect(sanitizeBoards(raw)).toEqual({ m01: [e({ loot: 9 }), e({ loot: 1 })] });
    expect(sanitizeBoards(null)).toEqual({});
  });
});
