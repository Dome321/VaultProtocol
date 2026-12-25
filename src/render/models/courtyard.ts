import * as THREE from 'three';
import type { VehicleId } from '../../core/headquarters';
import type { Vec3 } from '../../core/math';
import { createSoftLightConeMaterial } from '../atmosphere';
import { createVehicle } from './hqFurniture';
import { carLamps, type CargoHold } from './vehicles';
import { createLootBagModel } from './lootBag';
import { batchStaticGroup } from './staticBatch';

/**
 * Hinterhof-Architektur & Fluchtwagen für Mission 1 „Filiale Lindenhof“ (A1/A2):
 * - Detaillierter Fluchtwagen auf dem Block `getawayVan` mit offenen Hecktüren Richtung -X,
 *   beleuchteter Ladefläche (stapelt gesicherte Beutetaschen) & steuerbaren Scheinwerfern
 * - Offener Hinterausgang-Rahmen in der Südwand (z = -12, x = -14.2..-11.8) ohne Türblatt
 * - Nachthimmel-Kuppel mit Mond & Sternen über dem offenen Hof, Außenlaterne, Zaunaufsatz & Optik-Props
 */

export interface GetawayVanVisual {
  group: THREE.Group;
  setSecuredCount(count: number): void;
  setReadyState(ready: boolean, calling: boolean, nowMs: number): void;
}

const matVanPaint = new THREE.MeshStandardMaterial({ color: 0x2b3a4e, roughness: 0.42, metalness: 0.36 });
const matVanTrim = new THREE.MeshStandardMaterial({ color: 0x171d26, roughness: 0.76, metalness: 0.24 });
const matVanInterior = new THREE.MeshStandardMaterial({ color: 0x3c4757, roughness: 0.82, metalness: 0.16 });
const matTire = new THREE.MeshStandardMaterial({ color: 0x12151a, roughness: 0.92, metalness: 0.04 });
const matRim = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.32, metalness: 0.82 });
const matGlass = new THREE.MeshStandardMaterial({
  color: 0x1a2c3e,
  roughness: 0.12,
  metalness: 0.45,
  transparent: true,
  opacity: 0.82,
});
const matFencePost = new THREE.MeshStandardMaterial({ color: 0x242c36, roughness: 0.55, metalness: 0.65 });
const matBinBody = new THREE.MeshStandardMaterial({ color: 0x25322b, roughness: 0.82, metalness: 0.14 });
const matBinLid = new THREE.MeshStandardMaterial({ color: 0x1a221f, roughness: 0.75, metalness: 0.2 });

function createPlateTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e5e9f0';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 34, 64);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 144, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Erstellt das Fluchtwagen-Modell exakt im Block-Koordinatensystem (Mitte bei y = 0, Boden bei y = -size.y / 2).
 * Hecktüren öffnen sich Richtung -X (zur Fluchtzone), Front zeigt nach +X.
 */
