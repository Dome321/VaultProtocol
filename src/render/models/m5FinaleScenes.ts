import * as THREE from 'three';
import type { Vec3 } from '../../core/math';
import { createSoftLightConeMaterial } from '../atmosphere';
import { createStructuredCeiling } from './furnishings';
import { addInstancedBoxes, type InstanceSpec } from './instancing';

/**
 * Mission 9 „Münzamt Nord“ (A14) & Mission 10 „Die Bundesreserve“ – Finale (A15):
 * - A14: Stampfende Prägepressen (animiert, stoppen bei Stromausfall), laufendes Förderband,
 *   Goldpaletten, U-Bahn-Wartungsschacht, glühender Thermit-Durchbruch
 * - A15: Drei unterscheidbare Tresorschichten (Code-Tür, Stahlbeton-Thermit-Tür, durchsichtiges
 *   Tresorgitter mit Zeitschloss-Balken), Lüftungsanlage mit Spül-Effekt, Kanaldeckel-Flucht,
 *   Dachluke + rotierender Flucht-Helikopter bei `routeUnlocked`
 */

export interface StampPressVisual {
  group: THREE.Group;
  update(running: boolean, nowMs: number, phaseOffset: number): void;
}

export interface ConveyorVisual {
  group: THREE.Group;
  update(running: boolean, dt: number): void;
}

export interface EscapeRouteVisual {
  id: string;
  group: THREE.Group;
  sync(unlocked: boolean, nowMs: number): void;
}

export interface VentilationVisual {
  group: THREE.Group;
  sync(purged: boolean, nowMs: number): void;
}

const matIndustrial = new THREE.MeshStandardMaterial({ color: 0x2d3744, roughness: 0.52, metalness: 0.62 });
/** Türplatte: matt genug, um auch im Schatten als Stahl lesbar zu bleiben. */
const matDoorPlate = new THREE.MeshStandardMaterial({ color: 0x5d6875, roughness: 0.65, metalness: 0.2 });
const matDarkSteel = new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.48, metalness: 0.72 });
const matChrome = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.92 });
const matGold = new THREE.MeshStandardMaterial({
  color: 0xf4c430,
  roughness: 0.22,
  metalness: 0.92,
  emissive: 0x3a2800,
  emissiveIntensity: 0.18,
});
const matConcreteHeavy = new THREE.MeshStandardMaterial({ color: 0x4b535e, roughness: 0.92, metalness: 0.08 });
const matWarnYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55, metalness: 0.15 });
const matWoodPallet = new THREE.MeshStandardMaterial({ color: 0x6b4e31, roughness: 0.9 });

// ═════════════════════════════════════════════════════════════════════════════
// A14: Mission 9 „Münzamt Nord“
// ═════════════════════════════════════════════════════════════════════════════

/** Stampfende Prägepresse (`2.2 × 2.5 × 1.8`) – bewegt Stempelkopf solange `running = true`. */
export function createStampPressModel(size: Vec3): StampPressVisual {
  const group = new THREE.Group();
  const baseY = -size.y / 2;

  // Massiver Sockel + 2 Seitenpfeiler + Kopfbrücke
  const base = new THREE.Mesh(new THREE.BoxGeometry(size.x, 0.75, size.z), matIndustrial);
  base.position.y = baseY + 0.375;
  base.castShadow = true;
  base.receiveShadow = true;

  for (const sx of [-size.x * 0.38, size.x * 0.38]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.36, size.y - 0.77, size.z * 0.78), matIndustrial);
    pillar.position.set(sx, baseY + 0.75 + (size.y - 0.75) / 2, 0);
    pillar.castShadow = true;
    group.add(pillar);
  }

  const head = new THREE.Mesh(new THREE.BoxGeometry(size.x, 0.48, size.z), matDarkSteel);
  head.position.y = baseY + size.y - 0.24;
  head.castShadow = true;

  const warnBar = new THREE.Mesh(new THREE.BoxGeometry(size.x + 0.04, 0.14, size.z + 0.04), matWarnYellow);
  warnBar.position.y = baseY + 0.76;

  // Beweglicher Stempelkopf in der Mitte
  const ram = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.5, 0.65, size.z * 0.52), matChrome);
  ram.position.y = baseY + 1.55;

  const ledMat = new THREE.MeshBasicMaterial({ color: 0x3ecf6e });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), ledMat);
  led.position.set(0, baseY + size.y - 0.22, -size.z / 2 - 0.03);

  group.add(base, head, warnBar, ram, led);

  return {
    group,
    update(running: boolean, nowMs: number, phaseOffset: number) {
      if (running) {
        const cycle = (nowMs / 680 + phaseOffset) % 1;
        // Schneller Schlag nach unten, langsames Hochfahren
        const drop = cycle < 0.22 ? cycle / 0.22 : Math.max(0, 1 - (cycle - 0.22) / 0.78);
        ram.position.y = baseY + 1.65 - drop * 0.54;
        ledMat.color.setHex(drop > 0.7 ? 0xfbbf24 : 0x3ecf6e);
      } else {
        ram.position.y = baseY + 1.65;
        ledMat.color.setHex(0xef4444);
      }
    },
  };
}

