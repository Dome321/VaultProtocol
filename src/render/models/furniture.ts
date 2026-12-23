import * as THREE from 'three';
import type { Vec3 } from '../../core/math';
import { createPaperTexture, getMaterial } from '../materials';
import { addInstancedBoxes, type InstanceSpec } from './instancing';

/**
 * Modulare 3D-Möbel- und Requisiten-Fabriken (alle exakt bodenbündig ab y = 0,
 * mit echter Beinfreiheit, klaren Spalten/Fugen, null Z-Fighting und Materialkontrasten).
 * Die Außenmaße respektieren die bestehenden Kollisionsboxen aus `src/levels/greybox.ts`.
 */

// Gemeinsam genutzte Materialien (matte Oberflächen vs. metallische Beschläge)
const matAnthracite = new THREE.MeshStandardMaterial({ color: 0x262c35, roughness: 0.72, metalness: 0.25 });
const matDarkMetal = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.45, metalness: 0.75 });
const matDrawerShaft = new THREE.MeshStandardMaterial({ color: 0x14171b, roughness: 0.95, metalness: 0 });
const matFolder = new THREE.MeshStandardMaterial({ color: 0xb98d4c, roughness: 0.85, metalness: 0 });
const matBrushedAlu = new THREE.MeshStandardMaterial({ color: 0xb7c2cf, roughness: 0.28, metalness: 0.88 });
const matBrass = new THREE.MeshStandardMaterial({ color: 0xc9a246, roughness: 0.32, metalness: 0.86 });
const matRubber = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.92, metalness: 0.04 });
const matLeather = new THREE.MeshStandardMaterial({ color: 0x222a34, roughness: 0.78, metalness: 0.05 });
const matPlastic = new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.65, metalness: 0.08 });
const matGlass = new THREE.MeshStandardMaterial({
  color: 0xaad4ec,
  roughness: 0.12,
  metalness: 0.2,
  transparent: true,
  opacity: 0.26,
  depthWrite: false,
});
const matCork = new THREE.MeshStandardMaterial({ color: 0x8b6743, roughness: 0.92, metalness: 0.02 });
const matMug = new THREE.MeshStandardMaterial({ color: 0xd9d3c7, roughness: 0.42, metalness: 0.05 });
const matCoffee = new THREE.MeshStandardMaterial({ color: 0x2d190e, roughness: 0.2, metalness: 0.05 });
const matFolderBlue = new THREE.MeshStandardMaterial({ color: 0x294c70, roughness: 0.85, metalness: 0.02 });
const matFolderRed = new THREE.MeshStandardMaterial({ color: 0x7c3235, roughness: 0.85, metalness: 0.02 });
const matClipboard = new THREE.MeshStandardMaterial({ color: 0x6b472a, roughness: 0.8, metalness: 0.05 });
const matLabelPaper = new THREE.MeshStandardMaterial({ color: 0xe6e1d3, roughness: 0.9 });
const matKeyboardKeys = new THREE.MeshStandardMaterial({
  color: 0x161b22,
  roughness: 0.75,
  emissive: 0x0b2e40,
  emissiveIntensity: 0.35,
});
matKeyboardKeys.userData.dynamicMat = true;
const matLedGreen = new THREE.MeshBasicMaterial({ color: 0x3ecf6e });
matLedGreen.userData.dynamicMat = true;
const matLedWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
matLedWhite.userData.dynamicMat = true;
const matPinRed = new THREE.MeshBasicMaterial({ color: 0xef4444 });
const matNotePalette = [0xfef08a, 0xbae6fd, 0xfecaca, 0xe5e7eb, 0xd9f99d].map(
  (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
);

/** Schaltet Möbel-Monitore, Server-LEDs & beleuchtete Tastaturen bei Stromausfall aus. */
export function setFurniturePower(powered: boolean): void {
  matKeyboardKeys.emissiveIntensity = powered ? 0.35 : 0;
  matKeyboardKeys.color.setHex(powered ? 0x161b22 : 0x05070a);
  matLedGreen.color.setHex(powered ? 0x3ecf6e : 0x080b10);
  matLedWhite.color.setHex(powered ? 0xffffff : 0x11161d);
}

/** Bürostuhl mit Sternfuß, Rollen, Gasfeder, Sitzpolster, Rückenlehne & Armlehnen (bodenbündig y = 0). */
export function createOfficeChair(): THREE.Group {
  const g = new THREE.Group();
  g.userData.deskChair = true;

  // 5-Stern-Fußkreuz mit Rollen
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.07, 10), matDarkMetal);
  hub.position.y = 0.075;
  g.add(hub);

  const armSpecs: InstanceSpec[] = [];
  const wheelSpecs: InstanceSpec[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    armSpecs.push({ x: Math.sin(a) * 0.13, y: 0.065, z: Math.cos(a) * 0.13, ry: a });
    wheelSpecs.push({ x: Math.sin(a) * 0.24, y: 0.024, z: Math.cos(a) * 0.24, rz: Math.PI / 2 });
  }
  addInstancedBoxes(g, new THREE.BoxGeometry(0.032, 0.026, 0.26), matDarkMetal, armSpecs);
  addInstancedBoxes(g, new THREE.CylinderGeometry(0.024, 0.024, 0.024, 8), matRubber, wheelSpecs);

  // Gasdruckfeder
  const gasLift = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.34, 10), matBrushedAlu);
  gasLift.position.y = 0.27;
  g.add(gasLift);

  // Sitzpolster & Mechanikplatte
  const underPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.22), matDarkMetal);
  underPlate.position.y = 0.44;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.075, 0.46), matLeather);
  seat.position.y = 0.495;
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(underPlate, seat);

  // Rückenlehnen-Träger & gepolsterte Lehne
  const backStem = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.03), matDarkMetal);
  backStem.position.set(0, 0.62, -0.23);
  backStem.rotation.x = -0.14;
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.46, 0.065), matLeather);
  backrest.position.set(0, 0.84, -0.24);
  backrest.rotation.x = -0.1;
  backrest.castShadow = true;
  g.add(backStem, backrest);

  // Armlehnen links & rechts
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.04), matDarkMetal);
    post.position.set(side * 0.245, 0.59, -0.02);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.03, 0.28), matRubber);
    pad.position.set(side * 0.245, 0.7, 0.01);
    g.add(post, pad);
  }

  return g;
}

