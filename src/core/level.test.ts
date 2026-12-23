import { describe, expect, it } from 'vitest';
import { ContractDesk, type ContractFacts } from './contracts';
import { gainXp, lentShare, levelOf, levelReward, MAX_LEVEL, titleOf, xpAt, xpLines } from './level';
import { Rng } from './math';

const facts = (f: Partial<ContractFacts> = {}): ContractFacts => ({ loud: false, requiredDone: false, secured: 0, left: 4, tied: 0, free: 0, maxLoot: 50000, ...f });

describe('Stufen', () => {
  it('steigen an den festen Grenzen und enden bei der höchsten', () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(xpAt(2) - 1)).toBe(1);
    expect(levelOf(xpAt(2))).toBe(2);
    expect(levelOf(1e9)).toBe(MAX_LEVEL);
    expect(titleOf(1)).not.toBe(titleOf(MAX_LEVEL));
  });
  it('zahlt jede übersprungene Stufe aus', () => {
    const s = { xp: 0, balance: 100 };
    const g = gainXp(s, [{ label: 'x', xp: xpAt(4) }]);
    expect(g.level).toBe(4);
    expect(s.balance).toBe(100 + levelReward(2) + levelReward(3) + levelReward(4));
  });
  it('der erste gelungene Überfall bringt die zweite Stufe, ein verlorener bringt auch etwas', () => {
    const sum = (failed: boolean) => xpLines({ failed, loot: 12000, ghost: false, timesSpotted: 1, civiliansKilled: 0 }, 1).reduce((n, l) => n + l.xp, 0);
    expect(levelOf(sum(false))).toBe(2);
    expect(sum(true)).toBeGreaterThan(30);
    expect(sum(true)).toBeLessThan(sum(false));
  });
  it('geliehene Ausrüstung zahlt einen begrenzten Anteil', () => {
    expect(lentShare(8000)).toBe(2000);
    expect(lentShare(900000)).toBe(20000);
  });
});

describe('Funkaufträge', () => {
  it('kommen nach einer Weile, zählen mit und zahlen aus', () => {
    const d = new ContractDesk(new Rng(1));
    const f = facts({ loud: true });
    expect(d.update(30, f)).toBeNull();
    expect(d.update(10, f)).toBe('offer');
    expect(d.active!.kind).toBe('tempo');
    expect(d.update(1, { ...f, secured: 1 })).toBeNull();
    expect(d.active!.progress).toBe(1);
    expect(d.update(1, { ...f, secured: 2 })).toBe('done');
    expect(d.earned).toBe(3000);
    expect(d.active).toBeNull();
  });
  it('„ohne Alarm“ scheitert sofort bei Alarm und gelingt nach Ablauf', () => {
    const run = (loud: boolean) => {
      const d = new ContractDesk(new Rng(1));
      d.update(40, facts({ left: 0 }));
      expect(d.active!.kind).toBe('leise');
      return d.update(61, facts({ left: 0, loud }));
    };
    expect(run(true)).toBe('failed');
    expect(run(false)).toBe('done');
  });
  it('verfallen nach Ablauf und bieten nichts Unmögliches an', () => {
    const d = new ContractDesk(new Rng(1));
    expect(d.update(40, facts({ loud: true, left: 0 }))).toBeNull();
    d.update(10, facts({ loud: true }));
    expect(d.update(200, facts({ loud: true }))).toBe('failed');
  });
});
