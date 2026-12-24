import * as THREE from 'three';
import type { Footprint } from '../core/navgrid';
import type { Physics } from './physics';

/** Halbmesser der Spielfigur und Luft bis zum Türblatt (die Kamera soll nie hineinsehen). */
const REACH = 0.37;
/** So weit schiebt ein schwenkendes Blatt je Schritt höchstens. */
const PUSH = 0.07;

interface Leaf {
  id: string;
  pivot: THREE.Object3D;
  center: THREE.Vector3;
  size: THREE.Vector3;
  opaque: boolean;
  /** Drehung in geschlossener Stellung. */
  shut: number;
}

/** Hüllquader eines Teils im Raum von `pivot`. */
function localBox(part: THREE.Object3D, pivot: THREE.Object3D, skip: THREE.Object3D | null): THREE.Box3 {
  pivot.updateWorldMatrix(true, true);
  const inv = pivot.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const walk = (o: THREE.Object3D): void => {
    if (o === skip) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && m.visible) {
      m.geometry.computeBoundingBox();
      const own = m.geometry.boundingBox!.clone();
      const inst = o as THREE.InstancedMesh;
      if (inst.isInstancedMesh) {
        const t = new THREE.Matrix4();
        for (let i = 0; i < inst.count; i++) {
          inst.getMatrixAt(i, t);
          box.union(own.clone().applyMatrix4(t.premultiply(m.matrixWorld).premultiply(inv)));
        }
      } else box.union(own.applyMatrix4(inv.clone().multiply(m.matrixWorld)));
    }
    for (const c of o.children) walk(c);
  };
  walk(part);
  return box;
}

/**
 * Türblätter als bewegliche feste Körper: Sie folgen beim Aufschwenken genau dem gezeichneten Blatt samt Handrad,
 * schieben die eigene Figur beiseite und bleiben danach stehen. Nur eigene Darstellung und Physik, keine Spiellogik.
 */
export class DoorLeaves {
  private readonly leaves: Leaf[] = [];

  add(id: string, pivot: THREE.Object3D, opts: { opaque?: boolean; knob?: THREE.Object3D | null } = {}): void {
    const put = (key: string, box: THREE.Box3, opaque: boolean) => {
      if (!box.isEmpty()) this.leaves.push({ id: `blatt:${key}`, pivot, center: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()), opaque, shut: pivot.rotation.y });
    };
    put(id, localBox(pivot, pivot, opts.knob ?? null), !!opts.opaque);
    if (opts.knob) put(`${id}:rad`, localBox(opts.knob, pivot, null), false);
  }

  /** Grundflächen der Blätter, die gerade nicht in ihrem Rahmen stehen (für den Wegweiser). */
  footprints(): Footprint[] {
    const c = new THREE.Vector3();
    const x = new THREE.Vector3();
    return this.leaves.filter((l) => Math.abs(l.pivot.rotation.y - l.shut) > 0.3).map((l) => {
      l.pivot.updateWorldMatrix(true, false);
      c.copy(l.center).applyMatrix4(l.pivot.matrixWorld);
      x.setFromMatrixColumn(l.pivot.matrixWorld, 0);
      return { pos: { x: c.x, y: c.y - l.size.y / 2 + 0.05, z: c.z }, size: { x: l.size.x, z: l.size.z }, yaw: Math.atan2(-x.z, x.x) };
    });
  }

  /** Einmal je Schritt. `nudge` verschiebt die Figur und beachtet dabei Wände. */
  update(physics: Physics, feet: { x: number; y: number; z: number }, nudge: (dx: number, dz: number) => void): void {
    const c = new THREE.Vector3();
    const x = new THREE.Vector3();
    for (const l of this.leaves) {
      l.pivot.updateWorldMatrix(true, false);
      c.copy(l.center).applyMatrix4(l.pivot.matrixWorld);
      x.setFromMatrixColumn(l.pivot.matrixWorld, 0);
      const yaw = Math.atan2(-x.z, x.x);
      const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
      const dx = feet.x - c.x;
      const dz = feet.z - c.z;
      const u = dx * cos - dz * sin;
      const w = dx * sin + dz * cos;
      const hx = l.size.x / 2;
      const hz = l.size.z / 2;
      const [cu, cw] = [Math.max(-hx, Math.min(hx, u)), Math.max(-hz, Math.min(hz, w))];
      const level = feet.y < c.y + l.size.y / 2 && feet.y + 1.75 > c.y - l.size.y / 2;
      const d = Math.hypot(u - cu, w - cw);
      if (level && d < REACH - 0.025) {
        // Im Weg: Körper kurz weg, Figur zur nächsten freien Seite schieben
        physics.setObstacle(l.id, null);
        let [pu, pw] = d > 1e-4 ? [(u - cu) / d, (w - cw) / d] : hz <= hx ? [0, Math.sign(w) || 1] : [Math.sign(u) || 1, 0];
        const deep = d > 1e-4 ? REACH - d : REACH + (hz <= hx ? hz - Math.abs(w) : hx - Math.abs(u));
        const s = Math.min(PUSH, deep);
        [pu, pw] = [pu * s, pw * s];
        nudge(pu * cos + pw * sin, -pu * sin + pw * cos);
        continue;
      }
      physics.setObstacle(l.id, { pos: { x: c.x, y: c.y - l.size.y / 2, z: c.z }, yaw, size: { x: l.size.x, y: l.size.y, z: l.size.z } }, l.opaque);
    }
  }
}