/**
 * Einzelne Schreibtisch-Requisiten mit sauber gestaffelten Y-Offsets (null Z-Fighting!).
 * Erwartet lokale Tischplatten-Oberkante bei `surfaceY`.
 */
let cachedPaperMat1: THREE.MeshStandardMaterial | null = null;
let cachedPaperMat2: THREE.MeshStandardMaterial | null = null;
const cachedPenMats = [0x1d4ed8, 0xb91c1c, 0x111827].map(
  (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.4 }),
);

function addDeskClutter(parent: THREE.Group, surfaceY: number, variant: 'office' | 'security'): void {
  if (!cachedPaperMat1) {
    cachedPaperMat1 = new THREE.MeshStandardMaterial({
      map: createPaperTexture(1),
      roughness: 0.92,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }
  if (!cachedPaperMat2) {
    cachedPaperMat2 = new THREE.MeshStandardMaterial({
      map: createPaperTexture(2),
      roughness: 0.92,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
  }
  const paperMat1 = cachedPaperMat1;
  const paperMat2 = cachedPaperMat2;

  if (variant === 'office') {
    // 3 leicht gedrehte Papiere mit gestaffelten Höhen (+0.0055 / +0.011 / +0.0165 → ≥ 4 mm über Tisch)
    const sheets: [number, number, number, number, THREE.Material][] = [
      [-0.55, 0.0055, 0.14, 0.12, paperMat1],
      [-0.48, 0.011, 0.1, -0.18, paperMat2],
      [-0.52, 0.0165, 0.18, 0.05, paperMat1],
    ];
    for (const [x, dy, z, rot, mat] of sheets) {
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.003, 0.29), mat);
      sheet.position.set(x, surfaceY + dy, z);
      sheet.rotation.y = rot;
      parent.add(sheet);
    }

    // Klemmbrett mit Klemme & Blatt
    const clip = new THREE.Group();
    clip.position.set(0.54, surfaceY + 0.008, 0.22);
    clip.rotation.y = -0.35;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.012, 0.33), matClipboard);
    const clipPaper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.004, 0.27), paperMat2);
    clipPaper.position.y = 0.009;
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.016, 0.03), matBrushedAlu);
    clamp.position.set(0, 0.014, -0.13);
    clip.add(board, clipPaper, clamp);
    parent.add(clip);

    // Aktenordner gestapelt links hinten
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.045, 0.32), matFolderBlue);
    f1.position.set(-0.78, surfaceY + 0.023, -0.26);
    f1.rotation.y = 0.14;
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.31), matFolderRed);
    f2.position.set(-0.76, surfaceY + 0.066, -0.24);
    f2.rotation.y = -0.09;
    parent.add(f1, f2);

    // Stiftehalter mit 3 Kugelschreibern
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.1, 10), matDarkMetal);
    cup.position.set(0.32, surfaceY + 0.05, -0.34);
    parent.add(cup);
    cachedPenMats.forEach((mat, idx) => {
      const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.14, 6), mat);
      pen.position.set(0.31 + idx * 0.011, surfaceY + 0.085, -0.34 + (idx - 1) * 0.008);
      pen.rotation.z = (idx - 1) * 0.16;
      pen.rotation.x = idx === 1 ? 0.12 : -0.08;
      parent.add(pen);
    });

    // Kaffeetasse mit Henkel
    const mug = new THREE.Group();
    mug.position.set(0.84, surfaceY, 0.16);
    const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.095, 12), matMug);
    mugBody.position.y = 0.048;
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.036, 12), matCoffee);
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = 0.098;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 6, 12, Math.PI), matMug);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.04, 0.05, 0);
    mug.add(mugBody, coffee, handle);
    parent.add(mug);
  } else {
    // Sicherheitsraum-Konsole: 2 Tastaturen, 2 Mäuse, Funk-Konsole, Tasse & Protokoll-Zettel
    for (const xOff of [-0.95, 0.75]) {
      const kb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.022, 0.16), matPlastic);
      kb.position.set(xOff, surfaceY + 0.011, -0.14);
      const keys = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.008, 0.12), matKeyboardKeys);
      keys.position.set(xOff, surfaceY + 0.024, -0.14);
      const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.024, 0.11), matPlastic);
      mouse.position.set(xOff + 0.31, surfaceY + 0.012, -0.14);
      parent.add(kb, keys, mouse);
    }

    // Zentrale Intercom-Einheit in der Konsolenmitte
    const intercom = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.18), matDarkMetal);
    intercom.position.set(-0.1, surfaceY + 0.038, 0.14);
    const icLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.01), matLedGreen);
    icLed.position.set(-0.1, surfaceY + 0.062, 0.045);
    parent.add(intercom, icLed);

    // Schichtprotokoll-Zettel + Tasse
    const logSheet = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.004, 0.28), paperMat1);
    logSheet.position.set(1.52, surfaceY + 0.005, -0.05);
    logSheet.rotation.y = 0.22;
    const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.09, 10), matMug);
    mugBody.position.set(-1.62, surfaceY + 0.045, 0.06);
    parent.add(logSheet, mugBody);
  }
}