export function createGetawayVanModel(size: Vec3): GetawayVanVisual {
  const group = new THREE.Group();
  const baseY = -size.y / 2;
  const bodyLen = size.x; // ~4.4 m
  const bodyW = size.z; // ~2.1 m

  // ── Fahrgestell & Stoßstangen ─────────────────────────────────────────────
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(bodyLen - 0.16, 0.22, bodyW - 0.14), matVanTrim);
  chassis.position.set(0, baseY + 0.42, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, bodyW + 0.02), matVanTrim);
  frontBumper.position.set(bodyLen / 2 - 0.04, baseY + 0.44, 0);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, bodyW + 0.02), matVanTrim);
  rearBumper.position.set(-bodyLen / 2 + 0.04, baseY + 0.42, 0);

  // ── Laderaum (hohl nach -X, damit man in den offenen Transporter blickt) ──
  const cargoLen = 2.75;
  const cargoH = 1.56;
  const cargoX = -bodyLen / 2 + cargoLen / 2 + 0.08;
  const wallT = 0.09;

  const cargoFloor = new THREE.Mesh(new THREE.BoxGeometry(cargoLen, 0.08, bodyW - 0.1), matVanInterior);
  cargoFloor.position.set(cargoX, baseY + 0.56, 0);
  cargoFloor.receiveShadow = true;

  const cargoRoof = new THREE.Mesh(new THREE.BoxGeometry(cargoLen + 0.06, 0.1, bodyW - 0.04), matVanPaint);
  cargoRoof.position.set(cargoX, baseY + 0.56 + cargoH, 0);
  cargoRoof.castShadow = true;

  const sideGeo = new THREE.BoxGeometry(cargoLen, cargoH, wallT);
  const leftSide = new THREE.Mesh(sideGeo, matVanPaint);
  leftSide.position.set(cargoX, baseY + 0.56 + cargoH / 2, -bodyW / 2 + wallT / 2 + 0.02);
  leftSide.castShadow = true;
  leftSide.receiveShadow = true;

  const rightSide = new THREE.Mesh(sideGeo, matVanPaint);
  rightSide.position.set(cargoX, baseY + 0.56 + cargoH / 2, bodyW / 2 - wallT / 2 - 0.02);
  rightSide.castShadow = true;
  rightSide.receiveShadow = true;

  // Trennwand zur Fahrerkabine
  const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(0.1, cargoH, bodyW - 0.18), matVanInterior);
  bulkhead.position.set(cargoX + cargoLen / 2 - 0.05, baseY + 0.56 + cargoH / 2, 0);

  // ── Fahrerkabine + Motorhaube (+X) ────────────────────────────────────────
  const cabLen = 0.92;
  const cabX = cargoX + cargoLen / 2 + cabLen / 2 - 0.04;
  const cabLower = new THREE.Mesh(new THREE.BoxGeometry(cabLen, 0.82, bodyW - 0.08), matVanPaint);
  cabLower.position.set(cabX, baseY + 0.94, 0);
  cabLower.castShadow = true;

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(cabLen - 0.14, 0.1, bodyW - 0.14), matVanPaint);
  cabRoof.position.set(cabX - 0.06, baseY + 2.04, 0);

  const cabPillars = new THREE.Mesh(new THREE.BoxGeometry(cabLen - 0.24, 0.68, bodyW - 0.2), matGlass);
  cabPillars.position.set(cabX - 0.02, baseY + 1.66, 0);

  // Abgeschrägte Motorhaube & Kühlergrill
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.66, bodyW - 0.12), matVanPaint);
  hood.position.set(bodyLen / 2 - 0.42, baseY + 0.88, 0);
  hood.castShadow = true;

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, bodyW * 0.54), matVanTrim);
  grille.position.set(bodyLen / 2 - 0.03, baseY + 0.78, 0);

  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(bodyW - 0.26, 0.72), matGlass);
  windshield.position.set(cabX + cabLen / 2 - 0.04, baseY + 1.65, 0);
  windshield.rotation.y = Math.PI / 2;
  windshield.rotation.x = -0.34;

  // Seitenspiegel
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.08), matVanTrim);
    mirror.position.set(cabX + 0.24, baseY + 1.46, side * (bodyW / 2 + 0.06));
    group.add(mirror);
  }

  // ── Offene Hecktüren (echte Eckscharniere, sauber nach hinten/außen geschwenkt ohne Rahmenclip) ─
  const doorW = (bodyW - 0.2) / 2;
  const doorGeo = new THREE.BoxGeometry(0.07, cargoH - 0.08, doorW);
  const doorY = baseY + 0.56 + cargoH / 2;
  const hingeZ = bodyW / 2 - 0.06;

  const leftHinge = new THREE.Group();
  leftHinge.position.set(-bodyLen / 2 + 0.02, doorY, -hingeZ);
  leftHinge.rotation.y = -2.28; // schwingt sauber nach hinten (-X) und außen (-Z)
  const leftDoor = new THREE.Mesh(doorGeo, matVanPaint);
  leftDoor.position.set(0, 0, doorW / 2);
  leftDoor.castShadow = true;
  leftHinge.add(leftDoor);

  const rightHinge = new THREE.Group();
  rightHinge.position.set(-bodyLen / 2 + 0.02, doorY, hingeZ);
  rightHinge.rotation.y = 2.28; // schwingt sauber nach hinten (-X) und außen (+Z)
  const rightDoor = new THREE.Mesh(doorGeo, matVanPaint);
  rightDoor.position.set(0, 0, -doorW / 2);
  rightDoor.castShadow = true;
  rightHinge.add(rightDoor);

  // ── 4 Räder mit Metallfelgen ──────────────────────────────────────────────
  const tireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 18);
  tireGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.255, 12);
  rimGeo.rotateX(Math.PI / 2);
  for (const [wx, wz] of [
    [-1.32, -bodyW / 2 + 0.04],
    [-1.32, bodyW / 2 - 0.04],
    [1.36, -bodyW / 2 + 0.04],
    [1.36, bodyW / 2 - 0.04],
  ]) {
    const tire = new THREE.Mesh(tireGeo, matTire);
    tire.position.set(wx, baseY + 0.36, wz);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, matRim);
    rim.position.set(wx, baseY + 0.36, wz);
    group.add(tire, rim);
  }

  // ── Kennzeichen vorn & hinten (≥ 2 cm im Außenbereich + polygonOffset) ────
  const plateTex = createPlateTexture('LH-VP 01');
  const plateMat = new THREE.MeshStandardMaterial({
    map: plateTex,
    roughness: 0.45,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.11), plateMat);
  rearPlate.position.set(-bodyLen / 2 - 0.062, baseY + 0.42, 0);
  rearPlate.rotation.y = -Math.PI / 2;

  const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.11), plateMat);
  frontPlate.position.set(bodyLen / 2 + 0.072, baseY + 0.44, 0);
  frontPlate.rotation.y = Math.PI / 2;

  // ── Scheinwerfer (+X), Rücklichter (-X) & Laderaum-Deckenlicht ────────────
  const headLightMat = new THREE.MeshBasicMaterial({ color: 0xffe8a3 });
  const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  const cargoLampMat = new THREE.MeshStandardMaterial({
    color: 0x3b311e,
    emissive: 0xffe2a0,
    emissiveIntensity: 1.25,
    roughness: 0.48,
  });

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.15, 0.28), headLightMat);
    hl.position.set(bodyLen / 2 - 0.02, baseY + 0.84, side * (bodyW / 2 - 0.24));
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.14), tailLightMat);
    tl.position.set(-bodyLen / 2 + 0.08, baseY + 0.88, side * (bodyW / 2 - 0.11));
    group.add(hl, tl);
  }

  const cargoLamp = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.14), cargoLampMat);
  cargoLamp.position.set(cargoX - 0.35, baseY + 0.56 + cargoH - 0.08, 0);

  // Gedämpftes Innenlicht in der offenen Ladefläche (macht Hecktüren & Beute im Nachtlicht klar lesbar)
  const cargoLight = new THREE.PointLight(0xffe9b5, 4.2, 5.2, 1.8);
  cargoLight.position.set(-bodyLen / 2 - 0.35, baseY + 1.65, 0);

  // Scheinwerfer-Lichtkegel nach vorn (+X) – weicher Fresnel-Shader (A47)
  const beamMat = createSoftLightConeMaterial(0xfff0c2, 0.055);
  const beamGeo = new THREE.CylinderGeometry(0.14, 1.05, 3.8, 12, 1, true);
  beamGeo.rotateZ(Math.PI / 2);
  const leftBeam = new THREE.Mesh(beamGeo, beamMat);
  leftBeam.position.set(bodyLen / 2 + 1.85, baseY + 0.74, -0.58);
  const rightBeam = new THREE.Mesh(beamGeo, beamMat);
  rightBeam.position.set(bodyLen / 2 + 1.85, baseY + 0.74, 0.58);

  // ── Gesicherte Beutetaschen stapeln sich sichtbar auf der Ladefläche ──────
  const securedBags: THREE.Group[] = [];
  const bagOffsets: [number, number, number, 'cash' | 'gold'][] = [
    [cargoX - 0.65, baseY + 0.6, -0.36, 'cash'],
    [cargoX - 0.6, baseY + 0.6, 0.34, 'cash'],
    [cargoX + 0.05, baseY + 0.6, -0.1, 'gold'],
    [cargoX - 0.32, baseY + 0.94, 0.02, 'cash'],
  ];
  for (const [bx, by, bz, kind] of bagOffsets) {
    const bag = createLootBagModel(kind);
    bag.position.set(bx, by, bz);
    bag.rotation.y = bx * 1.4;
    bag.visible = false;
    group.add(bag);
    securedBags.push(bag);
  }

  group.add(
    chassis,
    frontBumper,
    rearBumper,
    cargoFloor,
    cargoRoof,
    leftSide,
    rightSide,
    bulkhead,
    cabLower,
    cabRoof,
    cabPillars,
    hood,
    grille,
    windshield,
    leftHinge,
    rightHinge,
    rearPlate,
    frontPlate,
    cargoLamp,
    cargoLight,
    leftBeam,
    rightBeam,
  );

  headLightMat.userData.dynamicMat = true;
  tailLightMat.userData.dynamicMat = true;
  cargoLampMat.userData.dynamicMat = true;
  leftHinge.userData.noBatch = true;
  rightHinge.userData.noBatch = true;
  leftBeam.userData.noBatch = true;
  rightBeam.userData.noBatch = true;
  for (const bag of securedBags) bag.userData.noBatch = true;
  batchStaticGroup(group, { preserveLocalOrigin: true, includeInstanced: true, mergeVertexColors: true });
  batchStaticGroup(leftHinge, { preserveLocalOrigin: true, includeInstanced: true, mergeVertexColors: true });
  batchStaticGroup(rightHinge, { preserveLocalOrigin: true, includeInstanced: true, mergeVertexColors: true });

  const setSecuredCount = (count: number) => {
    for (let i = 0; i < securedBags.length; i++) securedBags[i].visible = i < count;
  };

  let wasReady = true;
  let arrivalFlash = 0;

  const setReadyState = (ready: boolean, calling: boolean, nowMs: number) => {
    if (ready && !wasReady) arrivalFlash = nowMs + 1400;
    wasReady = ready;

    if (ready) {
      const flash = nowMs < arrivalFlash && Math.sin(nowMs / 65) > 0;
      headLightMat.color.setHex(flash ? 0xffffff : 0xfff1bf);
      tailLightMat.color.setHex(0xef4444);
      cargoLampMat.emissive.setHex(0xdcfce7);
      cargoLampMat.emissiveIntensity = 1.3;
      cargoLight.color.setHex(flash ? 0x86efac : 0xffe9b5);
      cargoLight.intensity = flash ? 7.5 : 4.5;
      beamMat.uniforms.uOpacity.value = flash ? 0.08 : 0.045;
      leftBeam.visible = true;
      rightBeam.visible = true;
    } else if (calling) {
      const blink = Math.sin(nowMs / 170) > 0;
      headLightMat.color.setHex(blink ? 0xfbbf24 : 0x524020);
      tailLightMat.color.setHex(blink ? 0xf59e0b : 0x4a1616);
      cargoLampMat.emissive.setHex(0xfef3c7);
      cargoLampMat.emissiveIntensity = 1.25;
      cargoLight.color.setHex(0xfbbf24);
      cargoLight.intensity = blink ? 5.2 : 2.2;
      beamMat.uniforms.uOpacity.value = blink ? 0.05 : 0.015;
      leftBeam.visible = true;
      rightBeam.visible = true;
    } else {
      headLightMat.color.setHex(0x3a404c);
      tailLightMat.color.setHex(0x6b1c1c);
      cargoLampMat.emissive.setHex(0x000000);
      cargoLampMat.emissiveIntensity = 0;
      cargoLight.color.setHex(0x94a3b8);
      cargoLight.intensity = 1.6;
      leftBeam.visible = false;
      rightBeam.visible = false;
    }
  };

  return { group, setSecuredCount, setReadyState };
}

