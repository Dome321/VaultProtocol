import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { studioEnvironment } from './forge';

/**
 * Handschuh-Hände für die Ego-Ansicht: kantige Glieder entlang von Linienzügen.
 * Maße in Millimetern, Achsen wie im Spiel (x rechts, y oben, z nach hinten).
 */
type P3 = readonly [x: number, y: number, z: number];

const GLOVE = 0x2f343a;
const PAD = 0x464d55;
const KNUCKLE = 0x5a626b;
const SEAM = 0x121416;

/** Quader mit abgeschrägten Längskanten von `a` nach `b`; `up` legt die flache Seite fest. */
function limb(a: P3, b: P3, w0: number, t0: number, w1: number, t1: number, color: number, up: THREE.Vector3, over = 0): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const dir = B.clone().sub(A);
  const len = dir.length();
  dir.normalize();
  A.addScaledVector(dir, -over);
  B.addScaledVector(dir, over);
  const side = new THREE.Vector3().crossVectors(up, dir);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  const top = new THREE.Vector3().crossVectors(dir, side).normalize();
  const ring = (c: THREE.Vector3, w: number, t: number): THREE.Vector3[] => {
    const [h, k] = [w / 2, t / 2];
    const ch = Math.min(h, k) * 0.5;
    return [[h, k - ch], [h - ch, k], [-h + ch, k], [-h, k - ch], [-h, -k + ch], [-h + ch, -k], [h - ch, -k], [h, -k + ch]].map(([x, y]) => c.clone().addScaledVector(side, x).addScaledVector(top, y));
  };
  const r0 = ring(A, w0, t0);
  const r1 = ring(B, w1, t1);
  // Kuppen leicht einziehen, damit Gelenke weich wirken
  const c0 = ring(A.clone().addScaledVector(dir, -Math.min(4, len * 0.12)), w0 * 0.7, t0 * 0.7);
  const c1 = ring(B.clone().addScaledVector(dir, Math.min(4, len * 0.12)), w1 * 0.7, t1 * 0.7);
  const out: number[] = [];
  const tri = (...v: THREE.Vector3[]) => v.forEach((q) => out.push(q.x, q.y, q.z));
  const band = (p: THREE.Vector3[], q: THREE.Vector3[]) => {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      tri(p[i], p[j], q[j]);
      tri(p[i], q[j], q[i]);
    }
  };
  band(c0, r0);
  band(r0, r1);
  band(r1, c1);
  for (let i = 1; i < 7; i++) {
    tri(c0[0], c0[i + 1], c0[i]);
    tri(c1[0], c1[i], c1[i + 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  const col = new THREE.Color(color);
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: out.length / 3 }, () => [col.r, col.g, col.b]).flat(), 3));
  return g;
}

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

class HandBuilder {
  readonly geo: THREE.BufferGeometry[] = [];

  finger(pts: readonly P3[], w = 18, t = 17, up = UP): void {
    for (let i = 0; i < pts.length - 1; i++) {
      const s = 1 - i * 0.07;
      this.geo.push(limb(pts[i], pts[i + 1], w * s, t * s, w * s * 0.95, t * s * 0.95, i === 0 ? GLOVE : i === pts.length - 2 ? PAD : GLOVE, up));
    }
    // Knöchelpolster auf dem ersten Glied
    const [a, b] = [new THREE.Vector3(...pts[0]), new THREE.Vector3(...pts[1])];
    const m = a.clone().lerp(b, 0.12);
    const n = a.clone().lerp(b, 0.62);
    this.geo.push(limb([m.x, m.y, m.z], [n.x, n.y, n.z], w * 0.72, t * 1.22, w * 0.6, t * 1.16, KNUCKLE, up));
  }

  box(a: P3, b: P3, w0: number, t0: number, w1: number, t1: number, color: number, up = UP): void {
    this.geo.push(limb(a, b, w0, t0, w1, t1, color, up));
  }