/**
 * Realistischer Büroschreibtisch mit eigenständiger Platte, echter Beinfreiheit,
 * seitlichem Schubladencontainer mit Griffen, Requisiten & natürlich gedrehtem Bürostuhl.
 * Pivot: Mittelpunkt des Blocks (wie in `greybox.ts`), Füße exakt bei `y = -size.y / 2`.
 */
export function createDesk(size: Vec3): THREE.Group {
  const g = new THREE.Group();
  const baseY = -size.y / 2;
  const topThickness = 0.055;
  const topY = size.y / 2 - topThickness / 2;

  const woodTop = getMaterial('prop-wood', 1.5, 1);
  const woodDark = getMaterial('prop-wood-dark', 1, 1);

  // Tischplatte mit realistischer Stärke
  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(size.x, topThickness, size.z), woodTop);
  tabletop.position.y = topY;
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  g.add(tabletop);

  // Dünne Sicht-/Rückblende unter der Platte (lässt volle Beinfreiheit!)
  const legH = size.y - topThickness;
  const modesty = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.65, legH * 0.52, 0.035), woodDark);
  modesty.position.set(-0.22, baseY + legH * 0.72, size.z / 2 - 0.1);
  g.add(modesty);

  // Linke Metallkufen / Beine (volle Beinfreiheit in der Mitte!)
  const legGeo = new THREE.BoxGeometry(0.055, legH, 0.055);
  for (const lz of [-size.z / 2 + 0.09, size.z / 2 - 0.09]) {
    const leftLeg = new THREE.Mesh(legGeo, matDarkMetal);
    leftLeg.position.set(-size.x / 2 + 0.09, baseY + legH / 2, lz);
    leftLeg.castShadow = true;
    g.add(leftLeg);
  }
  // Querstrebe links unten
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, size.z - 0.22), matDarkMetal);
  leftBar.position.set(-size.x / 2 + 0.09, baseY + 0.06, 0);
  g.add(leftBar);

  // Seitlicher schmaler Schubladencontainer rechts (mit 3 klar getrennten Fronten & Griffen)
  const pedW = 0.46;
  const pedH = legH - 0.04;
  const pedD = size.z - 0.16;
  const pedX = size.x / 2 - pedW / 2 - 0.05;

  const pedBody = new THREE.Mesh(new THREE.BoxGeometry(pedW, pedH, pedD), woodDark);
  pedBody.position.set(pedX, baseY + 0.04 + pedH / 2, 0);
  pedBody.castShadow = true;
  pedBody.receiveShadow = true;
  g.add(pedBody);

  // 4 kleine Gummifüße unter dem Container + 3 Schubladenfronten/Griffe (Instancing)
  const footSpecs: InstanceSpec[] = [
    [-pedW / 2 + 0.05, -pedD / 2 + 0.05],
    [pedW / 2 - 0.05, -pedD / 2 + 0.05],
    [-pedW / 2 + 0.05, pedD / 2 - 0.05],
    [pedW / 2 - 0.05, pedD / 2 - 0.05],
  ].map(([fx, fz]) => ({ x: pedX + fx, y: baseY + 0.02, z: fz }));
  addInstancedBoxes(g, new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8), matRubber, footSpecs);

  const drawerH = (pedH - 0.06) / 3;
  const frontSpecs: InstanceSpec[] = [];
  const handleSpecs: InstanceSpec[] = [];
  for (let i = 0; i < 3; i++) {
    const dy = baseY + 0.065 + drawerH * (i + 0.5);
    frontSpecs.push({ x: pedX, y: dy, z: -pedD / 2 - 0.014 });
    handleSpecs.push({ x: pedX, y: dy, z: -pedD / 2 - 0.036 });
  }
  addInstancedBoxes(g, new THREE.BoxGeometry(pedW - 0.04, drawerH - 0.016, 0.022), woodTop, frontSpecs);
  addInstancedBoxes(g, new THREE.BoxGeometry(0.14, 0.018, 0.022), matBrushedAlu, handleSpecs);

  // Requisiten auf der Tischplatte
  addDeskClutter(g, size.y / 2, 'office');

  // Bürostuhl an der Sitzseite (-Z), leicht natürlich gedreht, ohne Clipping in Tischbeine
  const chair = createOfficeChair();
  chair.position.set(-0.22, baseY, -size.z / 2 - 0.36);
  chair.rotation.y = 0.24;
  g.add(chair);

  return g;
}

