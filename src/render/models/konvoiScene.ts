import * as THREE from 'three';
import type { Vehicle } from '../../core/convoy';
import type { Vec3 } from '../../core/math';
import { createSoftLightConeMaterial, createSoftLightPoolTexture, type LightConeSystem } from '../atmosphere';
import { getMaterial } from '../materials';
import { createOilSlick, createTrafficCone, createWallSign } from './furnishings';

/**
 * Mission 2 „Konvoi 7“ – Tunnel-Schauplatz & Konvoi-Fahrzeuge (A5 + A6):
 * - Stadtautobahn-Tunnel (16 × 160 m, H = 5 m) mit Fahrbahnmarkierungen, erhöhten Gehwegen,
 *   Beton-Deckenrippen, Lüftungsturbinen, Tunnel-Lichtbändern, Leitplanken & Notrufschränken
 * - Interaktive Modelle: Nagelband (Vor-Markierung → ausgeklappte Metall-Nagelkette),
 *   Störsender (Halterung → Jammer-Koffer mit 3 Antennen & cyan LED)
 * - Konvoi-Fahrzeuge aus `session.convoy.vehicles`: Begleit-SUV (`escort`) & gepanzerter
 *   Geldtransporter „KONVOI 7“ (`truck`) mit Scheinwerfern, Dach-Warnlichtern, Bremslichtern & Hecktür
 */

export interface ConvoyVehicleVisual {
  group: THREE.Group;
  sync(v: Vehicle, nowMs: number, rearOpen: boolean): void;
}

export interface SpikeStripVisual {
  group: THREE.Group;
  setDeployed(deployed: boolean): void;
}

export interface JammerVisual {
  group: THREE.Group;
  setActive(active: boolean, nowMs: number): void;
}

export interface TunnelDecorVisual {
  group: THREE.Group;
  setPower(on: boolean): void;
  /** `trafficOpen` false: Gegenverkehr läuft aus. `people`: Personen, vor denen Autos bremsen. */
  update(dt: number, nowMs: number, powerOn: boolean, trafficOpen?: boolean, people?: readonly Vec3[]): void;
}

const matGuardrail = new THREE.MeshStandardMaterial({ color: 0x7a8594, roughness: 0.42, metalness: 0.72 });
const matConcreteDark = new THREE.MeshStandardMaterial({ color: 0x383f4a, roughness: 0.9, metalness: 0.05 });
const matOrangeBox = new THREE.MeshStandardMaterial({ color: 0xc2541c, roughness: 0.52, metalness: 0.25 });
const matSteelDark = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.46, metalness: 0.65 });
const matTruckArmor = new THREE.MeshStandardMaterial({ color: 0x2c3747, roughness: 0.44, metalness: 0.56 });
const matEscortPaint = new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.34, metalness: 0.52 });
const matTire = new THREE.MeshStandardMaterial({ color: 0x111419, roughness: 0.92, metalness: 0.05 });
const matRim = new THREE.MeshStandardMaterial({ color: 0xa5b0be, roughness: 0.28, metalness: 0.85 });
const matGlassDark = new THREE.MeshStandardMaterial({
  color: 0x142230,
  roughness: 0.14,
  metalness: 0.5,
  transparent: true,
  opacity: 0.85,
});

/** Leitplanke als halbe Deckung zwischen Gehweg und Fahrbahn (auf den 0,5 × 0,9 × 6-Props). */
export function createGuardrailModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const baseY = -size.y / 2;
  const len = size.z;

  const railUpper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, len), matGuardrail);
  railUpper.position.set(0, baseY + 0.66, 0);
  railUpper.castShadow = true;
  railUpper.receiveShadow = true;

  const railLower = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, len), matSteelDark);
  railLower.position.set(0, baseY + 0.32, 0);

  const posts = Math.max(3, Math.round(len / 1.5) + 1);
  const postGeo = new THREE.BoxGeometry(0.12, 0.84, 0.1);
  const reflGeo = new THREE.BoxGeometry(0.18, 0.09, 0.08);
  const reflMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  for (let i = 0; i < posts; i++) {
    const z = -len / 2 + 0.25 + (i / (posts - 1)) * (len - 0.5);
    const post = new THREE.Mesh(postGeo, matSteelDark);
    post.position.set(0, baseY + 0.42, z);
    group.add(post);

    if (i % 2 === 0) {
      const refl = new THREE.Mesh(reflGeo, reflMat);
      refl.position.set(0, baseY + 0.72, z);
      group.add(refl);
    }
  }

  group.add(railUpper, railLower);
  return group;
}