  /** Handgelenk, Bündchen und Ärmel. */
  arm(pts: readonly [P3, P3, P3], sleeve: number, up = UP): void {
    const [w, e] = pts;
    // Ärmel weit nach hinten ziehen: sein Ende darf nie ins Bild kommen
    const s: P3 = [0, 1, 2].map((i) => e[i] + (pts[2][i] - e[i]) * 2.8) as unknown as P3;
    this.box(w, e, 52, 44, 58, 50, GLOVE, up);
    const at = (t: number): P3 => [w[0] + (e[0] - w[0]) * t, w[1] + (e[1] - w[1]) * t, w[2] + (e[2] - w[2]) * t];
    this.box(at(0.34), at(0.5), 62, 54, 62, 54, SEAM, up);
    this.box(at(0.55), at(0.86), 66, 58, 68, 60, PAD, up);
    const dark = new THREE.Color(sleeve).multiplyScalar(0.7).getHex();
    this.box(e, s, 74, 68, 150, 138, sleeve, up);
    const f = (t: number): P3 => [e[0] + (s[0] - e[0]) * t, e[1] + (s[1] - e[1]) * t, e[2] + (s[2] - e[2]) * t];
    this.box(f(-0.06), f(0.05), 82, 76, 84, 78, dark, up);
    this.box(f(0.3), f(0.34), 88, 82, 90, 83, dark, up);
    this.box(f(0.52), f(0.56), 96, 88, 97, 89, dark, up);
  }

  mesh(mat: THREE.Material): THREE.Mesh {
    const g = mergeGeometries(this.geo)!;
    for (const x of this.geo) x.dispose();
    g.scale(0.001, 0.001, 0.001);
    const m = new THREE.Mesh(g, mat);
    m.userData.noBatch = true;
    return m;
  }
}

export type HandPose = 'grip' | 'wrap' | 'support' | 'knife' | 'pinch' | 'open';

/**
 * grip = rechte Hand am Pistolengriff (Ursprung: Griffmitte, 28 mm unter dem Gehäuse), wrap = linke Hand darüber, support = linke Hand unter dem
 * Vorderschaft (Ursprung: Unterkante), knife = rechte Faust um einen liegenden Messergriff, pinch = linke Hand hält ein Magazin.
 */
