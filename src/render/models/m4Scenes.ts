import * as THREE from 'three';
import type { Vec3 } from '../../core/math';
import { getMaterial } from '../materials';
import { createStructuredCeiling } from './furnishings';
import { addInstancedBoxes, type InstanceSpec } from './instancing';

/**
 * 3D-Schauplätze & Spezialmodelle für Missionen 3–6 (A8–A11):
 * - A8: Mission 3 „Haus Kronberg“ (Juwelier, Glasvitrinen mit Sensor-LED & Schnitt/Bruch, „Blaue Stunde“, Hof)
 * - A9: Mission 4 „Sektor 4“ (Nachthafen, Containerreihen, Kran-Animation, Funkmast, Kai, Wasser & Fluchtboot)
 * - A10: Mission 5 „Privatbank Vandenberg“ (Hochhaus-Skyline, Biometrie-Scanner, Zwei-Schlüssel-Terminals)
 * - A11: Mission 6 „ColdVault“ (Kryo-Datenbunker, Serverreihen, Datenkern, Hacking-Terminals, EMP-Verteiler)
 *
 * Alle Oberflächen mit sauberem Versatz / polygonOffset (0 Z-Fighting) und eigenen prozeduralen Motiven.
 */

// ── Hilfsfunktion: eigenes prozedurales Gemälde „Blaue Stunde“ (A8) ─────────
function createBlaueStundeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 360;
  const ctx = c.getContext('2d')!;

  // Tiefer blauer Dämmerungshimmel mit warmem Horizontschimmer
  const sky = ctx.createLinearGradient(0, 0, 0, 240);
  sky.addColorStop(0, '#07122b');
  sky.addColorStop(0.52, '#13316b');
  sky.addColorStop(0.84, '#2a5a9c');
  sky.addColorStop(1, '#d89b52');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 240);

  // Stilisierter Mond & Spiegelung
  ctx.fillStyle = 'rgba(255, 244, 214, 0.92)';
  ctx.beginPath();
  ctx.arc(365, 86, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 244, 214, 0.16)';
  ctx.beginPath();
  ctx.arc(365, 86, 52, 0, Math.PI * 2);
  ctx.fill();

  // Fernes Küstengebirge
  ctx.fillStyle = '#0c1d3d';
  ctx.beginPath();
  ctx.moveTo(0, 228);
  ctx.lineTo(95, 178);
  ctx.lineTo(190, 204);
  ctx.lineTo(295, 162);
  ctx.lineTo(410, 196);
  ctx.lineTo(512, 174);
  ctx.lineTo(512, 240);
  ctx.lineTo(0, 240);
  ctx.closePath();
  ctx.fill();

  // Ruhiges Meer im Vordergrund mit Gold-Spiegelungen
  const sea = ctx.createLinearGradient(0, 228, 0, 360);
  sea.addColorStop(0, '#102952');
  sea.addColorStop(1, '#050d1e');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 228, 512, 132);

  for (let i = 0; i < 24; i++) {
    const y = 236 + i * 5;
    const w = 54 - i * 1.4;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(244, 196, 90, 0.36)' : 'rgba(147, 197, 253, 0.22)';
    ctx.fillRect(365 - w / 2 + Math.sin(i) * 6, y, Math.max(8, w), 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── Hilfsfunktion: Beschriftungsschild ──────────────────────────────────────
function createWallPlaque(text: string, bg = '#151c28', fg = '#f4c430', border = '#c9a23f', w = 2.6, h = 0.52): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = border;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 104);
  ctx.fillStyle = fg;
  ctx.font = "800 34px 'Barlow Condensed', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 58, 468);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: tex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
}

// ============================================================================
// A8: MISSION 3 „HAUS KRONBERG“
// ============================================================================

