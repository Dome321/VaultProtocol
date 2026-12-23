import * as THREE from 'three';
import { createArtPaintingModel } from './paintings';
import type { Vec3 } from '../../core/math';
import { createSingleMonitorTexture, getMaterial, type ScreenKind } from '../materials';
import { addInstancedBoxes, type InstanceSpec } from './instancing';
import { createLootBagModel } from './lootBag';
import { batchStaticGroup } from './staticBatch';

/**
 * Spezialmodelle ohne Z-Fighting (alle aufgesetzten Elemente mit >= 0,01–0,02 m physischem Abstand):
 * - Tresortür (`createSafe` / `createVaultDoorModel`): abgesetzte runde Stahltür mit Spalt, Riegeln,
 *   Speichen-Handrad, Scharnieren & außen auf dem Rahmen montiertem Zahlenfeld + Status-LED
 * - Monitorwand (`createMonitor` / `createMonitorWallModel`): 6 einzeln gerahmte Monitore mit eingelassener
 *   Displayfläche & unterschiedlichen prozeduralen Bildschirminhalten
 * - Schlüsselkarte, Schreibtischlampe, Geld-/Goldstapel & Fluchtwagen
 */

const matDarkSteel = new THREE.MeshStandardMaterial({ color: 0x262d37, roughness: 0.44, metalness: 0.78 });
/** Innenseite des Türblatts: matt, sonst wirkt die offene Tür wie eine schwarze Fläche. */
const matDoorInner = new THREE.MeshStandardMaterial({ color: 0x76818d, roughness: 0.7, metalness: 0.15 });
const matDoorRib = new THREE.MeshStandardMaterial({ color: 0x55606c, roughness: 0.65, metalness: 0.2 });
const matFrameSteel = new THREE.MeshStandardMaterial({ color: 0x353e4b, roughness: 0.48, metalness: 0.72 });
const matChrome = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.18, metalness: 0.94 });
const matBrass = new THREE.MeshStandardMaterial({ color: 0xc9a246, roughness: 0.3, metalness: 0.88 });
const matKeypadBody = new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.65, metalness: 0.3 });
const matKeypadFace = new THREE.MeshStandardMaterial({ color: 0x2f3a4a, roughness: 0.55, metalness: 0.25 });
const matBill = new THREE.MeshStandardMaterial({ color: 0x39764a, roughness: 0.86, metalness: 0.02 });
const matBillBand = new THREE.MeshStandardMaterial({ color: 0xe6dec3, roughness: 0.82, metalness: 0.02 });
const matGold = new THREE.MeshStandardMaterial({
  color: 0xf4c430,
  roughness: 0.22,
  metalness: 0.92,
  emissive: 0x3a2800,
  emissiveIntensity: 0.16,
});

/**
 * Tresor / Tresortür ohne Z-Fighting:
 * - Rahmen als offene Zarge, minimal schmaler als die Wandöffnung (kein Flackern an den Wandkanten)
 * - Kantiges Türblatt mit 1 cm Spalt vor der Rahmenfront, schwenkt beim Öffnen vollständig aus dem Durchgang
 * - Zahlenfeld & LED sitzen sauber auf dem rechten Rahmenstreifen AUSSERHALB des Türkreises!
 */
