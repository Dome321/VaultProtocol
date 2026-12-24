import { WEB } from '../../edition';
import * as THREE from 'three';
import { ROLE_STATS, type PoliceUnit } from '../../core/police';
import { createMuzzleStarGroup } from '../combatVfx';
import {
  addHeadAccessory,
  createBlockyFace,
  createBlockyHumanoid,
  fabricMat,
  flatMat,
  makeBeveledBoxGeometry,
  makeWedgeGeometry,
  optimizeHumanoidRig,
  type BlockyFaceRig,
  type BlockyHumanoidRig,
} from './humanoid';
import { createServiceGun, holdServiceGun, uniformLabel, type ServiceGun } from './gunHold';
import { BODY_SHAPES, pickPoliceAppearance } from './personVariants';

export interface CreatePoliceOptions {
  missionId?: string;
  index?: number;
}

/**
 * Streng kantige Polizei- & SEK-Modelle (A40) gemäß `docs/grafik_konzept.md` §3:
 * - Streife mit Schirmmütze & Reflexstreifen, SEK mit Helm-Quader + Visier-Keil + Schutzplatte,
 *   Schildträger mit flacher ballistischer Schildplatte + Sichtfenster.
 * - Ausschließlich Quader/Keile/8-Eck-Prismen mit `flatShading: true`.
 */

const shared = {
  belt: flatMat(0x1a1f28, 0.65, 0.15),
  patrolStripe: flatMat(0xe6f0fa, 0.28, 0.4, { emissive: 0x5c8ab8, emissiveIntensity: 0.55 }),
  swatArmor: flatMat(0x3b4d63, 0.52, 0.3, { emissive: 0x1b3048, emissiveIntensity: 0.4 }),
  helmet: flatMat(0x34465c, 0.42, 0.35, { emissive: 0x182b42, emissiveIntensity: 0.38 }),
  visor: flatMat(0x58a6d8, 0.14, 0.75, { emissive: 0x1b527a, emissiveIntensity: 0.5 }),
  shieldBody: flatMat(0x354252, 0.46, 0.65, { emissive: 0x122234, emissiveIntensity: 0.35 }),
  shieldRim: flatMat(0x94a3b8, 0.28, 0.85, { emissive: 0x26384d, emissiveIntensity: 0.3 }),
  shieldGlass: new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    flatShading: true,
  }),
  shieldStripe: flatMat(0x60a5fa, 0.35, 0.2, { emissive: 0x2563eb, emissiveIntensity: 0.55 }),
  muzzle: new THREE.MeshBasicMaterial({ color: WEB ? 0x8fe6ff : 0xffe484, transparent: true, opacity: 0.92 }),
  hpBg: new THREE.MeshBasicMaterial({ color: 0x0e1218, transparent: true, opacity: 0.85, depthTest: false }),
};

const geo = {
  muzzle: new THREE.OctahedronGeometry(0.075, 0),
  shieldPlate: new THREE.BoxGeometry(0.68, 1.32, 0.05),
  shieldRim: new THREE.BoxGeometry(0.7, 0.045, 0.065),
  shieldVpFrame: new THREE.BoxGeometry(0.44, 0.18, 0.026),
  shieldVpGlass: new THREE.BoxGeometry(0.38, 0.13, 0.014),
  shieldStripe: new THREE.BoxGeometry(0.56, 0.065, 0.02),
  hpBg: new THREE.PlaneGeometry(0.64, 0.068),
  hpFill: new THREE.PlaneGeometry(0.6, 0.042),
};

/** Ruhelage der fallen gelassenen Waffe: rechts neben dem Liegenden, auf der Seite. */
const GUN_ON_FLOOR = new THREE.Vector3(-0.62, 0.035, 0.1);
const GUN_FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.9, Math.PI / 2, 'YXZ'));

export class PoliceVisual {
  readonly root: THREE.Group;
  private readonly body: BlockyHumanoidRig;
  private readonly rig: THREE.Group;
  private readonly upper: THREE.Group;
  private readonly leftHip: THREE.Group;
  private readonly leftKnee: THREE.Group;
  private readonly rightHip: THREE.Group;
  private readonly rightKnee: THREE.Group;
  private readonly leftShoulder: THREE.Group;
  private readonly leftElbow: THREE.Group;
  private readonly rightShoulder: THREE.Group;
  private readonly rightElbow: THREE.Group;
  private readonly muzzleGroup: THREE.Group;
  private readonly gun: ServiceGun;
  private aimT = 0;
  private readonly face: BlockyFaceRig | null = null;

