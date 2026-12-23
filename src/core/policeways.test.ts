import { describe, expect, it } from 'vitest';
import { distanceXZ, Rng, vec3 } from './math';
import type { MissionDefinition } from './mission';
import { NavGrid } from './navgrid';
import { DEFAULT_POLICE, PoliceDirector, type PoliceEvent } from './police';

const files = import.meta.glob<Record<string, unknown>>('../levels/*.ts', { eager: true });
const missions = Object.values(files).flatMap((m) => Object.values(m)).filter((v): v is MissionDefinition => !!v && typeof v === 'object' && 'blocks' in v && 'guards' in v);

describe('Anfahrt der Polizei', () => {
  for (const m of missions) {
    it(`${m.name}: vom Wagen durch den Eingang bis ins Gebäude`, () => {
      const p = m.police!;
      expect(p.ways?.length, 'jeder Zugang braucht einen Weg von außen').toBe(p.entries.length);
      const nav = NavGrid.fromMission(m);
      const start = vec3(m.playerStart.x, 0, m.playerStart.z);
      p.entries.forEach((e, i) => {
        const way = p.ways![i];
        expect(nav.isWalkable(e), `Zugang ${i}`).toBe(true);
        // niemand erscheint mehr drinnen oder direkt vor der Nase
        expect(distanceXZ(e, way.from)).toBeGreaterThan(6);
        if (way.door) expect(m.blocks.some((b) => b.id === way.door && b.kind === 'door')).toBe(true);
        if (!way.door) expect(nav.findPath(e, vec3(m.extraction.pos.x, 0, m.extraction.pos.z)), 'offener Zugang muss verbunden sein').not.toBeNull();
      });
      const d = new PoliceDirector(p.entries, (a, b) => nav.findPath(a, b), { ...DEFAULT_POLICE, arrival: 1, perimeterAt: 2, assaultAt: 3 },
        p.ways!.map((w) => ({ ...w, doorPos: w.door ? m.blocks.find((b) => b.id === w.door)?.pos : undefined })));
      d.start(start);
      const events: PoliceEvent[] = [];
      for (let t = 0; t < 60 * 22; t++) {
        for (const e of d.update({ dt: 1 / 60, playerPos: start, playerStance: 'stand', playerMoving: false, los: () => false, nav, rng: new Rng(3), hostages: 0, civiliansKilled: 0 })) {
          events.push(e);
          if (e.type === 'breach') nav.open(e.door);
        }
      }
      const doors = [...new Set(p.ways!.map((w) => w.door).filter(Boolean))].sort();
      expect(events.flatMap((e) => (e.type === 'breach' ? [e.door] : [])).sort()).toEqual(doors);
      expect(d.units.filter((u) => u.approach.length === 0).length, 'angekommen').toBeGreaterThan(3);
    });
  }
});
