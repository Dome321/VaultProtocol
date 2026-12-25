import { buildCityGround, kerbs, planCity, ROAD_Y, streetCabinGeometry, streetCarGeometry, streetPersonGeometry, type CityInput, type Rect } from './cityGround';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Block, MissionDefinition } from '../../core/mission';
import { materialForBlock } from '../materials';
import { batchStaticGroup } from './staticBatch';

/**
 * A53 Offene Ränder & Außenwelt:
 * Baut für jede Mission eine nicht betretbare, lebendige Nacht-Außenwelt (Nah 0–25 m,
 * Mittel 25–90 m mit 6 Gebäudetypen, Fern 90–220 m + Himmelskuppel).
 * Alle Stadtgebäude nutzen einen gemeinsamen Instanced-Weltmaß-Shader (1,2 × 1,5 m Fenster,
 * 3,2 m Geschosshöhe, warmes Straßenlicht unten, Dunst in der Ferne) = 1 Draw Call.
 * Budget: <= 40 Draw Calls gesamt, keine Schatten, keine zusätzlichen Echtzeit-Lichter.
 */

export interface OutsideWorldVisual {
  group: THREE.Group;
  /** `closed` = die Polizei hat abgesperrt: es kommt kein neuer Verkehr mehr nach. */
  update(dt: number, nowMs: number, closed?: boolean): void;
  setLowDetail?(low: boolean): void;
  dispose(): void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ── Gemeinsame Materialien & prozedurale Texturen ───────────────────────────

let sharedGlassMat: THREE.MeshStandardMaterial | null = null;
export function getWindowGlassMaterial(): THREE.MeshStandardMaterial {
  if (sharedGlassMat) return sharedGlassMat;
  sharedGlassMat = new THREE.MeshStandardMaterial({
    color: 0x7ab6e8,
    roughness: 0.26,
    metalness: 0.08,
    envMapIntensity: 0.28,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return sharedGlassMat;
}

let sharedFrameMat: THREE.MeshStandardMaterial | null = null;
function getMetalFrameMaterial(): THREE.MeshStandardMaterial {
  if (sharedFrameMat) return sharedFrameMat;
  sharedFrameMat = new THREE.MeshStandardMaterial({
    color: 0x161c26,
    roughness: 0.42,
    metalness: 0.72,
  });
  return sharedFrameMat;
}

let sharedWireMat: THREE.MeshStandardMaterial | null = null;
function getChainlinkMaterial(): THREE.MeshStandardMaterial {
  if (sharedWireMat) return sharedWireMat;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(130, 148, 172, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let i = -64; i <= 128; i += 16) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 64, 64);
    ctx.moveTo(i, 64);
    ctx.lineTo(i + 64, 0);
  }
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedWireMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0x7b889a,
    roughness: 0.55,
    metalness: 0.6,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return sharedWireMat;
}

/**
 * 1 m × 1 m weltmaßstäbliche Regentextur (#71):
 * Feine fast senkrechte Schlieren (2–4 mm breit, 4–12 cm lang) + wenige kleine stehende Tropfen.
 */
function createRainStreakTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  const rnd = mulberry32(5502);

  // Wenige feine senkrechte Schlieren (256 px = 1,0 m → 1 px ≈ 3,9 mm, 10–30 px = 4–12 cm)
  for (let i = 0; i < 18; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const len = 11 + rnd() * 19; // 4,3..11,7 cm
    const dx = -0.6 - rnd() * 0.8; // fast senkrecht
    const grad = ctx.createLinearGradient(x, y, x + dx, y + len);
    grad.addColorStop(0.0, 'rgba(185, 224, 255, 0.0)');
    grad.addColorStop(0.75, 'rgba(198, 232, 255, 0.38)');
    grad.addColorStop(1.0, 'rgba(225, 244, 255, 0.72)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 0.7 + rnd() * 0.35; // ~2,7–4,1 mm
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + len);
    ctx.stroke();
  }
  // Wenige kleine stehende Tropfen auf der Scheibe (2–3 mm)
  ctx.fillStyle = 'rgba(205, 235, 255, 0.45)';
  for (let i = 0; i < 24; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    ctx.fillRect(x, y, 1.1, 1.6);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Instanzierter Weltmaß-Fassaden-Shader (#71 #2 & #3):
 * - Einheitliche Fenster 1,2 × 1,5 m bei Geschosshöhe 3,2 m auf jedem Gebäude
 * - Fassadenwand #1c2433..#3a322d (nie rein schwarz!), Geschossbänder, Dachkante
 * - Untere 6 m durch Straßenlicht wärmer, ferne Häuser blauer/heller im Nachtdunst
 * - Einzelne Fenster schalten zyklisch über `uTick` um
 */
function createCityBuildingMaterial(fogColorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTick: { value: 0 },
      uFogColor: { value: new THREE.Color(fogColorHex) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSize;
      attribute vec3 aTint;
      attribute float aSeed;
      attribute float aShop;
      varying float vShop;
      varying vec3 vNormalLocal;
      varying vec3 vNormalWorld;
      varying vec3 vTint;
      varying float vFaceU;
      varying float vFaceV;
      varying float vBuildingH;
      varying vec2 vSeed;
      varying float vDist;

      void main() {
        vNormalLocal = normal;
        vTint = aTint;
        // Einmal pro Haus gerundet: im Bildpunkt gerundet kippt der Wert an der Kante und die Fenster rauschen
        vSeed = vec2(floor(aSeed * 31.0), floor(aSeed * 53.0));
        vShop = aShop;
        vBuildingH = aSize.y;

        if (abs(normal.x) > 0.5) {
          vFaceU = (position.z + 0.5) * aSize.z;
        } else {
          vFaceU = (position.x + 0.5) * aSize.x;
        }
        vFaceV = (position.y + 0.5) * aSize.y;

        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vec4 mv = viewMatrix * wp;
        vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTick;
      uniform vec3 uFogColor;
      varying vec3 vNormalLocal;
      varying vec3 vNormalWorld;
      varying vec3 vTint;
      varying float vFaceU;
      varying float vFaceV;
      varying float vBuildingH;
      varying vec2 vSeed;
      varying float vDist;
      varying float vShop;

      float hash21(vec2 p) {
        vec2 q = mod(floor(p), 37.0);
        return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43.5453);
      }

      void main() {
        vec3 moonDir = normalize(vec3(-0.42, 0.68, -0.58));
        float sideLight = 0.68 + 0.34 * max(0.0, dot(normalize(vNormalWorld), moonDir));

        // Grundfarbe der Hauswand (nie schwarz)
        vec3 wallCol = vTint * sideLight;

        // Dachfläche: dunkles Flachdach mit leichtem Rand-Kontrast, keine Fenster
        if (vNormalLocal.y > 0.5) {
          vec3 roofCol = vec3(0.11, 0.14, 0.19) * sideLight;
          float dHaze = smoothstep(55.0, 210.0, vDist);
          roofCol = mix(roofCol, vec3(0.12, 0.19, 0.31), dHaze * 0.55);
          gl_FragColor = vec4(roofCol, 1.0);
          return;
        }

        // Untere 6 m durch Straßenlaternen wärmer aufgehellt
        float streetGlow = 1.0 - smoothstep(1.0, 7.0, vFaceV);
        wallCol += vec3(0.095, 0.068, 0.032) * streetGlow;

        // Dachkante (oberste 0,45 m) & Sockelband (0,4 m)
        float isParapet = step(vBuildingH - 0.45, vFaceV);
        float isPlinth = step(vFaceV, 0.45);

        // Einheitliches Weltmaß: Bucht 2,4 m breit (Fenster 1,2 m), Geschoss 3,2 m hoch (Fenster 1,5 m)
        float bayW = 2.4;
        float flrH = 3.2;
        float uInBay = mod(vFaceU, bayW);
        float vInFlr = mod(vFaceV, flrH);
        float colIdx = floor(vFaceU / bayW);
        float flrIdx = floor(vFaceV / flrH);

        // Geschosslinie (dunkleres Sims-Band)
        float slabLine = 1.0 - step(0.24, vInFlr);
        wallCol = mix(wallCol, wallCol * 0.72, slabLine * 0.75);

        // Fensteröffnung 1,2 × 1,5 m innerhalb 2,4 × 3,2 m
        bool inWinX = (uInBay > 0.60) && (uInBay < 1.80);
        bool inWinY = (vInFlr > 0.85) && (vInFlr < 2.35);
        bool inWin = inWinX && inWinY && (isParapet < 0.5) && (isPlinth < 0.5) && (vFaceV < vBuildingH - 0.6);

        vec3 col = wallCol;
        if (isParapet > 0.5) {
          col = wallCol * 1.16 + vec3(0.02, 0.025, 0.035);
        } else if (inWin) {
          float seedCell = floor(vSeed.x + 0.5);
          float h = hash21(vec2(colIdx + seedCell, flrIdx + seedCell * 3.0));
          // Einzelne Fenster wechseln alle ~14 s sauber pro ganzes Fenster um
          float tickStep = mod(uTick, 64.0);
          float flipHash = hash21(vec2(colIdx * 3.0 + tickStep, flrIdx + seedCell));
          bool toggled = flipHash > 0.965;
          bool lit = (h < 0.31) != toggled;

          if (lit) {
            bool warm = hash21(vec2(colIdx + 9.0, flrIdx + seedCell * 2.0)) < 0.62;
            vec3 winEm = warm ? vec3(0.98, 0.82, 0.50) : vec3(0.60, 0.83, 0.98);
            float vertShade = mix(0.84, 1.0, (vInFlr - 0.85) / 1.5);
            col = winEm * vertShade * (0.82 + 0.18 * h);
          } else {
            // Himmel spiegelt sich im oberen Teil der Scheibe
            col = mix(vec3(0.03, 0.045, 0.075), vec3(0.085, 0.125, 0.19), smoothstep(0.85, 2.35, vInFlr));
          }
          // Rahmen und Mittelsprosse
          float edge = min(min(uInBay - 0.60, 1.80 - uInBay), min(vInFlr - 0.85, 2.35 - vInFlr));
          if (edge < 0.06 || abs(uInBay - 1.2) < 0.025) col = wallCol * 0.55 + vec3(0.02);
        }

        // Erdgeschoss mit Laden: Schaufenster zwischen Pfeilern, darüber ein Schild
        if (vShop > 0.5 && vFaceV < 3.45) {
          float seedS = floor(vSeed.y + 0.5);
          float bay = floor(vFaceU / 3.2);
          float u = mod(vFaceU, 3.2);
          vec3 sign = 0.5 + 0.5 * cos(6.2831 * (hash21(vec2(seedS, 3.0)) + vec3(0.0, 0.33, 0.67)));
          col = wallCol * 0.6;
          if (vFaceV > 2.75 && vFaceV < 3.3) col = sign * 0.22 + 0.03;
          else if (vFaceV > 0.45 && vFaceV < 2.6 && u > 0.25 && u < 2.95) {
            bool open = hash21(vec2(bay + seedS, 7.0)) < 0.7;
            vec3 inside = mix(vec3(0.95, 0.74, 0.42), vec3(0.72, 0.86, 0.95), step(0.6, hash21(vec2(seedS, 11.0))));
            // Auslage: dunkle Silhouetten unten, helle Decke oben
            float goods = step(vFaceV, 0.75 + 0.75 * hash21(vec2(floor(vFaceU * 2.6) + seedS, 5.0)));
            col = open ? inside * mix(0.34, 0.7, (vFaceV - 0.45) / 2.15) * (1.0 - 0.62 * goods) : vec3(0.045, 0.06, 0.085);
            if (min(min(u - 0.25, 2.95 - u), min(vFaceV - 0.45, 2.6 - vFaceV)) < 0.06 || abs(u - 1.6) < 0.03) col = vec3(0.05, 0.055, 0.065);
          }
        }

        // Ferne Gebäude blauer/heller im Nachtdunst
        float farHaze = smoothstep(55.0, 215.0, vDist);
        col = mix(col, uFogColor * 1.25 + vec3(0.05, 0.09, 0.16), farHaze * 0.58);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createCrestFlagTexture(baseHex: string, crestHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 80;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 80);
  // Schärpe + einfaches geometrisches Fantasiewappen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, 32, 128, 16);
  ctx.fillStyle = crestHex;
  ctx.beginPath();
  ctx.moveTo(64, 16);
  ctx.lineTo(84, 40);
  ctx.lineTo(64, 64);
  ctx.lineTo(44, 40);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 124, 76);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Laubkrone aus versetzten, kantigen Klumpen. */
function lindenCrown(): THREE.BufferGeometry {
  const parts = ([[0, 0, 0, 1.35, 1.15], [0.75, -0.35, 0.3, 0.95, 0.8], [-0.65, -0.25, 0.5, 1.0, 0.85], [0.05, -0.45, -0.8, 0.95, 0.8], [0.1, 0.85, 0.05, 0.85, 0.75]] as const).map(([x, y, z, r, h], i) => {
    const g = new THREE.IcosahedronGeometry(1, 0);
    g.rotateY(i * 1.3);
    g.scale(r, h, r);
    g.translate(x, y, z);
    return g;
  });
  const m = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return m;
}

/** Palmwedel, nach außen geknickt und hängend. */
function palmCrown(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.BoxGeometry(0.5, 0.05, 2.7, 1, 1, 4);
    g.translate(0, 0, 1.35);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const u = p.getZ(k) / 2.7;
      p.setX(k, p.getX(k) * (1.1 - u * 0.85));
      p.setY(k, p.getY(k) + 0.75 * u - 1.75 * u * u + (i % 2) * 0.16);
    }
    g.rotateY((i / 9) * Math.PI * 2);
    g.computeVertexNormals();
    parts.push(g);
  }
  const m = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return m;
}

function createRoofWedgeGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const v = new Float32Array([
    -0.5, -0.5, -0.5,  0.0, 0.5, 0.5,  0.0, 0.5, -0.5,
    -0.5, -0.5, -0.5,  -0.5, -0.5, 0.5,  0.0, 0.5, 0.5,
     0.5, -0.5, 0.5,  0.0, 0.5, -0.5,  0.0, 0.5, 0.5,
     0.5, -0.5, 0.5,  0.5, -0.5, -0.5,  0.0, 0.5, -0.5,
    -0.5, -0.5, 0.5,  0.5, -0.5, 0.5,  0.0, 0.5, 0.5,
     0.5, -0.5, -0.5,  -0.5, -0.5, -0.5,  0.0, 0.5, -0.5,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

// ── Block-Darstellung für look: 'open' | 'glass' ─────────────────────────────

export function buildOpenPerimeterMesh(b: Block, missionId: string): THREE.Group {
  const group = new THREE.Group();
  const alongX = b.size.x >= b.size.z;
  const len = alongX ? b.size.x : b.size.z;
  const frameMat = getMetalFrameMaterial();

  // M2-Tunnel-Enden & M4-Steg-Ende: kein sperrender Balken vor der Flucht/Straße
  if (
    (missionId === 'm02-konvoi' && alongX && Math.abs(Math.abs(b.pos.z) - 80) < 1) ||
    (missionId === 'm04-sektor4' && alongX && b.pos.z > 32)
  ) {
    const threshold = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.06, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x333c48, roughness: 0.85, metalness: 0.1 }),
    );
    threshold.position.set(b.pos.x, 0.03, b.pos.z);
    group.add(threshold);
    return group;
  }

  const isHighway = missionId === 'm02-konvoi';
  const isHarborWater = missionId === 'm04-sektor4' && alongX && b.pos.z > 20;
  const isFence =
    missionId === 'm00-probelauf' ||
    missionId === 'm01-lindenhof' ||
    (missionId === 'm04-sektor4' && !isHarborWater);

  const railHeight = isHighway ? 0.78 : isHarborWater ? 0.48 : 1.05;
  const postStep = 2.0;
  const postCount = Math.max(2, Math.floor(len / postStep) + 1);
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x363e4a, roughness: 0.88, metalness: 0.06 });

  const curbH = isHarborWater ? 0.32 : 0.15;
  const curb = new THREE.Mesh(
    new THREE.BoxGeometry(alongX ? len : 0.24, curbH, alongX ? 0.24 : len),
    curbMat,
  );
  curb.position.set(b.pos.x, curbH / 2, b.pos.z);
  group.add(curb);

  const startOffset = -len / 2 + 0.08;
  const usableLen = Math.max(0.2, len - 0.16);
  const postGeo = new THREE.BoxGeometry(0.06, railHeight, 0.06);
  const posts = new THREE.InstancedMesh(postGeo, frameMat, postCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < postCount; i++) {
    const t = postCount === 1 ? 0.5 : i / (postCount - 1);
    const u = startOffset + t * usableLen;
    dummy.position.set(
      b.pos.x + (alongX ? u : 0),
      railHeight / 2,
      b.pos.z + (alongX ? 0 : u),
    );
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  }
  posts.instanceMatrix.needsUpdate = true;
  group.add(posts);

  if (isHighway) {
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.68 });
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? len : 0.08, 0.26, alongX ? 0.08 : len),
      beamMat,
    );
    beam.position.set(b.pos.x, 0.62, b.pos.z);
    group.add(beam);
  } else {
    const railHeights = isHarborWater ? [0.46] : [0.55, railHeight];
    for (const ry of railHeights) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(alongX ? len : 0.055, 0.055, alongX ? 0.055 : len),
        frameMat,
      );
      rail.position.set(b.pos.x, ry, b.pos.z);
      group.add(rail);
    }
    if (isFence) {
      const meshMat = getChainlinkMaterial().clone();
      if (meshMat.map) {
        meshMat.map = meshMat.map.clone();
        meshMat.map.repeat.set(Math.max(1, len / 1.5), 0.7);
        meshMat.map.needsUpdate = true;
      }
      const meshPlane = new THREE.Mesh(new THREE.PlaneGeometry(len, railHeight - curbH), meshMat);
      meshPlane.position.set(b.pos.x, curbH + (railHeight - curbH) / 2, b.pos.z);
      if (!alongX) meshPlane.rotation.y = Math.PI / 2;
      group.add(meshPlane);
    }
  }

  return group;
}

