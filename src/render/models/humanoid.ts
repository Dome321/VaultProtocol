import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { boxModel, type BoxPart } from './boxModel';
import { batchStaticGroup } from './staticBatch';

/**
 * Gemeinsame, streng kantige Figuren-Basis (A40) gemäß `docs/grafik_konzept.md` §3:
 * - Ausschließlich Quader, Kegelstumpf-/Trapez-Quader, Keile (ExtrudeGeometry) und 8-Eck-Prismen.
 * - Keine SphereGeometry, CapsuleGeometry oder TorusGeometry.
 * - `flatShading: true` auf allen Figurenmaterialien für harte Lichtkanten.
 * - Volle Gelenkhierarchie für Animationen (A41).
 */

export interface BlockyHumanoidOptions {
  torsoColor: number;
  pantsColor: number;
  skinColor?: number;
  shoeColor?: number;
  shirtColor?: number;
  gloveColor?: number;
  /** Optionale Skalierung (Standard 1.0 = 1.80 m Figur) */
  scale?: number;
  /** Breiten-Faktor (Standard 1.0; z.B. 0.88 schlank, 1.15 kräftig) */
  widthFactor?: number;
  /** Tiefen-Faktor (Standard 1.0; z.B. 0.90 schlank, 1.20 kräftig) */
  depthFactor?: number;
  /** Höhen-Faktor (Standard 1.0; z.B. 0.92 klein, 1.07 groß — Füße bleiben auf y = 0) */
  heightFactor?: number;
  /** Längere Rumpf-/Mantel-Optik (z.B. Zivilisten-Mantel) */
  coatLength?: number;
  /** Schulter-Überhang je Seite (z.B. 0.03 für Wache/Polizei mit Schulterklappen) */
  shoulderPadExtra?: number;
  /** Taktische Weste über dem Rumpf (+2 cm) */
  vestColor?: number;
  /** Sturmhaube statt offenem Kopf (Mara / Operatives) */
  balaclavaColor?: number;
  /** Schmalerer Damen-/Komplizin-Schnitt (Legacy-Fallback für widthFactor/depthFactor) */
  slimFactor?: number;
  /** Sichtbares Polygon-Offset auf Accessoires gegen Z-Fighting */
  roughness?: number;
  metalness?: number;
}

export interface BlockyHumanoidRig {
  root: THREE.Group;
  rig: THREE.Group;
  widthFactor: number;
  depthFactor: number;
  heightFactor: number;
  pelvis: THREE.Group;
  upperBody: THREE.Group;
  torsoMesh: THREE.Mesh;
  vestMesh?: THREE.Mesh;
  shoulderBlock: THREE.Mesh;
  headGroup: THREE.Group;
  neckMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftThigh: THREE.Mesh;
  leftShin: THREE.Mesh;
  leftShoe: THREE.Mesh;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightThigh: THREE.Mesh;
  rightShin: THREE.Mesh;
  rightShoe: THREE.Mesh;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftUpperArm: THREE.Mesh;
  leftForearm: THREE.Mesh;
  leftHand: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightUpperArm: THREE.Mesh;
  rightForearm: THREE.Mesh;
  rightHand: THREE.Group;
  materials: {
    torso: THREE.MeshStandardMaterial;
    pants: THREE.MeshStandardMaterial;
    skin: THREE.MeshStandardMaterial;
    shoe: THREE.MeshStandardMaterial;
    glove: THREE.MeshStandardMaterial;
    vest?: THREE.MeshStandardMaterial;
  };
}

export function flatMat(
  color: number,
  roughness = 0.72,
  metalness = 0.06,
  extra?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: true,
    ...extra,
  });
}

/**
 * Stoff-/Uniform-Material mit dezentem Fresnel-Rim-Light (A54 / #70/#72),
 * damit Kleidung und Konturen im Halbschatten sauber lesbar bleiben ohne extra Echtzeit-Lichter.
 */
export function fabricMat(
  color: number,
  roughness = 0.76,
  metalness = 0.05,
  rimBoost = 0.34,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: true,
  });
  mat.customProgramCacheKey = () => `fabric_rim_${rimBoost.toFixed(2)}`;
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_begin>',
      `#include <lights_fragment_begin>
      {
        float fRim = pow(clamp(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.2);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * (0.11 + fRim * ${rimBoost.toFixed(3)});
      }`,
    );
  };
  return mat;
}

/**
 * Erzeugt einen kantigen Keil oder Quader mit angeschrägter Vorder-/Oberseite über ExtrudeGeometry.
 */
export function makeWedgeGeometry(
  width: number,
  height: number,
  depth: number,
  topDepthFactor = 0.75,
  bevelSize = 0,
): THREE.BufferGeometry {
  const halfD = depth / 2;
  const frontTopZ = -halfD + depth * topDepthFactor;
  const shape = new THREE.Shape();
    // 2D in (z, y) -> später um Y drehen, sodass Breite entlang X liegt
  shape.moveTo(-halfD, -height / 2);
  shape.lineTo(halfD, -height / 2);
  shape.lineTo(frontTopZ, height / 2);
  shape.lineTo(-halfD, height / 2);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 1,
    steps: 1,
  });
  // Extrude geht entlang +Z; um Y auf +X rotieren (+X -> +Z, vorne bleibt +Z) und zentrieren
  geom.rotateY(-Math.PI / 2);
  geom.translate(width / 2, 0, 0);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Quader mit 2 cm (bzw. konfigurierbarer) Fase für markante Köpfe und Helme.
 */