/** Förderband zwischen den Prägepressen (`9 × 0.9 × 1`) mit bewegten Münz-Trays. */
export function createConveyorBeltModel(size: Vec3): ConveyorVisual {
  const group = new THREE.Group();
  const baseY = -size.y / 2;

  const frame = new THREE.Mesh(new THREE.BoxGeometry(size.x, 0.22, size.z), matDarkSteel);
  frame.position.y = baseY + size.y - 0.14;
  frame.castShadow = true;

  const belt = new THREE.Mesh(
    new THREE.BoxGeometry(size.x - 0.12, 0.04, size.z - 0.16),
    new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.9 }),
  );
  belt.position.y = baseY + size.y - 0.01;

  for (const lx of [-size.x * 0.44, -size.x * 0.15, size.x * 0.15, size.x * 0.44]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, size.y - 0.2, size.z - 0.14), matIndustrial);
    leg.position.set(lx, baseY + (size.y - 0.2) / 2, 0);
    group.add(leg);
  }

  // 5 Münz-Schalen, die über das Band wandern
  const trays: THREE.Mesh[] = [];
  const trayGeo = new THREE.BoxGeometry(0.46, 0.1, 0.56);
  for (let i = 0; i < 5; i++) {
    const t = new THREE.Mesh(trayGeo, matGold);
    t.position.set(-size.x / 2 + 0.9 + i * 1.75, baseY + size.y + 0.06, 0);
    group.add(t);
    trays.push(t);
  }

  group.add(frame, belt);

  return {
    group,
    update(running: boolean, dt: number) {
      if (!running) return;
      for (const t of trays) {
        t.position.x += dt * 1.35;
        if (t.position.x > size.x / 2 - 0.45) t.position.x = -size.x / 2 + 0.45;
      }
    },
  };
}

/** Schwere Goldbarren-Palette im Tresor (Münzamt Nord) – 91 Barren via InstancedMesh. */
export function createGoldPalletModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const baseY = -size.y / 2;

  const pallet = new THREE.Mesh(new THREE.BoxGeometry(size.x, 0.16, size.z), matWoodPallet);
  pallet.position.y = baseY + 0.08;
  pallet.receiveShadow = true;
  group.add(pallet);

  const barSpecs: InstanceSpec[] = [];
  for (let row = 0; row < 3; row++) {
    for (let ix = -3; ix <= 3; ix++) {
      for (let iz = -2; iz <= 2; iz++) {
        if (row === 2 && (Math.abs(ix) > 2 || Math.abs(iz) > 1)) continue;
        barSpecs.push({ x: ix * 0.44, y: baseY + 0.23 + row * 0.15, z: iz * 0.26 });
      }
    }
  }
  addInstancedBoxes(group, new THREE.BoxGeometry(0.36, 0.14, 0.18), matGold, barSpecs, true);
  return group;
}

/** Glühendes Thermit-Schmelzloch nach Durchbruch einer Stahlbetontür. */
export function createThermiteBreachGlow(pos: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, pos.y, pos.z);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 0.92, 24),
    new THREE.MeshBasicMaterial({ color: 0xff6a00, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false }),
  );
  ring.rotation.y = Math.PI / 2;
  const floorGlow = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 18),
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = -pos.y + 0.025;
  group.add(ring, floorGlow);
  return group;
}

