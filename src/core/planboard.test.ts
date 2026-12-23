import { describe, expect, it } from 'vitest';
import { applyPlan, cleanBoard, cleanOp, markDistance, newBoard, planEmpty, planOf, PLAN_LIMITS, thinPoints, type PlanBoard } from './planboard';

const me = { index: 1, name: 'Mika' };
const run = (b: PlanBoard, ...ops: unknown[]): PlanBoard => {
  for (const o of ops) {
    const op = cleanOp(o);
    if (op) applyPlan(b, op, me);
  }
  return b;
};
const sign = (id: string, extra: object = {}) => ({ do: 'mark', mark: { id, kind: 'sign', symbol: 'warten', color: 1, x: 1, z: 2, ...extra } });

describe('Planungstafel', () => {
  it('hält je Mission einen eigenen Plan', () => {
    const b = run(newBoard('m01'), sign('a'), { do: 'mission', mission: 'm02' }, { do: 'approach', approach: 'laut' });
    expect(planOf(b, 'm01').marks).toHaveLength(1);
    expect(planOf(b)).toMatchObject({ approach: 'laut', marks: [] });
    expect(planEmpty(planOf(b, 'm05'))).toBe(true);
  });

  it('ersetzt Markierungen mit gleicher Kennung und radiert einzeln oder alles', () => {
    const b = run(newBoard('m01'), sign('a'), sign('b'), sign('a', { x: 9 }));
    expect(planOf(b).marks.map((m) => [m.id, m.kind === 'sign' && m.x])).toEqual([['a', 9], ['b', 1]]);
    run(b, { do: 'erase', ids: ['a'] });
    expect(planOf(b).marks.map((m) => m.id)).toEqual(['b']);
    run(b, { do: 'note', text: ' Los ' }, { do: 'clear' });
    expect(planOf(b).marks).toEqual([]);
    expect(planOf(b).notes).toEqual([{ name: 'Mika', by: 1, text: 'Los' }]);
  });

  it('ordnet Schritte und Rollen', () => {
    const step = (id: string, who: unknown = null) => ({ do: 'step', step: { id, text: id, who } });
    const b = run(newBoard('m01'), step('a'), step('b', 2), step('c', 7), { do: 'moveStep', id: 'c', by: -1 }, { do: 'moveStep', id: 'a', by: -1 }, { do: 'role', slot: 3, role: 'techniker' });
    expect(planOf(b).steps.map((s) => [s.id, s.who])).toEqual([['a', null], ['c', null], ['b', 2]]);
    expect(planOf(b).roles[3]).toBe('techniker');
    run(b, { do: 'dropStep', id: 'c' });
    expect(planOf(b).steps).toHaveLength(2);
  });

  it('verwirft Unsinn von fremden Rechnern', () => {
    for (const bad of [
      null, 'x', {}, { do: 'mark' }, sign('a', { x: NaN }), sign('a', { x: 1e9 }), sign('a', { symbol: 'logo' }), sign('<b>'),
      { do: 'mark', mark: { id: 'a', kind: 'stroke', pts: [1, 2, 3] } }, { do: 'mark', mark: { id: 'a', kind: 'stroke', pts: [1, 2, 'x', 4] } },
      { do: 'mark', mark: { id: 'a', kind: 'text', text: '  ', x: 0, z: 0 } }, { do: 'role', slot: 9, role: 'techniker' }, { do: 'note', text: '\n' }, { do: 'moveStep', id: 'a', by: 5 },
    ]) expect(cleanOp(bad), JSON.stringify(bad)).toBeNull();
    const b = newBoard('m01');
    for (let i = 0; i < PLAN_LIMITS.marks + 50; i++) run(b, sign(`m${i}`));
    for (let i = 0; i < PLAN_LIMITS.notes + 5; i++) run(b, { do: 'note', text: `n${i}` });
    expect(planOf(b).marks).toHaveLength(PLAN_LIMITS.marks);
    expect(planOf(b).notes).toHaveLength(PLAN_LIMITS.notes);
    expect(planOf(b).notes[0].text).toBe('n5');
  });

  it('übersteht Speichern und Laden', () => {
    const b = run(newBoard('m01'), sign('a'), { do: 'fallback', text: 'Alle zum Wagen' }, { do: 'note', text: 'Hallo' }, { do: 'mark', mark: { id: 's', kind: 'stroke', arrow: true, color: 5, pts: [0, 0, 3, 4] } });
    expect(cleanBoard(JSON.parse(JSON.stringify(b)), 'x')).toEqual(b);
    expect(cleanBoard('kaputt', 'm03')).toEqual(newBoard('m03'));
    expect(cleanBoard({ mission: 'm01', plans: { m01: { marks: [{}, 5], roles: 'x' } } }, 'x').plans.m01).toMatchObject({ marks: [], roles: ['frei', 'frei', 'frei', 'frei'] });
  });

  it('dünnt Striche aus und findet sie beim Radieren', () => {
    const straight = Array.from({ length: 50 }, (_, i) => [i * 0.1, 0]).flat();
    expect(thinPoints(straight)).toEqual([0, 0, 4.9, 0].map((v) => expect.closeTo(v, 6)));
    expect(thinPoints([0, 0, 1, 0, 1, 1])).toHaveLength(6);
    const m = { id: 'a', kind: 'stroke', color: 0, arrow: false, pts: [0, 0, 4, 0, 4, 4] } as const;
    expect(markDistance({ ...m, pts: [...m.pts] }, 2, 1)).toBeCloseTo(1);
    expect(markDistance({ ...m, pts: [...m.pts] }, 5, 3)).toBeCloseTo(1);
  });
});
