import * as THREE from 'three';
import { WEB } from '../../edition';
import { boxModel } from './boxModel';

/** Dienstwaffe für Wachen und Polizei: Lauf nach +z, Ursprung am Griff, in Koordinaten des Oberkörpers gehalten. */
export interface ServiceGun {
  group: THREE.Group;
  muzzle: THREE.Vector3;
  /** Zweite Hand. */
  support: THREE.Vector3;
  long: boolean;
}

const K = 0x1b1e24;
const S = 0x363c46;
const geos = {
  pistol: boxModel([[0, 0.055, 0.07, 0.03, 0.034, 0.2, S], [0, 0.03, 0.06, 0.028, 0.022, 0.17, K], [0, -0.02, 0, 0.028, 0.1, 0.045, K], [0, 0.012, 0.055, 0.008, 0.03, 0.05, K], [0, 0.078, 0.155, 0.006, 0.01, 0.01, 0xd8dade], [0, 0.078, -0.02, 0.018, 0.01, 0.01, K]]),
  rifle: boxModel([
    [0, 0.05, 0.06, 0.05, 0.075, 0.3, K], [0, 0.05, 0.31, 0.046, 0.052, 0.22, S], [0, 0.055, 0.49, 0.02, 0.02, 0.16, K], [0, 0.055, 0.58, 0.03, 0.03, 0.05, S], [0, -0.025, -0.01, 0.034, 0.1, 0.045, K],
    [0, -0.045, 0.13, 0.03, 0.15, 0.06, S], [0, 0.04, -0.17, 0.034, 0.05, 0.18, K], [0, 0.025, -0.27, 0.04, 0.115, 0.03, S], [0, 0.105, 0.05, 0.034, 0.036, 0.1, K], [0, 0.11, 0.102, 0.026, 0.026, 0.004, 0x8fd0ff], [0, 0.0, 0.3, 0.028, 0.07, 0.034, K],
  ]),
};
const gunMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.42, metalness: 0.45 });

/** Energiezelle der Betäubungswaffen (Web-Fassung). */
const cellGeo = new THREE.BoxGeometry(1, 1, 1);
const cellMat = new THREE.MeshBasicMaterial({ color: 0x5fdcff });

export function createServiceGun(long: boolean): ServiceGun {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(long ? geos.rifle : geos.pistol, gunMat);
  mesh.castShadow = true;
  group.add(mesh);
  if (WEB) {
    const cell = new THREE.Mesh(cellGeo, cellMat);
    cell.position.set(0, 0.055, long ? 0.31 : 0.09);
    cell.scale.set(long ? 0.052 : 0.036, 0.012, long ? 0.18 : 0.11);
    const ring = new THREE.Mesh(cellGeo, cellMat);
    ring.position.set(0, 0.055, long ? 0.6 : 0.165);
    ring.scale.set(long ? 0.036 : 0.036, long ? 0.036 : 0.04, 0.012);
    group.add(cell, ring);
  }
  group.userData.noBatch = true;
  return { group, long, muzzle: new THREE.Vector3(0, 0.055, long ? 0.62 : 0.18), support: long ? new THREE.Vector3(0, 0.01, 0.31) : new THREE.Vector3(0.035, -0.02, 0.01) };
}

const armTo = new THREE.Vector3();
const armFrom = new THREE.Vector3();
const grip = new THREE.Vector3();
const aimQ = new THREE.Quaternion();
const twist = new THREE.Quaternion();
const elbowAt = new THREE.Vector3();
const down = new THREE.Vector3();
const side = new THREE.Vector3();

