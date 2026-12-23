import { describe, expect, it } from 'vitest';
import { Guard } from './guard';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { distanceXZ, normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;

function yard(): MissionDefinition {
  return {
    id: 'test-search', name: 'Hof', playerStart: vec3(0, 1, 0), objectives: [],
    blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(60, 0.2, 60), kind: 'floor' }],
    interactables: [{ id: 'bell', label: 'Alarm', pos: vec3(0, 1, 1.5), radius: 2, holdTime: 0.5, effect: { disableSensors: 'x' } }],
    guards: [{ id: 'Fern', pos: vec3(20, 0, 20), waypoints: [vec3(20, 0, 20), vec3(22, 0, 20)] }],
    lightZones: [], ambientLight: 0.5,
    extraction: { pos: vec3(0, 0, -25), radius: 1.5 },
    police: { entries: [vec3(0, 0, -25)], arrival: 300 },
  };
}

function at(pos: Vec3, look: Vec3): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'stand', moving: false, holdingInteract: false };
}

function loudSession(): HeistSession {
  const s = new HeistSession(yard(), () => false);
  // Alarm von außen (z. B. Zivilist am Knopf)
  (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Test');
  return s;
}

describe('Suchtrupp im Alarm', () => {
  it('Zentrale schickt patrouillierende Wachen zur letzten bekannten Position', () => {
    const s = loudSession();
    const events: HeistEvent[] = [];
    for (let t = 0; t < 1; t += DT) events.push(...s.update(DT, at(vec3(0, 1, 0), vec3(0, 1, 5))).events);
    const party = events.find((e) => e.type === 'searchParty');
    expect(party).toMatchObject({ type: 'searchParty', guards: ['Fern'] });
    expect(s.guards[0].state).toBe('investigate');
    const start = distanceXZ(s.guards[0].pos, vec3(0, 0, 0));
    for (let t = 0; t < 8; t += DT) s.update(DT, at(vec3(0, 1, 0), vec3(0, 1, 5)));
    expect(distanceXZ(s.guards[0].pos, vec3(0, 0, 0))).toBeLessThan(start - 8);
  });

  it('ohne Alarm kein Suchtrupp', () => {
    const s = new HeistSession(yard(), () => false);
    const events: HeistEvent[] = [];
    for (let t = 0; t < 6; t += DT) events.push(...s.update(DT, at(vec3(0, 1, 0), vec3(0, 1, 5))).events);
    expect(events.some((e) => e.type === 'searchParty')).toBe(false);
    expect(s.guards[0].state).toBe('patrol');
  });
});

describe('Alarmierte Wache rückt vor', () => {
  it('nach dem Funkspruch und 3 s ohne Sicht läuft sie zur letzten bekannten Position', () => {
    const g = new Guard('W', vec3(0, 0, 0), [vec3(0, 0, 0)]);
    g.facing = vec3(0, 0, 1);
    const senses = (los: boolean) => ({
      playerPos: vec3(0, 1, 6), playerStance: 'stand' as const, lightLevel: 1, hasLineOfSight: los, noises: [], bodies: [],
    });
    for (let t = 0; t < 5 && g.state !== 'alarmed'; t += DT) g.update(DT, senses(true));
    expect(g.state).toBe('alarmed');
    for (let t = 0; t < 3; t += DT) g.update(DT, senses(true)); // Funkspruch abwarten
    const before = { ...g.pos };
    for (let t = 0; t < 2.5; t += DT) g.update(DT, senses(false));
    expect(distanceXZ(g.pos, before)).toBeLessThan(0.05); // noch abwartend
    for (let t = 0; t < 4; t += DT) g.update(DT, senses(false));
    expect(distanceXZ(g.pos, vec3(0, 0, 6))).toBeLessThan(1.5);
  });
});
