import { createServiceGun, holdServiceGun, reachArm } from './gunHold';
import { groundAt } from '../ground';
import * as THREE from 'three';
import type { Guard, GuardState } from '../../core/guard';
import { createSoftLightConeMaterial, createSoftVisionFloorMaterial } from '../atmosphere';
import { createMuzzleStarGroup } from '../combatVfx';
import type { OcclusionWorld } from '../raycast';
import {
  addHeadAccessory,
  createBlockyFace,
  createBlockyHumanoid,
  fabricMat,
  flatMat,
  makeBeveledBoxGeometry,
  makeOctaPrismGeometry,
  makeWedgeGeometry,
  optimizeHumanoidRig,
  type BlockyFaceRig,
  type BlockyHumanoidRig,
  type FaceMood,
} from './humanoid';
import {
  BODY_SHAPES,
  pickGuardAppearance,
  type GuardAppearance,
  type GuardArchetype,
} from './personVariants';
import { batchStaticGroup } from './staticBatch';

export interface CreateGuardOptions {
  missionId?: string;
  index?: number;
  usedKeys?: Set<string>;
  overrideArchetype?: GuardArchetype;
  overrideAppearance?: GuardAppearance;
}

/**
 * Streng kantiger Sicherheitsdienst-Wachmann (A40) nach `docs/grafik_konzept.md` §3:
 * - Dunkel-marineblaue Uniform (`#1B2740`), Schirmmütze (flacher Quader + Schirm-Keil),
 *   breite Schulterklappen (+3 cm je Seite), 4-teiliger Gürtelring, Funkgerät-Quader mit blinkender roter LED,
 *   Reflexstreifen, Vandenberg-Ausweis (`hasBadge`), 8-Eck-Taschenlampe.
 * - Ausschließlich Quader, Keile & 8-Eck-Prismen mit `flatShading: true` (keine Kugeln/Kapseln).
 */

export const GUARD_STATE_COLOR: Record<GuardState, number> = {
  patrol: 0x6ba8c8,
  suspicious: 0xf5c842,
  investigate: 0xf59223,
  alarmed: 0xef4444,
  down: 0x47505c,
};

const CONE_SEGMENTS = 36;

const sharedMat = {
  vest: fabricMat(0x213556, 0.72, 0.12),
  heavyArmor: fabricMat(0x284068, 0.62, 0.16, 0.42),
  supervisorShirt: fabricMat(0x5b7fa8, 0.74, 0.06, 0.3),
  tieNavy: fabricMat(0x1b2d4d, 0.68, 0.08),
  epaulet: fabricMat(0x2b426b, 0.66, 0.15),
  belt: flatMat(0x181c24, 0.62, 0.18),
  buckle: flatMat(0xb6c2d1, 0.28, 0.85),
  capTop: fabricMat(0x314b7a, 0.56, 0.14, 0.36),
  beretMat: fabricMat(0x2a4575, 0.68, 0.1, 0.4),
  capBand: flatMat(0x151c2b, 0.55, 0.18),
  capTrim: flatMat(0xc4d3e6, 0.32, 0.45),
  capEmblem: flatMat(0xe5c158, 0.24, 0.85, { emissive: 0x453208, emissiveIntensity: 0.22 }),
  stripe: flatMat(0xcbd5e1, 0.3, 0.35, { emissive: 0x3b4d63, emissiveIntensity: 0.25 }),
  flashlight: flatMat(0x222933, 0.42, 0.68),
  lampBulb: new THREE.MeshBasicMaterial({ color: 0xfff3d1 }),
  clipboardWood: flatMat(0x7c5333, 0.72, 0.05),
  clipboardPaper: flatMat(0xe8edf3, 0.85, 0.02),
  hair: flatMat(0x261d17, 0.88, 0.02),
  bodyShirt: fabricMat(0x243a60, 0.76, 0.06),
  bodyPants: fabricMat(0x19253b, 0.82, 0.04),
  bodyBoots: flatMat(0x13171e, 0.62, 0.12),
  bodySkin: flatMat(0xd0a282, 0.78, 0.02),
};

const handsUp = new THREE.Vector3();

export class GuardVisual {
  readonly root: THREE.Group;
  private readonly body: BlockyHumanoidRig;
  private readonly rig: THREE.Group;
  private readonly upperBody: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly leftHip: THREE.Group;
  private readonly leftKnee: THREE.Group;
  private readonly rightHip: THREE.Group;
  private readonly rightKnee: THREE.Group;
  private readonly leftShoulder: THREE.Group;
  private readonly leftElbow: THREE.Group;
  private readonly rightShoulder: THREE.Group;
  private readonly rightElbow: THREE.Group;

  private readonly face: BlockyFaceRig;
  private faceMood: FaceMood = 'calm';
  private suspiciousHeadYaw = 0;

  private readonly statusPip: THREE.Mesh;
  private readonly statusPipMat: THREE.MeshBasicMaterial;
  private readonly barBg: THREE.Mesh;
  private readonly barFill: THREE.Mesh;
  private readonly barFillMat: THREE.MeshBasicMaterial;

  private readonly radioLedMat: THREE.MeshBasicMaterial;
  private readonly pagerLedMat: THREE.MeshBasicMaterial;
  private readonly pagerBeacon: THREE.Mesh;
  private readonly pagerBeaconMat: THREE.MeshBasicMaterial;
  private readonly pagerSymbol: THREE.Sprite;
  private readonly pagerSymbolMat: THREE.SpriteMaterial;
  private readonly lampBulbMesh: THREE.Mesh;
  private readonly lampBeamMesh: THREE.Mesh;
  private readonly gun = createServiceGun(false);
  private aimT = 0;
  private recoilKick = 0;
  private readonly muzzleStar: THREE.Group;
  private muzzleTimer = 0;
  private flinchTimer = 0;

  readonly coneMesh: THREE.Mesh;
  private readonly conePosAttr: THREE.BufferAttribute;
  private readonly coneMat: THREE.ShaderMaterial;
  private readonly coneRimMesh: THREE.Mesh;
  private readonly coneRimPosAttr: THREE.BufferAttribute;
  private readonly coneRimMat: THREE.MeshBasicMaterial;

  private readonly clipboardGroup: THREE.Group | null = null;
  private readonly guardArchetype: GuardArchetype;
  readonly appearance: GuardAppearance;

  private lastConeX = Number.NaN;
  private lastConeZ = Number.NaN;
  private lastConeYaw = Number.NaN;
  private lastOccVer = -1;

