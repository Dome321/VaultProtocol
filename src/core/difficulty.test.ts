import { describe, expect, it } from 'vitest';
import { HeistSession, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';
import { applyDebrief, deserialize, newCampaign, serialize, setDifficulty } from './campaign';
import { DIFFICULTIES } from './difficulty';

const DT = 1 / 60;

function arena(): MissionDefinition {
  return {
    id: 'test-diff', name: 'Arena', playerStart: vec3(0, 1, 0), objectives: [],
    blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 40), kind: 'floor' }],
    interactables: [],
    guards: [{ id: 'Wache', pos: vec3(0, 0, 8), waypoints: [vec3(0, 0, 8)] }],
    cameras: [], lightZones: [], ambientLight: 0.8,
    sweepers: [{ id: 'IR', kind: 'motion', path: [vec3(10, 0, 0)], speed: 0, radius: 3, height: 3, fillTime: 1.5 }],
    extraction: { pos: vec3(0, 0, -15), radius: 1.5 },
    police: { entries: [vec3(0, 0, -15)], arrival: 40 },
    maxPagers: 2,
  };
}

function at(pos: Vec3, look: Vec3): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'stand', moving: false, holdingInteract: false };
}

/** Sekunden, bis die Wache den Spieler (in 6 m vor ihr) voll erkannt hat. */
function timeToSpot(difficulty: 'normal' | 'hard' | 'pro'): number {
  const s = new HeistSession(arena(), () => true, undefined, { difficulty });
  const g = s.guards[0];
  g.facing = vec3(0, 0, -1);
  let t = 0;
  while (g.detection < 1 && t < 10) {
    s.update(DT, at(vec3(0, 1, 2), vec3(0, 1, 8)));
    t += DT;
  }
  return t;
}

describe('Schwierigkeitsgrade', () => {
  it('Wachen erkennen auf Schwer und Profi schneller', () => {
    const n = timeToSpot('normal');
    const h = timeToSpot('hard');
    const p = timeToSpot('pro');
    expect(h).toBeLessThan(n);
    expect(p).toBeLessThan(h);
  });

  it('weniger Pager, frühere Polizei, schnellere Sensoren', () => {
    const n = new HeistSession(arena(), () => true);
    const p = new HeistSession(arena(), () => true, undefined, { difficulty: 'pro' });
    expect(n.maxPagers).toBe(2);
    expect(p.maxPagers).toBe(0);
    expect(p.police.cfg.arrival).toBe(40 - DIFFICULTIES.pro.policeEarlier);
    expect(p.sweepers[0].fillTime).toBeLessThan(n.sweepers[0].fillTime);
    expect(p.debrief().difficulty).toBe('pro');
  });

  it('Kampagne: Beute-Multiplikator und gespeicherte Auswahl', () => {
    const c = newCampaign();
    expect(c.difficulty).toBe('normal');
    setDifficulty(c, 'hard');
    expect(deserialize(serialize(c)).difficulty).toBe('hard');
    expect(deserialize(JSON.stringify({ ...JSON.parse(serialize(c)), difficulty: 'unmöglich' })).difficulty).toBe('normal');
    const s = new HeistSession(arena(), () => true, undefined, { difficulty: 'hard' });
    const p = applyDebrief(c, { ...s.debrief(), missionId: 'm01-lindenhof', loot: 100000, failed: false, failReason: null, takedowns: 1, timeSeconds: 900, ghost: false }, { ziptiesUsed: 0 });
    expect(p.loot).toBe(125000);
  });
});
