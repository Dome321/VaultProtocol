import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import { Guard } from './guard';
import { vec3, type Vec3 } from './math';
import type { Block } from './mission';
import { NavGrid } from './navgrid';

const floor: Block = { pos: vec3(0, -0.1, 0), size: vec3(20, 0.2, 20), kind: 'floor' };
// Wand quer durch die Mitte mit Lücke bei x = 6..8
const wallA: Block = { pos: vec3(-2, 1.5, 0), size: vec3(16, 3, 0.3), kind: 'wall' };
const door: Block = { id: 'door', pos: vec3(7, 1.5, 0), size: vec3(2, 3, 0.3), kind: 'door' };

function pathCrossesWall(path: Vec3[], start: Vec3): boolean {
  let prev = start;
  for (const p of path) {
    if (Math.sign(prev.z) !== Math.sign(p.z) && prev.z !== 0 && p.z !== 0) {
      const t = prev.z / (prev.z - p.z);
      const x = prev.x + (p.x - prev.x) * t;
      if (x < 6) return true; // Übergang durch die Wand statt durch die Lücke
    }
    prev = p;
  }
  return false;
}

describe('NavGrid', () => {
  it('findet einen Weg durch die Lücke statt durch die Wand', () => {
    const grid = new NavGrid([floor, wallA]);
    const start = vec3(-5, 0, -4);
    const path = grid.findPath(start, vec3(-5, 0, 4));
    expect(path).not.toBeNull();
    expect(pathCrossesWall(path!, start)).toBe(false);
    expect(path!.at(-1)).toMatchObject({ x: -5, z: 4 });
  });

  it('geschlossene Tür blockiert, geöffnete gibt frei', () => {
    const grid = new NavGrid([floor, wallA, { ...wallA, pos: vec3(9, 1.5, 0), size: vec3(2, 3, 0.3) }, door]);
    expect(grid.findPath(vec3(0, 0, -4), vec3(0, 0, 4))).toBeNull();
    grid.open('door');
    expect(grid.findPath(vec3(0, 0, -4), vec3(0, 0, 4))).not.toBeNull();
  });

  it('glättet gerade Strecken auf einen Wegpunkt', () => {
    const grid = new NavGrid([floor]);
    const path = grid.findPath(vec3(-5, 0, -5), vec3(5, 0, 5));
    expect(path).toHaveLength(1);
  });

  it('Ziel in einem Hindernis wird auf die nächste freie Zelle gelegt', () => {
    const grid = new NavGrid([floor, wallA]);
    const path = grid.findPath(vec3(-5, 0, -4), vec3(-5, 0, 0));
    expect(path).not.toBeNull();
    expect(grid.isWalkable(path!.at(-1)!)).toBe(true);
  });

  it('Greybox: Hallen-Wache läuft zum Tresorvorplatz, ohne durch Säulen/Tresen zu gehen', () => {
    const grid = NavGrid.fromMission(GREYBOX_MISSION);
    const g = new Guard('w', vec3(-12, 0, -9), [], undefined, (a, b) => grid.findPath(a, b));
    // Untersuchung erzwingen: Geräusch vor der Tresortür
    g.update(1 / 60, {
      playerPos: vec3(0, 0, 50), playerStance: 'stand', lightLevel: 0, hasLineOfSight: false,
      noises: [{ pos: vec3(0, 0, 0.5), radius: 50, source: 'tool' }],
    });
    for (let t = 0; t < 20; t += 1 / 60) {
      g.update(1 / 60, { playerPos: vec3(0, 0, 50), playerStance: 'stand', lightLevel: 0, hasLineOfSight: false, noises: [] });
      expect(grid.isWalkable(g.pos)).toBe(true);
    }
    expect(Math.hypot(g.pos.x - 0, g.pos.z - 0.5)).toBeLessThan(1);
  });
});

describe('Erscheinende Blöcke', () => {
  it('open() auf einen noch nicht erschienenen Block sperrt nichts', () => {
    const shutter: Block = { id: 'shutter', pos: vec3(7, 1.5, 0), size: vec3(2, 3, 0.3), kind: 'prop', spawnOn: 'alarm' };
    const nav = new NavGrid([floor, wallA, shutter]);
    const gap = vec3(7, 0, 0);
    expect(nav.isWalkable(gap)).toBe(true);
    nav.open('shutter');
    expect(nav.isWalkable(gap)).toBe(true);
    nav.spawn('shutter');
    expect(nav.isWalkable(gap)).toBe(false);
  });
});
