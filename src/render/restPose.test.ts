import { describe, expect, it } from 'vitest';
import { vec3 } from '../core/math';
import type { Block, MissionDefinition } from '../core/mission';
import { RestPose } from './restPose';

const door: Block = { id: 'd', pos: vec3(0, 1.5, 0), size: vec3(1.4, 3, 0.2), kind: 'door' };
const m = { blocks: [door, { pos: vec3(-3, 1.5, 0), size: vec3(4.6, 3, 0.3), kind: 'wall' }, { pos: vec3(3, 1.5, 0), size: vec3(4.6, 3, 0.3), kind: 'wall' }] } as unknown as MissionDefinition;
const lie = (r: RestPose, x: number, z: number, yaw: number) => {
  const root = { position: { x, y: 0, z }, rotation: { y: yaw } };
  r.apply('a', root);
  const head = { x: root.position.x - Math.sin(root.rotation.y) * 1.3, z: root.position.z - Math.cos(root.rotation.y) * 1.3 };
  return { root, head };
};

describe('Liegende Figuren', () => {
  it('bleiben liegen, wenn Platz ist', () => {
    const { root } = lie(new RestPose(m), 0, -1, 0);
    expect(root.rotation.y).toBe(0);
  });
  it('stecken nicht in Tür oder Wand', () => {
    for (const x of [-3, 0, 0.8]) {
      const { root, head } = lie(new RestPose(m), x, -0.6, Math.PI);
      expect(Math.max(head.z, root.position.z)).toBeLessThan(-0.1);
    }
  });
  it('weichen dem aufschwingenden Türblatt aus', () => {
    const r = new RestPose(m);
    r.open(door, true);
    const { root, head } = lie(r, -1.2, 0.9, -Math.PI / 2);
    // Blatt steht bei x = −0,7 von z = 0 bis 1,4
    const crosses = (root.position.x + 0.7) * (head.x + 0.7) < 0;
    const t = (-0.7 - root.position.x) / (head.x - root.position.x);
    const z = root.position.z + t * (head.z - root.position.z);
    expect(crosses && z > 0 && z < 1.4).toBe(false);
  });
});
