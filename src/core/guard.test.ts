import { describe, expect, it } from 'vitest';
import { Guard, type GuardEvent, type GuardSenses } from './guard';
import { vec3 } from './math';

const hidden: GuardSenses = {
  playerPos: vec3(0, 0, -50),
  playerStance: 'stand',
  lightLevel: 1,
  hasLineOfSight: false,
  noises: [],
};

function run(g: Guard, seconds: number, senses: GuardSenses, dt = 1 / 60): GuardEvent[] {
  const all: GuardEvent[] = [];
  for (let t = 0; t < seconds; t += dt) all.push(...g.update(dt, senses));
  return all;
}

describe('Guard', () => {
  it('patrouilliert zwischen Wegpunkten', () => {
    const g = new Guard('w1', vec3(0, 0, 0), [vec3(0, 0, 4), vec3(0, 0, 0)]);
    run(g, 3.5, hidden);
    expect(g.pos.z).toBeCloseTo(4, 1);
    expect(g.state).toBe('patrol');
    run(g, 6, hidden);
    expect(g.pos.z).toBeLessThan(1);
  });

  it('wird bei Sichtkontakt erst misstrauisch, nicht sofort alarmiert', () => {
    const g = new Guard('w1', vec3(0, 0, 0), []);
    const seen: GuardSenses = { ...hidden, playerPos: vec3(0, 0, 10), hasLineOfSight: true };
    run(g, 1.2, seen);
    expect(g.state).toBe('suspicious');
    expect(g.detection).toBeLessThan(1);
  });

  it('wird bei anhaltendem Sichtkontakt alarmiert und funkt nach Verzögerung', () => {
    const g = new Guard('w1', vec3(0, 0, 0), []);
    const seen: GuardSenses = { ...hidden, playerPos: vec3(0, 0, 4), hasLineOfSight: true };
    const events = run(g, 10, seen);
    expect(g.state).toBe('alarmed');
    const spotted = events.findIndex((e) => e.type === 'spotted');
    const alarm = events.findIndex((e) => e.type === 'alarmRaised');
    expect(spotted).toBeGreaterThanOrEqual(0);
    expect(alarm).toBeGreaterThan(spotted);
    expect(events.filter((e) => e.type === 'alarmRaised')).toHaveLength(1);
  });

  it('geht einem Geräusch nach, sieht sich um und kehrt zur Patrouille zurück', () => {
    const g = new Guard('w1', vec3(0, 0, 0), [vec3(0, 0, 0)]);
    g.update(1 / 60, { ...hidden, noises: [{ pos: vec3(3, 0, 0), radius: 6, source: 'door' }] });
    expect(g.state).toBe('suspicious');
    run(g, 3, hidden);
    expect(g.state).toBe('investigate');
    run(g, 3, hidden);
    expect(g.pos.x).toBeGreaterThan(2.3); // bleibt ~0,6 m vor dem Punkt stehen
    run(g, 5, hidden);
    expect(g.state).toBe('patrol');
  });

  it('kurzer Blickkontakt verfliegt wieder (Balken baut ab)', () => {
    const g = new Guard('w1', vec3(0, 0, 0), []);
    run(g, 0.3, { ...hidden, playerPos: vec3(0, 0, 12), hasLineOfSight: true });
    const peak = g.detection;
    run(g, 2, hidden);
    expect(g.detection).toBeLessThan(peak);
  });
});

describe('Guard – Takedown & Bewusstlose', () => {
  it('bewusstlose Wache tut nichts mehr', () => {
    const g = new Guard('w1', vec3(0, 0, 0), [vec3(0, 0, 5)]);
    expect(g.knockOut()).toBe(true);
    expect(run(g, 3, { ...hidden, playerPos: vec3(0, 0, 3), hasLineOfSight: true })).toHaveLength(0);
    expect(g.pos.z).toBe(0);
  });

  it('alarmierte Wache kann nicht überwältigt werden', () => {
    const g = new Guard('w1', vec3(0, 0, 0), []);
    run(g, 4, { ...hidden, playerPos: vec3(0, 0, 3), hasLineOfSight: true });
    expect(g.state).toBe('alarmed');
    expect(g.knockOut()).toBe(false);
  });

  it('findet einen Bewusstlosen im Sichtfeld → sofort alarmiert', () => {
    const g = new Guard('w1', vec3(0, 0, 0), []);
    const ev = g.update(1 / 60, { ...hidden, bodies: [vec3(0, 0.3, 6)] });
    expect(ev.some((e) => e.type === 'bodyFound')).toBe(true);
    expect(g.state).toBe('alarmed');
  });

  it('Bewusstloser hinter der Wache wird nicht bemerkt', () => {
    const g = new Guard('w1', vec3(0, 0, 0), []);
    g.update(1 / 60, { ...hidden, bodies: [vec3(0, 0.3, -6)] });
    expect(g.state).toBe('patrol');
  });
});
