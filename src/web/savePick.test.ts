import { describe, expect, it } from 'vitest';
import { pickSave, savedAt } from './savePick';

const save = (at: number, xp: number): string => JSON.stringify({ at, items: { 'vaultprotocol.campaign': JSON.stringify({ xp }) } });

describe('Spielstand wählen', () => {
  it('nimmt, was da ist', () => {
    expect(pickSave(null, null, 0, 99).save).toBeNull();
    expect(pickSave(save(5, 1), null, 0, 99).save).toBe(save(5, 1));
    expect(pickSave(null, save(5, 1), 0, 99).save).toBe(save(5, 1));
    expect(pickSave('{kaputt', save(5, 1), 0, 99).save).toBe(save(5, 1));
  });
  it('nimmt den Stand vom anderen PC, wenn hier nichts Neues passiert ist', () => {
    expect(pickSave(save(10, 50), save(20, 60), 10, 99)).toEqual({ save: save(20, 60), lost: null });
  });
  it('behält den hiesigen Stand, wenn die Cloud ihn schon kannte', () => {
    expect(pickSave(save(30, 70), save(20, 60), 20, 99)).toEqual({ save: save(30, 70), lost: null });
  });
  it('überschreibt weit Fortgeschrittenes nicht mit einem jüngeren Neuanfang', () => {
    const r = pickSave(save(90, 5), save(20, 9000), 0, 99);
    expect(savedAt(r.save)).toBe(99);
    expect(r.save).toContain('9000');
    expect(r.lost).toBe(save(90, 5));
  });
  it('hebt bei einem Konflikt den schwächeren Stand auf', () => {
    expect(pickSave(save(90, 9000), save(80, 5), 20, 99)).toEqual({ save: save(90, 9000), lost: save(80, 5) });
  });
});
