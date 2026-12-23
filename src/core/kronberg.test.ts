import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;

/** Kleiner Ausstellungsraum: eine Vitrine mit Drucksensor, Sensor-Bypass, Stromkasten, Wachwechsel. */
function gallery(extra: Partial<MissionDefinition> = {}): MissionDefinition {
  return {
    id: 'test-gallery', name: 'Galerie', playerStart: vec3(0, 1, -8), objectives: [{ id: 'ring', label: 'Ring' }],
    blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(30, 0.2, 30), kind: 'floor' }],
    interactables: [
      { id: 'case', label: 'Vitrine', pos: vec3(0, 1, 0), radius: 2, holdTime: 1, effect: { glassCase: { sensors: 'press' }, loot: 20000, bagKind: 'jewelry', completes: 'ring' } },
      { id: 'bypass', label: 'Sensoren überbrücken', pos: vec3(-6, 1.3, 0), radius: 2, holdTime: 2, effect: { disableSensors: 'press' } },
      { id: 'power', label: 'Strom', pos: vec3(6, 1.3, 0), radius: 2, holdTime: 1, effect: { cutPower: true } },
    ],
    guards: [],
    sensors: [{ id: 'press', label: 'Drucksensoren', powered: true }],
    lightZones: [], ambientLight: 0.5,
    extraction: { pos: vec3(0, 0, -12), radius: 1.5 },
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

/** Hält F, bis das Objekt fertig ist; liefert Events und die benötigte Zeit. */
function use(s: HeistSession, id: string, from: Vec3): { ev: HeistEvent[]; time: number } {
  const it = s.interactables.find((i) => i.id === id)!;
  const ev: HeistEvent[] = [];
  let t = 0;
  for (; t < 10 && it.enabled; t += DT) ev.push(...s.update(DT, at(from, it.pos, { holdingInteract: true })).events);
  ev.push(...s.update(DT, at(from, it.pos)).events);
  return { ev, time: t };
}

const types = (ev: HeistEvent[]) => ev.map((e) => e.type);
const NEAR = vec3(0, 1, -1.2);

describe('Vitrinen, Drucksensoren und Glasschneider', () => {
  it('scharfer Drucksensor: Entnahme löst sofort Alarm aus', () => {
    const s = new HeistSession(gallery(), () => false, undefined, { loadout: ['glasscutter'] });
    const { ev } = use(s, 'case', NEAR);
    expect(types(ev)).toContain('sensorTripped');
    expect(s.status).toBe('loud');
  });

  it('Sensor überbrückt + Glasschneider: leise (≈3 s), kein Alarm, Schmuck in der Hand', () => {
    const s = new HeistSession(gallery(), () => false, undefined, { loadout: ['glasscutter'] });
    const b = use(s, 'bypass', vec3(-6, 1, -1.2));
    expect(types(b.ev)).toContain('sensorsDisabled');
    const { ev, time } = use(s, 'case', NEAR);
    expect(time).toBeGreaterThan(2.9);
    expect(types(ev)).toContain('glassCut');
    expect(types(ev)).not.toContain('glassBroken');
    expect(s.status).toBe('stealth');
    expect(s.carried?.kind).toBe('jewelry');
  });

  it('ohne Glasschneider: schnell eingeschlagen, laut – Wache in Hörweite wird misstrauisch', () => {
    const m = gallery({ guards: [{ id: 'W', pos: vec3(10, 0, 0), waypoints: [vec3(10, 0, 0)] }] });
    const s = new HeistSession(m, () => false);
    use(s, 'bypass', vec3(-6, 1, -1.2));
    const { ev, time } = use(s, 'case', NEAR);
    expect(time).toBeLessThan(0.8);
    expect(types(ev)).toContain('glassBroken');
    run(s, at(NEAR, vec3(0, 1, 5)), 0.5);
    expect(s.guards[0].state).not.toBe('patrol');
    expect(s.status).toBe('stealth'); // Lärm, aber kein Sensoralarm
  });

  it('Strom aus schaltet stromabhängige Sensoren ab', () => {
    const s = new HeistSession(gallery(), () => false, undefined, { loadout: ['glasscutter'] });
    use(s, 'power', vec3(6, 1, -1.2));
    expect(s.sensorsActive.size).toBe(0);
    use(s, 'case', NEAR);
    expect(s.status).toBe('stealth');
  });
});