export function makeBeveledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  bevel = 0.02,
): THREE.BufferGeometry {
  const innerW = Math.max(0.01, width - bevel * 2);
  const innerH = Math.max(0.01, height - bevel * 2);
  const innerD = Math.max(0.01, depth - bevel * 2);
  const shape = new THREE.Shape();
  shape.moveTo(-innerW / 2, -innerH / 2);
  shape.lineTo(innerW / 2, -innerH / 2);
  shape.lineTo(innerW / 2, innerH / 2);
  shape.lineTo(-innerW / 2, innerH / 2);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: innerD,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    steps: 1,
  });
  geom.translate(0, 0, -innerD / 2);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Trapez-Quader (z.B. Rumpf oben 15 % breiter, Unterschenkel unten 10 % schmaler).
 */
export function makeTaperedBoxGeometry(
  bottomW: number,
  topW: number,
  height: number,
  bottomD: number,
  topD: number,
): THREE.BufferGeometry {
  const geom = new THREE.BoxGeometry(1, height, 1);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const isTop = y > 0;
    const sx = isTop ? topW : bottomW;
    const sz = isTop ? topD : bottomD;
    pos.setX(i, pos.getX(i) * sx);
    pos.setZ(i, pos.getZ(i) * sz);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * 8-Eck-Prisma (statt rundem Zylinder) für Hals, Mündungen, Taschenlampen oder Becher.
 */
export function makeOctaPrismGeometry(
  radiusTop: number,
  radiusBottom: number,
  height: number,
): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 8, 1);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Kantiger Schuh: Quader, vorne 3 cm angeschrägt (Schuhspitze in +Z).
 */
function makeShoeGeometry(): THREE.BufferGeometry {
  // Breite 0.11, Höhe 0.08, Tiefe 0.27. Vorne (z = +0.135) um 0.03 angeschrägt.
  const shape = new THREE.Shape();
  shape.moveTo(-0.135, -0.04); // Ferse unten
  shape.lineTo(0.135, -0.04); // Spitze unten
  shape.lineTo(0.105, 0.04); // Spitze oben (-3 cm Fase)
  shape.lineTo(-0.135, 0.04); // Ferse oben
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.11,
    bevelEnabled: false,
    steps: 1,
  });
  // Shape war (z, y), nach rotateY(PI/2): altes X -> -Z! Deswegen -PI/2, dann altes X -> +Z.
  geom.rotateY(-Math.PI / 2);
  geom.translate(0.11 / 2, 0, 0);
  geom.computeVertexNormals();
  return geom;
}

interface SharedHumanoidGeo {
  thigh: THREE.BufferGeometry;
  shin: THREE.BufferGeometry;
  shoe: THREE.BufferGeometry;
  pelvis: THREE.BufferGeometry;
  torso: THREE.BufferGeometry;
  vest?: THREE.BufferGeometry;
  shoulderBlock: THREE.BufferGeometry;
  neck: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  upperArm: THREE.BufferGeometry;
  forearm: THREE.BufferGeometry;
}

/** Kopf: Quader mit Fase, zum Kinn hin schmaler, Hinterkopf etwas höher als die Stirn. */
function makeHeadGeometry(): THREE.BufferGeometry {
  const g = makeBeveledBoxGeometry(0.2, 0.24, 0.22, 0.02);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const low = THREE.MathUtils.clamp((0.12 - p.getY(i)) / 0.24, 0, 1);
    p.setX(i, p.getX(i) * (1 - 0.17 * low));
    if (p.getZ(i) < 0) p.setZ(i, p.getZ(i) * (1 - 0.16 * low));
  }
  g.computeVertexNormals();
  return g;
}

function makeEarGeometry(): THREE.BufferGeometry {
  const parts = [-1, 1].map((s) => {
    const g = new THREE.BoxGeometry(0.016, 0.05, 0.034);
    g.rotateY(s * 0.25);
    g.translate(s * 0.097, 0.186, -0.004);
    return g;
  });
  return mergeGeometries(parts, false)!;
}

/** Schultergürtel: flacher Block, der zum Hals hin schräg ansteigt. */
function makeYokeGeometry(w: number, d: number): THREE.BufferGeometry {
  const low = new THREE.BoxGeometry(w - 0.012, 0.07, d);
  low.translate(0, -0.005, 0);
  const slope = makeTaperedBoxGeometry(w - 0.012, 0.18, 0.04, d, 0.16);
  slope.translate(0, 0.05, 0);
  return mergeGeometries([low, slope], false)!;
}