export function createKronbergDecor(): THREE.Group {
  const group = new THREE.Group();

  // Decke über gesamtem Gebäude (x = -16.2..24.2, z = -14.2..12.2, y = 3.22), Hof-Außenbereich frei
  group.add(createStructuredCeiling(0, -1, 32.4, 26.4, 3.22, 4.5, 0x3a404d));

  // Edler Teppich-Läufer im Auktionssaal (x = -6..4, z = 4..12) mit Webmuster & Rauheit 1.0 (A48)
  const carpet = new THREE.Mesh(
    new THREE.PlaneGeometry(9.4, 7.6),
    getMaterial('floor-carpet-plum', 5, 4),
  );
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(-1, 0.012, 8);
  carpet.receiveShadow = true;
  group.add(carpet);

  // Messingschild „HAUS KRONBERG“ über dem Verkaufstresen
  const plaque = createWallPlaque('HAUS KRONBERG · JUWELIER', '#141822', '#f6d16a', '#c9a23f', 3.4, 0.56);
  plaque.position.set(-1, 2.38, -11.78);
  group.add(plaque);

  // Hof-Laterne am Nordost-Rand des Hofes (echte Außenwelt kommt aus outsideWorld.ts)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a323e, roughness: 0.55, metalness: 0.65 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 3.6, 10), poleMat);
  pole.position.set(17.2, 1.8, -4.6);
  const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.24), poleMat);
  lampHead.position.set(17.4, 3.6, -4.6);
  const lampGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.16),
    new THREE.MeshBasicMaterial({ color: 0xffe4a8 }),
  );
  lampGlow.rotation.x = Math.PI / 2;
  lampGlow.position.set(17.4, 3.54, -4.6);
  group.add(pole, lampHead, lampGlow);

  return group;
}

export interface GlassCaseVisual {
  group: THREE.Group;
  setSensorArmed(armed: boolean, nowMs: number): void;
  setState(state: 'intact' | 'cut' | 'broken'): void;
}

export function createGlassCaseModel(size: Vec3): GlassCaseVisual {
  const group = new THREE.Group();
  const baseH = size.y;

  // Dunkler Marmorsockel mit Messingleiste
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.32, metalness: 0.12 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a23f, roughness: 0.28, metalness: 0.88 });
  const velvetMat = new THREE.MeshStandardMaterial({ color: 0x451226, roughness: 0.92 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.94, baseH * 0.92, size.z * 0.94), marbleMat);
  plinth.position.y = -baseH * 0.04;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const rim = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.98, 0.06, size.z * 0.98), brassMat);
  rim.position.y = baseH * 0.45;

  const cushion = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.56, 0.06, size.z * 0.56), velvetMat);
  cushion.position.y = baseH * 0.51;

  // Schmuckstück auf dem Samtkissen (Collier + Diamant-Krone)
  const jewelGroup = new THREE.Group();
  jewelGroup.position.y = baseH * 0.57;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.022, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.2, metalness: 0.94 }),
  );
  ring.rotation.x = Math.PI / 2 - 0.32;
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.065, 0),
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
      roughness: 0.1,
      metalness: 0.25,
    }),
  );
  gem.position.set(0, 0.05, 0.1);
  jewelGroup.add(ring, gem);

  // Glasvitrine (Haube + feine Messingstreben)
  const glassH = 0.62;
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.26,
    roughness: 0.08,
    metalness: 0.15,
    depthWrite: false,
  });
  const glassHood = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.86, glassH, size.z * 0.86), glassMat);
  glassHood.position.y = baseH * 0.48 + glassH / 2;

  const frameGroup = new THREE.Group();
  const postGeo = new THREE.BoxGeometry(0.025, glassH, 0.025);
  const hx = size.x * 0.43;
  const hz = size.z * 0.43;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(postGeo, brassMat);
      p.position.set(sx * hx, baseH * 0.48 + glassH / 2, sz * hz);
      frameGroup.add(p);
    }
  }
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.9, 0.03, size.z * 0.9), brassMat);
  topCap.position.y = baseH * 0.48 + glassH + 0.015;
  frameGroup.add(topCap);

  // Kreisschnitt-Ring (sichtbar nach lautlosem Glasschneider-Einsatz)
  const cutCircle = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.135, 22),
    new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  cutCircle.position.set(0, baseH * 0.48 + glassH * 0.55, size.z * 0.436);
  cutCircle.visible = false;

  // Glassplitter (sichtbar nach Einschlagen)
  const shards = new THREE.Group();
  const shardMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72 });
  for (let i = 0; i < 6; i++) {
    const sh = new THREE.Mesh(new THREE.TetrahedronGeometry(0.045, 0), shardMat);
    sh.position.set(Math.cos(i * 1.1) * 0.28, baseH * 0.5, Math.sin(i * 1.1) * 0.28);
    sh.rotation.set(i, i * 0.7, 0);
    shards.add(sh);
  }
  shards.visible = false;

  // Drucksensor-LED vorne & hinten am Sockel
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const ledGeo = new THREE.BoxGeometry(0.14, 0.045, 0.025);
  const ledF = new THREE.Mesh(ledGeo, ledMat);
  ledF.position.set(0, baseH * 0.28, size.z * 0.485);
  const ledB = new THREE.Mesh(ledGeo, ledMat);
  ledB.position.set(0, baseH * 0.28, -size.z * 0.485);

  group.add(plinth, rim, cushion, jewelGroup, glassHood, frameGroup, cutCircle, shards, ledF, ledB);

  return {
    group,
    setSensorArmed(armed: boolean, nowMs: number) {
      if (armed) {
        const blink = Math.sin(nowMs / 280) > -0.2;
        ledMat.color.setHex(blink ? 0xef4444 : 0x7f1d1d);
      } else {
        ledMat.color.setHex(0x22c55e);
      }
    },
    setState(state: 'intact' | 'cut' | 'broken') {
      if (state === 'intact') {
        jewelGroup.visible = true;
        glassHood.visible = true;
        cutCircle.visible = false;
        shards.visible = false;
      } else if (state === 'cut') {
        jewelGroup.visible = false;
        glassHood.visible = true;
        cutCircle.visible = true;
        shards.visible = false;
      } else {
        jewelGroup.visible = false;
        glassHood.visible = false;
        cutCircle.visible = false;
        shards.visible = true;
      }
    },
  };
}