/** Notruf-/Technikschrank am linken Tunnelgehweg (auf den 1,2 × 2,4 × 2-Props). */
export function createTunnelCabinetModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const baseY = -size.y / 2;

  const body = new THREE.Mesh(new THREE.BoxGeometry(size.x - 0.08, size.y - 0.06, size.z - 0.08), matSteelDark);
  body.position.set(0, baseY + (size.y - 0.06) / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;

  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(0.06, size.y * 0.62, size.z * 0.58), matOrangeBox);
  frontTrim.position.set(size.x / 2 - 0.01, baseY + 1.28, 0);

  const led = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.09, 0.45),
    new THREE.MeshBasicMaterial({ color: 0x3ecf6e }),
  );
  led.position.set(size.x / 2 + 0.01, baseY + 2.18, 0);

  group.add(body, frontTrim, led);
  return group;
}

let escapeSignTexCache: THREE.CanvasTexture | null = null;

function getEscapeSignTexture(): THREE.CanvasTexture {
  if (escapeSignTexCache) return escapeSignTexCache;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f2910';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#bef264';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 122, 58);
  // Fluchtweg-Pfeil & Text „FLUCHT →“ in Gelbgrün
  ctx.fillStyle = '#bef264';
  ctx.font = "bold 20px 'Barlow Condensed', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FLUCHT →', 64, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  escapeSignTexCache = tex;
  return tex;
}