  private walkPhase = 0;
  private lastX: number;
  private lastZ: number;
  private downT = 0;
  private smoothYaw = 0;
  private yawDeltaVel = 0;
  private yawInit = false;
  private stateElapsed = 0;
  private lastState: GuardState;
  private dropOffsetY = 0;
  private dropVelY = 0;
  private wasCarried = false;
  private lastTickMs = performance.now();
  private readonly radioBlinkOffset: number;
  private readonly idleSeed: number;
  private standElapsed = 0;
  private nextIdleAt = 4.5;
  private idleAction = -1;
  private idleRemaining = 0;
  private idleCycle = 0;

  constructor(g: Guard, scene: THREE.Scene, hasBadge = false, opts: CreateGuardOptions = {}) {
    this.lastX = g.pos.x;
    this.lastZ = g.pos.z;
    this.lastState = g.state;
    let h = 2166136261;
    for (let i = 0; i < g.id.length; i++) {
      h ^= g.id.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    this.idleSeed = h >>> 0;
    this.radioBlinkOffset = this.idleSeed % 1000;
    this.standElapsed = (this.idleSeed % 350) / 100;
    this.nextIdleAt = 1.4 + (this.idleSeed % 220) / 100;

    this.appearance =
      opts.overrideAppearance ??
      pickGuardAppearance(
        opts.missionId ?? 'm01-lindenhof',
        g.id,
        opts.index ?? 0,
        hasBadge,
        opts.usedKeys,
        opts.overrideArchetype,
      );
    this.guardArchetype = this.appearance.archetype;
    const shape = BODY_SHAPES[this.appearance.bodyShape];

    const isHeavy = this.guardArchetype === 'heavy';
    const isSupervisor = this.guardArchetype === 'supervisor';

    this.body = createBlockyHumanoid({
      torsoColor: isSupervisor ? 0x5b7fa8 : 0x243a60,
      pantsColor: 0x1c2840,
      shoeColor: 0x161b24,
      skinColor: this.appearance.skinColor,
      gloveColor: isSupervisor ? this.appearance.skinColor : 0x1e2532,
      vestColor: isHeavy ? 0x29436e : isSupervisor ? undefined : 0x213556,
      widthFactor: shape.widthFactor,
      depthFactor: shape.depthFactor,
      heightFactor: shape.heightFactor,
      shoulderPadExtra: isHeavy ? 0.045 : 0.03,
      roughness: 0.72,
      metalness: 0.08,
    });

    this.root = this.body.root;
    this.rig = this.body.rig;
    this.upperBody = this.body.upperBody;
    this.headGroup = this.body.headGroup;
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
    const frontZ = 0.128 * df;
    const backZ = -0.128 * df;

    // ── 1) Breite Schulterklappen, Reflexstreifen & 4-teiliger Gürtelring ────
    for (const sx of [-1, 1]) {
      const epaulet = new THREE.Mesh(
        new THREE.BoxGeometry(isHeavy ? 0.13 : 0.11, 0.024, 0.14 * df),
        sharedMat.epaulet,
      );
      epaulet.position.set(sx * (0.215 * wf + (isHeavy ? 0.015 : 0)), 0.59, 0);
      epaulet.castShadow = true;
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.055), sharedMat.capEmblem);
      pin.position.set(sx * (0.23 * wf + (isHeavy ? 0.015 : 0)), 0.606, 0);
      this.upperBody.add(epaulet, pin);
    }