/**
 * Erkennbarer Aktenschrank / Schubladenschrank statt grauem Block:
 * Sockel, abgesetzter Korpus, 4 Schubladenfronten mit schmalen Fugen, Aluminiumgriffe,
 * Etikettenhalter mit weißem Schildchen, Schlüsselloch & seitliche Lüftungsschlitze.
 */
export interface OpenDrawer { row: number; side: -1 | 1; pull: number }

/** Lage eines Fachs im Aktenschrank (Schrankmitte = Ursprung) – gemeinsames Maß für Fronten und offene Schublade. */
function cabinetSlot(size: Vec3, row: number, side: number): { x: number; y: number; z: number; w: number; h: number } {
  const drawerH = (size.y - 0.2) / 4;
  return { x: side * (size.x / 4), y: -size.y / 2 + 0.13 + drawerH * (row + 0.5), z: size.z / 2 - 0.01, w: size.x / 2 - 0.05, h: drawerH - 0.02 };
}

/** Ablage auf den Akten der offenen Schublade (relativ zur Schrankmitte), z. B. für die Schlüsselkarte. */
export function openDrawerTop(size: Vec3, d: OpenDrawer): Vec3 {
  const s = cabinetSlot(size, d.row, d.side);
  return { x: s.x, y: s.y + s.h / 2 - 0.07, z: s.z + d.pull / 2 };
}

/** Herausgezogene Schublade: gleiche Front wie die übrigen Fächer, Boden, Wangen, Hängeakten und dunkler Schacht dahinter. */
function addOpenDrawer(g: THREE.Group, size: Vec3, d: OpenDrawer, bodyMat: THREE.Material): void {
  const s = cabinetSlot(size, d.row, d.side);
  const box = (w: number, h: number, depth: number, x: number, y: number, z: number, mat: THREE.Material): void => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
  };
  const inner = s.w - 0.05;
  box(s.w - 0.012, s.h - 0.012, 0.012, s.x, s.y, s.z + 0.006, matDrawerShaft);
  box(s.w, s.h, 0.028, s.x, s.y, s.z + d.pull, bodyMat);
  box(0.18, 0.022, 0.024, s.x, s.y + 0.02, s.z + d.pull + 0.026, matBrushedAlu);
  box(0.14, 0.055, 0.012, s.x, s.y + (s.h + 0.02) * 0.24, s.z + d.pull + 0.018, matBrushedAlu);
  box(0.11, 0.036, 0.008, s.x, s.y + (s.h + 0.02) * 0.24, s.z + d.pull + 0.024, matLabelPaper);
  box(inner, 0.014, d.pull - 0.02, s.x, s.y - s.h / 2 + 0.03, s.z + d.pull / 2, bodyMat);
  for (const m of [-1, 1]) box(0.014, s.h - 0.07, d.pull - 0.02, s.x + m * (inner / 2 - 0.007), s.y - 0.01, s.z + d.pull / 2, bodyMat);
  const n = Math.floor((d.pull - 0.06) / 0.024);
  for (let i = 0; i < n; i++) box(inner - 0.05, s.h - 0.12, 0.018, s.x, s.y - s.h / 2 + 0.037 + (s.h - 0.12) / 2, s.z + 0.04 + i * 0.024, i % 3 ? matLabelPaper : matFolder);
}