export function createVaultDoorModel(size: Vec3): VaultDoorVisual {
  const group = new THREE.Group();
  const steelMat = getMaterial('vault-steel', 1, 1);

  // 1) Stahlrahmen als Zarge (zwei Pfosten + Sturz): die Mitte ist offen, nach dem Öffnen bleibt nichts im Durchgang stehen
  const frameDepth = Math.min(0.44, size.z - 0.06);
  const bezelZ = -frameDepth / 2 - 0.02;
  const jambW = 0.26;
  const lintelBottom = 0.84;
  const addFrame = (w: number, h: number, d: number, z: number, mat: THREE.Material): void => {
    const jamb = Math.min(jambW, w / 4);
    const parts: [number, number, number, number][] = [
      [jamb, h, -w / 2 + jamb / 2, 0],
      [jamb, h, w / 2 - jamb / 2, 0],
      [w - 2 * jamb, h / 2 - lintelBottom, 0, (h / 2 + lintelBottom) / 2],
    ];
    for (const [pw, ph, px, py] of parts) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, d), mat);
      m.position.set(px, py, z);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
  };
  addFrame(size.x - 0.02, size.y - 0.02, frameDepth, 0, matDarkSteel);
  // 2) Gefaste Rahmenfront auf der Hallenseite (-Z)
  addFrame(size.x - 0.06, size.y - 0.06, 0.04, bezelZ, matFrameSteel);

  // 3) Scharnier-Pivot links (x = -0.84) für 3-s-Drehung + 4 sequenzielle Verriegelungsbolzen (A43)
  const hingeX = -0.84;
  const hingeZ = bezelZ - 0.065;
  const doorPivot = new THREE.Group();
  doorPivot.position.set(hingeX, 0, hingeZ);
  group.add(doorPivot);

  const doorRadius = 0.74;
  const doorThickness = 0.1;
  const doorCenterZ = bezelZ - 0.02 - 0.012 - doorThickness / 2; // = -0.322
  const doorFrontZ = doorCenterZ - doorThickness / 2; // = -0.372
  const relX = -0.04 - hingeX;
  const relCenterZ = doorCenterZ - hingeZ;
  const relFrontZ = doorFrontZ - hingeZ;

  // Kantiges Türblatt: deckt die Öffnung samt Rand ab und schwenkt komplett mit
  const leafH = size.y / 2 - 0.03 + lintelBottom + 0.01;
  const leafY = lintelBottom + 0.01 - leafH / 2;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.5, leafH, doorThickness), steelMat);
  leaf.position.set(relX, leafY, relCenterZ);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  doorPivot.add(leaf);

  // Innenblock hinter dem Türblatt (sitzt geschlossen mit Spiel in der Zarge)
  const plug = new THREE.Mesh(new THREE.BoxGeometry(1.3, leafH - 0.16, 0.13), matDoorInner);
  const plugZ = relCenterZ + doorThickness / 2 + 0.065;
  plug.position.set(relX, leafY, plugZ);
  plug.castShadow = true;
  doorPivot.add(plug);
  // Riegelwerk auf der Innenseite: Querträger und Gestänge
  for (const y of [-0.36, 0, 0.36]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.12, 0.03), matDoorRib);
    beam.position.set(relX, leafY + y * leafH, plugZ + 0.078);
    doorPivot.add(beam);
  }
  const rod = new THREE.Mesh(new THREE.BoxGeometry(0.07, leafH * 0.72, 0.03), matDoorRib);
  rod.position.set(relX + 0.4, leafY, plugZ + 0.105);
  doorPivot.add(rod);

  // Aufgesetzte Panzerrippen oben und unten
  for (const ry of [0.62, -0.95]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.12, 0.03), matDarkSteel);
    rib.position.set(relX, ry, relFrontZ - 0.015);
    doorPivot.add(rib);
  }

  // 4 markante Chrom-Verriegelungsbolzen via 1 InstancedMesh rechts am Riegelrand
  const boltYs = [0.46, 0.14, -0.18, -0.5];
  const boltXOut = relX + doorRadius + 0.02;
  const boltXIn = relX + doorRadius - 0.11;
  const boltInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.056, 0.056), matChrome, boltYs.length);
  boltInst.userData.noBatch = true;
  const boltDummy = new THREE.Object3D();
  for (let i = 0; i < boltYs.length; i++) {
    boltDummy.position.set(boltXOut, boltYs[i], relCenterZ + 0.015);
    boltDummy.updateMatrix();
    boltInst.setMatrixAt(i, boltDummy.matrix);
  }
  boltInst.instanceMatrix.needsUpdate = true;
  doorPivot.add(boltInst);

  // 4) Metallisches Speichen-Handrad mit Griffknauf deutlich vor der Türfläche
  const wheelZ = relFrontZ - 0.095;
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(relX, -0.04, wheelZ);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.095, 14), matDarkSteel);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0, 0, 0.048);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.026, 12, 24), matChrome);
  const wheelKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.075, 10), matBrass);
  wheelKnob.rotation.x = Math.PI / 2;
  wheelKnob.position.set(0.26, 0, -0.042);
  wheelGroup.add(hub, wheelRim, wheelKnob);

  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.52, 8), matChrome);
    spoke.rotation.z = (i * Math.PI) / 4;
    wheelGroup.add(spoke);
  }
  doorPivot.add(wheelGroup);

  // 5) Massives Doppelscharnier links am Rahmen (x = -0.84, klar außerhalb der Türscheibe)
  for (const y of [-0.52, 0.44]) {
    const hingePin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.28, 12), matDarkSteel);
    hingePin.position.set(-0.84, y, bezelZ - 0.065);
    const hingeArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.055), matFrameSteel);
    hingeArm.position.set(-0.75, y, bezelZ - 0.065);
    group.add(hingePin, hingeArm);
  }

  // 6) Zahlenfeld & Status-LED auf dem RECHTEN Rahmenstreifen (x = +0.83 → 13 cm Abstand zur runden Tür!)
  const kpX = 0.83;
  const kpY = -0.08;
  const kpBackZ = bezelZ - 0.02 - 0.008; // 8mm vor Rahmenfront
  const kpDepth = 0.045;
  const kpCenterZ = kpBackZ - kpDepth / 2;
  const kpFrontZ = kpBackZ - kpDepth;

  const keypadBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, kpDepth), matKeypadBody);
  keypadBody.position.set(kpX, kpY, kpCenterZ);

  const keypadPad = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.14, 0.012), matKeypadFace);
  keypadPad.position.set(kpX, kpY - 0.04, kpFrontZ - 0.008);

  // 9 winzige Tasten via Instancing
  const btnSpecs: InstanceSpec[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      btnSpecs.push({ x: kpX + (c - 1) * 0.036, y: kpY - 0.04 + (1 - r) * 0.038, z: kpFrontZ - 0.018 });
    }
  }
  addInstancedBoxes(group, new THREE.BoxGeometry(0.026, 0.026, 0.008), matChrome, btnSpecs);

  // Status-LED (rot verriegelt → gelb/orange bei Zeitschloss) sauber 1,2 cm vor Gehäusefront
  const statusLedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  statusLedMat.userData.dynamicMat = true;
  const statusLed = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.026, 0.014), statusLedMat);
  statusLed.position.set(kpX, kpY + 0.095, kpFrontZ - 0.012);

  // 7) Digitales Zeitschloss-Display oben auf der Rahmenfront (y = +0.98, z = bezelZ - 0.048, null Z-Fighting)
  const tlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.05), matKeypadBody);
  tlHousing.position.set(0, 0.98, bezelZ - 0.045);

  const tlCanvas = document.createElement('canvas');
  tlCanvas.width = 256;
  tlCanvas.height = 96;
  const tlCtx = tlCanvas.getContext('2d')!;
  const tlTex = new THREE.CanvasTexture(tlCanvas);
  tlTex.colorSpace = THREE.SRGBColorSpace;

  const tlFaceMat = new THREE.MeshBasicMaterial({
    map: tlTex,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  tlFaceMat.userData.dynamicMat = true;
  const tlFace = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.19), tlFaceMat);
  tlFace.position.set(0, 0.98, bezelZ - 0.078);
  tlFace.rotation.y = Math.PI; // blickt Richtung Schalterhalle (-Z)

  // Leuchtring um das Handrad (unsichtbar im Ruhemodus, pulsiert orange während Zeitschloss)
  const tlRingMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  tlRingMat.userData.dynamicMat = true;
  const tlRing = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.016, 10, 28), tlRingMat);
  tlRing.position.set(relX, -0.04, relFrontZ - 0.08);
  tlRing.visible = false;
  doorPivot.add(tlRing);

  let lastDrawKey = '';
  let openTimer = -1;
  const drawTimelockDisplay = (remaining: number | null, duration: number) => {
    const secs = remaining !== null ? Math.max(0, Math.ceil(remaining)) : -1;
    const opened = openTimer >= 0;
    const key = opened ? 'offen' : `${secs}`;
    if (key === lastDrawKey) return;
    lastDrawKey = key;

    tlCtx.fillStyle = '#0c1118';
    tlCtx.fillRect(0, 0, 256, 96);

    if (secs < 0 || opened) {
      tlCtx.strokeStyle = opened ? '#14532d' : '#7f1d1d';
      tlCtx.lineWidth = 4;
      tlCtx.strokeRect(4, 4, 248, 88);
      tlCtx.fillStyle = opened ? '#3ecf6e' : '#ef4444';
      tlCtx.font = 'bold 26px Consolas, monospace';
      tlCtx.textAlign = 'center';
      tlCtx.textBaseline = 'middle';
      tlCtx.fillText(opened ? 'OFFEN' : 'VERRIEGELT', 128, 48);
    } else {
      const ratio = duration > 0 ? Math.max(0, Math.min(1, 1 - (remaining ?? 0) / duration)) : 1;
      const urgent = secs <= 5;
      const accent = urgent ? '#3ecf6e' : '#f59e0b';
      tlCtx.strokeStyle = accent;
      tlCtx.lineWidth = 4;
      tlCtx.strokeRect(4, 4, 248, 88);

      tlCtx.fillStyle = '#94a3b8';
      tlCtx.font = "bold 14px 'Barlow Condensed', sans-serif";
      tlCtx.textAlign = 'center';
      tlCtx.fillText('ZEITSCHLOSS AKTIV', 128, 22);

      const m = Math.floor(secs / 60);
      const sStr = String(secs % 60).padStart(2, '0');
      tlCtx.fillStyle = accent;
      tlCtx.font = 'bold 38px Consolas, monospace';
      tlCtx.fillText(`${m}:${sStr}`, 128, 56);

      // Fortschrittsbalken unten
      tlCtx.fillStyle = 'rgba(255,255,255,0.12)';
      tlCtx.fillRect(16, 76, 224, 10);
      tlCtx.fillStyle = accent;
      tlCtx.fillRect(16, 76, Math.round(224 * ratio), 10);
    }
    tlTex.needsUpdate = true;
  };
  drawTimelockDisplay(null, 0);

  group.add(keypadBody, keypadPad, statusLed, tlHousing, tlFace);

  doorPivot.userData.noBatch = true;
  wheelGroup.userData.noBatch = true;
  batchStaticGroup(group, { includeInstanced: true, mergeVertexColors: true, mergeMetalIntoMatte: true, unifyFlatShading: true, preserveLocalOrigin: true });
  batchStaticGroup(doorPivot, { includeInstanced: true, mergeVertexColors: true, mergeMetalIntoMatte: true, unifyFlatShading: true, preserveLocalOrigin: true });
  batchStaticGroup(wheelGroup, { includeInstanced: true, mergeVertexColors: true, mergeMetalIntoMatte: true, unifyFlatShading: true, forceCastShadow: false, preserveLocalOrigin: true });

  const BOLT_TIME = 0.9; // 4 Bolzen fahren nacheinander ein
  const SWING_TIME = 3.0; // danach 3,0 s Drehung um Scharnierkante

  const triggerOpen = () => {
    if (openTimer < 0) openTimer = 0;
    // Nach dem Öffnen aktualisiert niemand mehr das Zeitschloss → Anzeige hier endgültig setzen
    drawTimelockDisplay(null, 0);
    statusLedMat.color.setHex(0x3ecf6e);
    tlRingMat.opacity = 0;
    tlRing.visible = false;
  };

  const updateOpen = (dt: number) => {
    if (openTimer < 0 || openTimer >= BOLT_TIME + SWING_TIME) return;
    openTimer = Math.min(BOLT_TIME + SWING_TIME, openTimer + dt);

    // Phase 1: Handrad dreht & 4 Verriegelungsbolzen fahren nacheinander ein
    const boltPhase = Math.min(1, openTimer / BOLT_TIME);
    wheelGroup.rotation.z = boltPhase * Math.PI * 1.5;
    for (let i = 0; i < boltYs.length; i++) {
      const t = Math.max(0, Math.min(1, (boltPhase - i * 0.2) / 0.35));
      boltDummy.position.set(boltXOut + (boltXIn - boltXOut) * t, boltYs[i], relCenterZ + 0.015);
      boltDummy.updateMatrix();
      boltInst.setMatrixAt(i, boltDummy.matrix);
    }
    boltInst.instanceMatrix.needsUpdate = true;

    // Phase 2: 3-s-Drehung um Scharnierachse (easeOutCubic)
    if (openTimer > BOLT_TIME) {
      const swingT = (openTimer - BOLT_TIME) / SWING_TIME;
      const ease = 1 - Math.pow(1 - swingT, 3);
      doorPivot.rotation.y = Math.PI * 0.5 * ease; // in den Raum vor dem Tresor; Maß wie `openLeaf` in vaultLeaf.ts
    }
  };

  const setTimelock = (remaining: number | null, duration: number, nowMs: number) => {
    drawTimelockDisplay(remaining, duration);
    if (remaining !== null && remaining > 0) {
      const pulse = 0.55 + 0.45 * Math.sin(nowMs / (remaining <= 5 ? 110 : 280));
      const col = remaining <= 5 ? 0x3ecf6e : 0xf59e0b;
      statusLedMat.color.setHex(pulse > 0.45 ? col : 0x451a03);
      tlRingMat.color.setHex(col);
      tlRingMat.opacity = 0.35 + pulse * 0.55;
      tlRing.visible = true;
    } else {
      statusLedMat.color.setHex(openTimer >= 0 ? 0x3ecf6e : 0xef4444);
      tlRingMat.opacity = 0;
      tlRing.visible = false;
    }
  };

  return { group, leaf: doorPivot, wheel: wheelGroup, setTimelock, triggerOpen, updateOpen };
}