/** Glied mit 8-Eck-Gelenk um die Querachse. `up` = Abstand der Gliedmitte unter dem Gelenk. */
function withJoint(limb: THREE.BufferGeometry, width: number, radius: number, up: number, dy: number): THREE.BufferGeometry {
  const j = new THREE.CylinderGeometry(radius, radius, width, 8, 1);
  j.rotateY(Math.PI / 8);
  j.rotateZ(Math.PI / 2);
  j.translate(0, up, 0);
  limb.translate(0, dy, 0);
  const g = mergeGeometries([limb, j], false)!;
  g.computeVertexNormals();
  return g;
}

/** Hand: Handteller, vier leicht gekrümmte Finger mit Fugen, Daumen. Handgelenk oben bei y = 0, Handfläche zum Körper. */
function makeHandGeometry(side: 1 | -1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, rz = 0, rx = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateX(rx);
    g.rotateZ(rz);
    g.translate(x, y, z);
    parts.push(g);
  };
  const inward = -side;
  box(0.05, 0.03, 0.056, 0, -0.004, 0);
  box(0.034, 0.062, 0.08, 0, -0.045, 0);
  [0.0305, 0.0102, -0.0102, -0.0305].forEach((z, i) => {
    const len = [0.03, 0.034, 0.032, 0.025][i];
    box(0.026, len, 0.0178, inward * 0.003, -0.074 - len / 2, z, inward * 0.18);
    box(0.022, len * 0.85, 0.0165, inward * 0.013, -0.072 - len * 1.38, z, inward * 0.55);
  });
  box(0.024, 0.046, 0.024, inward * 0.016, -0.042, 0.042, inward * 0.3, -0.45);
  return mergeGeometries(parts, false)!;
}

const humanoidGeoCache = new Map<string, SharedHumanoidGeo>();
let shoeGeoCache: THREE.BufferGeometry | null = null;
let neckGeoCache: THREE.BufferGeometry | null = null;
let headGeoCache: THREE.BufferGeometry | null = null;
const handGeoCache = new Map<number, THREE.BufferGeometry>();
let earGeoCache: THREE.BufferGeometry | null = null;
let eyeSlitGeoCache: THREE.BufferGeometry | null = null;
let skinStripGeoCache: THREE.BufferGeometry | null = null;

function getSharedHumanoidGeos(
  wf: number,
  df: number,
  coatLen: number,
  padExtra: number,
  hasVest: boolean,
): SharedHumanoidGeo {
  const key = `${wf.toFixed(2)}|${df.toFixed(2)}|${coatLen.toFixed(2)}|${padExtra.toFixed(2)}|${hasVest ? 1 : 0}`;
  const hit = humanoidGeoCache.get(key);
  if (hit) return hit;

  if (!shoeGeoCache) shoeGeoCache = makeShoeGeometry();
  if (!neckGeoCache) neckGeoCache = makeOctaPrismGeometry(0.06, 0.078, 0.11);
  if (!headGeoCache) headGeoCache = makeHeadGeometry();

  const torsoH = 0.52 + coatLen;
  const torsoBottomW = 0.36 * wf;
  const torsoTopW = 0.415 * wf;
  const legW = Math.min(1.12, Math.max(0.88, wf));
  const legD = Math.min(1.14, Math.max(0.88, df));
  const armW = Math.min(1.12, Math.max(0.88, wf));
  const armD = Math.min(1.14, Math.max(0.88, df));

  const built: SharedHumanoidGeo = {
    thigh: makeTaperedBoxGeometry(0.142 * legW, 0.155 * legW, 0.42, 0.15 * legD, 0.165 * legD),
    shin: withJoint(makeTaperedBoxGeometry(0.108 * legW, 0.12 * legW, 0.4, 0.117 * legD, 0.13 * legD), 0.126 * legW, 0.069 * legD, 0.2, 0),
    shoe: shoeGeoCache,
    pelvis: new THREE.BoxGeometry(0.34 * wf, 0.16, 0.2 * df),
    torso: makeTaperedBoxGeometry(torsoBottomW, torsoTopW, torsoH, 0.2 * df, 0.23 * df),
    vest: hasVest
      ? makeTaperedBoxGeometry(torsoBottomW + 0.024, torsoTopW + 0.024, 0.42, 0.224 * df, 0.252 * df)
      : undefined,
    shoulderBlock: makeYokeGeometry(0.5 * wf + padExtra * 2, 0.23 * df),
    neck: neckGeoCache,
    head: headGeoCache,
    // Schulter und Ellbogen als 8-Eck um die Drehachse: beim Heben der Arme entsteht keine Lücke und keine Kante
    upperArm: withJoint(makeTaperedBoxGeometry(0.09 * armW, 0.108 * armW, 0.3, 0.1 * armD, 0.114 * armD), 0.112 * armW, 0.062 * armD, 0.14, -0.01),
    forearm: withJoint(makeTaperedBoxGeometry(0.072 * armW, 0.088 * armW, 0.28, 0.08 * armD, 0.098 * armD), 0.09 * armW, 0.051 * armD, 0.14, 0),
  };
  humanoidGeoCache.set(key, built);
  return built;
}