export function buildGlassFacadeMesh(b: Block, missionId: string): THREE.Group {
  const group = new THREE.Group();
  const alongX = b.size.x >= b.size.z;
  const len = alongX ? b.size.x : b.size.z;
  const thick = alongX ? b.size.z : b.size.x;
  const totalH = b.size.y;
  const y0 = b.pos.y - totalH / 2; // Obergeschosse stehen nicht auf dem Boden
  const sillH = Math.min(0.35, totalH * 0.25);
  const lintelH = Math.min(0.35, totalH * 0.25);
  const glassH = Math.max(0.25, totalH - sillH - lintelH);

  const wallMat = materialForBlock(b, missionId);
  const frameMat = getMetalFrameMaterial();
  const glassMat = getWindowGlassMaterial();

  const sxSill = alongX ? Math.max(0.05, len - 0.001) : thick;
  const szSill = alongX ? thick : Math.max(0.05, len - 0.001);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(sxSill, sillH, szSill), wallMat);
  sill.position.set(b.pos.x, y0 + sillH / 2, b.pos.z);
  sill.receiveShadow = true;

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(sxSill, lintelH, szSill), wallMat);
  lintel.position.set(b.pos.x, y0 + totalH - lintelH / 2, b.pos.z);
  lintel.castShadow = true;
  lintel.receiveShadow = true;

  group.add(sill, lintel);

  const railGeo = new THREE.BoxGeometry(alongX ? len : 0.06, 0.06, alongX ? 0.06 : len);
  const botRail = new THREE.Mesh(railGeo, frameMat);
  botRail.position.set(b.pos.x, y0 + sillH + 0.03, b.pos.z);
  const topRail = new THREE.Mesh(railGeo, frameMat);
  topRail.position.set(b.pos.x, y0 + totalH - lintelH - 0.03, b.pos.z);
  group.add(botRail, topRail);

  const postCount = Math.max(2, Math.round(len / 2.0) + 1);
  const postGeo = new THREE.BoxGeometry(0.06, glassH, 0.06);
  const posts = new THREE.InstancedMesh(postGeo, frameMat, postCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < postCount; i++) {
    const t = i / (postCount - 1);
    const u = -len / 2 + 0.03 + t * Math.max(0.02, len - 0.06);
    dummy.position.set(
      b.pos.x + (alongX ? u : 0),
      y0 + sillH + glassH / 2,
      b.pos.z + (alongX ? 0 : u),
    );
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  }
  posts.instanceMatrix.needsUpdate = true;
  group.add(posts);

  const pane = new THREE.Mesh(new THREE.PlaneGeometry(len, glassH), glassMat);
  pane.position.set(b.pos.x, y0 + sillH + glassH / 2, b.pos.z);
  if (!alongX) pane.rotation.y = Math.PI / 2;
  pane.renderOrder = 2;
  group.add(pane);

  return group;
}

/** Straße direkt vor dem Vorplatz der schnellen Überfälle (Mitte der Fahrbahn). */
const SHOP_ROAD_Z: Record<string, number> = { 's01-tankstelle': -26, 's02-supermarkt': -24, 's03-juwelier': -21, 's04-pfandhaus': -21, 's05-elektromarkt': -23, 's06-postamt': -21, 's07-stadtbank': -21, 's08-depot': -21, 's09-hotel': -21 };

/** Querstraße im Westen, wo der Hof weiter hinausragt als üblich. */
const SHOP_ROAD_X: Record<string, number> = { 's09-hotel': -40 };

// ── Außenwelt-Aufbau je Mission ──────────────────────────────────────────────

interface CarMotion {
  idx: number;
  axis: 'x' | 'z';
  min: number;
  max: number;
  speed: number;
  fixedCoord: number;
  y: number;
  len: number;
  w: number;
}

interface PedMotion {
  idx: number;
  axis: 'x' | 'z';
  min: number;
  max: number;
  speed: number;
  fixedCoord: number;
  y: number;
  phase: number;
}

interface BeaconSpot {
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface BuildingSpec {
  x: number;
  yBase: number;
  z: number;
  w: number;
  h: number;
  d: number;
  tint: number;
  type: 0 | 1 | 2 | 3 | 4 | 5;
}

export interface TrafficLaneBounds {
  kind: 'car' | 'ped';
  axis: 'x' | 'z';
  minAlong: number;
  maxAlong: number;
  fixedCoord: number;
  halfWidth: number;
  yMin: number;
  yMax: number;
}

export function computeMissionFloorBounds(mission: MissionDefinition): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  let minX = -20;
  let maxX = 20;
  let minZ = -20;
  let maxZ = 20;
  let firstFloor = true;
  for (const b of mission.blocks) {
    if (b.kind !== 'floor' || b.spawnOn) continue;
    const x0 = b.pos.x - b.size.x / 2;
    const x1 = b.pos.x + b.size.x / 2;
    const z0 = b.pos.z - b.size.z / 2;
    const z1 = b.pos.z + b.size.z / 2;
    if (firstFloor) {
      minX = x0;
      maxX = x1;
      minZ = z0;
      maxZ = z1;
      firstFloor = false;
    } else {
      minX = Math.min(minX, x0);
      maxX = Math.max(maxX, x1);
      minZ = Math.min(minZ, z0);
      maxZ = Math.max(maxZ, z1);
    }
  }
  return { minX, maxX, minZ, maxZ };
}

function buildMissionTrafficLanes(mission: MissionDefinition): {
  cars: CarMotion[];
  peds: PedMotion[];
} {
  const mid = mission.id;
  const cars: CarMotion[] = [];
  const peds: PedMotion[] = [];

  if (mid === 'm02-konvoi') {
    for (let i = 0; i < 5; i++) {
      cars.push({
        idx: cars.length,
        axis: 'z',
        min: -195,
        max: -84,
        speed: i % 2 === 0 ? 15 + i * 2 : -(14 + i * 2),
        fixedCoord: i % 2 === 0 ? 2.2 : -2.2,
        y: 0.05,
        len: 4.3,
        w: 1.9,
      });
      cars.push({
        idx: cars.length,
        axis: 'z',
        min: -155,
        max: 155,
        speed: i % 2 === 0 ? 16 : -15,
        fixedCoord: i % 2 === 0 ? 51.8 : 56.2,
        y: -15.75,
        len: 4.2,
        w: 1.85,
      });
    }
  } else if (mid === 'm05-vandenberg') {
    const streetY = -72;
    for (let i = 0; i < 12; i++) {
      const onZ = i % 2 === 0;
      const dir = i % 4 < 2 ? 1 : -1;
      const roadIdx = i % 2 === 0 ? -24 : -52;
      cars.push({
        idx: i,
        axis: onZ ? 'z' : 'x',
        min: -165,
        max: 165,
        speed: dir * (13 + (i % 3) * 4),
        fixedCoord: roadIdx + dir * 2.5,
        y: streetY + 0.35,
        len: 4.8,
        w: 2.0,
      });
    }
  } else if (mid === 'm00-probelauf') {
    for (let i = 0; i < 6; i++) {
      const north = i >= 3;
      const dir = i % 2 === 0 ? 1 : -1;
      cars.push({
        idx: i,
        axis: 'x',
        min: -85,
        max: 85,
        speed: dir * 11,
        fixedCoord: north ? 44.5 + dir * 1.4 : -38 + dir * 1.4,
        y: -0.03,
        len: 4.3,
        w: 1.85,
      });
    }
  } else if (mid === 'm04-sektor4') {
    for (let i = 0; i < 6; i++) {
      cars.push({
        idx: i,
        axis: 'x',
        min: -100,
        max: 100,
        speed: (i % 2 === 0 ? 1 : -1) * 12,
        fixedCoord: i % 2 === 0 ? -36 : -40,
        y: -0.03,
        len: 4.5,
        w: 1.9,
      });
    }
  } else if (mid === 'm06-coldvault') {
    // Unterirdische Eiskaverne: kein Oberflächenverkehr
  } else if (mid === 'm09-muenzamt') {
    for (let i = 0; i < 4; i++) {
      cars.push({
        idx: cars.length,
        axis: 'x',
        min: -95,
        max: 95,
        speed: (i % 2 === 0 ? 1 : -1) * 10,
        fixedCoord: -18.5 - (i % 2) * 2.6,
        y: -0.04,
        len: 4.3,
        w: 1.85,
      });
    }
    for (let i = 0; i < 2; i++) {
      cars.push({
        idx: cars.length,
        axis: 'z',
        min: -95,
        max: 95,
        speed: i === 0 ? 10.5 : -10.5,
        fixedCoord: i === 0 ? -35.0 : -38.2,
        y: -0.04,
        len: 4.3,
        w: 1.85,
      });
    }
  } else if (mid === 'm10-reserve') {
    for (let i = 0; i < 8; i++) {
      const onX = i % 2 === 0;
      cars.push({
        idx: i,
        axis: onX ? 'x' : 'z',
        min: -92,
        max: 92,
        speed: (i % 4 < 2 ? 1 : -1) * 11,
        fixedCoord: onX ? -39.5 + (i % 2) * 3.0 : -48 + (i % 2) * 3.0,
        y: -0.04,
        len: 4.4,
        w: 1.9,
      });
    }
  } else {
    // M1 (Lindenhof), M3 (Kronberg), M7 (Mirage), M8 (Belvedere)
    const isLindenhof = mid === 'm01-lindenhof';
    const isKronberg = mid === 'm03-kronberg';
    const isMirage = mid === 'm07-mirage';
    const isBelvedere = mid === 'm08-belvedere';

    const southRoadZ = mid in SHOP_ROAD_Z ? SHOP_ROAD_Z[mid] : isLindenhof ? -28.8 : isKronberg ? -23.5 : isMirage ? -21.5 : -46.5;
    const westRoadX = mid in SHOP_ROAD_X ? SHOP_ROAD_X[mid] : isLindenhof ? -25.4 : isKronberg ? -22.5 : isMirage ? -27.5 : -34.8;

    for (let i = 0; i < 6; i++) {
      const onX = i % 2 === 0;
      const laneDir = i % 4 < 2 ? 1 : -1;
      cars.push({
        idx: cars.length,
        axis: onX ? 'x' : 'z',
        min: -95,
        max: 95,
        speed: laneDir * (9.5 + (i % 3) * 2.5),
        fixedCoord: onX ? southRoadZ + laneDir * 1.65 : westRoadX + laneDir * 1.65,
        y: -0.03,
        len: 4.3,
        w: 1.85,
      });
    }
    if (isKronberg || isMirage) {
      const eastX = isKronberg ? 34.5 : 38.2;
      for (let i = 0; i < 2; i++) {
        const laneDir = i === 0 ? 1 : -1;
        cars.push({
          idx: cars.length,
          axis: 'z',
          min: -95,
          max: 95,
          speed: laneDir * (10.5 + i * 1.5),
          fixedCoord: eastX + laneDir * 1.6,
          y: -0.03,
          len: 4.3,
          w: 1.85,
        });
      }
    }

    const pedSouthZ = mid in SHOP_ROAD_Z ? SHOP_ROAD_Z[mid] - 6.2 : isLindenhof ? -34.2 : isKronberg ? -28.8 : isMirage ? -17.4 : -15.6;
    const pedWestX = mid in SHOP_ROAD_X ? SHOP_ROAD_X[mid] - 5.6 : isLindenhof ? -30.5 : isKronberg ? -27.8 : isMirage ? -32.8 : -30.5;
    for (let i = 0; i < 6; i++) {
      const onX = i < 4;
      peds.push({
        idx: i,
        axis: onX ? 'x' : 'z',
        min: -42,
        max: 42,
        speed: (i % 2 === 0 ? 1 : -1) * (1.25 + (i % 3) * 0.25),
        fixedCoord: onX ? pedSouthZ + (i % 2) * 0.55 : pedWestX + (i % 2) * 0.55,
        y: 0.05,
        phase: i * 1.1,
      });
    }
    if (isBelvedere) {
      // Zusätzliche Spaziergänger auf dem Kiesweg östlich des Parks (x = 22.8)
      peds.push({
        idx: peds.length,
        axis: 'z',
        min: -10,
        max: 20,
        speed: 1.15,
        fixedCoord: 22.8,
        y: 0.05,
        phase: 2.3,
      });
    } else if (isKronberg || isMirage) {
      peds.push({
        idx: peds.length,
        axis: 'z',
        min: -24,
        max: 28,
        speed: -1.3,
        fixedCoord: isKronberg ? 38.8 : 42.5,
        y: 0.05,
        phase: 1.9,
      });
    }
  }

  return { cars, peds };
}

export function collectMissionTrafficLanes(mission: MissionDefinition): TrafficLaneBounds[] {
  const { cars, peds } = buildMissionTrafficLanes(mission);
  return [
    ...cars.map<TrafficLaneBounds>((c) => ({
      kind: 'car',
      axis: c.axis,
      minAlong: c.min,
      maxAlong: c.max,
      fixedCoord: c.fixedCoord,
      halfWidth: c.w * 0.5,
      yMin: c.y,
      yMax: c.y + 1.5,
    })),
    ...peds.map<TrafficLaneBounds>((p) => ({
      kind: 'ped',
      axis: p.axis,
      minAlong: p.min,
      maxAlong: p.max,
      fixedCoord: p.fixedCoord,
      halfWidth: 0.25,
      yMin: p.y,
      yMax: p.y + 1.6,
    })),
  ];
}

export interface LaneIntersection {
  lane: TrafficLaneBounds;
  blockId: string;
}

export function findLaneBlockIntersections(
  lanes: TrafficLaneBounds[],
  blocks: Block[],
  options?: { ignoreY?: boolean; eps?: number },
): LaneIntersection[] {
  const ignoreY = options?.ignoreY ?? false;
  const eps = options?.eps ?? 1e-3;
  const hits: LaneIntersection[] = [];
  for (const lane of lanes) {
    if (ignoreY && lane.yMax <= -1.0) continue;
    const lx0 = lane.axis === 'x' ? lane.minAlong : lane.fixedCoord - lane.halfWidth;
    const lx1 = lane.axis === 'x' ? lane.maxAlong : lane.fixedCoord + lane.halfWidth;
    const lz0 = lane.axis === 'z' ? lane.minAlong : lane.fixedCoord - lane.halfWidth;
    const lz1 = lane.axis === 'z' ? lane.maxAlong : lane.fixedCoord + lane.halfWidth;
    for (const b of blocks) {
      const bx0 = b.pos.x - b.size.x / 2;
      const bx1 = b.pos.x + b.size.x / 2;
      const bz0 = b.pos.z - b.size.z / 2;
      const bz1 = b.pos.z + b.size.z / 2;
      if (lx1 <= bx0 + eps || lx0 >= bx1 - eps) continue;
      if (lz1 <= bz0 + eps || lz0 >= bz1 - eps) continue;
      if (!ignoreY) {
        const by0 = b.pos.y - b.size.y / 2;
        const by1 = b.pos.y + b.size.y / 2;
        if (lane.yMax <= by0 + eps || lane.yMin >= by1 - eps) continue;
      }
      hits.push({ lane, blockId: b.id ?? '(wall)' });
    }
  }
  return hits;
}