export interface VaultDoorVisual {
  group: THREE.Group;
  /** Schwenkendes Türblatt und Handrad darauf. */
  leaf: THREE.Group;
  wheel: THREE.Group;
  setTimelock(remaining: number | null, duration: number, nowMs: number): void;
  triggerOpen(): void;
  updateOpen(dt: number): void;
}

/** Alias für die modulare Tresor-Fabrik mit Zeitschloss-Steuerung. */
export const createSafe = createVaultDoorModel;

interface AnimatedMonitorEntry {
  screenMat: THREE.MeshStandardMaterial;
  scanBar: THREE.Mesh | null;
  ledMat: THREE.MeshBasicMaterial | null;
  baseKind: ScreenKind;
  halfH: number;
  online: boolean;
  powered: boolean;
  offset: number;
}

const CAM_CYCLE_KINDS: ScreenKind[] = ['cam-lobby', 'cam-vault', 'cam-office', 'floorplan'];
const animatedMonitors: AnimatedMonitorEntry[] = [];

export function clearAnimatedMonitors(): void {
  animatedMonitors.length = 0;
}

/**
 * Aktualisiert alle Monitore (scrollende Scanline, 4-s-Kamerabildwechsel & LED-Takt) (A42).
 */
export function updateAnimatedMonitors(nowMs: number, powerOn: boolean): void {
  const camCycle = Math.floor(nowMs / 4000);
  for (let i = 0; i < animatedMonitors.length; i++) {
    const m = animatedMonitors[i];
    if (!powerOn || !m.powered) {
      if (m.scanBar) m.scanBar.visible = false;
      continue;
    }
    if (m.scanBar) {
      m.scanBar.visible = true;
      const t = ((nowMs * 0.00045 + m.offset) % 1) * 2 - 1;
      m.scanBar.position.y = t * m.halfH;
    }

    if (m.online && m.baseKind.startsWith('cam-')) {
      const targetKind = CAM_CYCLE_KINDS[(camCycle + i) % CAM_CYCLE_KINDS.length];
      const nextTex = createSingleMonitorTexture(targetKind, true);
      if (m.screenMat.map !== nextTex) {
        m.screenMat.map = nextTex;
        m.screenMat.emissiveMap = nextTex;
        m.screenMat.needsUpdate = true;
      }
      if (m.ledMat) {
        const withinSwitch = nowMs % 4000 < 220;
        m.ledMat.color.setHex(withinSwitch ? 0xfbbf24 : 0x3ecf6e);
      }
    } else if (m.online && m.ledMat) {
      m.ledMat.color.setHex(((Math.floor(nowMs / 350) + i) % 3 === 0) ? 0x38bdf8 : 0x3ecf6e);
    }
  }
}

