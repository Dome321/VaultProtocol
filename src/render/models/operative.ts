import * as THREE from 'three';
import type { LootKind } from '../../core/loot';
import type { Operative } from '../../core/operative';
import {
  flatMat,
  optimizeHumanoidRig,
  type BlockyHumanoidRig,
} from './humanoid';
import { createCharacter } from './character';
import { resolveOperativeFit } from './weaponBuildLookup';
import { createLootBagModel } from './lootBag';
import { createWeaponModel, type WeaponModelRig } from '../weapons/model';
import { createMuzzleStarGroup, resolveMuzzleShape } from '../combatVfx';
import type { WeaponBuild } from '../../core/weapons';

/**
 * Streng kantiges 3D-Crew-Modell für menschliche Koop-Mitspieler (A40 / A34 / A64):
 * - Eigene angezogene Figur (`createCharacter(fit)` aus `character.ts`),
 *   leuchtende Spieler-Armbinden (KOOP_COLORS), Waffe in der Hand (`A58`),
 *   kantige geschulterte Figur (`carriedBody`) und Beutetasche.
 * - Schwebendes Namensschild (Schwerlast-Plakette) + Lebensbalken mit A37-Distanzskalierung.
 */

export const KOOP_COLORS = [0xd9a441, 0x4fa3d9, 0x7fd18b, 0xd96b6b] as const;
export const KOOP_COLOR_HEX = ['#d9a441', '#4fa3d9', '#7fd18b', '#d96b6b'] as const;
export const KOOP_NAMES_STORAGE_KEY = 'vaultprotocol.koopNames';

let customNames: string[] = [];

export function setKoopPlayerNames(names: string[]): void {
  customNames = [...names];
  try {
    sessionStorage.setItem(KOOP_NAMES_STORAGE_KEY, JSON.stringify(customNames));
  } catch {
    // ignoriert im privaten Modus
  }
}

export function getKoopPlayerName(index: number): string {
  if (customNames[index]?.trim()) return customNames[index].trim();
  try {
    const raw = sessionStorage.getItem(KOOP_NAMES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && typeof parsed[index] === 'string' && parsed[index].trim()) {
        customNames = parsed.map((x) => (typeof x === 'string' ? x : ''));
        return customNames[index].trim();
      }
    }
  } catch {
    // Fallback unten
  }
  return `Spieler ${index + 1}`;
}

const sharedMat = {
  pants: flatMat(0x181d26, 0.86, 0.04),
  bodyUniform: flatMat(0x243b4a, 0.84, 0.04),
  barBg: new THREE.MeshBasicMaterial({ color: 0x141516, transparent: true, opacity: 0.92, depthTest: false }),
};

const geo = {
  armband: new THREE.BoxGeometry(0.124, 0.06, 0.13),
  downRing: new THREE.RingGeometry(0.4, 0.56, 8),
  barBg: new THREE.PlaneGeometry(0.62, 0.06),
  barFill: new THREE.PlaneGeometry(0.58, 0.036),
  tag: new THREE.PlaneGeometry(0.92, 0.22),
};

