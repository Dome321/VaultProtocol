import * as THREE from 'three';
import type { Vec3 } from '../../core/math';
import type { Sweeper } from '../../core/sweepers';
import { createSoftLightConeMaterial } from '../atmosphere';
import { getMaterial } from '../materials';
import { createStructuredCeiling } from './furnishings';

/**
 * Schauplätze & universelle M4/M5-Mechanik-Modelle:
 * - Universelle `SweeperVisual` für alle 4 Arten: 'motion' (IR-Melder), 'heat' (Wärmesensor),
 *   'searchlight' (Flutlichtmast), 'drone' (Patrouillen-Drohne)
 * - Animierte Lockdown-Rollgitter (`RollShutterVisual`)
 * - A12: Mission 7 „Casino Grand Mirage“ (Spieltische, Bar, Leuchtschild, Teppich, Reinigungswagen)
 * - A13: Mission 8 „Galerie Belvedere“ (Sockel mit Skulpturen, Hauptgemälde „Mondgarten“ + Alarm-LED,
 *   Werkstatt-Staffelei mit Fälschung, Museumsbank, Oberlicht)
 */

export interface SweeperVisual {
  group: THREE.Group;
  sync(sw: Sweeper, nowMs: number): void;
}

export interface RollShutterVisual {
  group: THREE.Group;
  setClosed(closed: boolean, dt: number): void;
}

export interface MainPaintingVisual {
  group: THREE.Group;
  setSensorArmed(armed: boolean, swapped: boolean, taken: boolean): void;
}

/** Unterkante der Kasinodecke. */
const CASINO_CEIL = 3.57;
const matBrass = new THREE.MeshStandardMaterial({ color: 0xd4af4a, roughness: 0.28, metalness: 0.86 });
const matMahogany = new THREE.MeshStandardMaterial({ color: 0x45221a, roughness: 0.56, metalness: 0.08 });
const matFeltGreen = new THREE.MeshStandardMaterial({ color: 0x165e3b, roughness: 0.92, metalness: 0.02 });
const matMarbleLight = new THREE.MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.32, metalness: 0.06 });
const matDarkMetal = new THREE.MeshStandardMaterial({ color: 0x1d242e, roughness: 0.48, metalness: 0.7 });
const matSteelLight = new THREE.MeshStandardMaterial({ color: 0x6c7788, roughness: 0.4, metalness: 0.78 });
const matGlassCase = new THREE.MeshStandardMaterial({
  color: 0xaad8f5,
  roughness: 0.1,
  metalness: 0.2,
  transparent: true,
  opacity: 0.24,
  depthWrite: false,
});
const matCasinoChips = [0xdc2626, 0x2563eb, 0xf59e0b, 0x10b981].map(
  (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }),
);
const matBarBottles = [0x15803d, 0xb45309].map(
  (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, metalness: 0.25 }),
);

// ═════════════════════════════════════════════════════════════════════════════
// 1) Universelle Sweeper-Visualisierung (M4–M8: searchlight, drone, heat, motion)
// ═════════════════════════════════════════════════════════════════════════════