function makeHandGroup(mat: THREE.MeshStandardMaterial, sideSign: 1 | -1): THREE.Group {
  const g = new THREE.Group();
  let geom = handGeoCache.get(sideSign);
  if (!geom) handGeoCache.set(sideSign, (geom = makeHandGeometry(sideSign)));
  const hand = new THREE.Mesh(geom, mat);
  hand.castShadow = true;
  g.add(hand);
  return g;
}

/**
 * Erstellt einen kompletten kantigen Humanoiden nach der Maßtabelle in §3:
 * Ursprung zwischen den Füßen (y = 0), Blickrichtung +Z, Gesamthöhe ~1.92 m mit Kopf-Oberkante,
 * Kopfzentrum y = 1.80, Hüfte y = 0.96, Knie y = 0.50, Schulter y = 1.56.
 */
export function createBlockyHumanoid(opts: BlockyHumanoidOptions): BlockyHumanoidRig {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const scale = opts.scale ?? 1;
  const wf = opts.widthFactor ?? opts.slimFactor ?? 1;
  const df = opts.depthFactor ?? opts.slimFactor ?? 1;
  const hf = opts.heightFactor ?? 1;
  rig.scale.set(scale, scale * hf, scale);

  const rough = opts.roughness ?? 0.72;
  const metal = opts.metalness ?? 0.06;

  const torsoMat = fabricMat(opts.torsoColor, rough, metal);
  const pantsMat = fabricMat(opts.pantsColor, rough + 0.05, metal);
  const skinMat = flatMat(opts.skinColor ?? 0xd8a684, 0.78, 0.02);
  const shoeMat = fabricMat(opts.shoeColor ?? 0x16191f, 0.62, 0.08, 0.18);
  const gloveMat = flatMat(opts.gloveColor ?? (opts.skinColor ?? 0xd8a684), 0.74, 0.04);

  const coatLen = opts.coatLength ?? 0;
  const padExtra = opts.shoulderPadExtra ?? 0;
  const geos = getSharedHumanoidGeos(wf, df, coatLen, padExtra, opts.vestColor !== undefined);

  const hipX = 0.095 * wf;

  const buildLeg = (sideSign: -1 | 1) => {
    // Hüfte oben am Oberschenkel: Oberschenkel Höhe 0.42, Mitte y=0.71 -> oben y=0.92
    const hip = new THREE.Group();
    hip.position.set(sideSign * hipX, 0.92, 0);
    rig.add(hip);

    const thigh = new THREE.Mesh(geos.thigh, pantsMat);
    thigh.position.y = -0.21; // Zentrum y = 0.71
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    hip.add(thigh);

    // Knie oben am Unterschenkel: Unterschenkel Höhe 0.40, Mitte y=0.30 -> oben y=0.50
    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0); // y = 0.50
    hip.add(knee);

    // Unterschenkel: Quader unten 10 % schmaler
    const shin = new THREE.Mesh(geos.shin, pantsMat);
    shin.position.y = -0.2; // Zentrum y = 0.30, Unterkante y = 0.10
    shin.castShadow = true;
    shin.receiveShadow = true;
    knee.add(shin);

    // Schuh: 0.11 x 0.08 x 0.27 bei y = 0.04 (Unterkante exakt y = 0.00!)
    const shoe = new THREE.Mesh(geos.shoe, shoeMat);
    shoe.position.set(0, -0.46, 0.045);
    shoe.castShadow = true;
    shoe.receiveShadow = true;
    knee.add(shoe);

    return { hip, knee, thigh, shin, shoe };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Becken: Zentrum y = 0.96
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.96, 0);
  rig.add(pelvis);

  const pelvisMesh = new THREE.Mesh(geos.pelvis, pantsMat);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  pelvis.add(pelvisMesh);

  // Rumpf-Pivot an Hüfte (unten am Rumpf): Rumpf Höhe 0.52, Zentrum y=1.30 -> unten y=1.04
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 1.04, 0);
  rig.add(upperBody);

  const torsoMesh = new THREE.Mesh(geos.torso, torsoMat);
  torsoMesh.position.y = 0.26 - coatLen * 0.5;
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  upperBody.add(torsoMesh);

  let vestMesh: THREE.Mesh | undefined;
  let vestMat: THREE.MeshStandardMaterial | undefined;
  if (opts.vestColor !== undefined && geos.vest) {
    vestMat = fabricMat(opts.vestColor, 0.65, 0.12);
    vestMesh = new THREE.Mesh(geos.vest, vestMat);
    vestMesh.position.y = 0.3;
    vestMesh.castShadow = true;
    upperBody.add(vestMesh);
  }

  // Schulterblock bei y = 1.58 (schließt lückenlos an Oberarme an)
  const shoulderBlock = new THREE.Mesh(geos.shoulderBlock, torsoMat);
  shoulderBlock.position.set(0, 0.54, 0);
  shoulderBlock.castShadow = true;
  shoulderBlock.receiveShadow = true;
  upperBody.add(shoulderBlock);

  // Hals (8-Eck-Prisma) & Kopf (Quader mit 2cm Fase)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.575, 0.006);
  upperBody.add(headGroup);

  const neckMat = opts.balaclavaColor !== undefined ? fabricMat(opts.balaclavaColor, 0.78, 0.04) : skinMat;
  const neckMesh = new THREE.Mesh(geos.neck, neckMat);
  neckMesh.position.y = 0.035;
  neckMesh.castShadow = true;
  headGroup.add(neckMesh);

  const headMat = opts.balaclavaColor !== undefined ? neckMat : skinMat;
  const headMesh = new THREE.Mesh(geos.head, headMat);
  headMesh.position.y = 0.18; // y = 1.80
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  if (opts.balaclavaColor === undefined) {
    if (!earGeoCache) earGeoCache = makeEarGeometry();
    headGroup.add(new THREE.Mesh(earGeoCache, skinMat));
  }

  if (opts.balaclavaColor !== undefined) {
    if (!eyeSlitGeoCache) eyeSlitGeoCache = new THREE.BoxGeometry(0.14, 0.032, 0.022);
    if (!skinStripGeoCache) skinStripGeoCache = new THREE.BoxGeometry(0.12, 0.016, 0.012);
    const slitMat = flatMat(0x0b0e14, 0.85, 0.05);
    const eyeSlit = new THREE.Mesh(eyeSlitGeoCache, slitMat);
    eyeSlit.position.set(0, 0.2, 0.105);
    headGroup.add(eyeSlit);

    const skinStrip = new THREE.Mesh(skinStripGeoCache, skinMat);
    skinStrip.position.set(0, 0.2, 0.112);
    headGroup.add(skinStrip);
  }

  // Arme: Schulter-Pivot bei y = 1.56 (relativ upperBody 1.04 -> +0.54)
  const buildArm = (sideSign: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideSign * (0.248 * wf + padExtra), 0.54, 0);
    upperBody.add(shoulder);

    const upperArm = new THREE.Mesh(geos.upperArm, torsoMat);
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;
    upperArm.receiveShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.3, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(geos.forearm, torsoMat);
    forearm.position.y = -0.14;
    forearm.castShadow = true;
    forearm.receiveShadow = true;
    elbow.add(forearm);

    const hand = makeHandGroup(gloveMat, sideSign);
    hand.position.set(0, -0.28, 0);
    elbow.add(hand);

    return { shoulder, elbow, upperArm, forearm, hand };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  return {
    root,
    rig,
    widthFactor: wf,
    depthFactor: df,
    heightFactor: hf,
    pelvis,
    upperBody,
    torsoMesh,
    vestMesh,
    shoulderBlock,
    headGroup,
    neckMesh,
    headMesh,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    leftThigh: leftLeg.thigh,
    leftShin: leftLeg.shin,
    leftShoe: leftLeg.shoe,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    rightThigh: rightLeg.thigh,
    rightShin: rightLeg.shin,
    rightShoe: rightLeg.shoe,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    leftUpperArm: leftArm.upperArm,
    leftForearm: leftArm.forearm,
    leftHand: leftArm.hand,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    rightUpperArm: rightArm.upperArm,
    rightForearm: rightArm.forearm,
    rightHand: rightArm.hand,
    materials: {
      torso: torsoMat,
      pants: pantsMat,
      skin: skinMat,
      shoe: shoeMat,
      glove: gloveMat,
      vest: vestMat,
    },
  };
}

