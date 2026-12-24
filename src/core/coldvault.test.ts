import { describe, expect, it } from 'vitest';
import { applyDebrief, buy, newCampaign } from './campaign';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;

function bunker(extra: Partial<MissionDefinition> = {}): MissionDefinition {
  return {
    id: 'test-bunker', name: 'Bunker', playerStart: vec3(0, 1, -8), objectives: [{ id: 'net', label: 'Netz' }],
    blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(30, 0.2, 30), kind: 'floor' }],
    interactables: [
      { id: 'terminal', label: 'Terminal hacken', pos: vec3(0, 1.2, 0), radius: 2, holdTime: 1, effect: { hack: { nodes: 3 }, disableSweepers: ['Wärme Serverraum'], completes: 'net' } },
      { id: 'emp', label: 'EMP zünden', pos: vec3(8, 1, 8), radius: 2, holdTime: 1, requires: 'emp', effect: { emp: { radius: 6 } } },
    ],
    guards: [],
    lightZones: [], ambientLight: 0.1,
    extraction: { pos: vec3(0, 0, -12), radius: 1.5 },
    sweepers: [{ id: 'Wärme Serverraum', kind: 'heat', path: [vec3(-8, 0, 8)], speed: 0, radius: 2.5, height: 3, fillTime: 3 }],
    cameras: [
      { id: 'nah', pos: vec3(10, 2.8, 10), yaw: 0, pitch: 0.3, sweep: 0, sweepSpeed: 0 },
      { id: 'fern', pos: vec3(-12, 2.8, -12), yaw: 0, pitch: 0.3, sweep: 0, sweepSpeed: 0 },
    ],
    lasers: [{ id: 'laserNah', a: vec3(6, 1, 11), b: vec3(10, 1, 11) }],
    ...extra,
  };
}

function at(pos: Vec3, look: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'crouch', moving: false, holdingInteract: false, ...extra };
}

const TERM_FROM = vec3(0, 1, -1.2);
const TERM = vec3(0, 1.2, 0);

function startHack(s: HeistSession): HeistEvent[] {
  const ev: HeistEvent[] = [];
  for (let t = 0; t < 1.5 && !s.minigame; t += DT) ev.push(...s.update(DT, at(TERM_FROM, TERM, { holdingInteract: true })).events);
  return ev;
}

/** Knoten treffen (wie beim Dietrich) – `missFirst` Fehlversuche vorweg. */
function playHack(s: HeistSession, missFirst = 0): HeistEvent[] {
  const ev: HeistEvent[] = [];
  let prev = false;
  let misses = 0;
  for (let t = 0; t < 30 && s.minigame; t += DT) {
    const g = s.minigame;
    const mid = (g.window[0] + g.window[1]) / 2;
    let press: boolean;
    if (misses < missFirst) {
      press = (g.indicator < g.window[0] - 0.1 || g.indicator > g.window[1] + 0.1) && !prev;
      if (press) misses++;
    } else press = Math.abs(g.indicator - mid) < 0.03 && !prev;
    prev = press;
    ev.push(...s.update(DT, at(TERM_FROM, TERM, { actionPressed: press })).events);
  }
  return ev;
}

describe('Hacking-Terminal', () => {
  it('drei Knoten: Wärmesensor aus, Ziel erledigt', () => {
    const s = new HeistSession(bunker(), () => false);
    expect(startHack(s).map((e) => e.type)).toContain('hackStarted');
    expect(s.minigame?.kind).toBe('hack');
    const ev = playHack(s);
    expect(ev).toContainEqual({ type: 'sweeperDisabled', id: 'Wärme Serverraum' });
    expect(s.completed.has('net')).toBe(true);
    expect(s.status).toBe('stealth');
  });

  it('zwei Fehler gehen noch, der dritte verfolgt den Einbruch zurück → Alarm', () => {
    const ok = new HeistSession(bunker(), () => false);
    startHack(ok);
    playHack(ok, 2);
    expect(ok.completed.has('net')).toBe(true);
    expect(ok.status).toBe('stealth');

    const bad = new HeistSession(bunker(), () => false);
    startHack(bad);
    const ev = playHack(bad, 3);
    expect(ev).toContainEqual({ type: 'hackTraced', id: 'terminal' });
    expect(bad.minigame).toBeNull();
    expect(bad.completed.has('net')).toBe(false);
    expect(bad.status).toBe('loud');
  });
});

