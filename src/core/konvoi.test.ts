import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;

/** Kleine Tunnel-Testmission: Fahrspur entlang x = 0 von z = −40 nach z = 40, Nagelband bei z = 10. */
function tunnel(extra: Partial<MissionDefinition> = {}): MissionDefinition {
  return {
    id: 'test-tunnel', name: 'Tunnel', playerStart: vec3(-8, 1, -30), objectives: [{ id: 'cut', label: 'Hecktür' }],
    blocks: [
      { pos: vec3(0, -0.1, 0), size: vec3(24, 0.2, 90), kind: 'floor' },
      { id: 'truck', pos: vec3(0, 1.2, 4.5), size: vec3(2.4, 2.4, 6.5), kind: 'prop', spawnOn: 'convoyStopped' },
    ],
    interactables: [
      { id: 'strip', label: 'Nagelband auslegen', pos: vec3(-2, 0.5, 10), radius: 2.5, holdTime: 1, effect: { deployStrip: true } },
      { id: 'jammer', label: 'Störsender anbringen', pos: vec3(-9, 1.2, -20), radius: 2, holdTime: 1, effect: { jammer: { delay: 60 } } },
      {
        id: 'rearDoor', label: 'Hecktür aufschneiden', pos: vec3(0, 1.2, 0.9), radius: 2.2, holdTime: 1, requires: 'torch',
        effect: { torch: { duration: 25 }, completes: 'cut', spawnLoot: [{ kind: 'cash', value: 40000 }] },
      },
    ],
    guards: [
      { id: 'Fahrer', pos: vec3(2, 0, 6), waypoints: [vec3(2, 0, 6)], spawnOn: 'convoyStopped' },
      { id: 'Beifahrer', pos: vec3(-2, 0, 6), waypoints: [vec3(-2, 0, 6)], spawnOn: 'convoyStopped' },
    ],
    lightZones: [], ambientLight: 0.4,
    extraction: { pos: vec3(-8, 0, 38), radius: 2 },
    police: { entries: [vec3(-8, 0, 40)], arrival: 20 },
    convoy: {
      route: [vec3(0, 0, -40), vec3(0, 0, 40)],
      vehicles: [{ id: 'Transporter', kind: 'truck', speed: 12, length: 6.5, blockId: 'truck' }],
      stripAt: 50, // z = 10
      gap: 3,
      startDelay: 5,
    },
    distressCall: { after: 8 },
    ...extra,
  };
}

function at(pos: Vec3, look: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'crouch', moving: false, holdingInteract: false, ...extra };
}

function run(s: HeistSession, input: PlayerFrameInput, seconds: number): HeistEvent[] {
  const out: HeistEvent[] = [];
  for (let t = 0; t < seconds; t += DT) out.push(...s.update(DT, input).events);
  return out;
}

function use(s: HeistSession, id: string, from: Vec3): HeistEvent[] {
  const it = s.mission.interactables.find((i) => i.id === id)!;
  const ev = run(s, at(from, it.pos, { holdingInteract: true }), it.holdTime + 0.2);
  ev.push(...run(s, at(from, it.pos), 0.05));
  return ev;
}

const HIDE = vec3(-9, 1, -30);
const types = (ev: HeistEvent[]) => ev.map((e) => e.type);