export function createSweeperVisual(sw: Sweeper): SweeperVisual {
  const group = new THREE.Group();
  const kind = sw.spawn.kind;
  const r = sw.spawn.radius;

  const baseColor =
    kind === 'motion'
      ? 0xef4444
      : kind === 'heat'
        ? 0xf97316
        : kind === 'drone'
          ? 0x38bdf8
          : 0xfff3c4;

  // Boden-Erfassungskreis (gefüllte Scheibe + gut sichtbarer Außenring)
  const discMat = new THREE.MeshBasicMaterial({
    color: baseColor,
    transparent: true,
    opacity: kind === 'searchlight' ? 0.2 : 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 36), discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.024;
  disc.renderOrder = 2;

  const ringMat = new THREE.MeshBasicMaterial({
    color: baseColor,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1, r - 0.12), r, 36), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.028;
  ring.renderOrder = 3;

  const groundGroup = new THREE.Group();
  groundGroup.add(disc, ring);
  group.add(groundGroup);

  // Kegel zwischen Quelle (`source`) und Bodenkreis (`pos`) – weicher Fresnel-Shader (A47)
  const coneMat = createSoftLightConeMaterial(baseColor, kind === 'searchlight' ? 0.065 : 0.042);
  const coneGeo = new THREE.CylinderGeometry(0.08, r * 0.92, 1, 12, 1, true);
  const cone = new THREE.Mesh(coneGeo, coneMat);
  group.add(cone);

  // Quell-Modell je nach Typ (Decken-IR-Melder, Drohne, Flutlichtmast)
  const sourceGroup = new THREE.Group();
  let rotors: THREE.Mesh[] = [];
  const ledMat = new THREE.MeshBasicMaterial({ color: baseColor });

  if (kind === 'motion' || kind === 'heat') {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.14, 14), matDarkMetal);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), ledMat);
    dome.position.y = -0.07;
    sourceGroup.add(housing, dome);
  } else if (kind === 'drone') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), matDarkMetal);
    const cam = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), ledMat);
    cam.position.y = -0.1;
    sourceGroup.add(body, cam);
    const armGeo = new THREE.BoxGeometry(0.78, 0.04, 0.06);
    const arm1 = new THREE.Mesh(armGeo, matSteelLight);
    arm1.rotation.y = Math.PI / 4;
    const arm2 = new THREE.Mesh(armGeo, matSteelLight);
    arm2.rotation.y = -Math.PI / 4;
    sourceGroup.add(arm1, arm2);
    const rotGeo = new THREE.BoxGeometry(0.32, 0.015, 0.04);
    for (const [rx, rz] of [
      [-0.28, -0.28],
      [0.28, -0.28],
      [-0.28, 0.28],
      [0.28, 0.28],
    ]) {
      const rot = new THREE.Mesh(rotGeo, matSteelLight);
      rot.position.set(rx, 0.07, rz);
      sourceGroup.add(rot);
      rotors.push(rot);
    }
  } else if (kind === 'searchlight') {
    // Flutlichtmast vom Boden bis zur Quelle
    const h = sw.spawn.height;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, h, 10), matDarkMetal);
    pole.position.y = -h / 2;
    const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.48), matSteelLight);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), ledMat);
    lens.position.y = -0.12;
    sourceGroup.add(pole, lampHead, lens);
  }
  group.add(sourceGroup);

  const vSrc = new THREE.Vector3();
  const vDst = new THREE.Vector3();
  const vMid = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const vUp = new THREE.Vector3(0, 1, 0);

  const sync = (s: Sweeper, nowMs: number) => {
    const src = s.source;
    const active = s.active;

    if (kind === 'drone' && !active) {
      // Abgestürzte/gelandete Drohne am Boden
      sourceGroup.position.set(s.pos.x, 0.14, s.pos.z);
      sourceGroup.rotation.z = 0.22;
    } else {
      sourceGroup.position.set(src.x, src.y, src.z);
      sourceGroup.rotation.z = 0;
    }

    groundGroup.visible = active;
    cone.visible = active;

    if (!active) {
      ledMat.color.setHex(0x334155);
      return;
    }

    groundGroup.position.set(s.pos.x, 0, s.pos.z);

    // Kegel exakt zwischen Quelle und Bodenkreis ausrichten
    vSrc.set(src.x, src.y, src.z);
    vDst.set(s.pos.x, 0.03, s.pos.z);
    vMid.addVectors(vSrc, vDst).multiplyScalar(0.5);
    vDir.subVectors(vSrc, vDst);
    const len = Math.max(0.2, vDir.length());
    cone.position.copy(vMid);
    cone.scale.set(1, len, 1);
    cone.quaternion.setFromUnitVectors(vUp, vDir.normalize());

    // Farb- & Puls-Feedback bei Erfassung (`detection`)
    const det = s.detection;
    const alertCol = det > 0.65 ? 0xff2a20 : det > 0.08 ? 0xfbbf24 : baseColor;
    const pulse = 0.8 + 0.2 * Math.sin(nowMs / (det > 0.1 ? 110 : 380));
    discMat.color.setHex(alertCol);
    ringMat.color.setHex(alertCol);
    coneMat.uniforms.uColor.value.setHex(alertCol);
    ledMat.color.setHex(alertCol);
    discMat.opacity = (kind === 'searchlight' ? 0.18 : 0.11 + det * 0.18) * pulse;
    ringMat.opacity = (0.55 + det * 0.4) * pulse;

    for (const rot of rotors) rot.rotation.y = nowMs * 0.032;
  };

  return { group, sync };
}