/**
 * Einzelner Monitor mit realistischem Gehäuse, physisch vertieftem Rahmen (Bezel)
 * und sauber versetzter, lebendig animierter Displayfläche (kein Z-Fighting!).
 */
export function createMonitor(
  width: number,
  height: number,
  screenKind: ScreenKind,
  compact = false,
): { group: THREE.Group; setOnline(online: boolean, powered?: boolean): void } {
  const group = new THREE.Group();
  const depth = 0.065;
  const border = 0.038;

  // Rückseitiges Gehäuse
  const backBody = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth * 0.65), matDarkSteel);
  backBody.position.z = depth * 0.32;
  backBody.castShadow = true;
  group.add(backBody);

  // 4 physische Bezel-Rahmenleisten vorne (-Z) via Instancing (4 → 2 Draw-Calls pro Monitor)
  const frameZ = -0.014;
  const frameDepth = 0.03;
  const unitBox = new THREE.BoxGeometry(1, 1, frameDepth);
  addInstancedBoxes(group, unitBox, matKeypadBody, [
    { x: 0, y: height / 2 - border / 2, z: frameZ, sx: width, sy: border },
    { x: 0, y: -height / 2 + (border * 1.25) / 2, z: frameZ, sx: width, sy: border * 1.25 },
    { x: -width / 2 + border / 2, y: 0, z: frameZ, sx: border, sy: height - border * 2 },
    { x: width / 2 - border / 2, y: 0, z: frameZ, sx: border, sy: height - border * 2 },
  ]);

  // Eingelassene Displayfläche (sauber bei z = -0.004 → 4 mm vor backBody, 2,5 cm hinter Bezel-Front!)
  const texOn = createSingleMonitorTexture(screenKind, true);
  const screenMat = new THREE.MeshStandardMaterial({
    map: texOn,
    emissive: 0x38bdf8,
    emissiveMap: texOn,
    emissiveIntensity: 0.62,
    roughness: 0.22,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  screenMat.userData.dynamicMat = true;
  const screenH = height - border * 2.3;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(width - border * 2.05, screenH), screenMat);
  screen.position.set(0, border * 0.12, -0.005);
  screen.rotation.y = Math.PI;
  group.add(screen);

  // Bewegte Scanline/Bildschirmschoner-Zeile + Status-LED (im MonitorWall-Verbund kompakt)
  let scanBar: THREE.Mesh | null = null;
  let ledMat: THREE.MeshBasicMaterial | null = null;
  if (!compact) {
    scanBar = new THREE.Mesh(
      new THREE.PlaneGeometry(width - border * 2.2, 0.026),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    scanBar.position.set(0, border * 0.12, -0.008);
    scanBar.rotation.y = Math.PI;
    scanBar.userData.noBatch = true;
    group.add(scanBar);

    ledMat = new THREE.MeshBasicMaterial({ color: 0x3ecf6e });
    ledMat.userData.dynamicMat = true;
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.01, 0.01), ledMat);
    led.position.set(width / 2 - 0.08, -height / 2 + 0.024, frameZ - frameDepth / 2 - 0.005);
    group.add(led);
  }

  const entry: AnimatedMonitorEntry = {
    screenMat,
    scanBar,
    ledMat,
    baseKind: screenKind,
    halfH: screenH * 0.44,
    online: true,
    powered: true,
    offset: (animatedMonitors.length * 0.29) % 1,
  };
  animatedMonitors.push(entry);

  const setOnline = (online: boolean, powered = true) => {
    entry.online = online;
    entry.powered = powered;
    if (!powered) {
      screenMat.map = null;
      screenMat.emissiveMap = null;
      screenMat.color.setHex(0x05070a);
      screenMat.emissive.setHex(0x000000);
      screenMat.emissiveIntensity = 0;
      screenMat.needsUpdate = true;
      if (ledMat) ledMat.color.setHex(0x0a0d12);
      if (scanBar) scanBar.visible = false;
      return;
    }
    const tex = createSingleMonitorTexture(screenKind, online);
    screenMat.color.setHex(0xffffff);
    screenMat.map = tex;
    screenMat.emissiveMap = tex;
    screenMat.emissive.setHex(online ? 0x38bdf8 : 0xef4444);
    screenMat.emissiveIntensity = online ? 0.62 : 0.26;
    screenMat.needsUpdate = true;
    if (ledMat) ledMat.color.setHex(online ? 0x3ecf6e : 0xef4444);
  };

  return { group, setOnline };
}