export function createAuctionExhibitModel(pos: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, pos.y, pos.z);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.28, metalness: 0.88 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.24, 0.08), frameMat);
  frame.castShadow = true;

  const canvasMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.56, 1.06),
    new THREE.MeshStandardMaterial({
      map: createBlaueStundeTexture(),
      roughness: 0.45,
      emissive: 0x0b1f44,
      emissiveIntensity: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  // Zeigt nach Süden (-Z) in den Auktionssaal!
  canvasMesh.rotation.y = Math.PI;
  canvasMesh.position.z = -0.048;

  const plaque = createWallPlaque('BLAUE STUNDE', '#161b26', '#f4c430', '#c9a23f', 0.9, 0.22);
  plaque.rotation.y = Math.PI;
  plaque.position.set(0, -0.78, -0.05);

  group.add(frame, canvasMesh, plaque);
  return group;
}

export interface BypassCabinetVisual {
  group: THREE.Group;
  setBypassed(bypassed: boolean, nowMs: number): void;
}

export function createBypassCabinetModel(size: Vec3): BypassCabinetVisual {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(size.x, size.y, size.z),
    new THREE.MeshStandardMaterial({ color: 0x262e3a, roughness: 0.5, metalness: 0.55 }),
  );
  body.castShadow = true;
  body.receiveShadow = true;

  const panelMat = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.4, metalness: 0.6 });
  for (let i = -1; i <= 1; i++) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.29, size.y * 0.86, 0.03), panelMat);
    door.position.set(i * size.x * 0.31, 0, size.z / 2 + 0.018);
    group.add(door);
  }

  const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.035), ledMat);
  led.position.set(0, size.y * 0.26, size.z / 2 + 0.03);
  group.add(body, led);

  return {
    group,
    setBypassed(bypassed: boolean, nowMs: number) {
      if (bypassed) ledMat.color.setHex(0x22c55e);
      else ledMat.color.setHex(Math.sin(nowMs / 320) > 0 ? 0xef4444 : 0x7f1d1d);
    },
  };
}

// ============================================================================
// A9: MISSION 4 „SEKTOR 4“ (HAFEN-ZOLLDEPOT)
// ============================================================================

