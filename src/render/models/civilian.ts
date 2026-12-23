import * as THREE from 'three';
import { reachArm } from './gunHold';
import type { Civilian } from '../../core/civilian';
import {
  addHeadAccessory,
  createBlockyFace,
  createBlockyHair,
  createBlockyHumanoid,
  fabricMat,
  flatMat,
  makeBeveledBoxGeometry,
  makeOctaPrismGeometry,
  makeTaperedBoxGeometry,
  makeWedgeGeometry,
  optimizeHumanoidRig,
  type BlockyFaceRig,
  type BlockyHumanoidRig,
  type FaceMood,
} from './humanoid';
import {
  BODY_SHAPES,
  pickCivilianAppearance,
  type CivArchetype,
  type CivilianAppearance,
} from './personVariants';
import { batchStaticGroup } from './staticBatch';

/**
 * Streng kantige Zivilisten mit 10 unterscheidbaren Typen, 5 Körperformen,
 * 6 Hauttönen, 8 Haarfarben, 6 Frisuren & Rollen-Animationen (A54).
 * Gedämpfte, im Halbschatten gut lesbare Stofffarben + 2–3 Farbflächen + 1 Akzent.
 */

interface CivColorTriad {
  torso: number;
  pants: number;
  secondary: number;
  accent: number;
  shoe: number;
}

const ARCHETYPE_PALETTES: Record<CivArchetype, readonly CivColorTriad[]> = {
  businesswoman: [
    { torso: 0x3b4d66, pants: 0x2b3648, secondary: 0xe6e9ef, accent: 0xc26d7a, shoe: 0x21242b },
    { torso: 0x5c3e48, pants: 0x2c303a, secondary: 0xefe9e2, accent: 0xd4a45e, shoe: 0x232024 },
    { torso: 0x3d5c5a, pants: 0x29333a, secondary: 0xe8edf0, accent: 0xc97b5d, shoe: 0x1f2428 },
  ],
  banker: [
    { torso: 0x364358, pants: 0x2b3546, secondary: 0xebeef4, accent: 0x9b3b49, shoe: 0x1d2026 },
    { torso: 0x4b4856, pants: 0x33323d, secondary: 0xe8ecf2, accent: 0x4a82a8, shoe: 0x222024 },
    { torso: 0x57463d, pants: 0x382e29, secondary: 0xf0ebe2, accent: 0xc2934b, shoe: 0x261e1a },
  ],
  pensioner: [
    { torso: 0x7a6855, pants: 0x3f434a, secondary: 0xd9cdb9, accent: 0x59786b, shoe: 0x2d241f },
    { torso: 0x4d626e, pants: 0x48423c, secondary: 0xe3dbd0, accent: 0xa66b4c, shoe: 0x2a231e },
    { torso: 0x6a555e, pants: 0x383d46, secondary: 0xe5dfd8, accent: 0x66806c, shoe: 0x252124 },
  ],
  student: [
    { torso: 0x496d84, pants: 0x323b4a, secondary: 0xc76b4c, accent: 0xd9a84e, shoe: 0x353b45 },
    { torso: 0x587058, pants: 0x343840, secondary: 0xc48f48, accent: 0x65a3c4, shoe: 0x2e333c },
    { torso: 0x7a5159, pants: 0x2e3542, secondary: 0x54788c, accent: 0xe0b25c, shoe: 0x303640 },
  ],
  craftsman: [
    { torso: 0xb38a4e, pants: 0x3c526e, secondary: 0x3f5878, accent: 0xd66a38, shoe: 0x332720 },
    { torso: 0x7b8894, pants: 0x394d5c, secondary: 0x465d6e, accent: 0xd8a23e, shoe: 0x2f251e },
    { torso: 0x8c634a, pants: 0x3d4854, secondary: 0x465462, accent: 0xc9553c, shoe: 0x30241d },
  ],
  croupier: [
    { torso: 0xdbe2eb, pants: 0x262c36, secondary: 0x7a303f, accent: 0xd4ad56, shoe: 0x1b1e24 },
    { torso: 0xdde3ec, pants: 0x252b34, secondary: 0x2e5954, accent: 0xcfa74e, shoe: 0x1a1e24 },
    { torso: 0xd8e0ea, pants: 0x282b33, secondary: 0x3b4863, accent: 0xc95f5f, shoe: 0x1d1f24 },
  ],
  restorer: [
    { torso: 0xbeb7a7, pants: 0x424a54, secondary: 0x627c72, accent: 0x57a4c4, shoe: 0x2e3138 },
    { torso: 0xaab4a8, pants: 0x3e454e, secondary: 0x7a5c4e, accent: 0xc9884f, shoe: 0x2b2f36 },
    { torso: 0xc2b9aa, pants: 0x47424a, secondary: 0x4f6d82, accent: 0x5eb3a8, shoe: 0x2d2c33 },
  ],
  tourist: [
    { torso: 0xb88b43, pants: 0x3c4b5c, secondary: 0x426f82, accent: 0xc95944, shoe: 0x3a322c },
    { torso: 0x437c80, pants: 0x524b42, secondary: 0xc49547, accent: 0xd46a4e, shoe: 0x36312d },
    { torso: 0xa8594f, pants: 0x3b4656, secondary: 0x698265, accent: 0xdfb152, shoe: 0x332e2b },
  ],
  eveningGuest: [
    { torso: 0x6e3144, pants: 0x3b222c, secondary: 0xd6c7b4, accent: 0xdcb45c, shoe: 0x23191d },
    { torso: 0x2d374a, pants: 0x242c3b, secondary: 0xeaf0f6, accent: 0xb54454, shoe: 0x1b1e24 },
    { torso: 0x365b5a, pants: 0x263f3f, secondary: 0xdfd8cb, accent: 0xd6b05c, shoe: 0x1d2323 },
  ],
  technician: [
    { torso: 0x4b5f73, pants: 0x3f5062, secondary: 0xd67c35, accent: 0x38bdf8, shoe: 0x262930 },
    { torso: 0x576359, pants: 0x465148, secondary: 0xd8a83c, accent: 0x4ac2e0, shoe: 0x272a2e },
    { torso: 0x54596b, pants: 0x434857, secondary: 0xc8633b, accent: 0x64d2ff, shoe: 0x252830 },
  ],
};

const shared = {
  idCard: flatMat(0x38bdf8, 0.38, 0.12),
  ziptie: flatMat(0xfacc15, 0.45, 0.05, { emissive: 0x423300, emissiveIntensity: 0.3 }),
  metal: flatMat(0xa5b1c2, 0.32, 0.78),
  gold: flatMat(0xdcb458, 0.28, 0.8),
  wood: flatMat(0x6b472b, 0.72, 0.05),
  darkLeather: flatMat(0x282220, 0.65, 0.1),
  whiteCloth: fabricMat(0xe8edf3, 0.78, 0.02, 0.24),
  goggleGlass: new THREE.MeshStandardMaterial({
    color: 0x7fd4f5,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.62,
    flatShading: true,
  }),
  tabletScreen: new THREE.MeshStandardMaterial({
    color: 0x2e8cb8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    flatShading: true,
  }),
};

