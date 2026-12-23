import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SurfaceRay } from './surfaceRay';

const mat = new THREE.MeshStandardMaterial();
const box = (x: number, y: number, z: number, s: number): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mat);
  m.position.set(x, y, z);
  return m;
};

describe('SurfaceRay', () => {
  it('trifft das vorderste sichtbare Netz und liefert Punkt und Flächenrichtung', () => {
    const root = new THREE.Group();
    const near = box(0, 1, -5, 1);
    root.add(box(0, 1, -9, 2), near);
    root.updateMatrixWorld(true);
    const ray = new SurfaceRay();
    const hit = ray.cast(root, new Set(), { x: 0, y: 1.1, z: 0 }, { x: 0, y: 0, z: -1 }, 60)!;
    expect(hit.mesh).toBe(near);
    expect(hit.dist).toBeCloseTo(4.5);
    expect(hit.normal.z).toBeCloseTo(1);
    near.visible = false;
    expect(ray.cast(root, new Set(), { x: 0, y: 1.1, z: 0 }, { x: 0, y: 0, z: -1 }, 60)!.dist).toBeCloseTo(8);
  });

  it('kennt vervielfachte Netze und lässt übersprungene Gruppen aus', () => {
    const root = new THREE.Group();
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 2);
    inst.setMatrixAt(0, new THREE.Matrix4().makeTranslation(5, 0, 0));
    inst.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, 0, -3));
    root.add(inst);
    root.updateMatrixWorld(true);
    const ray = new SurfaceRay();
    expect(ray.cast(root, new Set(), { x: 0.1, y: 0.1, z: 0 }, { x: 0, y: 0, z: -1 }, 60)!.dist).toBeCloseTo(2.5);
    expect(ray.cast(root, new Set([inst]), { x: 0.1, y: 0.1, z: 0 }, { x: 0, y: 0, z: -1 }, 60)).toBeNull();
  });
});
