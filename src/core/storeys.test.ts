import { describe, expect, it } from 'vitest';
import { distanceXZ, vec3 } from './math';
import type { Block } from './mission';
import { Mover } from './mover';
import { NavGrid } from './navgrid';
import { boxLineOfSight } from './stealthbot';
import { groundHeight, stairBlocks, storeyOf, type StairDef } from './storeys';

const STAIR: StairDef = { x0: 2, x1: 10, z0: 6, z1: 8, y0: 0, y1: 4.2, dir: '+x' };
const STOREYS = [0, 4.2];
const floor = (y: number, x0: number, x1: number, z0: number, z1: number): Block => ({ kind: 'floor', pos: vec3((x0 + x1) / 2, y - 0.1, (z0 + z1) / 2), size: vec3(x1 - x0, 0.2, z1 - z0) });
const BLOCKS: Block[] = [
  floor(0, 0, 14, 0, 8), floor(4.2, 0, 14, 0, 5.8), floor(4.2, 10, 14, 5.8, 8),
  { kind: 'wall', pos: vec3(7, 1.8, 5.8), size: vec3(10, 3.6, 0.2) }, ...stairBlocks(STAIR),
];
const nav = new NavGrid(BLOCKS, undefined, STOREYS, [STAIR]);

describe('Stockwerke', () => {
  it('ordnet Höhen dem richtigen Stockwerk zu', () => {
    expect(storeyOf(STOREYS, 1)).toBe(0);
    expect(storeyOf(STOREYS, 4.2)).toBe(1);
    expect(groundHeight(STOREYS, [STAIR], vec3(6, 3.1, 7))).toBeCloseTo(2.1);
    expect(nav.groundY(vec3(6, 5.2, 3))).toBe(4.2);
  });

  it('führt über die Treppe nach oben und wieder hinunter', () => {
    const up = nav.findPath(vec3(4, 0, 2), vec3(4, 4.2, 2))!;
    expect(up).not.toBeNull();
    expect(up.some((p) => p.x > 9 && p.z > 6)).toBe(true);
    expect(up.at(-1)!.y).toBe(4.2);
    const down = nav.findPath(vec3(4, 4.2, 2), vec3(4, 0, 2))!;
    expect(down.at(-1)!.y).toBe(0);
  });

  it('lässt im Treppenauge und ohne Boden niemanden stehen', () => {
    expect(nav.isWalkable(vec3(6, 0, 3))).toBe(true);
    expect(nav.isWalkable(vec3(6, 5.7, 7))).toBe(false);
    expect(nav.isWalkable(vec3(12, 4.2, 7))).toBe(true);
  });

  it('bewegt Figuren gleichmäßig die Stufen hinauf', () => {
    const m = new Mover(vec3(4, 0, 2), vec3(0, 0, 1), (a, b) => nav.findPath(a, b));
    let steepest = 0;
    let r = '';
    for (let i = 0; i < 60 * 30 && r !== 'arrived'; i++) {
      const y = m.pos.y;
      r = m.moveTo(vec3(4, 4.2, 2), 3, 1 / 60);
      steepest = Math.max(steepest, Math.abs(m.pos.y - y));
      if (m.pos.x > 3 && m.pos.x < 9 && m.pos.z > 6.2) expect(m.pos.y).toBeCloseTo(nav.groundY(m.pos), 1);
    }
    expect(r).toBe('arrived');
    expect(m.pos.y).toBeCloseTo(4.2);
    expect(steepest).toBeLessThan(0.05);
  });

  it('dämpft Reichweiten durch die Geschossdecke und sperrt die Sicht', () => {
    expect(distanceXZ(vec3(1, 1, 1), vec3(1, 5.2, 1))).toBeGreaterThan(10);
    expect(distanceXZ(vec3(1, 1, 1), vec3(1, 2.8, 1))).toBe(0);
    expect(boxLineOfSight(BLOCKS)(vec3(4, 1.6, 2), vec3(4, 5.2, 2))).toBe(false);
  });
});