const sharedGeo = {
  zipTop: new THREE.BoxGeometry(0.14, 0.022, 0.028),
  zipSide: new THREE.BoxGeometry(0.022, 0.085, 0.028),
  zipTail: new THREE.BoxGeometry(0.016, 0.075, 0.012),
  phone: new THREE.BoxGeometry(0.022, 0.085, 0.048),
  coffee: makeOctaPrismGeometry(0.038, 0.03, 0.105),
  briefcase: makeBeveledBoxGeometry(0.085, 0.28, 0.36, 0.01),
  briefHandle: new THREE.BoxGeometry(0.03, 0.04, 0.11),
  handbag: new THREE.BoxGeometry(0.075, 0.2, 0.24),
  handbagStrap: new THREE.BoxGeometry(0.02, 0.09, 0.14),
  caneShaft: makeOctaPrismGeometry(0.014, 0.012, 0.88),
  caneHandle: new THREE.BoxGeometry(0.032, 0.03, 0.11),
  backpackMain: makeBeveledBoxGeometry(0.28, 0.36, 0.15, 0.014),
  backpackPocket: new THREE.BoxGeometry(0.22, 0.17, 0.05),
  backpackStrap: new THREE.BoxGeometry(0.045, 0.34, 0.024),
  beanieCrown: makeBeveledBoxGeometry(0.22, 0.11, 0.24, 0.016),
  beanieCuff: new THREE.BoxGeometry(0.23, 0.05, 0.25),
  hpBand: new THREE.BoxGeometry(0.25, 0.026, 0.045),
  hpCup: new THREE.BoxGeometry(0.038, 0.082, 0.082),
  hardhatCrown: makeBeveledBoxGeometry(0.238, 0.125, 0.255, 0.02),
  hardhatBrim: makeWedgeGeometry(0.21, 0.022, 0.08, 0.45, 0),
  fedoraBrim: new THREE.BoxGeometry(0.29, 0.02, 0.31),
  fedoraCrown: makeBeveledBoxGeometry(0.21, 0.095, 0.225, 0.012),
  toolPouch: new THREE.BoxGeometry(0.065, 0.11, 0.09),
  wrench: new THREE.BoxGeometry(0.018, 0.15, 0.026),
  bowtie: new THREE.BoxGeometry(0.088, 0.034, 0.022),
  trayPlate: makeOctaPrismGeometry(0.18, 0.16, 0.018),
  trayGlass: makeOctaPrismGeometry(0.028, 0.018, 0.085),
  cameraBody: new THREE.BoxGeometry(0.11, 0.072, 0.055),
  cameraLens: makeOctaPrismGeometry(0.024, 0.026, 0.042),
  tabletBody: new THREE.BoxGeometry(0.22, 0.155, 0.016),
  tabletFace: new THREE.BoxGeometry(0.19, 0.125, 0.006),
  button: new THREE.BoxGeometry(0.022, 0.022, 0.014),
  bindFloorRing: new THREE.RingGeometry(0.28, 0.35, 8),
  indicator: new THREE.OctahedronGeometry(0.062, 0),
};

export type CivIdleRole = 'phone' | 'typing' | 'coffee' | 'chat' | 'wait' | 'cane' | 'bounce' | 'inspect' | 'tray' | 'photo' | 'tablet';

export interface CreateCivilianOptions {
  missionId?: string;
  index?: number;
  usedKeys?: Set<string>;
  overrideArchetype?: CivArchetype;
  overrideAppearance?: CivilianAppearance;
}

const phoneAt = new THREE.Vector3();

export class CivilianVisual {
  readonly root: THREE.Group;
  readonly appearance: CivilianAppearance;
  private readonly body: BlockyHumanoidRig;
  private readonly face: BlockyFaceRig;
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
  private readonly ziptieGroup = new THREE.Group();
  private readonly bindFloorRing: THREE.Mesh;
  private readonly rightHandProp: THREE.Object3D | null = null;
  /** Tasche oder Koffer: wird bei Panik fallen gelassen. */
  private readonly carryProp: THREE.Object3D | null = null;
  private readonly leftHandProp: THREE.Object3D | null = null;
  private readonly idleRole: CivIdleRole;
  private readonly idlePhaseOffset: number;

  private readonly indicator: THREE.Mesh;
  private readonly indicatorMat: THREE.MeshBasicMaterial;

  private lastX: number;
  private lastZ: number;
  private walkPhase = 0;
  private downT = 0;
  private flinchTimer = 0;
  private gaze = 0;
  private lastMs = performance.now();