  private readonly hpBg: THREE.Mesh;
  private readonly hpFill: THREE.Mesh;
  private readonly hpFillMat: THREE.MeshBasicMaterial;

  private readonly maxHp: number;
  private lastX: number;
  private lastZ: number;
  private walkPhase = 0;
  private muzzleTimer = 0;
  private flinchTimer = 0;
  private flinchTime = 0.24;
  private readonly flinchDir = new THREE.Vector3();
  private recoilKick = 0;
  private downT = 0;
  private dropped = false;
  private dropAt = 0;
  private readonly dropFrom = new THREE.Vector3();
  private readonly dropTurn = new THREE.Quaternion();
  private smoothYaw = 0;
  private smoothCrouch = 0;
  private lastMs = performance.now();

  constructor(unit: PoliceUnit, scene: THREE.Scene, opts: CreatePoliceOptions = {}) {
    this.maxHp = ROLE_STATS[unit.role].health;
    this.lastX = unit.pos.x;
    this.lastZ = unit.pos.z;

    const isPatrol = unit.role === 'patrol';
    const isShield = unit.role === 'shield';
    const isSwat = unit.role === 'swat';

    const app = pickPoliceAppearance(
      opts.missionId ?? 'm01-lindenhof',
      unit.id,
      opts.index ?? 0,
      isPatrol,
    );
    const shape = BODY_SHAPES[app.bodyShape];

    this.body = createBlockyHumanoid({
      torsoColor: isPatrol ? 0x4a6d96 : 0x3b4f69,
      pantsColor: isPatrol ? 0x1f2c40 : 0x2d3c52,
      shoeColor: 0x161b22,
      skinColor: app.skinColor,
      gloveColor: isPatrol ? app.skinColor : 0x1c212b,
      vestColor: isPatrol ? 0x1b2433 : 0x475d78,
      balaclavaColor: isPatrol ? undefined : 0x243040,
      widthFactor: shape.widthFactor,
      depthFactor: shape.depthFactor,
      heightFactor: shape.heightFactor,
      shoulderPadExtra: 0.03,
      roughness: 0.72,
      metalness: 0.1,
    });

    this.root = this.body.root;
    this.rig = this.body.rig;
    this.upper = this.body.upperBody;
    this.leftHip = this.body.leftHip;
    this.leftKnee = this.body.leftKnee;
    this.rightHip = this.body.rightHip;
    this.rightKnee = this.body.rightKnee;
    this.leftShoulder = this.body.leftShoulder;
    this.leftElbow = this.body.leftElbow;
    this.rightShoulder = this.body.rightShoulder;
    this.rightElbow = this.body.rightElbow;

    const wf = this.body.widthFactor;
    const df = this.body.depthFactor;

    // 4-teiliger Gürtelring
    const beltF = new THREE.Mesh(new THREE.BoxGeometry(0.39 * wf, 0.055, 0.025), shared.belt);
    beltF.position.set(0, 0.01, 0.118 * df);
    const beltB = beltF.clone();
    beltB.position.z = -0.118 * df;
    const beltL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.055, 0.24 * df), shared.belt);
    beltL.position.set(-0.19 * wf, 0.01, 0);
    const beltR = beltL.clone();
    beltR.position.x = 0.19 * wf;
    this.upper.add(beltF, beltB, beltL, beltR);

    if (isPatrol) {
      for (const sx of [-1, 1]) {
        const ep = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.13 * df), fabricMat(0x1f3a5c, 0.65, 0.1));
        ep.position.set(sx * 0.215 * wf, 0.59, 0);
        this.upper.add(ep);
      }

      // Streifenpolizei-Schirmmütze (Quader + weißes Karoband + Keil)
      const capCrown = new THREE.Mesh(makeBeveledBoxGeometry(0.224, 0.068, 0.24, 0.015), fabricMat(0x244269, 0.68, 0.1));
      capCrown.position.set(0, 0.32, -0.008);
      const capCheck = new THREE.Mesh(new THREE.BoxGeometry(0.226, 0.02, 0.242), shared.patrolStripe);
      capCheck.position.set(0, 0.285, -0.008);
      const capBrim = new THREE.Mesh(makeWedgeGeometry(0.2, 0.022, 0.1, 0.5, 0), flatMat(0x141820, 0.65, 0.15));
      capBrim.position.set(0, 0.268, 0.14);
      capBrim.rotation.x = 0.12;
      this.body.headGroup.add(capCrown, capCheck, capBrim);
      const pHairMat = flatMat(app.hairColor, 0.88, 0.02);
      const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.204, 0.1, 0.052), pHairMat);
      backHair.position.set(0, 0.21, -0.095);
      this.body.headGroup.add(backHair);
      this.face = createBlockyFace(this.body.headGroup, this.body.materials.skin, app.hairColor, unit.id.charCodeAt(0) * 131);
      addHeadAccessory(this.body.headGroup, this.face.jawPivot, pHairMat, 0x243e61, app.accessory);
    } else {
      // Taktische Schulter-/Beinschoner + Brusttaschen für SEK/Schildträger
      for (const px of [-0.09, 0.09]) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.11, 0.042), shared.swatArmor);
        pouch.position.set(px * wf, 0.18, 0.142 * df);
        this.upper.add(pouch);
      }

      // SEK-Helm: Quader mit Fase + Visier-Keil + Funk-Aufsatz
      const helmet = new THREE.Mesh(makeBeveledBoxGeometry(0.245, 0.15, 0.26, 0.024), shared.helmet);
      helmet.position.set(0, 0.245, -0.005);
      helmet.castShadow = true;
      const visor = new THREE.Mesh(makeWedgeGeometry(0.21, 0.08, 0.05, 0.6, 0), shared.visor);
      visor.position.set(0, 0.205, 0.128);
      const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.042, 0.045), shared.shieldRim);
      nvgMount.position.set(0, 0.285, 0.126);
      this.body.headGroup.add(helmet, visor, nvgMount);
    }

    // Schriftzug vorn und hinten auf der Weste
    const chest = uniformLabel('POLIZEI', 0.25 * wf, 0.062);
    chest.position.set(0, 0.24, 0.166 * df);
    const back = uniformLabel('POLIZEI', 0.31 * wf, 0.078);
    back.position.set(0, 0.42, -0.166 * df);
    back.rotation.y = Math.PI;
    this.upper.add(chest, back);

    // Waffe vor dem Oberkörper, beide Arme greifen danach
    this.gun = createServiceGun(isSwat);
    this.upper.add(this.gun.group);
    this.muzzleGroup = createMuzzleStarGroup(1.05, isSwat ? 'rifle' : 'pistol');
    this.muzzleGroup.position.copy(this.gun.muzzle);
    this.muzzleGroup.visible = false;
    this.gun.group.add(this.muzzleGroup);

    if (isShield) {
      const shield = new THREE.Group();
      shield.position.set(0.02, 0.18, 0.42 * df);
      const plate = new THREE.Mesh(geo.shieldPlate, shared.shieldBody);
      plate.castShadow = true;
      const rimTop = new THREE.Mesh(geo.shieldRim, shared.shieldRim);
      rimTop.position.y = 0.66;
      const rimBot = new THREE.Mesh(geo.shieldRim, shared.shieldRim);
      rimBot.position.y = -0.66;
      const vpFrame = new THREE.Mesh(geo.shieldVpFrame, shared.shieldRim);
      vpFrame.position.set(0, 0.34, 0.032);
      const vpGlass = new THREE.Mesh(geo.shieldVpGlass, shared.shieldGlass);
      vpGlass.position.set(0, 0.34, 0.044);
      const blueBar = new THREE.Mesh(geo.shieldStripe, shared.shieldStripe);
      blueBar.position.set(0, -0.1, 0.034);
      shield.add(plate, rimTop, rimBot, vpFrame, vpGlass, blueBar);
      this.upper.add(shield);
    }

    this.hpBg = new THREE.Mesh(geo.hpBg, shared.hpBg);
    this.hpBg.position.y = 2.16 * shape.heightFactor;
    this.hpBg.renderOrder = 10;
    this.hpFillMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa, depthTest: false });
    this.hpFill = new THREE.Mesh(geo.hpFill, this.hpFillMat);
    this.hpFill.position.z = 0.003;
    this.hpFill.renderOrder = 11;
    this.hpBg.add(this.hpFill);
    this.hpBg.visible = false;
    this.root.add(this.hpBg);

    this.muzzleGroup.userData.noBatch = true;
    optimizeHumanoidRig(this.body);

    scene.add(this.root);
  }

  /** Tödlich getroffen: die Waffe rutscht aus der Hand und liegt flach neben dem Körper. */
  private dropGun(dt: number): void {
    const gun = this.gun.group;
    this.muzzleGroup.visible = false;
    if (!this.dropped) {
      this.dropped = true;
      this.root.attach(gun);
      this.dropFrom.copy(gun.position);
      this.dropTurn.copy(gun.quaternion);
      this.dropAt = 0;
    }
    this.dropAt = Math.min(1, this.dropAt + dt * 2.6);
    const fall = this.dropAt * this.dropAt;
    gun.position.lerpVectors(this.dropFrom, GUN_ON_FLOOR, fall);
    gun.quaternion.slerpQuaternions(this.dropTurn, GUN_FLAT, Math.min(1, this.dropAt * 1.4));
  }

  triggerMuzzleFlash(): void {
    this.muzzleTimer = 0.035;
    this.muzzleGroup.rotation.z = Math.random() * Math.PI * 2;
    this.recoilKick = 1;
  }

  /** Getroffen: der Oberkörper wird in Schussrichtung geworfen, bei Kopftreffern stärker. Vor dem Schild federt er nur zurück. */
  triggerHitFlinch(dir?: { x: number; z: number }, power = 1): void {
    this.flinchTime = 0.24 + power * 0.16;
    this.flinchTimer = this.flinchTime;
    this.flinchDir.set(dir?.x ?? 0, 0, dir?.z ?? 0);
    if (!dir) return void this.flinchDir.set(0, 0, -0.4);
    this.flinchDir.normalize().applyQuaternion(this.rig.getWorldQuaternion(new THREE.Quaternion()).invert()).multiplyScalar(0.42 * power);
  }

  sync(unit: PoliceUnit, camera: THREE.Camera, nowMs: number): void {
    const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastMs) / 1000));
    this.lastMs = nowMs;
    const damp = Math.min(1, dt * 12);

    this.root.position.set(unit.pos.x, unit.pos.y, unit.pos.z);
    const targetYaw = Math.atan2(unit.facing.x, unit.facing.z);
    let dyaw = targetYaw - this.smoothYaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this.smoothYaw += dyaw * Math.min(1, dt * 14);
    this.root.rotation.y = this.smoothYaw;

    this.recoilKick = Math.max(0, this.recoilKick - dt * 7.5);

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.muzzleGroup.visible = true;
    } else {
      this.muzzleGroup.visible = false;
    }
    if (this.flinchTimer > 0) this.flinchTimer = Math.max(0, this.flinchTimer - dt);
    this.face?.update(dt, nowMs / 1000, unit.state === 'down' ? 'down' : unit.state === 'engage' ? 'suspicious' : 'calm', false);

    if (unit.state === 'down') {
      this.dropGun(dt);
      this.downT = Math.min(1, this.downT + dt * 2.4);
      const ease = this.downT < 0.82
        ? Math.pow(this.downT / 0.82, 2)
        : 1 - Math.sin(((this.downT - 0.82) / 0.18) * Math.PI) * 0.06;
      this.rig.rotation.x = (-Math.PI / 2) * ease;
      this.rig.position.set(0, 0.16 * ease, 0.55 * ease);
      this.leftHip.rotation.x += (0.12 - this.leftHip.rotation.x) * damp;
      this.leftKnee.rotation.x += (0.2 - this.leftKnee.rotation.x) * damp;
      this.rightHip.rotation.x += (-0.14 - this.rightHip.rotation.x) * damp;
      this.rightKnee.rotation.x += (0.25 - this.rightKnee.rotation.x) * damp;
      this.leftShoulder.rotation.x += (0.1 - this.leftShoulder.rotation.x) * damp;
      this.leftShoulder.rotation.z += (-0.4 - this.leftShoulder.rotation.z) * damp;
      this.rightShoulder.rotation.x += (-0.1 - this.rightShoulder.rotation.x) * damp;
      this.rightShoulder.rotation.z += (0.35 - this.rightShoulder.rotation.z) * damp;
      this.hpBg.visible = false;
      return;
    }

    this.downT = 0;
    this.rig.rotation.x = 0;
    const moved = Math.hypot(unit.pos.x - this.lastX, unit.pos.z - this.lastZ);
    this.lastX = unit.pos.x;
    this.lastZ = unit.pos.z;
    const speedNorm = Math.min(1, moved * 38);
    if (moved > 0.0008) this.walkPhase += moved * 4.8;
    else this.walkPhase *= 0.85;

    const legSwing = Math.sin(this.walkPhase) * speedNorm * 0.48;
    const breath = Math.sin(nowMs / 820) * 0.012;
    this.smoothCrouch += ((unit.state === 'cover' ? 1 : 0) - this.smoothCrouch) * damp;
    this.rig.position.set(0, -0.34 * this.smoothCrouch + Math.abs(Math.sin(this.walkPhase)) * speedNorm * 0.028 + breath * 0.5, 0);

    const tgtL = unit.state === 'cover' ? -0.55 : legSwing;
    const tgtR = unit.state === 'cover' ? -0.45 : -legSwing;
    this.leftHip.rotation.x += (tgtL - this.leftHip.rotation.x) * damp;
    this.leftKnee.rotation.x += ((unit.state === 'cover' ? 0.9 : Math.max(0, -legSwing * 0.85)) - this.leftKnee.rotation.x) * damp;
    this.rightHip.rotation.x += (tgtR - this.rightHip.rotation.x) * damp;
    this.rightKnee.rotation.x += ((unit.state === 'cover' ? 0.85 : Math.max(0, legSwing * 0.85)) - this.rightKnee.rotation.x) * damp;
    // Schnell hinein, langsam heraus
    const ft = 1 - this.flinchTimer / this.flinchTime;
    const throwBy = this.flinchTimer > 0 ? Math.min(1, ft * 6) * (1 - ft) : 0;
    const flinch = this.flinchDir.z * throwBy;
    this.upper.rotation.z = -this.flinchDir.x * throwBy;
    const tgtUpperX = (unit.state === 'cover' ? 0.24 : 0.05) - this.recoilKick * 0.1 + breath + flinch;
    this.upper.rotation.x += (tgtUpperX - this.upper.rotation.x) * damp;

    // Unterwegs Lauf nach unten, mit Sichtkontakt im Anschlag auf Kopfhöhe des Spielers
    this.aimT += ((unit.state === 'engage' ? 1 : unit.state === 'cover' ? 0.35 : 0) - this.aimT) * Math.min(1, dt * 9);
    const shield = unit.role === 'shield';
    if (shield) {
      this.rightShoulder.rotation.set(-0.75, -0.25, 0);
      this.rightElbow.rotation.x = -0.45;
    }
    holdServiceGun(this.gun, { gunShoulder: this.leftShoulder, gunElbow: this.leftElbow, otherShoulder: this.rightShoulder, otherElbow: this.rightElbow }, this.aimT, this.recoilKick, legSwing * 0.03 + breath, -this.upper.rotation.x, 1, shield);

    const ratio = unit.health / this.maxHp;
    this.hpBg.visible = ratio < 0.99;
    if (this.hpBg.visible) {
      this.hpFill.scale.x = Math.max(0.001, ratio);
      this.hpFill.position.x = -0.3 * (1 - ratio);
      this.hpFillMat.color.setHex(ratio < 0.35 ? 0xef4444 : 0x60a5fa);
      this.hpBg.quaternion.copy(this.root.quaternion).invert().multiply(camera.quaternion);
    }
  }
}

export function createPoliceUnit(
  unit: PoliceUnit,
  scene: THREE.Scene,
  opts?: CreatePoliceOptions,
): PoliceVisual {
  return new PoliceVisual(unit, scene, opts);
}