export type FaceMood = 'calm' | 'suspicious' | 'alarmed' | 'down';

export interface BlockyFaceRig {
  faceGroup: THREE.Group;
  jawPivot: THREE.Group;
  update(dt: number, nowSec: number, mood: FaceMood, talking: boolean): void;
}

const sharedEyeMat = flatMat(0xffffff, 0.4, 0, { vertexColors: true });
const EYE_COLORS = [0x4a2f1c, 0x2f5a7a, 0x3f5f3a, 0x59626b, 0x33241a];
const eyesGeoCache = new Map<number, THREE.BufferGeometry>();

/** Augen: helles Auge, farbige Iris mit Pupille, dunkler Lidstrich darüber. Ein Netz, damit das Blinzeln alles staucht. */
function getEyesGeo(color: number): THREE.BufferGeometry {
  let g = eyesGeoCache.get(color);
  if (!g) {
    const parts: BoxPart[] = [];
    for (const s of [-1, 1]) {
      const x = s * 0.036;
      parts.push([x, 0, 0.108, 0.034, 0.017, 0.008, 0xd9d3c8], [x, 0, 0.1115, 0.0135, 0.0165, 0.004, EYE_COLORS[color]], [x, 0, 0.1125, 0.006, 0.008, 0.004, 0x0c0d10], [x, 0.0095, 0.1105, 0.038, 0.004, 0.01, 0x2a1e18]);
    }
    eyesGeoCache.set(color, (g = boxModel(parts)));
  }
  return g;
}
const sharedMouthMat = flatMat(0x281816, 0.72, 0.02);
const sharedCavityMat = flatMat(0x150d0e, 0.9, 0.0);