  constructor(civ: Civilian, scene: THREE.Scene, opts: CreateCivilianOptions = {}) {
    this.lastX = civ.pos.x;
    this.lastZ = civ.pos.z;

    const idx = opts.index ?? 0;
    const missionId = opts.missionId ?? 'm01-lindenhof';
    this.appearance =
      opts.overrideAppearance ??
      pickCivilianAppearance(missionId, civ.id, idx, opts.usedKeys, opts.overrideArchetype);

    const app = this.appearance;
    const shape = BODY_SHAPES[app.bodyShape];
    const palList = ARCHETYPE_PALETTES[app.archetype];
    const pal = palList[app.paletteIndex % palList.length];

    const coatLen =
      app.archetype === 'restorer'
        ? 0.24
        : app.archetype === 'pensioner'
          ? 0.1
          : app.archetype === 'tourist'
            ? 0.12
            : 0;

    this.body = createBlockyHumanoid({
      torsoColor: pal.torso,
      pantsColor: pal.pants,
      skinColor: app.skinColor,
      shoeColor: pal.shoe,
      widthFactor: shape.widthFactor,
      depthFactor: shape.depthFactor,
      heightFactor: shape.heightFactor,
      coatLength: coatLen,
      roughness: 0.8,
      metalness: 0.05,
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

    const wf = this.body.widthFactor;
    const df = this.body.depthFactor;
    const secMat = fabricMat(pal.secondary, 0.78, 0.04);
    const accMat = fabricMat(pal.accent, 0.68, 0.08);
    const hairMat = flatMat(app.hairColor, 0.88, 0.02);

    // Wer an Kasse, Schalter oder Empfang arbeitet, bedient das Gerät vor sich
    const atDesk = civ.waypoints.length === 0 && /kass|schalt|rezep|sachb|operator/i.test(civ.id);
    this.idlePhaseOffset = ((idx * 47 + civ.id.charCodeAt(0) * 19 + civ.id.charCodeAt(civ.id.length - 1) * 7) % 120) / 10;
    const frontZ = 0.118 * df;
    const backZ = -0.118 * df;

    // ── Archetyp-spezifische Kleidung, Layer, Kragen, Knöpfe, Gürtel & Requisiten ─
    if (app.archetype === 'businesswoman') {
      this.idleRole = app.variantSubIndex === 0 ? 'phone' : 'wait';
      // Heller Bluseneinsatz + Revers + 2 Knöpfe
      const blouse = new THREE.Mesh(new THREE.BoxGeometry(0.11 * wf, 0.28, 0.02), secMat);
      blouse.position.set(0, 0.4, frontZ);
      const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.024), accMat);
      collarL.position.set(-0.075 * wf, 0.45, frontZ + 0.004);
      collarL.rotation.z = 0.2;
      const collarR = collarL.clone();
      collarR.position.x = 0.075 * wf;
      collarR.rotation.z = -0.2;
      const skirt = new THREE.Mesh(
        makeTaperedBoxGeometry(0.39 * wf, 0.355 * wf, 0.36, 0.245 * df, 0.22 * df),
        this.body.materials.pants,
      );
      skirt.position.set(0, -0.14, 0);
      skirt.castShadow = true;
      this.body.pelvis.add(skirt);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.37 * wf, 0.042, 0.225 * df), shared.darkLeather);
      belt.position.set(0, 0.05, 0);
      this.upper.add(blouse, collarL, collarR, belt);
      // Akzent-Tasche an rechter Hand
      const bag = new THREE.Group();
      const body = new THREE.Mesh(sharedGeo.handbag, accMat);
      body.castShadow = true;
      const strap = new THREE.Mesh(sharedGeo.handbagStrap, shared.darkLeather);
      strap.position.y = 0.12;
      bag.add(body, strap);
      bag.position.set(0.02, -0.16, 0.02);
      if (!atDesk) this.body.rightHand.add(bag);
      this.carryProp = bag;
      if (this.idleRole === 'phone') {
        const ph = new THREE.Mesh(sharedGeo.phone, shared.tabletScreen);
        ph.position.set(0, -0.34, 0.03);
        this.leftElbow.add(ph);
        this.leftHandProp = ph;
      }
    } else if (app.archetype === 'banker') {
      this.idleRole = 'phone';
      const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.115 * wf, 0.26, 0.02), secMat);
      shirt.position.set(0, 0.41, frontZ);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.24, 0.022), accMat);
      tie.position.set(0, 0.37, frontZ + 0.008);
      const badge = new THREE.Mesh(sharedGeo.button, shared.idCard);
      badge.position.set(0.1 * wf, 0.3, frontZ + 0.008);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.37 * wf, 0.04, 0.225 * df), shared.darkLeather);
      belt.position.set(0, 0.02, 0);
      this.upper.add(shirt, tie, badge, belt);
      // Aktenkoffer rechts
      const koffer = new THREE.Group();
      const caseBox = new THREE.Mesh(sharedGeo.briefcase, shared.darkLeather);
      caseBox.castShadow = true;
      const handle = new THREE.Mesh(sharedGeo.briefHandle, shared.metal);
      handle.position.y = 0.15;
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.06), shared.gold);
      clasp.position.y = 0.06;
      koffer.add(caseBox, handle, clasp);
      koffer.position.set(0.03, -0.19, 0);
      if (!atDesk) this.body.rightHand.add(koffer);
      this.carryProp = koffer;
      // Smartphone links (wird beim Telefonieren hochgehalten)
      const phone = new THREE.Mesh(sharedGeo.phone, shared.tabletScreen);
      phone.position.set(0, -0.34, 0.03);
      this.leftElbow.add(phone);
      this.leftHandProp = phone;
    } else if (app.archetype === 'pensioner') {
      this.idleRole = 'cane';
      // Strickjacke-Schalkragen + große Knöpfe + Schal-Akzent
      const placket = new THREE.Mesh(new THREE.BoxGeometry(0.09 * wf, 0.48, 0.02), secMat);
      placket.position.set(0, 0.27, frontZ);
      const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.2 * wf, 0.09, 0.23 * df), accMat);
      scarf.position.set(0, 0.54, 0.01);
      for (let b = 0; b < 3; b++) {
        const btn = new THREE.Mesh(sharedGeo.button, shared.wood);
        btn.position.set(0, 0.16 + b * 0.11, frontZ + 0.008);
        this.upper.add(btn);
      }
      this.upper.add(placket, scarf);
      // Hut auf Kopf (Krempe + Krone)
      const hatMat = fabricMat(pal.torso, 0.84, 0.02);
      const brim = new THREE.Mesh(sharedGeo.fedoraBrim, hatMat);
      brim.position.set(0, 0.286, 0.006);
      const crown = new THREE.Mesh(sharedGeo.fedoraCrown, hatMat);
      crown.position.set(0, 0.34, -0.006);
      const hatBand = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.024, 0.23), accMat);
      hatBand.position.set(0, 0.305, -0.006);
      this.headGroup.add(brim, crown, hatBand);
      // Gehstock rechts bis Boden
      const cane = new THREE.Group();
      const shaft = new THREE.Mesh(sharedGeo.caneShaft, shared.wood);
      shaft.position.set(0, -0.44, 0.03);
      shaft.castShadow = true;
      const grip = new THREE.Mesh(sharedGeo.caneHandle, shared.wood);
      grip.position.set(0, -0.01, 0.06);
      cane.add(shaft, grip);
      this.body.rightHand.add(cane);
      this.rightHandProp = cane;
    } else if (app.archetype === 'student') {
      this.idleRole = 'bounce';
      const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.39 * wf, 0.09, 0.24 * df), secMat);
      chestStripe.position.set(0, 0.34, 0);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.24 * wf, 0.13, 0.026), accMat);
      pocket.position.set(0, 0.14, frontZ + 0.004);
      // Rucksack auf dem Rücken
      const pack = new THREE.Mesh(sharedGeo.backpackMain, secMat);
      pack.position.set(0, 0.32, backZ - 0.07);
      pack.castShadow = true;
      const packP = new THREE.Mesh(sharedGeo.backpackPocket, accMat);
      packP.position.set(0, 0.26, backZ - 0.155);
      for (const sx of [-1, 1]) {
        const st = new THREE.Mesh(sharedGeo.backpackStrap, shared.darkLeather);
        st.position.set(sx * 0.11 * wf, 0.34, frontZ - 0.004);
        this.upper.add(st);
      }
      this.upper.add(chestStripe, pocket, pack, packP);
      // Mütze + Kopfhörer auf Kopf
      const beanie = new THREE.Mesh(sharedGeo.beanieCrown, accMat);
      beanie.position.set(0, 0.32, -0.004);
      const cuff = new THREE.Mesh(sharedGeo.beanieCuff, secMat);
      cuff.position.set(0, 0.275, -0.004);
      const hpBand = new THREE.Mesh(sharedGeo.hpBand, shared.metal);
      hpBand.position.set(0, 0.335, 0.01);
      const hpL = new THREE.Mesh(sharedGeo.hpCup, shared.darkLeather);
      hpL.position.set(-0.115, 0.21, 0.01);
      const hpR = hpL.clone();
      hpR.position.x = 0.115;
      this.headGroup.add(beanie, cuff, hpBand, hpL, hpR);
    } else if (app.archetype === 'craftsman') {
      this.idleRole = app.variantSubIndex === 0 ? 'inspect' : 'coffee';
      // Latzhose über Shirt + Träger + Werkzeuggürtel
      const bib = new THREE.Mesh(new THREE.BoxGeometry(0.32 * wf, 0.38, 0.24 * df), secMat);
      bib.position.set(0, 0.22, 0.004);
      for (const sx of [-1, 1]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.28, 0.245 * df), secMat);
        strap.position.set(sx * 0.1 * wf, 0.44, 0);
        const clasp = new THREE.Mesh(sharedGeo.button, shared.gold);
        clasp.position.set(sx * 0.1 * wf, 0.38, frontZ + 0.01);
        this.upper.add(strap, clasp);
      }
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.39 * wf, 0.055, 0.25 * df), shared.darkLeather);
      belt.position.set(0, 0.03, 0);
      const pouchL = new THREE.Mesh(sharedGeo.toolPouch, accMat);
      pouchL.position.set(-0.21 * wf, 0.02, 0.02);
      const wrench = new THREE.Mesh(sharedGeo.wrench, shared.metal);
      wrench.position.set(-0.215 * wf, 0.11, 0.02);
      wrench.rotation.z = 0.18;
      const pouchR = new THREE.Mesh(sharedGeo.toolPouch, shared.darkLeather);
      pouchR.position.set(0.21 * wf, 0.02, 0.01);
      this.upper.add(bib, belt, pouchL, wrench, pouchR);
      if (this.idleRole === 'coffee') {
        const cup = new THREE.Mesh(sharedGeo.coffee, shared.whiteCloth);
        cup.position.set(0, -0.33, 0.035);
        this.rightElbow.add(cup);
        this.rightHandProp = cup;
      }
    } else if (app.archetype === 'croupier') {
      this.idleRole = 'tray';
      // Weste über weißem Hemd + Fliege + Metalltablett mit 2 Gläsern
      const vest = new THREE.Mesh(
        makeTaperedBoxGeometry(0.37 * wf, 0.42 * wf, 0.42, 0.22 * df, 0.246 * df),
        secMat,
      );
      vest.position.y = 0.26;
      const shirtV = new THREE.Mesh(new THREE.BoxGeometry(0.11 * wf, 0.24, 0.024), shared.whiteCloth);
      shirtV.position.set(0, 0.43, frontZ + 0.008);
      const bowtie = new THREE.Mesh(sharedGeo.bowtie, accMat);
      bowtie.position.set(0, 0.54, frontZ + 0.014);
      for (let b = 0; b < 3; b++) {
        const btn = new THREE.Mesh(sharedGeo.button, shared.gold);
        btn.position.set(0, 0.12 + b * 0.09, frontZ + 0.015);
        this.upper.add(btn);
      }
      this.upper.add(vest, shirtV, bowtie);
      // Tablett waagerecht mit 3 Gläsern auf linker Handfläche (idle tray: lsX = -0.42, leX = -1.15 -> -PI/2 -> +PI/2 kompensiert genau!)
      const tray = new THREE.Group();
      const plate = new THREE.Mesh(sharedGeo.trayPlate, shared.metal);
      plate.castShadow = true;
      const g1 = new THREE.Mesh(sharedGeo.trayGlass, accMat);
      g1.position.set(-0.065, 0.05, 0.025);
      const g2 = new THREE.Mesh(sharedGeo.trayGlass, shared.goggleGlass);
      g2.position.set(0.065, 0.05, 0.02);
      const g3 = new THREE.Mesh(sharedGeo.trayGlass, shared.gold);
      g3.position.set(0.0, 0.05, -0.065);
      tray.add(plate, g1, g2, g3);
      tray.position.set(0, -0.32, 0.14);
      tray.rotation.x = Math.PI / 2;
      this.leftElbow.add(tray);
      this.leftHandProp = tray;
    } else if (app.archetype === 'restorer') {
      this.idleRole = 'inspect';
      // Heller Kittel + Schürze/Krageneinsatz + Pinsel in Brusttasche + Schutzbrille
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24 * wf, 0.14, 0.024), secMat);
      collar.position.set(0, 0.48, frontZ + 0.004);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.14 * wf, 0.12, 0.02), secMat);
      pocket.position.set(0.08 * wf, 0.3, frontZ + 0.006);
      const brush1 = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.014), accMat);
      brush1.position.set(0.06 * wf, 0.38, frontZ + 0.01);
      brush1.rotation.z = 0.14;
      const brush2 = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.15, 0.014), shared.wood);
      brush2.position.set(0.095 * wf, 0.38, frontZ + 0.01);
      brush2.rotation.z = -0.1;
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.39 * wf, 0.04, 0.24 * df), secMat);
      belt.position.set(0, 0.1, 0);
      this.upper.add(collar, pocket, brush1, brush2, belt);
      // Schutzbrille klarblau über den Augen
      const gogFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.048, 0.026), shared.darkLeather);
      gogFrame.position.set(0, 0.205, 0.118);
      const gogGlass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.036, 0.03), shared.goggleGlass);
      gogGlass.position.set(0, 0.205, 0.121);
      const gogStrap = new THREE.Mesh(new THREE.BoxGeometry(0.214, 0.022, 0.228), shared.darkLeather);
      gogStrap.position.set(0, 0.205, 0);
      this.headGroup.add(gogStrap, gogFrame, gogGlass);
      // Kleiner Pinsel/Lupe in rechter Hand
      const tool = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.14, 0.018), accMat);
      tool.position.set(0, -0.33, 0.05);
      tool.rotation.x = Math.PI / 3;
      this.rightElbow.add(tool);
      this.rightHandProp = tool;
    } else if (app.archetype === 'tourist') {
      this.idleRole = 'photo';
      // Regenjacken-Kapuze + Diagonal-Kamerariemen + bunte Blende + Kamera
      const hood = new THREE.Mesh(makeWedgeGeometry(0.22, 0.13, 0.16, 0.55, 0), secMat);
      hood.position.set(0, 0.55, backZ - 0.02);
      hood.rotation.x = 0.22;
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.42 * wf, 0.032, 0.24 * df), shared.darkLeather);
      strap.position.set(0, 0.34, 0);
      strap.rotation.z = -0.58;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.38 * wf, 0.045, 0.23 * df), secMat);
      trim.position.set(0, 0.14, 0);
      this.upper.add(hood, strap, trim);
      const camGroup = new THREE.Group();
      const camBox = new THREE.Mesh(sharedGeo.cameraBody, shared.darkLeather);
      camBox.castShadow = true;
      const lens = new THREE.Mesh(sharedGeo.cameraLens, shared.metal);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, -0.004, 0.04);
      const shutter = new THREE.Mesh(sharedGeo.button, accMat);
      shutter.position.set(0.035, 0.04, 0);
      camGroup.add(camBox, lens, shutter);
      camGroup.position.set(0, -0.33, 0.055);
      this.rightElbow.add(camGroup);
      this.rightHandProp = camGroup;
    } else if (app.archetype === 'eveningGuest') {
      this.idleRole = app.variantSubIndex === 0 ? 'wait' : 'chat';
      if (app.variantSubIndex === 0) {
        // Langes elegantes Abendkleid bis Knöchel + goldene Schärpe/Kette
        const gown = new THREE.Mesh(
          makeTaperedBoxGeometry(0.46 * wf, 0.34 * wf, 0.78, 0.29 * df, 0.22 * df),
          this.body.materials.torso,
        );
        gown.position.set(0, -0.32, 0);
        gown.castShadow = true;
        this.body.pelvis.add(gown);
        const sash = new THREE.Mesh(new THREE.BoxGeometry(0.36 * wf, 0.05, 0.23 * df), accMat);
        sash.position.set(0, 0.07, 0);
        const shawl = new THREE.Mesh(new THREE.BoxGeometry(0.46 * wf, 0.1, 0.25 * df), secMat);
        shawl.position.set(0, 0.51, 0);
        const clutch = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.18), accMat);
        clutch.position.set(0.02, -0.08, 0.04);
        this.upper.add(sash, shawl);
        this.body.leftHand.add(clutch);
      } else {
        // Maßgeschneiderter Smoking + Einstecktuch + weiße Brustfront
        const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.12 * wf, 0.28, 0.022), secMat);
        shirtFront.position.set(0, 0.4, frontZ);
        const bowtie = new THREE.Mesh(sharedGeo.bowtie, flatMat(0x16181e, 0.5, 0.1));
        bowtie.position.set(0, 0.535, frontZ + 0.01);
        const pocketSq = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.028, 0.016), accMat);
        pocketSq.position.set(-0.11 * wf, 0.39, frontZ + 0.008);
        const belt = new THREE.Mesh(new THREE.BoxGeometry(0.37 * wf, 0.06, 0.225 * df), accMat);
        belt.position.set(0, 0.04, 0);
        this.upper.add(shirtFront, bowtie, pocketSq, belt);
      }
    } else {
      // technician
      this.idleRole = 'tablet';
      // Overall mit Sicherheitsstreifen + Funkgerät + Bauhelm + Tablet
      const chestHiVis = new THREE.Mesh(new THREE.BoxGeometry(0.41 * wf, 0.055, 0.24 * df), secMat);
      chestHiVis.position.set(0, 0.36, 0);
      const waistBelt = new THREE.Mesh(new THREE.BoxGeometry(0.39 * wf, 0.048, 0.235 * df), shared.darkLeather);
      waistBelt.position.set(0, 0.05, 0);
      const idTag = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.08, 0.016), shared.idCard);
      idTag.position.set(0.1 * wf, 0.43, frontZ + 0.008);
      this.upper.add(chestHiVis, waistBelt, idTag);
      // Gelb-oranger / heller Schutzhelm auf Kopf
      const helmMat = fabricMat(pal.secondary, 0.45, 0.15);
      const crown = new THREE.Mesh(sharedGeo.hardhatCrown, helmMat);
      crown.position.set(0, 0.31, -0.005);
      crown.castShadow = true;
      const brim = new THREE.Mesh(sharedGeo.hardhatBrim, helmMat);
      brim.position.set(0, 0.262, 0.138);
      brim.rotation.x = 0.1;
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, 0.24), accMat);
      crest.position.set(0, 0.365, -0.005);
      this.headGroup.add(crown, brim, crest);
      // Tablet mit leuchtendem Cyan-Display
      const tab = new THREE.Group();
      const body = new THREE.Mesh(sharedGeo.tabletBody, shared.darkLeather);
      const screen = new THREE.Mesh(sharedGeo.tabletFace, shared.tabletScreen);
      screen.position.z = 0.01;
      tab.add(body, screen);
      tab.position.set(0, -0.34, 0.1);
      tab.rotation.x = -Math.PI / 3;
      this.rightElbow.add(tab);
      this.rightHandProp = tab;
    }

    // ── Kantiges Gesicht + 6 Block-Frisuren + Brille/Bart/Kopftuch ───────────
    const seed = app.hairStyle * 131 + idx * 17;
    this.face = createBlockyFace(this.headGroup, this.body.materials.skin, app.hairColor, seed);
    if (app.archetype !== 'technician' && app.archetype !== 'pensioner' && app.archetype !== 'student') {
      createBlockyHair(this.headGroup, this.face.jawPivot, hairMat, seed, app.hairStyle);
    } else if (app.accessory === 'beard') {
      // Auch Mütze/Helm darf unteren Haarkranz zeigen
      const sideH = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.08, 0.06), hairMat);
      sideH.position.set(0, 0.2, -0.098);
      this.headGroup.add(sideH);
    }
    addHeadAccessory(this.headGroup, this.face.jawPivot, hairMat, pal.accent, app.accessory);

    // ── Kantiger Kabelbinder (4-teiliger Rechteck-Ring + Zugband) ────────────
    const cuffTop = new THREE.Mesh(sharedGeo.zipTop, shared.ziptie);
    cuffTop.position.set(0, 0.035, 0);
    const cuffBot = new THREE.Mesh(sharedGeo.zipTop, shared.ziptie);
    cuffBot.position.set(0, -0.035, 0);
    const cuffL = new THREE.Mesh(sharedGeo.zipSide, shared.ziptie);
    cuffL.position.set(-0.06, 0, 0);
    const cuffR = new THREE.Mesh(sharedGeo.zipSide, shared.ziptie);
    cuffR.position.set(0.06, 0, 0);
    const tieTail = new THREE.Mesh(sharedGeo.zipTail, shared.ziptie);
    tieTail.position.set(0, -0.04, 0.035);
    tieTail.rotation.x = 0.45;
    this.ziptieGroup.add(cuffTop, cuffBot, cuffL, cuffR, tieTail);
    this.ziptieGroup.position.set(0, 0.14, -0.2 * df);
    this.ziptieGroup.visible = false;
    this.upper.add(this.ziptieGroup);

    this.bindFloorRing = new THREE.Mesh(
      sharedGeo.bindFloorRing,
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    this.bindFloorRing.rotation.x = -Math.PI / 2;
    this.bindFloorRing.position.y = 0.022;
    this.bindFloorRing.visible = false;
    this.root.add(this.bindFloorRing);

    this.indicatorMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a });
    this.indicator = new THREE.Mesh(sharedGeo.indicator, this.indicatorMat);
    this.indicator.position.y = 2.04 * shape.heightFactor;
    this.indicator.visible = false;
    this.root.add(this.indicator);

    if (atDesk) {
      this.idleRole = 'typing';
      for (const prop of [this.leftHandProp, this.rightHandProp]) prop?.removeFromParent();
    }
    if (this.carryProp) {
      batchStaticGroup(this.carryProp as THREE.Group, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
      this.carryProp.userData.noBatch = true;
    }
    if (this.rightHandProp) {
      batchStaticGroup(this.rightHandProp, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
      this.rightHandProp.userData.noBatch = true;
    }
    if (this.leftHandProp) {
      batchStaticGroup(this.leftHandProp, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
      this.leftHandProp.userData.noBatch = true;
    }
    this.ziptieGroup.userData.noBatch = true;
    optimizeHumanoidRig(this.body);

    scene.add(this.root);
  }

  triggerHitFlinch(): void {
    this.flinchTimer = 0.24;
  }

  /** Winkel vom Blick der Figur zum Betrachter, −π…π. */
  private viewYaw(civ: Civilian, viewer?: { x: number; z: number }): number {
    if (!viewer) return 0;
    let a = Math.atan2(viewer.x - civ.pos.x, viewer.z - civ.pos.z) - this.root.rotation.y;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  /** `viewer`: Augen des Spielers, denen ruhige Leute in der Nähe hin und wieder nachschauen. */
  sync(civ: Civilian, nowMs: number, viewer?: { x: number; y: number; z: number }): void {
    this.root.visible = !civ.gone;
    if (civ.gone) return;

    const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastMs) / 1000));
    this.lastMs = nowMs;
    if (this.flinchTimer > 0) this.flinchTimer = Math.max(0, this.flinchTimer - dt);
    const damp = Math.min(1, dt * 11);

    this.root.position.set(civ.pos.x, civ.pos.y, civ.pos.z);
    this.root.rotation.y = Math.atan2(civ.facing.x, civ.facing.z);

    this.ziptieGroup.visible = civ.state === 'tied';
    this.bindFloorRing.visible = civ.state === 'tied';
    const calmIdle = civ.state === 'idle' || civ.state === 'released';
    const faceMood: FaceMood =
      civ.state === 'down'
        ? 'down'
        : civ.state === 'cowering' || civ.state === 'fleeing'
          ? 'alarmed'
          : civ.state === 'toAlarm'
            ? 'suspicious'
            : 'calm';
    const talking = calmIdle && (this.idleRole === 'phone' || this.idleRole === 'chat');
    this.face.update(dt, nowMs / 1000, faceMood, talking);
    if (this.rightHandProp) this.rightHandProp.visible = calmIdle;
    if (this.carryProp) this.carryProp.visible = calmIdle;
    if (this.leftHandProp) this.leftHandProp.visible = calmIdle;

    if (civ.state === 'down') {
      this.downT = Math.min(1, this.downT + dt / 0.6);
      const ease = this.downT * this.downT;
      this.rig.rotation.x = (-Math.PI / 2) * ease;
      this.rig.position.set(0, 0.14 * ease, 0.5 * ease);
      this.upper.rotation.set(0, 0, 0);
      this.leftHip.rotation.x += (0.1 - this.leftHip.rotation.x) * damp;
      this.leftKnee.rotation.x += (0.15 - this.leftKnee.rotation.x) * damp;
      this.rightHip.rotation.x += (-0.1 - this.rightHip.rotation.x) * damp;
      this.rightKnee.rotation.x += (0.25 - this.rightKnee.rotation.x) * damp;
      this.leftShoulder.rotation.z += (-0.45 - this.leftShoulder.rotation.z) * damp;
      this.rightShoulder.rotation.z += (0.45 - this.rightShoulder.rotation.z) * damp;
      // Arme schlaff am Boden, nicht noch erhoben
      this.leftShoulder.rotation.x += (0.06 - this.leftShoulder.rotation.x) * damp;
      this.rightShoulder.rotation.x += (0.06 - this.rightShoulder.rotation.x) * damp;
      this.leftElbow.rotation.x += (-0.12 - this.leftElbow.rotation.x) * damp;
      this.rightElbow.rotation.x += (-0.1 - this.rightElbow.rotation.x) * damp;
      this.indicator.visible = false;
      return;
    }

    this.downT = 0;
    this.rig.rotation.x += (0 - this.rig.rotation.x) * damp;
    const breath = Math.sin(nowMs / 900) * 0.014;

    if (civ.state === 'cowering' && civ.restless) {
      // Unbewacht: hebt sich halb auf und sieht sich hastig nach allen Seiten um
      const look = Math.sin(nowMs * 0.0052 + this.idlePhaseOffset);
      this.rig.position.y += (-0.24 - this.rig.position.y) * damp * 0.4;
      this.leftHip.rotation.x += (-1.15 - this.leftHip.rotation.x) * damp;
      this.leftKnee.rotation.x += (1.2 - this.leftKnee.rotation.x) * damp;
      this.rightHip.rotation.x += (0.12 - this.rightHip.rotation.x) * damp;
      this.rightKnee.rotation.x += (0.95 - this.rightKnee.rotation.x) * damp;
      this.upper.rotation.x += (0.28 + breath - this.upper.rotation.x) * damp;
      this.headGroup.rotation.set(-0.12, look * 0.85, 0);
      for (const [sh, el, k] of [[this.leftShoulder, this.leftElbow, -1], [this.rightShoulder, this.rightElbow, 1]] as const) {
        sh.rotation.x += (-0.5 - sh.rotation.x) * damp;
        sh.rotation.z += (k * 0.2 - sh.rotation.z) * damp;
        el.rotation.x += (-0.7 - el.rotation.x) * damp;
      }
      this.indicator.visible = true;
      this.indicator.position.y = 1.74;
      this.indicatorMat.color.setHex(Math.sin(nowMs * 0.012) > 0 ? 0xe5341d : 0xfacc15);
      return;
    }
    if (civ.state === 'cowering') {
      const shiverX = Math.sin(nowMs * 0.0377) * 0.01;
      this.rig.position.x += (shiverX - this.rig.position.x) * 0.6;
      this.rig.position.y += (-0.42 - this.rig.position.y) * damp;
      this.rig.position.z += (0 - this.rig.position.z) * damp;
      this.leftHip.rotation.x += (-0.95 - this.leftHip.rotation.x) * damp;
      this.leftKnee.rotation.x += (1.15 - this.leftKnee.rotation.x) * damp;
      this.rightHip.rotation.x += (-0.95 - this.rightHip.rotation.x) * damp;
      this.rightKnee.rotation.x += (1.15 - this.rightKnee.rotation.x) * damp;
      this.upper.rotation.x += (0.18 + breath - this.upper.rotation.x) * damp;
      this.upper.rotation.z += (shiverX * 1.4 - this.upper.rotation.z) * damp;
      if (this.idlePhaseOffset % 2 >= 1) {
        // Kniet und hält die zitternden Hände hoch, Blick zum Spieler
        const shake = Math.sin(nowMs * 0.031 + this.idlePhaseOffset) * 0.03;
        this.rig.position.y += (-0.44 - this.rig.position.y) * damp;
        for (const [hip, knee] of [[this.leftHip, this.leftKnee], [this.rightHip, this.rightKnee]]) {
          hip.rotation.x += (-0.12 - hip.rotation.x) * damp;
          knee.rotation.x += (1.62 - knee.rotation.x) * damp;
        }
        this.upper.rotation.x += (0.04 + breath - this.upper.rotation.x) * damp;
        this.headGroup.rotation.x += (0.06 - this.headGroup.rotation.x) * damp;
        this.headGroup.rotation.y += (this.viewYaw(civ, viewer) * 0.8 - this.headGroup.rotation.y) * damp;
        this.leftShoulder.rotation.x += (-1.75 + shake - this.leftShoulder.rotation.x) * damp;
        this.leftShoulder.rotation.y += (0 - this.leftShoulder.rotation.y) * damp;
        this.leftShoulder.rotation.z += (-0.42 - this.leftShoulder.rotation.z) * damp;
        this.leftElbow.rotation.x += (-1.05 - this.leftElbow.rotation.x) * damp;
        this.rightShoulder.rotation.x += (-1.75 - shake - this.rightShoulder.rotation.x) * damp;
        this.rightShoulder.rotation.y += (0 - this.rightShoulder.rotation.y) * damp;
        this.rightShoulder.rotation.z += (0.42 - this.rightShoulder.rotation.z) * damp;
        this.rightElbow.rotation.x += (-1.05 - this.rightElbow.rotation.x) * damp;
        this.indicator.visible = true;
        this.indicator.position.y = 1.62;
        this.indicatorMat.color.setHex(0xfacc15);
        this.indicator.rotation.y = nowMs * 0.003;
        return;
      }
      this.headGroup.rotation.set(0.12, Math.sin(nowMs / 450) * 0.14, 0);
      this.leftShoulder.rotation.x += (-2.25 - this.leftShoulder.rotation.x) * damp;
      this.leftShoulder.rotation.y += (0 - this.leftShoulder.rotation.y) * damp;
      this.leftShoulder.rotation.z += (-0.28 - this.leftShoulder.rotation.z) * damp;
      this.leftElbow.rotation.x += (-0.85 - this.leftElbow.rotation.x) * damp;
      this.rightShoulder.rotation.x += (-2.25 - this.rightShoulder.rotation.x) * damp;
      this.rightShoulder.rotation.y += (0 - this.rightShoulder.rotation.y) * damp;
      this.rightShoulder.rotation.z += (0.28 - this.rightShoulder.rotation.z) * damp;
      this.rightElbow.rotation.x += (-0.85 - this.rightElbow.rotation.x) * damp;
      this.indicator.visible = true;
      this.indicator.position.y = 1.56;
      this.indicatorMat.color.setHex(0xfacc15);
      this.indicator.rotation.y = nowMs * 0.003;
      return;
    }

    if (civ.state === 'tied') {
      this.rig.position.x += (0 - this.rig.position.x) * damp;
      this.rig.position.y += (-0.48 - this.rig.position.y) * damp;
      this.rig.position.z += (0.04 - this.rig.position.z) * damp;
      this.leftHip.rotation.x += (-0.42 - this.leftHip.rotation.x) * damp;
      this.leftHip.rotation.z += (-0.08 - this.leftHip.rotation.z) * damp;
      this.leftKnee.rotation.x += (1.92 - this.leftKnee.rotation.x) * damp;
      this.rightHip.rotation.x += (-0.42 - this.rightHip.rotation.x) * damp;
      this.rightHip.rotation.z += (0.08 - this.rightHip.rotation.z) * damp;
      this.rightKnee.rotation.x += (1.92 - this.rightKnee.rotation.x) * damp;
      this.upper.rotation.x += (0.14 + breath - this.upper.rotation.x) * damp;
      this.upper.rotation.z += (0 - this.upper.rotation.z) * damp;
      this.headGroup.rotation.set(0.32, Math.sin(nowMs / 1600) * 0.08, 0);
      this.leftShoulder.rotation.x += (0.48 - this.leftShoulder.rotation.x) * damp;
      this.leftShoulder.rotation.y += (-0.34 - this.leftShoulder.rotation.y) * damp;
      this.leftShoulder.rotation.z += (-0.18 - this.leftShoulder.rotation.z) * damp;
      this.leftElbow.rotation.x += (-0.58 - this.leftElbow.rotation.x) * damp;
      this.rightShoulder.rotation.x += (0.48 - this.rightShoulder.rotation.x) * damp;
      this.rightShoulder.rotation.y += (0.34 - this.rightShoulder.rotation.y) * damp;
      this.rightShoulder.rotation.z += (0.18 - this.rightShoulder.rotation.z) * damp;
      this.rightElbow.rotation.x += (-0.58 - this.rightElbow.rotation.x) * damp;
      this.indicator.visible = true;
      this.indicator.position.y = 1.42;
      this.indicator.scale.setScalar(1.0);
      this.indicatorMat.color.setHex(0x38bdf8);
      this.indicator.rotation.y = nowMs * 0.002;
      return;
    }

    const moved = Math.hypot(civ.pos.x - this.lastX, civ.pos.z - this.lastZ);
    this.lastX = civ.pos.x;
    this.lastZ = civ.pos.z;
    const speedNorm = Math.min(1, moved * 36);
    const running = civ.state === 'toAlarm' || civ.state === 'fleeing';
    if (moved > 0.0008) this.walkPhase += moved * (running ? 6.2 : 4.2);
    else this.walkPhase *= 0.85;

    const swing = Math.sin(this.walkPhase) * speedNorm * (running ? 0.65 : 0.38);
    this.rig.position.x += (0 - this.rig.position.x) * damp;
    this.rig.position.y += (Math.abs(Math.sin(this.walkPhase)) * speedNorm * 0.028 + breath * 0.4 - this.rig.position.y) * damp;
    this.rig.position.z += (0 - this.rig.position.z) * damp;
    this.leftHip.rotation.x += (swing - this.leftHip.rotation.x) * damp;
    this.leftHip.rotation.z += (0 - this.leftHip.rotation.z) * damp;
    this.leftKnee.rotation.x += (Math.max(0, -swing * 0.85) - this.leftKnee.rotation.x) * damp;
    this.rightHip.rotation.x += (-swing - this.rightHip.rotation.x) * damp;
    this.rightHip.rotation.z += (0 - this.rightHip.rotation.z) * damp;
    this.rightKnee.rotation.x += (Math.max(0, swing * 0.85) - this.rightKnee.rotation.x) * damp;

    let upperX = (running ? 0.2 : 0.02) + breath;
    let upperZ = 0;
    let headX = 0;
    let headY = Math.sin(nowMs / 2100 + this.idlePhaseOffset) * 0.08;
    let lsX = -swing * 0.8;
    let lsY = 0;
    let lsZ = -0.06;
    let leX = -0.16;
    let rsX = swing * 0.8;
    let rsY = 0;
    let rsZ = 0.06;
    let reX = -0.16;

    let standWeightRoll = 0;
    let standKneeShiftL = 0;
    let standKneeShiftR = 0;
    if (moved <= 0.0008 && !running) {
      const t = nowMs / 1000 + this.idlePhaseOffset;
      // Natürliches Gewichtverlagern & Umschauen bei allen stehenden Zivilisten
      const weightWave = Math.sin(t * 0.82);
      standWeightRoll = weightWave * 0.032;
      upperZ = weightWave * 0.03;
      standKneeShiftL = Math.max(0, weightWave) * 0.1;
      standKneeShiftR = Math.max(0, -weightWave) * 0.1;

      if (this.idleRole === 'phone') {
        const talkGesture = Math.sin(t * 2.4) * 0.08;
        if (this.appearance.archetype === 'banker' || this.appearance.archetype === 'businesswoman') {
          lsX = -1.14 + talkGesture * 0.4;
          lsY = 0.26;
          leX = -1.52;
        } else {
          rsX = -1.18 + talkGesture * 0.4;
          rsY = -0.26;
          reX = -1.56;
        }
        headX = Math.sin(t * 2.1) * 0.1;
        headY = -0.08 + Math.sin(t * 0.85) * 0.22;
      } else if (this.idleRole === 'typing') {
        const tapL = Math.max(0, Math.sin(t * 11)) * 0.06;
        const tapR = Math.max(0, Math.sin(t * 9 + 2)) * 0.06;
        lsX = -0.62;
        lsY = 0.16;
        leX = -1.08 + tapL;
        rsX = -0.62;
        rsY = -0.16;
        reX = -1.08 + tapR;
        headX = 0.14 + Math.sin(t * 1.1) * 0.05;
        headY = Math.sin(t * 0.7) * 0.14;
      } else if (this.idleRole === 'coffee') {
        const cyc = t % 4.4;
        const sip = cyc < 1.8 ? Math.sin((cyc / 1.8) * Math.PI) : 0;
        rsX = -0.42 - sip * 0.76;
        rsY = -0.12 - sip * 0.2;
        reX = -0.92 - sip * 0.68;
        lsX = -0.08 + Math.sin(t * 0.9) * 0.08;
        headX = -0.06 * sip;
        headY = Math.sin(t * 0.68) * 0.22 * (1 - sip * 0.7);
      } else if (this.idleRole === 'cane') {
        // Rentner stützt sich leicht auf Gehstock rechts und blickt aufmerksam umher
        upperX = 0.08 + Math.sin(t * 1.1) * 0.025;
        rsX = -0.24;
        reX = -0.12;
        lsX = 0.06 + Math.sin(t * 0.7) * 0.06;
        headX = Math.sin(t * 0.9) * 0.06;
        headY = Math.sin(t * 0.75) * 0.34;
      } else if (this.idleRole === 'bounce') {
        // Studentin wippt mit Musik & schaut sich um
        const beat = Math.sin(t * 5.2);
        upperX = 0.04 + beat * 0.045;
        headX = beat * 0.1;
        headY = Math.sin(t * 0.8) * 0.24;
        lsX = -0.2 + beat * 0.1;
        rsX = -0.2 - beat * 0.1;
      } else if (this.idleRole === 'tray') {
        // Croupier/Kellner hält Tablett waagerecht auf Brust-/Schulterhöhe (-0.42 + -1.15 = -1.57 rad)
        lsX = -0.42;
        leX = -1.15;
        rsX = 0.1 + Math.sin(t * 1.0) * 0.05;
        reX = -0.32;
        headY = Math.sin(t * 0.9) * 0.26;
      } else if (this.idleRole === 'photo') {
        // Touristin hebt Kamera zum Foto machen und schaut dazwischen umher
        const cyc = t % 4.4;
        const snap = cyc < 1.6 ? Math.sin((cyc / 1.6) * Math.PI) : 0;
        rsX = -0.35 - snap * 0.95;
        rsY = -0.1 - snap * 0.18;
        reX = -0.55 - snap * 1.05;
        headX = -0.06 * snap;
        headY = Math.sin(t * 0.65) * 0.32 * (1 - snap * 0.8);
      } else if (this.idleRole === 'tablet' || this.idleRole === 'inspect') {
        // Techniker / Restaurator / Handwerker prüft Tablet/Detail und blickt kurz hoch
        const glance = (t % 5.0) > 3.4 ? Math.sin((((t % 5.0) - 3.4) / 1.6) * Math.PI) : 0;
        rsX = -0.68;
        rsY = -0.18;
        reX = -0.92 + Math.sin(t * 4.5) * 0.045;
        lsX = -0.48;
        leX = -0.75;
        headX = 0.22 * (1 - glance);
        headY = Math.sin(t * 1.3) * 0.18 + glance * 0.22;
      } else if (this.idleRole === 'chat') {
        const gA = Math.sin(t * 3.1) * 0.32;
        const gB = Math.cos(t * 2.6) * 0.28;
        lsX = -0.55 + gA;
        lsY = 0.2;
        leX = -0.9 + gA * 0.5;
        rsX = -0.55 - gB;
        rsY = -0.2;
        reX = -0.9 - gB * 0.5;
        headY = Math.sin(t * 1.4) * 0.24;
      } else {
        // Warten: wechselt zwischen Uhr prüfen und neugierig links/rechts umschauen
        const cyc = t % 4.6;
        const lookWatch = cyc < 1.8 ? Math.sin((cyc / 1.8) * Math.PI) : 0;
        lsX = -0.84 * lookWatch;
        lsY = 0.48 * lookWatch;
        leX = -0.18 - 1.12 * lookWatch;
        headX = 0.3 * lookWatch;
        headY = lookWatch > 0.1 ? -0.24 * lookWatch : Math.sin(t * 0.95) * 0.34;
      }
    }

    // Vorbeigehende ansehen: Kopf folgt dem Spieler, bis er zu weit seitlich ist
    if (calmIdle && viewer) {
      const d = Math.hypot(viewer.x - civ.pos.x, viewer.z - civ.pos.z);
      const yaw = this.viewYaw(civ, viewer);
      const near = d < 5.5 && Math.abs(viewer.y - civ.pos.y - 1.5) < 1.6 && Math.abs(yaw) < 1.45;
      // Nach ein paar Sekunden wird es uninteressant
      this.gaze = near ? this.gaze + dt : Math.max(0, this.gaze - dt * 1.5);
      if (near && this.gaze % 7.5 < 3.6) {
        headY = THREE.MathUtils.clamp(yaw, -1.1, 1.1);
        headX = THREE.MathUtils.clamp(Math.atan2(civ.pos.y + 1.68 - viewer.y, Math.max(0.6, d)), -0.3, 0.4);
      }
    }
    // Schrecksekunde vor dem Lauf zum Alarmknopf: zurückweichen, Hände hoch
    if (civ.state === 'toAlarm' && moved <= 0.0008 && civ.shocked) {
      upperX = -0.16;
      headX = -0.08;
      headY = 0;
      lsX = rsX = -0.95;
      lsZ = -0.35;
      rsZ = 0.35;
      leX = reX = -1.5;
    }

    const flinch = this.flinchTimer > 0 ? -Math.sin((this.flinchTimer / 0.24) * Math.PI) * 0.14 : 0;
    this.rig.rotation.z += (standWeightRoll - this.rig.rotation.z) * damp;
    if (standKneeShiftL > 0 || standKneeShiftR > 0) {
      this.leftKnee.rotation.x += (standKneeShiftL - this.leftKnee.rotation.x) * damp;
      this.rightKnee.rotation.x += (standKneeShiftR - this.rightKnee.rotation.x) * damp;
    }
    this.upper.rotation.x += (upperX + flinch - this.upper.rotation.x) * damp;
    this.upper.rotation.z += (upperZ - this.upper.rotation.z) * damp;
    this.headGroup.rotation.x += (headX - this.headGroup.rotation.x) * damp;
    this.headGroup.rotation.y += (headY - this.headGroup.rotation.y) * damp;
    this.leftShoulder.rotation.x += (lsX - this.leftShoulder.rotation.x) * damp;
    this.leftShoulder.rotation.y += (lsY - this.leftShoulder.rotation.y) * damp;
    this.leftShoulder.rotation.z += (lsZ - this.leftShoulder.rotation.z) * damp;
    this.leftElbow.rotation.x += (leX - this.leftElbow.rotation.x) * damp;
    this.rightShoulder.rotation.x += (rsX - this.rightShoulder.rotation.x) * damp;
    this.rightShoulder.rotation.y += (rsY - this.rightShoulder.rotation.y) * damp;
    this.rightShoulder.rotation.z += (rsZ - this.rightShoulder.rotation.z) * damp;
    this.rightElbow.rotation.x += (reX - this.rightElbow.rotation.x) * damp;

    // Telefon wirklich ans Ohr halten
    if (this.idleRole === 'phone' && calmIdle && this.leftHandProp) {
      const s = this.appearance.archetype === 'banker' || this.appearance.archetype === 'businesswoman' ? -1 : 1;
      const [shoulder, elbow] = s < 0 ? [this.leftShoulder, this.leftElbow] : [this.rightShoulder, this.rightElbow];
      reachArm(shoulder, elbow, phoneAt.set(s * 0.15, 0.7 + Math.sin(nowMs / 700) * 0.006, 0.06));
    }

    if (civ.state === 'toAlarm') {
      this.indicator.visible = true;
      this.indicator.position.y = 2.04 * BODY_SHAPES[this.appearance.bodyShape].heightFactor;
      this.indicatorMat.color.setHex(Math.sin(nowMs / 100) > 0 ? 0xff4d4f : 0xff9f1c);
      this.indicator.scale.setScalar(1.3);
      this.indicator.rotation.y = nowMs * 0.006;
    } else {
      this.indicator.visible = false;
      this.indicator.scale.setScalar(1);
    }
  }
}

export function createCivilian(
  civ: Civilian,
  scene: THREE.Scene,
  opts?: CreateCivilianOptions,
): CivilianVisual {
  return new CivilianVisual(civ, scene, opts);
}
