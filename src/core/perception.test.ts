import { describe, expect, it } from 'vitest';
import { vec3 } from './math';
import { canHear, stepDetection, visibilityRate, type VisionInput } from './perception';

const base: VisionInput = {
  observerPos: vec3(0, 1.6, 0),
  observerFacing: vec3(0, 0, 1),
  targetPos: vec3(0, 1, 5),
  targetStance: 'stand',
  lightLevel: 1,
  hasLineOfSight: true,
};

describe('visibilityRate', () => {
  it('ist 0 ohne Sichtlinie', () => {
    expect(visibilityRate({ ...base, hasLineOfSight: false })).toBe(0);
  });

  it('ist 0 hinter der Wache', () => {
    expect(visibilityRate({ ...base, targetPos: vec3(0, 1, -5) })).toBe(0);
  });

  it('ist 0 außerhalb der Sichtweite', () => {
    expect(visibilityRate({ ...base, targetPos: vec3(0, 1, 30) })).toBe(0);
  });

  it('peripher langsamer als zentral', () => {
    const center = visibilityRate(base);
    const side = visibilityRate({ ...base, targetPos: vec3(5, 1, 1) });
    expect(side).toBeGreaterThan(0);
    expect(side).toBeLessThan(center);
  });

  it('Ducken und Dunkelheit verlangsamen die Entdeckung', () => {
    const stand = visibilityRate(base);
    expect(visibilityRate({ ...base, targetStance: 'crouch' })).toBeLessThan(stand);
    expect(visibilityRate({ ...base, lightLevel: 0 })).toBeLessThan(stand * 0.3);
  });

  it('nah schneller als fern', () => {
    expect(visibilityRate({ ...base, targetPos: vec3(0, 1, 2) })).toBeGreaterThan(
      visibilityRate({ ...base, targetPos: vec3(0, 1, 12) }),
    );
  });

  it('kein Sofort-Alarm auf mittlere Distanz: braucht mehr als 1 s', () => {
    const rate = visibilityRate({ ...base, targetPos: vec3(0, 1, 8) });
    expect(stepDetection(0, rate, 1)).toBeLessThan(1);
  });
});

describe('stepDetection', () => {
  it('füllt und klemmt bei 1', () => {
    expect(stepDetection(0.9, 5, 1)).toBe(1);
  });
  it('baut ab ohne Sicht und klemmt bei 0', () => {
    expect(stepDetection(0.5, 0, 1)).toBeCloseTo(0.3);
    expect(stepDetection(0.1, 0, 5)).toBe(0);
  });
});

describe('canHear', () => {
  it('innerhalb des Radius hörbar', () => {
    expect(canHear(vec3(0, 0, 0), { pos: vec3(3, 0, 0), radius: 4, source: 'door' })).toBe(true);
    expect(canHear(vec3(0, 0, 0), { pos: vec3(5, 0, 0), radius: 4, source: 'door' })).toBe(false);
  });
});