describe('Wärmesensor', () => {
  it('erfasst auch geduckt und ohne Sichtlinie, braucht aber 3 s', () => {
    const s = new HeistSession(bunker(), () => false);
    const spot = vec3(-8, 1, 8);
    for (let t = 0; t < 2; t += DT) s.update(DT, at(spot, vec3(0, 1, 0)));
    expect(s.status).toBe('stealth');
    for (let t = 0; t < 1.2; t += DT) s.update(DT, at(spot, vec3(0, 1, 0)));
    expect(s.status).toBe('loud');
  });

  it('Strom aus hilft nicht (Notstrom)', () => {
    const s = new HeistSession(bunker({
      interactables: [{ id: 'p', label: 'Strom', pos: vec3(0, 1.2, 0), radius: 2, holdTime: 1, effect: { cutPower: true } }],
    }), () => false);
    for (let t = 0; t < 1.5; t += DT) s.update(DT, at(TERM_FROM, TERM, { holdingInteract: true }));
    expect(s.powerOn).toBe(false);
    expect(s.sweepers[0].active).toBe(true);
  });
});

describe('EMP-Ladung', () => {
  it('legt nur Elektronik im Umkreis lahm und wird verbraucht', () => {
    const s = new HeistSession(bunker(), () => false, undefined, { loadout: ['emp'] });
    const ev: HeistEvent[] = [];
    for (let t = 0; t < 1.5; t += DT) ev.push(...s.update(DT, at(vec3(7, 1, 7), vec3(8, 1, 8), { holdingInteract: true })).events);
    expect(ev.map((e) => e.type)).toContain('empDetonated');
    expect(s.cameras.find((c) => c.spawn.id === 'nah')!.state).toBe('off');
    expect(s.cameras.find((c) => c.spawn.id === 'fern')!.state).toBe('active');
    s.update(DT, at(vec3(7, 1, 7), vec3(8, 1, 8)));
    expect(s.lasers[0].active).toBe(false);
    expect(s.sweepers[0].active).toBe(true); // Wärmesensor ist 16 m entfernt
    expect(s.inventory.has('emp')).toBe(false);
    expect(s.empUsed).toBe(1);
  });

  it('Kampagne: EMP kaufen und verbrauchen', () => {
    const c = newCampaign();
    c.balance = 10000;
    c.xp = 1500; // EMP gibt es ab Stufe 5
    expect(buy(c, 'emp')).toBe('ok');
    expect(c.stock.emp).toBe(1);
    applyDebrief(c, {
      missionId: 'm06-coldvault', timeSeconds: 100, loot: 0, maxLoot: 1, ghost: false, timesSpotted: 0, takedowns: 0,
      pagersUsed: 0, kills: 0, civiliansKilled: 0, hostages: 0, policeStage: 0, failed: true, failReason: 'arrested', escapeRoute: null,
      objectivesDone: [], rank: 'D',
    }, { ziptiesUsed: 0, empUsed: 1 });
    expect(c.stock.emp).toBe(0);
  });
});

