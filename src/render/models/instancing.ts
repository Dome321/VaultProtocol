import * as THREE from 'three';

export interface InstanceSpec {
  x: number;
  y: number;
  z: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  color?: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/** Erzeugt ein `THREE.InstancedMesh` aus einer Liste von Positionen/Rotationen (spart N-1 Draw-Calls). */
export function addInstancedBoxes(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  specs: readonly InstanceSpec[],
  castShadow = false,
  receiveShadow = false,
): THREE.InstancedMesh {
  const inst = new THREE.InstancedMesh(geometry, material, specs.length);
  inst.castShadow = castShadow;
  inst.receiveShadow = receiveShadow;
  let hasColors = false;
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    _dummy.position.set(s.x, s.y, s.z);
    _dummy.rotation.set(s.rx ?? 0, s.ry ?? 0, s.rz ?? 0);
    _dummy.scale.set(s.sx ?? 1, s.sy ?? 1, s.sz ?? 1);
    _dummy.updateMatrix();
    inst.setMatrixAt(i, _dummy.matrix);
    if (s.color !== undefined) {
      hasColors = true;
      inst.setColorAt(i, _color.setHex(s.color));
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  if (hasColors && inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
  return inst;
}
