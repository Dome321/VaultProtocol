import * as THREE from 'three';
import type { Vec3 } from '../core/math';

const COUNT = 16;
const GAP = 0.95;

/** Gelbe Pfeile am Boden, die langsam in Richtung Ziel laufen (Wegweiser). */
export class GuidePath {
  readonly mesh: THREE.InstancedMesh;
  private points: Vec3[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly color = new THREE.Color();

  constructor() {
    // Winkel als flacher Pfeil: zwei Schenkel, Spitze in −z
    const s = new THREE.Shape([[0, 0.2], [0.24, -0.08], [0.24, -0.2], [0, 0.07], [-0.24, -0.2], [-0.24, -0.08]].map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.mesh = new THREE.InstancedMesh(geo, mat, COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.userData.noBatch = true;
    this.mesh.setColorAt(0, this.color.set(0));
    this.mesh.count = 0;
  }

  /** Weg ab den Füßen des Spielers; leer = ausblenden. */
  set(path: readonly Vec3[]): void {
    this.points = [...path];
  }

  update(feet: Vec3, seconds: number): void {
    const pts = this.points;
    let n = 0;
    if (pts.length) {
      let at: Vec3 = feet;
      // Schon passierte Punkte überspringen
      let i = 0;
      while (i < pts.length - 1 && Math.hypot(pts[i].x - feet.x, pts[i].z - feet.z) < 0.9) i++;
      let next = 0.9 + ((seconds * 1.1) % 1) * GAP;
      let walked = 0;
      for (; i < pts.length && n < COUNT; i++) {
        const p = pts[i];
        const len = Math.hypot(p.x - at.x, p.z - at.z);
        const yaw = Math.atan2(-(p.x - at.x), -(p.z - at.z));
        while (next <= walked + len && n < COUNT) {
          const t = len > 0 ? (next - walked) / len : 0;
          this.m.makeRotationY(yaw).setPosition(at.x + (p.x - at.x) * t, at.y + (p.y - at.y) * t + 0.035, at.z + (p.z - at.z) * t);
          this.mesh.setMatrixAt(n, this.m);
          // Vorne einblenden, hinten auslaufen lassen
          const fade = Math.min(1, (next - 0.9) / 0.8) * (1 - n / COUNT);
          this.mesh.setColorAt(n, this.color.setRGB(1, 0.78, 0).multiplyScalar(0.85 * fade));
          n++;
          next += GAP;
        }
        walked += len;
        at = p;
      }
    }
    this.mesh.count = n;
    if (n) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor!.needsUpdate = true;
    }
  }
}