export function createHand(pose: HandPose, mat: THREE.Material, sleeve: number): { root: THREE.Group; trigger: THREE.Object3D | null } {
  const b = new HandBuilder();
  const root = new THREE.Group();
  let trigger: THREE.Object3D | null = null;
  if (pose === 'grip') {
    for (let i = 0; i < 3; i++) {
      const y = -13 - i * 19;
      const z = 3 + i * 6;
      b.finger([[29, y + 2, z + 6], [26, y, z - 28], [4, y - 1, z - 36], [-19, y - 1, z - 26], [-25, y, z - 6]], 18, 16);
    }
    b.box([27, 14, 12], [25, -58, 36], 50, 24, 44, 24, GLOVE, RIGHT);
    b.box([12, 16, 34], [10, -58, 58], 40, 26, 40, 26, GLOVE, RIGHT);
    b.box([34, 6, 14], [32, -44, 32], 36, 12, 32, 12, PAD, RIGHT);
    // Daumen liegt links am Rahmen
    b.finger([[2, 18, 36], [-21, 17, 18], [-26, 15, -10], [-25, 13, -34]], 19, 17);
    b.arm([[18, -40, 48], [34, -84, 128], [120, -210, 420]], sleeve);
    const t = new HandBuilder();
    t.finger([[28, 9, 6], [27, 9, -30], [14, 6, -52], [-4, 3, -55]], 17, 15);
    trigger = t.mesh(mat);
    root.add(trigger);
  } else if (pose === 'wrap') {
    for (let i = 0; i < 4; i++) {
      const y = 4 - i * 19;
      const z = -4 + i * 6;
      b.finger([[-40, y + 2, z + 14], [-38, y, z - 26], [-12, y - 2, z - 50], [18, y - 3, z - 48], [36, y - 2, z - 26]], 18, 16);
    }
    b.box([-38, 20, 24], [-34, -58, 42], 52, 24, 46, 24, GLOVE, RIGHT);
    b.box([-45, 8, 22], [-41, -46, 36], 36, 12, 32, 12, PAD, RIGHT);
    b.finger([[-26, 24, 36], [-36, 25, 12], [-37, 23, -18], [-33, 21, -42]], 19, 17);
    b.arm([[-34, -40, 50], [-66, -92, 130], [-190, -220, 400]], sleeve);
  } else if (pose === 'support') {
    for (let i = 0; i < 4; i++) {
      const z = -34 + i * 20;
      b.finger([[-8, -19, z], [22, -16, z - 3], [38, 4, z - 5], [36, 26, z - 6]], 18, 16);
    }
    b.box([-12, -17, -38], [-12, -21, 46], 50, 26, 52, 30, GLOVE);
    b.box([-10, -27, -26], [-10, -32, 32], 38, 12, 38, 12, PAD);
    b.finger([[-26, -16, 26], [-38, 2, 4], [-38, 20, -14], [-34, 34, -26]], 19, 17);
    b.arm([[-14, -26, 48], [-56, -76, 148], [-190, -220, 400]], sleeve);
  } else if (pose === 'knife') {
    for (let i = 0; i < 4; i++) {
      const z = 26 + i * 20;
      b.finger([[22, 18, z], [27, -8, z - 2], [8, -24, z - 3], [-16, -18, z - 2], [-20, 2, z - 1]], 18, 16);
    }
    b.box([15, 22, 14], [18, 22, 100], 44, 26, 46, 28, GLOVE);
    b.box([17, 33, 26], [20, 33, 84], 36, 10, 36, 10, PAD);
    b.finger([[2, 28, 84], [-9, 27, 52], [-8, 23, 22], [-4, 19, 2]], 19, 16);
    b.arm([[20, 16, 98], [46, -14, 176], [150, -170, 440]], sleeve);
  } else if (pose === 'open') {
    // Leere rechte Hand: locker nach vorn, Handfläche nach innen, Finger leicht gekrümmt
    b.box([0, -2, 4], [0, 1, -44], 58, 30, 76, 32, GLOVE, RIGHT);
    b.box([0, 1, -40], [-1, 2, -84], 77, 32, 80, 27, GLOVE, RIGHT);
    b.box([13, 0, -14], [13, 2, -66], 44, 9, 56, 9, PAD, RIGHT);
    const len = [0.92, 1.05, 1, 0.8];
    for (let i = 0; i < 4; i++) {
      const y = 31 - i * 20;
      const l = len[i];
      const c = 1 + i * 0.16;
      b.finger([[0, y, -80], [-3 * c, y - 1, -80 - 42 * l], [-17 * c, y - 3, -80 - 68 * l], [-35 * c, y - 5, -80 - 80 * l]], 18.5, 17, RIGHT);
    }
    b.box([-6, 22, -6], [-14, 38, -40], 30, 26, 24, 22, GLOVE, RIGHT);
    b.finger([[-14, 36, -36], [-21, 45, -68], [-25, 44, -94]], 20, 18, RIGHT);
    b.arm([[0, -3, 6], [8, -16, 96], [34, -70, 330]], sleeve, RIGHT);
  } else {
    for (let i = 0; i < 4; i++) {
      const y = 14 - i * 19;
      b.finger([[-30, y, 22], [-24, y - 1, -14], [4, y - 1, -34], [28, y, -22]], 18, 16);
    }
    b.box([-30, 26, 26], [-26, -56, 34], 54, 24, 48, 24, GLOVE, RIGHT);
    b.finger([[-20, 20, 40], [8, 18, 38], [30, 14, 22]], 19, 17);
    b.arm([[-26, -34, 40], [-62, -92, 120], [-190, -230, 380]], sleeve);
  }
  root.add(b.mesh(mat));
  root.userData.noBatch = true;
  return { root, trigger };
}

export const gloveMaterial = (): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04, envMap: studioEnvironment(), envMapIntensity: 0.55, flatShading: true });