/** Komplette Tunnel-Architektur für Mission 2 „Konvoi 7“ (Fahrbahn, Deckenrippen, Lüfter, Lichtbänder & Fluchtweg-Notlicht). */
export function createTunnelDecor(lightCones?: LightConeSystem): TunnelDecorVisual {
  const group = new THREE.Group();

  // ── Tunnel-Decke (y = 5.02) & Beton-Querrippen alle 10 m ──────────────────
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(16, 160), matConcreteDark);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 5.02, 0);
  group.add(ceiling);

  const ribGeo = new THREE.BoxGeometry(15.56, 0.36, 0.42);
  const sideBevelGeo = new THREE.BoxGeometry(0.42, 0.42, 159.4);
  for (const side of [-1, 1]) {
    const bevel = new THREE.Mesh(sideBevelGeo, matConcreteDark);
    bevel.position.set(side * 7.62, 4.72, 0);
    bevel.rotation.z = side * (Math.PI / 4);
    group.add(bevel);
  }

  for (let z = -75; z <= 75; z += 10) {
    const rib = new THREE.Mesh(ribGeo, matConcreteDark);
    rib.position.set(0, 4.82, z);
    group.add(rib);
  }

  // ── Helle Wandkacheln / Leitstreifen bei 1 m Höhe an beiden Tunnelwänden ──
  const tileBandMat = new THREE.MeshStandardMaterial({
    color: 0x6b7788,
    roughness: 0.55,
    metalness: 0.12,
  });
  const wallReflMat = new THREE.MeshStandardMaterial({
    color: 0xffa94d,
    emissive: 0xff8018,
    emissiveIntensity: 1.35,
    roughness: 0.3,
  });
  for (const side of [-1, 1]) {
    if (side === -1) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 158.4), tileBandMat);
      band.position.set(side * 7.76, 1.0, 0);
      group.add(band);
      for (let z = -72; z <= 72; z += 8) {
        const refl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.22), wallReflMat);
        refl.position.set(side * 7.74, 1.0, z);
        group.add(refl);
      }
    } else {
      // Ostseite (x = +8) hat Galerie-Öffnungen bei (-72..-48), (-26..-4), (12..34), (46..70)
      const solidSegs: [number, number][] = [
        [-79.5, -72],
        [-48, -26],
        [-4, 12],
        [34, 46],
        [70, 79.5],
      ];
      for (const [z0, z1] of solidSegs) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, z1 - z0), tileBandMat);
        band.position.set(7.76, 1.0, (z0 + z1) / 2);
        group.add(band);
      }
      for (let z = -72; z <= 72; z += 8) {
        const inSolid = solidSegs.some(([z0, z1]) => z >= z0 + 0.4 && z <= z1 - 0.4);
        if (!inSolid) continue;
        const refl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.22), wallReflMat);
        refl.position.set(7.74, 1.0, z);
        group.add(refl);
      }
    }
  }

  // ── Erhöhte Beton-Gehwege links (x = -7.78..-4.7) & rechts (x = 6.21..7.79) mit 4-m-Beton & Dehnfugen ─
  const matWalkwayConcrete = getMaterial('floor-concrete', 1, 40);
  const curbLeft = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.05, 159.2), matWalkwayConcrete);
  curbLeft.position.set(-6.24, 0.025, 0);
  curbLeft.receiveShadow = true;
  const curbRight = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.05, 159.2), matWalkwayConcrete);
  curbRight.position.set(7.0, 0.025, 0);
  curbRight.receiveShadow = true;
  group.add(curbLeft, curbRight);

  // ── Fahrbahn-Markierungen (Mittelstreifen gestrichelt, Seitenlinien, ≥ 2 cm über Tunnelboden) ──
  const whiteMat = new THREE.MeshBasicMaterial({
    color: 0xdbe4f0,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const yellowMat = new THREE.MeshBasicMaterial({
    color: 0xeab308,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Durchgezogene Seitenlinien der Fahrbahn
  for (const lx of [-4.4, 6.0]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 158), whiteMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(lx, 0.022, 0);
    group.add(line);
  }
  // Gestrichelte Mittellinie bei x = -0.5 (trennt Gegen-/Überholspur von Konvoi-Spur x = 1.8)
  const dashGeo = new THREE.PlaneGeometry(0.14, 3.6);
  dashGeo.rotateX(-Math.PI / 2);
  for (let z = -74; z <= 74; z += 8) {
    const dash = new THREE.Mesh(dashGeo, whiteMat);
    dash.position.set(-0.6, 0.022, z);
    group.add(dash);
  }
  // Gelbe Sperr-Linie auf der Konvoi-Spur vor dem Nagelband (z = 15)
  const stripHint = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 0.24), yellowMat);
  stripHint.rotation.x = -Math.PI / 2;
  stripHint.position.set(0.8, 0.026, 15);
  group.add(stripHint);

  // ── Natrium-Lampenband alle 8 m an der Decke (Orange #FF9A3C + weicher Lichtkegel + Bodenfleck)
  const lampHousingMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.48, metalness: 0.65 });
  const lampBarGeo = new THREE.BoxGeometry(0.36, 0.055, 2.76);
  const lampBarMat = new THREE.MeshStandardMaterial({
    color: 0x3b220d,
    emissive: 0xff9a3c,
    emissiveIntensity: 1.38,
    roughness: 0.5,
    metalness: 0.05,
  });
  const lampHousingGeo = new THREE.BoxGeometry(0.54, 0.12, 3.0);
  const spotTex = createSoftLightPoolTexture();
  const spotMat = new THREE.MeshBasicMaterial({
    map: spotTex,
    color: 0xff9a3c,
    transparent: true,
    opacity: 0.095,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const spotGeo = new THREE.PlaneGeometry(5.8, 5.8);
  const tunnelSpots: THREE.Mesh[] = [];

  for (let z = -72; z <= 72; z += 8) {
    const h = new THREE.Mesh(lampHousingGeo, lampHousingMat);
    h.position.set(0.8, 4.92, z);
    const bar = new THREE.Mesh(lampBarGeo, lampBarMat);
    bar.position.set(0.8, 4.835, z);
    const pool = new THREE.Mesh(spotGeo, spotMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0.8, 0.025, z);
    pool.renderOrder = 1;
    group.add(h, bar, pool);
    tunnelSpots.push(pool);

    if (lightCones) {
      lightCones.addCone(
        {
          x: 0.8,
          y: 4.81,
          z,
          radius: 2.6,
          height: 4.78,
          color: 0xff9a3c,
          opacity: 0.048,
          powered: true,
        },
        z % 16 === 0 ? 44 : 0,
      );
    }
  }

  // Lüftungsturbinen (Jet-Fans) mit drehenden Rotorflügeln unter der Tunneldecke (A42)
  const fanGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.8, 12);
  fanGeo.rotateX(Math.PI / 2);
  const rotorBlades: THREE.Group[] = [];
  const bladeGeo = new THREE.BoxGeometry(0.68, 0.04, 0.14);
  for (const fz of [-42, -6, 36]) {
    const fan = new THREE.Mesh(fanGeo, matSteelDark);
    fan.position.set(-2.4, 4.35, fz);
    const rotor = new THREE.Group();
    rotor.position.set(-2.4, 4.35, fz + 0.92);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 8), matRim);
    hub.rotation.x = Math.PI / 2;
    rotor.add(hub);
    for (let i = 0; i < 4; i++) {
      const holder = new THREE.Group();
      holder.rotation.z = (i * Math.PI) / 2;
      const b = new THREE.Mesh(bladeGeo, matRim);
      b.rotation.y = 0.25;
      holder.add(b);
      rotor.add(holder);
    }
    group.add(fan, rotor);
    rotorBlades.push(rotor);
  }

  // Gegenverkehr: zwei kantige Autos (Fahrtrichtung -Z) & Deckentropfen mit Pfützenring
  const tunnelCars: { mesh: THREE.Group; wheels: THREE.Mesh[]; z: number; speed: number }[] = [];
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff1cc });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.4, metalness: 0.6 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.7, metalness: 0.3 });
  for (let c = 0; c < 2; c++) {
    const paint = new THREE.MeshStandardMaterial({
      color: c === 0 ? 0x9f3a32 : 0x4a7396,
      emissive: c === 0 ? 0x9f3a32 : 0x4a7396, // leichtes Eigenleuchten, damit die Form auch ohne Tunnellicht lesbar bleibt
      emissiveIntensity: 0.12,
      roughness: 0.42,
      metalness: 0.35,
      flatShading: true,
    });
    const carGroup = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const add = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      carGroup.add(m);
      return m;
    };
    const hatch = c === 1; // Kombi mit längerem Dach
    const roofLen = hatch ? 2.5 : 1.9;
    const roofZ = hatch ? 0.7 : 0.35;
    add(1.78, 0.5, 4.2, 0, 0.6, 0, paint); // Karosserie
    add(1.52, 0.44, roofLen, 0, 1.07, roofZ, matGlassDark); // Fensterband
    add(1.56, 0.07, roofLen - 0.2, 0, 1.325, roofZ, paint); // Dach
    for (const x of [-0.75, 0.75]) add(0.06, 0.45, 0.12, x, 1.07, roofZ, paint); // B-Säulen
    add(1.84, 0.2, 0.16, 0, 0.42, -2.14, trimMat); // Stoßfänger
    add(1.84, 0.2, 0.16, 0, 0.42, 2.14, trimMat);
    add(0.7, 0.14, 0.03, 0, 0.66, -2.115, trimMat); // Kühlergrill
    for (const x of [-0.66, 0.66]) {
      add(0.34, 0.15, 0.04, x, 0.68, -2.12, headMat);
      add(0.34, 0.13, 0.04, x, 0.7, 2.12, tailMat);
      for (const z of [-1.3, 1.3]) {
        const wheel = add(0.2, 0.6, 0.6, Math.sign(x) * 0.86, 0.32, z, tireMat);
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.3), rimMat);
        rim.position.x = Math.sign(x) * 0.11;
        wheel.add(rim);
        wheels.push(wheel);
      }
    }
    carGroup.position.set(-2.5, 0, c === 0 ? -65 : 15);
    group.add(carGroup);
    tunnelCars.push({ mesh: carGroup, wheels, z: c === 0 ? -65 : 15, speed: 13 + c * 1.5 });
  }

  const drips: { drop: THREE.Mesh; ring: THREE.Mesh; ringMat: THREE.MeshBasicMaterial; phase: number; speed: number }[] = [];
  const dropGeo = new THREE.BoxGeometry(0.025, 0.14, 0.025);
  const dropMat = new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.72 });
  for (const [dx, dz, sp, ph] of [
    [-5.1, -36, 0.68, 0.1],
    [-4.8, -14, 0.55, 0.45],
    [6.35, -24, 0.62, 0.75],
    [6.45, 22, 0.58, 0.25],
  ] as const) {
    const drop = new THREE.Mesh(dropGeo, dropMat);
    drop.position.set(dx, 4.7, dz);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.11, 8), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(dx, 0.056, dz);
    group.add(drop, ring);
    drips.push({ drop, ring, ringMat, phase: ph, speed: sp });
  }

  // Natrium-PointLights entlang der Tunnelachse (etwas tiefer, ohne grellen Straßen-Hotspot)
  const tunnelLights: THREE.PointLight[] = [];
  for (const lz of [-64, -44, -24, -4, 16, 36, 56, 72]) {
    const pt = new THREE.PointLight(0xffa94d, 22, 28, 1.35);
    pt.position.set(0.8, 4.05, lz);
    group.add(pt);
    tunnelLights.push(pt);
  }

  // Grüne Notrufnischen an den drei Technikschränken (z = -30, 0, 30)
  const nicheMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.4,
    roughness: 0.35,
  });
  const nicheGlowLights: THREE.PointLight[] = [];
  for (const nz of [-30, 0, 30]) {
    const trimTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 2.2), nicheMat);
    trimTop.position.set(-7.74, 2.62, nz);
    const nLight = new THREE.PointLight(0x3ecf6e, 3.2, 8.5, 1.6);
    nLight.position.set(-6.4, 2.35, nz);
    group.add(trimTop, nLight);
    nicheGlowLights.push(nLight);
  }

  // Gelbgrüne Fluchtweg-Leuchten an der linken Tunnelwand (Nische z=-30 bis Fluchtwagen z=+50)
  const emSignGeo = new THREE.PlaneGeometry(0.85, 0.42);
  const emFrameGeo = new THREE.BoxGeometry(0.06, 0.48, 0.92);
  const emSignMat = new THREE.MeshBasicMaterial({
    map: getEscapeSignTexture(),
    color: 0xa3e635,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const emBarGeo = new THREE.BoxGeometry(0.05, 0.08, 0.84);
  const emBarMat = new THREE.MeshBasicMaterial({ color: 0xa3e635 });
  for (const ez of [-50, -30, -10, 10, 30, 50]) {
    const housing = new THREE.Mesh(emFrameGeo, matSteelDark);
    housing.position.set(-7.75, 3.15, ez);
    const face = new THREE.Mesh(emSignGeo, emSignMat);
    face.rotation.y = Math.PI / 2;
    face.position.set(-7.70, 3.15, ez);
    const wash = new THREE.Mesh(emBarGeo, emBarMat);
    wash.position.set(-7.72, 2.86, ez);
    group.add(housing, face, wash);
  }

  // Dezente gelbgrüne Notlicht-Punkte bei Ausfall der Tunnellampen (je 1 am Schaltschrank & Richtung Flucht)
  const emergencyLights: THREE.PointLight[] = [];
  for (const ez of [-30, 48]) {
    const emPt = new THREE.PointLight(0xa3e635, 0, 26, 1.45);
    emPt.position.set(-5.8, 2.9, ez);
    group.add(emPt);
    emergencyLights.push(emPt);
  }

  // Tunnel-Portal-Ampeln an beiden Enden (z = -79.6 und z = +79.6)
  const redSignMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  for (const pz of [-79.55, 79.55]) {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.52, 0.14), matSteelDark);
    sign.position.set(1.8, 4.1, pz);
    const lightL = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), redSignMat);
    lightL.position.set(1.0, 4.1, pz + (pz < 0 ? 0.085 : -0.085));
    if (pz > 0) lightL.rotation.y = Math.PI;
    const lightR = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), redSignMat);
    lightR.position.set(2.6, 4.1, pz + (pz < 0 ? 0.085 : -0.085));
    if (pz > 0) lightR.rotation.y = Math.PI;
    group.add(sign, lightL, lightR);
  }

  const setPower = (on: boolean) => {
    lampBarMat.color.setHex(on ? 0x3b220d : 0x0d1016);
    lampBarMat.emissive.setHex(on ? 0xff9a3c : 0x000000);
    lampBarMat.emissiveIntensity = on ? 1.38 : 0;
    for (const pt of tunnelLights) pt.intensity = on ? 22 : 0;
    for (const sp of tunnelSpots) sp.visible = on;
    for (const nLight of nicheGlowLights) nLight.intensity = on ? 3.2 : 5.4;
    for (const em of emergencyLights) em.intensity = on ? 0 : 4.2;
    emSignMat.color.setHex(on ? 0x65a30d : 0xbef264);
    emBarMat.color.setHex(on ? 0x4d7c0f : 0xbef264);
  };
  setPower(true);

  // Tunnel-Erzähl-Details (A44): Verkehrsschild „TUNNEL 1,2 KM“, Ölfleck & Leitkegel am Gehweg
  const tunnelSignA = createWallSign(2.2, 0.72, '#1e3a8a', '#f8fafc', 'TUNNEL 1,2 KM', 'TEMPO 60 · SCHEINWERFER AN');
  tunnelSignA.position.set(-7.7, 3.15, -56);
  tunnelSignA.rotation.y = Math.PI / 2;
  const tunnelSignB = tunnelSignA.clone();
  tunnelSignB.position.set(7.7, 3.15, 40);
  tunnelSignB.rotation.y = -Math.PI / 2;
  group.add(tunnelSignA, tunnelSignB);

  const oilA = createOilSlick(0.95);
  oilA.position.set(1.6, 0.023, -24);
  const oilB = createOilSlick(0.75);
  oilB.position.set(-2.2, 0.023, 8);
  group.add(oilA, oilB);

  for (const [cx, cz] of [
    [-4.85, -34],
    [-4.85, -26],
    [-4.85, 2],
    [6.45, -18],
    [6.45, 28],
  ] as const) {
    const cone = createTrafficCone();
    cone.position.set(cx, 0.05, cz);
    group.add(cone);
  }

  const update = (dt: number, nowMs: number, powerOn: boolean, trafficOpen = true, people: readonly Vec3[] = []) => {
    const rotorSpeed = powerOn ? Math.PI * 1.4 : Math.PI * 0.18;
    for (const r of rotorBlades) r.rotation.z += rotorSpeed * dt;

    for (const c of tunnelCars) {
      // Vor Personen auf der Fahrspur und vor dem Vordermann bremsen statt hindurchzufahren
      let gap = Infinity;
      for (const p of people) if (Math.abs(p.x + 2.5) < 1.5 && p.z < c.z + 2.6) gap = Math.min(gap, c.z - p.z - 2.6);
      for (const o of tunnelCars) if (o !== c && o.mesh.visible && o.z < c.z) gap = Math.min(gap, c.z - o.z - 6);
      const step = c.speed * Math.max(0, Math.min(1, (gap - 0.8) / 10)) * dt;
      c.z -= step;
      for (const w of c.wheels) w.rotation.x -= step / 0.3;
      if (c.z < -76) {
        // Straße gesperrt (Nagelband liegt, Alarm): es kommt kein neues Auto nach
        c.mesh.visible = trafficOpen;
        c.z = trafficOpen ? 76 : -76.1;
      }
      c.mesh.position.z = c.z;
    }

    for (const d of drips) {
      d.phase = (d.phase + d.speed * dt) % 1;
      if (d.phase < 0.68) {
        const fallT = Math.pow(d.phase / 0.68, 2);
        d.drop.visible = true;
        d.drop.position.y = 4.75 - fallT * 4.65;
        d.ring.visible = false;
      } else {
        d.drop.visible = false;
        const splashT = (d.phase - 0.68) / 0.32;
        d.ring.visible = true;
        d.ring.scale.setScalar(1 + splashT * 2.8);
        d.ringMat.opacity = (1 - splashT) * 0.48;
      }
    }
    void nowMs;
  };

  return { group, setPower, update };
}