/**
 * Monitorwand im Sicherheitsraum: Wandträgerschiene + 6 einzeln gerahmte Monitore (3×2)
 * mit unterschiedlichen Live-Ansichten & Kabelkanal zur Konsole.
 */
export function createMonitorWallModel(size: Vec3): { group: THREE.Group; setOnline(online: boolean, powered?: boolean): void } {
  const group = new THREE.Group();

  // Wand-Montageschiene + vertikale Stützen via Instancing
  addInstancedBoxes(group, new THREE.BoxGeometry(size.x - 0.18, 0.08, 0.06), matDarkSteel, [
    { x: 0, y: 0.36, z: 0.09 },
    { x: 0, y: -0.36, z: 0.09 },
  ]);

  // Kabelkanal nach unten hinter das Monitorpult
  const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.07), matKeypadBody);
  conduit.position.set(0, -0.65, 0.09);
  group.add(conduit);

  const kinds: ScreenKind[] = ['cam-lobby', 'cam-vault', 'floorplan', 'cam-office', 'telemetry', 'console-log'];
  const monitors: { setOnline(online: boolean, powered?: boolean): void }[] = [];

  const cols = 3;
  const rows = 2;
  const gapX = 0.09;
  const gapY = 0.08;
  const monW = (size.x - gapX * (cols + 1)) / cols;
  const monH = (size.y - gapY * (rows + 1)) / rows;

  const ledInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.022, 0.01, 0.01), new THREE.MeshBasicMaterial({ color: 0xffffff }), rows * cols);
  ledInst.userData.noBatch = true;
  const ledDummy = new THREE.Object3D();
  const ledCol = new THREE.Color(0x3ecf6e);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const mon = createMonitor(monW, monH, kinds[idx], true);
      const mx = -size.x / 2 + gapX + monW / 2 + c * (monW + gapX);
      const my = size.y / 2 - gapY - monH / 2 - r * (monH + gapY);
      mon.group.position.set(mx, my, 0.01);
      if (c === 0) mon.group.rotation.y = -0.07;
      if (c === 2) mon.group.rotation.y = 0.07;
      group.add(mon.group);
      monitors.push(mon);
      ledDummy.position.set(mx + monW / 2 - 0.08, my - monH / 2 + 0.024, -0.027);
      ledDummy.updateMatrix();
      ledInst.setMatrixAt(idx, ledDummy.matrix);
      ledInst.setColorAt(idx, ledCol);
    }
  }
  ledInst.instanceMatrix.needsUpdate = true;
  if (ledInst.instanceColor) ledInst.instanceColor.needsUpdate = true;
  group.add(ledInst);

  batchStaticGroup(group, { includeInstanced: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false, preserveLocalOrigin: true });

  const setOnline = (online: boolean, powered = true) => {
    for (let i = 0; i < monitors.length; i++) {
      monitors[i].setOnline(online, powered);
      ledCol.setHex(!powered ? 0x0a0d12 : online ? 0x3ecf6e : 0xef4444);
      ledInst.setColorAt(i, ledCol);
    }
    if (ledInst.instanceColor) ledInst.instanceColor.needsUpdate = true;
  };

  return { group, setOnline };
}