function createNameTagTexture(name: string, colorHex: string, downed: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 336;
  c.height = 80;
  const ctx = c.getContext('2d')!;

  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = downed ? '#421210' : '#141516';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = downed ? '#e5341d' : colorHex;
  ctx.fillRect(0, 0, 14, c.height);

  ctx.fillStyle = downed ? '#ffd400' : '#ffffff';
  ctx.font = '800 38px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = (downed ? `${name} · AM BODEN` : name).toUpperCase();
  ctx.fillText(label.slice(0, 22), (c.width + 14) / 2, c.height / 2 + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class OperativeVisual {
  readonly root: THREE.Group;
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
  private readonly bodyProp = new THREE.Group();
  private readonly weaponHolder = new THREE.Group();
  private muzzleStar: THREE.Group;
  private weaponRig: WeaponModelRig | null = null;
  private weaponKey = '';
  private muzzleTimer = 0;
  private recoil = 0;
  private raised = 0;
  private swingTimer = 0;
  private aimBlend = 0;
  private readonly gripAt = new THREE.Vector3();
  private readonly armTo = new THREE.Vector3();
  private readonly armFrom = new THREE.Vector3();

  private readonly downRing: THREE.Mesh;
  private readonly downRingMat: THREE.MeshBasicMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;

  private readonly overheadGroup = new THREE.Group();
  private readonly nameTagMesh: THREE.Mesh;
  private readonly nameTagMat: THREE.MeshBasicMaterial;
  private readonly barBg: THREE.Mesh;
  private readonly barFill: THREE.Mesh;
  private readonly barFillMat: THREE.MeshBasicMaterial;

  private readonly colorHex: string;
  private lastName = '';
  private lastDownState = false;
  private walkPhase = 0;
  private smoothX: number;
  private smoothZ: number;
  private smoothYaw = 0;
  private lastTickMs = performance.now();

  constructor(op: Operative, scene: THREE.Scene) {
    this.smoothX = op.pos.x;
    this.smoothZ = op.pos.z;
    const color = KOOP_COLORS[op.index % KOOP_COLORS.length];
    this.colorHex = KOOP_COLOR_HEX[op.index % KOOP_COLOR_HEX.length];

    this.accentMat = flatMat(color, 0.42, 0.3, { emissive: color, emissiveIntensity: 0.32 });

    const fit = resolveOperativeFit(op.index);
    this.body = createCharacter(fit);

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

    for (const shoulder of [this.leftShoulder, this.rightShoulder]) {
      const band = new THREE.Mesh(geo.armband, this.accentMat);
      band.position.y = -0.14;
      shoulder.add(band);
    }

    // Beutetasche auf dem Rücken (`carried`, hinter Tragegestell falls ausgerüstet)
    this.bagSlot.position.set(0, 0.28, fit.back === 'tragegestell' ? -0.34 : -0.23);
    this.bagSlot.rotation.y = Math.PI;
    this.bagModels = {} as Record<LootKind, THREE.Group>;
    for (const kind of ['cash', 'gold', 'bonds', 'jewelry', 'painting'] as const) {
      const bm = createLootBagModel(kind);
      bm.scale.setScalar(kind === 'painting' ? 0.56 : 0.7);
      bm.rotation.x = Math.PI * 0.45;
      bm.visible = false;
      this.bagSlot.add(bm);
      this.bagModels[kind] = bm;
    }
    this.upper.add(this.bagSlot);

    // Kantig geschulterter Körper über linker Schulter (`carriedBody`)
    const carriedTorso = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.44), sharedMat.bodyUniform);
    carriedTorso.position.set(-0.18, 0.62, -0.02);
    const carriedLegs = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.18), sharedMat.pants);
    carriedLegs.rotation.x = 0.65;
    carriedLegs.position.set(-0.22, 0.42, 0.26);
    this.bodyProp.add(carriedTorso, carriedLegs);
    this.bodyProp.visible = false;
    this.upper.add(this.bodyProp);

    // Waffe vor dem Körper; beide Arme greifen danach (`holdWeapon`)
    this.weaponHolder.userData.noBatch = true;
    this.muzzleStar = createMuzzleStarGroup(0.65);
    this.muzzleStar.visible = false;
    this.weaponHolder.add(this.muzzleStar);
    this.upper.add(this.weaponHolder);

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
    scene.add(this.downRing);

    this.nameTagMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.nameTagMesh = new THREE.Mesh(geo.tag, this.nameTagMat);
    this.nameTagMesh.position.set(0, 0.15, 0);
    this.nameTagMesh.renderOrder = 12;

    this.barBg = new THREE.Mesh(geo.barBg, sharedMat.barBg);
    this.barBg.renderOrder = 10;
    this.barFillMat = new THREE.MeshBasicMaterial({ color: 0x3ecf6e, depthTest: false });
    this.barFill = new THREE.Mesh(geo.barFill, this.barFillMat);
    this.barFill.position.z = 0.002;
    this.barFill.renderOrder = 11;
    this.barBg.add(this.barFill);

    this.overheadGroup.position.set(0, 1.88, 0);
    this.overheadGroup.add(this.nameTagMesh, this.barBg);
    this.root.add(this.overheadGroup);

    this.refreshNameTag(getKoopPlayerName(op.index), !op.alive);
    this.bagSlot.userData.noBatch = true;
    this.bodyProp.userData.noBatch = true;
    optimizeHumanoidRig(this.body);
    scene.add(this.root);
  }

  private refreshNameTag(name: string, downed: boolean): void {
    if (name === this.lastName && downed === this.lastDownState && this.nameTagMat.map) return;
    this.lastName = name;
    this.lastDownState = downed;
    this.nameTagMat.map?.dispose();
    this.nameTagMat.map = createNameTagTexture(name, this.colorHex, downed);
    this.nameTagMat.needsUpdate = true;
  }

  triggerMuzzleFlash(): void {
    this.muzzleTimer = 0.035;
    this.recoil = 1;
    this.muzzleStar.rotation.z = Math.random() * Math.PI * 2;
  }

  sync(op: Operative, camera: THREE.Camera, nowMs: number, weaponBuild?: WeaponBuild): void {
    const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastTickMs) / 1000));
    this.lastTickMs = nowMs;

    if (weaponBuild) {
      const wKey = JSON.stringify(weaponBuild);
      if (wKey !== this.weaponKey) {
        this.weaponKey = wKey;
        if (this.weaponRig) {
          this.weaponHolder.remove(this.weaponRig.group);
          this.weaponRig.dispose();
        }
        this.weaponRig = createWeaponModel(weaponBuild);
        if (this.weaponRig.laserBeam) this.weaponRig.laserBeam.visible = false;
        this.weaponHolder.add(this.weaponRig.group);
        this.muzzleStar.removeFromParent();
        this.muzzleStar = createMuzzleStarGroup(0.65, resolveMuzzleShape(this.weaponRig.cls));
        this.muzzleStar.visible = false;
        this.weaponHolder.add(this.muzzleStar);
        this.muzzleStar.position.copy(this.weaponRig.muzzlePoint);
        this.muzzleStar.position.z -= 0.04;
      }
    }
    this.weaponHolder.visible = op.alive && !op.blendedIn && !op.state.unarmed && !op.carriedBody;
    if (this.muzzleTimer > 0) {
      this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
      this.muzzleStar.visible = this.weaponHolder.visible;
    } else {
      this.muzzleStar.visible = false;
    }

    const blend = Math.min(1, dt * 16);
    const prevX = this.smoothX;
    const prevZ = this.smoothZ;
    const jumpDist = Math.hypot(op.pos.x - this.smoothX, op.pos.z - this.smoothZ);
    if (jumpDist > 4) {
      this.smoothX = op.pos.x;
      this.smoothZ = op.pos.z;
    } else {
      this.smoothX += (op.pos.x - this.smoothX) * blend;
      this.smoothZ += (op.pos.z - this.smoothZ) * blend;
    }
    const moved = Math.hypot(this.smoothX - prevX, this.smoothZ - prevZ);
    if (moved > 0.004 && op.alive) {
      const targetYaw = Math.atan2(this.smoothX - prevX, this.smoothZ - prevZ);
      let dyaw = targetYaw - this.smoothYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      this.smoothYaw += dyaw * Math.min(1, dt * 12);
    }

    this.root.position.set(this.smoothX, 0, this.smoothZ);
    this.root.rotation.y = this.smoothYaw;

    const bagKind = op.alive && op.carried ? op.carried.kind : null;
    for (const kind of ['cash', 'gold', 'bonds', 'jewelry', 'painting'] as const) {
      this.bagModels[kind].visible = kind === bagKind;
    }
    this.bodyProp.visible = op.alive && Boolean(op.carriedBody);
    const opMoving = moved > 0.002 && op.alive;
    this.bagSlot.rotation.z += ((opMoving ? Math.sin(this.walkPhase) * 0.07 : 0) - this.bagSlot.rotation.z) * 0.25;

    const name = getKoopPlayerName(op.index);
    const downed = !op.alive;
    this.refreshNameTag(name, downed);

    const hpRatio = op.state.maxHealth > 0 ? Math.max(0, Math.min(1, op.state.health / op.state.maxHealth)) : 0;
    this.barBg.visible = !downed && hpRatio < 0.99;
    if (this.barBg.visible) {
      this.barFill.scale.x = Math.max(0.001, hpRatio);
      this.barFill.position.x = -0.29 * (1 - hpRatio);
      this.barFillMat.color.setHex(hpRatio <= 0.3 ? 0xef4444 : hpRatio <= 0.6 ? 0xf59e0b : 0x3ecf6e);
    }

    if (downed) {
      this.rig.rotation.x = -Math.PI / 2;
      this.rig.position.set(0, 0.16, 0.5);
      this.upper.rotation.set(0, 0, 0);
      this.headGroup.rotation.set(0.12, 0.2, 0);
      this.leftHip.rotation.set(0.18, 0, -0.1);
      this.leftKnee.rotation.x = 0.28;
      this.rightHip.rotation.set(-0.1, 0, 0.12);
      this.rightKnee.rotation.x = 0.35;
      this.leftShoulder.rotation.set(0.2, 0, -0.5);
      this.leftElbow.rotation.x = -0.2;
      this.rightShoulder.rotation.set(-0.15, 0, 0.45);
      this.rightElbow.rotation.x = -0.2;

      this.downRing.visible = true;
      this.downRing.position.set(this.smoothX, 0.03, this.smoothZ);
      const pulse = 1 + 0.24 * Math.sin(nowMs / 130);
      this.downRing.scale.set(pulse, pulse, 1);
      this.downRingMat.opacity = 0.45 + 0.42 * (0.5 + 0.5 * Math.sin(nowMs / 130));
      this.overheadGroup.position.y = 0.72;
    } else {
      this.downRing.visible = false;
      this.rig.rotation.x = 0;

      const crouched = op.pos.y < 0.82;
      const speedNorm = Math.min(1, moved / Math.max(0.001, dt * 3.8));
      if (moved > 0.002) this.walkPhase += moved * 5.2;
      else this.walkPhase *= 0.85;

      const swing = Math.sin(this.walkPhase) * speedNorm * (crouched ? 0.36 : 0.46);
      const bob = Math.abs(Math.sin(this.walkPhase)) * speedNorm * 0.026;

      if (crouched) {
        this.rig.position.set(0, -0.22 + bob, 0);
        this.upper.rotation.set(0.24, 0, 0);
        this.headGroup.rotation.set(-0.18, 0, 0);
        this.leftHip.rotation.set(-0.42 + swing, 0, 0);
        this.leftKnee.rotation.x = 0.72 + Math.max(0, -swing * 0.4);
        this.rightHip.rotation.set(-0.42 - swing, 0, 0);
        this.rightKnee.rotation.x = 0.72 + Math.max(0, swing * 0.4);
        this.overheadGroup.position.y = 1.64;
      } else {
        this.rig.position.set(0, bob, 0);
        this.upper.rotation.set(0.04 * speedNorm, 0, 0);
        this.headGroup.rotation.set(0, 0, 0);
        this.leftHip.rotation.set(swing, 0, 0);
        this.leftKnee.rotation.x = Math.max(0, -swing * 0.85);
        this.rightHip.rotation.set(-swing, 0, 0);
        this.rightKnee.rotation.x = Math.max(0, swing * 0.85);
        this.overheadGroup.position.y = 1.88;
      }

      this.leftShoulder.rotation.set(op.carriedBody ? -1.1 : -0.22 - swing * 0.65, 0, -0.06);
      this.leftElbow.rotation.x = -0.28;
      this.rightShoulder.rotation.set(-0.3 + swing * 0.65, 0, 0.06);
      this.rightElbow.rotation.x = -0.28;
      if (this.weaponHolder.visible) this.holdWeapon(op, dt, swing);
    }

    const camPos = camera.position;
    const baseY = this.overheadGroup.position.y;
    const dist = Math.hypot(this.smoothX - camPos.x, baseY - camPos.y, this.smoothZ - camPos.z);
    const fovDeg = camera instanceof THREE.PerspectiveCamera ? camera.fov : 75;
    const halfTan = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
    const effectiveDist = Math.min(40, Math.max(0.6, dist));
    const closeScale = downed ? 1 : 0.72 + 0.28 * THREE.MathUtils.smoothstep(dist, 1.2, 2.2);
    const worldScale = ((0.034 * 2 * effectiveDist * halfTan) / 0.24) * closeScale;
    this.overheadGroup.scale.setScalar(worldScale);

    const tagOpacity = downed ? 1 : THREE.MathUtils.smoothstep(dist, 1.2, 2.0);
    this.nameTagMesh.visible = tagOpacity > 0.02;
    this.nameTagMat.opacity = tagOpacity;
    this.overheadGroup.visible = this.nameTagMesh.visible || this.barBg.visible;

    this.overheadGroup.quaternion.copy(this.root.quaternion).invert().multiply(camera.quaternion);
  }

  /** Bereitschaft oder Anschlag: Waffe platzieren und beide Arme an Griff und Vorderschaft führen. */
  private holdWeapon(op: Operative, dt: number, swing: number): void {
    const rig = this.weaponRig;
    if (!rig) return;
    this.recoil = Math.max(0, this.recoil - dt * 7);
    this.swingTimer = Math.max(0, this.swingTimer - dt);
    this.raised = this.muzzleTimer > 0 ? 1.6 : Math.max(0, this.raised - dt);
    const want = op.state.aiming || this.raised > 0.4 ? 1 : 0;
    this.aimBlend += (want - this.aimBlend) * Math.min(1, dt * 11);
    const a = this.aimBlend;
    const h = this.weaponHolder;
    const mix = THREE.MathUtils.lerp;
    const reload = op.state.reloading > 0 ? Math.sin((op.state.reloading / Math.max(0.3, op.state.weapon.reloadTime)) * Math.PI * 5) * 0.05 + 0.1 : 0;
    if (rig.cls === 'melee') {
      const s = this.swingTimer > 0 ? Math.sin((1 - this.swingTimer / 0.32) * Math.PI) : 0;
      h.position.set(-0.24 + s * 0.2, 0.26 + s * 0.16 + swing * 0.03, 0.26 + s * 0.24);
      h.rotation.set(0.35 - s * 0.2, Math.PI - 0.25 - s * 0.7, 0);
    } else if (rig.support) {
      h.position.set(mix(-0.13, -0.11, a), mix(0.25, 0.53, a) + swing * 0.02, mix(0.17, 0.24, a) - this.recoil * 0.05);
      h.rotation.set(mix(-0.42, 0, a) + this.recoil * 0.08 + reload, Math.PI - mix(0.42, 0.05, a), 0);
    } else {
      h.position.set(mix(-0.1, -0.03, a), mix(0.26, 0.56, a) + swing * 0.02, mix(0.3, 0.45, a) - this.recoil * 0.05);
      h.rotation.set(mix(-0.6, 0, a) + this.recoil * 0.22 + reload, Math.PI - mix(0.25, 0, a), 0);
    }
    h.updateMatrix();
    // Schusshand (−x ist die rechte Seite der Figur, sie blickt nach +z)
    this.reach(this.leftShoulder, this.leftElbow, this.gripAt.copy(rig.hand).applyMatrix4(h.matrix));
    if (rig.cls === 'melee') return;
    this.gripAt.copy(rig.support ?? rig.hand);
    if (rig.support) this.gripAt.y -= 0.02;
    else this.gripAt.x -= 0.03;
    if (reload > 0) this.gripAt.copy(rig.hotspots.magazine ?? rig.hand).addScaledVector(rig.magDir, reload * 0.7);
    this.reach(this.rightShoulder, this.rightElbow, this.gripAt.applyMatrix4(h.matrix));
  }

  /** Zwei-Knochen-Arm: Schulter und Ellbogen so drehen, dass die Hand `target` erreicht (Koordinaten des Oberkörpers). */
  private reach(shoulder: THREE.Group, elbow: THREE.Group, target: THREE.Vector3): void {
    const [upper, fore] = [0.3, 0.32];
    const to = this.armTo.copy(target).sub(shoulder.position);
    const d = THREE.MathUtils.clamp(to.length(), 0.12, upper + fore - 0.005);
    const bend = Math.PI - Math.acos(THREE.MathUtils.clamp((upper * upper + fore * fore - d * d) / (2 * upper * fore), -1, 1));
    elbow.rotation.set(-bend, 0, 0);
    this.armFrom.set(0, -upper - fore * Math.cos(bend), fore * Math.sin(bend)).normalize();
    shoulder.quaternion.setFromUnitVectors(this.armFrom, to.normalize());
  }

  triggerSwing(): void {
    this.swingTimer = 0.32;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.root, this.downRing);
    this.weaponRig?.dispose();
    this.accentMat.dispose();
    this.downRingMat.dispose();
    this.nameTagMat.map?.dispose();
    this.nameTagMat.dispose();
    this.barFillMat.dispose();
  }
}

export function createOperativeVisual(op: Operative, scene: THREE.Scene): OperativeVisual {
  return new OperativeVisual(op, scene);
}
