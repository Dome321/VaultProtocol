import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;

function gallery(extra: Partial<MissionDefinition> = {}): MissionDefinition {
  return {
    id: 'test-gallery', name: 'Galerie', playerStart: vec3(0, 1, -8), objectives: [{ id: 'art', label: 'Kunst' }],
    blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(30, 0.2, 30), kind: 'floor' }],
    interactables: [
      { id: 'forge', label: 'Fälschung nehmen', pos: vec3(-8, 1, -8), radius: 2, holdTime: 1, effect: { give: 'forgery' } },
      {
        id: 'painting', label: 'Gemälde abhängen', pos: vec3(0, 1.5, 5), radius: 2, holdTime: 2,
        effect: { loot: 80000, bagKind: 'painting', completes: 'art', fragile: true, alarmContact: { sensors: 'rahmen', swap: 'forgery' } },
      },
    ],
    sensors: [{ id: 'rahmen', label: 'Alarmkontakte', powered: false }],
    guards: [],
    lightZones: [], ambientLight: 0.1,
    extraction: { pos: vec3(0, 0, -12), radius: 1.5 },
    sweepers: [{ id: 'IR Saal', kind: 'motion', path: [vec3(8, 0, 0)], speed: 0, radius: 3, height: 3, fillTime: 1.5 }],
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

const IR = vec3(8, 1, 0);

describe('Infrarot-Bewegungsmelder', () => {
  it('Stillstehen im Feld bleibt unbemerkt', () => {
    const s = new HeistSession(gallery(), () => true);
    run(s, at(IR, vec3(0, 1, 0)), 10);
    expect(s.status).toBe('stealth');
    expect(s.sweepers[0].detection).toBe(0);
  });

  it('aufrecht bewegen löst nach 1,5 s aus', () => {
    const s = new HeistSession(gallery(), () => true);
    run(s, at(IR, vec3(0, 1, 0), { moving: true }), 1.7);
    expect(s.status).toBe('loud');
  });

  it('geduckt schleichen dauert fast dreimal so lange – kurze Strecken gehen', () => {
    const s = new HeistSession(gallery(), () => true);
    run(s, at(IR, vec3(0, 1, 0), { moving: true, stance: 'crouch' }), 3);
    expect(s.status).toBe('stealth');
    run(s, at(IR, vec3(0, 1, 0), { moving: true, stance: 'crouch' }), 2);
    expect(s.status).toBe('loud');
  });
});

describe('Alarmkontakt am Rahmen', () => {
  const takePainting = (s: HeistSession) => run(s, at(vec3(0, 1, 3.5), vec3(0, 1.5, 5), { holdingInteract: true }), 2.2);

  it('ohne Fälschung: Alarm', () => {
    const s = new HeistSession(gallery(), () => false);
    const ev = takePainting(s);
    expect(ev).toContainEqual({ type: 'sensorTripped', id: 'painting', sensor: 'rahmen' });
    expect(s.status).toBe('loud');
  });

  it('mit Fälschung: getauscht, kein Alarm, Fälschung verbraucht', () => {
    const s = new HeistSession(gallery(), () => false, undefined, { loadout: ['forgery'] });
    const ev = takePainting(s);
    expect(ev).toContainEqual({ type: 'forgerySwapped', id: 'painting' });
    expect(s.status).toBe('stealth');
    expect(s.inventory.has('forgery')).toBe(false);
    expect(s.carried?.kind).toBe('painting');
  });
});

describe('Zerbrechliche Beute', () => {
  it('jedes Abwerfen kostet 25 %', () => {
    const s = new HeistSession(gallery(), () => false, undefined, { loadout: ['forgery'] });
    run(s, at(vec3(0, 1, 3.5), vec3(0, 1.5, 5), { holdingInteract: true }), 2.2);
    s.update(DT, at(vec3(0, 1, 3.5), vec3(0, 1, 0)));
    const ev = s.update(DT, at(vec3(0, 1, 3.5), vec3(0, 1, 0), { dropBag: true })).events;
    expect(ev).toContainEqual({ type: 'bagDamaged', bagId: 'painting', value: 60000 });
    expect(s.bags[0].value).toBe(60000);
  });
});

describe('Level „Galerie Belvedere“ (Greybox)', async () => {
  const { BELVEDERE_MISSION: M } = await import('../levels/belvedere');
  const { NavGrid } = await import('./navgrid');
  const { resolveVariants, variantPositions } = await import('./variants');

  function standFor(nav: InstanceType<typeof NavGrid>, pos: Vec3, avoid: { c: Vec3; r: number }[] = []): Vec3 | undefined {
    for (const r of [0.6, 0.9, 1.2, 1.5]) {
      for (let k = 0; k < 12; k++) {
        const p = vec3(pos.x + r * Math.cos((k * Math.PI) / 6), 0, pos.z + r * Math.sin((k * Math.PI) / 6));
        if (avoid.some((a) => Math.hypot(p.x - a.c.x, p.z - a.c.z) < a.r)) continue;
        if (nav.isWalkable(p) && nav.findPath(M.playerStart, p)) return vec3(p.x, 1, p.z);
      }
    }
    return undefined;
  }

  it('alle Objekte und Wachrouten erreichbar (Türen offen)', () => {
    const nav = NavGrid.fromMission(M);
    for (const id of ['secDoor', 'cellarDoor']) nav.open(id);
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

  it('Hauptgemälde und Statuen sind von außerhalb der Bewegungsmelder greifbar (Präzisions-Ghost)', () => {
    const nav = NavGrid.fromMission(M);
    const avoid = M.sweepers!.map((s) => ({ c: s.path[0], r: s.radius + 0.2 }));
    for (const id of ['painting', 'statuette', 'vase']) {
      const it = M.interactables.find((i) => i.id === id)!;
      expect(standFor(nav, it.pos, avoid), id).toBeDefined();
    }
  });

  it('lautloser Durchlauf: Fälschung tauschen, Gemälde vorsichtig zum Oberlicht', () => {
    const m = resolveVariants(M, 6);
    const s = new HeistSession({ ...m, guards: [], cameras: [], civilians: [] }, () => true, undefined, { loadout: [] });
    const avoid = M.sweepers!.map((sw) => ({ c: sw.path[0], r: sw.radius + 0.2 }));
    const doUse = (id: string) => {
      const it = s.interactables.find((i) => i.id === id)!;
      const from = standFor(s.nav, it.pos, avoid)!;
      expect(from, id).toBeDefined();
      s.update(DT, at(from, it.pos));
      for (let t = 0; t < 6 && it.enabled; t += DT) s.update(DT, at(from, it.pos, { holdingInteract: true }));
      s.update(DT, at(from, it.pos));
      expect(it.enabled, id).toBe(false);
    };
    doUse('forgery');
    doUse('painting');
    expect(s.status).toBe('stealth');
    expect(s.carried?.value).toBe(140000);
    const exit = vec3(M.extraction.pos.x, 1, M.extraction.pos.z);
    s.update(DT, at(exit, vec3(exit.x, 1, exit.z - 3)));
    expect(s.carried).toBeNull();
    s.update(DT, at(vec3(exit.x, 1, exit.z - 0.5), exit));
    run(s, at(vec3(exit.x, 1, exit.z - 0.5), exit, { holdingInteract: true }), 1.5);
    expect(s.status).toBe('escaped');
    expect(s.securedLoot).toBe(140000);
    expect(s.debrief().ghost).toBe(true);
  });
});
