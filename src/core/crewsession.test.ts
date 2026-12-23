import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';
import { PROBELAUF_MISSION as P } from '../levels/probelauf';

const DT = 1 / 60;
function at(pos: Vec3, look: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'crouch', moving: false, holdingInteract: false, ...extra };
}

describe('Komplize in der Session', () => {
  it('ohne Option kein Komplize', () => {
    expect(new HeistSession(P, () => true).crew).toBeNull();
  });

  it('holt die abgelegte Tasche und sichert sie am Fluchtpunkt', () => {
    const open = { ...P, guards: [], blocks: P.blocks.filter((b) => b.id !== 'lockDoor') };
    const s = new HeistSession(open, () => true, undefined, { crew: 'Mara' });
    expect(s.crew?.name).toBe('Mara');
    const events: HeistEvent[] = [];
    const step = (p: PlayerFrameInput) => events.push(...s.update(DT, p).events);
    const desk = vec3(2.2, 1, 6);
    const loot = vec3(3.5, 1.05, 6);
    step(at(desk, loot));
    for (let t = 0; t < 2 && !s.carried; t += DT) step(at(desk, loot, { holdingInteract: true }));
    step(at(desk, loot, { dropBag: true }));
    expect(s.carried).toBeNull();
    step(at(desk, loot, { crewCommand: 'carry' }));
    for (let t = 0; t < 90 && s.securedLoot === 0; t += DT) step(at(desk, loot));
    expect(events.some((e) => e.type === 'crewPickedUp')).toBe(true);
    expect(events.some((e) => e.type === 'crewDelivered')).toBe(true);
    expect(s.securedLoot).toBe(5000);
    expect(s.debrief().crewLoot).toBe(5000);
    expect(s.status).toBe('stealth');
  });

  it('eine Wache, die den Komplizen im Licht sieht, löst Alarm aus', () => {
    const hall: MissionDefinition = {
      id: 'crew-hall', name: 'Halle', playerStart: vec3(0, 1, 0), objectives: [],
      blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(30, 0.2, 30), kind: 'floor' }],
      interactables: [],
      guards: [{ id: 'Wache', pos: vec3(0, 0, 6), waypoints: [vec3(0, 0, 5), vec3(0, 0, 4.9)] }], // blickt Richtung −z
      lightZones: [{ pos: vec3(0, 1.5, 0), size: vec3(30, 3, 30), level: 1 }], ambientLight: 1,
      extraction: { pos: vec3(0, 0, -12), radius: 1.5 },
    };
    // Spieler selbst unsichtbar (Sichtlinie nur zum Komplizen auf Hockhöhe 0,55 frei)
    const los = (_a: Vec3, b: Vec3) => Math.abs(b.y - 0.55) < 0.01;
    const s = new HeistSession(hall, los, undefined, { crew: 'Mara' });
    const events: HeistEvent[] = [];
    for (let t = 0; t < 8 && s.status === 'stealth'; t += DT) events.push(...s.update(DT, at(vec3(0, 1, 0), vec3(0, 1, -5))).events);
    expect(events).toContainEqual({ type: 'crewSpotted', by: 'Wache' });
    expect(s.status).not.toBe('stealth');
  });
});