    if (isSupervisor) {
      // Aufsicht: Krawatte + Namensschild + Hemdtaschen + Klemmbrett
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.25, 0.022), sharedMat.tieNavy);
      tie.position.set(0, 0.39, frontZ - 0.004);
      const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.024), sharedMat.supervisorShirt);
      collarL.position.set(-0.05, 0.53, frontZ - 0.002);
      collarL.rotation.z = -0.3;
      const collarR = collarL.clone();
      collarR.position.x = 0.05;
      collarR.rotation.z = 0.3;
      const badgePlate = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.055, 0.014), sharedMat.capEmblem);
      badgePlate.position.set(0.11 * wf, 0.425, frontZ);
      this.upperBody.add(tie, collarL, collarR, badgePlate);

      const cbGroup = new THREE.Group();
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.018), sharedMat.clipboardWood);
      board.castShadow = true;
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.27, 0.008), sharedMat.clipboardPaper);
      paper.position.set(0, -0.01, 0.012);
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.032, 0.024), sharedMat.buckle);
      clip.position.set(0, 0.14, 0.012);
      cbGroup.add(board, paper, clip);
      cbGroup.position.set(0, -0.33, 0.08);
      cbGroup.rotation.x = -0.75;
      this.leftElbow.add(cbGroup);
      this.clipboardGroup = cbGroup;
    } else {
      const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.36 * wf, 0.032, 0.016), sharedMat.stripe);
      chestStripe.position.set(0, 0.34, frontZ + 0.004);
      const backStripe = new THREE.Mesh(new THREE.BoxGeometry(0.36 * wf, 0.032, 0.016), sharedMat.stripe);
      backStripe.position.set(0, 0.36, backZ - 0.004);
      const badgePlate = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.06, 0.014), sharedMat.capEmblem);
      badgePlate.position.set(0.105 * wf, 0.425, frontZ + 0.004);
      this.upperBody.add(chestStripe, backStripe, badgePlate);

      if (isHeavy) {
        // Schwere Wache: dreifache Magazin-/Ausrüstungstaschen + verstärkter Kragenschutz
        for (const px of [-0.11, 0, 0.11]) {
          const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.12, 0.045), sharedMat.heavyArmor);
          pouch.position.set(px * wf, 0.18, frontZ + 0.014);
          pouch.castShadow = true;
          this.upperBody.add(pouch);
        }
        const collarArmor = new THREE.Mesh(new THREE.BoxGeometry(0.32 * wf, 0.075, 0.25 * df), sharedMat.heavyArmor);
        collarArmor.position.set(0, 0.52, -0.02);
        this.upperBody.add(collarArmor);
      }
    }

    // 4-teiliger Gürtelring (vorne, hinten, links, rechts)
    const beltFront = new THREE.Mesh(new THREE.BoxGeometry(0.39 * wf, 0.055, 0.026), sharedMat.belt);
    beltFront.position.set(0, 0.01, 0.118 * df);
    const beltBack = new THREE.Mesh(new THREE.BoxGeometry(0.39 * wf, 0.055, 0.026), sharedMat.belt);
    beltBack.position.set(0, 0.01, -0.118 * df);
    const beltLeft = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.055, 0.24 * df), sharedMat.belt);
    beltLeft.position.set(-0.19 * wf, 0.01, 0);
    const beltRight = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.055, 0.24 * df), sharedMat.belt);
    beltRight.position.set(0.19 * wf, 0.01, 0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.048, 0.018), sharedMat.buckle);
    buckle.position.set(0, 0.01, 0.132 * df);
    const holster = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.145, 0.088), sharedMat.belt);
    holster.position.set(0.215 * wf, -0.05, 0.02);

    this.pagerLedMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.pagerLedMat.userData.dynamicMat = true;
    const pagerBody = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.058, 0.038), sharedMat.belt);
    pagerBody.position.set(-0.21 * wf, 0.02, 0.048);
    const pagerLed = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.018, 0.014), this.pagerLedMat);
    pagerLed.position.set(-0.238 * wf, 0.032, 0.064);

    this.upperBody.add(beltFront, beltBack, beltLeft, beltRight, buckle, holster, pagerBody, pagerLed);

    // Funkgerät-Quader linke Brust mit rot blinkender LED
    const radioBox = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.09, 0.04), sharedMat.belt);
    radioBox.position.set(-0.145 * wf, 0.43, frontZ);
    const radioAnt = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.115, 0.012), sharedMat.belt);
    radioAnt.position.set(-0.162 * wf, 0.52, frontZ - 0.006);
    this.radioLedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this.radioLedMat.userData.dynamicMat = true;
    const radioLed = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.012), this.radioLedMat);
    radioLed.position.set(-0.136 * wf, 0.46, frontZ + 0.02);
    this.upperBody.add(radioBox, radioAnt, radioLed);

    // Dienstausweis am Gürtel (Mission 5 Vandenberg)
    if (hasBadge) {
      const idCard = new THREE.Mesh(
        new THREE.BoxGeometry(0.082, 0.115, 0.014),
        flatMat(0x7dd3fc, 0.25, 0.2, { emissive: 0x0284c7, emissiveIntensity: 0.72 }),
      );
      idCard.position.set(0.215 * wf, -0.06, -0.055);
      idCard.rotation.y = Math.PI / 2;
      const lanyard = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.02), sharedMat.buckle);
      lanyard.position.set(0.21 * wf, 0.01, -0.055);
      this.upperBody.add(idCard, lanyard);
    }

    // ── 2) Taschenlampe (8-Eck-Prisma + quadratische Linse) am rechten Unterarm ─
    const torchGroup = new THREE.Group();
    torchGroup.position.set(0, -0.29, 0.038);
    torchGroup.rotation.x = Math.PI / 2;
    const torchBody = new THREE.Mesh(makeOctaPrismGeometry(0.024, 0.019, 0.18), sharedMat.flashlight);
    torchBody.rotation.x = Math.PI / 2;
    torchBody.position.set(0, 0, 0.07);
    this.lampBulbMesh = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.034, 0.01), sharedMat.lampBulb);
    this.lampBulbMesh.position.set(0, 0, 0.165);

    const beamGeo = new THREE.CylinderGeometry(0.024, 0.27, 1.38, 12, 1, true);
    beamGeo.translate(0, -0.69, 0);
    beamGeo.rotateX(-Math.PI / 2);
    this.lampBeamMesh = new THREE.Mesh(
      beamGeo,
      createSoftLightConeMaterial(0xfff1c9, 0.048, 0.018),
    );
    this.lampBeamMesh.position.set(0, 0, 0.17);
    torchGroup.add(torchBody, this.lampBulbMesh, this.lampBeamMesh);
    this.rightElbow.add(torchGroup);

    // Blockige Dienstpistole (im Alarmzustand im Anschlag eingeblendet)
    this.gun.group.visible = false;
    this.muzzleStar = createMuzzleStarGroup(0.9, 'pistol');
    this.muzzleStar.position.copy(this.gun.muzzle);
    this.muzzleStar.visible = false;
    this.gun.group.add(this.muzzleStar);
    this.upperBody.add(this.gun.group);

    // ── 3) Kantiges Gesicht (+2 mm), Haarkranz, Accessoire & Schirmmütze oder Barett ─
    const guardHairMat = flatMat(this.appearance.hairColor, 0.88, 0.02);
    this.face = createBlockyFace(this.headGroup, this.body.materials.skin, this.appearance.hairColor, this.idleSeed);

    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.11, 0.055), guardHairMat);
    backHair.position.set(0, 0.21, -0.095);
    this.headGroup.add(backHair);
    addHeadAccessory(this.headGroup, this.face.jawPivot, guardHairMat, 0x243a60, this.appearance.accessory);

    if (isHeavy) {
      // Schwere Wache: markantes dunkelblaues Barett (schräger Quader + Band + Goldemblem)
      const beretGroup = new THREE.Group();
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.218, 0.036, 0.236), sharedMat.capBand);
      band.position.set(0, 0.292, -0.004);
      const top = new THREE.Mesh(makeBeveledBoxGeometry(0.25, 0.072, 0.255, 0.018), sharedMat.beretMat);
      top.position.set(0.024, 0.335, -0.008);
      top.rotation.z = -0.14;
      top.castShadow = true;
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.042, 0.018), sharedMat.capEmblem);
      pin.position.set(-0.042, 0.332, 0.122);
      beretGroup.add(band, top, pin);
      this.headGroup.add(beretGroup);
    } else {
      // Standard & Aufsicht: Schirmmütze (Aufsicht zusätzlich mit Goldbiese)
      const capGroup = new THREE.Group();
      const capBand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.048, 0.24), sharedMat.capBand);
      capBand.position.set(0, 0.288, -0.004);
      const capTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.228, 0.016, 0.248),
        isSupervisor ? sharedMat.capEmblem : sharedMat.capTrim,
      );
      capTrim.position.set(0, 0.314, -0.005);
      const capCrown = new THREE.Mesh(makeBeveledBoxGeometry(0.236, 0.088, 0.26, 0.016), sharedMat.capTop);
      capCrown.position.set(0, 0.356, -0.012);
      capCrown.castShadow = true;
      const capBrim = new THREE.Mesh(makeWedgeGeometry(0.21, 0.028, 0.125, 0.42, 0), sharedMat.capBand);
      capBrim.position.set(0, 0.268, 0.156);
      capBrim.rotation.x = 0.16;
      const capBadge = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.04, 0.018), sharedMat.capEmblem);
      capBadge.position.set(0, 0.348, 0.122);
      capGroup.add(capBand, capTrim, capCrown, capBrim, capBadge);
      this.headGroup.add(capGroup);
    }

    // ── 4) Status-Indikator & Entdeckungsbalken ────────────────────────────
    this.statusPipMat = new THREE.MeshBasicMaterial({ color: GUARD_STATE_COLOR.patrol, transparent: true, opacity: 0.42 });
    this.statusPip = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), this.statusPipMat);
    this.statusPip.position.y = 2.15 * shape.heightFactor;
    this.root.add(this.statusPip);

    this.barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.74, 0.076),
      new THREE.MeshBasicMaterial({ color: 0x0e1218, transparent: true, opacity: 0.84, depthTest: false }),
    );
    this.barBg.position.y = 2.29;
    this.barBg.renderOrder = 10;
    this.barFillMat = new THREE.MeshBasicMaterial({ color: GUARD_STATE_COLOR.suspicious, depthTest: false });
    this.barFill = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.048), this.barFillMat);
    this.barFill.position.z = 0.003;
    this.barFill.renderOrder = 11;
    this.barBg.add(this.barFill);
    this.root.add(this.barBg);

    // ── 5) Pager-Beacon-Ring am Boden ───────────────────────────────────────
    this.pagerBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xff9f1c,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.pagerBeacon = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.5, 8), this.pagerBeaconMat);
    this.pagerBeacon.rotation.x = -Math.PI / 2;
    this.pagerBeacon.position.y = 0.025;
    this.pagerBeacon.visible = false;
    scene.add(this.pagerBeacon);

    this.pagerSymbolMat = new THREE.SpriteMaterial({
      map: getPagerSymbolTexture(),
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.pagerSymbol = new THREE.Sprite(this.pagerSymbolMat);
    this.pagerSymbol.position.set(0, 0.72, -0.42);
    this.pagerSymbol.scale.set(0.46, 0.46, 1);
    this.pagerSymbol.renderOrder = 10;
    this.pagerSymbol.visible = false;
    this.root.add(this.pagerSymbol);

    // ── 6) Wand-abgeschnittener Sichtkegel (weiche Füllung <= 0.12 + 2-cm-Konturlinie 0.35) ──
    const conePositions = new Float32Array(CONE_SEGMENTS * 3 * 3);
    const coneRadial = new Float32Array(CONE_SEGMENTS * 3);
    for (let i = 0; i < CONE_SEGMENTS; i++) {
      const rb = i * 3;
      coneRadial[rb] = 0.0;
      coneRadial[rb + 1] = 1.0;
      coneRadial[rb + 2] = 1.0;
    }
    const coneGeo = new THREE.BufferGeometry();
    this.conePosAttr = new THREE.BufferAttribute(conePositions, 3);
    coneGeo.setAttribute('position', this.conePosAttr);
    coneGeo.setAttribute('aRadial', new THREE.BufferAttribute(coneRadial, 1));
    this.coneMat = createSoftVisionFloorMaterial(GUARD_STATE_COLOR.patrol, 0.072);
    this.coneMesh = new THREE.Mesh(coneGeo, this.coneMat);
    this.coneMesh.frustumCulled = false;
    this.coneMesh.renderOrder = 2;
    scene.add(this.coneMesh);

    const rimPositions = new Float32Array((CONE_SEGMENTS + 2) * 6 * 3);
    const rimGeo = new THREE.BufferGeometry();
    this.coneRimPosAttr = new THREE.BufferAttribute(rimPositions, 3);
    rimGeo.setAttribute('position', this.coneRimPosAttr);
    this.coneRimMat = new THREE.MeshBasicMaterial({
      color: GUARD_STATE_COLOR.patrol,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.coneRimMesh = new THREE.Mesh(rimGeo, this.coneRimMat);
    this.coneRimMesh.frustumCulled = false;
    this.coneRimMesh.renderOrder = 3;
    scene.add(this.coneRimMesh);

    if (this.clipboardGroup) {
      batchStaticGroup(this.clipboardGroup, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
      this.clipboardGroup.userData.noBatch = true;
    }
    this.lampBulbMesh.userData.noBatch = true;
    this.lampBeamMesh.userData.noBatch = true;
    optimizeHumanoidRig(this.body);

    scene.add(this.root);
  }

  setCarried(carried: boolean): void {
    if (carried) {
      this.wasCarried = true;
      this.dropOffsetY = 0;
      this.dropVelY = 0;
      this.root.visible = false;
      this.pagerBeacon.visible = false;
      this.pagerSymbol.visible = false;
      this.coneMesh.visible = false;
      this.coneRimMesh.visible = false;
      this.lampBeamMesh.visible = false;
    } else {
      if (this.wasCarried) {
        this.wasCarried = false;
        this.dropOffsetY = 0.56;
        this.dropVelY = 0;
      }
      this.root.visible = true;
    }
  }

  private setFaceMood(mood: FaceMood): void {
    this.faceMood = mood;
  }

  /** Ausgespäht: Marke bleibt durch Wände sichtbar. */
  markScouted(): void {
    this.statusPipMat.depthTest = false;
    this.statusPip.renderOrder = 12;
    this.statusPip.scale.setScalar(1.7);
  }

  triggerMuzzleFlash(): void {
    this.muzzleTimer = 0.035;
    this.muzzleStar.rotation.z = Math.random() * Math.PI * 2;
    this.recoilKick = 1;
  }

  triggerHitFlinch(): void {
    this.flinchTimer = 0.24;
  }

  sync(g: Guard, camera: THREE.Camera, occlusion: OcclusionWorld, pagerActive: boolean, nowMs: number, isLoud = false): void {
    const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastTickMs) / 1000));
    this.lastTickMs = nowMs;
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.muzzleStar.visible = true;
    } else {
      this.muzzleStar.visible = false;
    }
    if (this.flinchTimer > 0) this.flinchTimer = Math.max(0, this.flinchTimer - dt);

    if (g.state !== this.lastState) {
      this.lastState = g.state;
      this.stateElapsed = 0;
    } else {
      this.stateElapsed += dt;
    }

    const down = g.state === 'down';
    if (this.dropOffsetY > 0 || this.dropVelY !== 0) {
      this.dropVelY -= 16 * dt;
      this.dropOffsetY += this.dropVelY * dt;
      if (this.dropOffsetY <= 0) {
        this.dropOffsetY = 0;
        if (Math.abs(this.dropVelY) > 1.8) {
          this.dropVelY = -this.dropVelY * 0.22;
        } else {
          this.dropVelY = 0;
        }
      }
    }

    const baseY = down ? groundAt(g.pos) : g.pos.y;
    this.root.position.set(g.pos.x, baseY + this.dropOffsetY, g.pos.z);
    const yaw = Math.atan2(g.facing.x, g.facing.z);
    if (!this.yawInit) {
      this.smoothYaw = yaw;
      this.yawInit = true;
    } else {
      let dyaw = yaw - this.smoothYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      this.yawDeltaVel += (THREE.MathUtils.clamp(dyaw * 1.4, -0.45, 0.45) - this.yawDeltaVel) * Math.min(1, dt * 8);
      this.smoothYaw += dyaw * Math.min(1, dt * 13);
    }
    this.root.rotation.y = this.smoothYaw;
    const damp = Math.min(1, dt * 11);

    this.coneMesh.visible = !down && !isLoud;
    this.coneRimMesh.visible = !down && !isLoud;
    this.lampBulbMesh.visible = !down;
    this.lampBeamMesh.visible = !down && !isLoud;
    this.statusPip.visible = !down;
    this.gun.group.visible = g.state === 'alarmed';

    if (down) {
      this.setFaceMood('down');
      this.face.update(dt, nowMs / 1000, 'down', pagerActive);
      this.radioLedMat.color.setHex(0x28181c);
      // Bewusstlos: Kippen über 0,6 s mit leichtem Nachfedern, dann still
      this.downT = Math.min(1, this.downT + dt / 0.6);
      const ease = this.downT < 0.8
        ? Math.pow(this.downT / 0.8, 2)
        : 1 - Math.sin(((this.downT - 0.8) / 0.2) * Math.PI) * 0.065;
      this.rig.rotation.x = (-Math.PI / 2) * ease;
      this.rig.rotation.z = 0;
      this.rig.position.set(0, 0.17 * ease, 0.55 * ease);
      this.upperBody.rotation.x += (0 - this.upperBody.rotation.x) * damp;
      this.upperBody.rotation.y += (0 - this.upperBody.rotation.y) * damp;
      this.headGroup.rotation.x += (0.1 - this.headGroup.rotation.x) * damp;
      this.headGroup.rotation.y += (0.25 - this.headGroup.rotation.y) * damp;
      this.leftHip.rotation.set(0.12, 0, -0.08);
      this.leftKnee.rotation.x = 0.22;
      this.rightHip.rotation.set(-0.08, 0, 0.1);
      this.rightKnee.rotation.x = 0.35;
      this.leftShoulder.rotation.x += (0.15 - this.leftShoulder.rotation.x) * damp;
      this.leftShoulder.rotation.z += (-0.45 - this.leftShoulder.rotation.z) * damp;
      this.leftElbow.rotation.x += (-0.35 - this.leftElbow.rotation.x) * damp;
      this.rightShoulder.rotation.x += (-0.1 - this.rightShoulder.rotation.x) * damp;
      this.rightShoulder.rotation.z += (0.38 - this.rightShoulder.rotation.z) * damp;
      this.rightElbow.rotation.x += (-0.25 - this.rightElbow.rotation.x) * damp;
      this.barBg.visible = false;

      const blink = Math.sin(nowMs / 110) > 0;
      this.pagerLedMat.color.setHex(pagerActive ? (blink ? 0xffb703 : 0xff3b30) : 0x262c34);
      this.pagerBeacon.visible = pagerActive;
      this.pagerSymbol.visible = pagerActive;
      if (pagerActive) {
        this.pagerBeacon.position.set(g.pos.x, baseY + 0.025, g.pos.z);
        const pulse = 1 + 0.26 * Math.sin(nowMs / 120);
        this.pagerBeacon.scale.set(pulse, pulse, 1);
        this.pagerBeaconMat.opacity = blink ? 0.8 : 0.28;
        this.pagerSymbol.position.set(0, 0.72 + 0.055 * Math.sin(nowMs / 120), -0.42);
        const symScale = 0.44 + 0.04 * Math.sin(nowMs / 120);
        this.pagerSymbol.scale.set(symScale, symScale, 1);
        this.pagerSymbolMat.color.setHex(blink ? 0xffffff : 0xff9f94);
      }
      return;
    }

    this.downT = 0;
    this.pagerBeacon.visible = false;
    this.pagerSymbol.visible = false;
    this.rig.rotation.x = 0;

    const moved = Math.hypot(g.pos.x - this.lastX, g.pos.z - this.lastZ);
    this.lastX = g.pos.x;
    this.lastZ = g.pos.z;
    const isMoving = moved > 0.0008;
    const speedNorm = Math.min(1, moved * 42);
    if (isMoving) {
      const freq = g.state === 'alarmed' ? 5.6 : g.state === 'investigate' ? 3.2 : 4.4;
      this.walkPhase += moved * freq;
      this.standElapsed = 0;
      this.idleAction = -1;
      this.idleRemaining = 0;
    } else {
      this.walkPhase *= 0.84;
      this.standElapsed += dt;
    }

    // Gehen: Beinschwung ±28° (0.488 rad), Gegenarm ±18° (0.314 rad), Rumpf-Wippen 2 cm
    const maxLegRad = g.state === 'alarmed' ? 0.56 : g.state === 'investigate' ? 0.34 : 0.488;
    const legSwing = Math.sin(this.walkPhase) * speedNorm * maxLegRad;
    const armCounter = Math.sin(this.walkPhase) * speedNorm * 0.314;
    const breath = Math.sin(nowMs / 920) * 0.012;
    const bob = Math.abs(Math.sin(this.walkPhase)) * speedNorm * 0.02 + breath * 0.35;
    let rigRoll = 0;

    let ubX = 0;
    let ubY = 0;
    let hX = 0;
    let hY = this.yawDeltaVel;
    let lsX = 0;
    let lsY = 0;
    let lsZ = -0.05;
    let leX = -0.18;
    let rsX = -0.3;
    let rsY = 0;
    let rsZ = 0.05;
    let reX = -0.7;
    let extraKneeL = 0;
    let radioTalkActive = false;

    if (g.state === 'patrol') {
      this.setFaceMood('calm');
      ubX = 0.03 * speedNorm + breath;
      ubY = Math.sin(this.walkPhase) * speedNorm * 0.05;
      lsX = -armCounter;
      leX = -0.18 - Math.max(0, legSwing) * 0.2;
      rsX = -0.28 + armCounter * 0.75;
      reX = -0.68;

      if (!isMoving) {
        const idlePhase = nowMs / 1000 + (this.idleSeed % 997) * 0.019;
        // Kontinuierliches leichtes Atmen / Gewicht-Pendeln im Stand (zeitversetzt je Figur)
        const gentleSway = Math.sin(idlePhase * 0.85);
        rigRoll = gentleSway * 0.028;
        extraKneeL = Math.max(0, gentleSway) * 0.075;
        ubY = Math.sin(idlePhase * 0.55) * 0.045;
        hY += Math.sin(idlePhase * 0.72) * 0.14;
        hX = Math.sin(idlePhase * 1.15) * 0.04;

        // Stehen (Wegpunkt): alle 1,4–3,5 s per Seed eine der 5 Leerlauf-Aktionen
        if (this.idleRemaining > 0) {
          this.idleRemaining -= dt;
        } else if (this.standElapsed >= this.nextIdleAt) {
          this.idleCycle++;
          const mix = (this.idleSeed + this.idleCycle * 7919) >>> 0;
          this.idleAction = mix % 5;
          const durations = [2.6, 2.0, 2.2, 1.7, 2.3];
          this.idleRemaining = durations[this.idleAction];
          this.standElapsed = 0;
          this.nextIdleAt = 1.4 + ((mix >>> 4) % 210) / 100;
        } else {
          this.idleAction = -1;
        }

        if (this.idleAction === 0) {
          // (a) Kopf aufmerksam links/rechts umsehen (2.6 s)
          const p = Math.sin((1 - this.idleRemaining / 2.6) * Math.PI * 2);
          hY = this.yawDeltaVel + p * 0.52;
          ubY = p * 0.12;
        } else if (this.idleAction === 1) {
          // (b) Uhr am Handgelenk prüfen (2.0 s)
          lsX = -0.9;
          lsY = 0.58;
          lsZ = 0.16;
          leX = -1.32;
          hX = 0.36;
          hY = this.yawDeltaVel - 0.28;
        } else if (this.idleAction === 2) {
          // (c) Funkgerät an den Mund (2.2 s), LED leuchtet
          radioTalkActive = true;
          lsX = -1.16;
          lsY = 0.44;
          lsZ = 0.24;
          leX = -1.58;
          hX = 0.14;
          hY = this.yawDeltaVel - 0.22;
        } else if (this.idleAction === 3) {
          // (d) Schultern & Nacken lockern (1.7 s)
          const s = Math.sin((1 - this.idleRemaining / 1.7) * Math.PI);
          ubX = -0.09 * s;
          lsX = 0.22 * s;
          rsX = -0.1 + 0.26 * s;
          reX = -0.35;
          hX = -0.1 * s;
        } else if (this.idleAction === 4) {
          // (e) Deutliches Gewicht verlagern + Kopf zur Seite (2.3 s)
          const shift = Math.sin((1 - this.idleRemaining / 2.3) * Math.PI);
          rigRoll = 0.068 * shift;
          extraKneeL = 0.22 * shift;
          hY = this.yawDeltaVel + 0.22 * shift;
        }
      }
    } else if (g.state === 'suspicious') {
      // Misstrauisch: stehen, Rumpf 10° vorgebeugt, Kopf zur Fokusrichtung (±60°, weich über 0,3 s), rechte Hand ans Holster
      this.setFaceMood('suspicious');
      const focusTarget = g.focusPoint ?? camera.position;
      const worldAng = Math.atan2(focusTarget.x - g.pos.x, focusTarget.z - g.pos.z);
      let relYaw = worldAng - this.smoothYaw;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;
      const clampedTarget = THREE.MathUtils.clamp(relYaw, -Math.PI / 3, Math.PI / 3); // ±60°
      this.suspiciousHeadYaw += (clampedTarget - this.suspiciousHeadYaw) * Math.min(1, dt / 0.11);
      ubX = 0.175 + breath; // ~10°
      ubY = this.suspiciousHeadYaw * 0.25;
      hX = -0.04;
      hY = this.suspiciousHeadYaw;
      lsX = -0.26;
      lsZ = -0.08;
      leX = -0.45;
      rsX = 0.12;
      rsY = -0.12;
      rsZ = 0.14;
      reX = -0.82;
    } else if (g.state === 'investigate') {
      // Suchen: 70 % Gang, Taschenlampenkegel schwenkt ±25° (0.436 rad)
      this.setFaceMood('suspicious');
      this.suspiciousHeadYaw += (0 - this.suspiciousHeadYaw) * Math.min(1, dt / 0.12);
      const sweep = Math.sin(this.stateElapsed * 2.4) * 0.436;
      ubX = 0.1 + breath;
      ubY = sweep * 0.22;
      hX = -0.02;
      hY += sweep * 0.45;
      lsX = -armCounter * 0.7;
      lsZ = -0.07;
      leX = -0.32;
      rsX = -0.95 + armCounter * 0.2;
      rsY = sweep;
      rsZ = 0.04;
      reX = -0.58;
    } else {
      // Alarmiert: Waffe im Anschlag (beide Arme vorne), schnellerer Gang, Kopf ruckartig
      this.setFaceMood('alarmed');
      const recoil = this.stateElapsed < 0.35 ? Math.sin((this.stateElapsed / 0.35) * Math.PI) : 0;
      const snap = Math.sin(this.stateElapsed * 5.2) * 0.08;
      ubX = -0.14 * recoil + 0.08 + breath;
      ubY = -0.08;
      hX = -0.08 * recoil;
      hY += 0.04 + snap;
      lsX = -1.26;
      lsY = 0.32;
      lsZ = 0.22;
      leX = -0.52;
      rsX = -1.35 - recoil * 0.14;
      rsY = -0.08;
      rsZ = 0.02;
      reX = -0.2;
    }

    if (this.clipboardGroup) {
      this.clipboardGroup.visible = g.state !== 'alarmed';
      if (g.state === 'patrol' && speedNorm < 0.08 && this.idleAction < 0) {
        const cbT = nowMs / 1000 + (this.idleSeed % 997) * 0.019;
        lsX = -0.64 + Math.sin(cbT * 1.1) * 0.06;
        lsY = 0.24;
        leX = -1.02;
        hX = 0.18 + Math.sin(cbT * 0.8) * 0.08;
      }
    }

    // Blinkende rote LED am Brust-Funkgerät (dauerhaft aktiv während Funkgerät am Mund!)
    const radioPulse = radioTalkActive || ((nowMs + this.radioBlinkOffset) % 1400) < 260 || g.state === 'alarmed';
    this.radioLedMat.color.setHex(radioPulse ? 0xff3b30 : 0x521618);

    this.rig.position.set(0, bob, 0);
    this.rig.rotation.z += (rigRoll - this.rig.rotation.z) * damp;
    this.leftHip.rotation.x += (legSwing - extraKneeL * 0.4 - this.leftHip.rotation.x) * damp;
    this.leftHip.rotation.z += (0 - this.leftHip.rotation.z) * damp;
    this.leftKnee.rotation.x += (Math.max(extraKneeL, -legSwing * 0.92) - this.leftKnee.rotation.x) * damp;
    this.rightHip.rotation.x += (-legSwing - this.rightHip.rotation.x) * damp;
    this.rightHip.rotation.z += (0 - this.rightHip.rotation.z) * damp;
    this.rightKnee.rotation.x += (Math.max(0, legSwing * 0.92) - this.rightKnee.rotation.x) * damp;

    const flinch = this.flinchTimer > 0 ? -Math.sin((this.flinchTimer / 0.24) * Math.PI) * 0.14 : 0;
    this.upperBody.rotation.x += (ubX + flinch - this.upperBody.rotation.x) * damp;
    this.upperBody.rotation.y += (ubY - this.upperBody.rotation.y) * damp;
    this.headGroup.rotation.x += (hX - this.headGroup.rotation.x) * damp;
    this.headGroup.rotation.y += (hY - this.headGroup.rotation.y) * damp;
    this.face.update(dt, nowMs / 1000, this.faceMood, radioTalkActive || pagerActive || g.state === 'alarmed');
    this.leftShoulder.rotation.x += (lsX - this.leftShoulder.rotation.x) * damp;
    this.leftShoulder.rotation.y += (lsY - this.leftShoulder.rotation.y) * damp;
    this.leftShoulder.rotation.z += (lsZ - this.leftShoulder.rotation.z) * damp;
    this.leftElbow.rotation.x += (leX - this.leftElbow.rotation.x) * damp;
    this.rightShoulder.rotation.x += (rsX - this.rightShoulder.rotation.x) * damp;
    this.rightShoulder.rotation.y += (rsY - this.rightShoulder.rotation.y) * damp;
    this.rightShoulder.rotation.z += (rsZ - this.rightShoulder.rotation.z) * damp;
    this.rightElbow.rotation.x += (reX - this.rightElbow.rotation.x) * damp;
    // Waffe gezogen: beide Hände am Griff, Lauf auf Kopfhöhe
    this.recoilKick = Math.max(0, this.recoilKick - dt * 7.5);
    this.aimT += ((g.state === 'alarmed' ? 1 : 0) - this.aimT) * Math.min(1, dt * 7);
    if (g.surrendered > 0) {
      // Hände hoch: Waffe weg, Arme neben dem Kopf
      this.gun.group.visible = false;
      reachArm(this.leftShoulder, this.leftElbow, handsUp.set(-0.34, 0.95, 0.12));
      reachArm(this.rightShoulder, this.rightElbow, handsUp.set(0.34, 0.95, 0.12));
    } else if (g.state === 'alarmed') holdServiceGun(this.gun, { gunShoulder: this.leftShoulder, gunElbow: this.leftElbow, otherShoulder: this.rightShoulder, otherElbow: this.rightElbow }, this.aimT, this.recoilKick, breath, -this.upperBody.rotation.x, Math.min(1, dt * 16));

    const color = GUARD_STATE_COLOR[g.state];
    this.coneMat.uniforms.uColor.value.setHex(color);
    this.coneMat.uniforms.uOpacity.value = g.state === 'patrol' ? 0.072 : g.state === 'alarmed' ? 0.115 : 0.095;
    this.coneRimMat.color.setHex(color);
    this.coneRimMat.opacity = g.state === 'alarmed' ? 0.46 : 0.35;
    this.pagerLedMat.color.setHex(g.state === 'alarmed' ? 0xff3b30 : 0x38bdf8);

    this.statusPipMat.color.setHex(color);
    this.statusPipMat.opacity = g.state === 'patrol' ? 0.3 : 0.88;
    this.statusPip.rotation.y = nowMs * 0.0022;
    const pipScale = g.state === 'alarmed' ? 1.3 + 0.18 * Math.sin(nowMs / 100) : g.state === 'patrol' ? 0.78 : 1.08;
    this.statusPip.scale.setScalar(pipScale);

    if (!isLoud) {
      this.updateClippedCone(g, yaw, occlusion);
    }

    const d = g.state === 'alarmed' ? 1 : g.detection;
    this.barBg.visible = d > 0.015;
    if (this.barBg.visible) {
      this.barFill.scale.x = Math.max(0.001, d);
      this.barFill.position.x = -0.35 * (1 - d);
      this.barFillMat.color.setHex(
        d >= 1 ? GUARD_STATE_COLOR.alarmed : d >= 0.65 ? GUARD_STATE_COLOR.investigate : GUARD_STATE_COLOR.suspicious,
      );
      this.barBg.quaternion.copy(this.root.quaternion).invert().multiply(camera.quaternion);
    }
  }

  private updateClippedCone(g: Guard, yaw: number, occlusion: OcclusionWorld): void {
    if (
      occlusion.version === this.lastOccVer &&
      Math.abs(g.pos.x - this.lastConeX) < 0.005 &&
      Math.abs(g.pos.z - this.lastConeZ) < 0.005 &&
      Math.abs(yaw - this.lastConeYaw) < 0.005
    ) {
      return;
    }
    this.lastOccVer = occlusion.version;
    this.lastConeX = g.pos.x;
    this.lastConeZ = g.pos.z;
    this.lastConeYaw = yaw;

    const halfAngle = g.cfg.vision.coreHalfAngle;
    const maxRange = g.cfg.vision.range * 0.68;
    const ox = g.pos.x;
    const oz = g.pos.z;
    const ground = groundAt(g.pos);
    const yFloor = ground + 0.022;
    const arr = this.conePosAttr.array as Float32Array;
    const rimArr = this.coneRimPosAttr.array as Float32Array;

    const polyX = new Float32Array(CONE_SEGMENTS + 2);
    const polyZ = new Float32Array(CONE_SEGMENTS + 2);
    polyX[0] = ox;
    polyZ[0] = oz;

    let prevX = ox;
    let prevZ = oz;
    for (let i = 0; i <= CONE_SEGMENTS; i++) {
      const a = yaw - halfAngle + (2 * halfAngle * i) / CONE_SEGMENTS;
      const dx = Math.sin(a);
      const dz = Math.cos(a);
      const dist = occlusion.castRayXZ(ox, oz, dx, dz, maxRange, ground + 0.95);
      const px = ox + dx * dist;
      const pz = oz + dz * dist;
      polyX[i + 1] = px;
      polyZ[i + 1] = pz;

      if (i > 0) {
        const base = (i - 1) * 9;
        arr[base] = ox;
        arr[base + 1] = yFloor;
        arr[base + 2] = oz;
        arr[base + 3] = prevX;
        arr[base + 4] = yFloor;
        arr[base + 5] = prevZ;
        arr[base + 6] = px;
        arr[base + 7] = yFloor;
        arr[base + 8] = pz;
      }
      prevX = px;
      prevZ = pz;
    }

    const polyCount = CONE_SEGMENTS + 2;
    const ryPos = yFloor + 0.004;
    for (let i = 0; i < polyCount; i++) {
      const next = (i + 1) % polyCount;
      const ax = polyX[i];
      const az = polyZ[i];
      const bx = polyX[next];
      const bz = polyZ[next];
      const ex = bx - ax;
      const ez = bz - az;
      const len = Math.hypot(ex, ez) || 1;
      const px = (-ez / len) * 0.01;
      const pz = (ex / len) * 0.01;
      const rb = i * 18;
      rimArr[rb] = ax + px;
      rimArr[rb + 1] = ryPos;
      rimArr[rb + 2] = az + pz;
      rimArr[rb + 3] = ax - px;
      rimArr[rb + 4] = ryPos;
      rimArr[rb + 5] = az - pz;
      rimArr[rb + 6] = bx + px;
      rimArr[rb + 7] = ryPos;
      rimArr[rb + 8] = bz + pz;

      rimArr[rb + 9] = bx + px;
      rimArr[rb + 10] = ryPos;
      rimArr[rb + 11] = bz + pz;
      rimArr[rb + 12] = ax - px;
      rimArr[rb + 13] = ryPos;
      rimArr[rb + 14] = az - pz;
      rimArr[rb + 15] = bx - px;
      rimArr[rb + 16] = ryPos;
      rimArr[rb + 17] = bz - pz;
    }
    this.conePosAttr.needsUpdate = true;
    this.coneRimPosAttr.needsUpdate = true;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.root, this.pagerBeacon, this.coneMesh, this.coneRimMesh);
    this.coneMesh.geometry.dispose();
    this.coneMat.dispose();
    this.coneRimMesh.geometry.dispose();
    this.coneRimMat.dispose();
    this.pagerBeacon.geometry.dispose();
    this.pagerBeaconMat.dispose();
    this.pagerSymbolMat.dispose();
  }
}