// ═════════════════════════════════════════════════════════════════════════════
// 2) Animiertes Lockdown-Rollgitter (A12 Casino Grand Mirage)
// ═════════════════════════════════════════════════════════════════════════════

export function createRollShutterModel(size: Vec3): RollShutterVisual {
  const group = new THREE.Group();
  const h = size.y;
  const slats = new THREE.Group();

  const slatCount = 10;
  const slatH = h / slatCount;
  const slatGeo = new THREE.BoxGeometry(Math.max(0.08, size.x * 0.72), slatH - 0.03, Math.max(0.08, size.z - 0.04));
  for (let i = 0; i < slatCount; i++) {
    const m = new THREE.Mesh(slatGeo, i % 2 === 0 ? matDarkMetal : matSteelLight);
    m.position.y = -h / 2 + slatH * (i + 0.5);
    m.castShadow = true;
    slats.add(m);
  }
  // Rot-gelber Warnstreifen an der unteren Kante (mit Abstand zu benachbarten Wänden)
  const bottomBar = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.11, size.x * 0.85), 0.12, Math.max(0.11, size.z - 0.03)),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  bottomBar.position.y = -h / 2 + 0.06;
  slats.add(bottomBar);

  // Kasten oben im Sturz (innerhalb der lichten Türöffnung, damit nichts in Wände ragt)
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.1, size.x - 0.01), 0.24, Math.max(0.1, size.z - 0.02)),
    matDarkMetal,
  );
  housing.position.y = h / 2 - 0.12;

  group.add(housing, slats);

  let progress = 0; // 0 = oben (offen), 1 = unten (zu)
  slats.scale.y = 0.02;
  slats.position.y = h / 2;
  slats.visible = false;

  return {
    group,
    setClosed(closed: boolean, dt: number) {
      const target = closed ? 1 : 0;
      progress += (target - progress) * Math.min(1, dt * 6);
      if (Math.abs(target - progress) < 0.01) progress = target;
      slats.visible = progress > 0.02;
      slats.scale.y = Math.max(0.02, progress);
      slats.position.y = (h / 2) * (1 - progress);
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 3) Mission 7 „Casino Grand Mirage“ (A12)
// ═════════════════════════════════════════════════════════════════════════════

export function createCasinoTableModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const baseY = -size.y / 2;

  // Mahagoni-Standfüße (Beinfreiheit darunter!)
  for (const lx of [-size.x * 0.34, size.x * 0.34]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, size.y - 0.14, 12), matMahogany);
    leg.position.set(lx, baseY + (size.y - 0.14) / 2, 0);
    leg.castShadow = true;
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.05, 12), matBrass);
    baseRing.position.set(lx, baseY + 0.025, 0);
    group.add(leg, baseRing);
  }

  // Tischplatte mit Mahagoni-Rahmen & grünem Spieltuch
  const rim = new THREE.Mesh(new THREE.BoxGeometry(size.x, 0.14, size.z), matMahogany);
  rim.position.y = baseY + size.y - 0.07;
  rim.castShadow = true;
  rim.receiveShadow = true;

  const felt = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.24, 0.03, size.z - 0.24), matFeltGreen);
  felt.position.y = baseY + size.y + 0.01;
  felt.receiveShadow = true;

  for (let i = 0; i < 4; i++) {
    const stack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.06 + (i % 2) * 0.03, 10),
      matCasinoChips[i],
    );
    stack.position.set(-0.5 + i * 0.34, baseY + size.y + 0.055, (i % 2 === 0 ? 1 : -1) * 0.22);
    group.add(stack);
  }

  group.add(rim, felt);
  return group;
}