let noseGeoCache: THREE.BufferGeometry | null = null;
function getNosePrismGeo(): THREE.BufferGeometry {
  if (noseGeoCache) return noseGeoCache;
  // 3-seitiges Prisma 2 × 3 × 1,5 cm (B × H × T)
  const s = new THREE.Shape();
  s.moveTo(0, -0.015);
  s.lineTo(0.015, -0.015);
  s.lineTo(0, 0.015);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, steps: 1 });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.01, 0, 0);
  geo.computeVertexNormals();
  noseGeoCache = geo;
  return geo;
}

/**
 * Kantiges Gesicht (+2 mm vor Kopfquader, A50):
 * - Augen 3,5 × 1,2 × 0,6 cm (#14161a), Abstand 3 cm, Blinzeln alle 3–6 s (120 ms auf 10 %)
 * - Brauen 4 × 0,8 cm (Stimmung: misstrauisch innen tiefer, alarmiert hoch)
 * - Nase: 3-seitiges Prisma 2 × 3 × 1,5 cm
 * - Mund 4 × 0,6 cm + beweglicher Kiefer-Quader (0–6° mit 7 Hz bei Funk/Gespräch)
 */
export function createBlockyFace(
  headGroup: THREE.Group,
  skinMat: THREE.MeshStandardMaterial,
  browColor: number,
  seed: number,
): BlockyFaceRig {
  const faceGroup = new THREE.Group();
  const browMat = flatMat(browColor, 0.85, 0.02);

  const eyesMesh = new THREE.Mesh(getEyesGeo(Math.abs(seed) % EYE_COLORS.length), sharedEyeMat);
  eyesMesh.position.set(0, 0.198, 0);

  // Brauen: 4 × 0,8 cm darüber
  const browGeo = new THREE.BoxGeometry(0.044, 0.009, 0.01);
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-0.036, 0.222, 0.111);
  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(0.036, 0.222, 0.111);

  // Nase: 3-seitiges Prisma 2 × 3 × 1,5 cm (+2 mm vor Gesichtsplatte)
  const nose = new THREE.Mesh(getNosePrismGeo(), skinMat);
  nose.position.set(0, 0.172, 0.11);
  nose.scale.set(1.35, 1.5, 1.35);

  // Mund: 4 × 0,6 cm + Oberlippe
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.006, 0.006), sharedMouthMat);
  mouth.position.set(0, 0.136, 0.111);
  // Unterlippe: Hautton, etwas röter und dunkler
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.007, 0.006), flatMat(new THREE.Color(skinMat.color).multiply(new THREE.Color(0.86, 0.62, 0.6)).getHex(), 0.7, 0));
  lip.position.set(0, 0.1285, 0.111);

  // Kiefer als eigener Quader mit Gelenk
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.144, 0.062);
  const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.034, 0.05), skinMat);
  jawMesh.position.set(0, -0.043, 0.031);
  const cavityMesh = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.009, 0.008), sharedCavityMat);
  cavityMesh.position.set(0, -0.012, 0.047);
  jawPivot.add(jawMesh, cavityMesh);

  eyesMesh.userData.noBatch = true;
  leftBrow.userData.noBatch = true;
  rightBrow.userData.noBatch = true;
  jawPivot.userData.noBatch = true;

  faceGroup.add(eyesMesh, leftBrow, rightBrow, nose, mouth, lip, jawPivot);
  headGroup.add(faceGroup);

  const blinkPeriod = 3.0 + ((Math.abs(seed) % 300) / 100); // 3–6 s per Seed
  let blinkCycleTimer = ((Math.abs(seed) % 250) / 100);
  let blinkDuration = 0;

  const update = (dt: number, nowSec: number, mood: FaceMood, talking: boolean): void => {
    // Blinzeln alle 3–6 s für 120 ms auf 10 % Höhe
    if (mood === 'down') {
      eyesMesh.scale.y = 0.2;
    } else {
      blinkCycleTimer += dt;
      if (blinkCycleTimer >= blinkPeriod) {
        blinkCycleTimer = 0;
        blinkDuration = 0.12;
      }
      if (blinkDuration > 0) {
        blinkDuration = Math.max(0, blinkDuration - dt);
        eyesMesh.scale.y = 0.1;
      } else {
        const baseScale = mood === 'alarmed' ? 1.25 : mood === 'suspicious' ? 0.78 : 1.0;
        eyesMesh.scale.y = baseScale;
      }
    }

    // Brauen je Stimmung
    if (mood === 'suspicious') {
      leftBrow.position.y = 0.214;
      rightBrow.position.y = 0.214;
      leftBrow.rotation.z = -0.22; // innen tiefer
      rightBrow.rotation.z = 0.22;
    } else if (mood === 'alarmed') {
      leftBrow.position.y = 0.232;
      rightBrow.position.y = 0.232;
      leftBrow.rotation.z = 0.18;
      rightBrow.rotation.z = -0.18;
    } else {
      leftBrow.position.y = 0.22;
      rightBrow.position.y = 0.22;
      leftBrow.rotation.z = 0;
      rightBrow.rotation.z = 0;
    }

    // Kiefer klappt 0–6° mit ~7 Hz beim Funken oder Gespräch
    if (talking && mood !== 'down') {
      const openFrac = 0.5 - 0.5 * Math.cos(nowSec * 44);
      jawPivot.rotation.x = openFrac * 0.105; // 6° = 0.1047 rad
    } else {
      jawPivot.rotation.x += (0 - jawPivot.rotation.x) * Math.min(1, dt * 16);
    }
  };

  return { faceGroup, jawPivot, update };
}

