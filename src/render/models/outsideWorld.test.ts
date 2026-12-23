import { describe, expect, it } from 'vitest';
import type { Block, MissionDefinition } from '../../core/mission';
import {
  collectMissionTrafficLanes,
  computeMissionFloorBounds,
  findLaneBlockIntersections,
} from './outsideWorld';

const mods = import.meta.glob<Record<string, unknown>>('../../levels/*.ts', { eager: true });
const missions = Object.values(mods)
  .flatMap((m) => Object.values(m))
  .filter(
    (x): x is MissionDefinition =>
      !!x && typeof x === 'object' && 'blocks' in x && 'interactables' in x && 'id' in x,
  );

function getVanClearanceToBuildingWalls(m: MissionDefinition): number | null {
  const van = m.blocks.find((b) => b.id === 'getawayVan');
  if (!van) return null;
  const vx0 = van.pos.x - van.size.x / 2;
  const vx1 = van.pos.x + van.size.x / 2;
  const vz0 = van.pos.z - van.size.z / 2;
  const vz1 = van.pos.z + van.size.z / 2;

  let minGap = Infinity;
  for (const b of m.blocks) {
    if (b.kind !== 'wall') continue;
    const id = b.id ?? '';
    if (id.startsWith('roadBoundary') || id.startsWith('roadVoid')) continue;
    const bx0 = b.pos.x - b.size.x / 2;
    const bx1 = b.pos.x + b.size.x / 2;
    const bz0 = b.pos.z - b.size.z / 2;
    const bz1 = b.pos.z + b.size.z / 2;
    const dx = Math.max(0, bx0 - vx1, vx0 - bx1);
    const dz = Math.max(0, bz0 - vz1, vz0 - bz1);
    const gap = Math.hypot(dx, dz);
    if (gap < minGap) minGap = gap;
  }
  return minGap;
}

describe('A60 Außenwelt & offene Fluchtwege', () => {
  it('prüft alle 11 Missionen', () => {
    expect(missions.length).toBeGreaterThanOrEqual(11);
  });

  for (const mission of missions) {
    describe(mission.id, () => {
      it('hat keine Kollision von fahrenden Autos oder Passanten mit Missionsblöcken (3D)', () => {
        const lanes = collectMissionTrafficLanes(mission);
        const hits3d = findLaneBlockIntersections(lanes, mission.blocks, { ignoreY: false });
        expect(hits3d).toEqual([]);
      });

      it('hat keine bodennahe Verkehrsspur innerhalb der begehbaren Missionsfläche (2D X/Z)', () => {
        const lanes = collectMissionTrafficLanes(mission);
        const hits2d = findLaneBlockIntersections(lanes, mission.blocks, { ignoreY: true });
        expect(hits2d).toEqual([]);
      });

      it('hält bodennahe Verkehrsspuren außerhalb des gesamten Floor-Fußabdrucks (außer Tunnel M2)', () => {
        if (mission.id === 'm02-konvoi') return;
        const { minX, maxX, minZ, maxZ } = computeMissionFloorBounds(mission);
        const footprintBlock: Block = {
          id: 'missionFootprint',
          pos: { x: (minX + maxX) / 2, y: 0, z: (minZ + maxZ) / 2 },
          size: { x: maxX - minX, y: 4, z: maxZ - minZ },
          kind: 'floor',
        };
        const lanes = collectMissionTrafficLanes(mission);
        const hits = findLaneBlockIntersections(lanes, [footprintBlock], { ignoreY: true });
        expect(hits).toEqual([]);
      });

      it('hält >= 2,5 m Abstand zwischen Fluchtwagen und Gebäudewänden ein', () => {
        const gap = getVanClearanceToBuildingWalls(mission);
        if (gap === null) {
          // Nur Hafensteg (m04-sektor4) hat ein Fluchtboot statt Fluchtwagen
          expect(mission.id).toBe('m04-sektor4');
          return;
        }
        // Tunnel (M2) steht in der eigenen Tunnel-Pannenbucht direkt neben der Außenwand;
        // Hof/Straßenmissionen haben >= 2,5 m Abstand zum Gebäude.
        if (mission.id === 'm02-konvoi') {
          expect(gap).toBeGreaterThanOrEqual(0.5);
        } else {
          expect(gap).toBeGreaterThanOrEqual(2.5);
        }
      });
    });
  }
});
