import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';
import { Sweeper } from './sweepers';

const DT = 1 / 60;

function yard(extra: Partial<MissionDefinition> = {}): MissionDefinition {
  return {
    id: 'test-yard', name: 'Hof', playerStart: vec3(0, 1, -10), objectives: [],
    blocks: [
      { pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 40), kind: 'floor' },
      { id: 'blocker', pos: vec3(5, 1.3, 5), size: vec3(6, 2.6, 2.4), kind: 'prop' },
      { id: 'placed', pos: vec3(-5, 1.3, 5), size: vec3(6, 2.6, 2.4), kind: 'prop', spawnOn: 'effect' },
    ],
    interactables: [
      { id: 'power', label: 'Strom', pos: vec3(-15, 1.3, -15), radius: 2, holdTime: 1, effect: { cutPower: true } },
      { id: 'jam', label: 'Störsender', pos: vec3(15, 1.3, -15), radius: 2, holdTime: 1, effect: { jammer: { delay: 60 } } },
      { id: 'crane', label: 'Kran', pos: vec3(0, 1.5, 0), radius: 2.5, holdTime: 2, effect: { open: 'blocker', spawn: ['placed'] } },
    ],
    guards: [],
    lightZones: [], ambientLight: 0.1,
    extraction: { pos: vec3(0, 0, -18), radius: 1.5 },
    sweepers: [
      { id: 'Scheinwerfer Nord', kind: 'searchlight', path: [vec3(-10, 0, 10), vec3(10, 0, 10)], speed: 2, radius: 3, height: 12, mast: vec3(0, 12, 18) },
      { id: 'Drohne', kind: 'drone', path: [vec3(-10, 0, -5), vec3(10, 0, -5), vec3(10, 0, 0), vec3(-10, 0, 0)], speed: 3, radius: 2.5, height: 8 },
    ],
    ...extra,
  };
}

function at(pos: Vec3, look: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'crouch', moving: false, holdingInteract: false, ...extra };
}

function run(s: HeistSession, input: PlayerFrameInput | (() => PlayerFrameInput), seconds: number): HeistEvent[] {
  const out: HeistEvent[] = [];
  for (let t = 0; t < seconds; t += DT) out.push(...s.update(DT, typeof input === 'function' ? input() : input).events);
  return out;
}

function use(s: HeistSession, id: string, from: Vec3): HeistEvent[] {
  const it = s.interactables.find((i) => i.id === id)!;
  // eine Frame loslassen (Halte-Sperre nach der letzten Interaktion)
  const ev: HeistEvent[] = [...s.update(DT, at(from, it.pos)).events];
  for (let t = 0; t < 6 && it.enabled; t += DT) ev.push(...s.update(DT, at(from, it.pos, { holdingInteract: true })).events);
  return ev;
}

const SAFE = vec3(-18, 1, -18);

describe('Sweeper (Suchscheinwerfer, Drohne)', () => {
  it('Scheinwerfer pendelt hin und her, Drohne fliegt im Kreis', () => {
    const light = new Sweeper(yard().sweepers![0]);
    const xs: number[] = [];
    for (let t = 0; t < 25; t += DT) {
      light.update(DT, { pos: SAFE, stance: 'stand' }, () => true);
      xs.push(light.pos.x);
    }
    expect(Math.max(...xs)).toBeCloseTo(10, 1);
    expect(xs[xs.length - 1]).toBeLessThan(10); // ist umgekehrt
    const drone = new Sweeper(yard().sweepers![1]);
    for (let t = 0; t < 50 / 3 + 0.01; t += DT) drone.update(DT, { pos: SAFE, stance: 'stand' }, () => true);
    // eine Runde = 50 m bei 3 m/s → wieder am Start
    expect(drone.pos.x).toBeCloseTo(-10, 0);
    expect(drone.pos.z).toBeCloseTo(-5, 0);
  });

  it('im Lichtkegel: nach ~1,5 s erfasst → (Funk-)Alarm; Licht macht taghell', () => {
    const s = new HeistSession(yard({ sweepers: [{ ...yard().sweepers![0], speed: 0 }] }), () => true);
    const spot = vec3(-10, 1, 10);
    expect(s.lightAt(spot)).toBeGreaterThan(0.9);
    const ev = run(s, at(spot, vec3(0, 1, 0), { stance: 'stand' }), 1.6);
    expect(ev.map((e) => e.type)).toContain('sweeperSpotted');
    expect(s.status).toBe('loud');
  });

  it('kurz durchhuschen geht: Anzeige baut sich wieder ab', () => {
    const s = new HeistSession(yard({ sweepers: [{ ...yard().sweepers![0], speed: 0 }] }), () => true);
    run(s, at(vec3(-10, 1, 10), vec3(0, 1, 0), { stance: 'stand' }), 0.8);
    run(s, at(SAFE, vec3(0, 1, 0)), 3);
    expect(s.sweepers[0].detection).toBe(0);
    expect(s.status).toBe('stealth');
  });

  it('Strom aus löscht Scheinwerfer, Störsender holt Drohnen herunter', () => {
    const s = new HeistSession(yard(), () => true);
    const p = use(s, 'power', vec3(-14, 1, -14));
    expect(p.map((e) => e.type), JSON.stringify(s.interactables.find((i) => i.id === 'power'))).toContain('powerCut');
    expect(p).toContainEqual({ type: 'sweeperDisabled', id: 'Scheinwerfer Nord' });
    expect(s.sweepers[1].active).toBe(true); // Drohne hat Akku
    const j = use(s, 'jam', vec3(14, 1, -14));
    expect(j).toContainEqual({ type: 'sweeperDisabled', id: 'Drohne' });
    expect(s.sweepers.every((w) => !w.active)).toBe(true);
  });
});