describe('Mission-2-Mechaniken (Konvoi, Störsender, Notruf, Schneidbrenner)', () => {
  it('ohne Nagelband entkommt der Konvoi → Einsatz gescheitert', () => {
    const s = new HeistSession(tunnel(), () => false);
    const ev = run(s, at(HIDE, vec3(0, 1, 0)), 15);
    expect(types(ev)).toContain('convoyArriving');
    expect(types(ev)).toContain('convoyEscaped');
    expect(s.status).toBe('failed');
    expect(s.debrief().failReason).toBe('targetEscaped');
  });

  it('mit Nagelband: Halt, Kollisionsblock erscheint, Besatzung steigt misstrauisch aus, Notruf nach 8 s', () => {
    const s = new HeistSession(tunnel(), () => false);
    expect(s.guards).toHaveLength(0);
    expect(s.nav.isWalkable(vec3(0, 0, 4.5))).toBe(true);
    use(s, 'strip', vec3(-3, 1, 9));
    expect(s.convoy!.stripDeployed).toBe(true);
    let spawned: string[] = [];
    const ev: HeistEvent[] = [];
    for (let t = 0; t < 12 && !s.convoy!.stopped; t += DT) {
      const f = s.update(DT, at(HIDE, vec3(0, 1, 0)));
      spawned = spawned.concat(f.spawned);
      ev.push(...f.events);
    }
    expect(types(ev)).toContain('convoyStopped');
    expect(spawned).toEqual(['truck']);
    expect(s.nav.isWalkable(vec3(0, 0, 4.5))).toBe(false);
    expect(s.guards.map((g) => g.id)).toEqual(['Fahrer', 'Beifahrer']);
    expect(s.guards.every((g) => g.state !== 'patrol')).toBe(true);
    expect(s.status).toBe('stealth');
    const later = run(s, at(HIDE, vec3(0, 1, 0)), 8.5);
    expect(types(later)).toContain('distressCall');
    expect(s.status).toBe('loud');
  });

  it('Störsender verzögert den Notruf um 60 s, Pager-Rückfragen bleiben aus', () => {
    const s = new HeistSession(tunnel(), () => false);
    use(s, 'jammer', vec3(-8, 1, -20));
    expect(s.jamDelay).toBe(60);
    use(s, 'strip', vec3(-3, 1, 9));
    for (let t = 0; t < 15 && !s.convoy!.stopped; t += DT) s.update(DT, at(HIDE, vec3(0, 1, 0)));
    run(s, at(HIDE, vec3(0, 1, 0)), 10);
    expect(s.status).toBe('stealth');
    expect(s.delayedAlarms).toHaveLength(1);
    run(s, at(HIDE, vec3(0, 1, 0)), 59);
    expect(s.status).toBe('loud');
  });

  it('Störsender: Besatzung in der Verzögerung ausgeschaltet → Notruf verstummt (Vertrag M4 §2.5)', () => {
    const s = new HeistSession(tunnel(), () => false);
    use(s, 'jammer', vec3(-8, 1, -20));
    use(s, 'strip', vec3(-3, 1, 9));
    for (let t = 0; t < 15 && !s.convoy!.stopped; t += DT) s.update(DT, at(HIDE, vec3(0, 1, 0)));
    const first = run(s, at(HIDE, vec3(0, 1, 0)), 10);
    expect(types(first)).toContain('distressCall');
    expect(s.delayedAlarms).toHaveLength(1);
    for (const g of s.guards) g.knockOut();
    const ev = run(s, at(HIDE, vec3(0, 1, 0)), 61);
    expect(types(ev)).toContain('distressSilenced');
    expect(s.delayedAlarms).toHaveLength(0);
    expect(s.status).toBe('stealth');
  });

  it('Störsender: ein Besatzungsmitglied noch wach → Notruf kommt nach 60 s durch', () => {
    const s = new HeistSession(tunnel(), () => false);
    use(s, 'jammer', vec3(-8, 1, -20));
    use(s, 'strip', vec3(-3, 1, 9));
    for (let t = 0; t < 15 && !s.convoy!.stopped; t += DT) s.update(DT, at(HIDE, vec3(0, 1, 0)));
    run(s, at(HIDE, vec3(0, 1, 0)), 10);
    s.guards[0].knockOut();
    const ev = run(s, at(HIDE, vec3(0, 1, 0)), 61);
    expect(types(ev)).not.toContain('distressSilenced');
    expect(s.status).toBe('loud');
  });

  it('Besatzung sieht nach dem Nagelband, nicht nach dem versteckten Spieler', () => {
    const s = new HeistSession(tunnel(), () => false);
    use(s, 'strip', vec3(-3, 1, 9));
    for (let t = 0; t < 15 && !s.convoy!.stopped; t += DT) s.update(DT, at(HIDE, vec3(0, 1, 0)));
    expect(s.guards).toHaveLength(2);
    for (const g of s.guards) expect(g.focusPoint).toMatchObject({ x: -2, z: 10 });
  });

  it('Besatzung vor dem Notruf ausgeschaltet → kein Alarm', () => {
    const s = new HeistSession(tunnel(), () => false);
    use(s, 'strip', vec3(-3, 1, 9));
    for (let t = 0; t < 15 && !s.convoy!.stopped; t += DT) s.update(DT, at(HIDE, vec3(0, 1, 0)));
    for (const g of s.guards) expect(g.knockOut()).toBe(true);
    run(s, at(HIDE, vec3(0, 1, 0)), 12);
    expect(s.status).toBe('stealth');
  });

  it('Schneidbrenner: braucht torch, verklemmt nie, öffnet nach 25 s', () => {
    const noTorch = new HeistSession(tunnel(), () => false);
    use(noTorch, 'strip', vec3(-3, 1, 9));
    run(noTorch, at(HIDE, vec3(0, 1, 0)), 12);
    const door = noTorch.mission.interactables.find((i) => i.id === 'rearDoor')!;
    const f = noTorch.update(DT, at(vec3(0, 1, -1), door.pos));
    expect(f.focus).toMatchObject({ kind: 'locked' });

    const s = new HeistSession(tunnel(), () => false, undefined, { loadout: ['torch'] });
    use(s, 'strip', vec3(-3, 1, 9));
    run(s, at(HIDE, vec3(0, 1, 0)), 12);
    for (const g of s.guards) g.knockOut();
    const ev = use(s, 'rearDoor', vec3(0, 1, -1));
    expect(ev).toContainEqual({ type: 'drillStarted', id: 'rearDoor', tool: 'torch' });
    const more = run(s, at(vec3(0, 1, -1), door.pos), 26);
    expect(types(more)).not.toContain('drillJammed');
    expect(more).toContainEqual({ type: 'drillDone', id: 'rearDoor', tool: 'torch' });
    expect(s.bags.length).toBeGreaterThan(0);
  });
});