export function createCasinoBarModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const baseY = -size.y / 2;

  const body = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.08, size.y - 0.08, size.z - 0.12), matMahogany);
  body.position.y = baseY + (size.y - 0.08) / 2;
  body.castShadow = true;
  body.receiveShadow = true;

  const top = new THREE.Mesh(new THREE.BoxGeometry(size.x, 0.08, size.z), matMarbleLight);
  top.position.y = baseY + size.y - 0.04;

  const footRail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, size.x - 0.2, 10), matBrass);
  footRail.rotation.z = Math.PI / 2;
  footRail.position.set(0, baseY + 0.18, -size.z / 2 - 0.06);

  // Stilisiertes Flaschen- & Gläser-Arrangement auf der Theke
  for (let i = 0; i < 5; i++) {
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 0.26, 8),
      matBarBottles[i % 2],
    );
    bottle.position.set(-1.2 + i * 0.6, baseY + size.y + 0.13, 0.22);
    group.add(bottle);
  }

  group.add(body, top, footRail);
  return group;
}

export function createCasinoDecor(): THREE.Group {
  const group = new THREE.Group();

  // Edler tiefroter Casino-Teppich mit niedrig-kontrastigem Rauten-Gewebe & Rauheit 1.0 (A48)
  const carpet = new THREE.Mesh(
    new THREE.PlaneGeometry(27.6, 27.6),
    getMaterial('floor-carpet-casino', 14, 14),
  );
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(-6, 0.01, 0);
  carpet.receiveShadow = true;
  group.add(carpet);

  // Casino-Decke auf voller Breite (x = -20.2..26.2, z = -14.2..14.2, y = 3.62)
  group.add(createStructuredCeiling(3, 0, 46.4, 28.4, 3.62, 4.8, 0x343947));

  // Kantige 8-Eck-Kronleuchter über den Spieltischen (Gehäuse #2a2f36/Messing + opaler Diffusor)
  const chandHousingMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.45, metalness: 0.65 });
  const chandDiffuserMat = new THREE.MeshStandardMaterial({
    color: 0x3d2e16,
    emissive: 0xffcf6e,
    emissiveIntensity: 1.28,
    roughness: 0.5,
    metalness: 0.05,
  });
  const chandFrameGeo = new THREE.CylinderGeometry(0.68, 0.72, 0.08, 8);
  const chandRimGeo = new THREE.CylinderGeometry(0.62, 0.64, 0.06, 8);
  const chandDiffGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.045, 8);
  for (const [cx, cz] of [
    [-11, -2],
    [-5, -2],
    [-11, 6],
    [-5, 6],
  ]) {
    const housing = new THREE.Mesh(chandFrameGeo, chandHousingMat);
    housing.position.set(cx, CASINO_CEIL - 0.045, cz);
    const trim = new THREE.Mesh(chandRimGeo, matBrass);
    trim.position.set(cx, CASINO_CEIL - 0.085, cz);
    const diffuser = new THREE.Mesh(chandDiffGeo, chandDiffuserMat);
    diffuser.position.set(cx, CASINO_CEIL - 0.115, cz);
    group.add(housing, trim, diffuser);
  }

  // Eigenständiges Leuchtschild „GRAND MIRAGE“ an der Nordwand des Spielsaals
  const sc = document.createElement('canvas');
  sc.width = 1024;
  sc.height = 220;
  const sctx = sc.getContext('2d')!;
  sctx.fillStyle = '#1b1118';
  sctx.fillRect(0, 0, 1024, 220);
  sctx.strokeStyle = '#e5be5c';
  sctx.lineWidth = 6;
  sctx.strokeRect(14, 14, 996, 192);
  sctx.fillStyle = '#fde68a';
  sctx.font = '700 72px Georgia, serif';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillText('GRAND MIRAGE', 512, 95);
  sctx.fillStyle = '#d4af4a';
  sctx.font = "600 24px 'Barlow Condensed', sans-serif";
  sctx.fillText('SALON & CASINO · EINTRITT AB 21', 512, 162);

  const signTex = new THREE.CanvasTexture(sc);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 0.9),
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0x452d10,
      emissiveMap: signTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  // Leuchtkasten von der Wand (z = 13,8) bis vor die Wandpfeiler (9 cm tief), sonst schneidet ein Pfeiler die Schrift
  const signCase = new THREE.Mesh(new THREE.BoxGeometry(4.26, 0.96, 0.13), matDarkMetal);
  signCase.position.set(-4.2, 2.75, 13.735);
  sign.position.set(-4.2, 2.75, 13.664);
  sign.rotation.y = Math.PI;
  group.add(signCase, sign);

  // Reinigungswagen in der Toilette (-17, 0, -12.5) – Uniform wird separat als ausblendbares Interaktions-Modell ergänzt
  const cart = new THREE.Group();
  cart.position.set(-17, 0, -12.5);
  const cartBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.55), matDarkMetal);
  cartBase.position.y = 0.42;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.48), matSteelLight);
  handle.position.set(0.45, 0.86, 0);
  cart.add(cartBase, handle);
  group.add(cart);

  return group;
}