const sharedGlassFrameMat = flatMat(0x1e2430, 0.35, 0.65);
const sharedGlassLensMat = new THREE.MeshStandardMaterial({
  color: 0x8cc8f0,
  roughness: 0.12,
  metalness: 0.3,
  transparent: true,
  opacity: 0.55,
  flatShading: true,
});

/**
 * 6 kantige Frisuren aus Quadern (A50 + A54):
 * 0 = Kurzhaar · 1 = Seitenscheitel · 2 = Zopf (eckig) · 3 = Glatze + Bart-Quader ·
 * 4 = Bob/Dutt (Hochsteck) · 5 = Stufiges Locken-Volumen.
 */
export function createBlockyHair(
  headGroup: THREE.Group,
  jawPivot: THREE.Group,
  hairMat: THREE.MeshStandardMaterial,
  seed: number,
  forcedStyle?: number,
): void {
  const style = forcedStyle !== undefined ? Math.abs(forcedStyle) % 6 : Math.abs(seed) % 6;
  if (style === 0) {
    // Kurzhaar (4 Quader)
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.212, 0.048, 0.23), hairMat);
    top.position.set(0, 0.304, -0.004);
    top.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.208, 0.13, 0.048), hairMat);
    back.position.set(0, 0.215, -0.102);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.075, 0.072), hairMat);
    sideL.position.set(-0.098, 0.245, -0.03);
    const sideR = sideL.clone();
    sideR.position.x = 0.098;
    headGroup.add(top, back, sideL, sideR);
  } else if (style === 1) {
    // Seitenscheitel (4 Quader)
    const majorTop = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.056, 0.234), hairMat);
    majorTop.position.set(-0.034, 0.308, -0.002);
    majorTop.castShadow = true;
    const minorTop = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.038, 0.228), hairMat);
    minorTop.position.set(0.072, 0.298, -0.005);
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.036, 0.044), hairMat);
    fringe.position.set(-0.025, 0.278, 0.106);
    fringe.rotation.z = -0.14;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.135, 0.05), hairMat);
    back.position.set(0, 0.215, -0.104);
    headGroup.add(majorTop, minorTop, fringe, back);
  } else if (style === 2) {
    // Eckiger Zopf (4 Quader)
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.214, 0.048, 0.236), hairMat);
    top.position.set(0, 0.304, -0.005);
    top.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.208, 0.13, 0.052), hairMat);
    back.position.set(0, 0.215, -0.104);
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.078, 0.068), hairMat);
    knot.position.set(0, 0.22, -0.15);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.125, 0.05), hairMat);
    tail.position.set(0, 0.125, -0.162);
    headGroup.add(top, back, knot, tail);
  } else if (style === 3) {
    // Glatze + Bart-Quader (3 Quader)
    const backStubble = new THREE.Mesh(new THREE.BoxGeometry(0.198, 0.046, 0.024), hairMat);
    backStubble.position.set(0, 0.17, -0.105);
    const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.014, 0.016), hairMat);
    mustache.position.set(0, 0.152, 0.114);
    const chinBeard = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.05, 0.064), hairMat);
    chinBeard.position.set(0, -0.028, 0.046);
    headGroup.add(backStubble, mustache);
    jawPivot.add(chinBeard);
  } else if (style === 4) {
    // Kantiger Bob / Hochsteck-Dutt (5 Quader)
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.238), hairMat);
    top.position.set(0, 0.304, -0.004);
    top.castShadow = true;
    const bobL = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.195, 0.175), hairMat);
    bobL.position.set(-0.105, 0.192, -0.015);
    const bobR = bobL.clone();
    bobR.position.x = 0.105;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.195, 0.056), hairMat);
    back.position.set(0, 0.192, -0.105);
    const bun = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.072, 0.095), hairMat);
    bun.position.set(0, 0.352, -0.055);
    headGroup.add(top, bobL, bobR, back, bun);
  } else {
    // Gestuftes Locken-Volumen (5 asymmetrische Quader)
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.226, 0.068, 0.246), hairMat);
    base.position.set(0, 0.312, -0.004);
    base.castShadow = true;
    const ridgeL = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.052, 0.21), hairMat);
    ridgeL.position.set(-0.046, 0.352, 0.005);
    const ridgeR = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.04, 0.195), hairMat);
    ridgeR.position.set(0.052, 0.344, -0.01);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.11, 0.12), hairMat);
    sideL.position.set(-0.108, 0.242, -0.025);
    const sideR = sideL.clone();
    sideR.position.x = 0.108;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.222, 0.14, 0.058), hairMat);
    back.position.set(0, 0.215, -0.106);
    headGroup.add(base, ridgeL, ridgeR, sideL, sideR, back);
  }
}