const CONTAINER_PALETTES = [
  { bg: '#1e3a52', label: 'NORDLOGISTIK' },
  { bg: '#6b2c25', label: 'SEKTOR 4' },
  { bg: '#26463b', label: 'KAI NORD' },
  { bg: '#6e5324', label: 'ZOLLGUT' },
  { bg: '#313a4a', label: 'FRACHTDEPOT' },
];
const containerTexCache = new Map<string, THREE.CanvasTexture>();
const containerMatCache = new Map<string, THREE.MeshStandardMaterial>();
const matContainerCorner = new THREE.MeshStandardMaterial({ color: 0x1b212b, roughness: 0.5, metalness: 0.7 });
const matGoldSeal = new THREE.MeshStandardMaterial({
  color: 0xf4c430,
  roughness: 0.25,
  metalness: 0.9,
  emissive: 0x5c4200,
  emissiveIntensity: 0.35,
});

function getContainerTexture(bg: string, label: string): THREE.CanvasTexture {
  const key = `${bg}|${label}`;
  const cached = containerTexCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Wellblech-Rippen
  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, 0, 5, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 5, 0, 3, 256);
  }
  // Obere & untere Stahlrahmen-Kante
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 240, 512, 16);

  // Fiktive Beschriftung
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.font = "800 34px 'Barlow Condensed', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  containerTexCache.set(key, tex);
  return tex;
}

export function createShippingContainerModel(size: Vec3, variantIndex: number, isGold = false): THREE.Group {
  const group = new THREE.Group();
  const pal = isGold
    ? { bg: '#7c5d18', label: 'ZOLL · GOLDRESERVE' }
    : CONTAINER_PALETTES[Math.abs(variantIndex) % CONTAINER_PALETTES.length];
  const matKey = `${pal.bg}|${pal.label}`;
  let mat = containerMatCache.get(matKey);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ map: getContainerTexture(pal.bg, pal.label), roughness: 0.62, metalness: 0.42 });
    containerMatCache.set(matKey, mat);
  }

  const body = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), mat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Stahl-Eckbeschläge via InstancedMesh (8 → 1 Draw-Call)
  const cornerSpecs: InstanceSpec[] = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cornerSpecs.push({ x: sx * (size.x / 2 - 0.06), y: sy * (size.y / 2 - 0.06), z: sz * (size.z / 2 - 0.06) });
      }
    }
  }
  addInstancedBoxes(group, new THREE.BoxGeometry(0.18, 0.18, 0.18), matContainerCorner, cornerSpecs);

  // Bei Goldcontainer: goldenes Zollsiegel-Schloss auf der Ostseite (+X, Richtung goldDoor bei x=-18.8)
  if (isGold) {
    const seal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.45), matGoldSeal);
    seal.position.set(size.x / 2 + 0.035, 0, 0);
    group.add(seal);
  }

  return group;
}

export interface Sektor4DecorVisual {
  group: THREE.Group;
  update(nowMs: number): void;
}