/** Nagelband quer über die Fahrbahn bei (0, 0, 15): erst Markierung, nach Auslegen ausgeklappte Metallkette. */
export function createSpikeStripVisual(pos: Vec3): SpikeStripVisual {
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);

  const previewRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.58, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  previewRing.rotation.x = -Math.PI / 2;
  previewRing.position.y = 0.028;

  // Ausgeklapptes Nagelband quer über die Konvoi-Spur (x = -2.2 .. +5.4 → lokal)
  const deployedGroup = new THREE.Group();
  const baseBar = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.045, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.65, metalness: 0.55 }),
  );
  baseBar.position.set(1.4, 0.025, 0);
  deployedGroup.add(baseBar);

  const warnMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const spikeGeo = new THREE.ConeGeometry(0.026, 0.11, 6);
  for (let i = 0; i < 22; i++) {
    const sx = -2.0 + (i / 21) * 6.8;
    const spike = new THREE.Mesh(spikeGeo, matRim);
    spike.position.set(sx, 0.095, (i % 2 === 0 ? -1 : 1) * 0.07);
    deployedGroup.add(spike);
    if (i % 3 === 0) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.052, 0.36), warnMat);
      stripe.position.set(sx, 0.026, 0);
      deployedGroup.add(stripe);
    }
  }
  deployedGroup.visible = false;

  group.add(previewRing, deployedGroup);

  return {
    group,
    setDeployed(deployed: boolean) {
      previewRing.visible = !deployed;
      deployedGroup.visible = deployed;
    },
  };
}