describe('Komplizin unter Beschuss', () => {
  const hall: MissionDefinition = {
    id: 'crew-loud', name: 'Halle', playerStart: vec3(0, 1, 0), objectives: [],
    blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(30, 0.2, 30), kind: 'floor' }],
    interactables: [], guards: [], lightZones: [], ambientLight: 0.5,
    police: { entries: [vec3(0, 0, 12)], arrival: 2 },
    extraction: { pos: vec3(0, 0, -12), radius: 1.5 },
  };

  it('Polizei trifft sie, sie geht zu Boden, F halten belebt sie wieder', () => {
    // Nur die Komplizin (Zielhöhe 0,8) ist sichtbar, der Spieler nicht
    const s = new HeistSession(hall, (_a, b) => b.y < 0.9, undefined, { crew: 'Mara', seed: 3 });
    (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Test');
    const events: HeistEvent[] = [];
    const me = vec3(0, 1, 0);
    for (let t = 0; t < 120 && !s.crew!.down; t += DT) events.push(...s.update(DT, at(me, vec3(0, 1, 5))).events);
    expect(events.some((e) => e.type === 'crewHit')).toBe(true);
    expect(events).toContainEqual({ type: 'crewDowned' });
    expect(s.crew!.health).toBe(0);
    expect(s.debrief().crewLeftBehind).toBe(true);
    // Zur Komplizin gehen und F halten
    const c = s.crew!.pos;
    const near = vec3(c.x + 0.8, 1, c.z);
    const look = vec3(c.x, 0.4, c.z);
    s.update(DT, at(near, look));
    for (let t = 0; t < 4 && s.crew!.down; t += DT) events.push(...s.update(DT, at(near, look, { holdingInteract: true })).events);
    expect(events).toContainEqual({ type: 'crewRevived' });
    expect(s.crew!.health).toBe(50);
    expect(s.crew!.state).toBe('follow');
  });

  it('beim Schleichen schießt niemand auf sie', () => {
    const s = new HeistSession(hall, () => true, undefined, { crew: 'Mara' });
    for (let t = 0; t < 10; t += DT) s.update(DT, at(vec3(0, 1, 0), vec3(0, 1, -5)));
    expect(s.crew!.health).toBe(100);
  });
});

describe('Komplizin stört Kameras', () => {
  const room: MissionDefinition = {
    id: 'crew-cam', name: 'Raum', playerStart: vec3(0, 1, 0), objectives: [],
    blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 40), kind: 'floor' }],
    interactables: [], guards: [], lightZones: [], ambientLight: 0.3,
    cameras: [
      { id: 'Kamera Nah', pos: vec3(4, 2.7, 6), yaw: Math.PI, pitch: 0.4, sweep: 0, sweepSpeed: 0 },
      { id: 'Kamera Fern', pos: vec3(0, 2.7, 30), yaw: Math.PI, pitch: 0.4, sweep: 0, sweepSpeed: 0 },
    ],
    extraction: { pos: vec3(0, 0, -12), radius: 1.5 },
  };

  it('schaltet die nächste Kamera in Sichtweite 20 s ab, danach läuft sie wieder; nur einmal pro Einsatz', () => {
    const s = new HeistSession(room, () => true, undefined, { crew: 'Mara' });
    const me = vec3(0, 1, 0);
    const look = vec3(0, 1, -5); // weg von den Kameras
    const ev = s.update(DT, at(me, look, { crewCommand: 'jamCamera' })).events;
    expect(ev).toContainEqual({ type: 'crewJammed', cameraId: 'Kamera Nah', seconds: 20 });
    const near = s.cameras.find((c) => c.id === 'Kamera Nah')!;
    expect(near.state).toBe('off');
    expect(s.debrief().crewJams).toBe(1);
    for (let t = 0; t < 19; t += DT) s.update(DT, at(me, look));
    expect(near.state).toBe('off');
    for (let t = 0; t < 1.5; t += DT) s.update(DT, at(me, look));
    expect(near.state).toBe('active');
    const again = s.update(DT, at(me, look, { crewCommand: 'jamCamera' })).events;
    expect(again).toContainEqual({ type: 'crewJamFailed', reason: 'used' });
  });

  it('ohne Kamera in Reichweite schlägt es fehl und verbraucht nichts', () => {
    const s = new HeistSession({ ...room, cameras: [room.cameras![1]] }, () => true, undefined, { crew: 'Mara' });
    const ev = s.update(DT, at(vec3(0, 1, 0), vec3(0, 1, -5), { crewCommand: 'jamCamera' })).events;
    expect(ev).toContainEqual({ type: 'crewJamFailed', reason: 'noCamera' });
    expect(s.crewJamUsed).toBe(false);
  });
});