export function createSektor4Decor(): Sektor4DecorVisual {
  const group = new THREE.Group();

  // Zollbüro-Flachdach + geschlossene Innendecke (x = 16..28, z = -22..-12, H = 3; Himmel/Meer über outsideWorld.ts)
  const officeRoof = new THREE.Mesh(
    new THREE.BoxGeometry(12.4, 0.16, 10.4),
    new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.82, flatShading: true }),
  );
  officeRoof.position.set(22, 3.15, -17); // Unterseite 6 cm über der Innendecke, sonst flimmern beide Flächen
  group.add(officeRoof);
  group.add(createStructuredCeiling(22, -17, 12.0, 10.0, 3.01, 3.2, 0x3c4757));

  const officeSign = createWallPlaque('ZOLLBÜRO · SEKTOR 4', '#111926', '#7dd3fc', '#38bdf8', 3.2, 0.5);
  officeSign.rotation.y = -Math.PI / 2;
  officeSign.position.set(15.74, 2.55, -14.7); // neben der Tür: das aufschwingende Blatt würde es sonst durchschneiden
  group.add(officeSign);

  // Gelb-schwarze Kaikanten-Markierung entlang z = 24.4 (≥ 2 cm im Außenbereich)
  const kaiStripe = new THREE.Mesh(
    new THREE.PlaneGeometry(58, 0.35),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  kaiStripe.rotation.x = -Math.PI / 2;
  kaiStripe.position.set(0, 0.022, 24.4);
  group.add(kaiStripe);

  // Poller mit Seil beidseits des Stegs (A60: ersetzt die früheren 1-m-Zäune, Steg vorn zum Boot offen)
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.6, metalness: 0.45, flatShading: true });
  const bollardCapMat = new THREE.MeshStandardMaterial({ color: 0xd4a72c, roughness: 0.5, metalness: 0.35, flatShading: true });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8b6f47, roughness: 0.92, metalness: 0.02, flatShading: true });
  for (const bx of [10.16, 13.84]) {
    for (const bz of [25.4, 28.0, 30.6, 33.15]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.96, 8), bollardMat);
      post.position.set(bx, 0.48, bz);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 8), bollardCapMat);
      cap.position.set(bx, 0.98, bz);
      group.add(post, cap);
    }
    for (let i = 0; i < 3; i++) {
      const zMid = 26.7 + i * 2.58;
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.52, 6), ropeMat);
      rope.rotation.x = Math.PI / 2;
      rope.position.set(bx, 0.78, zMid);
      group.add(rope);
    }
  }

  // Flucht-Schnellboot am Steg (bei x = 12, z = 35.2)
  const boat = new THREE.Group();
  boat.position.set(12, -0.05, 35.2);
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.34, metalness: 0.18 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.5, metalness: 0.5 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 4.6), hullMat);
  hull.position.y = 0.25;
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.18, 1.6, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(0, 0.26, 3.05);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.16, 4.5), trimMat);
  stripe.position.y = 0.46;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.52, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.45, roughness: 0.1 }),
  );
  cabin.position.set(0, 0.82, 0.5);
  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.6, 0.5), darkMat);
  motor.position.set(0, 0.48, -2.4);
  const navLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0x3ecf6e }),
  );
  navLight.position.set(0, 1.24, 0.5);
  boat.add(hull, bow, stripe, cabin, motor, navLight);
  group.add(boat);

  return {
    group,
    update(nowMs: number) {
      boat.position.y = -0.05 + Math.sin(nowMs / 650) * 0.08;
      boat.rotation.z = Math.sin(nowMs / 820) * 0.035;
      boat.rotation.x = Math.cos(nowMs / 940) * 0.02;
    },
  };
}

export interface HarborCraneVisual {
  group: THREE.Group;
  setMoved(moved: boolean, dt: number): void;
}

export function createHarborCraneModel(size: Vec3): HarborCraneVisual {
  const group = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xd99b1e, roughness: 0.48, metalness: 0.42 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.55, metalness: 0.62 });

  // Führerstand-Basis (passt exakt in 2 × 2 × 2)
  const cab = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), darkMat);
  cab.castShadow = true;
  cab.receiveShadow = true;
  const windowBand = new THREE.Mesh(
    new THREE.BoxGeometry(size.x + 0.04, 0.55, size.z * 0.72),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 }),
  );
  windowBand.position.y = 0.35;

  // Hoher Kranturm darüber
  const tower = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.6, 1.1), yellowMat);
  tower.position.y = size.y / 2 + 3.8;
  tower.castShadow = true;

  // Schwenkbarer Ausleger-Arm
  const pivot = new THREE.Group();
  pivot.position.set(0, size.y / 2 + 7.4, 0);
  // Anfangs zeigt der Ausleger Richtung Blocker (-7, -5.6 relativ zum Kran bei (-10, 23.6))
  const startYaw = Math.atan2(-7, -5.6);
  const endYaw = Math.atan2(8, -2.1); // Richtung placedBox (-2, 21.5)
  pivot.rotation.y = startYaw;

  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 11.5), yellowMat);
  boom.position.set(0, 0, 4.4);
  const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 2.2), darkMat);
  counterWeight.position.set(0, 0, -2.2);
  const hookCable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.8, 8), darkMat);
  hookCable.position.set(0, -2.1, 8.6);
  const spreader = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.28, 3.2), yellowMat);
  spreader.position.set(0, -4.0, 8.6);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
  );
  beacon.position.set(0, 0.65, 0);

  pivot.add(boom, counterWeight, hookCable, spreader, beacon);
  group.add(cab, windowBand, tower, pivot);

  let progress = 0;
  return {
    group,
    setMoved(moved: boolean, dt: number) {
      const target = moved ? 1 : 0;
      if (Math.abs(progress - target) < 0.001) return;
      progress += Math.sign(target - progress) * Math.min(Math.abs(target - progress), dt * 0.45);
      // Kürzesten Winkel interpolieren
      let diff = endYaw - startYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      pivot.rotation.y = startYaw + diff * progress;
    },
  };
}