export function createMuenzamtDecor(): THREE.Group {
  const group = new THREE.Group();

  // Industriehallen-Decke (40,4 × 28,4 m, y = 4.52)
  group.add(createStructuredCeiling(0, 0, 40.4, 28.4, 4.52, 5.0, 0x363e4a));

  return group;
}

// ═════════════════════════════════════════════════════════════════════════════
// A15: Mission 10 „Die Bundesreserve“ – Finale
// ═════════════════════════════════════════════════════════════════════════════

/** Drei optisch klar unterscheidbare Tresorschichten im Finale (Code-Tür, Stahlbeton-Thermit, Gitter). */
export function createReserveLayerDoor(
  id: 'codeDoor' | 'thermiteDoor' | 'vaultGate',
  size: Vec3,
): THREE.Group {
  const group = new THREE.Group();

  if (id === 'codeDoor') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y - 0.02, size.z - 0.02), matDoorPlate);
    body.castShadow = true;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.3), matIndustrial);
    panel.position.set(-size.x / 2 - 0.04, 0, 0.65);
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.22, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    led.position.set(-size.x / 2 - 0.085, 0.05, 0.65);
    group.add(body, panel, led);
  } else if (id === 'thermiteDoor') {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y - 0.02, size.z - 0.02), matConcreteHeavy);
    slab.castShadow = true;
    slab.receiveShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(size.x + 0.04, 0.28, size.z - 0.14), matWarnYellow);
    stripe.position.y = -0.3;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(size.x + 0.03, 1.1, 1.4), matDoorPlate);
    plate.position.y = 0.5;
    group.add(slab, stripe, plate);
  } else {
    // Schicht 3: Durchsichtiges schweres Chrom-Tresorgitter (x = 20, Länge 12 m) via InstancedMesh
    const bars = 26;
    const barSpecs: InstanceSpec[] = [];
    for (let i = 0; i <= bars; i++) {
      const z = -size.z / 2 + 0.2 + (i / bars) * (size.z - 0.4);
      barSpecs.push({ x: 0, y: 0, z });
    }
    addInstancedBoxes(group, new THREE.CylinderGeometry(0.032, 0.032, size.y - 0.06, 8), matChrome, barSpecs);
    for (const ry of [-1.2, 0, 1.2]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, size.z), matDarkSteel);
      cross.position.y = ry;
      group.add(cross);
    }
    const lockBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.55, 0.42),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
    );
    lockBox.position.set(-0.08, -0.35, 0);
    group.add(lockBox);
  }

  return group;
}

/** Lüftungsanlage im Technikraum (-4, 1.25, -15) mit Ventilator & blau-weißem Spül-Effekt. */
export function createVentilationUnit(size: Vec3): VentilationVisual {
  const group = new THREE.Group();
  const baseY = -size.y / 2;

  const body = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), matIndustrial);
  body.castShadow = true;
  group.add(body);

  const fan = new THREE.Group();
  fan.position.set(0, baseY + 1.35, size.z / 2 + 0.06);
  const bladeGeo = new THREE.BoxGeometry(0.95, 0.16, 0.04);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(bladeGeo, matChrome);
    b.rotation.z = (i * Math.PI) / 3;
    fan.add(b);
  }
  group.add(fan);

  const mistMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.8), mistMat);
  mist.position.set(0, baseY + 1.35, size.z / 2 + 0.45);
  group.add(mist);

  return {
    group,
    sync(purged: boolean, nowMs: number) {
      fan.rotation.z = nowMs * (purged ? 0.018 : 0.004);
      mistMat.opacity = purged ? 0.18 + 0.1 * Math.sin(nowMs / 240) : 0;
    },
  };
}