describe('Level „Konvoi 7“ (Greybox)', () => {
  it('Schaltschrank: Tunnellampen aus, nur Notbeleuchtung (optionales Ziel)', async () => {
    const { KONVOI_MISSION: M } = await import('../levels/konvoi');
    const s = new HeistSession(M, () => false);
    const road = vec3(0, 1, 5);
    expect(s.lightAt(road)).toBeCloseTo(0.6);
    const box = M.interactables.find((i) => i.id === 'lightsBox')!;
    const ev = use(s, 'lightsBox', vec3(box.pos.x + 1, 1, box.pos.z));
    expect(types(ev)).toContain('powerCut');
    expect(s.completed.has('lights')).toBe(true);
    expect(s.lightAt(road)).toBeCloseTo(0.12);
    expect(M.objectives.find((o) => o.id === 'lights')?.optional).toBe(true);
  });

  it('Wege, Haltepositionen und ein kompletter Durchlauf passen zusammen', async () => {
    const { KONVOI_MISSION: M } = await import('../levels/konvoi');
    const { NavGrid } = await import('./navgrid');
    const nav = NavGrid.fromMission(M);
    const strip = M.interactables.find((i) => i.id === 'strip')!;
    expect(nav.findPath(M.playerStart, vec3(-1.5, 0, strip.pos.z))).not.toBeNull();
    expect(nav.findPath(M.playerStart, M.extraction.pos)).not.toBeNull();
    // Laufweg zum Band (Gehen ≈ 3 m/s) muss vor dem Konvoi zu schaffen sein
    expect(Math.abs(strip.pos.z - M.playerStart.z) / 3).toBeLessThan(M.convoy!.startDelay);

    const s = new HeistSession(M, () => false, undefined, { loadout: ['torch'] });
    use(s, 'strip', vec3(-1.5, 1, strip.pos.z - 1));
    for (let t = 0; t < 60 && !s.convoy!.stopped; t += DT) s.update(DT, at(vec3(-6.5, 1, -40), vec3(0, 1, 0)));
    expect(s.convoy!.stopped).toBe(true);
    // Fahrzeuge stehen genau auf ihren Kollisionsblöcken
    for (const v of s.convoy!.vehicles) {
      const b = M.blocks.find((x) => x.id === v.spawn.blockId)!;
      expect(v.pos.x).toBeCloseTo(b.pos.x, 3);
      expect(v.pos.z).toBeCloseTo(b.pos.z, 3);
    }
    expect(s.guards).toHaveLength(4);
    for (const g of s.guards) g.knockOut();

    const door = M.interactables.find((i) => i.id === 'rearDoor')!;
    const doorFrom = vec3(door.pos.x, 1, door.pos.z - 1);
    expect(nav.findPath(M.playerStart, vec3(doorFrom.x, 0, doorFrom.z))).not.toBeNull();
    use(s, 'rearDoor', doorFrom);
    run(s, at(doorFrom, door.pos), 26);
    expect(s.completed.has('cut')).toBe(true);
    expect(s.bags).toHaveLength(4);

    // Alle Taschen zum Fluchtwagen tragen (Teleport genügt hier – Wege sind oben geprüft)
    const exit = vec3(M.extraction.pos.x, 1, M.extraction.pos.z);
    while (s.bags.length > 0) {
      const bag = s.bags[0];
      const near = vec3(bag.pos.x - 0.6, 1, bag.pos.z - 0.6);
      run(s, at(near, bag.pos, { holdingInteract: true }), 1);
      run(s, at(near, bag.pos), 0.05);
      expect(s.carried).not.toBeNull();
      run(s, at(exit, vec3(exit.x, 1, exit.z + 3)), 0.1);
    }
    expect(s.securedLoot).toBe(145000);
    expect(s.requiredDone()).toBe(true);
    run(s, at(vec3(exit.x + 0.5, 1, exit.z - 0.5), exit, { holdingInteract: true }), 1.5);
    expect(s.status).toBe('escaped');
    expect(s.debrief().ghost).toBe(true);
  });
});