let pagerSymbolTexCache: THREE.CanvasTexture | null = null;

function getPagerSymbolTexture(): THREE.CanvasTexture {
  if (pagerSymbolTexCache) return pagerSymbolTexCache;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = 'rgba(14, 18, 26, 0.88)';
  ctx.beginPath();
  ctx.arc(64, 66, 50, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ff9f1c';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const r of [42, 52]) {
    ctx.beginPath();
    ctx.arc(64, 66, r, Math.PI * 0.82, Math.PI * 1.18);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(64, 66, r, -Math.PI * 0.18, Math.PI * 0.18);
    ctx.stroke();
  }

  ctx.fillStyle = '#334155';
  ctx.fillRect(43, 30, 7, 18);
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(38, 46, 52, 42, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ff9f1c';
  ctx.fillRect(45, 53, 38, 17);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 11px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAGER', 64, 62);

  ctx.fillStyle = '#f8fafc';
  for (const bx of [52, 64, 76]) {
    ctx.beginPath();
    ctx.arc(bx, 79, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  pagerSymbolTexCache = tex;
  return tex;
}

export function createGuard(
  g: Guard,
  scene: THREE.Scene,
  hasBadge = false,
  opts?: CreateGuardOptions,
): GuardVisual {
  return new GuardVisual(g, scene, hasBadge, opts);
}

/**
 * First-Person-Darstellung eines über der linken Schulter getragenen bewusstlosen Wachen-Körpers (A40):
 * Kantige Quader- & Keilformen statt Kugeln/Kapseln, flache Lichtkanten.
 */
export class CarriedBodyRig {
  readonly group = new THREE.Group();
  private bobTime = 0;

  constructor(camera: THREE.Camera) {
    const bodyRig = new THREE.Group();
    bodyRig.rotation.set(0.28, 0.32, 0.42);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.44), sharedMat.bodyShirt);
    torso.position.set(-0.04, -0.02, 0.04);

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.28, 0.1), sharedMat.bodyShirt);
    upperArm.position.set(0.11, -0.14, -0.05);
    upperArm.rotation.set(0.32, 0, -0.22);
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.26, 0.09), sharedMat.bodyShirt);
    forearm.position.set(0.15, -0.34, 0.02);
    forearm.rotation.set(-0.18, 0, -0.08);
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.09, 0.045), sharedMat.bodySkin);
    glove.position.set(0.16, -0.47, 0.05);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.15), sharedMat.bodyPants);
    thigh.position.set(-0.06, -0.16, -0.18);
    thigh.rotation.set(-0.72, 0.14, 0.1);
    const boot = new THREE.Mesh(makeWedgeGeometry(0.11, 0.08, 0.22, 0.72, 0), sharedMat.bodyBoots);
    boot.position.set(-0.09, -0.32, -0.3);
    boot.rotation.set(0.55, 0.1, 0);

    const beltStrip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.042), sharedMat.belt);
    beltStrip.position.set(-0.04, -0.06, -0.14);

    bodyRig.add(torso, upperArm, forearm, glove, thigh, boot, beltStrip);
    this.group.add(bodyRig);
    this.group.position.set(-0.35, -0.14, -0.44);
    this.group.visible = false;
    camera.add(this.group);
  }

  sync(active: boolean, moveDelta: number): void {
    this.group.visible = active;
    if (!active) return;
    if (moveDelta > 0.001) this.bobTime += moveDelta * 3.6;
    this.group.position.x = -0.35 + Math.cos(this.bobTime * 0.5) * 0.018;
    this.group.position.y = -0.14 + Math.abs(Math.sin(this.bobTime)) * 0.022;
  }
}
