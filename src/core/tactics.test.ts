import { describe, expect, it } from 'vitest';
import { CHALLENGE_GRACE } from './guard';
import { cameraConfigFor, guardConfigFor } from './difficulty';
import { HeistSession, THREATEN, type HeistEvent, type PlayerFrameInput } from './heist';
import { vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const mission = (over: Partial<MissionDefinition> = {}): MissionDefinition => ({
  id: 'test-taktik', name: 'Test', playerStart: vec3(0, 1, 0), lightZones: [], ambientLight: 1,
  blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 40), kind: 'floor' }],
  interactables: [{ id: 'kasse', label: 'Kasse', pos: vec3(0, 1, 1), radius: 2, holdTime: 30, effect: { loot: 1000 } }],
  objectives: [], extraction: { pos: vec3(18, 0, 18), radius: 1 },
  guards: [{ id: 'Wache', pos: vec3(0, 0, 6), waypoints: [vec3(0, 0, 5.9)] }],
  ...over,
} as unknown as MissionDefinition);

const input = (over: Partial<PlayerFrameInput> = {}, pos: Vec3 = vec3(0, 1, 0)): PlayerFrameInput =>
  ({ pos, lookDir: vec3(0, 0, 1), stance: 'stand', moving: false, holdingInteract: false, ...over });

function until(s: HeistSession, i: PlayerFrameInput, type: HeistEvent['type'], max = 30): boolean {
  for (let t = 0; t < max; t += 1 / 60) if (s.update(1 / 60, i).events.some((e) => e.type === type)) return true;
  return false;
}
const publicZone = { socialZones: [{ pos: vec3(0, 0, 0), size: vec3(40, 4, 40), access: 'public' as const }] };

describe('Entdeckung in Stufen', () => {
  it('eine Wache verwarnt auf Abstand erst, bevor sie funkt', () => {
    const s = new HeistSession(mission(), () => true);
    expect(until(s, input(), 'challenged')).toBe(true);
    expect(s.status).toBe('stealth');
    expect(s.guards[0].state).toBe('investigate');
    expect(until(s, input(), 'spotted', CHALLENGE_GRACE - 0.1)).toBe(false); // Zeit zum Verschwinden
    expect(until(s, input(), 'alarm')).toBe(true); // stehen geblieben
  });

  it('nach der Verwarnung entkommt man, wenn man aus dem Blick geht', () => {
    let seen = true;
    const s = new HeistSession(mission(), () => seen);
    expect(until(s, input(), 'challenged')).toBe(true);
    seen = false;
    expect(until(s, input({}, vec3(-15, 1, -15)), 'alarm')).toBe(false);
    expect(s.guards[0].state).toBe('patrol');
  });

  it('auf „Profi“ gibt es keine Verwarnung', () => {
    expect(guardConfigFor('pro').challenges).toBe(0);
    expect(cameraConfigFor('pro').warnings).toBe(0);
    expect(guardConfigFor('hard').challenges).toBe(1);
  });
});

describe('Hände hoch', () => {
  it('stoppt den Funkspruch einmal, danach greift die Wache zum Funkgerät', () => {
    const s = new HeistSession(mission(), () => true);
    until(s, input(), 'challenged');
    until(s, input(), 'spotted');
    expect(s.guards[0].state).toBe('alarmed');
    expect(until(s, input({ shout: true }), 'guardSurrendered', 0.1)).toBe(true);
    expect(until(s, input(), 'alarm', THREATEN.seconds - 0.5)).toBe(false);
    expect(until(s, input({ shout: true }), 'guardSurrendered', 0.1)).toBe(false);
    expect(until(s, input(), 'alarm', 8)).toBe(true);
  });

  it('eine Wache mit erhobenen Händen lässt sich von vorn überwältigen', () => {
    const s = new HeistSession(mission(), () => true);
    until(s, input(), 'spotted');
    s.update(1 / 60, input({ shout: true }));
    expect(s.guards[0].knockOut()).toBe(true);
  });
});

describe('Auskundschaften', () => {
  it('als Kunde fällt man im Laden nicht auf, beim Griff in die Kasse schon', () => {
    const s = new HeistSession(mission(publicZone), () => true);
    expect(until(s, input(), 'challenged', 15)).toBe(false);
    expect(s.guards[0].detection).toBe(0);
    expect(until(s, input({ holdingInteract: true }), 'challenged', 15)).toBe(true);
  });

  it('wer jemanden anschreit, ist kein Kunde mehr und wird sofort gemeldet', () => {
    const s = new HeistSession(mission(publicZone), () => true);
    s.update(1 / 60, input({ shout: true }));
    expect(until(s, input(), 'alarm', 15)).toBe(true);
  });

  it('markiert eine Wache nach kurzem Hinsehen', () => {
    const s = new HeistSession(mission(publicZone), () => true);
    expect(until(s, input(), 'scouted', 2)).toBe(true);
    expect(s.scouted.has('Wache')).toBe(true);
  });
});
