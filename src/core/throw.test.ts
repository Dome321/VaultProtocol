import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { distanceXZ, normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;

function hall(extra: Partial<MissionDefinition> = {}): MissionDefinition {
  return {
    id: 'test-throw', name: 'Halle', playerStart: vec3(0, 1, 0), objectives: [],
    blocks: [
      { pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 40), kind: 'floor' },
      { pos: vec3(-6, 2, 0), size: vec3(0.3, 4, 20), kind: 'wall' },
    ],
    interactables: [],
    // Wache steht 10 m entfernt mit dem Rücken zum Spieler
    guards: [{ id: 'Wache', pos: vec3(0, 0, 14), waypoints: [vec3(0, 0, 14), vec3(0, 0, 18)] }],
    lightZones: [], ambientLight: 0.2,
    extraction: { pos: vec3(0, 0, -15), radius: 1.5 },
    ...extra,
  };
}

function at(pos: Vec3, look: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'crouch', moving: false, holdingInteract: false, ...extra };
}

/** Sichtlinie: Wand bei x = −6 blockiert. */
const los = (a: Vec3, b: Vec3) => !((a.x > -6) !== (b.x > -6));

describe('Ablenkungswurf', () => {
  it('Münze landet in Blickrichtung, Wache in Hörweite geht nachsehen', () => {
    // Spieler hinter Deckung: die Wache (z > 5) sieht nicht zu ihm (z < 1) hinüber
    const covered = (a: Vec3, b: Vec3) => los(a, b) && !(a.z > 5 && b.z < 1) && !(b.z > 5 && a.z < 1 && a.y > 1.4 && b.y > 1.4);
    const s = new HeistSession(hall(), covered);
    const ev = s.update(DT, at(vec3(0, 1, 0), vec3(0, 1, 10), { throwItem: true })).events;
    const thrown = ev.find((e) => e.type === 'itemThrown') as Extract<HeistEvent, { type: 'itemThrown' }>;
    expect(thrown.remaining).toBe(2);
    expect(thrown.at.z).toBeGreaterThan(8);
    expect(s.guards[0].state).toBe('suspicious');
    let closest = Infinity;
    for (let t = 0; t < 12; t += DT) {
      s.update(DT, at(vec3(0, 1, 0), vec3(0, 1, 10)));
      closest = Math.min(closest, distanceXZ(s.guards[0].pos, thrown.at));
    }
    expect(closest).toBeLessThan(1);
    expect(s.status).toBe('stealth');
  });

  it('fliegt nicht durch Wände und ist begrenzt', () => {
    const s = new HeistSession(hall({ throwables: 2 }), los);
    const out: HeistEvent[] = [];
    for (let i = 0; i < 4; i++) {
      out.push(...s.update(DT, at(vec3(0, 1, 0), vec3(-10, 1, 0), { throwItem: true })).events);
      s.update(DT, at(vec3(0, 1, 0), vec3(-10, 1, 0)));
    }
    const throws = out.filter((e) => e.type === 'itemThrown') as Extract<HeistEvent, { type: 'itemThrown' }>[];
    expect(throws).toHaveLength(2);
    for (const t of throws) expect(t.at.x).toBeGreaterThan(-6);
    expect(s.throwables).toBe(0);
  });
});
