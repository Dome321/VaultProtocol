import { groundAt } from '../ground';
import * as THREE from 'three';
import type { Companion } from '../../core/crew';
import type { LootBag } from '../../core/heist';
import type { LootKind } from '../../core/loot';
import {
  createBlockyHumanoid,
  flatMat,
  optimizeHumanoidRig,
  type BlockyHumanoidRig,
} from './humanoid';
import { createLootBagModel } from './lootBag';

/**
 * Streng kantige KI-Komplizin Mara (A40) nach `docs/grafik_konzept.md` §3:
 * - Taktische Weste (+2 cm über Rumpf), Sturmhaube mit Augenschlitz (0.14 × 0.03),
 *   blockiger Zopf am Hinterkopf, Funk-Ohrhörer mit Cyan-LED & leuchtende Cyan-Armbinde.
 * - Haltungen: geduckt, aufrecht (`crew.upright`), am Boden (`down`), Beutetasche auf dem Rücken.
 */

const sharedMat = {
  accent: flatMat(0x2ca8de, 0.48, 0.25, { emissive: 0x0a4a6b, emissiveIntensity: 0.45 }),
  hair: flatMat(0x291d17, 0.86, 0.04),
  earpiece: flatMat(0x11161f, 0.35, 0.7),
  barBg: new THREE.MeshBasicMaterial({ color: 0x0d1117, transparent: true, opacity: 0.82, depthTest: false }),
};

const geo = {
  armband: new THREE.BoxGeometry(0.112, 0.052, 0.118),
  collar: new THREE.BoxGeometry(0.24, 0.042, 0.19),
  ponytail: new THREE.BoxGeometry(0.068, 0.16, 0.068),
  earpiece: new THREE.BoxGeometry(0.025, 0.032, 0.042),
  earLed: new THREE.BoxGeometry(0.016, 0.016, 0.016),
  marker: new THREE.OctahedronGeometry(0.034, 0),
  downRing: new THREE.RingGeometry(0.38, 0.52, 8),
  barBg: new THREE.PlaneGeometry(0.56, 0.058),
  barFill: new THREE.PlaneGeometry(0.52, 0.036),
};

export class CompanionVisual {
  readonly root = new THREE.Group();
  private readonly body: BlockyHumanoidRig;
  private readonly rig: THREE.Group;
  private readonly upper: THREE.Group;
  private readonly headGroup: THREE.Group;

  private readonly leftHip: THREE.Group;
  private readonly leftKnee: THREE.Group;
  private readonly rightHip: THREE.Group;
  private readonly rightKnee: THREE.Group;
  private readonly leftShoulder: THREE.Group;
  private readonly leftElbow: THREE.Group;
  private readonly rightShoulder: THREE.Group;
  private readonly rightElbow: THREE.Group;

  private readonly bagSlot = new THREE.Group();
  private readonly bagModels: Record<LootKind, THREE.Group>;

  private readonly markerMesh: THREE.Mesh;
  private readonly markerMat: THREE.MeshBasicMaterial;
  private readonly downRing: THREE.Mesh;
  private readonly downRingMat: THREE.MeshBasicMaterial;

  private readonly barGroup = new THREE.Group();
  private readonly barFill: THREE.Mesh;
  private readonly barFillMat: THREE.MeshBasicMaterial;

  private lastX: number;
  private lastZ: number;
  private walkPhase = 0;
  private lastTickMs = performance.now();
  private flinchTimer = 0;

  triggerHitFlinch(): void {
    this.flinchTimer = 0.24;
  }

