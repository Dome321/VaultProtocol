import * as THREE from 'three';

/** Quader in Metern: Mitte, Größe, Farbe. */
export type BoxPart = [x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number];

/** Mehrere Quader als eine Geometrie mit Eckenfarben: ein Zeichenaufruf je Modell. */
export function boxModel(parts: readonly BoxPart[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (const [x, y, z, sx, sy, sz, hex] of parts) {
    const b = new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z).toNonIndexed();
    pos.push(...b.attributes.position.array);
    nor.push(...b.attributes.normal.array);
    c.setHex(hex);
    for (let i = 0; i < b.attributes.position.count; i++) col.push(c.r, c.g, c.b);
    b.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