/** Zusatz-Fluchtweg im Finale: Kanaldeckel (`sewer`) oder Dachluke + rotierender Helikopter (`roof`). */
export function createReserveEscapeRouteVisual(id: string, pos: Vec3, radius: number): EscapeRouteVisual {
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x3ecf6e,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.16, radius, 36), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.visible = false;
  group.add(ring);

  let cover: THREE.Mesh | null = null;
  let heliGroup: THREE.Group | null = null;
  let mainRotor: THREE.Group | null = null;

  if (id === 'sewer') {
    const pit = new THREE.Mesh(
      new THREE.CircleGeometry(0.72, 20),
      new THREE.MeshBasicMaterial({
        color: 0x04070b,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    pit.rotation.x = -Math.PI / 2;
    pit.position.y = 0.015;
    cover = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.06, 20), matDarkSteel);
    cover.position.y = 0.035;
    group.add(pit, cover);
  } else if (id === 'roof') {
    // Dachluke & schwebender Flucht-Helikopter über dem Dach (y = 5.4)
    const hatchMat = matWarnYellow.clone();
    hatchMat.polygonOffset = true;
    hatchMat.polygonOffsetFactor = -2;
    hatchMat.polygonOffsetUnits = -2;
    const hatch = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.05, 4), hatchMat);
    hatch.rotation.x = -Math.PI / 2;
    hatch.position.y = 0.025;
    group.add(hatch);

    heliGroup = new THREE.Group();
    heliGroup.position.set(0, 5.2, 0);
    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 3.6), matDarkSteel);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 2.8), matIndustrial);
    tail.position.set(0, 0.2, -2.9);
    const skids = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 2.8), matChrome);
    skids.position.y = -0.85;
    const spotlight = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 1.8, 5.2, 12, 1, true),
      createSoftLightConeMaterial(0xbfe8ff, 0.06),
    );
    spotlight.position.y = -2.6;

    mainRotor = new THREE.Group();
    mainRotor.position.y = 0.85;
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.05, 0.22), matChrome);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 5.6), matChrome);
    mainRotor.add(r1, r2);

    heliGroup.add(fuselage, tail, skids, spotlight, mainRotor);
    heliGroup.visible = false;
    group.add(heliGroup);
  }

  return {
    id,
    group,
    sync(unlocked: boolean, nowMs: number) {
      ring.visible = unlocked;
      if (unlocked) {
        ringMat.opacity = 0.45 + 0.35 * Math.sin(nowMs / 200);
      }
      if (cover) {
        cover.position.x = unlocked ? 1.1 : 0;
        cover.rotation.z = unlocked ? 0.18 : 0;
      }
      if (heliGroup && mainRotor) {
        heliGroup.visible = unlocked;
        if (unlocked) {
          mainRotor.rotation.y = nowMs * 0.025;
          heliGroup.position.y = 5.2 + Math.sin(nowMs / 450) * 0.16;
        }
      }
    },
  };
}

export function createReserveDecor(): THREE.Group {
  const group = new THREE.Group();

  // Repräsentative Halle mit Gold-Schiefer-Decke (48,4 × 32,4 m, y = 4.52)
  group.add(createStructuredCeiling(0, 0, 48.4, 32.4, 4.52, 5.0, 0x353c4a));

  // Eigenständiges Foyer-Schild „DIE BUNDESRESERVE“ (keine realen Hoheitszeichen)
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 220;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#121822';
  ctx.fillRect(0, 0, 1024, 220);
  ctx.strokeStyle = '#d4af4a';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 996, 192);
  ctx.fillStyle = '#f8e7b5';
  ctx.font = '700 66px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DIE BUNDESRESERVE', 512, 96);
  ctx.fillStyle = '#94a3b8';
  ctx.font = "600 22px 'Barlow Condensed', sans-serif";
  ctx.fillText('ZENTRALTRESOR · HOCHSICHERHEITSBEREICH', 512, 162);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 1.0),
    new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0x2e2310,
      emissiveMap: tex,
      emissiveIntensity: 0.45,
      roughness: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  // Schild links vom Durchgang (x = -17.6 statt -16), damit x = -14..-12.5 frei bleibt!
  sign.position.set(-17.6, 3.1, -0.22);
  sign.rotation.y = Math.PI;
  group.add(sign);

  // Goldbarren-Stapel im Goldreserve-Regal (x = 23.3, z = -4..4)
  const barGeo = new THREE.BoxGeometry(0.32, 0.14, 0.18);
  for (let iz = -4; iz <= 4; iz++) {
    for (let shelf = 0; shelf < 3; shelf++) {
      const bar = new THREE.Mesh(barGeo, matGold);
      bar.position.set(23.15, 0.45 + shelf * 0.55, iz * 0.95);
      group.add(bar);
    }
  }

  return group;
}