/**
 * Erstellt das echte Fluchtfahrzeug aus dem Hauptquartier (`createVehicle(id)` in `hqFurniture.ts`)
 * inklusive Scheinwerfern, Rücklicht-/Warnblinkstatus, Hecklade-Beute und Lichtkegeln für A60.
 * Lokales Fahrzeug: Front = +Z, Heckklappe = -Z, Räder auf y = -size.y / 2 (= Boden y = 0).
 */
export function createHqGetawayVehicleVisual(vehicleId: VehicleId, baseHeight = 2.2): GetawayVanVisual {
  const group = new THREE.Group();
  const baseY = -baseHeight / 2;

  const car = createVehicle(vehicleId, { open: true });
  car.position.y = baseY;
  group.add(car);

  const halfL = (car.userData.length as number) / 2;
  const { head: headLightMat, tail: tailLightMat } = carLamps(car);

  const cargoLight = new THREE.PointLight(0xffe9b5, 0.95, 5.2, 1.8);
  cargoLight.position.set(0, baseY + 1.05, -halfL - 0.85);

  const beamMat = createSoftLightConeMaterial(0xfff0c2, 0.05);
  const beamGeo = new THREE.CylinderGeometry(0.14, 1.05, 4.0, 12, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  const leftBeam = new THREE.Mesh(beamGeo, beamMat);
  leftBeam.position.set(-0.56, baseY + 0.66, halfL + 1.95);
  const rightBeam = new THREE.Mesh(beamGeo, beamMat);
  rightBeam.position.set(0.56, baseY + 0.66, halfL + 1.95);

  const securedBags: THREE.Group[] = [];
  // Beute steht auf dem Ladeboden, von hinten nach vorn und mit Abstand zu Klappe und Wänden
  const hold = car.userData.hold as CargoHold;
  const bagY = baseY + hold.floor + 0.012;
  const deep = hold.z1 - hold.z0 > 1.5;
  const row = (i: number): number => hold.z0 + 0.36 + i * 0.6;
  const bagOffsets: [number, number, number, 'cash' | 'gold'][] = deep
    ? [[-0.38, bagY, row(0), 'cash'], [0.4, bagY, row(0.1), 'gold'], [0.4, bagY, row(1.1), 'cash'], [-0.4, bagY, row(1), 'gold']]
    : [[-0.33, bagY, hold.z0 + 0.36, 'cash'], [0.33, bagY, hold.z0 + 0.36, 'cash']];
  for (const [bx, by, bz, kind] of bagOffsets) {
    const bag = createLootBagModel(kind);
    bag.position.set(bx, by, bz);
    bag.rotation.y = deep ? bx * 0.2 : 0;
    bag.visible = false;
    bag.userData.noBatch = true;
    group.add(bag);
    securedBags.push(bag);
  }

  headLightMat.userData.dynamicMat = true;
  tailLightMat.userData.dynamicMat = true;
  leftBeam.userData.noBatch = true;
  rightBeam.userData.noBatch = true;
  group.add(cargoLight, leftBeam, rightBeam);

  const setSecuredCount = (count: number) => {
    for (let i = 0; i < securedBags.length; i++) securedBags[i].visible = i < count;
  };

  let wasReady = true;
  let arrivalFlash = 0;
  const setReadyState = (ready: boolean, calling: boolean, nowMs: number) => {
    if (ready && !wasReady) arrivalFlash = nowMs + 1400;
    wasReady = ready;
    if (ready) {
      const flash = nowMs < arrivalFlash && Math.sin(nowMs / 65) > 0;
      headLightMat.color.setHex(flash ? 0xffffff : 0xfff1bf);
      tailLightMat.color.setHex(0xef4444);
      cargoLight.color.setHex(flash ? 0x86efac : 0xffe9b5);
      cargoLight.intensity = flash ? 1.8 : 0.95;
      beamMat.uniforms.uOpacity.value = flash ? 0.08 : 0.045;
      leftBeam.visible = true;
      rightBeam.visible = true;
    } else if (calling) {
      const blink = Math.sin(nowMs / 170) > 0;
      headLightMat.color.setHex(blink ? 0xffffff : 0xfbbf24);
      tailLightMat.color.setHex(blink ? 0xf59e0b : 0x6b1c1c);
      cargoLight.color.setHex(0xfbbf24);
      cargoLight.intensity = blink ? 1.35 : 0.55;
      beamMat.uniforms.uOpacity.value = 0.065;
      leftBeam.visible = true;
      rightBeam.visible = true;
    } else {
      headLightMat.color.setHex(0x3a404c);
      tailLightMat.color.setHex(0x6b1c1c);
      cargoLight.intensity = 0;
      leftBeam.visible = false;
      rightBeam.visible = false;
    }
  };

  return { group, setSecuredCount, setReadyState };
}

/**
 * Offener Hinterausgang-Rahmen in der Südwand (z = -12, x = -14.2..-11.8) mit beidseitigem AUSGANG-Schild.
 */
export function createBackExitFrame(): { group: THREE.Group; updateBlink(nowMs: number, ready: boolean): void } {
  const group = new THREE.Group();
  group.position.set(-13, 0, -12);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x262f3b, roughness: 0.5, metalness: 0.6 });
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.0, 0.36), frameMat);
  jambL.position.set(-1.14, 1.5, 0);
  const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.0, 0.36), frameMat);
  jambR.position.set(1.14, 1.5, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.34, 0.36), frameMat);
  lintel.position.set(0, 2.83, 0);

  // Grüne Notausgang-Schilder innen (+Z) und außen (-Z)
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0e4d2d';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 72);
  ctx.fillStyle = '#ecfdf5';
  ctx.font = "bold 34px 'Barlow Condensed', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AUSGANG', 128, 42);
  const signTex = new THREE.CanvasTexture(canvas);
  signTex.colorSpace = THREE.SRGBColorSpace;

  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0x3ecf6e,
    emissiveMap: signTex,
    emissiveIntensity: 0.72,
    roughness: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const signInner = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.22), signMat);
  signInner.position.set(0, 2.82, 0.195);
  const signOuter = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.22), signMat);
  signOuter.position.set(0, 2.82, -0.195);
  signOuter.rotation.y = Math.PI;

  signMat.userData.dynamicMat = true;
  group.add(jambL, jambR, lintel, signInner, signOuter);
  batchStaticGroup(group, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true });

  const updateBlink = (nowMs: number, ready: boolean) => {
    const pulse = 0.55 + 0.45 * Math.sin(nowMs / (ready ? 240 : 720));
    signMat.emissiveIntensity = ready ? 0.65 + pulse * 0.55 : 0.48;
  };

  return { group, updateBlink };
}