describe('Wachwechsel', () => {
  const shift = (): Partial<MissionDefinition> => ({
    guards: [{ id: 'Tag', pos: vec3(5, 0, 5), waypoints: [vec3(5, 0, 5), vec3(5, 0, 8)] }],
    shiftChange: {
      at: 10, exit: vec3(-10, 0, 10), leaving: ['Tag'],
      arriving: [{ id: 'Nacht', pos: vec3(-10, 0, 10), waypoints: [vec3(-5, 0, 5), vec3(5, 0, 5)] }],
    },
  });

  it('abgehende Wache geht zum Ausgang und verschwindet, die neue übernimmt', () => {
    const s = new HeistSession(gallery(shift()), () => false);
    const ev = run(s, at(vec3(12, 1, -12), vec3(0, 1, 0)), 11);
    expect(types(ev)).toContain('shiftChange');
    expect(s.guards.map((g) => g.id)).toEqual(['Tag', 'Nacht']);
    const later = run(s, at(vec3(12, 1, -12), vec3(0, 1, 0)), 20);
    expect(later).toContainEqual({ type: 'guardLeft', id: 'Tag' });
    expect(s.guards.map((g) => g.id)).toEqual(['Nacht']);
  });

  it('fehlt die abgehende Wache, fragt die Zentrale per Pager nach', () => {
    const s = new HeistSession(gallery(shift()), () => false);
    s.guards[0].knockOut(); // ohne Takedown-Interaktion → noch kein Pager
    const ev = run(s, at(vec3(12, 1, -12), vec3(0, 1, 0)), 14);
    expect(types(ev)).toContain('shiftChange');
    expect(ev.some((e) => e.type === 'pagerRing' && e.guardId === 'Tag')).toBe(true);
  });
});

describe('Level „Haus Kronberg“ (Greybox)', async () => {
  const { KRONBERG_MISSION: M } = await import('../levels/kronberg');
  const { NavGrid } = await import('./navgrid');
  const { resolveVariants, variantPositions } = await import('./variants');

  /** Begehbarer, vom Start erreichbarer Standpunkt in Griffweite eines Objekts. */
  function standFor(nav: InstanceType<typeof NavGrid>, pos: Vec3): Vec3 | undefined {
    for (const r of [0.6, 0.9, 1.2, 1.5]) {
      for (let k = 0; k < 12; k++) {
        const p = vec3(pos.x + r * Math.cos((k * Math.PI) / 6), 0, pos.z + r * Math.sin((k * Math.PI) / 6));
        if (nav.isWalkable(p) && nav.findPath(M.playerStart, p)) return vec3(p.x, 1, p.z);
      }
    }
    return undefined;
  }

  it('alle Objekte (inkl. Karten-Varianten) und Wachrouten sind erreichbar', () => {
    const nav = NavGrid.fromMission(M);
    for (const id of ['backDoor', 'techDoor', 'vaultDoor']) nav.open(id);
    for (const it of M.interactables) {
      for (const p of variantPositions(M, it.id)) expect(standFor(nav, p), `${it.id} @ ${p.x},${p.z}`).toBeDefined();
    }
    expect(nav.findPath(M.playerStart, M.extraction.pos)).not.toBeNull();
    for (const g of [...M.guards, ...M.shiftChange!.arriving]) {
      for (const route of [g.waypoints, ...(g.altRoutes ?? [])]) {
        for (let i = 0; i < route.length; i++) {
          expect(nav.findPath(route[i], route[(i + 1) % route.length]), `${g.id} ${i}`).not.toBeNull();
        }
      }
      expect(nav.findPath(g.waypoints[0], M.shiftChange!.exit), `${g.id} → Ausgang`).not.toBeNull();
    }
  });

  it('lautloser Durchlauf: Hintertür, Karte, Bypass, Vitrine mit Glasschneider, Exponat, Flucht', () => {
    const m = resolveVariants(M, 1);
    const s = new HeistSession({ ...m, guards: [], shiftChange: undefined, cameras: [] }, () => false, undefined, { loadout: ['glasscutter'] });
    const nav = s.nav;
    const doUse = (id: string) => {
      const it = s.interactables.find((i) => i.id === id)!;
      const from = standFor(nav, it.pos)!;
      expect(from, id).toBeDefined();
      for (let t = 0; t < 8 && it.enabled && !s.minigame; t += DT) s.update(DT, at(from, it.pos, { holdingInteract: true }));
      let prev = false;
      for (let t = 0; t < 20 && s.minigame; t += DT) {
        const g = s.minigame;
        const press: boolean = Math.abs(g.indicator - (g.window[0] + g.window[1]) / 2) < 0.03 && !prev;
        prev = press;
        s.update(DT, at(from, it.pos, { actionPressed: press }));
      }
      s.update(DT, at(from, it.pos));
      expect(it.enabled, `${id} nicht erledigt`).toBe(false);
    };
    const carryOut = () => {
      const exit = vec3(M.extraction.pos.x, 1, M.extraction.pos.z);
      run(s, at(exit, vec3(exit.x, 1, exit.z + 3)), 0.1);
      expect(s.carried).toBeNull();
    };
    doUse('backDoor');
    doUse('techDoor');
    doUse('keycard');
    doUse('bypass');
    expect(s.sensorsActive.size).toBe(0);
    doUse('case1');
    expect(s.status).toBe('stealth');
    carryOut();
    doUse('lot');
    carryOut();
    expect(s.requiredDone()).toBe(true);
    const exit = vec3(M.extraction.pos.x, 1, M.extraction.pos.z);
    run(s, at(vec3(exit.x + 0.5, 1, exit.z - 0.5), exit, { holdingInteract: true }), 1.5);
    expect(s.status).toBe('escaped');
    expect(s.securedLoot).toBe(85000);
  });
});
