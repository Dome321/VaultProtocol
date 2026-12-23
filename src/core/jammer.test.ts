import { describe, expect, it } from 'vitest';
import { HeistSession, JAMMER, type HeistEvent, type PlayerFrameInput } from './heist';
import { vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const floor = (x0: number, z0: number, x1: number, z1: number, y = 0) =>
  ({ pos: vec3((x0 + x1) / 2, y - 0.1, (z0 + z1) / 2), size: vec3(x1 - x0, 0.2, z1 - z0), kind: 'floor' as const });

const mission = (over: Partial<MissionDefinition> = {}): MissionDefinition => ({
  id: 'test-jammer', name: 'Test', playerStart: vec3(0, 1, 0), lightZones: [], ambientLight: 1,
  blocks: [floor(-20, -20, 20, 20)], interactables: [], objectives: [], extraction: { pos: vec3(18, 0, 18), radius: 1 },
  guards: [{ id: 'Wache', pos: vec3(-15, 0, -15), waypoints: [vec3(-15, 0, -15)] }],
  cameras: [
    { id: 'Nah', pos: vec3(0, 2.7, 6), yaw: Math.PI, pitch: 0.3, sweep: 0, sweepSpeed: 0 },
    { id: 'Fern', pos: vec3(18, 2.7, 18), yaw: 0, pitch: 0.3, sweep: 0, sweepSpeed: 0 },
  ],
  ...over,
} as unknown as MissionDefinition);

const input = (over: Partial<PlayerFrameInput> = {}, pos: Vec3 = vec3(0, 1, 0)): PlayerFrameInput =>
  ({ pos, lookDir: vec3(0, 0, 1), stance: 'crouch', moving: false, holdingInteract: false, ...over });

function run(s: HeistSession, seconds: number, i: PlayerFrameInput): HeistEvent[] {
  const ev: HeistEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) ev.push(...s.update(1 / 60, i).events);
  return ev;
}

describe('Handstörsender', () => {
  it('legt nur nahe Kameras lahm, lädt danach und lässt sie wieder an', () => {
    const s = new HeistSession(mission(), () => true, undefined, { loadout: ['jammer'] });
    const [nah, fern] = s.cameras;
    const ev = s.update(1 / 60, input({ jammer: true })).events;
    expect(ev.find((e) => e.type === 'camerasJammed')).toMatchObject({ cameras: ['Nah'], noticed: null });
    expect(nah.state).toBe('off');
    expect(fern.state).toBe('active');
    // Mitten im Bild der gestörten Kamera: keine Entdeckung
    run(s, JAMMER.seconds - 1, input({ stance: 'stand' }, vec3(0, 1, 2)));
    expect(nah.detection).toBe(0);
    expect(s.jammerCooldown).toBeGreaterThan(0);
    run(s, 1.5, input({}, vec3(0, 1, -10)));
    expect(nah.state).toBe('active');
    s.update(1 / 60, input({ jammer: true }));
    expect(nah.state).toBe('active'); // lädt noch
  });

  it('beim zweiten Mal sieht eine Wache nach', () => {
    const s = new HeistSession(mission(), () => false, undefined, { loadout: ['jammer'] });
    s.update(1 / 60, input({ jammer: true }));
    run(s, JAMMER.seconds + JAMMER.recharge + 0.5, input());
    const ev = s.update(1 / 60, input({ jammer: true })).events;
    expect(ev.find((e) => e.type === 'camerasJammed')).toMatchObject({ noticed: 'Wache' });
    expect(s.guards[0].state).toBe('investigate');
  });

  it('rettet einen, solange der Operator noch prüft, aber eine Wache kommt', () => {
    const s = new HeistSession(mission(), () => true, undefined, { loadout: ['jammer'] });
    const look = input({ stance: 'stand' }, vec3(0, 1, 3));
    for (let i = 0; i < 600 && s.cameras[0].state !== 'alarmed'; i++) s.update(1 / 60, look);
    expect(s.cameras[0].state).toBe('alarmed');
    run(s, 1, look);
    const ev = s.update(1 / 60, input({ jammer: true, stance: 'stand' }, vec3(0, 1, 3))).events;
    expect(ev.find((e) => e.type === 'camerasJammed')).toMatchObject({ cameras: ['Nah'], noticed: 'Wache' });
    run(s, 5, input({}, vec3(0, 1, -8)));
    expect(s.status).toBe('stealth');
  });

  it('ohne Gerät und ohne Kamera in Reichweite passiert nichts', () => {
    const none = new HeistSession(mission(), () => true, undefined, { loadout: [] });
    none.update(1 / 60, input({ jammer: true }));
    expect(none.cameras[0].state).toBe('active');
    const s = new HeistSession(mission(), () => true, undefined, { loadout: ['jammer'] });
    const ev = s.update(1 / 60, input({ jammer: true }, vec3(-18, 1, -4))).events;
    expect(ev.find((e) => e.type === 'camerasJammed')).toMatchObject({ cameras: [] });
    expect(s.jammerCooldown).toBe(0);
  });
});

describe('Obergeschoss', () => {
  const up = mission({
    storeys: [0, 5],
    blocks: [floor(-20, -20, 20, 20), floor(-20, -20, 20, 20, 5)],
    guards: [{ id: 'Oben', pos: vec3(0, 5, 3), waypoints: [vec3(0, 5, 3)] }],
    civilians: [{ id: 'Gast', pos: vec3(6, 5, 0), yaw: Math.PI }],
    cameras: [],
  } as unknown as Partial<MissionDefinition>);

  it('Wache überwältigen, Pager beantworten, schultern; Gast fesseln', () => {
    const s = new HeistSession(up, () => true, undefined, { loadout: ['zipties'] });
    s.guards[0].facing = vec3(0, 0, 1);
    const at = vec3(0, 6, 1.9);
    run(s, 3, input({ holdingInteract: true }, at));
    expect(s.guards[0].conscious).toBe(false);
    s.update(1 / 60, input({}, at));
    run(s, 4, input({ holdingInteract: true }, at));
    expect(s.pagersUsed).toBe(1);
    s.update(1 / 60, input({}, at));
    run(s, 4, input({ holdingInteract: true }, at));
    expect(s.carriedBody).toBe('Oben');

    const c = new HeistSession(up, () => true, undefined, { loadout: ['zipties'] });
    c.guards[0].knockOut();
    const by = vec3(6, 6, -1.4);
    c.update(1 / 60, input({ shout: true }, by));
    run(c, 2, input({ holdingInteract: true }, by));
    expect(c.civilians[0].state).toBe('tied');
  });
});