/** Zähltisch (Mahagoni/Stahlplatte) für den Zählraum in Casino Grand Mirage. */
export function createCountingTableModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const baseY = -size.y / 2;
  const body = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.14, size.y - 0.08, size.z - 0.14), matDarkMetal);
  body.position.y = baseY + (size.y - 0.08) / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.BoxGeometry(size.x, 0.08, size.z), matSteelLight);
  top.position.y = baseY + size.y - 0.04;
  top.castShadow = true;
  top.receiveShadow = true;
  group.add(body, top);
  return group;
}

/** Münzrollen- & Chip-Tray auf dem Zähltisch (`chips` in Casino Grand Mirage). */
export function createChipStackTrayModel(pos: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, pos.y, pos.z);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.46), matDarkMetal);
  tray.position.y = 0.02;
  group.add(tray);
  for (let i = 0; i < 6; i++) {
    const col = i < 3 ? matBrass : matCasinoChips[i % matCasinoChips.length];
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 10), col);
    roll.position.set(-0.26 + (i % 3) * 0.26, 0.11, i < 3 ? -0.11 : 0.11);
    group.add(roll);
  }
  return group;
}

/** Stehender VIP-Gast an der Casino-Bar (`vip` Ablenkung, kantig A40). */
export function createVipGuestProp(pos: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);
  const suitMat = new THREE.MeshStandardMaterial({ color: 0x6b1d33, roughness: 0.65, flatShading: true });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.8, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a886, roughness: 0.72, flatShading: true });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x241c18, roughness: 0.88, flatShading: true });
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 0.15), pantsMat);
  leftLeg.position.set(-0.095, 0.44, 0);
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.095;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.23), suitMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.23, 0.22), skinMat);
  head.position.y = 1.62;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.075, 0.235), hairMat);
  hair.position.set(0, 1.74, -0.008);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.34, 0.1), suitMat);
  arm.position.set(0.25, 1.24, 0.08);
  arm.rotation.x = -0.55;
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.025, 0.12, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  glass.position.set(0.25, 1.16, 0.2);
  group.add(leftLeg, rightLeg, torso, head, hair, arm, glass);
  return group;
}

/** Kompaktes Bürotelefon mit Status-LED (`phone` Ablenkung). */
export function createDeskPhoneModel(pos: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, pos.y, pos.z);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.2), matDarkMetal);
  base.position.y = 0.035;
  const handset = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.22), matSteelLight);
  handset.position.set(-0.07, 0.085, 0);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.015, 0.02), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  led.position.set(0.06, 0.075, -0.06);
  group.add(base, handset, led);
  return group;
}

// ═════════════════════════════════════════════════════════════════════════════
// 4) Mission 8 „Galerie Belvedere“ (A13)
// ═════════════════════════════════════════════════════════════════════════════

export function createPedestalModel(size: Vec3, artifactKind: 'statuette' | 'vase' | 'bust'): {
  group: THREE.Group;
  hideArtifact(): void;
} {
  const group = new THREE.Group();
  const baseY = -size.y / 2;

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), matMarbleLight);
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(size.x + 0.04, 0.05, size.z + 0.04), matBrass);
  topTrim.position.y = baseY + size.y - 0.03; // knapp unter der Marmorkante, sonst flackert die Oberseite

  const glassCube = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.84, 0.72, size.z * 0.84), matGlassCase);
  glassCube.position.y = baseY + size.y + 0.36;

  const artifact = new THREE.Group();
  artifact.position.y = baseY + size.y;
  if (artifactKind === 'statuette') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.08, 12), matDarkMetal);
    base.position.y = 0.04;
    const figure = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 1), matBrass);
    figure.scale.set(0.7, 1.55, 0.7);
    figure.position.y = 0.34;
    artifact.add(base, figure);
  } else if (artifactKind === 'vase') {
    const vaseMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.22, metalness: 0.18 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), vaseMat);
    body.scale.set(0.95, 1.25, 0.95);
    body.position.y = 0.24;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.18, 14), vaseMat);
    neck.position.y = 0.46;
    artifact.add(body, neck);
  } else {
    const bust = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), matMarbleLight);
    bust.scale.set(0.85, 1.25, 0.9);
    bust.position.y = 0.32;
    artifact.add(bust);
  }

  group.add(plinth, topTrim, glassCube, artifact);
  return {
    group,
    hideArtifact() {
      artifact.visible = false;
    },
  };
}

