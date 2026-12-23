import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;

function mint(extra: Partial<MissionDefinition> = {}): MissionDefinition {
  return {
    id: 'test-mint', name: 'Münzamt', playerStart: vec3(0, 1, 0), objectives: [{ id: 'vault', label: 'Tresor' }],
    blocks: [
      { pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 40), kind: 'floor' },
      { id: 'vaultDoor', pos: vec3(0, 2, 6), size: vec3(3, 4, 0.4), kind: 'door' },
    ],
    interactables: [
      { id: 'vaultDoor', label: 'Thermit anbringen', pos: vec3(0, 1.2, 5.6), radius: 2, holdTime: 2, requires: 'thermite',
        effect: { thermite: { duration: 20 }, open: 'vaultDoor', completes: 'vault' } },
      { id: 'presses', label: 'Pressen abschalten', pos: vec3(-5, 1, 0), radius: 2, holdTime: 1, effect: { disableSensors: 'pressen' } },
    ],
    sensors: [{ id: 'pressen', label: 'Prägepressen', powered: true }],
    noiseMasks: [{ pos: vec3(0, 0, 4), size: vec3(16, 4, 12), sensors: 'pressen' }],
    // Wache 9 m vom Tresor: Thermit (14 m) hört sie normal, gedämpft (5,6 m) nicht
    guards: [{ id: 'Wache', pos: vec3(9, 0, 6), waypoints: [vec3(9, 0, 6)] }],
    lightZones: [], ambientLight: 0.1,
    extraction: { pos: vec3(0, 0, -15), radius: 1.5 },
    ...extra,
  };
}

function at(pos: Vec3, look: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'stand', moving: false, holdingInteract: false, ...extra };
}

function run(s: HeistSession, input: PlayerFrameInput, seconds: number): HeistEvent[] {
  const out: HeistEvent[] = [];
  for (let t = 0; t < seconds; t += DT) out.push(...s.update(DT, input).events);
  return out;
}

const AT_DOOR = vec3(0, 1, 4);
const DOOR = vec3(0, 1.2, 5.6);
/** Sichtlinie nur, wenn keine der beiden Seiten hinter der Tür (z > 5,8) steht – die Wache steht seitlich, also ohne Sicht. */
const noLos = () => false;

describe('Thermit-Ladung', () => {
  it('verbraucht die Ladung, brennt ohne Verklemmen durch und öffnet die Tür', () => {
    const s = new HeistSession(mint({ guards: [] }), noLos, undefined, { loadout: ['thermite'] });
    const ev = run(s, at(AT_DOOR, DOOR, { holdingInteract: true }), 2.2);
    expect(ev).toContainEqual({ type: 'drillStarted', id: 'vaultDoor', tool: 'thermite' });
    expect(s.inventory.has('thermite')).toBe(false);
    expect(s.thermiteUsed).toBe(1);
    const opened: string[] = [];
    let jammed = false;
    for (let t = 0; t < 21; t += DT) {
      const f = s.update(DT, at(vec3(0, 1, -2), DOOR));
      opened.push(...f.opened);
      jammed ||= f.events.some((e) => e.type === 'drillJammed');
    }
    expect(jammed).toBe(false);
    expect(opened).toContain('vaultDoor');
  });

  it('ohne Ladung nicht anbringbar', () => {
    const s = new HeistSession(mint({ guards: [] }), noLos, undefined, { loadout: [] });
    run(s, at(AT_DOOR, DOOR, { holdingInteract: true }), 2.5);
    expect(s.drills).toHaveLength(0);
  });
});

describe('Lärmzone der Prägepressen', () => {
  const burn = (s: HeistSession) => {
    run(s, at(AT_DOOR, DOOR, { holdingInteract: true }), 2.2);
    run(s, at(vec3(0, 1, -2), DOOR), 3);
  };

  it('laufende Pressen übertönen das Thermit – die Wache bleibt ruhig', () => {
    const s = new HeistSession(mint(), noLos, undefined, { loadout: ['thermite'] });
    burn(s);
    expect(s.noiseMaskedAt(DOOR)).toBe(true);
    expect(s.guards[0].state).toBe('patrol');
  });

  it('abgeschaltete Pressen: die Wache hört das Thermit', () => {
    const s = new HeistSession(mint(), noLos, undefined, { loadout: ['thermite'] });
    run(s, at(vec3(-3.5, 1, 0), vec3(-5, 1, 0), { holdingInteract: true }), 1.3);
    run(s, at(vec3(-3.5, 1, 0), vec3(-5, 1, 0)), 0.1);
    expect(s.noiseMaskedAt(DOOR)).toBe(false);
    burn(s);
    expect(s.guards[0].state).not.toBe('patrol');
  });
});

describe('Level „Münzamt Nord“ (Greybox)', async () => {
  const { MUENZAMT_MISSION: M } = await import('../levels/muenzamt');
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
  });

  it('Tresortür liegt in der Lärmzone, die Hallenaufsicht kommt dem Thermit nie zu nahe', () => {
    const s = new HeistSession(M, () => true, undefined, { loadout: [] });
    const door = M.interactables.find((i) => i.id === 'vaultDoor')!.pos;
    expect(s.noiseMaskedAt(door)).toBe(true);
    const masked = 14 * 0.4;
    for (const g of M.guards.filter((x) => x.id === 'Hallenaufsicht')) {
      for (const route of [g.waypoints, ...(g.altRoutes ?? [])]) {
        for (const w of route) expect(Math.hypot(w.x - door.x, w.z - door.z)).toBeGreaterThan(masked + 1);
      }
    }
  });

  it('Durchlauf: Kittel, Thermit, Gold, Karte, Schacht (ohne Wachen)', () => {
    const m = resolveVariants(M, 2);
    const s = new HeistSession({ ...m, guards: [], cameras: [], civilians: [] }, () => true, undefined, { loadout: ['thermite'] });
    const doUse = (id: string, wait = 6) => {
      const it = s.interactables.find((i) => i.id === id)!;
      const from = standFor(s.nav, it.pos)!;
      expect(from, id).toBeDefined();
      s.update(DT, at(from, it.pos));
      for (let t = 0; t < wait && it.enabled; t += DT) s.update(DT, at(from, it.pos, { holdingInteract: true }));
      s.update(DT, at(from, it.pos));
      expect(it.enabled, id).toBe(false);
    };
    doUse('uniform');
    expect(s.inventory.has('uniform')).toBe(true);
    doUse('vaultDoor');
    run(s, at(vec3(4, 1, 2.5), vec3(7.6, 1.2, 2.5)), 31);
    expect(s.nav.isWalkable(vec3(8, 0, 2.5))).toBe(true);
    doUse('gold1');
    expect(s.carried?.value).toBe(110000);
    doUse('keycard');
    doUse('plateDoor');
    const exit = vec3(M.extraction.pos.x, 1, M.extraction.pos.z);
    s.update(DT, at(exit, vec3(exit.x, 1, exit.z - 3)));
    expect(s.securedLoot).toBe(110000);
    expect(s.status).toBe('stealth');
  });
});