export function createCabinet(size: Vec3, open?: OpenDrawer): THREE.Group {
  const g = new THREE.Group();
  const baseY = -size.y / 2;
  const bodyMat = getMaterial('prop-cabinet', 1, 1);

  // Abgesetzter dunkler Sockel (steht bündig auf y = 0)
  const plinthH = 0.09;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.06, plinthH, size.z - 0.06), matAnthracite);
  plinth.position.y = baseY + plinthH / 2;
  g.add(plinth);

  // Hauptkorpus
  const bodyH = size.y - plinthH - 0.03;
  const body = new THREE.Mesh(new THREE.BoxGeometry(size.x, bodyH, size.z - 0.04), bodyMat);
  body.position.set(0, baseY + plinthH + bodyH / 2, -0.02);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Leicht abgesetzte Abdeckplatte oben (innerhalb der Blockgrenzen → 5 mm+ Wandabstand)
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.01, 0.03, size.z - 0.01), matAnthracite);
  topCap.position.y = size.y / 2 - 0.015;
  g.add(topCap);

  // 4 Schubladen auf der Vorderseite (+Z, zeigt ins Büro hinein) via InstancedMesh
  const frontZ = size.z / 2 - 0.01;
  const drawerCount = 4;
  const drawerH = (size.y - 0.2) / drawerCount;
  const faceSpecs: InstanceSpec[] = [];
  const handleSpecs: InstanceSpec[] = [];
  const holderSpecs: InstanceSpec[] = [];
  const tagSpecs: InstanceSpec[] = [];
  for (let i = 0; i < drawerCount; i++) {
    const dy = baseY + plinthH + 0.04 + drawerH * (i + 0.5);
    for (const side of [-1, 1]) {
      if (open && open.row === i && open.side === side) continue;
      const dx = side * (size.x / 4);
      faceSpecs.push({ x: dx, y: dy, z: frontZ });
      handleSpecs.push({ x: dx, y: dy + 0.02, z: frontZ + 0.026 });
      holderSpecs.push({ x: dx, y: dy + drawerH * 0.24, z: frontZ + 0.018 });
      tagSpecs.push({ x: dx, y: dy + drawerH * 0.24, z: frontZ + 0.024 });
    }
  }
  const dw = size.x / 2 - 0.05;
  addInstancedBoxes(g, new THREE.BoxGeometry(dw, drawerH - 0.02, 0.028), bodyMat, faceSpecs);
  addInstancedBoxes(g, new THREE.BoxGeometry(0.18, 0.022, 0.024), matBrushedAlu, handleSpecs);
  addInstancedBoxes(g, new THREE.BoxGeometry(0.14, 0.055, 0.012), matBrushedAlu, holderSpecs);
  addInstancedBoxes(g, new THREE.BoxGeometry(0.11, 0.036, 0.008), matLabelPaper, tagSpecs);

  if (open) addOpenDrawer(g, size, open, bodyMat);

  // Zentrales Schlüsselloch oben mittig
  const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10), matBrass);
  lock.rotation.x = Math.PI / 2;
  lock.position.set(0, size.y / 2 - 0.075, frontZ + 0.015);
  g.add(lock);

  // Lüftungsschlitze auf der offenen linken Seite (-X) via Instancing
  const louverSpecs: InstanceSpec[] = [];
  for (let s = 0; s < 5; s++) {
    louverSpecs.push({ x: -size.x / 2 - 0.008, y: size.y / 2 - 0.25 - s * 0.045, z: 0 });
  }
  addInstancedBoxes(g, new THREE.BoxGeometry(0.014, 0.018, 0.34), matDarkMetal, louverSpecs);

  return g;
}

/**
 * Bank-Schaltertresen statt nacktem Holzblock:
 * Abgesetzter Sockel, kassettiertes Frontpaneel, überstehende Marmor-/Holzplatte,
 * Glas-Sichtschutzpfosten und kleine Tresen-Details.
 */
export function createTellerCounter(size: Vec3): THREE.Group {
  const g = new THREE.Group();
  const baseY = -size.y / 2;
  const wood = getMaterial('prop-wood', 2.5, 1);
  const woodDark = getMaterial('prop-wood-dark', 2, 1);
  const marble = getMaterial('prop-marble', 3, 1);

  // Zurückgesetzter Sockel (Toe-Kick)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.08, 0.1, size.z - 0.14), matAnthracite);
  plinth.position.y = baseY + 0.05;
  g.add(plinth);

  // Hauptkorpus
  const bodyH = size.y - 0.17;
  const body = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.06, bodyH, size.z - 0.16), woodDark);
  body.position.y = baseY + 0.1 + bodyH / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // 4 dekorative Kassettenfelder an der Kundenfront (-Z) via Instancing
  const panelW = (size.x - 0.45) / 4;
  addInstancedBoxes(
    g,
    new THREE.BoxGeometry(panelW - 0.08, bodyH - 0.14, 0.025),
    wood,
    [0, 1, 2, 3].map((i) => ({
      x: -size.x / 2 + 0.22 + panelW * (i + 0.5),
      y: baseY + 0.1 + bodyH / 2,
      z: -(size.z - 0.16) / 2 - 0.016,
    })),
  );

  // Überstehende Thekenplatte oben
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(size.x, 0.07, size.z), marble);
  counterTop.position.y = size.y / 2 - 0.035;
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  g.add(counterTop);

  // Dezente Trennglas-Pfosten via Instancing + Glasscheibe über 2 Schalterplätzen
  addInstancedBoxes(
    g,
    new THREE.CylinderGeometry(0.022, 0.022, 0.42, 8),
    matBrushedAlu,
    [-1.8, 0, 1.8].map((x) => ({ x, y: size.y / 2 + 0.21, z: -0.15 })),
  );
  const glass = new THREE.Mesh(new THREE.BoxGeometry(3.56, 0.36, 0.016), matGlass);
  glass.position.set(0, size.y / 2 + 0.22, -0.15);
  g.add(glass);

  // Kleiner Monitor/Kartenleser auf dem Tresen
  const posTerm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.18), matPlastic);
  posTerm.position.set(-0.9, size.y / 2 + 0.06, 0.08);
  posTerm.rotation.y = 0.2;
  g.add(posTerm);

  return g;
}

/**
 * Realistische doppelseitige Bank-Wartebank (Rücken-an-Rücken, je 0,52 m echte Sitztiefe statt „Liege“),
 * schlanke Metallbeine mit Luftspalt darunter, getrennte Sitzpolster & schmale End-Armlehnen.
 */
