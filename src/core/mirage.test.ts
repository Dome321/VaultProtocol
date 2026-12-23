import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;

function casino(extra: Partial<MissionDefinition> = {}): MissionDefinition {
  return {
    id: 'test-casino', name: 'Casino', playerStart: vec3(0, 1, -8), objectives: [],
    blocks: [
      { pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 40), kind: 'floor' },
      { id: 'shutter', pos: vec3(10, 1.5, 0), size: vec3(0.3, 3, 4), kind: 'prop', spawnOn: 'alarm' },
    ],
    interactables: [
      { id: 'vip', label: 'VIP-Gast beschweren lassen', pos: vec3(-10, 1.2, -10), radius: 2, holdTime: 1, effect: { distract: { guard: 'Saalchef', to: vec3(-10, 0, -9), duration: 20 } } },
      { id: 'locker', label: 'Uniform nehmen', pos: vec3(-5, 1, 5), radius: 2, holdTime: 1, effect: { give: 'uniform' } },
    ],
    // Wache steht mitten im Saal und blickt nach −z (auf den Spieler)
    guards: [{ id: 'Saalchef', pos: vec3(0, 0, 0), waypoints: [vec3(0, 0, -0.5)] }],
    lightZones: [{ pos: vec3(0, 1.5, 0), size: vec3(40, 4, 40), level: 1 }],
    ambientLight: 1,
    extraction: { pos: vec3(0, 0, -18), radius: 1.5 },
    socialZones: [
      { pos: vec3(-5, 0, -5), size: vec3(30, 4, 10), access: 'public' }, // Spielsaal z −10 … 0
      { pos: vec3(-5, 0, 5), size: vec3(30, 4, 10), access: 'staff' }, // Personalgang z 0 … 10
    ],
    ...extra,
  };
}

function at(pos: Vec3, look: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'stand', moving: true, holdingInteract: false, ...extra };
}

function run(s: HeistSession, input: PlayerFrameInput, seconds: number): HeistEvent[] {
  const out: HeistEvent[] = [];
  for (let t = 0; t < seconds; t += DT) out.push(...s.update(DT, input).events);
  return out;
}

const HALL = vec3(0, 1, -4);
const GUARD = vec3(0, 1.6, 0);

describe('Social Stealth', () => {
  it('aufrecht im Spielsaal: Wache schaut direkt hin, schöpft aber keinen Verdacht', () => {
    const s = new HeistSession(casino(), () => true);
    run(s, at(HALL, GUARD), 10);
    expect(s.blendedIn).toBe(true);
    expect(s.guards[0].detection).toBe(0);
    expect(s.status).toBe('stealth');
  });

  it('geduckt schleichen fällt im Saal auf', () => {
    const s = new HeistSession(casino(), () => true);
    run(s, at(HALL, GUARD, { stance: 'crouch' }), 10);
    expect(s.blendedIn).toBe(false);
    expect(s.guards[0].detection).toBeGreaterThan(0);
  });

  it('Personalgang nur mit Uniform', () => {
    const staff = vec3(0, 1, 3);
    const a = new HeistSession(casino(), () => true);
    run(a, at(staff, GUARD), 0.5);
    expect(a.blendedIn).toBe(false);
    const b = new HeistSession(casino(), () => true, undefined, { loadout: ['uniform'] });
    run(b, at(staff, GUARD), 5);
    expect(b.blendedIn).toBe(true);
    expect(b.guards[0].detection).toBe(0);
  });

  it('außerhalb der Bereiche gilt normale Wahrnehmung', () => {
    const s = new HeistSession(casino(), () => true);
    run(s, at(vec3(14, 1, -4), GUARD), 0.5);
    expect(s.blendedIn).toBe(false);
  });
});

describe('Ablenkung (VIP)', () => {
  it('Wache geht zum VIP und nach Ablauf zurück auf ihre Route', () => {
    const s = new HeistSession(casino({ socialZones: [] }), () => false);
    const g = s.guards[0];
    const ev = run(s, at(vec3(-10, 1, -11.5), vec3(-10, 1.2, -10), { holdingInteract: true, stance: 'crouch' }), 1.2);
    expect(ev).toContainEqual({ type: 'guardDistracted', guardId: 'Saalchef', duration: 20 });
    run(s, at(vec3(15, 1, 15), vec3(0, 1, 0), { stance: 'crouch' }), 12);
    expect(Math.hypot(g.pos.x + 10, g.pos.z + 9)).toBeLessThan(1.5);
    run(s, at(vec3(15, 1, 15), vec3(0, 1, 0), { stance: 'crouch' }), 20);
    expect(Math.hypot(g.pos.x, g.pos.z + 0.5)).toBeLessThan(1.5);
  });
});

describe('Lockdown', () => {
  it('Rollgitter erscheinen erst beim Alarm', () => {
    const s = new HeistSession(casino({ socialZones: [] }), () => true);
    expect(s.nav.isWalkable(vec3(10, 0, 0))).toBe(true);
    const spawned: string[] = [];
    const ev: HeistEvent[] = [];
    for (let t = 0; t < 20 && s.status === 'stealth'; t += DT) {
      const f = s.update(DT, at(vec3(0, 1, -3), GUARD));
      ev.push(...f.events);
      spawned.push(...f.spawned);
    }
    const f = s.update(DT, at(vec3(0, 1, -3), GUARD));
    spawned.push(...f.spawned);
    ev.push(...f.events);
    expect(s.status).toBe('loud');
    expect(spawned).toEqual(['shutter']);
    expect(ev).toContainEqual({ type: 'lockdown', blocks: ['shutter'] });
    expect(s.nav.isWalkable(vec3(10, 0, 0))).toBe(false);
  });
});