/** Zwei-Knochen-Arm: Schulter und Ellbogen so drehen, dass die Hand `target` erreicht (Koordinaten des Oberkörpers). `soft` 0…1 glättet. */
export function reachArm(shoulder: THREE.Object3D, elbow: THREE.Object3D, target: THREE.Vector3, soft = 1): void {
  const [upper, fore] = [0.3, 0.32];
  const to = armTo.copy(target).sub(shoulder.position);
  const d = THREE.MathUtils.clamp(to.length(), 0.12, upper + fore - 0.005);
  const bend = Math.PI - Math.acos(THREE.MathUtils.clamp((upper * upper + fore * fore - d * d) / (2 * upper * fore), -1, 1));
  elbow.rotation.set(THREE.MathUtils.lerp(elbow.rotation.x, -bend, soft), 0, 0);
  armFrom.set(0, -upper - fore * Math.cos(bend), fore * Math.sin(bend)).normalize();
  aimQ.setFromUnitVectors(armFrom, to.normalize());
  // Um die Achse Schulter–Hand drehen, bis der Ellbogen nach unten und leicht nach außen zeigt
  const out = Math.sign(shoulder.position.x) * 0.1;
  elbowAt.set(0, -1, 0).applyQuaternion(aimQ).projectOnPlane(to).normalize();
  down.set(out, -1, 0).projectOnPlane(to).normalize();
  const turn = Math.atan2(side.crossVectors(elbowAt, down).dot(to), elbowAt.dot(down));
  aimQ.premultiply(twist.setFromAxisAngle(to, turn));
  if (soft >= 1) shoulder.quaternion.copy(aimQ);
  else shoulder.quaternion.slerp(aimQ, soft);
}

export interface Arms {
  /** Schusshand: −x ist die rechte Seite der Figur, sie blickt nach +z. */
  gunShoulder: THREE.Object3D;
  gunElbow: THREE.Object3D;
  otherShoulder: THREE.Object3D;
  otherElbow: THREE.Object3D;
}

/**
 * Waffe zwischen Bereitschaft (`aim` 0, Lauf schräg nach unten) und Anschlag (`aim` 1, Lauf auf das Ziel) halten und die Arme daranführen.
 * `pitch` hebt oder senkt den Lauf, `recoil` 0…1 stößt zurück. Mit `oneHand` bleibt der andere Arm frei (Schild).
 */
export function holdServiceGun(gun: ServiceGun, arms: Arms, aim: number, recoil: number, sway: number, pitch: number, soft: number, oneHand = false): void {
  const h = gun.group;
  const mix = THREE.MathUtils.lerp;
  if (gun.long) {
    h.position.set(mix(-0.1, -0.12, aim), mix(0.2, 0.44, aim) + sway, mix(0.2, 0.23, aim) - recoil * 0.05);
    h.rotation.set(mix(0.62, pitch, aim) - recoil * 0.06, mix(0.5, 0.06, aim), 0);
  } else {
    h.position.set(oneHand ? -0.3 : mix(-0.08, -0.03, aim), mix(0.12, 0.5, aim) + sway, mix(0.3, 0.55, aim) - recoil * 0.05);
    h.rotation.set(mix(0.95, pitch, aim) - recoil * 0.2, mix(0.15, 0, aim), 0);
  }
  h.updateMatrix();
  reachArm(arms.gunShoulder, arms.gunElbow, grip.set(0, -0.03, 0).applyMatrix4(h.matrix), soft);
  if (!oneHand) reachArm(arms.otherShoulder, arms.otherElbow, grip.copy(gun.support).applyMatrix4(h.matrix), soft);
}

let label: Map<string, THREE.MeshStandardMaterial> | null = null;
const labelGeo = new THREE.PlaneGeometry(1, 1);

/** Reflektierender Schriftzug für Brust und Rücken. */
export function uniformLabel(text: string, w: number, h: number): THREE.Mesh {
  label ??= new Map();
  let m = label.get(text);
  if (!m) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = '#161d29';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#eef3f8';
    g.font = '800 54px "Barlow Condensed", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 35, 236);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.5 });
    label.set(text, m);
  }
  const mesh = new THREE.Mesh(labelGeo, m);
  mesh.scale.set(w, h, 1);
  mesh.userData.noBatch = true;
  return mesh;
}