  constructor(crew: Companion<LootBag>, scene: THREE.Scene) {
    this.lastX = crew.pos.x;
    this.lastZ = crew.pos.z;

    this.body = createBlockyHumanoid({
      torsoColor: 0x223346,
      vestColor: 0x17212d,
      pantsColor: 0x1b2029,
      shoeColor: 0x13161c,
      skinColor: 0xd0a282,
      gloveColor: 0x151922,
      balaclavaColor: 0x161c26,
      slimFactor: 0.92,
      roughness: 0.76,
      metalness: 0.1,
    });

    this.root = this.body.root;
    this.rig = this.body.rig;
    this.upper = this.body.upperBody;
    this.headGroup = this.body.headGroup;
    this.leftHip = this.body.leftHip;
    this.leftKnee = this.body.leftKnee;
    this.rightHip = this.body.rightHip;
    this.rightKnee = this.body.rightKnee;
    this.leftShoulder = this.body.leftShoulder;
    this.leftElbow = this.body.leftElbow;
    this.rightShoulder = this.body.rightShoulder;
    this.rightElbow = this.body.rightElbow;

    const collar = new THREE.Mesh(geo.collar, sharedMat.accent);
    collar.position.set(0, 0.56, 0);
    this.upper.add(collar);

    // Leuchtende Cyan-Armbinde am linken Oberarm
    const armband = new THREE.Mesh(geo.armband, sharedMat.accent);
    armband.position.y = -0.14;
    this.leftShoulder.add(armband);

    // Blockiger Zopf durch Sturmhaube hinten + Funk-Ohrhörer mit Cyan-LED
    const ponytail = new THREE.Mesh(geo.ponytail, sharedMat.hair);
    ponytail.rotation.x = 0.32;
    ponytail.position.set(0, 0.16, -0.14);
    const earpiece = new THREE.Mesh(geo.earpiece, sharedMat.earpiece);
    earpiece.position.set(0.112, 0.175, 0.01);
    const earLed = new THREE.Mesh(geo.earLed, sharedMat.accent);
    earLed.position.set(0.125, 0.18, 0.026);
    this.headGroup.add(ponytail, earpiece, earLed);

    // Beutetasche auf dem Rücken
    this.bagSlot.position.set(0, 0.28, -0.22);
    this.bagSlot.rotation.y = Math.PI;
    this.bagModels = {} as Record<LootKind, THREE.Group>;
    for (const kind of ['cash', 'gold', 'bonds', 'jewelry', 'painting'] as const) {
      const bm = createLootBagModel(kind);
      bm.scale.setScalar(kind === 'painting' ? 0.56 : 0.68);
      bm.rotation.x = Math.PI * 0.45;
      bm.visible = false;
      this.bagSlot.add(bm);
      this.bagModels[kind] = bm;
    }
    this.upper.add(this.bagSlot);

    // Überkopf-Marker & Notfall-Ring
    this.markerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 });
    this.markerMesh = new THREE.Mesh(geo.marker, this.markerMat);
    this.markerMesh.position.y = 1.98;
    this.root.add(this.markerMesh);

    this.downRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.downRing = new THREE.Mesh(geo.downRing, this.downRingMat);
    this.downRing.rotation.x = -Math.PI / 2;
    this.downRing.position.y = 0.03;
    this.downRing.visible = false;
    this.root.add(this.downRing);

    const barBg = new THREE.Mesh(geo.barBg, sharedMat.barBg);
    barBg.renderOrder = 10;
    this.barFillMat = new THREE.MeshBasicMaterial({ color: 0x3ecf6e, depthTest: false });
    this.barFill = new THREE.Mesh(geo.barFill, this.barFillMat);
    this.barFill.position.z = 0.002;
    this.barFill.renderOrder = 11;
    this.barGroup.add(barBg, this.barFill);
    this.barGroup.position.set(0, 1.84, 0);
    this.barGroup.visible = false;
    this.root.add(this.barGroup);

    this.bagSlot.userData.noBatch = true;
    optimizeHumanoidRig(this.body);

    scene.add(this.root);
  }

  sync(crew: Companion<LootBag>, camera: THREE.Camera, nowMs: number): void {
    const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastTickMs) / 1000));
    this.lastTickMs = nowMs;
    if (this.flinchTimer > 0) this.flinchTimer = Math.max(0, this.flinchTimer - dt);

    this.root.position.set(crew.pos.x, groundAt(crew.pos), crew.pos.z);

    const moved = Math.hypot(crew.pos.x - this.lastX, crew.pos.z - this.lastZ);
    this.lastX = crew.pos.x;
    this.lastZ = crew.pos.z;

    if (crew.moving || moved > 0.004) {
      this.walkPhase += Math.max(0.08, moved * (crew.upright ? 5.6 : 4.2));
    } else {
      this.walkPhase = 0;
    }

    const bagKind = crew.bag?.kind ?? null;
    for (const k of Object.keys(this.bagModels) as LootKind[]) {
      this.bagModels[k].visible = k === bagKind;
    }
    const bagSway = crew.moving || moved > 0.004 ? Math.sin(this.walkPhase) * 0.07 : 0; // ±4° Pendeln
    this.bagSlot.rotation.z += (bagSway - this.bagSlot.rotation.z) * 0.25;

    const yaw = Math.atan2(crew.facing.x, crew.facing.z);
    this.rig.rotation.y = yaw;

    if (crew.down) {
      this.rig.rotation.x = -Math.PI / 2;
      this.rig.position.set(0, 0.14, 0);
      this.upper.rotation.x = 0;
      this.leftHip.rotation.x = 0.15;
      this.rightHip.rotation.x = -0.1;
      this.leftKnee.rotation.x = 0.2;
      this.rightKnee.rotation.x = 0.35;
      this.leftShoulder.rotation.set(0, 0, -0.45);
      this.leftElbow.rotation.x = -0.2;
      this.rightShoulder.rotation.set(0, 0, 0.45);
      this.rightElbow.rotation.x = -0.2;

      const pulse = 0.5 + 0.5 * Math.sin(nowMs / 150);
      this.downRing.visible = true;
      this.downRing.scale.setScalar(0.92 + pulse * 0.22);
      this.downRingMat.opacity = 0.45 + pulse * 0.4;

      this.markerMesh.position.y = 0.95 + Math.sin(nowMs / 170) * 0.08;
      this.markerMesh.rotation.y = nowMs * 0.005;
      this.markerMat.color.setHex(pulse > 0.45 ? 0xef4444 : 0xfca5a5);
    } else {
      this.downRing.visible = false;
      this.rig.rotation.x = 0;

      const stride = crew.moving || moved > 0.004 ? Math.sin(this.walkPhase) : 0;
      if (crew.upright) {
        const flinch = this.flinchTimer > 0 ? -Math.sin((this.flinchTimer / 0.24) * Math.PI) * 0.14 : 0;
        this.rig.position.set(0, Math.abs(stride) * 0.03, 0);
        this.upper.rotation.x = 0.1 + flinch;
        this.leftHip.rotation.x = stride * 0.55;
        this.rightHip.rotation.x = -stride * 0.55;
        this.leftKnee.rotation.x = Math.max(0, -stride * 0.45);
        this.rightKnee.rotation.x = Math.max(0, stride * 0.45);
        this.leftShoulder.rotation.set(-stride * 0.5, 0, -0.06);
        this.leftElbow.rotation.x = -0.18;
        this.rightShoulder.rotation.set(stride * 0.5, 0, 0.06);
        this.rightElbow.rotation.x = -0.18;
        this.markerMesh.position.y = 2.02 + Math.sin(nowMs / 260) * 0.03;
      } else {
        const flinch = this.flinchTimer > 0 ? -Math.sin((this.flinchTimer / 0.24) * Math.PI) * 0.14 : 0;
        this.rig.position.set(0, -0.34 + Math.abs(stride) * 0.02, 0);
        this.upper.rotation.x = 0.25 + flinch;
        this.leftHip.rotation.x = -0.62 + stride * 0.34;
        this.rightHip.rotation.x = -0.62 - stride * 0.34;
        this.leftKnee.rotation.x = 1.12 - stride * 0.18;
        this.rightKnee.rotation.x = 1.12 + stride * 0.18;
        this.leftShoulder.rotation.set(-0.28 - stride * 0.28, 0, -0.1);
        this.leftElbow.rotation.x = -0.35;
        this.rightShoulder.rotation.set(-0.28 + stride * 0.28, 0, 0.1);
        this.rightElbow.rotation.x = -0.35;
        this.markerMesh.position.y = 1.64 + Math.sin(nowMs / 280) * 0.03;
      }

      this.markerMesh.rotation.y = nowMs * 0.0025;
      if (crew.exposure > 0.5) this.markerMat.color.setHex(0xf59223);
      else if (crew.exposure > 0.05) this.markerMat.color.setHex(0xf5c842);
      else if (crew.state === 'carry' || crew.state === 'fetch') this.markerMat.color.setHex(0x3ecf6e);
      else this.markerMat.color.setHex(0x38bdf8);
    }

    const showExposure = !crew.down && crew.exposure > 0.02;
    const showHealth = crew.down || crew.health < 100;
    if (showExposure || showHealth) {
      this.barGroup.visible = true;
      this.barGroup.position.y = crew.down ? 0.72 : crew.upright ? 1.84 : 1.46;
      this.barGroup.quaternion.copy(camera.quaternion);
      const frac = showExposure ? Math.min(1, crew.exposure) : Math.max(0.02, crew.health / 100);
      this.barFill.scale.x = Math.max(0.02, frac);
      this.barFill.position.x = -0.26 * (1 - frac);
      if (showExposure) {
        this.barFillMat.color.setHex(crew.exposure >= 0.7 ? 0xef4444 : 0xf5c842);
      } else {
        this.barFillMat.color.setHex(crew.health > 50 ? 0x3ecf6e : crew.health > 25 ? 0xf59e0b : 0xef4444);
      }
    } else {
      this.barGroup.visible = false;
    }
    void this.lastTickMs;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.root);
    this.markerMat.dispose();
    this.downRingMat.dispose();
    this.barFillMat.dispose();
  }
}

export function createCompanion(crew: Companion<LootBag>, scene: THREE.Scene): CompanionVisual {
  return new CompanionVisual(crew, scene);
}