/** Störsender an der Tunnelwand (-7.7, 1.4, -20): erst Wandhalterung, dann aktiver Jammer mit Antennen & LED. */
export function createJammerVisual(pos: Vec3): JammerVisual {
  const group = new THREE.Group();
  group.position.set(pos.x, pos.y, pos.z);

  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.34), matSteelDark);
  bracket.position.x = -0.05;

  const device = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.34, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x1b2636, roughness: 0.48, metalness: 0.62 }),
  );
  box.position.x = 0.04;
  device.add(box);

  // 3 Funk-Antennen
  for (const az of [-0.09, 0, 0.09]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.38, 8), matRim);
    ant.position.set(0.05, 0.34, az);
    device.add(ant);
  }

  const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.14), ledMat);
  led.position.set(0.115, 0.08, 0);
  device.add(led);

  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.23, 20), pulseRingMat);
  pulseRing.rotation.y = Math.PI / 2;
  pulseRing.position.set(0.14, 0.08, 0);
  device.add(pulseRing);

  device.visible = false;
  group.add(bracket, device);

  return {
    group,
    setActive(active: boolean, nowMs: number) {
      device.visible = active;
      if (active) {
        const p = (nowMs % 1200) / 1200;
        pulseRing.scale.setScalar(0.8 + p * 2.2);
        pulseRingMat.opacity = (1 - p) * 0.55;
        ledMat.color.setHex(Math.sin(nowMs / 140) > 0 ? 0x38bdf8 : 0x0ea5e9);
      }
    },
  };
}

function createTruckLabelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#253140';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#e5b93c';
  ctx.fillRect(0, 94, 512, 14);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = "800 44px 'Barlow Condensed', sans-serif";
  ctx.textBaseline = 'middle';
  ctx.fillText('KONVOI 7', 28, 48);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 18px Consolas, monospace';
  ctx.fillText('GELD- & WERTTRANSPORT · GEPANZERT', 28, 80);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Konvoi-Fahrzeug (Front zeigt nach +Z für yaw = 0):
 * - `escort`: gepanzerter Sicherheits-SUV mit Dach-Warnleuchten & Scheinwerferkegeln
 * - `truck`: schwerer Geldtransporter „KONVOI 7“ mit 6 Rädern & aufschneidbarer Hecktür (-Z)
 */
export function createConvoyVehicleModel(kind: 'escort' | 'truck', length: number): ConvoyVehicleVisual {
  const group = new THREE.Group();
  const isTruck = kind === 'truck';
  const w = isTruck ? 2.45 : 1.98;
  const h = isTruck ? 2.55 : 1.56;

  // ── Fahrgestell & Stoßstangen ─────────────────────────────────────────────
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.24, length - 0.14), matSteelDark);
  chassis.position.set(0, 0.44, 0);
  chassis.castShadow = true;
  group.add(chassis);

  if (isTruck) {
    // Gepanzerter Kastenaufbau hinten (-Z)
    const boxLen = length * 0.68;
    const boxZ = -length / 2 + boxLen / 2 + 0.08;
    const armorBody = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.56, boxLen), matTruckArmor);
    armorBody.position.set(0, 0.56 + (h - 0.56) / 2, boxZ);
    armorBody.castShadow = true;
    armorBody.receiveShadow = true;
    group.add(armorBody);

    // Seiten-Beschriftung „KONVOI 7“ links & rechts (≥ 2 cm Abstand im Tunnel + polygonOffset)
    const labelTex = createTruckLabelTexture();
    const labelMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      roughness: 0.5,
      metalness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    for (const side of [-1, 1]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(boxLen * 0.84, 0.85), labelMat);
      sign.position.set(side * (w / 2 + 0.022), 1.65, boxZ);
      sign.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(sign);
    }

    // Panzer-Fahrerhaus vorn (+Z)
    const cabLen = length * 0.29;
    const cabZ = length / 2 - cabLen / 2 - 0.08;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 1.55, cabLen), matTruckArmor);
    cab.position.set(0, 1.32, cabZ);
    cab.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(w - 0.34, 0.56, 0.08), matGlassDark);
    windshield.position.set(0, 1.72, length / 2 - 0.08);
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.18, 0.52, 0.14), matSteelDark);
    bullbar.position.set(0, 0.78, length / 2 + 0.02);
    group.add(cab, windshield, bullbar);
  } else {
    // Gepanzerter Begleit-SUV
    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 0.68, length - 0.1), matEscortPaint);
    lower.position.set(0, 0.82, 0);
    lower.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.56, length * 0.56), matEscortPaint);
    cabin.position.set(0, 1.34, -0.2);
    cabin.castShadow = true;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.44, length * 0.5), matGlassDark);
    glass.position.set(0, 1.34, -0.2);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.26, 0.18), matSteelDark);
    bumper.position.set(0, 0.5, length / 2 - 0.02);
    group.add(lower, cabin, glass, bumper);
  }

  // ── Räder (4 beim Begleitwagen, 6 beim Transporter) ───────────────────────
  const wheelR = isTruck ? 0.44 : 0.36;
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.26, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.56, wheelR * 0.56, 0.275, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const axles = isTruck ? [-length * 0.34, -length * 0.14, length * 0.33] : [-length * 0.3, length * 0.31];
  for (const az of axles) {
    for (const side of [-1, 1]) {
      const tire = new THREE.Mesh(tireGeo, matTire);
      tire.position.set(side * (w / 2 - 0.04), wheelR, az);
      const rim = new THREE.Mesh(rimGeo, matRim);
      rim.position.set(side * (w / 2 - 0.04), wheelR, az);
      group.add(tire, rim);
    }
  }

  // ── Gepanzerte Hecktür beim Geldtransporter (-Z, klappt beim Schneiden auf)
  let rearDoorLeft: THREE.Mesh | null = null;
  let rearDoorRight: THREE.Mesh | null = null;
  let cutGlowMat: THREE.MeshBasicMaterial | null = null;
  if (isTruck) {
    const dw = (w - 0.32) / 2;
    const dGeo = new THREE.BoxGeometry(dw, 1.62, 0.08);
    rearDoorLeft = new THREE.Mesh(dGeo, matSteelDark);
    rearDoorLeft.position.set(-dw / 2 - 0.02, 1.44, -length / 2 + 0.04);
    rearDoorRight = new THREE.Mesh(dGeo, matSteelDark);
    rearDoorRight.position.set(dw / 2 + 0.02, 1.44, -length / 2 + 0.04);

    cutGlowMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0 });
    const cutSeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.56, 0.1), cutGlowMat);
    cutSeam.position.set(0, 1.44, -length / 2 + 0.02);
    group.add(rearDoorLeft, rearDoorRight, cutSeam);
  }

  // ── Scheinwerfer (+Z), Lichtkegel, Bremslichter (-Z) & Dach-Warnbalken ───
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff3cc });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });
  const beamMat = createSoftLightConeMaterial(0xfff1c4, 0.085, 0.025);
  const beamGeo = new THREE.CylinderGeometry(0.18, 1.45, 9.5, 12, 1, true);
  beamGeo.rotateX(-Math.PI / 2);

  const beams: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.06), hlMat);
    hl.position.set(side * (w / 2 - 0.28), isTruck ? 0.96 : 0.78, length / 2 - 0.02);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.06), tailMat);
    tl.position.set(side * (w / 2 - 0.24), isTruck ? 0.88 : 0.82, -length / 2 + 0.02);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side * (w / 2 - 0.34), isTruck ? 0.88 : 0.72, length / 2 + 4.7);
    group.add(hl, tl, beam);
    beams.push(beam);
  }

  // Dach-Warnleuchten (Begleitwagen blau/gelb, Transporter gelb)
  const beaconLMat = new THREE.MeshBasicMaterial({ color: isTruck ? 0xf59e0b : 0x3b82f6 });
  const beaconRMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const beaconY = isTruck ? h + 0.06 : h + 0.08;
  const beaconZ = isTruck ? length * 0.22 : -0.15;
  const bL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.18), beaconLMat);
  bL.position.set(-0.34, beaconY, beaconZ);
  const bR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.18), beaconRMat);
  bR.position.set(0.34, beaconY, beaconZ);
  group.add(bL, bR);

  const sync = (v: Vehicle, nowMs: number, rearOpen: boolean) => {
    group.visible = v.state !== 'waiting' && v.state !== 'escaped';
    group.position.set(v.pos.x, 0, v.pos.z);
    group.rotation.y = v.yaw;

    // Leichtes Wanken beim Vollbremsen am Nagelband (Reifenplatzer-Effekt)
    if (v.state === 'braking') {
      group.rotation.z = Math.sin(nowMs / 45) * 0.038;
      group.rotation.x = 0.028; // Nase taucht leicht ab
      tailMat.color.setHex(0xff2a20);
    } else {
      group.rotation.z = 0;
      group.rotation.x = 0;
      tailMat.color.setHex(v.state === 'stopped' ? 0xdc2626 : 0x991b1b);
    }

    const blink = Math.sin(nowMs / 160) > 0;
    beaconLMat.color.setHex(blink ? (isTruck ? 0xfbbf24 : 0x38bdf8) : 0x1e293b);
    beaconRMat.color.setHex(!blink ? 0xf59e0b : 0x1e293b);
    beamMat.opacity = v.state === 'driving' || v.state === 'braking' ? 0.2 : 0.1;
    for (const b of beams) b.visible = group.visible;

    if (rearDoorLeft && rearDoorRight) {
      if (rearOpen) {
        rearDoorLeft.position.set(-w / 2 - 0.1, 1.44, -length / 2 - 0.45);
        rearDoorLeft.rotation.y = -1.25;
        rearDoorRight.position.set(w / 2 + 0.1, 1.44, -length / 2 - 0.45);
        rearDoorRight.rotation.y = 1.25;
        if (cutGlowMat) cutGlowMat.opacity = 0;
      } else {
        const dw = (w - 0.32) / 2;
        rearDoorLeft.position.set(-dw / 2 - 0.02, 1.44, -length / 2 + 0.04);
        rearDoorLeft.rotation.y = 0;
        rearDoorRight.position.set(dw / 2 + 0.02, 1.44, -length / 2 + 0.04);
        rearDoorRight.rotation.y = 0;
      }
    }
  };

  return { group, sync };
}