export function createRadioMastModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x262e3a, roughness: 0.6, metalness: 0.5 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.72 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), baseMat);
  base.castShadow = true;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.34, 11.5, 6), steelMat);
  mast.position.y = size.y / 2 + 5.75;
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.14, 0.25, 14), steelMat);
  dish.rotation.x = Math.PI / 2;
  dish.position.set(0, size.y / 2 + 8.4, 0.42);
  const topLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );
  topLight.position.y = size.y / 2 + 11.65;

  group.add(base, mast, dish, topLight);
  return group;
}

export function createContrabandCrateModel(pos: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4f32, roughness: 0.84 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.5 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.64, 0.72), woodMat);
  box.position.y = 0.32;
  box.castShadow = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.75), bandMat);
  band.position.y = 0.32;
  group.add(box, band);
  return group;
}

// ============================================================================
// A10: MISSION 5 „PRIVATBANK VANDENBERG“ (HOCHHAUS-DIREKTIONSETAGE)
// ============================================================================

export function createVandenbergDecor(): THREE.Group {
  const group = new THREE.Group();

  // Decke über gesamter Etage (36,4 × 28,4 m, y = 3.22)
  group.add(createStructuredCeiling(0, 0, 36.4, 28.4, 3.22, 4.5, 0x3a4250));

  // Edler Marmor-Vorraum (x = -8..8, z = 0..8) mit polierter Reflexion (A48)
  const marble = new THREE.Mesh(
    new THREE.PlaneGeometry(15.6, 7.6),
    getMaterial('floor-marble', 5, 2.5),
  );
  marble.rotation.x = -Math.PI / 2;
  marble.position.set(0, 0.012, 4);
  marble.receiveShadow = true;
  group.add(marble);

  // A53: Echte Panoramafenster sitzen direkt über Block.look === 'glass' + outsideWorld.ts
  // Messingschild „PRIVATBANK VANDENBERG“ im Wandfeld neben dem Biometrie-Durchgang (der Türrahmen reicht fast bis zur Decke)
  const plaque = createWallPlaque('PRIVATBANK VANDENBERG', '#111827', '#f4c430', '#c9a23f', 1.46, 0.32);
  plaque.rotation.y = Math.PI;
  plaque.position.set(2.4, 1.78, -0.201);
  const plaqueBack = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.38, 0.1), new THREE.MeshStandardMaterial({ color: 0x8a6a2c, roughness: 0.4, metalness: 0.7 }));
  plaqueBack.position.set(2.4, 1.78, -0.148);
  group.add(plaqueBack, plaque);

  // Lastenaufzug-Rahmen am Fluchtpunkt (x = 16, z = -11.5)
  const liftFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 2.6, 2.4),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.75 }),
  );
  liftFrame.position.set(17.78, 1.3, -11.5);
  const liftSign = createWallPlaque('LASTENAUFZUG · FLUCHT', '#0d1f17', '#4ade80', '#22c55e', 1.8, 0.36);
  liftSign.rotation.y = -Math.PI / 2;
  liftSign.position.set(17.7, 2.72, -11.5);
  group.add(liftFrame, liftSign);

  return group;
}