/**
 * Gestaltet den gesamten Hinterhof (x = -15..-4, z = -20..-12):
 * Asphalt-Markierungen, Zaunaufsatz, gedimmte Außenlaterne, Nachthimmel mit Mond/Sternen,
 * rein visuelle Hof-Requisiten (Mülltonnen & Palette ganz in den Ecken) und Fluchtpunkt-Bodenmarkierung.
 */
export function createCourtyardDecor(extractionPos: Vec3): THREE.Group {
  const group = new THREE.Group();

  // ── Gelbe Parkbucht & Ladezonen-Markierungen auf dem Asphalt (≥ 2 cm außen)
  const stripeMat = new THREE.MeshBasicMaterial({
    color: 0xd4a72c,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const addStripe = (x: number, z: number, w: number, d: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), stripeMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.022, z);
    group.add(m);
  };
  // Sperrflächen-Streifen vor dem Hinterausgang (Bank-Südwand)
  for (let i = 0; i < 4; i++) {
    addStripe(-13.8 + i * 0.55, -12.6, 0.24, 0.7);
  }

  // Richtungspfeil in der Fluchtzone zeigt auf die offenen Van-Hecktüren (+X)
  const arrowCanvas = document.createElement('canvas');
  arrowCanvas.width = 256;
  arrowCanvas.height = 128;
  const actx = arrowCanvas.getContext('2d')!;
  actx.fillStyle = 'rgba(62, 207, 110, 0.85)';
  actx.font = "bold 28px 'Barlow Condensed', sans-serif";
  actx.textAlign = 'center';
  actx.fillText('FLUCHTZONE →', 128, 74);
  const arrowTex = new THREE.CanvasTexture(arrowCanvas);
  arrowTex.colorSpace = THREE.SRGBColorSpace;
  const zoneLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.05),
    new THREE.MeshBasicMaterial({
      map: arrowTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  zoneLabel.rotation.x = -Math.PI / 2;
  zoneLabel.position.set(extractionPos.x, 0.028, extractionPos.z);
  zoneLabel.renderOrder = 2;
  group.add(zoneLabel);

  // 4 dezente grüne LED-Bodenmarker am Rand des Fluchtrings
  const ledGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.04, 10);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x3ecf6e });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const marker = new THREE.Mesh(ledGeo, ledMat);
    marker.position.set(extractionPos.x + Math.cos(a) * 1.9, 0.02, extractionPos.z + Math.sin(a) * 1.9);
    group.add(marker);
  }

  // ── Gedimmte Außenlaterne an der Südfassade (dunkel genug fürs Schleichen)
  const lampMount = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.12), matFencePost);
  lampMount.position.set(-10.4, 2.74, -12.18);
  const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.44), matFencePost);
  lampArm.position.set(-10.4, 2.78, -12.4);
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 12), matFencePost);
  lampShade.position.set(-10.4, 2.71, -12.56);
  const lampBulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.08, 0.11),
    new THREE.MeshStandardMaterial({ color: 0x3b2b16, emissive: 0xffd591, emissiveIntensity: 1.25, roughness: 0.45 }),
  );
  lampBulb.position.set(-10.4, 2.63, -12.56);

  const yardLight = new THREE.PointLight(0xffcb80, 9.5, 13, 1.7);
  yardLight.position.set(-10.4, 2.52, -12.7);
  group.add(lampMount, lampArm, lampShade, lampBulb, yardLight);

  // ── Zwei Mülltonnen am Gehweg links vor dem Hinterausgang (außerhalb des Fahrwegs)
  for (const [bx, bz, rot] of [
    [-15.1, -12.52, 0.06],
    [-15.85, -12.55, -0.04],
  ]) {
    const bin = new THREE.Group();
    bin.position.set(bx, 0, bz);
    bin.rotation.y = rot;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.88, 0.56), matBinBody);
    body.position.y = 0.44;
    body.castShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.6), matBinLid);
    lid.position.y = 0.91;
    bin.add(body, lid);
    group.add(bin);
  }

  return group;
}