/** Offenes Schwerlastregal für die Goldreserve im Finale (Böden exakt unter den Goldbarren bei y = 0.45 / 1.00 / 1.55). */
export function createReserveGoldRackModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const baseY = -size.y / 2;
  for (const px of [-size.x / 2 + 0.05, size.x / 2 - 0.05]) {
    for (let i = 0; i < 5; i++) {
      const pz = -size.z / 2 + 0.12 + ((size.z - 0.24) * i) / 4;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, size.y, 0.08), matDarkSteel);
      post.position.set(px, 0, pz);
      post.castShadow = true;
      group.add(post);
    }
  }
  for (const shelfTopY of [0.38, 0.93, 1.48, 1.96]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.06, 0.05, size.z - 0.08), matIndustrial);
    board.position.y = baseY + shelfTopY - 0.025;
    board.castShadow = true;
    board.receiveShadow = true;
    group.add(board);
  }
  return group;
}

/** Gefaltete Uniform / Arbeitskittel (`uniform` in Mirage, Münzamt und Bundesreserve). */
export function createUniformModel(pos: Vec3, colorHex: number, withBench = false): THREE.Group {
  const group = new THREE.Group();
  const baseY = withBench ? 0.46 : pos.y;
  group.position.set(pos.x, withBench ? 0 : pos.y, pos.z);
  if (withBench) {
    const benchTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.06, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x7c5836, roughness: 0.8 }),
    );
    benchTop.position.y = 0.43;
    benchTop.castShadow = true;
    benchTop.receiveShadow = true;
    group.add(benchTop);
    for (const bx of [-0.44, 0.44]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.44), matDarkSteel);
      leg.position.set(bx, 0.2, 0);
      group.add(leg);
    }
  }
  const coatY = withBench ? baseY : 0;
  const fabric = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.85 });
  const folded = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.36), fabric);
  folded.position.y = coatY + 0.06;
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.14), matChrome);
  collar.position.set(0, coatY + 0.13, -0.09);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 0.055), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  badge.position.set(0.13, coatY + 0.13, 0.05);
  group.add(folded, collar, badge);
  return group;
}

/** Gestapelte Stahl-Druckplatten im Plattenlager (Münzamt Nord). */
export function createPrintingPlateModel(pos: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, pos.y, pos.z);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.46), matDarkSteel);
  tray.position.y = 0.025;
  group.add(tray);
  for (let i = 0; i < 4; i++) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.024, 0.34), matChrome);
    plate.position.set((i % 2) * 0.02 - 0.01, 0.065 + i * 0.03, 0);
    group.add(plate);
  }
  return group;
}

/** Ablage-Wagen für ungeschnittene Banknotenbögen (`notes`) oder Staatsanleihen (`bonds`). */
export function createBanknoteStandModel(pos: Vec3, variant: 'notes' | 'bonds'): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.78, 0.56), matIndustrial);
  frame.position.y = 0.39;
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  if (variant === 'notes') {
    const sheetMat = new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.75 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.6 });
    for (let i = 0; i < 3; i++) {
      const stack = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.07, 0.42), sheetMat);
      stack.position.y = 0.82 + i * 0.075;
      stack.rotation.y = (i - 1) * 0.04;
      group.add(stack);
    }
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.43), bandMat);
    band.position.y = 0.89;
    group.add(band);
  } else {
    const caseTop = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.4), matDarkSteel);
    caseTop.position.y = 0.82;
    const seal = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.3), matGold);
    seal.position.y = 0.875;
    group.add(caseTop, seal);
  }
  return group;
}

/** Dachluken-Steuerung und Stahlanlegeleiter an der Nordwand der Dachtreppe (Finale). */
export function createRoofHatchControlModel(pos: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);
  for (const sx of [-0.28, 0.28]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.8, 8), matChrome);
    rail.position.set(sx, 1.9, 0.95);
    group.add(rail);
  }
  for (let r = 0; r < 9; r++) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 8), matChrome);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, 0.35 + r * 0.4, 0.95);
    group.add(rung);
  }
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.14), matDarkSteel);
  panel.position.set(0, 1.45, 0.95);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.03), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  led.position.set(0, 1.54, 0.87);
  group.add(panel, led);
  return group;
}