export function createWaitingBench(size: Vec3): THREE.Group {
  const g = new THREE.Group();
  const baseY = -size.y / 2;
  const fabric = getMaterial('prop-fabric', 2, 1);

  const legH = 0.36;
  const benchW = Math.min(size.x - 0.16, 1.24); // zwei normale 0,52 m Sitzflächen + 0,18 m Mittelrücken
  // 4 Beine + 6 Sitzpolster + 4 Armlehnen-Stützen via Instancing
  const legSpecs: InstanceSpec[] = [
    [-benchW / 2 + 0.1, -size.z / 2 + 0.2],
    [benchW / 2 - 0.1, -size.z / 2 + 0.2],
    [-benchW / 2 + 0.1, size.z / 2 - 0.2],
    [benchW / 2 - 0.1, size.z / 2 - 0.2],
  ].map(([lx, lz]) => ({ x: lx, y: baseY + legH / 2, z: lz }));
  addInstancedBoxes(g, new THREE.CylinderGeometry(0.026, 0.024, legH, 10), matBrushedAlu, legSpecs);

  // Schlanker Unterbau-Rahmen
  const frame = new THREE.Mesh(new THREE.BoxGeometry(benchW - 0.08, 0.05, size.z - 0.24), matDarkMetal);
  frame.position.y = baseY + legH + 0.025;
  g.add(frame);

  // Gemeinsame mittige Rückenlehne (teilt die Bank in 2 echte Sitzreihen links & rechts!)
  const divider = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, size.z - 0.14), fabric);
  divider.position.set(0, baseY + legH + 0.36, 0);
  divider.castShadow = true;
  divider.receiveShadow = true;
  g.add(divider);

  const segLen = (size.z - 0.18) / 3;
  const cushionSpecs: InstanceSpec[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const cz = -size.z / 2 + 0.09 + segLen * (i + 0.5);
      cushionSpecs.push({ x: side * 0.34, y: baseY + legH + 0.11, z: cz });
    }
  }
  addInstancedBoxes(g, new THREE.BoxGeometry(0.5, 0.11, segLen - 0.03), fabric, cushionSpecs, true, true);

  const armSpecs: InstanceSpec[] = [];
  const postSpecs: InstanceSpec[] = [];
  for (const ez of [-size.z / 2 + 0.06, size.z / 2 - 0.06]) {
    armSpecs.push({ x: 0, y: baseY + legH + 0.3, z: ez });
    postSpecs.push({ x: -benchW / 2 + 0.12, y: baseY + legH + 0.18, z: ez });
    postSpecs.push({ x: benchW / 2 - 0.12, y: baseY + legH + 0.18, z: ez });
  }
  addInstancedBoxes(g, new THREE.BoxGeometry(benchW - 0.06, 0.04, 0.055), matBrushedAlu, armSpecs);
  addInstancedBoxes(g, new THREE.CylinderGeometry(0.016, 0.016, 0.24, 8), matBrushedAlu, postSpecs);

  return g;
}

/** Architektonische Marmor-Säule mit Sockel, Schaft & Kapitell. */
export function createColumn(size: Vec3): THREE.Group {
  const g = new THREE.Group();
  const baseY = -size.y / 2;
  const marble = getMaterial('prop-marble', 1, 3);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(size.x + 0.06, 0.24, size.z + 0.06), matAnthracite);
  plinth.position.y = baseY + 0.12;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.04, size.y - 0.44, size.z - 0.04), marble);
  shaft.position.y = 0;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(size.x + 0.06, 0.2, size.z + 0.06), matAnthracite);
  cap.position.y = size.y / 2 - 0.1;
  g.add(plinth, shaft, cap);
  return g;
}

/**
 * Sicherheitsraum-Konsole (`Monitorpult`, 4 × 0.8 × 1 m):
 * Eigene Arbeitsplatte mit echter Beinfreiheit, Metall-C-Gestell, seitliches Technik-Rack
 * mit Status-LEDs & Lüftungsschlitzen, Tastaturen/Mäuse/Intercom + 2 gedrehte Operator-Stühle.
 */