export interface BiometryScannerVisual {
  group: THREE.Group;
  setUnlocked(unlocked: boolean, nowMs: number): void;
}

export function createBiometryScannerModel(pos: Vec3): BiometryScannerVisual {
  const group = new THREE.Group();
  group.position.set(pos.x, pos.y, pos.z);
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.38, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.72 }),
  );
  const padMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.2), padMat);
  pad.rotation.y = Math.PI; // zeigt nach -Z in den Flur!
  pad.position.z = -0.056;
  group.add(box, pad);

  return {
    group,
    setUnlocked(unlocked: boolean, nowMs: number) {
      if (unlocked) padMat.color.setHex(0x22c55e);
      else padMat.color.setHex(Math.sin(nowMs / 350) > 0 ? 0xef4444 : 0x38bdf8);
    },
  };
}

export interface DualKeyVisual {
  group: THREE.Group;
  setState(state: 'idle' | 'turned' | 'window' | 'open', nowMs: number): void;
}

export function createDualKeyTerminalModel(pos: Vec3, label: 'A' | 'B'): DualKeyVisual {
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);

  const standMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.42, metalness: 0.68 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.28, metalness: 0.88 });

  const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.28, 0.46), standMat);
  pillar.position.y = 0.64;
  pillar.castShadow = true;

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.54), brassMat);
  cap.position.y = 1.3;

  const keyCylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 14), brassMat);
  keyCylinder.position.y = 1.37;

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), beaconMat);
  beacon.position.y = 1.56;

  const sign = createWallPlaque(`SCHLÜSSEL ${label}`, '#0f172a', '#fde68a', '#f59e0b', 0.5, 0.22);
  sign.rotation.y = label === 'A' ? Math.PI / 2 : -Math.PI / 2;
  sign.position.set(label === 'A' ? 0.24 : -0.24, 1.05, 0);

  group.add(pillar, cap, keyCylinder, beacon, sign);

  return {
    group,
    setState(state, nowMs) {
      if (state === 'open') {
        beaconMat.color.setHex(0x22c55e);
      } else if (state === 'turned') {
        beaconMat.color.setHex(0x4ade80);
      } else if (state === 'window') {
        beaconMat.color.setHex(Math.sin(nowMs / 100) > 0 ? 0xf59e0b : 0xef4444);
      } else {
        beaconMat.color.setHex(0x38bdf8);
      }
    },
  };
}

// ============================================================================
// A11: MISSION 6 „COLDVAULT“ (KRYO-DATENBUNKER)
// ============================================================================

export function createColdVaultDecor(): THREE.Group {
  const group = new THREE.Group();

  // Betonbunker-Decke (44,4 × 24,4 m, y = 3.42)
  group.add(createStructuredCeiling(0, 0, 44.4, 24.4, 3.42, 4.5, 0x323d4d));

  // Kryo-Kühlleitungen unter der Decke durch Hauptgang & Serverraum
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.35, metalness: 0.72 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  for (const z of [-1.8, 1.8, 6.2, 8.8]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 20, 10), pipeMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, 3.16, z);
    group.add(pipe);
  }
  // Leuchtende Cyan-Kühlstreifen im Hauptgang
  for (const z of [-2.6, 2.6]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(18, 0.05, 0.05), glowMat);
    strip.position.set(0, 3.3, z);
    group.add(strip);
  }

  // Boden-Leitlinie im Hauptgang
  const floorLine = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 0.22),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  floorLine.rotation.x = -Math.PI / 2;
  floorLine.position.set(0, 0.015, 0);
  group.add(floorLine);

  // Bunker-Schild über dem Hauptgang-Durchgang
  const sign = createWallPlaque('COLDVAULT · KRYO-SEKTOR B2', '#061522', '#22d3ee', '#0ea5e9', 2.5, 0.36);
  sign.rotation.y = -Math.PI / 2;
  sign.position.set(-10.24, 2.98, 0);
  group.add(sign);

  return group;
}