/** Brille, Vollbart oder Kopftuch aus klaren Quadern ergänzen (A54). */
export function addHeadAccessory(
  headGroup: THREE.Group,
  jawPivot: THREE.Group,
  hairMat: THREE.MeshStandardMaterial,
  clothColor: number,
  accessory: 'none' | 'glasses' | 'beard' | 'headscarf',
): void {
  if (accessory === 'none') return;
  if (accessory === 'glasses') {
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.01, 0.012), sharedGlassFrameMat);
    bridge.position.set(0, 0.204, 0.119);
    const rimL = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.03, 0.01), sharedGlassFrameMat);
    rimL.position.set(-0.036, 0.201, 0.118);
    const rimR = rimL.clone();
    rimR.position.x = 0.036;
    const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.022, 0.012), sharedGlassLensMat);
    lensL.position.set(-0.036, 0.201, 0.121);
    const lensR = lensL.clone();
    lensR.position.x = 0.036;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.115), sharedGlassFrameMat);
    armL.position.set(-0.095, 0.206, 0.058);
    const armR = armL.clone();
    armR.position.x = 0.095;
    headGroup.add(bridge, rimL, rimR, lensL, lensR, armL, armR);
  } else if (accessory === 'beard') {
    const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.016, 0.018), hairMat);
    mustache.position.set(0, 0.15, 0.114);
    // Kinn und Wangen getrennt: ein einziger Quader sah aus wie ein aufgerissener Mund
    const chin = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.03, 0.068), hairMat);
    chin.position.set(0, -0.038, 0.044);
    const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.07, 0.05), hairMat);
    cheekL.position.set(-0.092, 0.142, 0.088);
    const cheekR = cheekL.clone();
    cheekR.position.x = 0.092;
    headGroup.add(mustache, cheekL, cheekR);
    jawPivot.add(chin);
  } else if (accessory === 'headscarf') {
    const scarfMat = fabricMat(clothColor, 0.82, 0.02, 0.28);
    const topWrap = new THREE.Mesh(new THREE.BoxGeometry(0.232, 0.065, 0.246), scarfMat);
    topWrap.position.set(0, 0.296, -0.008);
    topWrap.castShadow = true;
    const leftSide = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.22, 0.226), scarfMat);
    leftSide.position.set(-0.108, 0.17, -0.012);
    const rightSide = leftSide.clone();
    rightSide.position.x = 0.108;
    const backDrape = new THREE.Mesh(new THREE.BoxGeometry(0.232, 0.24, 0.048), scarfMat);
    backDrape.position.set(0, 0.16, -0.108);
    const neckWrap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.075, 0.19), scarfMat);
    neckWrap.position.set(0, 0.028, 0.005);
    headGroup.add(topWrap, leftSide, rightSide, backDrape, neckWrap);
  }
}

const sharedHumanoidMatPool = new Map<string, THREE.Material>();

/**
 * Führt innerhalb jedes beweglichen Figurengelenks alle starr damit verbundenen Meshes
 * pro kanonischem Material zu einem Mesh zusammen, ohne Gelenkhierarchie, Gesichtsanimation
 * oder dynamisch umschaltbare Requisiten (`userData.noBatch`) anzutasten.
 */
export function optimizeHumanoidRig(
  rig: BlockyHumanoidRig,
  materialPool: Map<string, THREE.Material> = sharedHumanoidMatPool,
): void {
  const joints: THREE.Object3D[] = [
    rig.leftElbow,
    rig.leftShoulder,
    rig.rightElbow,
    rig.rightShoulder,
    rig.headGroup,
    rig.upperBody,
    rig.leftKnee,
    rig.leftHip,
    rig.rightKnee,
    rig.rightHip,
    rig.pelvis,
  ];
  const shadowJoints = new Set<THREE.Object3D>([
    rig.upperBody,
    rig.headGroup,
  ]);
  // Beweglicher Kiefer kann Bart/Kiefer/Mundhöhle zusammenfassen, wenn nicht getrennt animiert
  const jawPivot = rig.headGroup.children
    .find((c) => c.type === 'Group')
    ?.children.find((c) => c.userData?.noBatch === true && c.children.length >= 2);
  if (jawPivot) {
    batchStaticGroup(jawPivot, {
      preserveLocalOrigin: true,
      mergeVertexColors: true,
      mergeMetalIntoMatte: true,
      forceCastShadow: false,
      materialPool,
    });
  }
  const jointSet = new Set<THREE.Object3D>(joints);
  for (const joint of joints) {
    const skip = new Set<THREE.Object3D>();
    for (const other of jointSet) {
      if (other !== joint) skip.add(other);
    }
    batchStaticGroup(joint, {
      skipObjects: skip,
      preserveLocalOrigin: true,
      includeInstanced: true,
      mergeVertexColors: true,
      mergeMetalIntoMatte: true,
      forceCastShadow: shadowJoints.has(joint),
      materialPool,
    });
  }
}