/** Schlüsselkarte mit Magnetstreifen, Chip, Lanyard-Clip & deutlichem Cyan-Akzent (null Z-Fighting). */
export function createKeycardModel(): THREE.Group {
  const group = new THREE.Group();

  const card = new THREE.Mesh(
    new THREE.BoxGeometry(0.21, 0.012, 0.13),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.28,
      metalness: 0.35,
      emissive: 0x1274b8,
      emissiveIntensity: 0.95,
    }),
  );
  card.position.y = 0.012;
  card.rotation.y = 0.35;

  const chip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.005, 0.032), matBrass);
  chip.position.set(-0.046, 0.023, 0.012);
  chip.rotation.y = 0.35;

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.005, 0.024), matChrome);
  stripe.position.set(0.01, 0.023, -0.034);
  stripe.rotation.y = 0.35;

  // Kleiner Signal-Clip & Schlüsselband-Ansatz (besser erkennbar aus Schrägwinkel)
  const clip = new THREE.Mesh(
    new THREE.BoxGeometry(0.034, 0.018, 0.034),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.4, emissive: 0x78350f, emissiveIntensity: 0.45 }),
  );
  clip.position.set(0.095, 0.016, 0.036);
  clip.rotation.y = 0.35;

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.15, 0.195, 28),
    new THREE.MeshBasicMaterial({
      color: 0x56ccf2,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.007;

  // Dezentes lokales Cyan-Licht, damit die Karte auch in dunklen Ecken/Schubladen sofort ins Auge fällt
  const glow = new THREE.PointLight(0x38bdf8, 0.22, 1.6, 2);
  glow.position.set(0, 0.16, 0);

  group.add(card, chip, stripe, clip, halo, glow);
  batchStaticGroup(group, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
  return group;
}

/** Klassische Bankier-Schreibtischlampe (exakt bodenbündig ab y = 0). */
export function createDeskLampModel(): THREE.Group {
  const group = new THREE.Group();

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.028, 16), matBrass);
  base.position.y = 0.014;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.32, 10), matBrass);
  stem.position.set(0, 0.17, -0.02);
  stem.rotation.x = 0.14;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.16, 10), matBrass);
  arm.position.set(0, 0.34, 0.045);
  arm.rotation.x = Math.PI / 3;

  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.135, 0.115, 16, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x1b6d4a,
      roughness: 0.32,
      metalness: 0.2,
      emissive: 0x12402c,
      emissiveIntensity: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  shade.position.set(0, 0.365, 0.11);
  shade.rotation.x = 0.24;

  const bulb = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8),
    new THREE.MeshStandardMaterial({ color: 0x3d321c, emissive: 0xffebb5, emissiveIntensity: 1.28, roughness: 0.45 }),
  );
  bulb.position.set(0, 0.335, 0.11);

  group.add(base, stem, arm, shade, bulb);
  batchStaticGroup(group, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
  return group;
}

/** Geld-Koffer mit sauber aufliegenden Banknoten-Bündeln ODER schwerer Goldbarren-Tresorwagen (exakt y = 0). */
export function createLootPileModel(kind: 'cash' | 'gold'): THREE.Group {
  const group = new THREE.Group();
  if (kind === 'cash') {
    // Geöffneter Alu-Geldkoffer als solide Unterlage (liegt bündig auf dem Tresorregal!)
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.4), matDarkSteel);
    tray.position.y = 0.0275;
    tray.castShadow = true;
    tray.receiveShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.36), matFrameSteel);
    lid.position.set(0, 0.19, -0.2);
    lid.rotation.x = -1.28;
    group.add(tray, lid);

    const billSpecs: InstanceSpec[] = [];
    const bandSpecs: InstanceSpec[] = [];
    for (let layer = 0; layer < 2; layer++) {
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j < 2; j++) {
          const bx = (i - 0.5) * 0.22;
          const by = 0.08 + layer * 0.062;
          const bz = (j - 0.5) * 0.14;
          const ry = (i - j) * 0.05;
          billSpecs.push({ x: bx, y: by, z: bz, ry });
          bandSpecs.push({ x: bx, y: by, z: bz, ry });
        }
      }
    }
    addInstancedBoxes(group, new THREE.BoxGeometry(0.185, 0.054, 0.095), matBill, billSpecs);
    addInstancedBoxes(group, new THREE.BoxGeometry(0.044, 0.058, 0.101), matBillBand, bandSpecs);
  } else {
    // Schwerer Tresor-Rollwagen auf 4 Rollen (exakt bodenbündig ab y = 0!)
    const wheelGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.38, -0.24],
      [0.38, -0.24],
      [-0.38, 0.24],
      [0.38, 0.24],
    ]) {
      const wheel = new THREE.Mesh(wheelGeo, matKeypadBody);
      wheel.position.set(wx, 0.055, wz);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.045), matDarkSteel);
      leg.position.set(wx, 0.31, wz);
      group.add(wheel, leg);
    }

    // Untere & obere Stahlplattform des Tresorwagens (Oberkante bei y = 0.56)
    const lowerDeck = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.035, 0.62), matFrameSteel);
    lowerDeck.position.y = 0.16;
    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.64), matDarkSteel);
    upperDeck.position.y = 0.535;
    upperDeck.castShadow = true;
    upperDeck.receiveShadow = true;
    // Schiebegriff seitlich
    const pushBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.6, 10), matChrome);
    pushBar.rotation.x = Math.PI / 2;
    pushBar.position.set(0.49, 0.72, 0);
    for (const pz of [-0.26, 0.26]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 8), matChrome);
      strut.position.set(0.47, 0.63, pz);
      group.add(strut);
    }
    group.add(lowerDeck, upperDeck, pushBar);

    // Glänzende Goldbarren-Pyramide fest auf der oberen Plattform (y = 0.56) via Instancing
    const barSpecs: InstanceSpec[] = [];
    const rows = [
      { count: 3, y: 0.598, zOff: [-0.145, 0, 0.145] },
      { count: 2, y: 0.674, zOff: [-0.072, 0.072] },
      { count: 1, y: 0.75, zOff: [0] },
    ];
    for (const r of rows) {
      for (const z of r.zOff) {
        for (let i = 0; i < r.count; i++) {
          barSpecs.push({ x: (i - (r.count - 1) / 2) * 0.25, y: r.y, z });
        }
      }
    }
    addInstancedBoxes(group, new THREE.BoxGeometry(0.22, 0.074, 0.11), matGold, barSpecs, true);
  }
  batchStaticGroup(group, { includeInstanced: true, preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
  return group;
}

/**
 * Wertpapiere / Inhaber-Anleihen („Zettel mit Wert“) in einer offenen Leder-Sammelmappe.
 * Bodenbündig ab y = 0, gestaffelte Höhen gegen Z-Fighting.
 */
export function createValuableBondsModel(): THREE.Group {
  const g = new THREE.Group();

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 176;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#eee6d1';
  ctx.fillRect(0, 0, 256, 176);
  ctx.strokeStyle = '#2b5942';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 160);
  ctx.strokeStyle = '#b48a34';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 224, 144);
  ctx.fillStyle = '#1f4030';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('INHABER-ANLEIHE', 46, 50);
  ctx.font = 'bold 28px Georgia, serif';
  ctx.fillText('50.000 $', 64, 98);
  ctx.fillStyle = '#5a635e';
  ctx.font = '11px Consolas, monospace';
  ctx.fillText('SERIE A-0492 · ZENTRALBANK', 34, 134);
  // Goldsiegel
  ctx.fillStyle = '#d4a63a';
  ctx.beginPath();
  ctx.arc(204, 122, 18, 0, Math.PI * 2);
  ctx.fill();

  const bondTex = new THREE.CanvasTexture(canvas);
  bondTex.colorSpace = THREE.SRGBColorSpace;
  const bondMat = new THREE.MeshStandardMaterial({
    map: bondTex,
    roughness: 0.88,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Offene dunkelgrüne Leder-Dokumentenmappe
  const folder = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.024, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x1e382b, roughness: 0.84 }),
  );
  folder.position.y = 0.012;
  folder.castShadow = true;
  g.add(folder);

  // 3 sauber gestaffelte Wertpapiere (≥ 4 mm über Mappe)
  for (let i = 0; i < 3; i++) {
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.005, 0.25), bondMat);
    sheet.position.set((i - 1) * 0.018, 0.031 + i * 0.008, (i - 1) * 0.012);
    sheet.rotation.y = (i - 1) * 0.1;
    g.add(sheet);
  }
  batchStaticGroup(g, { preserveLocalOrigin: true, mergeVertexColors: true, forceCastShadow: false });
  return g;
}