let serverRowTexCache: THREE.CanvasTexture | null = null;
function getBunkerServerTexture(): THREE.CanvasTexture {
  if (serverRowTexCache) return serverRowTexCache;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0d1520';
  ctx.fillRect(0, 0, 512, 256);

  for (let col = 0; col < 6; col++) {
    const x = 6 + col * 84;
    ctx.fillStyle = '#141f2e';
    ctx.fillRect(x, 8, 76, 240);
    ctx.strokeStyle = '#243447';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, 8, 76, 240);
    for (let row = 0; row < 12; row++) {
      const y = 18 + row * 19;
      ctx.fillStyle = '#0a1019';
      ctx.fillRect(x + 6, y, 64, 12);
      ctx.fillStyle = (col + row) % 3 === 0 ? '#22d3ee' : '#3ecf6e';
      ctx.fillRect(x + 10, y + 4, 8, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x + 24, y + 4, 38, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  serverRowTexCache = tex;
  return tex;
}

export function createBunkerServerRowModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const frontMat = new THREE.MeshStandardMaterial({
    map: getBunkerServerTexture(),
    roughness: 0.36,
    metalness: 0.65,
    emissive: 0x062c3d,
    emissiveIntensity: 0.55,
  });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x141d29, roughness: 0.5, metalness: 0.62 });
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(1, size.x - 0.42), size.y, size.z),
    [sideMat, sideMat, sideMat, sideMat, frontMat, frontMat],
  );
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  return group;
}

export interface DataCoreVisual {
  group: THREE.Group;
  update(nowMs: number, copied: boolean): void;
}

export function createDataCoreModel(size: Vec3): DataCoreVisual {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x162231, roughness: 0.35, metalness: 0.78 });
  const coreD = Math.max(0.4, size.z - 0.04);
  const base = new THREE.Mesh(new THREE.BoxGeometry(size.x, 0.32, coreD), frameMat);
  base.position.y = -size.y / 2 + 0.16;
  const top = new THREE.Mesh(new THREE.BoxGeometry(size.x, 0.26, coreD), frameMat);
  top.position.y = size.y / 2 - 0.13;

  const coreMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const cylL = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, size.y - 0.58, 16), coreMat);
  cylL.position.set(-0.44, 0, 0);
  const cylR = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, size.y - 0.58, 16), coreMat);
  cylR.position.set(0.44, 0, 0);

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(size.x * 0.92, size.y - 0.58, coreD * 0.88),
    new THREE.MeshStandardMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.22,
      roughness: 0.1,
      depthWrite: false,
    }),
  );

  group.add(base, top, cylL, cylR, glass);
  return {
    group,
    update(nowMs: number, copied: boolean) {
      if (copied) coreMat.color.setHex(0x22c55e);
      else coreMat.color.setHex(Math.sin(nowMs / 240) > 0 ? 0x22d3ee : 0x0ea5e9);
    },
  };
}

export function createHackingTerminalModel(pos: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, pos.y, pos.z);
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.42, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x141d28, roughness: 0.45, metalness: 0.72 }),
  );
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.3),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  screen.position.z = -0.076;
  group.add(housing, screen);
  return group;
}

export function createEmpJunctionModel(pos: Vec3): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos.x, pos.y, pos.z);
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.62, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.72 }),
  );
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.14, 0.19, 20),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  ring.position.z = -0.11;
  group.add(box, ring);
  return group;
}

export function createWalletRackModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.75 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), frameMat);
  body.castShadow = true;
  body.receiveShadow = true;
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const cols = Math.max(2, Math.floor(size.x / 0.8));
  for (let i = 0; i < cols; i++) {
    const x = -size.x / 2 + (i + 0.5) * (size.x / cols);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.04), ledMat);
    slot.position.set(x, size.y * 0.18, size.z / 2 + 0.025);
    group.add(slot);
  }
  group.add(body);
  return group;
}

export function createBunkerCratesModel(size: Vec3): THREE.Group {
  const group = new THREE.Group();
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 });
  const main = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), crateMat);
  main.castShadow = true;
  main.receiveShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(size.x + 0.02, 0.1, size.z + 0.02), trimMat);
  stripe.position.y = size.y * 0.22;
  group.add(main, stripe);
  return group;
}