export function buildOutsideWorld(mission: MissionDefinition): OutsideWorldVisual {
  const group = new THREE.Group();
  const mid = mission.id;
  const rng = mulberry32(hashString(mid) ^ 0x51a7);
  const disposables: { dispose(): void }[] = [];

  const { minX, maxX, minZ, maxZ } = computeMissionFloorBounds(mission);

  // ── 1) Himmelskuppel (dunkelblau → Horizontglimmen), EIN Mond & Sterne ───
  const isUndergroundCavern = mid === 'm06-coldvault';
  if (!isUndergroundCavern) {
    const horizonHex =
      mid === 'm07-mirage' ? 0x26162c : mid === 'm05-vandenberg' ? 0x162b4a : 0x132642;
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenith: { value: new THREE.Color(0x050a14) },
        uMid: { value: new THREE.Color(0x0d1b33) },
        uHorizon: { value: new THREE.Color(horizonHex) },
      },
      vertexShader: /* glsl */ `
        varying float vWorldY;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldY = wp.y;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        varying float vWorldY;
        void main() {
          float t = clamp(vWorldY / 215.0, -0.35, 1.0);
          vec3 col = t < 0.18
            ? mix(uHorizon, uMid, clamp((t + 0.35) / 0.53, 0.0, 1.0))
            : mix(uMid, uZenith, clamp((t - 0.18) / 0.82, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const skyGeo = new THREE.SphereGeometry(235, 24, 14);
    const sky = new THREE.Mesh(skyGeo, skyMat);
    group.add(sky);
    disposables.push(skyGeo, skyMat);

    const starCount = 120;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const th = rng() * Math.PI * 2;
      const phi = 0.25 + rng() * 1.1;
      const r = 224;
      starPos[i * 3] = Math.cos(th) * Math.sin(phi) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r + 12;
      starPos[i * 3 + 2] = Math.sin(th) * Math.sin(phi) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xd8e8ff,
      size: 1.4,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.65,
      fog: false,
      depthWrite: false,
    });
    group.add(new THREE.Points(starGeo, starMat));
    disposables.push(starGeo, starMat);

    // Genau EIN klarer Nachtmond hoch am Himmel
    const moonGeo = new THREE.CircleGeometry(5.6, 16);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xe6effc, fog: false, depthWrite: false });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(-108, 128, -162);
    moon.lookAt(0, 0, 0);
    group.add(moon);
    disposables.push(moonGeo, moonMat);
  }

  // ── 2) Gemeinsamer Boden- & Stadtgenerator je Mission ─────────────────────
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.94, metalness: 0.04 });
  const slopeMat = new THREE.MeshStandardMaterial({
    color: mid === 'm02-konvoi' ? 0x283635 : 0x1f2826,
    emissive: mid === 'm02-konvoi' ? 0x171b16 : 0x000000,
    emissiveIntensity: mid === 'm02-konvoi' ? 0.42 : 0,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: true,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x2d3748, roughness: 0.88, metalness: 0.06 });
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x131822, roughness: 0.78, metalness: 0.12 });
  const roofDarkMat = new THREE.MeshStandardMaterial({ color: 0x222a36, roughness: 0.84, metalness: 0.14 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.52 });
  disposables.push(groundMat, slopeMat, sidewalkMat, roadMat, roofDarkMat, stripeMat);

  const staticBoxes: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
  const slopeBoxes: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
  const coloredBoxes: { x: number; y: number; z: number; sx: number; sy: number; sz: number; color: number; ry?: number }[] = [];
  const emissiveBoxes: { x: number; y: number; z: number; sx: number; sy: number; sz: number; color: number; ry?: number }[] = [];
  const roadBoxes: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
  const sidewalkBoxes: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
  const stripeBoxes: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];

  const cars: CarMotion[] = [];
  const peds: PedMotion[] = [];
  const beacons: BeaconSpot[] = [];
  const buildings: BuildingSpec[] = [];
  const trees: { x: number; y: number; z: number; scale: number; isPalm?: boolean }[] = [];
  const streetLamps: { x: number; y: number; z: number; armX: number; armZ: number; withWallWash?: boolean }[] = [];
  const parkedCars: { x: number; y: number; z: number; rotY: number; color: number; isTaxi?: boolean; isPolice?: boolean }[] = [];
  const waveStrips: { x: number; y: number; z: number; sx: number; sz: number; phase: number }[] = [];
  const fountainJets: { x: number; y: number; z: number; phase: number }[] = [];
  const steamColumns: { x: number; y: number; z: number; radius: number; phase: number }[] = [];
  const flags: { x: number; y: number; z: number; color: number; phase: number }[] = [];
  const riverReflectStrips: { x: number; y: number; z: number; sx: number; sz: number; color: number; phase: number }[] = [];
  const pedimentGables: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry?: number }[] = [];
  let freighterGroup: THREE.Group | null = null;
  let trainRun: { zFixed: number; speed: number } | null = null;
  let lighthouseBeam: { mesh: THREE.Mesh; pivot: THREE.Vector3 } | null = null;
  let snowSystem: { points: THREE.Points; base: Float32Array } | null = null;

  /** Karten mitten in der Stadt: Boden, Straßennetz und Häuserblöcke kommen aus `cityGround.ts`. */
  const urban = !['m02-konvoi', 'm05-vandenberg', 'm06-coldvault'].includes(mid);
  const addExteriorGroundRing = (floorY = -0.15) => {
    if (urban) return;
    const ext = 230;
    const pad = 0.08;
    staticBoxes.push(
      { x: (minX - pad - ext) / 2, y: floorY - 0.1, z: 0, sx: ext + minX - pad, sy: 0.2, sz: ext * 2 },
      { x: (maxX + pad + ext) / 2, y: floorY - 0.1, z: 0, sx: ext - (maxX + pad), sy: 0.2, sz: ext * 2 },
      { x: (minX + maxX) / 2, y: floorY - 0.1, z: (minZ - pad - ext) / 2, sx: maxX - minX + pad * 2, sy: 0.2, sz: ext + minZ - pad },
      { x: (minX + maxX) / 2, y: floorY - 0.1, z: (maxZ + pad + ext) / 2, sx: maxX - minX + pad * 2, sy: 0.2, sz: ext - (maxZ + pad) },
    );
  };

  const isSmall = mid === 'm01-lindenhof';
  const BUILDING_PALETTES = [0x263144, 0x2f3b4f, 0x3a322d, 0x222c3c, 0x333c4c, 0x352e2b];

  const addUrbanRingBuildings = (
    safeMinX: number,
    safeMaxX: number,
    safeMinZ: number,
    safeMaxZ: number,
    yFloor: number,
    midCount: number,
    farCount: number,
    smallTown = false,
    minDist = 29,
    forbidSeaRect = false,
  ) => {
    let placed = urban ? midCount : 0;
    let tries = 0;
    while (placed < midCount && tries < midCount * 8) {
      tries++;
      const angle = rng() * Math.PI * 2;
      const dist = minDist + rng() * Math.max(20, 92 - minDist);
      const bx = Math.cos(angle) * dist;
      const bz = Math.sin(angle) * dist;
      if (bx > safeMinX && bx < safeMaxX && bz > safeMinZ && bz < safeMaxZ) continue;
      if (forbidSeaRect && bz > 22 && bx < 45) continue;
      if (Math.abs(bz + 19.5) < 8 && Math.abs(bx) < 95) continue;
      if (Math.abs(bx + 21) < 8 && Math.abs(bz) < 95) continue;
      const type = smallTown
        ? (rng() < 0.65 ? 0 : rng() < 0.5 ? 3 : 4)
        : (Math.floor(rng() * 6) as 0 | 1 | 2 | 3 | 4 | 5);
      const w = type === 2 || type === 4 ? 11 + rng() * 8 : 8 + rng() * 6;
      const d = type === 2 || type === 4 ? 9 + rng() * 6 : 8 + rng() * 6;
      const h = smallTown
        ? 9.6 + rng() * 4.0 // Kleinstadt: 3–4 Stockwerke
        : type === 4
          ? 7.5 + rng() * 4.5
          : type === 1 || type === 5
            ? 18 + rng() * 24
            : 10 + rng() * 14;
      buildings.push({
        x: bx,
        yBase: yFloor,
        z: bz,
        w,
        h,
        d,
        tint: BUILDING_PALETTES[Math.floor(rng() * BUILDING_PALETTES.length)],
        type,
      });
      if (!smallTown && h > 28 && beacons.length < 12 && rng() < 0.55) {
        beacons.push({ x: bx, y: yFloor + h + 2.4, z: bz, phase: rng() * 6.28 });
      }
      placed++;
    }

    for (let i = 0; i < farCount; i++) {
      const a = (i / farCount) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const dist = urban ? 150 + rng() * 50 : Math.max(108, minDist + 35) + rng() * 90;
      const bx = Math.cos(a) * dist;
      const bz = Math.sin(a) * dist;
      if (forbidSeaRect && bz > 18 && bx < 45) continue;
      const w = 13 + rng() * 15;
      const d = 13 + rng() * 15;
      const h = smallTown ? 18 + rng() * 18 : 26 + rng() * 52;
      buildings.push({
        x: bx,
        yBase: yFloor,
        z: bz,
        w,
        h,
        d,
        tint: 0x202b3d,
        type: rng() < 0.5 ? 1 : 5,
      });
      if (h > 48 && beacons.length < 16 && rng() < 0.45) {
        beacons.push({ x: bx, y: yFloor + h + 2.6, z: bz, phase: rng() * 6.28 });
      }
    }
  };

  // ── 3) Missionsspezifische Kulissen ───────────────────────────────────────
  let trafficPos: THREE.Vector3 | null = null;
  const rainPanes: THREE.BufferGeometry[] = [];
  const cloudSprites: { mesh: THREE.Mesh; speed: number; baseX: number }[] = [];
  let headlampSweep: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; xMin: number; xMax: number } | null = null;

  if (mid === 'm02-konvoi') {
    // ── M2: Galerie-Tunnel am Hang: Abhang mit Büschen/Bäumen, Fluss, Brücke, Uferstraße, Talstadt (-22 m) ──
    for (const segZ of [-148, 148]) {
      roadBoxes.push({ x: 0, y: -0.05, z: segZ, sx: 16, sy: 0.1, sz: 136 });
      sidewalkBoxes.push({ x: -6.3, y: 0.025, z: segZ, sx: 3.2, sy: 0.05, sz: 136 });
      sidewalkBoxes.push({ x: 7.0, y: 0.025, z: segZ, sx: 1.8, sy: 0.05, sz: 136 });
      staticBoxes.push({ x: -8.1, y: 2.5, z: segZ, sx: 0.5, sy: 5.2, sz: 136 });
      staticBoxes.push({ x: 8.1, y: 0.35, z: segZ, sx: 0.3, sy: 0.7, sz: 136 });
      for (const lx of [-4.4, 6.0]) stripeBoxes.push({ x: lx, y: 0.02, z: segZ, sx: 0.14, sy: 0.01, sz: 134 });
      for (let dz = segZ - 64; dz <= segZ + 64; dz += 12) {
        stripeBoxes.push({ x: -0.6, y: 0.02, z: dz, sx: 0.14, sy: 0.01, sz: 3.6 });
        streetLamps.push({ x: -7.5, y: 0, z: dz, armX: 0.7, armZ: 0 });
      }
    }
    // Hang-Betonpfeiler zwischen den Galerie-Öffnungen
    for (const [z0, z1] of [
      [-72, -48],
      [-26, -4],
      [12, 34],
      [46, 70],
    ]) {
      for (let pz = z0 + 6; pz < z1 - 2; pz += 6) {
        staticBoxes.push({ x: 8.12, y: 2.5, z: pz, sx: 0.52, sy: 5.0, sz: 0.52 });
      }
    }
    // Felswand West + abgestufter Hang direkt unterhalb der Leitplanke hinab zum Fluss (x = 8..28)
    for (let hz = -180; hz <= 180; hz += 20) {
      slopeBoxes.push({ x: -24, y: 5 + (Math.abs(hz) % 11) * 0.4, z: hz, sx: 30, sy: 18, sz: 19.8 });
      // Terassierter Hang fällt steil unter die Fahrbahn (Oberkanten bei -1.6 m, -6.8 m, -12.5 m)
      slopeBoxes.push({ x: 10.6, y: -10.6, z: hz, sx: 5.2, sy: 18, sz: 19.8 });
      slopeBoxes.push({ x: 15.6, y: -15.8, z: hz, sx: 5.2, sy: 18, sz: 19.8 });
      slopeBoxes.push({ x: 21.0, y: -21.5, z: hz, sx: 6.0, sy: 18, sz: 19.8 });
    }
    // Büsche und Tannen dicht am abfallenden Hang + Uferlaternen zwischen Leitplanke und Fluss
    for (let tz = -110; tz <= 110; tz += 7) {
      const band = Math.abs(tz * 7) % 3;
      const bx = 10.8 + band * 4.8 + (rng() - 0.5) * 1.6;
      const by = band === 0 ? -1.6 : band === 1 ? -6.8 : -12.5;
      trees.push({ x: bx, y: by, z: tz + (rng() - 0.5) * 2.5, scale: 0.9 + rng() * 0.5 });
    }
    for (let lz = -75; lz <= 75; lz += 16) {
      streetLamps.push({ x: 26.5, y: -15.65, z: lz, armX: 1.0, armZ: 0 });
      streetLamps.push({ x: 13.8, y: -5.4, z: lz + 8, armX: 0.8, armZ: 0 });
      // Warmes Laternen-Streiflicht direkt auf den oberen Hang-Terrassen (#73 #2)
      riverReflectStrips.push({
        x: 12.2,
        y: -1.5,
        z: lz + 8,
        sx: 4.8,
        sz: 6.4,
        color: 0xffcf87,
        phase: lz * 0.3,
      });
      riverReflectStrips.push({
        x: 17.2,
        y: -6.7,
        z: lz,
        sx: 5.2,
        sz: 6.4,
        color: 0xffcf87,
        phase: lz * 0.3 + 1.1,
      });
    }

    // Talboden y = -16 m + Fluss (#122436) mit heller Uferkante & senkrechten Lichtsäulen unter hellen Häusern
    staticBoxes.push({ x: 112, y: -16.5, z: 0, sx: 180, sy: 1.0, sz: 380 });
    coloredBoxes.push(
      { x: 30.6, y: -15.72, z: 0, sx: 1.1, sy: 0.34, sz: 360, color: 0x5c6b7e },
      { x: 47.4, y: -15.72, z: 0, sx: 1.1, sy: 0.34, sz: 360, color: 0x5c6b7e },
    );
    const riverMat = new THREE.MeshStandardMaterial({
      color: 0x122436,
      emissive: 0x0a1826,
      emissiveIntensity: 0.52,
      roughness: 0.14,
      metalness: 0.72,
    });
    const river = new THREE.Mesh(new THREE.BoxGeometry(16, 0.25, 360), riverMat);
    river.position.set(39, -15.85, 0);
    group.add(river);
    disposables.push(riverMat, river.geometry);
    for (let rz = -92; rz <= 92; rz += 6.5) {
      const colChoice = Math.abs(rz) % 3 === 0 ? 0xffd082 : Math.abs(rz) % 2 === 0 ? 0x8fd6ff : 0xfde68a;
      const lenX = 9.0 + (Math.abs(rz * 5) % 9); // 9..17 m Richtung Betrachter (Ost -> West)
      const widZ = 1.3 + (Math.abs(rz * 3) % 3) * 0.6; // 1.3..2.5 m Breite
      riverReflectStrips.push({
        x: 39.2 + (rng() - 0.5) * 3.0,
        y: -15.69,
        z: rz,
        sx: lenX,
        sz: widZ,
        color: colChoice,
        phase: rz * 0.41,
      });
    }

    // Flussbrücke mit Pfeilern + beleuchteter Uferstraße bei x = 51..60
    roadBoxes.push({ x: 39, y: -10.8, z: -15, sx: 40, sy: 0.65, sz: 7.4 });
    staticBoxes.push({ x: 32, y: -13.6, z: -15, sx: 1.4, sy: 5.6, sz: 5.5 });
    staticBoxes.push({ x: 46, y: -13.6, z: -15, sx: 1.4, sy: 5.6, sz: 5.5 });
    roadBoxes.push({ x: 54, y: -15.85, z: 0, sx: 9.2, sy: 0.15, sz: 340 });
    sidewalkBoxes.push({ x: 48.5, y: -15.7, z: 0, sx: 2.0, sy: 0.25, sz: 340 });
    for (let rz = -90; rz <= 90; rz += 15) {
      stripeBoxes.push({ x: 54, y: -15.74, z: rz, sx: 0.14, sy: 0.02, sz: 4.0 });
      streetLamps.push({ x: 48.6, y: -15.65, z: rz, armX: 0.8, armZ: 0 });
    }

    // Lichtermeer-Talstadt östlich der Uferstraße (~16 m tiefer als Tunnelstraße)
    for (let i = 0; i < 76; i++) {
      const bx = 63 + rng() * 124;
      const bz = (rng() - 0.5) * 320;
      const type = Math.floor(rng() * 6) as 0 | 1 | 2 | 3 | 4 | 5;
      const h = 11 + rng() * 34;
      buildings.push({
        x: bx,
        yBase: -16,
        z: bz,
        w: 9 + rng() * 9,
        h,
        d: 9 + rng() * 9,
        tint: BUILDING_PALETTES[Math.floor(rng() * BUILDING_PALETTES.length)],
        type,
      });
      if (h > 28 && beacons.length < 10) beacons.push({ x: bx, y: -16 + h + 2.2, z: bz, phase: rng() * 6.28 });
    }
    // Pannenbucht-Begrenzungsbaken & Beleuchtung entlang Tunnel-Westwand (A60)
    for (const bz of [56, 61, 67, 72]) {
      coloredBoxes.push({ x: -10.2, y: 0.42, z: bz, sx: 0.22, sy: 0.84, sz: 0.22, color: 0xea580c });
      emissiveBoxes.push({ x: -10.2, y: 0.78, z: bz, sx: 0.24, sy: 0.14, sz: 0.24, color: 0xfef08a });
    }
  } else if (mid === 'm05-vandenberg') {
    // ── M5: 40. Stock Panoramablick (#71 #4): dichtes Dächermeer ab 18 m, Straßenraster, 8 Türme auf Augenhöhe, KEIN Regen ──
    const streetY = -72;
    staticBoxes.push({ x: 0, y: streetY - 0.5, z: 0, sx: 460, sy: 1.0, sz: 460 });

    // Straßenraster tief in der Schlucht (jeweils mit Fahrbahn & Mittelstreifen)
    const aveCoords = [-92, -52, -24, 24, 58, 96];
    for (const c of aveCoords) {
      roadBoxes.push({ x: 0, y: streetY + 0.08, z: c, sx: 430, sy: 0.14, sz: 10 });
      roadBoxes.push({ x: c, y: streetY + 0.08, z: 0, sx: 10, sy: 0.14, sz: 430 });
      for (let d = -140; d <= 140; d += 14) {
        stripeBoxes.push({ x: d, y: streetY + 0.18, z: c, sx: 4.2, sy: 0.02, sz: 0.28 });
        stripeBoxes.push({ x: c, y: streetY + 0.18, z: d, sx: 0.28, sy: 0.02, sz: 4.2 });
      }
    }

    // Dichtes Dächermeer auf Rasterblöcken ab 21 m Abstand (Dächer 15–55 m unter Stockwerk 40)
    for (let gx = -132; gx <= 132; gx += 22) {
      for (let gz = -132; gz <= 132; gz += 22) {
        // Eigenes Hochhaus [-21..21, -17..17] und Straßenachsen freihalten
        if (Math.abs(gx) < 22 && Math.abs(gz) < 18) continue;
        if (aveCoords.some((ac) => Math.abs(gx - ac) < 9 || Math.abs(gz - ac) < 9)) continue;
        const dist = Math.hypot(gx, gz);
        if (dist > 185) continue;

        const w = 12 + rng() * 6;
        const d = 12 + rng() * 6;
        // 16–52 m unter dem 40. Stock → dichtes Meer aus Dächern beim Blick nach unten
        const topY = -14 - rng() * 38;
        const h = Math.max(16, topY - streetY);
        buildings.push({
          x: gx + (rng() - 0.5) * 2.0,
          yBase: streetY,
          z: gz + (rng() - 0.5) * 2.0,
          w,
          h,
          d,
          tint: BUILDING_PALETTES[Math.floor(rng() * BUILDING_PALETTES.length)],
          type: Math.floor(rng() * 6) as 0 | 1 | 2 | 3 | 4 | 5,
        });
      }
    }

    // 8 markante Türme auf Augenhöhe (topY = +4 .. +28 m) in 48–125 m Entfernung rund um das Büro
    const tallSpecs: [number, number, number, number][] = [
      [-58, -56, 16, 22],
      [-74, 14, 18, 28],
      [-48, 62, 15, 16],
      [-12, -72, 17, 24],
      [34, -68, 15, 19],
      [66, -42, 18, 26],
      [68, 42, 16, 18],
      [-104, -36, 20, 32],
    ];
    for (const [tx, tz, size, topY] of tallSpecs) {
      const h = topY - streetY;
      buildings.push({
        x: tx,
        yBase: streetY,
        z: tz,
        w: size,
        h,
        d: size * 0.9,
        tint: 0x2a364a,
        type: 5,
      });
      beacons.push({ x: tx, y: streetY + h + 7.2, z: tz, phase: rng() * 6.28 });
    }

    // VIP-Parkdeck-Viadukt auf 40.-Stock-Niveau unter & neben Süd-/Ost-Fluchtbereich (A60)
    staticBoxes.push(
      { x: 19.5, y: -0.65, z: -15.0, sx: 29, sy: 0.9, sz: 24 },
      { x: 7.2, y: -36.5, z: -24.5, sx: 1.6, sy: 71, sz: 1.6 },
      { x: 32.5, y: -36.5, z: -24.5, sx: 1.6, sy: 71, sz: 1.6 },
      { x: 32.5, y: -36.5, z: -4.2, sx: 1.6, sy: 71, sz: 1.6 },
    );
    sidewalkBoxes.push({ x: 18.0, y: -0.05, z: -14.2, sx: 12, sy: 0.14, sz: 1.2 });
    roadBoxes.push({ x: 20.5, y: -0.1, z: -25.8, sx: 30, sy: 0.08, sz: 4.2 });
    for (const bx of [8, 14, 20, 26, 31.6]) {
      coloredBoxes.push({ x: bx, y: 0.42, z: -25.2, sx: 0.22, sy: 0.84, sz: 0.22, color: 0x475569 });
      emissiveBoxes.push({ x: bx, y: 0.78, z: -25.2, sx: 0.2, sy: 0.1, sz: 0.2, color: 0x93c5fd });
    }
    for (const bz of [-22, -16, -10, -4.4]) {
      coloredBoxes.push({ x: 32.2, y: 0.42, z: bz, sx: 0.22, sy: 0.84, sz: 0.22, color: 0x475569 });
    }
    streetLamps.push(
      { x: 9.0, y: -0.06, z: -25.8, armX: 0, armZ: 0.65, withWallWash: true },
      { x: 24.0, y: -0.06, z: -25.8, armX: 0, armZ: 0.65, withWallWash: true },
      { x: 32.4, y: -0.06, z: -11.0, armX: -0.65, armZ: 0, withWallWash: true },
    );
    parkedCars.push({ x: 29.0, y: -0.02, z: -26.2, rotY: Math.PI / 2, color: 0x1f2937 });

    // Zarte Wolkenfetzen weit unterhalb (-18..-34 m)
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0x3b5882,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cloudGeo = new THREE.PlaneGeometry(54, 22);
    cloudGeo.rotateX(-Math.PI / 2);
    disposables.push(cloudMat, cloudGeo);
    for (let c = 0; c < 4; c++) {
      const cm = new THREE.Mesh(cloudGeo, cloudMat);
      const bx = -75 + c * 42;
      cm.position.set(bx, -20 - c * 6, -45 - (c % 2) * 38);
      cm.rotation.z = (c - 1.5) * 0.12;
      cm.userData.noBatch = true;
      group.add(cm);
      cloudSprites.push({ mesh: cm, speed: 1.4 + c * 0.45, baseX: bx });
    }
  } else if (mid === 'm00-probelauf') {
    // ── M0: Übungsgelände am Stadtrand (Schotter, Zaun, Container, Skyline) ──
    addExteriorGroundRing(-0.14);
    for (const cx of [-18, -11, 12, 18]) {
      for (const cz of [-26, -12, 6, 22]) {
        const col = Math.abs(cx + cz) % 3 === 0 ? 0x2f4256 : Math.abs(cx) % 2 === 0 ? 0x6a3c2a : 0x3f4a59;
        coloredBoxes.push({ x: cx, y: 1.25, z: cz, sx: 2.5, sy: 2.6, sz: 6.0, color: col });
      }
    }
    for (const pz of [-38, 44.5]) {
      roadBoxes.push({ x: 0, y: -0.08, z: pz, sx: 140, sy: 0.08, sz: 8.4 });
      streetLamps.push({ x: -12, y: -0.06, z: pz + (pz < 0 ? 4.5 : -4.8), armX: 0, armZ: 0.5, withWallWash: true });
      streetLamps.push({ x: 12, y: -0.06, z: pz + (pz < 0 ? 4.5 : -4.8), armX: 0, armZ: 0.5, withWallWash: true });
    }
    // Hofeinfahrt Nord: Poller & Bordstein an der Straßenmündung z = 41 (A60)
    sidewalkBoxes.push({ x: 0, y: -0.05, z: 40.9, sx: 22, sy: 0.12, sz: 1.4 });
    for (const px of [-7.4, -4.4, 4.4, 7.4]) {
      coloredBoxes.push({ x: px, y: 0.42, z: 40.8, sx: 0.22, sy: 0.84, sz: 0.22, color: 0x64748b });
    }
    addUrbanRingBuildings(-28, 28, -46, 54, -0.15, 36, 28, false);
  } else if (mid === 'm04-sektor4') {
    // ── M4: Hafen mit animiertem Meer, Frachter, Kränen, Containerterminal, Leuchtturm & Industrie ──
    // Landboden um Süd/West/Ost bis Kaikante z = 25 (Steg x = 10..14 ragt bis 33,5 ins Wasser)
    // Tiefes Hafenbecken nördlich von z = 25 (Steg liegt darüber bei y = 0)
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x0a223b,
      emissive: 0x051424,
      emissiveIntensity: 0.55,
      roughness: 0.14,
      metalness: 0.65,
    });
    const sea = new THREE.Mesh(new THREE.BoxGeometry(460, 0.4, 210), seaMat);
    sea.position.set(0, -0.58, 129.8);
    group.add(sea);
    disposables.push(seaMat, sea.geometry);

    for (let wi = 0; wi < 28; wi++) {
      waveStrips.push({
        x: -110 + (wi % 7) * 36 + (wi % 2) * 9,
        y: -0.36,
        z: 30 + Math.floor(wi / 7) * 28,
        sx: 12 + (wi % 3) * 5,
        sz: 0.45,
        phase: wi * 0.7,
      });
    }

    // Großer im Wasser liegender Frachter (-26, y = -0.38 Wasserlinie, 1,8 m Tiefgang, sanftes Schaukeln)
    freighterGroup = new THREE.Group();
    freighterGroup.position.set(-26, -0.38, 58);
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x1b2636, roughness: 0.72, metalness: 0.28, flatShading: true });
    const waterlineMat = new THREE.MeshStandardMaterial({ color: 0x6b1c1c, roughness: 0.68, metalness: 0.15 });
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.78 });
    const bridgeWinMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });
    const fHull = new THREE.Mesh(new THREE.BoxGeometry(46, 4.4, 12), hullMat);
    fHull.position.y = 0.2; // -2,0..+2,4 m → sitzt 1,8+ m tief im Wasser!
    const fLine = new THREE.Mesh(new THREE.BoxGeometry(46.3, 0.7, 12.2), waterlineMat);
    fLine.position.y = 0.12;
    const fTrim = new THREE.Mesh(new THREE.BoxGeometry(44.5, 0.45, 11.4), waterlineMat);
    fTrim.position.y = 2.55;
    const fBridge = new THREE.Mesh(new THREE.BoxGeometry(9, 5.2, 9.5), bridgeMat);
    fBridge.position.set(-16, 4.9, 0);
    const fStack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.5, 3.0), hullMat);
    fStack.position.set(-16, 8.6, 0);
    const fWin = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.9, 7.2), bridgeWinMat);
    fWin.position.set(-11.4, 6.0, 0);
    const fWake = new THREE.Mesh(
      new THREE.PlaneGeometry(50, 14),
      new THREE.MeshBasicMaterial({ color: 0x16416b, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    fWake.rotation.x = -Math.PI / 2;
    fWake.position.y = 0.03;
    freighterGroup.add(fHull, fLine, fTrim, fBridge, fStack, fWin, fWake);
    for (let c = 0; c < 6; c++) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 2.4, 2.4),
        new THREE.MeshStandardMaterial({ color: c % 2 === 0 ? 0xb45309 : 0x1d4ed8, roughness: 0.76 }),
      );
      box.position.set(-5 + (c % 3) * 6.5, 3.6 + Math.floor(c / 3) * 2.5, c % 2 === 0 ? -2.2 : 2.2);
      freighterGroup.add(box);
    }
    freighterGroup.userData.noBatch = true;
    batchStaticGroup(freighterGroup, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
    group.add(freighterGroup);
    disposables.push(hullMat, waterlineMat, bridgeMat, bridgeWinMat, fHull.geometry, fLine.geometry, fTrim.geometry, fBridge.geometry, fStack.geometry, fWin.geometry, fWake.geometry);

    // Nachbar-Containerterminal (Ostpier x = 58, z = 45..105) + Portalkräne
    staticBoxes.push({ x: 64, y: -0.1, z: 66, sx: 36, sy: 0.5, sz: 82 });
    for (let k = 0; k < 2; k++) {
      const kz = 46 + k * 34;
      coloredBoxes.push(
        { x: 52, y: 8.0, z: kz - 3, sx: 1.2, sy: 16, sz: 1.2, color: 0xc2410c },
        { x: 52, y: 8.0, z: kz + 3, sx: 1.2, sy: 16, sz: 1.2, color: 0xc2410c },
        { x: 48, y: 15.6, z: kz, sx: 22, sy: 1.2, sz: 7.0, color: 0xd97706 }, // Kranausleger
      );
      beacons.push({ x: 52, y: 16.8, z: kz, phase: k * 2.1 });
    }
    for (let c = 0; c < 10; c++) {
      coloredBoxes.push({
        x: 62 + (c % 2) * 8,
        y: 1.4,
        z: 42 + Math.floor(c / 2) * 8,
        sx: 6.0,
        sy: 2.5,
        sz: 2.4,
        color: c % 3 === 0 ? 0x1e40af : c % 3 === 1 ? 0x991b1b : 0x334155,
      });
    }

    // Leuchtturm auf Mole bei (-68, z = 88) mit rotierendem Scheinwerferstrahl
    coloredBoxes.push(
      { x: -68, y: 1.2, z: 88, sx: 14, sy: 3.0, sz: 14, color: 0x263142 },
      { x: -68, y: 12.0, z: 88, sx: 3.4, sy: 20, sz: 3.4, color: 0xe2e8f0 },
      { x: -68, y: 22.8, z: 88, sx: 4.0, sy: 2.4, sz: 4.0, color: 0x991b1b },
    );
    emissiveBoxes.push({ x: -68, y: 22.8, z: 88, sx: 2.8, sy: 1.4, sz: 2.8, color: 0xfff5c0 });
    const lhGeo = new THREE.ConeGeometry(8.5, 62, 10, 1, true);
    lhGeo.translate(0, -31, 0);
    lhGeo.rotateX(Math.PI / 2);
    const lhMat = new THREE.MeshBasicMaterial({
      color: 0xfff4c2,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const lhMesh = new THREE.Mesh(lhGeo, lhMat);
    lhMesh.position.set(-68, 22.8, 88);
    lhMesh.userData.noBatch = true;
    group.add(lhMesh);
    disposables.push(lhGeo, lhMat);
    lighthouseBeam = { mesh: lhMesh, pivot: new THREE.Vector3(-68, 22.8, 88) };

    // Landseitige Industriehallen, Zufahrtsstraße & Verkehr hinter z = -28.8 & x = ±30
    roadBoxes.push({ x: 0, y: -0.1, z: -38, sx: 240, sy: 0.08, sz: 9 });
    for (let dx = -90; dx <= 90; dx += 8) stripeBoxes.push({ x: dx, y: -0.05, z: -38, sx: 3.6, sy: 0.01, sz: 0.14 });
    for (let ix = -75; ix <= 75; ix += 24) {
      if (Math.abs(ix) < 12) continue;
      buildings.push({ x: ix, yBase: -0.15, z: -58, w: 16, h: 10 + (Math.abs(ix) % 3) * 4, d: 14, tint: 0x2a3442, type: 4 });
    }
    for (const wx of [-46, 46]) {
      buildings.push({ x: wx, yBase: -0.15, z: -12, w: 12, h: 12, d: 22, tint: 0x242e3d, type: 4 });
    }
    addUrbanRingBuildings(-48, 48, -50, 115, -0.15, 22, 24, false, 35, true);
  } else if (mid === 'm06-coldvault') {
    // ── M6: Unterirdische Eiskaverne außerhalb x = -22 (Fels aus Prismen, Kühltürme, Stege, Dampf, blaues Licht, KEINE Stadt) ──
    const cavMat = new THREE.MeshStandardMaterial({ color: 0x162231, roughness: 0.92, metalness: 0.08, flatShading: true });
    const vaultBg = new THREE.Mesh(new THREE.SphereGeometry(95, 16, 12), new THREE.MeshBasicMaterial({ color: 0x0a1624, side: THREE.BackSide }));
    vaultBg.position.set(-45, 0, 0);
    group.add(vaultBg);
    disposables.push(cavMat, vaultBg.geometry, vaultBg.material as THREE.Material);

    // Abgesenkter Kavernenboden (-12 m) & umgebende zerklüftete Felswände aus Prismen
    staticBoxes.push({ x: -58, y: -12.5, z: 0, sx: 80, sy: 1.0, sz: 90 });
    for (let cz = -42; cz <= 42; cz += 9) {
      slopeBoxes.push({ x: -86 + Math.sin(cz) * 4, y: 2, z: cz, sx: 14, sy: 34, sz: 10.5 });
      slopeBoxes.push({ x: -58 + Math.cos(cz) * 8, y: -12.2, z: cz, sx: 10, sy: 4.5 + (Math.abs(cz) % 3), sz: 9 });
    }
    for (const tz of [-28, 36]) {
      slopeBoxes.push({ x: -55, y: 2, z: tz, sx: 68, sy: 34, sz: 12 });
    }
    slopeBoxes.push({ x: -55, y: 17.5, z: 4, sx: 70, sy: 5, sz: 80 }); // Felsdecke oben

    // Nordwand gegenüber der Zufahrt: gestaffelte Felspfeiler statt einer glatten Fläche, von unten angestrahlt
    for (let i = 0; i < 17; i++) {
      const px = -62 + i * 6.1;
      const front = 22.7 + (i % 3) * 0.7 + rng() * 0.8;
      const tall = 13 + rng() * 11;
      const tone = [0x4a4d52, 0x3e4147, 0x56585c][i % 3];
      coloredBoxes.push({ x: px, y: tall / 2 - 6, z: front + 4, sx: 5.2 + rng() * 2.4, sy: tall, sz: 8, color: tone, ry: (rng() - 0.5) * 0.16 });
      coloredBoxes.push({ x: px + 2.6, y: 0.4, z: front + 2.6, sx: 2.6 + rng() * 1.6, sy: 3 + rng() * 2.6, sz: 5.4, color: 0x5d5f63, ry: (rng() - 0.5) * 0.3 });
      if (i % 3 === 1) emissiveBoxes.push({ x: px, y: 0.12, z: front - 0.24, sx: 1.8, sy: 0.12, sz: 0.12, color: 0x38bdf8 });
    }

    // Industrielle Kühltürme, Metallstege & kryogene blaue Rohre + aufsteigender Dampf
    for (const [kx, kz] of [
      [-36, -6],
      [-36, 7],
      [-52, 0],
    ] as const) {
      coloredBoxes.push(
        { x: kx, y: -6.5, z: kz, sx: 6.2, sy: 11.5, sz: 6.2, color: 0x263447 },
        { x: kx, y: -0.2, z: kz, sx: 5.0, sy: 1.5, sz: 5.0, color: 0x162130 },
      );
      emissiveBoxes.push(
        { x: kx + 3.15, y: -5.5, z: kz, sx: 0.16, sy: 6.5, sz: 0.8, color: 0x22d3ee },
        { x: kx, y: 0.6, z: kz, sx: 4.2, sy: 0.2, sz: 4.2, color: 0x38bdf8 },
      );
      steamColumns.push({ x: kx, y: 1.2, z: kz, radius: 2.2, phase: Math.abs(kx + kz) * 0.3 });
    }
    // Katwalk-Stege mit blau beleuchtetem Geländer zwischen Turm & Bunker
    coloredBoxes.push({ x: -42, y: -2.0, z: 0.5, sx: 26, sy: 0.45, sz: 2.4, color: 0x2d3a4b });
    emissiveBoxes.push(
      { x: -42, y: -1.1, z: -0.65, sx: 26, sy: 0.1, sz: 0.1, color: 0x38bdf8 },
      { x: -42, y: -1.1, z: 1.65, sx: 26, sy: 0.1, sz: 0.1, color: 0x38bdf8 },
    );
    // NW-Bunker-Zufahrtsrampe unter/hinter roadFloorW/N (-32..-14, 8..22) mit Pollern & Servicewagen (A60)
    staticBoxes.push({ x: -24.0, y: -0.65, z: 15.5, sx: 22, sy: 0.9, sz: 18 });
    roadBoxes.push({ x: -26.5, y: -0.12, z: 17.0, sx: 17, sy: 0.08, sz: 13 });
    for (const bz of [9.5, 14.5, 19.5]) {
      coloredBoxes.push({ x: -32.2, y: 0.42, z: bz, sx: 0.22, sy: 0.84, sz: 0.22, color: 0x334155 });
      emissiveBoxes.push({ x: -32.2, y: 0.78, z: bz, sx: 0.2, sy: 0.1, sz: 0.2, color: 0x38bdf8 });
    }
    streetLamps.push(
      { x: -32.4, y: -0.06, z: 11.5, armX: 0.7, armZ: 0, withWallWash: true },
      { x: -24.0, y: -0.06, z: 22.6, armX: 0, armZ: -0.7, withWallWash: true },
    );
    parkedCars.push({ x: -33.8, y: -0.04, z: 16.0, rotY: 0, color: 0x283548 });
  } else if (mid === 'm09-muenzamt') {
    // ── M9: Industriegebiet mit Bahngleisen, Güterzug, Schornsteinen & leichtem Schneefall ──
    addExteriorGroundRing(-0.15);
    roadBoxes.push({ x: 0, y: -0.1, z: -19.8, sx: 260, sy: 0.08, sz: 9.0 });
    roadBoxes.push({ x: -36.6, y: -0.1, z: 0, sx: 9.0, sy: 0.08, sz: 260 });
    sidewalkBoxes.push({ x: -32.6, y: -0.04, z: 13.5, sx: 1.4, sy: 0.14, sz: 18 });
    for (const bz of [7, 12, 17, 21.6]) {
      coloredBoxes.push({ x: -32.2, y: 0.42, z: bz, sx: 0.22, sy: 0.84, sz: 0.22, color: 0x64748b });
    }
    streetLamps.push(
      { x: -32.8, y: -0.06, z: 7.0, armX: -0.7, armZ: 0, withWallWash: true },
      { x: -32.8, y: -0.06, z: 21.5, armX: -0.7, armZ: 0, withWallWash: true },
    );
    parkedCars.push({ x: -33.6, y: -0.04, z: 13.5, rotY: 0, color: 0x475569 });
    // Bahndamm & Stahlschienen + Schwellen vor dem Süd- & Westfenster
    coloredBoxes.push({ x: 0, y: -0.06, z: -26.5, sx: 220, sy: 0.14, sz: 3.8, color: 0x2a2623 });
    for (let tx = -80; tx <= 80; tx += 1.8) {
      coloredBoxes.push({ x: tx, y: 0.02, z: -26.5, sx: 0.25, sy: 0.06, sz: 2.4, color: 0x3a2c22 });
    }
    coloredBoxes.push(
      { x: 0, y: 0.06, z: -25.75, sx: 220, sy: 0.08, sz: 0.12, color: 0x94a3b8 },
      { x: 0, y: 0.06, z: -27.25, sx: 220, sy: 0.08, sz: 0.12, color: 0x94a3b8 },
    );
    trainRun = { zFixed: -26.5, speed: 9.5 };

    // Hohe Werkshallen & Backstein-Schornsteine mit Warnleuchten (NW-Fluchtbereich -32..-13, 5..22 freihalten)
    for (const [sx, sz] of [
      [-14, -39],
      [14, -40],
      [-46, -14],
      [-46, 14],
    ] as const) {
      coloredBoxes.push({ x: sx, y: 12, z: sz, sx: 2.2, sy: 24, sz: 2.2, color: 0x4b2c27 });
      beacons.push({ x: sx, y: 24.4, z: sz, phase: Math.abs(sx) * 0.4 });
      const hallX = sx < -30 ? sx - 12 : sx + 8;
      buildings.push({ x: hallX, yBase: -0.15, z: sz - 5, w: 15, h: 10, d: 12, tint: 0x28313e, type: 4 });
    }
    addUrbanRingBuildings(-46, 48, -46, 36, -0.15, 34, 28, false);

    // Leichter Schneefall außen vor den Fenstern (#73 #4: kleine weiche Flocken 1–2 px, unterschiedliche Tiefe)
    const snowCanvas = document.createElement('canvas');
    snowCanvas.width = 32;
    snowCanvas.height = 32;
    const sCtx = snowCanvas.getContext('2d')!;
    const sGrad = sCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
    sGrad.addColorStop(0, 'rgba(240,247,255,0.95)');
    sGrad.addColorStop(0.5, 'rgba(220,235,255,0.45)');
    sGrad.addColorStop(1, 'rgba(220,235,255,0.0)');
    sCtx.fillStyle = sGrad;
    sCtx.fillRect(0, 0, 32, 32);
    const snowTex = new THREE.CanvasTexture(snowCanvas);

    const snowCount = 320;
    const snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (rng() - 0.5) * 86;
      snowPos[i * 3 + 1] = rng() * 14;
      snowPos[i * 3 + 2] = -15.5 - rng() * 42;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xe6f0ff,
      map: snowTex,
      size: 0.068,
      transparent: true,
      alphaTest: 0.01,
      opacity: 0.72,
      depthWrite: false,
    });
    const snowPts = new THREE.Points(snowGeo, snowMat);
    group.add(snowPts);
    disposables.push(snowGeo, snowMat, snowTex);
    snowSystem = { points: snowPts, base: new Float32Array(snowPos) };
  } else if (mid === 'm10-reserve') {
    // ── M10: Regierungsviertel (großer Platz, Säulenbauten, Fahnen, Streifenwagen, Regen an Scheiben) ──
    addExteriorGroundRing(-0.15);
    // Großer steinerner Vorplatz vor West (-24) & Süd (-16) + Prachtstraße
    sidewalkBoxes.push({ x: -12, y: -0.05, z: -26, sx: 68, sy: 0.14, sz: 18 });
    sidewalkBoxes.push({ x: -34, y: -0.05, z: 0, sx: 18, sy: 0.14, sz: 62 });
    roadBoxes.push({ x: 0, y: -0.1, z: -40, sx: 260, sy: 0.08, sz: 10 });
    roadBoxes.push({ x: -48, y: -0.1, z: 0, sx: 10, sy: 0.08, sz: 260 });
    for (let dx = -95; dx <= 95; dx += 8) stripeBoxes.push({ x: dx, y: -0.05, z: -40, sx: 3.8, sy: 0.01, sz: 0.15 });
    for (let dz = -95; dz <= 95; dz += 8) stripeBoxes.push({ x: -48, y: -0.05, z: dz, sx: 0.15, sy: 0.01, sz: 3.8 });

    // Gegenüberliegende klassizistische Säulenbauten (#73 #3: dunkle Rückwand, unten warm angestrahlte Säulen & heller Giebel)
    const palaceWallMat = new THREE.MeshStandardMaterial({
      color: 0x354052,
      emissive: 0x101724,
      emissiveIntensity: 0.35,
      roughness: 0.86,
      metalness: 0.06,
      flatShading: true,
    });
    const palaceStoneMat = new THREE.MeshStandardMaterial({
      color: 0x79879c,
      roughness: 0.74,
      metalness: 0.08,
      flatShading: true,
    });
    palaceStoneMat.customProgramCacheKey = () => 'palace_uplight_v2';
    palaceStoneMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPalaceWPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPalaceWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPalaceWPos;')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float palWarm = pow(clamp(1.0 - vPalaceWPos.y / 11.5, 0.0, 1.0), 1.5);
          totalEmissiveRadiance += vec3(0.95, 0.70, 0.36) * (palWarm * 0.28) + vec3(0.08, 0.11, 0.16);`,
        );
    };
    const palaceWallGeos: THREE.BufferGeometry[] = [];
    const palaceColumnGeos: THREE.BufferGeometry[] = [];
    for (const [bx, bz, bw, bd] of [
      [-64, 0, 14, 34],
      [-14, -56, 36, 14],
    ] as const) {
      const alongZ = bd > bw;
      const gWall = new THREE.BoxGeometry(bw, 13, bd);
      gWall.translate(bx, 7.5, bz);
      palaceWallGeos.push(gWall);
      for (const [sx, sy, sz, py] of [
        [bw + 4, 1.2, bd + 4, 0.6],
        [bw + 2.6, 1.4, bd + 2.6, 14.5],
      ] as const) {
        const gBox = new THREE.BoxGeometry(sx, sy, sz);
        gBox.translate(bx, py, bz);
        palaceColumnGeos.push(gBox);
      }
      pedimentGables.push({
        x: alongZ ? bx + bw / 2 - 1.5 : bx,
        y: 17.2,
        z: alongZ ? bz : bz + bd / 2 - 1.5,
        sx: alongZ ? bd + 2 : bw + 2,
        sy: 4.0,
        sz: alongZ ? 7.5 : 7.5,
        ry: alongZ ? Math.PI / 2 : 0,
      });
      const colCount = 6;
      for (let ci = 0; ci < colCount; ci++) {
        const u = -12 + ci * 4.8;
        const gCol = new THREE.BoxGeometry(1.05, 12.6, 1.05);
        gCol.translate(alongZ ? bx + bw / 2 + 1.2 : bx + u, 7.5, alongZ ? bz + u : bz + bd / 2 + 1.2);
        palaceColumnGeos.push(gCol);
      }
      emissiveBoxes.push({
        x: alongZ ? bx + bw / 2 + 0.15 : bx,
        y: 1.9,
        z: alongZ ? bz : bz + bd / 2 + 0.15,
        sx: alongZ ? 0.2 : bw * 0.7,
        sy: 1.6,
        sz: alongZ ? bd * 0.7 : 0.2,
        color: 0xffdf9a,
      });
    }
    if (palaceWallGeos.length > 0) {
      const mergedWall = mergeGeometries(palaceWallGeos, false);
      for (const wg of palaceWallGeos) wg.dispose();
      group.add(new THREE.Mesh(mergedWall, palaceWallMat));
      disposables.push(mergedWall, palaceWallMat);
    }
    if (palaceColumnGeos.length > 0) {
      const mergedPal = mergeGeometries(palaceColumnGeos, false);
      for (const cg of palaceColumnGeos) cg.dispose();
      const palMesh = new THREE.Mesh(mergedPal, palaceStoneMat);
      group.add(palMesh);
      disposables.push(mergedPal, palaceStoneMat);
    }

    // Fahnenmasten mit wehenden Fahnen (Fantasiewappen auf Sichthöhe durch die Fenster!)
    for (let f = 0; f < 4; f++) {
      const fx = -31;
      const fz = -9 + f * 6.5;
      coloredBoxes.push({ x: fx, y: 2.9, z: fz, sx: 0.12, sy: 5.8, sz: 0.12, color: 0x94a3b8 });
      flags.push({ x: fx + 0.85, y: 5.1, z: fz, color: f % 2 === 0 ? 0x1e40af : 0x991b1b, phase: f * 1.4 });
    }
    // Geparkte Streifenwagen mit Blaulichtbalken + steinerne Begrenzungspoller am Vorplatzrand (A60)
    parkedCars.push(
      { x: -34.2, y: 0.02, z: -18.5, rotY: 0.2, color: 0x1d2b44, isPolice: true },
      { x: -29.5, y: 0.02, z: 6.5, rotY: -0.15, color: 0x1d2b44, isPolice: true },
      { x: -12.0, y: 0.02, z: -22.5, rotY: Math.PI / 2, color: 0x1d2b44, isPolice: true },
    );
    for (const bx of [-30, -24, -18]) {
      coloredBoxes.push({ x: bx, y: 0.42, z: -27.4, sx: 0.26, sy: 0.84, sz: 0.26, color: 0x64748b });
    }
    for (const bz of [-25, -19, -13]) {
      coloredBoxes.push({ x: -32.4, y: 0.42, z: bz, sx: 0.26, sy: 0.84, sz: 0.26, color: 0x64748b });
    }
    for (const lz of [-18, -6, 6, 18]) {
      streetLamps.push({ x: -39, y: -0.02, z: lz, armX: 0.75, armZ: 0, withWallWash: true });
      trees.push({ x: -33, y: 0.02, z: lz + 3, scale: 1.05 });
    }
    for (const lx of [-24, -10, 4, 18]) {
      streetLamps.push({ x: lx, y: -0.02, z: -34, armX: 0, armZ: 0.75, withWallWash: true });
    }

    // Regen an M10-Fenstern (#69)
    for (const b of mission.blocks) {
      if (b.look !== 'glass') continue;
      const alongX = b.size.x >= b.size.z;
      const len = alongX ? b.size.x : b.size.z;
      const glassH = Math.max(0.4, b.size.y - 0.7);
      const p = new THREE.PlaneGeometry(len, glassH);
      const uv = p.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * len, uv.getY(k) * glassH);
      if (!alongX) p.rotateY(Math.PI / 2);
      p.translate(b.pos.x + (alongX ? 0 : -0.025), b.pos.y, b.pos.z + (alongX ? -0.025 : 0));
      rainPanes.push(p);
    }

    addUrbanRingBuildings(-84, 42, -74, 46, -0.15, 34, 28, false);
  } else {
    // ── M1 (Kleinstadt), M3 (Kronberg), M7 (Mirage), M8 (Belvedere) ────────
    const isLindenhof = mid === 'm01-lindenhof';
    const isKronberg = mid === 'm03-kronberg';
    const isMirage = mid === 'm07-mirage';
    const isBelvedere = mid === 'm08-belvedere';
    addExteriorGroundRing(-0.15);

    const southRoadZ = mid in SHOP_ROAD_Z ? SHOP_ROAD_Z[mid] : isLindenhof ? -28.8 : isKronberg ? -23.5 : isMirage ? -21.5 : -46.5;
    const westRoadX = mid in SHOP_ROAD_X ? SHOP_ROAD_X[mid] : isLindenhof ? -25.4 : isKronberg ? -22.5 : isMirage ? -27.5 : -34.8;

    roadBoxes.push({ x: 0, y: -0.09, z: southRoadZ, sx: 260, sy: 0.08, sz: 9.2 });
    roadBoxes.push({ x: westRoadX, y: -0.09, z: 0, sx: 9.2, sy: 0.08, sz: 260 });
    sidewalkBoxes.push({ x: 8, y: -0.03, z: southRoadZ + 5.8, sx: 140, sy: 0.16, sz: 2.6 });
    sidewalkBoxes.push({ x: 0, y: -0.03, z: southRoadZ - 6.2, sx: 220, sy: 0.16, sz: 3.4 });
    sidewalkBoxes.push({ x: westRoadX + 5.6, y: -0.03, z: 8, sx: 2.0, sy: 0.16, sz: 140 });
    sidewalkBoxes.push({ x: westRoadX - 6.1, y: -0.03, z: 0, sx: 3.2, sy: 0.16, sz: 220 });

    for (let dx = -90; dx <= 90; dx += 8) stripeBoxes.push({ x: dx, y: -0.045, z: southRoadZ, sx: 3.6, sy: 0.01, sz: 0.14 });
    for (let dz = -90; dz <= 90; dz += 8) stripeBoxes.push({ x: westRoadX, y: -0.045, z: dz, sx: 0.14, sy: 0.01, sz: 3.6 });

    if (isLindenhof) {
      sidewalkBoxes.push(
        { x: -8.5, y: -0.05, z: -25.6, sx: 25, sy: 0.12, sz: 1.4 },
        { x: -10, y: -0.04, z: -34.2, sx: 22, sy: 0.14, sz: 3.2 },
      );
      for (const bx of [-18, -12, -6, 0, 3.3]) {
        coloredBoxes.push({ x: bx, y: 0.42, z: -25.3, sx: 0.2, sy: 0.84, sz: 0.2, color: 0x475569 });
      }
      buildings.push(
        { x: -12.5, yBase: -0.15, z: -37.5, w: 7.5, h: 4.0, d: 5.5, tint: 0x3a322d, type: 4 },
        { x: -4.2, yBase: -0.15, z: -37.5, w: 7.0, h: 3.8, d: 5.5, tint: 0x2f3847, type: 4 },
        { x: 6.5, yBase: -0.15, z: -39.0, w: 12.0, h: 10.6, d: 8.5, tint: 0x3c342f, type: 0 },
        { x: 20.5, yBase: -0.15, z: -39.0, w: 11.5, h: 12.2, d: 9.0, tint: 0x2c3648, type: 3 },
        { x: -38.0, yBase: -0.15, z: -7.5, w: 9.5, h: 11.0, d: 11.0, tint: 0x3a322d, type: 0 },
        { x: -38.0, yBase: -0.15, z: 7.5, w: 10.5, h: 12.8, d: 11.5, tint: 0x283446, type: 3 },
      );
      trafficPos = new THREE.Vector3(-21.2, 0, -25.6);
      for (const lx of [-15, -6, 3, 12, 20]) {
        streetLamps.push({ x: lx, y: -0.06, z: -25.7, armX: 0, armZ: -0.75, withWallWash: true });
        if (lx >= 5) trees.push({ x: lx + 3.0, y: -0.02, z: -13.3, scale: 0.95 });
      }
      for (const lx of [-2, 8]) trees.push({ x: lx, y: -0.02, z: -33.2, scale: 1.05 });
      for (const lz of [-18, -8, 2]) {
        streetLamps.push({ x: -20.8, y: -0.06, z: lz, armX: -0.75, armZ: 0, withWallWash: true });
        if (lz > -10) trees.push({ x: -21.2, y: -0.02, z: lz + 2.8, scale: 0.95 });
      }
      parkedCars.push(
        { x: 8.4, y: -0.03, z: -16.1, rotY: Math.PI / 2, color: 0x314560 },
        { x: 10.8, y: -0.03, z: -24.1, rotY: -Math.PI / 2, color: 0x4b383e },
        { x: -21.8, y: -0.03, z: -6.5, rotY: 0, color: 0x364741 },
        { x: -21.8, y: -0.03, z: 3.5, rotY: Math.PI, color: 0x414a5c },
      );
      for (const b of mission.blocks) {
        if (b.look !== 'glass') continue;
        const alongX = b.size.x >= b.size.z;
        const len = alongX ? b.size.x : b.size.z;
        const glassH = Math.max(0.4, b.size.y - 0.7);
        const p = new THREE.PlaneGeometry(len, glassH);
        const uv = p.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * len, uv.getY(k) * glassH);
        if (!alongX) p.rotateY(Math.PI / 2);
        p.translate(b.pos.x + (alongX ? 0 : -0.025), b.pos.y, b.pos.z + (alongX ? -0.025 : 0));
        rainPanes.push(p);
      }
      const sweepGeo = new THREE.PlaneGeometry(3.2, 6.8);
      sweepGeo.rotateX(Math.PI / 2);
      const sweepMat = new THREE.MeshBasicMaterial({
        color: 0xfff0c4,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sweepMesh = new THREE.Mesh(sweepGeo, sweepMat);
      sweepMesh.position.set(0, 2.94, -5.5);
      group.add(sweepMesh);
      disposables.push(sweepGeo, sweepMat);
      headlampSweep = { mesh: sweepMesh, mat: sweepMat, xMin: -12, xMax: 13 };
    } else if (isKronberg) {
      // M3: Elegante Einkaufsstraße + offene Seitenstraße Ost (x = 30..39) mit nassem Pflaster (A60)
      roadBoxes.push({ x: 34.5, y: -0.09, z: 0, sx: 9.0, sy: 0.08, sz: 240 });
      sidewalkBoxes.push(
        { x: 30.6, y: -0.03, z: -8, sx: 1.4, sy: 0.14, sz: 24 },
        { x: 39.2, y: -0.03, z: 0, sx: 2.8, sy: 0.16, sz: 180 },
      );
      for (let dz = -80; dz <= 80; dz += 8) stripeBoxes.push({ x: 34.5, y: -0.045, z: dz, sx: 0.14, sy: 0.01, sz: 3.6 });
      for (const sx of [-16, -5, 6, 17]) {
        buildings.push({ x: sx, yBase: -0.15, z: -34.5, w: 9.8, h: 12.5, d: 8.5, tint: 0x352e2b, type: 3 });
        emissiveBoxes.push({ x: sx, y: 1.5, z: -30.1, sx: 7.4, sy: 2.2, sz: 0.15, color: 0xffe4b2 });
        streetLamps.push({ x: sx - 3, y: -0.06, z: -29.2, armX: 0, armZ: 0.75, withWallWash: true });
        if (sx < 10) trees.push({ x: sx + 2, y: -0.02, z: -14.2, scale: 0.9 });
      }
      for (const bz of [-16, -10, -4, 2]) {
        coloredBoxes.push({ x: 30.3, y: 0.42, z: bz, sx: 0.2, sy: 0.84, sz: 0.2, color: 0x475569 });
      }
      for (const lz of [-18, -6, 6]) {
        streetLamps.push({ x: 30.6, y: -0.06, z: lz, armX: 0.7, armZ: 0, withWallWash: true });
      }
      parkedCars.push(
        { x: -8, y: -0.03, z: -17.2, rotY: Math.PI / 2, color: 0x263142 },
        { x: 31.4, y: -0.03, z: -12.0, rotY: 0, color: 0x334155 },
      );
    } else if (isMirage) {
      // M7: Grand Boulevard mit Palmen, Leuchtreklamen (erfunden), Springbrunnen, Ost-Boulevard & Taxis (A60)
      roadBoxes.push({ x: 38.2, y: -0.09, z: 0, sx: 9.2, sy: 0.08, sz: 240 });
      sidewalkBoxes.push(
        { x: 34.4, y: -0.03, z: 11.5, sx: 1.4, sy: 0.14, sz: 26 },
        { x: 43.0, y: -0.03, z: 0, sx: 2.8, sy: 0.16, sz: 180 },
      );
      for (let dz = -80; dz <= 80; dz += 8) stripeBoxes.push({ x: 38.2, y: -0.045, z: dz, sx: 0.14, sy: 0.01, sz: 3.6 });
      for (const bz of [2, 8, 14, 20]) {
        coloredBoxes.push({ x: 34.3, y: 0.42, z: bz, sx: 0.22, sy: 0.84, sz: 0.22, color: 0x64748b });
      }
      for (const lx of [-18, -8, 2, 12, 22]) {
        streetLamps.push({ x: lx, y: -0.06, z: -27.2, armX: 0, armZ: 0.75, withWallWash: true });
        trees.push({ x: lx + 3.5, y: -0.02, z: -15.5, scale: 0.72, isPalm: true });
        trees.push({ x: lx + 3.5, y: -0.02, z: 34.5, scale: 0.72, isPalm: true });
      }
      for (const lz of [-2, 10, 22]) {
        streetLamps.push({ x: 34.6, y: -0.06, z: lz, armX: 0.75, armZ: 0, withWallWash: true });
        trees.push({ x: 35.4, y: -0.02, z: lz + 3.5, scale: 0.72, isPalm: true });
      }
      // Beleuchteter Springbrunnen vor Nord- & Südfassade (-2, 21) & (-10, -30)
      for (const [fx, fz] of [
        [-4, 37],
        [-8, -28.0],
      ] as const) {
        coloredBoxes.push({ x: fx, y: 0.3, z: fz, sx: 5.8, sy: 0.7, sz: 5.8, color: 0x3b4454 });
        emissiveBoxes.push({ x: fx, y: 0.58, z: fz, sx: 4.8, sy: 0.14, sz: 4.8, color: 0x38bdf8 });
        fountainJets.push({ x: fx, y: 1.0, z: fz, phase: fx * 0.5 });
      }
      // Leuchtreklamen auf Dächern/Gebäuden gegenüber (Hotel Paradis / Club Etoile / Opal Lounge)
      const signs: [number, number, string, string, number][] = [
        [-14, -36, 'HOTEL PARADIS', '#f43f5e', 0xfb7185],
        [4, -36, 'CLUB ETOILE', '#38bdf8', 0x7dd3fc],
        [-8, 50, 'OPAL LOUNGE', '#fbbf24', 0xfde047],
      ];
      for (let si = 0; si < signs.length; si++) {
        const [sx, sz, title, fg, glowCol] = signs[si];
        buildings.push({ x: sx, yBase: -0.15, z: sz, w: 12, h: 16 + si * 5, d: 10, tint: 0x352432, type: 3 });
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 128;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#120814';
        ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = fg;
        ctx.lineWidth = 6;
        ctx.strokeRect(6, 6, 500, 116);
        ctx.fillStyle = '#fff8e7';
        ctx.font = 'bold 48px Consolas, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, 256, 66);
        const sTex = new THREE.CanvasTexture(c);
        sTex.colorSpace = THREE.SRGBColorSpace;
        const sMat = new THREE.MeshBasicMaterial({ map: sTex });
        const sMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), sMat);
        sMesh.position.set(sx, 8.2, sz + (sz < 0 ? 5.15 : -5.15));
        if (sz > 0) sMesh.rotation.y = Math.PI;
        group.add(sMesh);
        disposables.push(sTex, sMat, sMesh.geometry);
        emissiveBoxes.push({ x: sx, y: 1.8, z: sz + (sz < 0 ? 5.08 : -5.08), sx: 8.5, sy: 2.4, sz: 0.14, color: glowCol });
      }
      // Gelbe Taxis
      parkedCars.push(
        { x: -12, y: -0.03, z: -17.6, rotY: Math.PI / 2, color: 0xeab308, isTaxi: true },
        { x: 2, y: -0.03, z: -17.6, rotY: Math.PI / 2, color: 0xeab308, isTaxi: true },
        { x: 14, y: -0.03, z: 25.5, rotY: -Math.PI / 2, color: 0xeab308, isTaxi: true },
        { x: 35.4, y: -0.03, z: 12.0, rotY: 0, color: 0xeab308, isTaxi: true },
      );
    } else if (isBelvedere) {
      // M8: Weiter Museumspark + NW-Zufahrt (Wiese, Hecken, Kiesweg, 3 Skulpturen, Teich, Häuser ab 60 m!)
      sidewalkBoxes.push({ x: 4, y: -0.08, z: -32, sx: 118, sy: 0.12, sz: 36 }); // weiter Süd-Park
      sidewalkBoxes.push({ x: 42, y: -0.08, z: 4, sx: 46, sy: 0.12, sz: 108 }); // weiter Ost-Park
      sidewalkBoxes.push({ x: -29.0, y: -0.04, z: 10.5, sx: 1.8, sy: 0.14, sz: 19 }); // NW-Zufahrts-Bordstein
      for (const bz of [4, 9, 14, 18.2]) {
        coloredBoxes.push({ x: -28.7, y: 0.42, z: bz, sx: 0.2, sy: 0.84, sz: 0.2, color: 0x475569 });
      }
      streetLamps.push(
        { x: -29.2, y: -0.06, z: 4.5, armX: -0.65, armZ: 0, withWallWash: true },
        { x: -29.2, y: -0.06, z: 17.5, armX: -0.65, armZ: 0, withWallWash: true },
      );
      parkedCars.push({ x: -29.8, y: -0.03, z: 10.5, rotY: 0, color: 0x334155 });
      // Kiesweg-Allee
      coloredBoxes.push(
        { x: 4, y: 0.0, z: -15.6, sx: 54, sy: 0.05, sz: 3.0, color: 0x5c574d },
        { x: 4, y: 0.0, z: -32.0, sx: 3.2, sy: 0.05, sz: 34, color: 0x5c574d },
        { x: 22.8, y: 0.0, z: 6, sx: 3.0, sy: 0.05, sz: 32, color: 0x5c574d },
      );
      // Dunkelgrüne Parkrasen-Flächen
      coloredBoxes.push(
        { x: -10, y: -0.01, z: -32, sx: 24, sy: 0.03, sz: 28, color: 0x16291e },
        { x: 18, y: -0.01, z: -32, sx: 24, sy: 0.03, sz: 28, color: 0x16291e },
      );
      // Beschnittene Park-Hecken
      for (const hx of [-8, 0, 10, 16]) {
        coloredBoxes.push({ x: hx, y: 0.55, z: -19.0, sx: 5.5, sy: 1.1, sz: 1.2, color: 0x1e4a2e });
      }
      for (const hz of [-2, 6, 14]) {
        coloredBoxes.push({ x: 26.5, y: 0.55, z: hz, sx: 1.2, sy: 1.1, sz: 4.5, color: 0x1e4a2e });
      }
      // Beleuchteter Parkteich (Süd)
      coloredBoxes.push({ x: 4, y: 0.05, z: -30, sx: 14, sy: 0.25, sz: 9.5, color: 0x333c4a });
      emissiveBoxes.push({ x: 4, y: 0.18, z: -30, sx: 12.6, sy: 0.06, sz: 8.2, color: 0x1d4e7a });
      // 3 markante kantige Museums-Skulpturen auf hellen Sockeln
      for (const [sx, sz, rot] of [
        [-4.5, -22.5, 0.3],
        [10.5, -22.5, 0.75],
        [27.5, 4.5, 0.55],
      ] as const) {
        coloredBoxes.push(
          { x: sx, y: 0.65, z: sz, sx: 1.6, sy: 1.3, sz: 1.6, color: 0x475569 },
          { x: sx, y: 2.25, z: sz, sx: 0.95, sy: 2.0, sz: 0.95, color: 0xcbd5e1, ry: rot },
          { x: sx, y: 3.35, z: sz, sx: 1.35, sy: 0.45, sz: 0.65, color: 0xd9b85c, ry: rot + 0.6 },
        );
      }
      for (const lx of [-14, -4, 6, 16]) {
        streetLamps.push({ x: lx, y: -0.06, z: -16.5, armX: 0, armZ: 0.6, withWallWash: true });
        trees.push({ x: lx + 4, y: -0.02, z: -26, scale: 1.15 });
      }
      for (const lz of [-4, 4, 12]) trees.push({ x: 31, y: -0.02, z: lz, scale: 1.2 });
    } else {
      for (const lx of [-24, -10, 4, 18]) {
        streetLamps.push({ x: lx, y: -0.06, z: -24.8, armX: 0, armZ: 0.75, withWallWash: true });
        trees.push({ x: lx + 5, y: -0.02, z: -25.4, scale: 1.0 });
      }
    }

    const padX = isMirage ? 24 : isBelvedere ? 58 : 22;
    const padZ = isMirage ? 24 : isBelvedere ? 58 : 22;
    addUrbanRingBuildings(
      minX - padX,
      maxX + padX,
      minZ - padZ,
      maxZ + padZ,
      -0.15,
      40,
      32,
      isLindenhof,
      isBelvedere ? 62 : 34,
      false,
    );
  }

  if (urban) {
    const flat = (b: { x: number; z: number; sx: number; sz: number }): Rect => ({ x0: b.x - b.sx / 2, x1: b.x + b.sx / 2, z0: b.z - b.sz / 2, z1: b.z + b.sz / 2 });
    // Durchgehende Straßen übernehmen; Gehwege, Streifen und Stummel zeichnet jetzt die Bodenkarte
    const own = roadBoxes.filter((b) => Math.max(b.sx, b.sz) > 100).map((b) => (b.sx > b.sz ? { axis: 'x' as const, at: b.z, width: b.sz, own: true } : { axis: 'z' as const, at: b.x, width: b.sx, own: true }));
    roadBoxes.length = sidewalkBoxes.length = stripeBoxes.length = 0;
    const onGround = (b: Block) => b.kind === 'floor' && !b.spawnOn && Math.abs(b.pos.y + b.size.y / 2) < 0.3;
    const input: CityInput = {
      roads: own,
      floors: [
        ...mission.blocks.filter(onGround).map((b) => ({ ...flat({ x: b.pos.x, z: b.pos.z, sx: b.size.x, sz: b.size.z }), drive: !!b.id?.startsWith('roadFloor') })),
        ...(mission.stairs ?? []).map((t) => ({ x0: t.x0, x1: t.x1, z0: t.z0, z1: t.z1, drive: false })),
      ],
      taken: [
        ...buildings.map((b) => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 })),
        ...coloredBoxes.filter((b) => b.sx > 1 || b.sz > 1).map(flat),
        ...parkedCars.map((c) => ({ x0: c.x - 2.4, x1: c.x + 2.4, z0: c.z - 2.4, z1: c.z + 2.4 })),
        ...(mid === 'm10-reserve' ? [{ x0: -73, x1: -55, z0: -20, z1: 20 }, { x0: -34, x1: 6, z0: -65, z1: -47 }] : []),
        ...(mid === 'm04-sektor4' ? [{ x0: 40, x1: 90, z0: 20, z1: 120 }] : []),
      ],
      lawn: mid === 'm01-lindenhof' || mid === 'm08-belvedere',
      site: mid === 'm08-belvedere' ? { x0: minX, x1: 50, z0: -40, z1: maxZ + 12 } : undefined,
      maxZ: mid === 'm04-sektor4' ? 25 : undefined,
      rng,
    };
    const city = planCity(input);
    group.add(buildCityGround(city, input, disposables));
    coloredBoxes.push(...kerbs(city, input));
    for (const h of city.hedges) coloredBoxes.push({ x: (h.x0 + h.x1) / 2, y: h.h / 2, z: (h.z0 + h.z1) / 2, sx: h.x1 - h.x0, sy: h.h, sz: h.z1 - h.z0, color: 0x23502f });
    for (const h of city.houses) {
      const tallest = isSmall ? 0.12 : 1;
      const floorsUp = 3 + Math.round(Math.min(h.tall, tallest) * 13);
      buildings.push({ x: h.x, yBase: -0.1, z: h.z, w: h.w, h: floorsUp * 3.2 + 0.9, d: h.d, tint: BUILDING_PALETTES[Math.floor(rng() * BUILDING_PALETTES.length)], type: h.shop ? 3 : isSmall && rng() < 0.6 ? 0 : floorsUp > 12 ? 5 : 1 });
    }
    for (const t of city.trees) if (!trees.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 3)) trees.push({ x: t.x, y: -0.02, z: t.z, scale: mid === 'm07-mirage' ? t.scale * 0.72 : t.scale, isPalm: mid === 'm07-mirage' });
    for (const l of city.lamps) if (!streetLamps.some((o) => Math.hypot(o.x - l.x, o.z - l.z) < 11)) streetLamps.push({ ...l, y: -0.02, withWallWash: true });
    const paints = [0x8b2f2a, 0x33506e, 0xa7adb5, 0x2f3338, 0x5d6b4c, 0xd8d6cf, 0x1f2a3c];
    for (const c of city.parked) parkedCars.push({ ...c, y: ROAD_Y, color: paints[Math.floor(rng() * paints.length)] });
  }

  const traffic = buildMissionTrafficLanes(mission);
  cars.push(...traffic.cars);
  peds.push(...traffic.peds);

  // Wo der Streifenwagen hält, parkt niemand
  for (const w of mission.police?.ways ?? []) {
    for (let i = parkedCars.length - 1; i >= 0; i--) if (Math.hypot(parkedCars[i].x - w.from.x, parkedCars[i].z - w.from.z) < 7.5) parkedCars.splice(i, 1);
  }

  if (urban) {
    // Kronen halten Abstand von Fassaden, Stämme von Laternen und parkenden Autos
    const walls = mission.blocks.filter((b) => b.kind !== 'floor' && !/^road(Boundary|Void)/.test(b.id ?? ''));
    for (let i = trees.length - 1; i >= 0; i--) {
      const t = trees[i];
      const reach = (t.isPalm ? 2.75 : 1.65) * t.scale;
      const from = { x: t.x, z: t.z };
      let blocked = false;
      for (let pass = 0; pass < 3; pass++) {
        blocked = false;
        for (const b of walls) {
          const nx = Math.max(b.pos.x - b.size.x / 2, Math.min(t.x, b.pos.x + b.size.x / 2));
          const nz = Math.max(b.pos.z - b.size.z / 2, Math.min(t.z, b.pos.z + b.size.z / 2));
          const d = Math.hypot(t.x - nx, t.z - nz);
          if (d >= reach) continue;
          blocked = true;
          if (d < 0.05) continue;
          t.x = nx + ((t.x - nx) / d) * (reach + 0.05);
          t.z = nz + ((t.z - nz) / d) * (reach + 0.05);
        }
        if (!blocked) break;
      }
      const inCar = parkedCars.some((c) => {
        const along = Math.abs(Math.sin(c.rotY)) > 0.7;
        return Math.abs(c.x - t.x) < (along ? 2.7 : 1.35) && Math.abs(c.z - t.z) < (along ? 1.35 : 2.7);
      });
      if (blocked || inCar || Math.hypot(t.x - from.x, t.z - from.z) > 1.7 || streetLamps.some((l) => Math.hypot(l.x - t.x, l.z - t.z) < reach + 0.2)) trees.splice(i, 1);
    }
  }
  // Fußgänger weichen Stämmen und Laternen auf ihrem Weg aus
  const dodge = peds.map((p) => {
    const spots: { at: number; side: number }[] = [];
    if (!urban) return spots;
    for (const o of [...trees, ...streetLamps]) {
      const across = (p.axis === 'x' ? o.z : o.x) - p.fixedCoord;
      if (Math.abs(across) < 0.6) spots.push({ at: p.axis === 'x' ? o.x : o.z, side: across > 0 ? across - 0.62 : across + 0.62 });
    }
    return spots;
  });

  // ── 4) Geometrie-Batches aufbauen ─────────────────────────────────────────
  const buildMergedBoxes = (
    items: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[],
    mat: THREE.Material,
  ) => {
    if (items.length === 0) return;
    const geos = items.map((b) => {
      const g = new THREE.BoxGeometry(b.sx, b.sy, b.sz);
      g.translate(b.x, b.y, b.z);
      return g;
    });
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    const mesh = new THREE.Mesh(merged, mat);
    group.add(mesh);
    disposables.push(merged);
  };

  buildMergedBoxes(staticBoxes, groundMat);
  buildMergedBoxes(slopeBoxes, slopeMat);
  buildMergedBoxes(sidewalkBoxes, sidewalkMat);
  buildMergedBoxes(roadBoxes, roadMat);
  buildMergedBoxes(stripeBoxes, stripeMat);

  // Farbig getönte Außen-Props (Container, Schiffe, Säulen, Hecken, Kamine, Bahngleise = 1 Draw Call)
  if (coloredBoxes.length > 0) {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const cGeo = new THREE.BoxGeometry(1, 1, 1);
    const cMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.22, flatShading: true });
    const inst = new THREE.InstancedMesh(cGeo, cMat, coloredBoxes.length);
    for (let i = 0; i < coloredBoxes.length; i++) {
      const b = coloredBoxes[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.ry ?? 0, 0);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, col.setHex(b.color));
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
    disposables.push(cGeo, cMat);
  }

  // Emissive Akzente (Schaufenster, Neon, Springbrunnenbecken, Teich, Blaulicht = 1 Draw Call)
  if (emissiveBoxes.length > 0) {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const eGeo = new THREE.BoxGeometry(1, 1, 1);
    const eMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const inst = new THREE.InstancedMesh(eGeo, eMat, emissiveBoxes.length);
    for (let i = 0; i < emissiveBoxes.length; i++) {
      const b = emissiveBoxes[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.ry ?? 0, 0);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, col.setHex(b.color));
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
    disposables.push(eGeo, eMat);
  }

  // Animierte Hafenwellen / Springbrunnen / Dampf / Fahnen / Güterzug
  let waveInst: THREE.InstancedMesh | null = null;
  if (waveStrips.length > 0) {
    const wGeo = new THREE.BoxGeometry(1, 1, 1);
    const wMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34 });
    waveInst = new THREE.InstancedMesh(wGeo, wMat, waveStrips.length);
    waveInst.userData.noBatch = true;
    group.add(waveInst);
    disposables.push(wGeo, wMat);
  }

  let jetInst: THREE.InstancedMesh | null = null;
  if (fountainJets.length > 0) {
    const jGeo = new THREE.BoxGeometry(0.28, 1.0, 0.28);
    const jMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.78 });
    jetInst = new THREE.InstancedMesh(jGeo, jMat, fountainJets.length);
    jetInst.userData.noBatch = true;
    group.add(jetInst);
    disposables.push(jGeo, jMat);
  }

  let steamInst: THREE.InstancedMesh | null = null;
  if (steamColumns.length > 0) {
    const sGeo = new THREE.BoxGeometry(1, 1, 1);
    const sMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.16, depthWrite: false });
    steamInst = new THREE.InstancedMesh(sGeo, sMat, steamColumns.length * 3);
    steamInst.userData.noBatch = true;
    group.add(steamInst);
    disposables.push(sGeo, sMat);
  }

  let flagInst: THREE.InstancedMesh | null = null;
  if (flags.length > 0) {
    const fGeo = new THREE.BoxGeometry(1.55, 0.95, 0.06);
    const fTex = createCrestFlagTexture('#1e3a8a', '#d4af37');
    const fMat = new THREE.MeshStandardMaterial({ map: fTex, roughness: 0.82 });
    const col = new THREE.Color();
    flagInst = new THREE.InstancedMesh(fGeo, fMat, flags.length);
    flagInst.userData.noBatch = true;
    for (let i = 0; i < flags.length; i++) flagInst.setColorAt(i, col.setHex(flags[i].color === 0x1e40af ? 0xffffff : 0xfde2e2));
    if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
    group.add(flagInst);
    disposables.push(fGeo, fTex, fMat);
  }

  // Gebrochene weiche Fluss-Lichtsäulen (#73 #1/#2) & klassizistische Dreiecksgiebel (#73 #3)
  let riverReflectInst: THREE.InstancedMesh | null = null;
  if (riverReflectStrips.length > 0) {
    const rCanvas = document.createElement('canvas');
    rCanvas.width = 64;
    rCanvas.height = 64;
    const rCtx = rCanvas.getContext('2d')!;
    const g = rCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0.0)');
    rCtx.fillStyle = g;
    rCtx.fillRect(0, 0, 64, 64);
    // Zarte Wellenbrechung in Längsrichtung
    rCtx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let y = 6; y < 60; y += 9) rCtx.fillRect(0, y, 64, 2);
    const rTex = new THREE.CanvasTexture(rCanvas);

    const rGeo = new THREE.PlaneGeometry(1, 1);
    rGeo.rotateX(-Math.PI / 2);
    const rMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: rTex,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const col = new THREE.Color();
    riverReflectInst = new THREE.InstancedMesh(rGeo, rMat, riverReflectStrips.length);
    riverReflectInst.userData.noBatch = true;
    for (let i = 0; i < riverReflectStrips.length; i++) riverReflectInst.setColorAt(i, col.setHex(riverReflectStrips[i].color));
    if (riverReflectInst.instanceColor) riverReflectInst.instanceColor.needsUpdate = true;
    group.add(riverReflectInst);
    disposables.push(rGeo, rMat, rTex);
  }

  if (pedimentGables.length > 0) {
    const pGeo = createRoofWedgeGeometry();
    const pMat = new THREE.MeshStandardMaterial({
      color: 0x778499,
      emissive: 0x263144,
      emissiveIntensity: 0.45,
      roughness: 0.78,
      flatShading: true,
    });
    const dummyP = new THREE.Object3D();
    const pInst = new THREE.InstancedMesh(pGeo, pMat, pedimentGables.length);
    for (let i = 0; i < pedimentGables.length; i++) {
      const g = pedimentGables[i];
      dummyP.position.set(g.x, g.y, g.z);
      dummyP.rotation.set(0, g.ry ?? 0, 0);
      dummyP.scale.set(g.sx, g.sy, g.sz);
      dummyP.updateMatrix();
      pInst.setMatrixAt(i, dummyP.matrix);
    }
    pInst.instanceMatrix.needsUpdate = true;
    group.add(pInst);
    disposables.push(pGeo, pMat);
  }

  let trainInst: THREE.InstancedMesh | null = null;
  if (trainRun) {
    const trGeo = new THREE.BoxGeometry(1, 1, 1);
    const trMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.32 });
    trainInst = new THREE.InstancedMesh(trGeo, trMat, 6); // Lok + 5 Güterwagen
    trainInst.userData.noBatch = true;
    const col = new THREE.Color();
    const cols = [0xb91c1c, 0x3b4859, 0x7c2d12, 0x1e3a8a, 0x3b4859, 0x475569];
    for (let i = 0; i < 6; i++) trainInst.setColorAt(i, col.setHex(cols[i]));
    if (trainInst.instanceColor) trainInst.instanceColor.needsUpdate = true;
    group.add(trainInst);
    disposables.push(trGeo, trMat);
  }

  // Stadtgebäude mit einheitlichem Weltmaß-Shader (1 einzige Draw Call für alle Häuser!)
  let cityBuildingMat: THREE.ShaderMaterial | null = null;
  if (buildings.length > 0) {
    const fogHex = mid === 'm02-konvoi' ? 0x161418 : mid === 'm05-vandenberg' ? 0x0d1523 : 0x0e1624;
    cityBuildingMat = createCityBuildingMaterial(fogHex);
    disposables.push(cityBuildingMat);

    const bodyTransforms: { x: number; y: number; z: number; sx: number; sy: number; sz: number; tint: number; seed: number; shop?: boolean }[] = [];
    const roofTransforms: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
    const gableTransforms: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];

    for (let bi = 0; bi < buildings.length; bi++) {
      const b = buildings[bi];
      bodyTransforms.push({ x: b.x, y: b.yBase + b.h / 2, z: b.z, sx: b.w, sy: b.h, sz: b.d, tint: b.tint, seed: (bi + 1) * 0.37, shop: b.type === 3 });
      if (b.type === 0) {
        gableTransforms.push({ x: b.x, y: b.yBase + b.h + 1.5, z: b.z, sx: b.w + 0.3, sy: 3.0, sz: b.d + 0.3 });
      } else if (b.type === 5) {
        bodyTransforms.push({
          x: b.x,
          y: b.yBase + b.h + 3.2,
          z: b.z,
          sx: b.w * 0.68,
          sy: 6.4,
          sz: b.d * 0.68,
          tint: b.tint,
          seed: (bi + 1) * 0.71,
        });
        roofTransforms.push({ x: b.x, y: b.yBase + b.h + 6.9, z: b.z, sx: b.w * 0.36, sy: 1.0, sz: b.d * 0.36 });
      } else {
        roofTransforms.push({ x: b.x + b.w * 0.14, y: b.yBase + b.h + 0.85, z: b.z - b.d * 0.12, sx: b.w * 0.34, sy: 1.7, sz: b.d * 0.34 });
      }
    }

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
    const count = bodyTransforms.length;
    const sizeArr = new Float32Array(count * 3);
    const tintArr = new Float32Array(count * 3);
    const seedArr = new Float32Array(count);
    const shopArr = new Float32Array(count);

    const bodyInst = new THREE.InstancedMesh(bodyGeo, cityBuildingMat, count);
    for (let i = 0; i < count; i++) {
      const t = bodyTransforms[i];
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(t.sx, t.sy, t.sz);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);
      sizeArr[i * 3] = t.sx;
      sizeArr[i * 3 + 1] = t.sy;
      sizeArr[i * 3 + 2] = t.sz;
      col.setHex(t.tint);
      tintArr[i * 3] = col.r;
      tintArr[i * 3 + 1] = col.g;
      tintArr[i * 3 + 2] = col.b;
      seedArr[i] = t.seed;
      shopArr[i] = t.shop ? 1 : 0;
    }
    bodyGeo.setAttribute('aSize', new THREE.InstancedBufferAttribute(sizeArr, 3));
    bodyGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tintArr, 3));
    bodyGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seedArr, 1));
    bodyGeo.setAttribute('aShop', new THREE.InstancedBufferAttribute(shopArr, 1));
    bodyInst.instanceMatrix.needsUpdate = true;
    bodyInst.userData.noBatch = true;
    group.add(bodyInst);
    disposables.push(bodyGeo);

    if (roofTransforms.length > 0) {
      const rGeo = new THREE.BoxGeometry(1, 1, 1);
      const rInst = new THREE.InstancedMesh(rGeo, roofDarkMat, roofTransforms.length);
      for (let i = 0; i < roofTransforms.length; i++) {
        const t = roofTransforms[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.scale.set(t.sx, t.sy, t.sz);
        dummy.updateMatrix();
        rInst.setMatrixAt(i, dummy.matrix);
      }
      rInst.instanceMatrix.needsUpdate = true;
      group.add(rInst);
      disposables.push(rGeo);
    }

    if (gableTransforms.length > 0) {
      const gGeo = createRoofWedgeGeometry();
      const gMat = new THREE.MeshStandardMaterial({ color: 0x5e4238, roughness: 0.88, flatShading: true });
      const gInst = new THREE.InstancedMesh(gGeo, gMat, gableTransforms.length);
      for (let i = 0; i < gableTransforms.length; i++) {
        const t = gableTransforms[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.scale.set(t.sx, t.sy, t.sz);
        dummy.updateMatrix();
        gInst.setMatrixAt(i, dummy.matrix);
      }
      gInst.instanceMatrix.needsUpdate = true;
      group.add(gInst);
      disposables.push(gGeo, gMat);
    }
  }

  // Straßenlaternen + warme Gehweg-Lichtflecken (ohne echte Punktlichter = 0 Shader-Kosten)
  if (streetLamps.length > 0) {
    const dummy = new THREE.Object3D();
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.085, 5.2, 6);
    const poleInst = new THREE.InstancedMesh(poleGeo, getMetalFrameMaterial(), streetLamps.length);
    const headGeo = new THREE.BoxGeometry(0.42, 0.12, 0.24);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xffd58a });
    const headInst = new THREE.InstancedMesh(headGeo, headMat, streetLamps.length);
    const glowPools: THREE.Vector3[] = [];
    for (let i = 0; i < streetLamps.length; i++) {
      const l = streetLamps[i];
      dummy.position.set(l.x, l.y + 2.6, l.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(l.x + l.armX, l.y + 5.15, l.z + l.armZ);
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);
      if (l.withWallWash) glowPools.push(new THREE.Vector3(l.x + l.armX, l.y + 0.12, l.z + l.armZ));
    }
    poleInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    group.add(poleInst, headInst);
    disposables.push(poleGeo, headGeo, headMat);

    if (glowPools.length > 0) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(255, 208, 128, 0.42)');
      g.addColorStop(0.55, 'rgba(255, 192, 100, 0.18)');
      g.addColorStop(1.0, 'rgba(255, 180, 90, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const pGeo = new THREE.PlaneGeometry(5.6, 5.6);
      pGeo.rotateX(-Math.PI / 2);
      const pMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pInst = new THREE.InstancedMesh(pGeo, pMat, glowPools.length);
      for (let i = 0; i < glowPools.length; i++) {
        dummy.position.copy(glowPools[i]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        pInst.setMatrixAt(i, dummy.matrix);
      }
      pInst.instanceMatrix.needsUpdate = true;
      group.add(pInst);
      disposables.push(tex, pGeo, pMat);
    }
  }

  // Kantige Linden, Hang-Büsche & M7-Boulevard-Palmen (InstancedMesh)
  if (trees.length > 0) {
    const dummy = new THREE.Object3D();
    const isPalmOnly = trees.every((t) => t.isPalm);
    const trunkGeo = new THREE.CylinderGeometry(isPalmOnly ? 0.11 : 0.14, isPalmOnly ? 0.22 : 0.2, isPalmOnly ? 3.4 : 2.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: isPalmOnly ? 0x4f3b2c : 0x3b2d23, roughness: 0.92, flatShading: true });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    const crownGeo = isPalmOnly ? palmCrown() : lindenCrown();
    const crownMat = new THREE.MeshStandardMaterial({ color: isPalmOnly ? 0x2a663b : 0x245435, roughness: 0.88, flatShading: true });
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, trees.length);
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      const th = isPalmOnly ? 1.7 : 1.1;
      const ch = isPalmOnly ? 3.55 : 3.0;
      dummy.position.set(t.x, t.y + th * t.scale, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, t.y + ch * t.scale, t.z);
      dummy.rotation.y = i * 2.4;
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    group.add(trunkInst, crownInst);
    disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);
  }

  // Geparkte Autos (Körper + Kabine + optional Taxi-Schild oder Streifenwagen-Blaulichtbalken)
  let policeLightInst: THREE.InstancedMesh | null = null;
  if (parkedCars.length > 0) {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const bodyGeo = streetCarGeometry();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.45, metalness: 0.35 });
    const inst = new THREE.InstancedMesh(bodyGeo, bodyMat, parkedCars.length);
    const cabGeo = streetCabinGeometry();
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x16202e, roughness: 0.3, metalness: 0.55 });
    const cabInst = new THREE.InstancedMesh(cabGeo, cabMat, parkedCars.length);
    const barIndices: number[] = [];
    for (let i = 0; i < parkedCars.length; i++) {
      const c = parkedCars[i];
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, c.rotY, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, col.setHex(c.color));
      cabInst.setMatrixAt(i, dummy.matrix);
      if (c.isPolice || c.isTaxi) barIndices.push(i);
    }
    inst.instanceMatrix.needsUpdate = true;
    cabInst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst, cabInst);
    disposables.push(bodyGeo, bodyMat, cabGeo, cabMat);

    if (barIndices.length > 0) {
      const pGeo = new THREE.BoxGeometry(1.1, 0.14, 0.24);
      const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      policeLightInst = new THREE.InstancedMesh(pGeo, pMat, barIndices.length);
      policeLightInst.userData.noBatch = true;
      for (let bi = 0; bi < barIndices.length; bi++) {
        const c = parkedCars[barIndices[bi]];
        dummy.position.set(c.x, c.y + 1.4, c.z);
        dummy.rotation.set(0, c.rotY, 0);
        dummy.scale.set(c.isTaxi ? 0.5 : 1, 1, 1);
        dummy.updateMatrix();
        policeLightInst.setMatrixAt(bi, dummy.matrix);
        policeLightInst.setColorAt(bi, col.setHex(c.isTaxi ? 0xfef08a : 0x38bdf8));
      }
      policeLightInst.instanceMatrix.needsUpdate = true;
      if (policeLightInst.instanceColor) policeLightInst.instanceColor.needsUpdate = true;
      group.add(policeLightInst);
      disposables.push(pGeo, pMat);
    }
  }

  // Blinkende Flugwarnlichter
  let beaconInst: THREE.InstancedMesh | null = null;
  if (beacons.length > 0) {
    const bGeo = new THREE.BoxGeometry(0.65, 0.65, 0.65);
    const bMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
    beaconInst = new THREE.InstancedMesh(bGeo, bMat, beacons.length);
    beaconInst.userData.noBatch = true;
    group.add(beaconInst);
    disposables.push(bGeo, bMat);
  }

  // Fahrende Autos
  let carBodyInst: THREE.InstancedMesh | null = null;
  let carCabInst: THREE.InstancedMesh | null = null;
  let carHeadInst: THREE.InstancedMesh | null = null;
  let carTailInst: THREE.InstancedMesh | null = null;
  if (cars.length > 0) {
    const cGeo = streetCarGeometry();
    const cabinGeo = streetCabinGeometry();
    const cMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.4, metalness: 0.38 });
    carBodyInst = new THREE.InstancedMesh(cGeo, cMat, cars.length);
    carBodyInst.userData.noBatch = true;
    const paints = [0x9f3a32, 0x4a7396, 0xb8bec8, 0x3f6b4f, 0xc08a2e, 0x4b5160];
    const paint = new THREE.Color();
    for (let i = 0; i < cars.length; i++) carBodyInst.setColorAt(i, paint.setHex(paints[i % paints.length]));
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x141d2a, roughness: 0.3, metalness: 0.5 });
    carCabInst = new THREE.InstancedMesh(cabinGeo, cabMat, cars.length);
    disposables.push(cabinGeo);
    carCabInst.userData.noBatch = true;
    group.add(carCabInst);
    disposables.push(cabMat);
    const hGeo = new THREE.BoxGeometry(0.34, 0.16, 0.08);
    const hMat = new THREE.MeshBasicMaterial({ color: 0xfff3d4 });
    carHeadInst = new THREE.InstancedMesh(hGeo, hMat, cars.length * 2);
    carHeadInst.userData.noBatch = true;
    const tGeo = new THREE.BoxGeometry(0.34, 0.14, 0.08);
    const tMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    carTailInst = new THREE.InstancedMesh(tGeo, tMat, cars.length * 2);
    carTailInst.userData.noBatch = true;
    group.add(carBodyInst, carHeadInst, carTailInst);
    disposables.push(cGeo, cMat, hGeo, hMat, tGeo, tMat);
  }

  // Passanten
  let pedBodyInst: THREE.InstancedMesh | null = null;
  if (peds.length > 0) {
    const pGeo = streetPersonGeometry();
    const pMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85 });
    pedBodyInst = new THREE.InstancedMesh(pGeo, pMat, peds.length);
    pedBodyInst.userData.noBatch = true;
    const coats = [0x4a5d7a, 0x7a4038, 0x5b6b4a, 0x8a7a5c, 0x3b3f48, 0x9a9490];
    for (let i = 0; i < peds.length; i++) pedBodyInst.setColorAt(i, new THREE.Color(coats[i % coats.length]));
    group.add(pedBodyInst);
    disposables.push(pGeo, pMat);
  }

  // Ampel
  let trafficRedMat: THREE.MeshBasicMaterial | null = null;
  let trafficGreenMat: THREE.MeshBasicMaterial | null = null;
  if (trafficPos) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.1, 0.14), getMetalFrameMaterial());
    pole.position.set(trafficPos.x, 2.05, trafficPos.z);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.28), getMetalFrameMaterial());
    head.position.set(trafficPos.x, 3.85, trafficPos.z);
    trafficRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    trafficRedMat.userData.dynamicMat = true;
    trafficGreenMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    trafficGreenMat.userData.dynamicMat = true;
    const redDot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.04), trafficRedMat);
    redDot.position.set(trafficPos.x, 4.02, trafficPos.z + 0.15);
    const greenDot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.04), trafficGreenMat);
    greenDot.position.set(trafficPos.x, 3.68, trafficPos.z + 0.15);
    group.add(pole, head, redDot, greenDot);
    disposables.push(pole.geometry, head.geometry, redDot.geometry, greenDot.geometry, trafficRedMat, trafficGreenMat);
  }

  // Regen an Scheiben (nur M1, 2–4 mm breit, Deckkraft 0,14)
  let rainTex: THREE.CanvasTexture | null = null;
  let rainMesh: THREE.Mesh | null = null;
  if (rainPanes.length > 0) {
    rainTex = createRainStreakTexture();
    const rainMat = new THREE.MeshBasicMaterial({
      map: rainTex,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    rainMat.userData.dynamicMat = true;
    const mergedRain = mergeGeometries(rainPanes, false);
    for (const rp of rainPanes) rp.dispose();
    rainMesh = new THREE.Mesh(mergedRain, rainMat);
    rainMesh.renderOrder = 3;
    rainMesh.userData.noBatch = true;
    group.add(rainMesh);
    disposables.push(mergedRain, rainMat, rainTex);
  }

  if (headlampSweep) headlampSweep.mesh.userData.noBatch = true;
  batchStaticGroup(group, {
    preserveLocalOrigin: true,
    includeInstanced: true,
    mergeVertexColors: true,
    mergeMetalIntoMatte: true,
    forceCastShadow: false,
  });

  const dummy = new THREE.Object3D();
  let lowDetail = false;

  let closedAt: number | null = null;
  const update = (dt: number, nowMs: number, closed = false) => {
    if (lowDetail) return;
    const t = nowMs / 1000;
    closedAt = closed ? (closedAt ?? t) : null;

    if (cityBuildingMat) {
      cityBuildingMat.uniforms.uTick.value = Math.floor(t / 14);
    }

    if (rainTex) {
      rainTex.offset.y = (rainTex.offset.y + dt * 1.15) % 1;
    }

    for (const c of cloudSprites) {
      const span = 160;
      c.mesh.position.x = c.baseX + (((t * c.speed) % span) - span * 0.5);
    }

    if (headlampSweep) {
      const cycle = t % 28;
      if (cycle < 4.5) {
        const u = cycle / 4.5;
        headlampSweep.mesh.position.x = THREE.MathUtils.lerp(headlampSweep.xMin, headlampSweep.xMax, u);
        headlampSweep.mat.opacity = Math.sin(u * Math.PI) * 0.055;
      } else {
        headlampSweep.mat.opacity = 0;
      }
    }

    if (beaconInst) {
      for (let i = 0; i < beacons.length; i++) {
        const b = beacons[i];
        const on = Math.sin(t * 2.4 + b.phase) > 0.2;
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(on ? 1.0 : 0.001);
        dummy.updateMatrix();
        beaconInst.setMatrixAt(i, dummy.matrix);
      }
      beaconInst.instanceMatrix.needsUpdate = true;
    }

    if (trafficRedMat && trafficGreenMat) {
      const phase = t % 14;
      trafficRedMat.color.setHex(phase < 7 ? 0xef4444 : 0x2a1414);
      trafficGreenMat.color.setHex(phase >= 7 ? 0x22c55e : 0x122618);
    }

    if (carBodyInst && carCabInst && carHeadInst && carTailInst) {
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        const span = c.max - c.min;
        const posAlong =
          c.min + (((c.speed > 0 ? t * c.speed + i * 23 : span - ((-t * c.speed + i * 23) % span)) % span + span) % span);
        const dirSign = Math.sign(c.speed);
        const x = c.axis === 'x' ? posAlong : c.fixedCoord;
        const z = c.axis === 'z' ? posAlong : c.fixedCoord;
        const rotY = c.axis === 'x' ? (dirSign > 0 ? Math.PI / 2 : -Math.PI / 2) : dirSign > 0 ? 0 : Math.PI;

        const lap = (at: number) => Math.floor((Math.abs(c.speed) * at + i * 23) / span);
        const y = closedAt !== null && lap(t) !== lap(closedAt) ? -60 : urban ? ROAD_Y : c.y;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(c.w / 1.85, 1, c.len / 4.3);
        dummy.updateMatrix();
        carBodyInst.setMatrixAt(i, dummy.matrix);
        carCabInst.setMatrixAt(i, dummy.matrix);

        const fwdX = Math.sin(rotY);
        const fwdZ = Math.cos(rotY);
        const sideX = Math.cos(rotY);
        const sideZ = -Math.sin(rotY);
        for (let k = 0; k < 2; k++) {
          const side = k === 0 ? -0.62 : 0.62;
          dummy.position.set(x + fwdX * (c.len * 0.5) + sideX * side, y + 0.55, z + fwdZ * (c.len * 0.5) + sideZ * side);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          carHeadInst.setMatrixAt(i * 2 + k, dummy.matrix);

          dummy.position.set(x - fwdX * (c.len * 0.5) + sideX * side, y + 0.58, z - fwdZ * (c.len * 0.5) + sideZ * side);
          dummy.updateMatrix();
          carTailInst.setMatrixAt(i * 2 + k, dummy.matrix);
        }
      }
      carBodyInst.instanceMatrix.needsUpdate = true;
      carCabInst.instanceMatrix.needsUpdate = true;
      carHeadInst.instanceMatrix.needsUpdate = true;
      carTailInst.instanceMatrix.needsUpdate = true;
    }

    if (pedBodyInst) {
      for (let i = 0; i < peds.length; i++) {
        const p = peds[i];
        const span = p.max - p.min;
        const posAlong = p.min + (((t * Math.abs(p.speed) + i * 13) % span) * (p.speed > 0 ? 1 : -1) + span) % span;
        let across = p.fixedCoord;
        for (const o of dodge[i]) {
          const near = 1 - Math.abs(posAlong - o.at) / 2.4;
          if (near > 0) across += o.side * Math.min(1, near * near * (3 - 2 * near) * 1.5);
        }
        const x = p.axis === 'x' ? posAlong : across;
        const z = p.axis === 'z' ? posAlong : across;
        const bob = Math.abs(Math.sin(t * 4.5 + p.phase)) * 0.05;
        dummy.position.set(x, (urban ? 0 : p.y) + bob * 0.5, z);
        dummy.rotation.set(0, (p.axis === 'x' ? Math.PI / 2 : 0) + (p.speed < 0 ? Math.PI : 0), Math.sin(t * 4.5 + p.phase) * 0.03);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pedBodyInst.setMatrixAt(i, dummy.matrix);
      }
      pedBodyInst.instanceMatrix.needsUpdate = true;
    }

    // M4: Hafenwellen, sanft schaukelnder Frachter (±0,5° / 6 s) & Leuchtturm-Strahl
    if (freighterGroup) {
      freighterGroup.rotation.z = Math.sin(t * ((Math.PI * 2) / 6.0)) * 0.0087;
      freighterGroup.rotation.x = Math.sin(t * 0.85) * 0.004;
    }
    if (riverReflectInst) {
      for (let i = 0; i < riverReflectStrips.length; i++) {
        const rs = riverReflectStrips[i];
        dummy.position.set(rs.x + Math.sin(t * 1.1 + rs.phase) * 0.4, rs.y, rs.z + Math.cos(t * 0.8 + rs.phase) * 0.8);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(rs.sx + Math.sin(t * 2.1 + rs.phase) * 0.35, 1, rs.sz);
        dummy.updateMatrix();
        riverReflectInst.setMatrixAt(i, dummy.matrix);
      }
      riverReflectInst.instanceMatrix.needsUpdate = true;
    }
    if (waveInst) {
      for (let i = 0; i < waveStrips.length; i++) {
        const w = waveStrips[i];
        const zOff = Math.sin(t * 0.9 + w.phase) * 3.5;
        dummy.position.set(w.x, w.y + Math.sin(t * 1.4 + w.phase) * 0.04, w.z + zOff);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(w.sx, 0.06, w.sz);
        dummy.updateMatrix();
        waveInst.setMatrixAt(i, dummy.matrix);
      }
      waveInst.instanceMatrix.needsUpdate = true;
    }
    if (lighthouseBeam) {
      lighthouseBeam.mesh.rotation.y = t * 0.65;
    }

    // M6: Kühlungs-Dampf über Kavernen-Kühltürmen
    if (steamInst) {
      for (let i = 0; i < steamColumns.length; i++) {
        const sc = steamColumns[i];
        for (let k = 0; k < 3; k++) {
          const p = ((t * 0.35 + sc.phase + k * 0.33) % 1 + 1) % 1;
          dummy.position.set(sc.x + Math.sin(t + k) * 0.4, sc.y + p * 8.5, sc.z);
          dummy.rotation.set(0, t * 0.2 + k, 0);
          dummy.scale.setScalar(sc.radius * (0.7 + p * 1.4));
          dummy.updateMatrix();
          steamInst.setMatrixAt(i * 3 + k, dummy.matrix);
        }
      }
      steamInst.instanceMatrix.needsUpdate = true;
    }

    // M7: Springbrunnen-Fontänen
    if (jetInst) {
      for (let i = 0; i < fountainJets.length; i++) {
        const fj = fountainJets[i];
        const h = 1.6 + Math.sin(t * 5.2 + fj.phase) * 0.45;
        dummy.position.set(fj.x, fj.y + h * 0.3, fj.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        jetInst.setMatrixAt(i, dummy.matrix);
      }
      jetInst.instanceMatrix.needsUpdate = true;
    }

    // M9: Güterzug & leichter Schneefall
    if (trainInst && trainRun) {
      const span = 220;
      const headX = -110 + ((t * trainRun.speed) % span);
      for (let i = 0; i < 6; i++) {
        dummy.position.set(headX - i * 10.5, 1.35, trainRun.zFixed);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(i === 0 ? 8.2 : 9.4, i === 0 ? 2.8 : 2.5, 2.3);
        dummy.updateMatrix();
        trainInst.setMatrixAt(i, dummy.matrix);
      }
      trainInst.instanceMatrix.needsUpdate = true;
    }
    if (snowSystem) {
      const posAttr = snowSystem.points.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = snowSystem.base[i] + Math.sin(t * 0.8 + i) * 0.8;
        arr[i + 1] = ((snowSystem.base[i + 1] - t * 1.45) % 14 + 14) % 14;
      }
      posAttr.needsUpdate = true;
    }

    // M10: Wehende Fahnen & Streifenwagen-Blaulicht
    if (flagInst) {
      for (let i = 0; i < flags.length; i++) {
        const fl = flags[i];
        dummy.position.set(fl.x, fl.y, fl.z);
        dummy.rotation.set(0, Math.sin(t * 3.1 + fl.phase) * 0.22, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        flagInst.setMatrixAt(i, dummy.matrix);
      }
      flagInst.instanceMatrix.needsUpdate = true;
    }
    if (policeLightInst && mid === 'm10-reserve') {
      const flashCol = new THREE.Color(Math.sin(t * 9.0) > 0 ? 0x38bdf8 : 0xef4444);
      for (let i = 0; i < policeLightInst.count; i++) policeLightInst.setColorAt(i, flashCol);
      if (policeLightInst.instanceColor) policeLightInst.instanceColor.needsUpdate = true;
    }
  };

  update(0, 0);

  const setLowDetail = (low: boolean) => {
    lowDetail = low;
    const show = !low;
    for (const obj of [
      rainMesh,
      carBodyInst,
      carCabInst,
      carHeadInst,
      carTailInst,
      pedBodyInst,
      beaconInst,
      riverReflectInst,
      waveInst,
      steamInst,
      jetInst,
      snowSystem?.points ?? null,
      flagInst,
      trainInst,
      headlampSweep?.mesh ?? null,
    ]) {
      if (obj) obj.visible = show;
    }
    for (const c of cloudSprites) c.mesh.visible = show;
  };

  return {
    group,
    update,
    setLowDetail,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