/**
 * Offene Samt-Schmuckschatulle mit Diamanten, Smaragden, Goldring und Luxusuhr (ab y = 0).
 */
export function createJewelryBoxModel(): THREE.Group {
  const g = new THREE.Group();
  const woodBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.1, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x3a2018, roughness: 0.52, metalness: 0.08 }),
  );
  woodBox.position.y = 0.05;
  woodBox.castShadow = true;
  const velvet = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.02, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x6b1426, roughness: 0.96, metalness: 0.0 }),
  );
  velvet.position.y = 0.105;
  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.028, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x3a2018, roughness: 0.52, metalness: 0.08 }),
  );
  lid.position.set(0, 0.21, -0.145);
  lid.rotation.x = -1.25;
  g.add(woodBox, velvet, lid);

  // Funkelnde Edelsteine (Diamant & Smaragd)
  const diamondMat = new THREE.MeshStandardMaterial({
    color: 0xdff6ff,
    roughness: 0.08,
    metalness: 0.35,
    emissive: 0x3a7ca5,
    emissiveIntensity: 0.35,
  });
  const emeraldMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.12,
    metalness: 0.25,
    emissive: 0x0b4a24,
    emissiveIntensity: 0.35,
  });
  for (const [x, z, mat] of [
    [-0.09, 0.03, diamondMat],
    [-0.03, -0.02, diamondMat],
    [0.03, 0.04, emeraldMat],
  ] as [number, number, THREE.Material][]) {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), mat);
    gem.position.set(x, 0.132, z);
    g.add(gem);
  }

  // Goldene Halskette / Ring + Luxus-Armbanduhr
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 8, 16), matGold);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(-0.08, 0.122, -0.04);
  const watchDial = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.016, 14), matGold);
  watchDial.position.set(0.095, 0.126, -0.01);
  const watchFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.018, 14),
    new THREE.MeshStandardMaterial({ color: 0x101824, roughness: 0.2, metalness: 0.6 }),
  );
  watchFace.position.set(0.095, 0.127, -0.01);
  g.add(ring, watchDial, watchFace);

  batchStaticGroup(g, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
  return g;
}

/**
 * Gerahmtes Kunstgemälde (512-px-Canvas + Passepartout + Goldrahmen + Bilderleuchte + Stehlplakette).
 */
export function createPaintingModel(variant: 'landscape' | 'modern' | 'harbor', width = 1.1, height = 0.78): THREE.Group {
  const motif = variant === 'landscape' ? 'mountain' : variant === 'modern' ? 'abstract' : 'harbor';
  return createArtPaintingModel(motif, 'gold', width, height, true, true);
}

/**
 * Realistischer Hinterausgang / Fluchttür an der Außenwand + Ablagematte für gesicherte Taschen
 * (ersetzt das Auto im Gebäudeinneren – Fahrzeuge gehören künftig nach draußen vor das Gebäude!).
 */
