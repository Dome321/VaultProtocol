import { describe, expect, it } from 'vitest';
import { glass, open, withOpenings } from './facade';
import { vec3 } from './math';
import type { Block, MissionDefinition } from './mission';
import { NavGrid } from './navgrid';
import { SEKTOR4_MISSION } from '../levels/sektor4';

const levels = import.meta.glob<Record<string, unknown>>('../levels/*.ts', { eager: true });
const missions = Object.values(levels)
  .flatMap((m) => Object.values(m))
  .filter((m): m is MissionDefinition => !!m && typeof m === 'object' && 'blocks' in m && 'playerStart' in m);

const wall: Block = { pos: vec3(0, 2, 5), size: vec3(20, 4, 0.3), kind: 'wall' };

describe('withOpenings', () => {
  it('zerlegt lückenlos und markiert nur die Öffnungen', () => {
    const parts = withOpenings(wall, open(4, 8), glass(-6, -2));
    expect(parts.map((p) => [p.pos.x - p.size.x / 2, p.pos.x + p.size.x / 2, p.look])).toEqual([
      [-10, -6, undefined],
      [-6, -2, 'glass'],
      [-2, 4, undefined],
      [4, 8, 'open'],
      [8, 10, undefined],
    ]);
    for (const p of parts) expect([p.pos.y, p.pos.z, p.size.y, p.size.z]).toEqual([2, 5, 4, 0.3]);
  });

  it('funktioniert entlang z und lässt keine leeren Reststücke übrig', () => {
    const parts = withOpenings({ ...wall, size: vec3(0.3, 4, 10) }, glass(0, 10));
    expect(parts).toHaveLength(1);
    expect(parts[0].look).toBe('glass');
  });

  it('lehnt überlappende und zu große Öffnungen ab', () => {
    expect(() => withOpenings(wall, glass(0, 5), glass(4, 6))).toThrow();
    expect(() => withOpenings(wall, glass(5, 11))).toThrow();
  });
});

describe('Außenwelt in den Missionen', () => {
  it('jede Mission gibt den Blick nach draußen frei', () => {
    expect(missions).toHaveLength(20);
    for (const m of missions) expect(m.blocks.some((b) => b.look), m.name).toBe(true);
  });

  it('Öffnungen sperren die Navigation wie eine Wand', () => {
    for (const m of missions) {
      const nav = NavGrid.fromMission(m);
      for (const b of m.blocks) if (b.look) expect(nav.isWalkable(b.pos), `${m.name} ${b.pos.x}/${b.pos.z}`).toBe(false);
    }
  });

  it('Mission 4: Startstreifen und Steg sind ringsum abgesperrt', () => {
    const hit = (x: number, z: number): boolean =>
      SEKTOR4_MISSION.blocks.some(
        (b) => b.look && Math.abs(x - b.pos.x) <= b.size.x / 2 && Math.abs(z - b.pos.z) <= b.size.z / 2,
      );
    for (let x = -31.5; x <= 31.5; x += 0.5) expect(hit(x, -28.8), `Süden ${x}`).toBe(true);
    for (let z = -28.5; z <= -25.5; z += 0.5) expect(hit(-31.8, z) && hit(31.8, z), `Seiten ${z}`).toBe(true);
    for (let x = 10; x <= 14; x += 0.5) expect(hit(x, 33.7), `Steg ${x}`).toBe(true);
  });
});