export function createGalleryBenchModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const baseY = -size.y / 2;

  const cushion = new THREE.Mesh(
    new THREE.BoxGeometry(size.x, 0.16, size.z),
    new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.78 }),
  );
  cushion.position.y = baseY + size.y - 0.08;
  cushion.castShadow = true;

  for (const lx of [-size.x * 0.42, size.x * 0.42]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, size.y - 0.14, size.z - 0.12), matDarkMetal);
    leg.position.set(lx, baseY + (size.y - 0.14) / 2, 0);
    group.add(leg);
  }

  group.add(cushion);
  return group;
}

function drawMoonGardenTexture(isForgery = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 384);
  grad.addColorStop(0, isForgery ? '#122238' : '#0f1c34');
  grad.addColorStop(0.55, isForgery ? '#1f3b58' : '#1b3556');
  grad.addColorStop(1, '#102422');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 384);

  // Vollmond & Spiegelung im Gartenteich (eigenes Original-Motiv „Mondgarten“)
  ctx.fillStyle = 'rgba(254, 240, 180, 0.22)';
  ctx.beginPath();
  ctx.arc(330, 110, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(330, 110, 32, 0, Math.PI * 2);
  ctx.fill();

  // Teich
  ctx.fillStyle = '#142f42';
  ctx.beginPath();
  ctx.ellipse(270, 305, 165, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(254, 243, 199, 0.45)';
  ctx.fillRect(304, 278, 52, 6);
  ctx.fillRect(312, 294, 38, 5);
  ctx.fillRect(318, 310, 26, 4);

  // Stilisierte Bäume & Brücke
  ctx.fillStyle = '#0c1c1b';
  ctx.beginPath();
  ctx.arc(110, 180, 74, 0, Math.PI * 2);
  ctx.arc(165, 200, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(98, 210, 24, 140);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Hauptgemälde „Mondgarten“ an der Nordwand von Saal A mit grüner/roter Alarmkontakt-LED. */
export function createGalleryMainPaintingModel(pos: Vec3): MainPaintingVisual {
  const group = new THREE.Group();
  group.position.set(pos.x, pos.y, 11.78);
  group.rotation.y = Math.PI; // blickt Richtung -Z in Saal A

  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.55, 0.08), matBrass);
  const origTex = drawMoonGardenTexture(false);
  const forgTex = drawMoonGardenTexture(true);
  const canvasMat = new THREE.MeshStandardMaterial({
    map: origTex,
    roughness: 0.45,
    metalness: 0.05,
    emissive: 0x162230,
    emissiveMap: origTex,
    emissiveIntensity: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.34), canvasMat);
  canvasMesh.position.z = 0.048;

  // Kleiner Alarmkontakt mit Status-LED unten rechts am Rahmen
  const sensorBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), matDarkMetal);
  sensorBox.position.set(0.95, -0.86, 0.03);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), ledMat);
  led.position.set(0.95, -0.86, 0.07);

  group.add(frame, canvasMesh, sensorBox, led);

  return {
    group,
    setSensorArmed(armed: boolean, swapped: boolean, taken: boolean) {
      if (swapped) {
        canvasMesh.visible = true;
        canvasMat.map = forgTex;
        canvasMat.needsUpdate = true;
        ledMat.color.setHex(0x3ecf6e);
      } else if (taken) {
        canvasMesh.visible = false;
        ledMat.color.setHex(armed ? 0xff2a20 : 0x334155);
      } else {
        canvasMesh.visible = true;
        ledMat.color.setHex(armed ? 0xef4444 : 0x3ecf6e);
      }
    },
  };
}