export function createSecurityConsole(size: Vec3): THREE.Group {
  const g = new THREE.Group();
  const baseY = -size.y / 2;
  const topT = 0.055;
  const topY = size.y / 2 - topT / 2;
  const legH = size.y - topT;

  // Matte dunkelgraphitfarbene Arbeitsplatte
  const top = new THREE.Mesh(new THREE.BoxGeometry(size.x, topT, size.z), matAnthracite);
  top.position.y = topY;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Umlaufende Alukante vorne (-Z)
  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(size.x, 0.02, 0.015), matBrushedAlu);
  frontTrim.position.set(0, topY, -size.z / 2 - 0.008);
  g.add(frontTrim);

  // 3 stabile Stahl-C-Beine (links, Mitte, rechts → volle Beinfreiheit für 2 Operator!)
  for (const lx of [-size.x / 2 + 0.12, 0, size.x / 2 - 0.12]) {
    const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, legH, 0.07), matDarkMetal);
    backPost.position.set(lx, baseY + legH / 2, size.z / 2 - 0.14);
    const footBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, size.z - 0.18), matDarkMetal);
    footBar.position.set(lx, baseY + 0.0225, 0);
    const topArm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, size.z - 0.18), matDarkMetal);
    topArm.position.set(lx, topY - 0.045, 0);
    g.add(backPost, footBar, topArm);
  }

  // Kabelkanal hinten unter der Platte
  const cableTray = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.3, 0.14, 0.08), matDarkMetal);
  cableTray.position.set(0, topY - 0.12, size.z / 2 - 0.12);
  g.add(cableTray);

  // Kleines Untertisch-Technikmodul rechts außen (mit Lüftung & grünen/blauen LEDs)
  const subUnit = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.68), getMaterial('prop-cabinet', 1, 1));
  subUnit.position.set(size.x / 2 - 0.42, baseY + 0.3, 0.05);
  subUnit.castShadow = true;
  g.add(subUnit);
  const slotSpecs: InstanceSpec[] = [];
  const ledSpecs: InstanceSpec[] = [];
  for (let i = 0; i < 4; i++) {
    slotSpecs.push({ x: size.x / 2 - 0.42, y: baseY + 0.48 - i * 0.07, z: -0.3 });
    ledSpecs.push({
      x: size.x / 2 - 0.22,
      y: baseY + 0.48 - i * 0.07,
      z: -0.302,
      color: i === 0 ? 0x3ecf6e : 0x38bdf8,
    });
  }
  addInstancedBoxes(g, new THREE.BoxGeometry(0.34, 0.02, 0.015), matDarkMetal, slotSpecs);
  addInstancedBoxes(g, new THREE.BoxGeometry(0.025, 0.014, 0.012), matLedWhite, ledSpecs);

  // Konsolen-Requisiten (Tastaturen, Mäuse, Intercom, Zettel, Tasse)
  addDeskClutter(g, size.y / 2, 'security');

  // 2 ergonomische Operator-Bürostühle (leicht natürlich gedreht, ohne Clipping)
  const chairL = createOfficeChair();
  chairL.position.set(-0.92, baseY, -size.z / 2 - 0.34);
  chairL.rotation.y = 0.18;
  const chairR = createOfficeChair();
  chairR.position.set(0.74, baseY, -size.z / 2 - 0.38);
  chairR.rotation.y = -0.26;
  g.add(chairL, chairR);

  return g;
}

/**
 * Technik-/Server-Schrank für den Sicherheitsraum (flach an die Wand gestellt, bodenbündig y = 0).
 */
export function createServerRack(width = 0.78, height = 2.1, depth = 0.55): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), matAnthracite);
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Frontrahmen + 7 Server-Einschübe mit Lüftungsschlitzen & Status-LEDs
  const frontZ = -depth / 2 - 0.012;
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.04, height - 0.08, 0.03), matDarkMetal);
  frameL.position.set(-width / 2 + 0.025, height / 2, frontZ);
  const frameR = frameL.clone();
  frameR.position.x = width / 2 - 0.025;
  g.add(frameL, frameR);

  const unitSpecs: InstanceSpec[] = [];
  const ventSpecs: InstanceSpec[] = [];
  const ledSpecs: InstanceSpec[] = [];
  for (let i = 0; i < 7; i++) {
    const uy = 0.25 + i * 0.25;
    unitSpecs.push({ x: 0, y: uy, z: frontZ });
    ventSpecs.push({ x: -0.04, y: uy, z: frontZ - 0.013 });
    const ledColor = i === 2 ? 0xffb703 : i % 2 === 0 ? 0x3ecf6e : 0x38bdf8;
    ledSpecs.push({ x: width / 2 - 0.11, y: uy + 0.03, z: frontZ - 0.014, color: ledColor });
  }
  addInstancedBoxes(g, new THREE.BoxGeometry(width - 0.1, 0.19, 0.022), matDarkMetal, unitSpecs);
  addInstancedBoxes(g, new THREE.BoxGeometry(width - 0.28, 0.07, 0.01), matRubber, ventSpecs);
  const ledMesh = addInstancedBoxes(g, new THREE.BoxGeometry(0.024, 0.024, 0.012), matLedWhite, ledSpecs);
  registerAnimatedServerLeds(ledMesh, ledSpecs.length);
  return g;
}

const animatedServerLedMeshes: { mesh: THREE.InstancedMesh; count: number }[] = [];
const srvCol = new THREE.Color();

function registerAnimatedServerLeds(mesh: THREE.InstancedMesh, count: number): void {
  animatedServerLedMeshes.push({ mesh, count });
}

export function clearAnimatedServerLeds(): void {
  animatedServerLedMeshes.length = 0;
}

/** Animiert alle Server-LEDs in gestaffelten Grün/Gelb/Cyan-Mustern (A42). */
export function updateAnimatedServerLeds(nowMs: number, powerOn: boolean): void {
  const step = Math.floor(nowMs / 170);
  for (let r = 0; r < animatedServerLedMeshes.length; r++) {
    const entry = animatedServerLedMeshes[r];
    if (!entry.mesh.instanceColor) continue;
    for (let i = 0; i < entry.count; i++) {
      if (!powerOn) {
        srvCol.setHex(0x0b0e14);
      } else {
        const hash = (r * 31 + i * 17 + step) % 11;
        if (hash < 2) srvCol.setHex(0xf59e0b); // Gelb/Amber Aktivität
        else if (hash < 6) srvCol.setHex(0x3ecf6e); // Grün aktiv
        else if (hash === 7) srvCol.setHex(0x164e32); // Kurz gedimmt
        else srvCol.setHex(i % 2 === 0 ? 0x22c55e : 0x38bdf8);
      }
      entry.mesh.setColorAt(i, srvCol);
    }
    entry.mesh.instanceColor.needsUpdate = true;
  }
}