export function createExitDoorModel(extractionPos: Vec3): {
  group: THREE.Group;
  setSecuredCount(count: number): void;
  updateBlink(nowMs: number, ready: boolean): void;
} {
  const group = new THREE.Group();
  // An der Südwand bei z = -11.82 platziert (hinter der Fluchtzone x = -13, z = -10)
  group.position.set(extractionPos.x, 0, -11.82);

  // Stahltür-Rahmen + Fluchttür-Blatt mit Panik-Druckstange
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.38, 0.08), matDarkSteel);
  frame.position.set(0, 1.19, 0.04);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.26, 0.05), matFrameSteel);
  doorLeaf.position.set(0, 1.14, 0.075);
  const pushBar = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.065, 0.06), matChrome);
  pushBar.position.set(0, 1.05, 0.125);

  // Leuchtendes grünes FLUCHT/AUSGANG-Schild über der Tür
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 256;
  signCanvas.height = 80;
  const ctx = signCanvas.getContext('2d')!;
  ctx.fillStyle = '#0e4d2d';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 72);
  ctx.fillStyle = '#ecfdf5';
  ctx.font = "bold 34px 'Barlow Condensed', sans-serif";
  ctx.fillText('AUSGANG', 46, 52);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;

  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0x3ecf6e,
    emissiveMap: signTex,
    emissiveIntensity: 0.75,
    roughness: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.06), matDarkSteel);
  signBox.position.set(0, 2.58, 0.06);
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.19), signMat);
  signFace.position.set(0, 2.58, 0.095);

  // Grüne Status-LED neben der Tür
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x3ecf6e });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.04), ledMat);
  led.position.set(0.92, 1.38, 0.05);

  // Ordentliche Beute-Ablage-Palette neben der Fluchttür (x + 1.15, z + 0.55)
  const dropMat = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.03, 0.85),
    new THREE.MeshStandardMaterial({ color: 0x1d232b, roughness: 0.9 }),
  );
  dropMat.position.set(1.35, 0.015, 0.55);

  group.add(frame, doorLeaf, pushBar, signBox, signFace, led, dropMat);

  // Gesicherte Beutetaschen stapeln sich sichtbar auf der Ablagematte neben dem Ausgang
  const securedBags: THREE.Group[] = [];
  const bagOffsets: [number, number, number, 'cash' | 'gold'][] = [
    [1.08, 0.03, 0.55, 'cash'],
    [1.62, 0.03, 0.52, 'cash'],
    [1.35, 0.03, 0.32, 'gold'],
    [1.35, 0.36, 0.54, 'cash'],
  ];
  for (const [bx, by, bz, kind] of bagOffsets) {
    const bag = createLootBagModel(kind);
    bag.position.set(bx, by, bz);
    bag.rotation.y = (bx - 1.35) * 1.1;
    bag.visible = false;
    group.add(bag);
    securedBags.push(bag);
  }

  const setSecuredCount = (count: number) => {
    for (let i = 0; i < securedBags.length; i++) securedBags[i].visible = i < count;
  };

  const updateBlink = (nowMs: number, ready: boolean) => {
    const pulse = 0.55 + 0.45 * Math.sin(nowMs / (ready ? 220 : 650));
    signMat.emissiveIntensity = ready ? 0.65 + pulse * 0.6 : 0.5;
    ledMat.color.setHex(ready ? (pulse > 0.5 ? 0x3ecf6e : 0x86efac) : 0x2a6f4b);
  };

  return { group, setSecuredCount, updateBlink };
}

/**
 * Architektur-Bankschild mit gebürstetem Messingrahmen, Schieferplatte und
 * prozeduraler Typografie (z. B. „FILIALE LINDENHOF“) – exakt vor der Wand montiert ohne Z-Fighting.
 */
export function createBankSignModel(title: string, subtitle = 'SCHALTERHALLE · SCHLIESSFÄCHER'): THREE.Group {
  const group = new THREE.Group();
  const w = 2.8;
  const h = 0.62;

  // Messing-Außenrahmen
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.036), matBrass);
  frame.position.z = 0.018;

  // Schiefer-Trägerplatte (sauber vorgesetzt)
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, 0.022),
    new THREE.MeshStandardMaterial({ color: 0x161d28, roughness: 0.55, metalness: 0.25 }),
  );
  plate.position.z = 0.042;

  // Prozedurale Schild-Textur (scharfe Typografie + feines Bank-Emblem)
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, '#141c28');
  grad.addColorStop(0.5, '#1b2636');
  grad.addColorStop(1, '#131a25');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Feiner Messing-Innenrahmen
  ctx.strokeStyle = '#c9a64b';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 988, 220);

  // Stilisiertes Blatt-/Säulen-Emblem links
  ctx.save();
  ctx.translate(92, 128);
  ctx.strokeStyle = '#d9b85c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d9b85c';
  ctx.fillRect(-20, 14, 40, 6);
  ctx.fillRect(-16, -14, 7, 26);
  ctx.fillRect(-3.5, -14, 7, 26);
  ctx.fillRect(9, -14, 7, 26);
  ctx.beginPath();
  ctx.moveTo(-24, -14);
  ctx.lineTo(0, -30);
  ctx.lineTo(24, -14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Haupttitel per measureText einpassen
  ctx.fillStyle = '#f3e5b8';
  let titleSize = 62;
  while (titleSize > 24) {
    ctx.font = `700 ${titleSize}px Georgia, "Times New Roman", serif`;
    if (ctx.measureText(title).width <= 810) break;
    titleSize -= 2;
  }
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 162, 108, 810);

  // Trennlinie & Untertitel
  ctx.fillStyle = 'rgba(217, 184, 92, 0.55)';
  ctx.fillRect(162, 148, 790, 2);

  ctx.fillStyle = '#9bb0c9';
  let subSize = 24;
  while (subSize > 14) {
    ctx.font = `600 ${subSize}px "Segoe UI", system-ui, sans-serif`;
    if (ctx.measureText(subtitle).width <= 810) break;
    subSize -= 1;
  }
  ctx.fillText(subtitle, 162, 186, 810);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.04, h - 0.04),
    new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.42,
      metalness: 0.18,
      emissive: 0x2a2315,
      emissiveMap: tex,
      emissiveIntensity: 0.28,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  face.position.z = 0.062; // sauberer Mindestabstand 0,009 m vor der Platte (null Z-Fighting)

  // Kleine Messing-Abstandshalter an den Ecken
  const studGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.025, 10);
  studGeo.rotateX(Math.PI / 2);
  for (const [sx, sy] of [
    [-w / 2 + 0.08, h / 2 - 0.08],
    [w / 2 - 0.08, h / 2 - 0.08],
    [-w / 2 + 0.08, -h / 2 + 0.08],
    [w / 2 - 0.08, -h / 2 + 0.08],
  ]) {
    const stud = new THREE.Mesh(studGeo, matBrass);
    stud.position.set(sx, sy, 0.062);
    group.add(stud);
  }

  group.add(frame, plate, face);
  batchStaticGroup(group, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
  return group;
}