describe('Level „ColdVault“ (Greybox)', async () => {
  const { COLDVAULT_MISSION: M } = await import('../levels/coldvault');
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

  it('alle Objekte und Wachrouten erreichbar; Datenkern nur durch den Wärmesensor', () => {
    const nav = NavGrid.fromMission(M);
    for (const id of ['secDoor', 'ctrlDoor', 'vaultDoor']) nav.open(id);
    for (const it of M.interactables) {
      for (const p of variantPositions(M, it.id)) expect(standFor(nav, p), `${it.id} @ ${p.x},${p.z}`).toBeDefined();
    }
    expect(nav.findPath(M.playerStart, M.extraction.pos)).not.toBeNull();
    for (const g of M.guards) {
      for (const route of [g.waypoints, ...(g.altRoutes ?? [])]) {
        for (let i = 0; i < route.length; i++) expect(nav.findPath(route[i], route[(i + 1) % route.length]), `${g.id} ${i}`).not.toBeNull();
      }
    }
    // jeder Weg zum Datenkern führt durch den Sensorkreis
    const sensor = M.sweepers![0];
    const core = standFor(nav, M.interactables.find((i) => i.id === 'dataCore')!.pos)!;
    const path = [M.playerStart, ...nav.findPath(M.playerStart, core)!];
    const minDist = Math.min(...path.map((p) => Math.hypot(p.x - sensor.path[0].x, p.z - sensor.path[0].z)));
    expect(minDist).toBeLessThan(sensor.radius);
    // Sprint (5,6 m/s) durch den Kreis dauert länger als die Erfassung
    expect((2 * sensor.radius) / 5.6).toBeGreaterThan(sensor.fillTime!);
  });

  it('am Startpunkt bleibt man unentdeckt (geduckt, 30 s)', () => {
    for (const seed of [0, 1, 2, 3]) {
      const s = new HeistSession(resolveVariants(M, seed), () => true);
      const start = vec3(M.playerStart.x, 1, M.playerStart.z);
      for (let t = 0; t < 30; t += DT) s.update(DT, at(start, vec3(0, 1, 0)));
      expect(s.status, `Seed ${seed}`).toBe('stealth');
    }
  });

  it('lautloser Durchlauf: EMP, Büro, Leitstand hacken, Klima hacken, Daten + Wallets zum Aufzug', () => {
    const m = resolveVariants(M, 4);
    const s = new HeistSession({ ...m, guards: [], cameras: [] }, () => false, undefined, { loadout: ['emp'] });
    const solve = (from: Vec3, look: Vec3) => {
      let prev = false;
      for (let t = 0; t < 30 && s.minigame; t += DT) {
        const g = s.minigame;
        const press: boolean = Math.abs(g.indicator - (g.window[0] + g.window[1]) / 2) < 0.03 && !prev;
        prev = press;
        s.update(DT, at(from, look, { actionPressed: press }));
      }
    };
    const doUse = (id: string) => {
      const it = s.interactables.find((i) => i.id === id)!;
      const from = standFor(s.nav, it.pos)!;
      expect(from, id).toBeDefined();
      s.update(DT, at(from, it.pos));
      for (let t = 0; t < 6 && it.enabled && !s.minigame; t += DT) s.update(DT, at(from, it.pos, { holdingInteract: true }));
      solve(from, it.pos);
      s.update(DT, at(from, it.pos));
      expect(it.enabled, id).toBe(false);
    };
    const exit = vec3(M.extraction.pos.x, 1, M.extraction.pos.z);
    const dropOff = () => {
      s.update(DT, at(exit, vec3(exit.x + 3, 1, exit.z)));
      expect(s.carried).toBeNull();
    };
    doUse('empSpot');
    s.update(DT, at(vec3(-8, 1, 0), vec3(0, 1, 0)));
    expect(s.lasers.every((l) => !l.active)).toBe(true);
    doUse('secDoor');
    doUse('keycard');
    doUse('ctrlDoor');
    doUse('vaultTerminal');
    expect(s.completed.has('vault')).toBe(true);
    doUse('serverTerminal');
    expect(s.sweepers[0].active).toBe(false);
    doUse('dataCore');
    dropOff();
    doUse('wallets');
    dropOff();
    expect(s.status).toBe('stealth');
    expect(s.requiredDone()).toBe(true);
    s.update(DT, at(vec3(exit.x + 0.5, 1, exit.z), exit));
    for (let t = 0; t < 1.5; t += DT) s.update(DT, at(vec3(exit.x + 0.5, 1, exit.z), exit, { holdingInteract: true }));
    expect(s.status).toBe('escaped');
    expect(s.securedLoot).toBe(140000);
  });
});