describe('Level „Casino Grand Mirage“ (Greybox)', async () => {
  const { MIRAGE_MISSION: M } = await import('../levels/mirage');
  const { NavGrid } = await import('./navgrid');
  const { resolveVariants, variantPositions } = await import('./variants');

  function standFor(nav: InstanceType<typeof NavGrid>, pos: Vec3): Vec3 | undefined {
    for (const r of [0.6, 0.9, 1.2, 1.5]) {
      for (let k = 0; k < 12; k++) {
        const p = vec3(pos.x + r * Math.cos((k * Math.PI) / 6), 0, pos.z + r * Math.sin((k * Math.PI) / 6));
        if (nav.isWalkable(p) && nav.findPath(M.playerStart, p)) return vec3(p.x, 1, p.z);
      }
    }
    return undefined;
  }

  it('alle Objekte und Wachrouten erreichbar (Türen offen)', () => {
    const nav = NavGrid.fromMission(M);
    for (const b of M.blocks) if (b.id && !b.spawnOn) nav.open(b.id);
    for (const it of M.interactables) {
      for (const p of variantPositions(M, it.id)) expect(standFor(nav, p), `${it.id} @ ${p.x},${p.z}`).toBeDefined();
    }
    expect(nav.findPath(M.playerStart, M.extraction.pos)).not.toBeNull();
    for (const g of M.guards) {
      for (const route of [g.waypoints, ...(g.altRoutes ?? [])]) {
        for (let i = 0; i < route.length; i++) expect(nav.findPath(route[i], route[(i + 1) % route.length]), `${g.id} ${i}`).not.toBeNull();
      }
    }
    // Ablenkungsziele erreichbar
    for (const it of M.interactables.filter((i) => i.effect.distract)) {
      const g = M.guards.find((x) => x.id === it.effect.distract!.guard)!;
      expect(nav.findPath(g.waypoints[0], it.effect.distract!.to), it.id).not.toBeNull();
    }
  });

  it('Lockdown sperrt den Zählraum; der Bohrer öffnet das Gitter wieder', () => {
    const s = new HeistSession({ ...M, guards: [], cameras: [], civilians: [] }, () => false, undefined, { loadout: ['drill', 'keycard'] });
    s.nav.open('countDoor');
    const inside = vec3(16, 0, 7);
    expect(s.nav.findPath(M.playerStart, inside)).not.toBeNull();
    s.nav.spawn('shutterCount');
    expect(s.nav.findPath(M.playerStart, inside)).toBeNull();
    s.nav.open('shutterCount');
    expect(s.nav.findPath(M.playerStart, inside)).not.toBeNull();
  });

  it('„Rollgitter aufbohren“ gibt es erst nach dem Alarm', () => {
    const s = new HeistSession(M, () => true, undefined, { loadout: ['drill'] });
    const drill = s.interactables.find((i) => i.id === 'shutterDrill')!;
    expect(drill.enabled).toBe(false);
    // geduckt mitten im hellen Saal vor dem Saalchef → Alarm
    for (let t = 0; t < 30 && s.status === 'stealth'; t += DT) s.update(DT, at(vec3(-14, 1, 3), vec3(-16, 1.6, 2), { stance: 'crouch' }));
    s.update(DT, at(vec3(-14, 1, 3), vec3(-16, 1.6, 2), { stance: 'crouch' }));
    expect(s.status).toBe('loud');
    expect(drill.enabled).toBe(true);
  });

  it('lautloser Durchlauf als Gast: Uniform, Personalgang, Karte, Zählraum, Rampe', () => {
    const m = resolveVariants(M, 5);
    const s = new HeistSession({ ...m, objectives: m.objectives.filter((o) => o.id !== 'haupttresor'), guards: [], cameras: [], civilians: [] }, () => false, undefined, { loadout: [] });
    const doUse = (id: string) => {
      const it = s.interactables.find((i) => i.id === id)!;
      const from = standFor(s.nav, it.pos)!;
      expect(from, id).toBeDefined();
      s.update(DT, at(from, it.pos));
      for (let t = 0; t < 6 && it.enabled && !s.minigame; t += DT) s.update(DT, at(from, it.pos, { holdingInteract: true }));
      let prev = false;
      for (let t = 0; t < 30 && s.minigame; t += DT) {
        const g = s.minigame;
        const press: boolean = Math.abs(g.indicator - (g.window[0] + g.window[1]) / 2) < 0.03 && !prev;
        prev = press;
        s.update(DT, at(from, it.pos, { actionPressed: press }));
      }
      s.update(DT, at(from, it.pos));
      expect(it.enabled, id).toBe(false);
    };
    doUse('uniform');
    s.update(DT, at(vec3(10, 1, 0), vec3(10, 1, 5)));
    expect(s.blendedIn).toBe(true);
    doUse('secDoor'); // Karte liegt je nach Variante im Büro oder im Sicherheitsraum
    doUse('keycard');
    doUse('countDoor');
    doUse('dockDoor');
    const exit = vec3(M.extraction.pos.x, 1, M.extraction.pos.z);
    for (const id of ['cash1', 'cash2']) {
      doUse(id);
      expect(s.blendedIn).toBe(false); // mit Beute fällt man immer auf
      s.update(DT, at(exit, vec3(exit.x - 3, 1, exit.z)));
      expect(s.carried).toBeNull();
    }
    expect(s.requiredDone()).toBe(true);
    s.update(DT, at(vec3(exit.x - 0.5, 1, exit.z), exit));
    run(s, at(vec3(exit.x - 0.5, 1, exit.z), exit, { holdingInteract: true }), 1.5);
    expect(s.status).toBe('escaped');
    expect(s.securedLoot).toBe(120000);
  });
});