/** Pinnwand mit Dienstplänen & Zetteln für den Sicherheitsraum (clean offsets, null Z-Fighting). */
export function createPinboard(): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.96, 0.04), matDarkMetal);
  const cork = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.86, 0.022), matCork);
  cork.position.z = 0.018;
  g.add(frame, cork);

  const paperMat = new THREE.MeshStandardMaterial({
    map: createPaperTexture(3),
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const notes: [number, number, number, number, number][] = [
    [-0.44, 0.16, 0.26, 0.32, 0.06],
    [-0.08, 0.12, 0.22, 0.28, -0.05],
    [0.34, 0.18, 0.28, 0.32, 0.04],
    [-0.36, -0.2, 0.2, 0.18, -0.08],
    [0.06, -0.18, 0.24, 0.22, 0.09],
    [0.44, -0.18, 0.18, 0.18, -0.04],
  ];
  const pinSpecs: InstanceSpec[] = [];
  notes.forEach(([nx, ny, nw, nh, rot], idx) => {
    const mat = idx % 2 === 0 ? paperMat : matNotePalette[idx % matNotePalette.length];
    const note = new THREE.Mesh(new THREE.BoxGeometry(nw, nh, 0.008), mat);
    note.position.set(nx, ny, 0.037 + idx * 0.002);
    note.rotation.z = rot;
    g.add(note);
    pinSpecs.push({ x: nx, y: ny + nh / 2 - 0.025, z: 0.047 + idx * 0.002 });
  });
  addInstancedBoxes(g, new THREE.SphereGeometry(0.012, 6, 6), matPinRed, pinSpecs);
  return g;
}

/**
 * Offenes Tresor-Stahlregal mit vorbereiteten, aufbohrbaren Schließfach-Modulen oben
 * (InstancedMesh für alle 8 Pfosten, 4 Böden, 6 Gehäuse, 48 Türchen, Schlösser & Griffe: 162 → 6 Draw-Calls!).
 */
export function createVaultShelf(size: Vec3): THREE.Group {
  const g = new THREE.Group();
  const baseY = -size.y / 2;
  const steelMat = getMaterial('prop-cabinet', 1, 1);

  const postSpecs: InstanceSpec[] = [];
  for (const px of [-size.x / 2 + 0.035, size.x / 2 - 0.035]) {
    for (let i = 0; i < 4; i++) {
      const pz = -size.z / 2 + 0.045 + ((size.z - 0.09) * i) / 3;
      postSpecs.push({ x: px, y: 0, z: pz });
    }
  }
  addInstancedBoxes(g, new THREE.BoxGeometry(0.055, size.y, 0.055), matDarkMetal, postSpecs, true);

  const shelfSpecs: InstanceSpec[] = [0.1, 0.72, 1.34, 1.94].map((topH) => ({
    x: 0,
    y: baseY + topH - 0.02,
    z: 0,
  }));
  addInstancedBoxes(g, new THREE.BoxGeometry(size.x - 0.04, 0.04, size.z - 0.04), steelMat, shelfSpecs, true, true);

  const boxW = size.x - 0.14;
  const housingSpecs: InstanceSpec[] = [];
  const doorSpecs: InstanceSpec[] = [];
  const lockSpecs: InstanceSpec[] = [];
  const pullSpecs: InstanceSpec[] = [];
  for (let i = 0; i < 6; i++) {
    const bz = -size.z / 2 + 0.52 + i * ((size.z - 1.04) / 5);
    const by = baseY + 1.34 + 0.25;
    housingSpecs.push({ x: 0, y: by, z: bz });

    for (const side of [-1, 1]) {
      const faceX = side * (boxW / 2 + 0.012);
      for (const dy of [-0.115, 0.115]) {
        for (const dz of [-0.18, 0.18]) {
          doorSpecs.push({ x: faceX, y: by + dy, z: bz + dz });
          lockSpecs.push({ x: faceX + side * 0.012, y: by + dy, z: bz + dz + 0.1, rz: Math.PI / 2 });
          pullSpecs.push({ x: faceX + side * 0.012, y: by + dy, z: bz + dz - 0.1 });
        }
      }
    }
  }
  addInstancedBoxes(g, new THREE.BoxGeometry(boxW, 0.5, 0.8), matAnthracite, housingSpecs, true);
  addInstancedBoxes(g, new THREE.BoxGeometry(0.018, 0.2, 0.33), steelMat, doorSpecs);
  addInstancedBoxes(g, new THREE.CylinderGeometry(0.014, 0.014, 0.018, 8), matBrass, lockSpecs);
  addInstancedBoxes(g, new THREE.BoxGeometry(0.014, 0.06, 0.018), matBrushedAlu, pullSpecs);

  return g;
}
