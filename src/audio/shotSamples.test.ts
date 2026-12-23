import { describe, expect, it } from 'vitest';
import { leadIn, SHOT_SAMPLE, SHOT_TAKES, shotSample, shotUrl } from './shotSamples';
import { WEAPON_SOUND } from './sound';

describe('Schussaufnahmen', () => {
  it('jede Waffe hat drei vorhandene Aufnahmen', () => {
    expect(Object.keys(SHOT_SAMPLE).sort()).toEqual(Object.keys(WEAPON_SOUND).sort());
    for (const [id, s] of Object.entries(SHOT_SAMPLE)) for (let i = 0; i < SHOT_TAKES; i++) expect(shotUrl(s.source, i), `${id} ${i}`).toBeTruthy();
  });

  it('zwei Waffen klingen nie genau gleich', () => {
    const keys = Object.values(SHOT_SAMPLE).map((s) => `${s.source}:${s.rate}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('schneidet Stille vor dem Knall ab und kommt ohne geladene Aufnahme aus', () => {
    const d = new Float32Array(3000);
    d[1500] = 0.8;
    expect(leadIn(d)).toBe(1480);
    expect(leadIn(new Float32Array(10))).toBe(0);
    expect(shotSample('ak47')).toBeNull();
  });
});