describe('Kran (Block entfernen + Block erscheinen lassen)', () => {
  it('versetzt den Container: alter Platz frei, neuer blockiert, frame.spawned meldet ihn', () => {
    const s = new HeistSession(yard({ sweepers: [] }), () => false);
    expect(s.nav.isWalkable(vec3(5, 0, 5))).toBe(false);
    expect(s.nav.isWalkable(vec3(-5, 0, 5))).toBe(true);
    const it = s.interactables.find((i) => i.id === 'crane')!;
    let spawned: string[] = [];
    let opened: string[] = [];
    for (let t = 0; t < 3 && it.enabled; t += DT) {
      const f = s.update(DT, at(vec3(0, 1, -1.5), it.pos, { holdingInteract: true }));
      spawned = spawned.concat(f.spawned);
      opened = opened.concat(f.opened);
    }
    expect(opened).toEqual(['blocker']);
    expect(spawned).toEqual(['placed']);
    expect(s.nav.isWalkable(vec3(5, 0, 5))).toBe(true);
    expect(s.nav.isWalkable(vec3(-5, 0, 5))).toBe(false);
  });
});

describe('Level „Sektor 4“ (Greybox)', async () => {
  const { SEKTOR4_MISSION: M } = await import('../levels/sektor4');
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

  it('Goldcontainer ist erst nach dem Kran erreichbar; alles andere sofort', () => {
    const nav = NavGrid.fromMission(M);
    nav.open('officeDoor');
    const gold = M.interactables.find((i) => i.id === 'goldDoor')!;
    expect(standFor(nav, gold.pos)).toBeUndefined();
    for (const it of M.interactables.filter((i) => i.id !== 'goldDoor')) {
      for (const p of variantPositions(M, it.id)) expect(standFor(nav, p), `${it.id} @ ${p.x},${p.z}`).toBeDefined();
    }
    nav.open('blocker');
    nav.spawn('placedBox');
    expect(standFor(nav, gold.pos)).toBeDefined();
    expect(nav.findPath(M.playerStart, M.extraction.pos)).not.toBeNull();
    for (const g of M.guards) {
      for (const route of [g.waypoints, ...(g.altRoutes ?? [])]) {
        for (let i = 0; i < route.length; i++) expect(nav.findPath(route[i], route[(i + 1) % route.length]), `${g.id} ${i}`).not.toBeNull();
      }
    }
  });

  it('Startpunkt liegt außerhalb aller Scheinwerfer-, Drohnen- und Kamerabereiche', () => {
    const s = new HeistSession(M, () => true);
    const start = vec3(M.playerStart.x, 1, M.playerStart.z);
    run(s, at(start, vec3(0, 1, 0), { stance: 'stand' }), 20);
    expect(s.status).toBe('stealth');
  });

  it('lautloser Durchlauf: Kran, Siegel bohren, zweimal Gold zum Boot', () => {
    const m = resolveVariants(M, 3);
    const s = new HeistSession({ ...m, guards: [], sweepers: [], cameras: [] }, () => false, undefined, { loadout: ['drill'] });
    const doUse = (id: string) => {
      const it = s.interactables.find((i) => i.id === id)!;
      const from = standFor(s.nav, it.pos)!;
      expect(from, id).toBeDefined();
      s.update(DT, at(from, it.pos));
      for (let t = 0; t < 10 && it.enabled; t += DT) s.update(DT, at(from, it.pos, { holdingInteract: true }));
      s.update(DT, at(from, it.pos));
      expect(it.enabled, id).toBe(false);
      return from;
    };
    doUse('crane');
    expect(s.completed.has('crane')).toBe(true);
    const near = doUse('goldDoor');
    const d = s.drills[0];
    for (let t = 0; t < 150 && !d.done; t += DT) {
      s.update(DT, at(near, d.pos));
      if (d.jammed) {
        for (let k = 0; k < 2.2 / DT; k++) s.update(DT, at(near, d.pos, { holdingInteract: true }));
        s.update(DT, at(near, d.pos));
      }
    }
    expect(d.done).toBe(true);
    const exit = vec3(M.extraction.pos.x, 1, M.extraction.pos.z);
    for (let n = 0; n < 2; n++) {
      const bag = s.bags[0];
      expect(bag, `Beutel ${n}`).toBeDefined();
      const bp = vec3(bag!.pos.x, 1, bag!.pos.z);
      const from = standFor(s.nav, bp)!;
      s.update(DT, at(from, bp));
      for (let t = 0; t < 2 && !s.carried; t += DT) s.update(DT, at(from, bp, { holdingInteract: true }));
      expect(s.carried, `Beutel ${n} aufheben`).not.toBeNull();
      run(s, at(exit, vec3(exit.x, 1, exit.z + 3)), 0.1);
      expect(s.carried).toBeNull();
    }
    expect(s.requiredDone()).toBe(true);
    s.update(DT, at(vec3(exit.x, 1, exit.z - 0.5), exit));
    run(s, at(vec3(exit.x, 1, exit.z - 0.5), exit, { holdingInteract: true }), 1.5);
    expect(s.status).toBe('escaped');
    expect(s.securedLoot).toBe(170000);
  });
});