/** Staffelei mit der Fälschung „Mondgarten“ in der Werkstatt (Galerie Belvedere). */
export function createEaselForgeryModel(pos: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);

  // Holz-Staffelei
  for (const [lx, rz] of [
    [-0.28, 0.14],
    [0.28, -0.14],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.65, 0.05), matMahogany);
    leg.position.set(lx, 0.82, 0);
    leg.rotation.z = rz;
    group.add(leg);
  }
  const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.65, 0.05), matMahogany);
  backLeg.position.set(0, 0.82, 0.34);
  backLeg.rotation.x = -0.26;
  group.add(backLeg);

  const canvasMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.68),
    new THREE.MeshStandardMaterial({ map: drawMoonGardenTexture(true), roughness: 0.65 }),
  );
  canvasMesh.position.set(0, 1.15, -0.05);
  canvasMesh.rotation.y = Math.PI;
  canvasMesh.rotation.x = -0.14;
  group.add(canvasMesh);

  return group;
}

export function createBelvedereDecor(): THREE.Group {
  const group = new THREE.Group();

  // Polierter Museums-Marmorboden in Saal A & B (x = -7.8..17.8, z = 0.2..11.8) (A48)
  const galleryFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(25.6, 11.6),
    getMaterial('floor-marble', 8.5, 4),
  );
  galleryFloor.rotation.x = -Math.PI / 2;
  galleryFloor.position.set(5, 0.01, 6);
  galleryFloor.receiveShadow = true;
  group.add(galleryFloor);

  // 4-m-Galeriedecke mit echtem offenen Glas-Oberlicht über der Werkstatt (x = -15.8..-10.2, z = 5.9..10.1)
  // 4 Decken-Segmente um die Oberlicht-Öffnung herum, damit man durchs Glas in den Nachthimmel schaut
  group.add(createStructuredCeiling(-17.0, 8.0, 2.4, 4.2, 4.02, 2.4, 0x39414f));
  group.add(createStructuredCeiling(4.0, 8.0, 28.4, 4.2, 4.02, 4.8, 0x39414f));
  group.add(createStructuredCeiling(0, -3.15, 36.4, 18.1, 4.02, 4.8, 0x39414f));
  group.add(createStructuredCeiling(0, 11.15, 36.4, 2.1, 4.02, 4.8, 0x39414f));

  const skyFrameMat = new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.42, metalness: 0.72 });
  const frameBars: [number, number, number, number][] = [
    [-13.0, 5.9, 5.6, 0.12],
    [-13.0, 10.1, 5.6, 0.12],
    [-15.8, 8.0, 0.12, 4.2],
    [-10.2, 8.0, 0.12, 4.2],
    [-13.0, 8.0, 0.08, 4.2],
  ];
  for (const [fx, fz, sx, sz] of frameBars) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.1, sz), skyFrameMat);
    bar.position.set(fx, 4.02, fz);
    group.add(bar);
  }

  const skylight = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 4.2),
    new THREE.MeshStandardMaterial({
      color: 0x7ab6e8,
      roughness: 0.24,
      metalness: 0.08,
      envMapIntensity: 0.3,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  skylight.rotation.x = Math.PI / 2;
  skylight.position.set(-13, 4.03, 8);
  group.add(skylight);

  // Dezentes Oberlicht-Fülllicht über Staffelei & Werkbank (nur optisch, beeinflusst Kern-Lichtzonen nicht)
  const workshopFill = new THREE.PointLight(0xdbeafe, 6.5, 11, 1.5);
  workshopFill.position.set(-13, 3.55, 9.2);
  group.add(workshopFill);

  return group;
}

/** Schließfachwand für den Keller der Galerie Belvedere (`boxes`). */
export function createSafeDepositWallModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), matDarkMetal);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  const rows = 4;
  const cols = 6;
  const doorW = (size.x - 0.35) / cols;
  const doorH = (size.y - 0.3) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.04, doorH - 0.04, 0.03), matSteelLight);
      door.position.set(
        -size.x / 2 + 0.175 + doorW * (c + 0.5),
        -size.y / 2 + 0.15 + doorH * (r + 0.5),
        size.z / 2 + 0.015,
      );
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), matBrass);
      lock.position.set(door.position.x + doorW * 0.28, door.position.y, size.z / 2 + 0.032);
      group.add(door, lock);
    }
  }
  return group;
}