describe('Mission 2: Hecktür erst am stehenden Transporter', () => {
  it('Ohne Nagelband lässt sich nichts auf die leere Fahrbahn setzen, der Konvoi fährt durch, die Mission scheitert', async () => {
    const { KONVOI_MISSION: M } = await import('../levels/konvoi');
    const s = new HeistSession(M, () => false, undefined, { loadout: ['torch'] });
    const door = s.interactables.find((i) => i.id === 'rearDoor')!;
    expect(door.enabled).toBe(false);
    // Schneidbrenner an der späteren Hecktür-Stelle ansetzen: passiert nichts
    const ev = use(s, 'rearDoor', vec3(door.pos.x, 1, door.pos.z - 1));
    expect(ev.some((e) => e.type === 'drillStarted')).toBe(false);
    expect(s.inventory.has('torch')).toBe(true);
    for (let t = 0; t < 70 && s.status !== 'failed'; t += DT) s.update(DT, at(vec3(-6.5, 1, -40), vec3(0, 1, 0)));
    expect(s.convoy!.escaped).toBe(true);
    expect(s.status).toBe('failed');
  });

  it('Nach dem Halt am Nagelband ist die Hecktür freigeschaltet', async () => {
    const { KONVOI_MISSION: M } = await import('../levels/konvoi');
    const s = new HeistSession(M, () => false, undefined, { loadout: ['torch'] });
    const strip = M.interactables.find((i) => i.id === 'strip')!;
    use(s, 'strip', vec3(-1.5, 1, strip.pos.z - 1));
    expect(s.interactables.find((i) => i.id === 'rearDoor')!.enabled).toBe(false);
    for (let t = 0; t < 60 && !s.convoy!.stopped; t += DT) s.update(DT, at(vec3(-6.5, 1, -40), vec3(0, 1, 0)));
    expect(s.convoy!.stopped).toBe(true);
    expect(s.interactables.find((i) => i.id === 'rearDoor')!.enabled).toBe(true);
  });
});
