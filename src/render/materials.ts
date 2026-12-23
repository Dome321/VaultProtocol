import * as THREE from 'three';
import type { Block } from '../core/mission';

/**
 * Prozedurale Canvas-Texturen & gecachte PBR-Materialien (keine fremden Assets).
 * Klar getrennte Rauheits-/Metallness-Kontraste (mattes Holz/Papier/Stoff vs. gebürstetes Metall/Glas),
 * fein abgestufte Farbpalette ohne eintöniges #808080-Grau und gezieltes polygonOffset für Bodenbeläge.
 */

export type MaterialVariant =
  | 'floor-terrazzo'
  | 'floor-tiles'
  | 'floor-carpet'
  | 'floor-carpet-casino'
  | 'floor-carpet-plum'
  | 'floor-concrete'
  | 'floor-checker'
  | 'floor-security'
  | 'floor-marble'
  | 'floor-asphalt'
  | 'floor-shop'
  | 'wall-plaster'
  | 'wall-vault'
  | 'wall-yard'
  | 'wall-office'
  | 'wall-woodpanels'
  | 'wall-limestone'
  | 'wall-gallery'
  | 'wall-glass-blocks'
  | 'wall-tech'
  | 'wall-concrete'
  | 'wall-casino'
  | 'wall-shop'
  | 'wall-market'
  | 'wall-jewel'
  | 'wall-pawn'
  | 'wall-volt'
  | 'wall-post'
  | 'wall-bank'
  | 'wall-depot'
  | 'wall-hotel'
  | 'door-wood'
  | 'door-security'
  | 'vault-steel'
  | 'prop-wood'
  | 'prop-wood-dark'
  | 'prop-marble'
  | 'prop-fabric'
  | 'prop-metal'
  | 'prop-cabinet'
  | 'ceiling';

const materialCache = new Map<string, THREE.MeshStandardMaterial>();
const textureCache = new Map<string, THREE.CanvasTexture>();
const polishedFloorMaterials = new Set<THREE.MeshStandardMaterial>();
let cachedEnvMap: THREE.Texture | null = null;
let maxTextureAnisotropy = 8;

export function setTextureMaxAnisotropy(hwMax: number): void {
  const next = Math.max(1, Math.min(8, Math.floor(hwMax || 8)));
  if (next === maxTextureAnisotropy) return;
  maxTextureAnisotropy = next;
  for (const tex of textureCache.values()) {
    tex.anisotropy = maxTextureAnisotropy;
    tex.needsUpdate = true;
  }
}

export function configureTexture(tex: THREE.CanvasTexture, isColor = true): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxTextureAnisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

export function applyBakedFloorEnvMap(envMap: THREE.Texture): void {
  for (const mat of polishedFloorMaterials) {
    mat.envMap = envMap;
    mat.envMapIntensity = 0.35;
    mat.needsUpdate = true;
  }
}

/**
 * Erzeugt einmalig eine dezente prozedurale Nacht-/Innenraum-Umgebungskarte via PMREMGenerator.
 * Gibt Tresorstahl, Gold, Messing, Marmor, Glas und der First-Person-Pistole glaubwürdige PBR-Reflexionen!
 */
export function createProceduralEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  if (cachedEnvMap) return cachedEnvMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1e2c42);

  // Warme Decken-Lichtbänder (spiegeln sich edel auf poliertem Marmor, Terrazzo & Stahl)
  const warmMat = new THREE.MeshBasicMaterial({ color: 0xffe8c2 });
  for (const x of [-6, 0, 6]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 12), warmMat);
    strip.position.set(x, 7, 0);
    strip.rotation.x = Math.PI / 2;
    envScene.add(strip);
  }
  // Kühle Nacht-/Fenster-Akzente rundum (verhindert schwarze Metall-Zonen aus jedem Winkel)
  const coolMat = new THREE.MeshBasicMaterial({ color: 0x6ea6dc });
  const winL = new THREE.Mesh(new THREE.PlaneGeometry(12, 5), coolMat);
  winL.position.set(-10, 2, 0);
  winL.rotation.y = Math.PI / 2;
  const winR = new THREE.Mesh(new THREE.PlaneGeometry(12, 5), new THREE.MeshBasicMaterial({ color: 0x4c7cb0 }));
  winR.position.set(10, 2, 0);
  winR.rotation.y = -Math.PI / 2;
  const wallF = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), new THREE.MeshBasicMaterial({ color: 0x3b5274 }));
  wallF.position.set(0, 2, -10);
  const wallB = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), new THREE.MeshBasicMaterial({ color: 0x465d80 }));
  wallB.position.set(0, 2, 10);
  wallB.rotation.y = Math.PI;
  // Warmer Boden-Bounce
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: 0x2c3648 }),
  );
  floorBounce.position.set(0, -6, 0);
  floorBounce.rotation.x = -Math.PI / 2;
  envScene.add(winL, winR, wallF, wallB, floorBounce);

  const rt = pmrem.fromScene(envScene, 0.045);
  cachedEnvMap = rt.texture;
  pmrem.dispose();
  return cachedEnvMap;
}

/**
 * Leitet aus einer gezeichneten Farb-Canvas automatisch gecachte Bump- und Roughness-Karten ab
 * (echte PBR-Mikrostruktur für Fugen, Maserung, Ziegel, gebürsteten Stahl und Pfützen!).
 */
interface PbrMapSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function derivePbrMaps(
  key: string,
  sourceCanvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  roughMin: number,
  roughMax: number,
  invertRough = false,
): PbrMapSet {
  const mkClone = (base: THREE.CanvasTexture, suffix: string): THREE.CanvasTexture => {
    const fullKey = `${key}:${suffix}:${repeatX.toFixed(2)}x${repeatY.toFixed(2)}`;
    const c = textureCache.get(fullKey);
    if (c) return c;
    if (repeatX === 1 && repeatY === 1) return base;
    const cl = base.clone();
    configureTexture(cl, suffix === 'diff');
    cl.repeat.set(repeatX, repeatY);
    cl.needsUpdate = true;
    textureCache.set(fullKey, cl);
    return cl;
  };

  let bumpBase = textureCache.get(`${key}:bump`);
  let roughBase = textureCache.get(`${key}:rough`);
  if (!bumpBase || !roughBase) {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    const srcData = sourceCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;

    const [bumpCanvas, bCtx] = createCanvas(w, h);
    const bImg = bCtx.createImageData(w, h);
    const [roughCanvas, rCtx] = createCanvas(w, h);
    const rImg = rCtx.createImageData(w, h);

    for (let i = 0; i < srcData.length; i += 4) {
      const lum = (srcData[i] * 0.299 + srcData[i + 1] * 0.587 + srcData[i + 2] * 0.114) / 255;
      // Bump: leichte Kontrastspreizung für plastische Fugen & Strukturen
      const bVal = Math.max(0, Math.min(255, Math.round((0.5 + (lum - 0.5) * 1.45) * 255)));
      bImg.data[i] = bVal;
      bImg.data[i + 1] = bVal;
      bImg.data[i + 2] = bVal;
      bImg.data[i + 3] = 255;

      // Roughness: hellere/glattere Bereiche weniger rau (oder invertiert für Asphalt-Pfützen)
      const t = invertRough ? lum : 1 - lum;
      const rVal = Math.max(0, Math.min(255, Math.round((roughMin + t * (roughMax - roughMin)) * 255)));
      rImg.data[i] = rVal;
      rImg.data[i + 1] = rVal;
      rImg.data[i + 2] = rVal;
      rImg.data[i + 3] = 255;
    }
    bCtx.putImageData(bImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    bumpBase = configureTexture(new THREE.CanvasTexture(bumpCanvas), false);
    textureCache.set(`${key}:bump`, bumpBase);

    roughBase = configureTexture(new THREE.CanvasTexture(roughCanvas), false);
    textureCache.set(`${key}:rough`, roughBase);
  }

  const diffBase = textureCache.get(key)!;
  return {
    map: mkClone(diffBase, 'diff'),
    bumpMap: mkClone(bumpBase, 'bump'),
    roughnessMap: mkClone(roughBase, 'rough'),
  };
}

function deriveNormalMap(
  key: string,
  sourceCanvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  strength = 1.6,
): THREE.CanvasTexture {
  const fullKey = `${key}:norm:${repeatX.toFixed(2)}x${repeatY.toFixed(2)}`;
  const cached = textureCache.get(fullKey);
  if (cached) return cached;

  let normBase = textureCache.get(`${key}:norm`);
  if (!normBase) {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    const src = sourceCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
    const [nc, nCtx] = createCanvas(w, h);
    const out = nCtx.createImageData(w, h);
    const lum = (x: number, y: number): number => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      const idx = (wy * w + wx) * 4;
      return (src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114) / 255;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (lum(x + 1, y) - lum(x - 1, y)) * strength;
        const dy = (lum(x, y + 1) - lum(x, y - 1)) * strength;
        const nz = 1;
        const inv = 1 / Math.hypot(dx, dy, nz);
        const i = (y * w + x) * 4;
        out.data[i] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
        out.data[i + 1] = Math.round(((dy * inv) * 0.5 + 0.5) * 255);
        out.data[i + 2] = Math.round(((nz * inv) * 0.5 + 0.5) * 255);
        out.data[i + 3] = 255;
      }
    }
    nCtx.putImageData(out, 0, 0);
    normBase = configureTexture(new THREE.CanvasTexture(nc), false);
    textureCache.set(`${key}:norm`, normBase);
  }
  if (repeatX === 1 && repeatY === 1) return normBase;
  const cl = normBase.clone();
  configureTexture(cl, false);
  cl.repeat.set(repeatX, repeatY);
  cl.needsUpdate = true;
  textureCache.set(fullKey, cl);
  return cl;
}

function makeWallPbr(
  key: string,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX: number,
  repeatY: number,
  roughMin: number,
  roughMax: number,
  normalStrength = 1.65,
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const pbr = makePbrTexture(key, draw, repeatX, repeatY, roughMin, roughMax);
  const base = textureCache.get(key)!;
  const normalMap = deriveNormalMap(key, base.image as HTMLCanvasElement, repeatX, repeatY, normalStrength);
  return { map: pbr.map, normalMap, roughnessMap: pbr.roughnessMap };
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

function createCanvas(w = 256, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function makeTexture(
  key: string,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX = 1,
  repeatY = 1,
  size = 512,
): THREE.CanvasTexture {
  const fullKey = `${key}:${repeatX.toFixed(2)}x${repeatY.toFixed(2)}`;
  const cached = textureCache.get(fullKey);
  if (cached) return cached;

  let base = textureCache.get(key);
  if (!base) {
    const [canvas, ctx] = createCanvas(size);
    draw(ctx, size);
    base = configureTexture(new THREE.CanvasTexture(canvas), true);
    textureCache.set(key, base);
  }

  if (repeatX === 1 && repeatY === 1) return base;
  const cloned = base.clone();
  configureTexture(cloned, true);
  cloned.repeat.set(repeatX, repeatY);
  cloned.needsUpdate = true;
  textureCache.set(fullKey, cloned);
  return cloned;
}

function makePbrTexture(
  key: string,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX: number,
  repeatY: number,
  roughMin: number,
  roughMax: number,
  invertRough = false,
  size = 512,
): PbrMapSet {
  // Stellt sicher, dass die Basis-Farbtextur existiert
  makeTexture(key, draw, 1, 1, size);
  const base = textureCache.get(key)!;
  return derivePbrMaps(key, base.image as HTMLCanvasElement, repeatX, repeatY, roughMin, roughMax, invertRough);
}

// ── Prozedurale Textur-Zeichner ──────────────────────────────────────────────

/** Periodisches 2D-Perlin/Value-Rauschen für nahtlose großflächige Beton-/Asphalt-Textur. */
function makePeriodicNoiseGrid(freq: number, seed: number): Float32Array {
  const rnd = mulberry32(seed);
  const g = new Float32Array(freq * freq);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  return g;
}

function samplePeriodicNoise(grid: Float32Array, freq: number, u: number, v: number): number {
  const x = ((u * freq) % freq + freq) % freq;
  const y = ((v * freq) % freq + freq) % freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = (x0 + 1) % freq;
  const y1 = (y0 + 1) % freq;
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = grid[y0 * freq + x0];
  const n10 = grid[y0 * freq + x1];
  const n01 = grid[y1 * freq + x0];
  const n11 = grid[y1 * freq + x1];
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/**
 * Terrazzo (2 m × 2 m auf 1024 px): Grund #3b4250, Körner 3–8 mm in Weltgröße,
 * nur ±6–8 % Helligkeit in Grau, Ocker und Schiefer – keine reinweißen Punkte (A48).
 */
function drawTerrazzo(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(101);
  // Grund #5a6373 = rgb(90, 99, 115) – im Schatten bis 6 m gut lesbar (Abnahme #68)
  ctx.fillStyle = '#5a6373';
  ctx.fillRect(0, 0, s, s);

  // 2×2 Platten à 1,2 m × 1,2 m (Textur = 2,4 m × 2,4 m) mit dezenter Platten-Nuance (±2 %)
  const half = s / 2;
  const slabShades = ['#5b6474', '#586170', '#5c6576', '#57606f'];
  for (let gy = 0; gy < 2; gy++) {
    for (let gx = 0; gx < 2; gx++) {
      ctx.fillStyle = slabShades[gy * 2 + gx];
      ctx.fillRect(gx * half + 2, gy * half + 2, half - 4, half - 4);
    }
  }

  // 1024 px = 2400 mm → 1 mm = 0.427 px → Körner 3–8 mm = 1.3..3.4 px
  const pxPerMm = s / 2400;
  // 3 Farbtöne (Grau, Ocker, Schiefer), nur ±6–8 % Helligkeit um #5a6373 – keine reinweißen Punkte
  const chips = [
    '#626c7d', // helleres Grau (+7 %)
    '#515968', // dunkleres Grau (-7 %)
    '#61666c', // gedämpftes Ocker-Grau (+6 %)
    '#53555b', // dunkles Ocker-Schiefer (-6 %)
    '#59667a', // Schieferblau (+6 %)
    '#4f5a6d', // dunkler Schiefer (-7 %)
  ];
  const drawChip = (cx: number, cy: number, w: number, h: number, angle: number, col: string) => {
    ctx.fillStyle = col;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  };

  for (let i = 0; i < 1650; i++) {
    const col = chips[Math.floor(rnd() * chips.length)];
    const x = rnd() * s;
    const y = rnd() * s;
    const w = (3.0 + rnd() * 5.0) * pxPerMm;
    const h = (2.6 + rnd() * 4.4) * pxPerMm;
    const angle = rnd() * Math.PI;
    drawChip(x, y, w, h, angle, col);
    // Nahtlose Kachelung über Kanten
    if (x < 6) drawChip(x + s, y, w, h, angle, col);
    if (x > s - 6) drawChip(x - s, y, w, h, angle, col);
    if (y < 6) drawChip(x, y + s, w, h, angle, col);
    if (y > s - 6) drawChip(x, y - s, w, h, angle, col);
  }

  // Klare 1,2-m-Plattenfugen (alle 512 px), im Schatten bis 6 m erkennbar
  ctx.fillStyle = '#383f4b';
  ctx.fillRect(0, 0, s, 3);
  ctx.fillRect(0, half - 1, s, 3);
  ctx.fillRect(0, 0, 3, s);
  ctx.fillRect(half - 1, 0, 3, s);
  ctx.fillStyle = 'rgba(130, 145, 168, 0.14)';
  ctx.fillRect(3, 3, s - 3, 2);
  ctx.fillRect(3, half + 2, s - 3, 2);
}

/**
 * Fliesen (2,4 m × 2,4 m): 60×60 cm (4×4) oder 30×30 cm (8×8),
 * Fuge 4 mm #22262d, je Fliese ±3 % Helligkeit zufällig (A48).
 */
function drawTiles(
  ctx: CanvasRenderingContext2D,
  s: number,
  gridCount: number,
  baseRgb: [number, number, number],
  seed: number,
): void {
  const rnd = mulberry32(seed);
  ctx.fillStyle = '#22262d'; // 4-mm-Fuge
  ctx.fillRect(0, 0, s, s);
  const step = s / gridCount;
  const groutPx = Math.max(1.5, Math.round((4 / 2400) * s));
  for (let gy = 0; gy < gridCount; gy++) {
    for (let gx = 0; gx < gridCount; gx++) {
      const factor = 0.97 + rnd() * 0.06; // ±3 %
      const r = Math.min(255, Math.round(baseRgb[0] * factor));
      const g = Math.min(255, Math.round(baseRgb[1] * factor));
      const b = Math.min(255, Math.round(baseRgb[2] * factor));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(gx * step + groutPx * 0.5, gy * step + groutPx * 0.5, step - groutPx, step - groutPx);
    }
  }
}

/**
 * Teppich (2 m × 2 m): Rauten-/Streifenmuster in Missionsfarbe, sehr niedriger Kontrast, Rauheit 1,0 (A48).
 */
function drawCarpetPattern(
  ctx: CanvasRenderingContext2D,
  s: number,
  baseHex: string,
  stripeRgba: string,
  diamondRgba: string,
): void {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);

  // Sehr dezentes Streifen-Gewebe (kein Pixelrauschen)
  const band = s / 8;
  ctx.fillStyle = stripeRgba;
  for (let x = 0; x < s; x += band) {
    ctx.fillRect(x, 0, band * 0.35, s);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.03)';
  for (let y = 0; y < s; y += 6) {
    ctx.fillRect(0, y, s, 2);
  }

  // Subtiles Rautenmuster über 2×2 Wiederholungen
  const cell = s / 2;
  ctx.strokeStyle = diamondRgba;
  ctx.lineWidth = 2;
  for (let gy = 0; gy < 2; gy++) {
    for (let gx = 0; gx < 2; gx++) {
      const ox = gx * cell;
      const oy = gy * cell;
      ctx.beginPath();
      ctx.moveTo(ox + cell * 0.5, oy + 6);
      ctx.lineTo(ox + cell - 6, oy + cell * 0.5);
      ctx.lineTo(ox + cell * 0.5, oy + cell - 6);
      ctx.lineTo(ox + 6, oy + cell * 0.5);
      ctx.closePath();
      ctx.stroke();
    }
  }
}

/**
 * Beton (4 m × 4 m auf 1024 px): großflächige Perlin-Flecken (1–3 m), Dehnfugen alle 4 m (A48).
 */
function drawConcrete(ctx: CanvasRenderingContext2D, s: number): void {
  const g1 = makePeriodicNoiseGrid(2, 303); // ~2 m Flecken
  const g2 = makePeriodicNoiseGrid(4, 307); // ~1 m Flecken
  const g3 = makePeriodicNoiseGrid(8, 311); // ~0.5 m Substruktur
  const img = ctx.createImageData(s, s);
  const d = img.data;
  for (let y = 0; y < s; y++) {
    const v = y / s;
    for (let x = 0; x < s; x++) {
      const u = x / s;
      const n =
        samplePeriodicNoise(g1, 2, u, v) * 0.55 +
        samplePeriodicNoise(g2, 4, u, v) * 0.30 +
        samplePeriodicNoise(g3, 8, u, v) * 0.15;
      // Basis #484e57 (72, 78, 87) mit weichen ±10 % Wolken
      const delta = (n - 0.5) * 18;
      const idx = (y * s + x) * 4;
      d[idx] = Math.max(0, Math.min(255, Math.round(72 + delta)));
      d[idx + 1] = Math.max(0, Math.min(255, Math.round(78 + delta)));
      d[idx + 2] = Math.max(0, Math.min(255, Math.round(87 + delta)));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Dehnfuge alle 4 m (Kachelrand)
  ctx.strokeStyle = '#272c33';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, s - 4, s - 4);
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(5.5, 5.5, s - 11, s - 11);
}

/**
 * Metallriffelblech (1,6 m × 1,6 m): Rauten-Trittprofil für Normal-Map (A48).
 */
function drawCheckerPlate(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.fillStyle = '#323946';
  ctx.fillRect(0, 0, s, s);
  const cols = 16;
  const step = s / cols;
  for (let gy = 0; gy < cols; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const cx = (gx + 0.5) * step;
      const cy = (gy + 0.5) * step;
      const rot = (gx + gy) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = '#485263';
      ctx.beginPath();
      ctx.ellipse(0, 0, step * 0.34, step * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawMarbleFloor(ctx: CanvasRenderingContext2D, s: number): void {
  const g1 = makePeriodicNoiseGrid(3, 509);
  const g2 = makePeriodicNoiseGrid(6, 521);
  const img = ctx.createImageData(s, s);
  const d = img.data;
  for (let y = 0; y < s; y++) {
    const v = y / s;
    for (let x = 0; x < s; x++) {
      const u = x / s;
      const warp = samplePeriodicNoise(g1, 3, u, v) * 0.35 + samplePeriodicNoise(g2, 6, u, v) * 0.15;
      const vein = Math.pow(1 - Math.abs(Math.sin((u + v * 0.8 + warp) * Math.PI * 2)), 6);
      const base = 78 + (warp - 0.25) * 18 + vein * 15;
      const idx = (y * s + x) * 4;
      d[idx] = Math.max(0, Math.min(255, Math.round(base * 0.90)));
      d[idx + 1] = Math.max(0, Math.min(255, Math.round(base * 1.0)));
      d[idx + 2] = Math.max(0, Math.min(255, Math.round(base * 1.16)));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const half = s / 2;
  ctx.fillStyle = '#333a47';
  ctx.fillRect(0, 0, s, 3);
  ctx.fillRect(0, half - 1, s, 3);
  ctx.fillRect(0, 0, 3, s);
  ctx.fillRect(half - 1, 0, 3, s);
}

function drawAsphalt(ctx: CanvasRenderingContext2D, s: number): void {
  const g1 = makePeriodicNoiseGrid(3, 319);
  const g2 = makePeriodicNoiseGrid(7, 331);
  const img = ctx.createImageData(s, s);
  const d = img.data;
  for (let y = 0; y < s; y++) {
    const v = y / s;
    for (let x = 0; x < s; x++) {
      const u = x / s;
      const n = samplePeriodicNoise(g1, 3, u, v) * 0.65 + samplePeriodicNoise(g2, 7, u, v) * 0.35;
      const shade = 31 + n * 16; // glatter Asphalt ohne Sternen-Sprenkel
      const idx = (y * s + x) * 4;
      d[idx] = Math.round(shade);
      d[idx + 1] = Math.round(shade + 2);
      d[idx + 2] = Math.round(shade + 6);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Dezente feuchte Pfützenflecken (invertierte Roughness spiegelt Laternen)
  const rnd = mulberry32(323);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = 'rgba(14, 20, 30, 0.24)';
    ctx.beginPath();
    ctx.ellipse(rnd() * s, rnd() * s, 18 + rnd() * 26, 10 + rnd() * 16, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSecurityFloor(ctx: CanvasRenderingContext2D, s: number): void {
  drawTiles(ctx, s, 8, [45, 52, 65], 441);
}

function drawYardWall(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(417);
  ctx.fillStyle = '#474e59';
  ctx.fillRect(0, 0, s, s);

  const rows = 8;
  const cols = 4;
  const rh = s / rows;
  const cw = s / cols;
  const brickTones = ['#7a3b2e', '#6d3528', '#854234', '#613025', '#763b2d'];
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      ctx.fillStyle = brickTones[Math.floor(rnd() * brickTones.length)];
      ctx.fillRect(colX(c, cw, offset) + 2, r * rh + 2, cw - 4, rh - 4);
      ctx.fillStyle = 'rgba(255,215,190,0.08)';
      ctx.fillRect(colX(c, cw, offset) + 2, r * rh + 2, cw - 4, 2);
    }
  }
  function colX(col: number, w: number, off: number): number {
    return col * w + off;
  }
  const grad = ctx.createLinearGradient(0, s * 0.72, 0, s);
  grad.addColorStop(0, 'rgba(12, 16, 22, 0)');
  grad.addColorStop(1, 'rgba(12, 16, 22, 0.52)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, s * 0.72, s, s * 0.28);
}

function drawPlasterWall(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(404);
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0, '#7d8692');
  grad.addColorStop(0.76, '#8e97a3');
  grad.addColorStop(0.85, '#747d89');
  grad.addColorStop(1, '#747d89');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Mineralputz-Mikrostruktur + senkrechte Spachtelspuren (nie einfarbig glatt)
  for (let i = 0; i < 3800; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.065)' : 'rgba(18,24,32,0.08)';
    ctx.fillRect(rnd() * s, rnd() * (s * 0.88), 1.5 + rnd() * 2.5, 1.5 + rnd() * 2.5);
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(20,26,34,0.04)';
    ctx.fillRect(rnd() * s, rnd() * (s * 0.82), 12 + rnd() * 26, 2 + rnd() * 4);
  }

  ctx.fillStyle = '#68707c';
  ctx.fillRect(0, Math.floor(s * 0.62), s, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, Math.floor(s * 0.62), s, 1);

  ctx.fillStyle = '#5e6570';
  ctx.fillRect(0, 0, s, 10);

  // Sockelleiste
  const baseTop = Math.floor(s * 0.88);
  ctx.fillStyle = '#2d333d';
  ctx.fillRect(0, baseTop, s, s - baseTop);
  ctx.fillStyle = '#464e5c';
  ctx.fillRect(0, baseTop, s, 4);
  ctx.fillStyle = '#1c2028';
  ctx.fillRect(0, s - 4, s, 4);
}

/** Ladenwand: heller Putz, farbige Brüstung mit Streifen, dunkler Sockel. */
function drawShopWall(upper: string, lower: string, stripe: string) {
  return (ctx: CanvasRenderingContext2D, s: number): void => {
    const rnd = mulberry32(577);
    ctx.fillStyle = upper;
    ctx.fillRect(0, 0, s, s);
    const top = Math.floor(s * 0.66);
    ctx.fillStyle = lower;
    ctx.fillRect(0, top, s, s - top);
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,252,244,0.05)' : 'rgba(30,26,22,0.04)';
      ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
    }
    // Senkrechte Stöße der Wandplatten, unten doppelt so eng
    ctx.fillStyle = 'rgba(40,36,32,0.2)';
    for (let i = 0; i < 2; i++) ctx.fillRect((i * s) / 2, 0, 2, top);
    for (let i = 0; i < 4; i++) ctx.fillRect((i * s) / 4, top, 2, s - top);
    ctx.fillStyle = stripe;
    ctx.fillRect(0, top - Math.floor(s * 0.035), s, Math.floor(s * 0.035));
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, top, s, 3);
    ctx.fillStyle = '#2b2a2a';
    ctx.fillRect(0, Math.floor(s * 0.955), s, s);
  };
}

const SHOP_WALLS = {
  'wall-shop': drawShopWall('#cfcbc0', '#8d9698', '#b23a2c'),
  'wall-market': drawShopWall('#d2d1c4', '#5f8a68', '#e0b23c'),
  'wall-jewel': drawShopWall('#8b7f86', '#3c2733', '#c8a55a'),
  'wall-pawn': drawShopWall('#a89a7e', '#4a3a2a', '#b98a35'),
  'wall-volt': drawShopWall('#c3c9cf', '#3a4a60', '#2f8fc4'),
  'wall-post': drawShopWall('#cdc7b2', '#7a5a1e', '#d9a520'),
  'wall-bank': drawShopWall('#c2c5bd', '#38544a', '#b89a52'),
  'wall-depot': drawShopWall('#a9adad', '#4c555b', '#d9a441'),
  'wall-hotel': drawShopWall('#c9b592', '#4e2430', '#c8a55a'),
} as const;
const SHOP_LOOK: Record<string, keyof typeof SHOP_WALLS> = { 's01-tankstelle': 'wall-shop', 's02-supermarkt': 'wall-market', 's03-juwelier': 'wall-jewel', 's04-pfandhaus': 'wall-pawn', 's05-elektromarkt': 'wall-volt', 's06-postamt': 'wall-post', 's07-stadtbank': 'wall-bank', 's08-depot': 'wall-depot', 's09-hotel': 'wall-hotel' };

function drawOfficeWall(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(419);
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0, '#787f8a');
  grad.addColorStop(0.68, '#878e98');
  grad.addColorStop(1, '#6c737d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Feine Akustik-Leinenstruktur + vertikale Panel-Fugen
  for (let y = 0; y < s * 0.88; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(18,22,28,0.045)';
    ctx.fillRect(0, y, s, 1);
  }
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,248,236,0.045)' : 'rgba(20,24,30,0.06)';
    ctx.fillRect(rnd() * s, rnd() * (s * 0.88), 2, 2);
  }
  const half = s / 2;
  ctx.fillStyle = 'rgba(24,28,36,0.22)';
  ctx.fillRect(0, 0, 2, s * 0.88);
  ctx.fillRect(half, 0, 2, s * 0.88);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(2, 0, 1, s * 0.88);
  ctx.fillRect(half + 2, 0, 1, s * 0.88);

  // Warme Brüstungsleiste + dunkler Holzsockel
  ctx.fillStyle = '#4f3b2c';
  ctx.fillRect(0, Math.floor(s * 0.64), s, 7);
  const baseTop = Math.floor(s * 0.88);
  ctx.fillStyle = '#2d231c';
  ctx.fillRect(0, baseTop, s, s - baseTop);
}

function drawTechWall(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(433);
  ctx.fillStyle = '#435062';
  ctx.fillRect(0, 0, s, s);
  const cols = 4;
  const cw = s / cols;
  for (let c = 0; c < cols; c++) {
    const shade = 68 + (c % 2) * 7;
    ctx.fillStyle = `rgb(${shade}, ${shade + 9}, ${shade + 20})`;
    ctx.fillRect(c * cw + 2, 4, cw - 4, s * 0.86);
    ctx.fillStyle = 'rgba(255,255,255,0.11)';
    ctx.fillRect(c * cw + 2, 4, 2, s * 0.86);
  }
  for (let y = 18; y < s * 0.82; y += 16) {
    ctx.fillStyle = 'rgba(20,28,38,0.22)';
    ctx.fillRect(6, y, s - 12, 2);
  }
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(200,220,245,0.055)' : 'rgba(18,24,32,0.07)';
    ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
  }
  ctx.fillStyle = '#2d3644';
  ctx.fillRect(0, Math.floor(s * 0.88), s, Math.ceil(s * 0.12));
  ctx.fillStyle = '#5a6b80';
  ctx.fillRect(0, Math.floor(s * 0.88), s, 3);
}

function drawConcreteWall(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(449);
  ctx.fillStyle = '#545d6b';
  ctx.fillRect(0, 0, s, s);
  const rows = 3;
  const rh = (s * 0.88) / rows;
  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = r % 2 === 0 ? '#5a6472' : '#505966';
    ctx.fillRect(0, r * rh, s, rh - 2);
    ctx.fillStyle = '#363e4a';
    ctx.fillRect(0, (r + 1) * rh - 2, s, 2);
    for (const tx of [s * 0.25, s * 0.75]) {
      ctx.fillStyle = '#2d343e';
      ctx.beginPath();
      ctx.arc(tx, r * rh + rh * 0.5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(tx - 1, r * rh + rh * 0.5 - 1, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(20,24,32,0.08)';
    ctx.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 3, 2 + rnd() * 3);
  }
  ctx.fillStyle = '#363d48';
  ctx.fillRect(0, Math.floor(s * 0.88), s, Math.ceil(s * 0.12));
}

function drawWoodPanelsWall(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(477);
  ctx.fillStyle = '#764f33';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 3) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,228,196,0.07)' : 'rgba(24,14,8,0.06)';
    ctx.fillRect(0, y, s, 1);
  }
  const cols = 2;
  const cw = s / cols;
  for (let c = 0; c < cols; c++) {
    const x0 = c * cw + 18;
    const pw = cw - 36;
    for (const [py, ph] of [[24, s * 0.52], [s * 0.64, s * 0.22]] as const) {
      ctx.fillStyle = '#4e311d';
      ctx.fillRect(x0 - 4, py - 4, pw + 8, ph + 8);
      ctx.fillStyle = '#875d3c';
      ctx.fillRect(x0, py, pw, ph);
      ctx.fillStyle = 'rgba(255,228,196,0.2)';
      ctx.fillRect(x0, py, pw, 3);
      ctx.fillRect(x0, py, 3, ph);
    }
  }
  ctx.fillStyle = '#52341e';
  ctx.fillRect(0, Math.floor(s * 0.59), s, 10);
  ctx.fillRect(0, Math.floor(s * 0.9), s, Math.ceil(s * 0.1));
}

function drawLimestoneWall(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(488);
  ctx.fillStyle = '#64625c';
  ctx.fillRect(0, 0, s, s);
  const rows = 4;
  const rh = s / rows;
  const tones = ['#948f82', '#8c877a', '#9c978a', '#858074'];
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : s * 0.25;
    for (let c = -1; c < 3; c++) {
      const bx = c * (s * 0.5) + off;
      const bw = s * 0.5 - 4;
      ctx.fillStyle = tones[Math.abs(r * 5 + c * 3) % tones.length];
      ctx.fillRect(bx + 2, r * rh + 2, bw, rh - 4);
      ctx.fillStyle = 'rgba(255,250,235,0.12)';
      ctx.fillRect(bx + 2, r * rh + 2, bw, 3);
    }
  }
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,250,235,0.05)' : 'rgba(20,20,18,0.06)';
    ctx.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 2, 2 + rnd() * 2);
  }
}

function drawGalleryWall(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(499);
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0, '#cfd6df');
  grad.addColorStop(0.5, '#dde3ec');
  grad.addColorStop(1, '#c5cdd8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(40,50,65,0.035)';
    ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
  }
  ctx.fillStyle = '#2a323e';
  ctx.fillRect(0, 0, s, 8);
  ctx.fillRect(0, s - 16, s, 16);
  ctx.fillRect(s / 2 - 2, 0, 4, s);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(s / 2 + 2, 0, 2, s);
}

function drawGlassBlocksWall(ctx: CanvasRenderingContext2D, s: number): void {
  const cols = 4;
  const cell = s / cols;
  ctx.fillStyle = '#485258';
  ctx.fillRect(0, 0, s, s);
  for (let r = 0; r < cols; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cell + 5;
      const y = r * cell + 5;
      const w = cell - 10;
      const h = cell - 10;
      // Gedämpftes, entsättigtes Grau-Grün ohne grelles Eigenleuchten (#76 #1)
      const grad = ctx.createRadialGradient(x + w * 0.5, y + h * 0.5, 4, x + w * 0.5, y + h * 0.5, w * 0.65);
      grad.addColorStop(0, '#788682');
      grad.addColorStop(0.65, '#64726e');
      grad.addColorStop(1, '#4c5754');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(215,228,224,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    }
  }
}

function drawCasinoWall(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(461);
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0, '#542d3b');
  grad.addColorStop(0.68, '#663848');
  grad.addColorStop(1, '#42242e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(218, 180, 96, 0.2)';
  ctx.lineWidth = 2;
  const step = 32;
  for (let y = 0; y < s * 0.7; y += step) {
    for (let x = 0; x < s; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + step / 2, y + 4);
      ctx.lineTo(x + step - 4, y + step / 2);
      ctx.lineTo(x + step / 2, y + step - 4);
      ctx.lineTo(x + 4, y + step / 2);
      ctx.closePath();
      ctx.stroke();
    }
  }
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,200,190,0.04)' : 'rgba(18,10,14,0.06)';
    ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
  }
  ctx.fillStyle = '#a88438';
  ctx.fillRect(0, Math.floor(s * 0.68), s, 6);
  ctx.fillStyle = '#341e26';
  ctx.fillRect(0, Math.floor(s * 0.88), s, Math.ceil(s * 0.12));
}

function drawVaultWall(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(505);
  ctx.fillStyle = '#535e6f';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#38414e';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, s / 2 - 4, s - 4);
  ctx.strokeRect(s / 2 + 2, 2, s / 2 - 4, s - 4);
  ctx.fillStyle = '#778396';
  for (const x of [12, s / 2 - 12, s / 2 + 12, s - 12]) {
    for (const y of [16, s / 2, s - 28]) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(rnd() * s, rnd() * s, 3, 3);
  }
  ctx.fillStyle = '#343c48';
  ctx.fillRect(0, Math.floor(s * 0.88), s, Math.ceil(s * 0.12));
}

function drawWood(ctx: CanvasRenderingContext2D, s: number, baseHex: string, darkHex: string, seed: number): void {
  const rnd = mulberry32(seed);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y += 2) {
    ctx.fillStyle = darkHex;
    ctx.globalAlpha = 0.06 + rnd() * 0.12;
    ctx.fillRect(0, y, s, 1 + rnd() * 2);
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = darkHex;
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    const y0 = rnd() * s;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(s * 0.33, y0 + (rnd() - 0.5) * 16, s * 0.66, y0 + (rnd() - 0.5) * 16, s, y0);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawWoodDoor(ctx: CanvasRenderingContext2D, s: number): void {
  drawWood(ctx, s, '#764e2f', '#412816', 606);
  ctx.strokeStyle = '#382112';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, s - 10, s - 10);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#4c2f1a';
  ctx.strokeRect(32, 26, s - 64, s * 0.36);
  ctx.strokeRect(32, s * 0.48, s - 64, s * 0.42);
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(s - 42, s * 0.52, 22, 7);
  ctx.beginPath();
  ctx.arc(s - 24, s * 0.535, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawSecurityDoor(ctx: CanvasRenderingContext2D, s: number): void {
  drawBrushedSteel(ctx, s, '#4c5766', 707);
  ctx.strokeStyle = '#272f3a';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, s - 12, s - 12);
  ctx.fillStyle = '#18212c';
  ctx.fillRect(s * 0.28, s * 0.14, s * 0.44, s * 0.2);
  ctx.strokeStyle = '#364252';
  ctx.lineWidth = 4;
  ctx.strokeRect(s * 0.28, s * 0.14, s * 0.44, s * 0.2);
  ctx.fillStyle = '#d49a2a';
  ctx.fillRect(16, s * 0.84, s - 32, 10);
  ctx.fillStyle = '#1d222a';
  for (let x = 16; x < s - 32; x += 24) ctx.fillRect(x, s * 0.84, 12, 10);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(s - 34, s * 0.5, 10, 18);
}

function drawBrushedSteel(ctx: CanvasRenderingContext2D, s: number, baseHex = '#8a94a2', seed = 808): void {
  const rnd = mulberry32(seed);
  const grad = ctx.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(0.5, '#a8b3c2');
  grad.addColorStop(1, '#687382');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(15,20,28,0.07)';
    ctx.fillRect(0, y, s, 1);
  }
  for (let i = 0; i < 150; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.13)' : 'rgba(18,24,32,0.12)';
    const y = rnd() * s;
    ctx.fillRect(rnd() * s * 0.5, y, s * (0.25 + rnd() * 0.5), 1);
  }
}

function drawCabinetSteel(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(842);
  ctx.fillStyle = '#38404b';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(10,14,20,0.04)';
    ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
  }
}

function drawMarble(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(909);
  ctx.fillStyle = '#7e8692';
  ctx.fillRect(0, 0, s, s);
  // Weiche mineralische Steinwolken ohne harte Linien
  for (let i = 0; i < 42; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const r = 24 + rnd() * 54;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const col = i % 2 === 0 ? 'rgba(218,226,238,0.08)' : 'rgba(34,42,54,0.09)';
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(126,134,146,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Wenige zarte, leicht verlaufende Marmoradern
  ctx.strokeStyle = 'rgba(232,238,247,0.12)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    const x0 = rnd() * s;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.bezierCurveTo(x0 + (rnd() - 0.5) * 90, s * 0.35, x0 + (rnd() - 0.5) * 90, s * 0.7, x0 + (rnd() - 0.5) * 60, s);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(28,34,44,0.1)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    const y0 = rnd() * s;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(s * 0.35, y0 + (rnd() - 0.5) * 60, s * 0.7, y0 + (rnd() - 0.5) * 60, s, y0 + (rnd() - 0.5) * 40);
    ctx.stroke();
  }
}

function drawFabric(ctx: CanvasRenderingContext2D, s: number): void {
  const rnd = mulberry32(1010);
  ctx.fillStyle = '#2d3b4c';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 6) {
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fillRect(0, y, s, 1);
  }
  for (let x = 0; x < s; x += 6) {
    ctx.fillStyle = 'rgba(0,0,0,0.055)';
    ctx.fillRect(x, 0, 1, s);
  }
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
  }
}

function drawCeiling(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.fillStyle = '#a09c94';
  ctx.fillRect(0, 0, s, s);
  const half = s / 2;
  ctx.strokeStyle = '#6d6a64';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, half - 4, half - 4);
  ctx.strokeRect(half + 2, 2, half - 4, half - 4);
  ctx.strokeRect(2, half + 2, half - 4, half - 4);
  ctx.strokeRect(half + 2, half + 2, half - 4, half - 4);
}

// ── Öffentliche Material-Fabrik (gecacht) ────────────────────────────────────

export function getMaterial(variant: MaterialVariant, repeatX = 1, repeatY = 1): THREE.MeshStandardMaterial {
  const rx = Math.max(1, Math.round(repeatX * 2) / 2);
  const ry = Math.max(1, Math.round(repeatY * 2) / 2);
  const key = `${variant}:${rx}x${ry}`;
  const cached = materialCache.get(key);
  if (cached) return cached;

  let mat: THREE.MeshStandardMaterial;
  switch (variant) {
    case 'floor-terrazzo': {
      const map = makeTexture('terrazzo', drawTerrazzo, rx, ry, 1024);
      mat = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.35,
        metalness: 0,
        envMapIntensity: 0.42,
      });
      polishedFloorMaterials.add(mat);
      break;
    }
    case 'floor-tiles': {
      const pbr = makePbrTexture('tiles60', (c, s) => drawTiles(c, s, 4, [68, 76, 89], 401), rx, ry, 0.54, 0.68);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.012,
        roughness: 1,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      break;
    }
    case 'floor-carpet': {
      const map = makeTexture(
        'carpet',
        (c, s) => drawCarpetPattern(c, s, '#253042', 'rgba(255,255,255,0.024)', 'rgba(140,165,200,0.09)'),
        rx,
        ry,
        512,
      );
      mat = new THREE.MeshStandardMaterial({
        map,
        roughness: 1.0,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      break;
    }
    case 'floor-carpet-casino': {
      const map = makeTexture(
        'carpetcasino',
        (c, s) => drawCarpetPattern(c, s, '#421621', 'rgba(255,215,120,0.028)', 'rgba(212,175,74,0.14)'),
        rx,
        ry,
        512,
      );
      mat = new THREE.MeshStandardMaterial({
        map,
        roughness: 1.0,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      break;
    }
    case 'floor-carpet-plum': {
      const map = makeTexture(
        'carpetplum',
        (c, s) => drawCarpetPattern(c, s, '#2d1a24', 'rgba(255,235,240,0.02)', 'rgba(195,155,170,0.09)'),
        rx,
        ry,
        512,
      );
      mat = new THREE.MeshStandardMaterial({
        map,
        roughness: 1.0,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      break;
    }
    case 'floor-concrete': {
      const pbr = makePbrTexture('concrete4m', drawConcrete, rx, ry, 0.78, 0.96, false, 1024);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.014,
        roughness: 1,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      break;
    }
    case 'floor-checker': {
      const map = makeTexture('checker', drawCheckerPlate, rx, ry, 512);
      const base = textureCache.get('checker')!;
      const normalMap = deriveNormalMap('checker', base.image as HTMLCanvasElement, rx, ry, 2.2);
      mat = new THREE.MeshStandardMaterial({
        map,
        normalMap,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughness: 0.48,
        metalness: 0.56,
        envMapIntensity: 0.65,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      break;
    }
    case 'floor-marble': {
      const map = makeTexture('marblefloor', drawMarbleFloor, rx, ry, 1024);
      mat = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.35,
        metalness: 0,
        envMapIntensity: 0.40,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      polishedFloorMaterials.add(mat);
      break;
    }
    case 'floor-security': {
      const pbr = makePbrTexture('secfloor', drawSecurityFloor, rx, ry, 0.48, 0.68);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.012,
        roughness: 1,
        metalness: 0.12,
        envMapIntensity: 0.5,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      break;
    }
    case 'wall-shop':
    case 'wall-market':
    case 'wall-jewel':
    case 'wall-pawn':
    case 'wall-volt':
    case 'wall-post':
    case 'wall-bank':
    case 'wall-depot':
    case 'wall-hotel': {
      const pbr = makeWallPbr(variant, SHOP_WALLS[variant], rx, 1, 0.6, 0.85, 1.2);
      mat = new THREE.MeshStandardMaterial({ ...pbr, roughness: 1, metalness: 0.02 });
      break;
    }
    case 'floor-shop': {
      const pbr = makePbrTexture('shopTiles', (c, s) => drawTiles(c, s, 4, [158, 156, 148], 733), rx, ry, 0.4, 0.6);
      mat = new THREE.MeshStandardMaterial({ ...pbr, roughness: 1, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      break;
    }
    case 'wall-plaster': {
      const pbr = makeWallPbr('plaster', drawPlasterWall, rx, 1, 0.78, 0.96, 1.85);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 1,
        metalness: 0.02,
      });
      break;
    }
    case 'wall-office': {
      const pbr = makeWallPbr('walloffice', drawOfficeWall, rx, 1, 0.74, 0.94, 1.75);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughness: 1,
        metalness: 0.03,
      });
      break;
    }
    case 'wall-woodpanels': {
      const pbr = makeWallPbr('woodpanels', drawWoodPanelsWall, rx, 1, 0.48, 0.78, 2.2);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughness: 1,
        metalness: 0.06,
      });
      break;
    }
    case 'wall-limestone': {
      const pbr = makeWallPbr('limestone', drawLimestoneWall, rx, 1, 0.72, 0.94, 2.3);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        normalScale: new THREE.Vector2(1.05, 1.05),
        roughness: 1,
        metalness: 0.04,
      });
      break;
    }
    case 'wall-gallery': {
      const pbr = makeWallPbr('gallerywall', drawGalleryWall, rx, 1, 0.78, 0.95, 1.6);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 1,
        metalness: 0.02,
      });
      break;
    }
    case 'wall-glass-blocks': {
      const pbr = makeWallPbr('glassblocks_v2', drawGlassBlocksWall, rx, 1, 0.52, 0.78, 1.8);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 1,
        metalness: 0.04,
        envMapIntensity: 0.25,
      });
      break;
    }
    case 'wall-tech': {
      const pbr = makeWallPbr('walltech', drawTechWall, rx, 1, 0.38, 0.78, 1.9);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 1,
        metalness: 0.42,
        envMapIntensity: 0.8,
      });
      break;
    }
    case 'wall-concrete': {
      const pbr = makeWallPbr('wallconc', drawConcreteWall, rx, Math.max(1, ry), 0.76, 0.97, 2.1);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 1,
        metalness: 0.04,
      });
      break;
    }
    case 'wall-casino': {
      const pbr = makeWallPbr('wallcasino', drawCasinoWall, rx, 1, 0.56, 0.88, 1.8);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 1,
        metalness: 0.14,
      });
      break;
    }
    case 'wall-vault': {
      const pbr = makeWallPbr('vaultwall', drawVaultWall, rx, 1, 0.36, 0.76, 2.0);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 1,
        metalness: 0.45,
        envMapIntensity: 0.95,
      });
      break;
    }
    case 'door-wood': {
      const pbr = makePbrTexture('doorwood', drawWoodDoor, 1, 1, 0.46, 0.82);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.022,
        roughness: 1,
        metalness: 0.05,
        envMapIntensity: 0.65,
      });
      break;
    }
    case 'door-security': {
      const pbr = makePbrTexture('doorsec', drawSecurityDoor, 1, 1, 0.25, 0.62);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.025,
        roughness: 1,
        metalness: 0.72,
        envMapIntensity: 1.05,
      });
      break;
    }
    case 'vault-steel': {
      const pbr = makePbrTexture('brushedsteel', (c, s) => drawBrushedSteel(c, s), rx, ry, 0.16, 0.44);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.014,
        roughness: 1,
        metalness: 0.88,
        envMapIntensity: 1.25,
      });
      break;
    }
    case 'prop-wood': {
      const pbr = makePbrTexture('woodprop', (c, s) => drawWood(c, s, '#855835', '#4c2e19', 616), rx, ry, 0.48, 0.84);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.018,
        roughness: 1,
        metalness: 0.04,
        envMapIntensity: 0.6,
      });
      break;
    }
    case 'prop-wood-dark': {
      const pbr = makePbrTexture('wooddark', (c, s) => drawWood(c, s, '#563923', '#2e1c10', 627), rx, ry, 0.52, 0.88);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.018,
        roughness: 1,
        metalness: 0.04,
        envMapIntensity: 0.55,
      });
      break;
    }
    case 'prop-marble': {
      const pbr = makePbrTexture('marble', drawMarble, rx, ry, 0.18, 0.48);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.01,
        roughness: 1,
        metalness: 0.1,
        envMapIntensity: 1.0,
      });
      break;
    }
    case 'prop-fabric': {
      const pbr = makePbrTexture('fabric', drawFabric, rx, ry, 0.85, 0.98);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.02,
        roughness: 1,
        metalness: 0.0,
      });
      break;
    }
    case 'prop-metal': {
      const pbr = makePbrTexture('metalprop', (c, s) => drawBrushedSteel(c, s, '#4c5664', 818), rx, ry, 0.22, 0.54);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.014,
        roughness: 1,
        metalness: 0.78,
        envMapIntensity: 1.15,
      });
      break;
    }
    case 'prop-cabinet': {
      const pbr = makePbrTexture('cabinetsteel', drawCabinetSteel, rx, ry, 0.42, 0.72);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.012,
        roughness: 1,
        metalness: 0.52,
        envMapIntensity: 0.85,
      });
      break;
    }
    case 'ceiling': {
      const pbr = makePbrTexture('ceiling', drawCeiling, rx, ry, 0.82, 0.96);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.016,
        roughness: 0.92,
        metalness: 0.04,
        emissive: 0x4c4a46,
        emissiveIntensity: 0.3,
      });
      break;
    }
    case 'floor-asphalt': {
      // Invertierte Roughness: dunkle feuchte Pfützen reflektieren das Laternenlicht!
      const pbr = makePbrTexture('asphalt', drawAsphalt, rx, ry, 0.22, 0.94, true);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        bumpScale: 0.032,
        roughness: 1,
        metalness: 0.08,
        envMapIntensity: 0.75,
      });
      break;
    }
    case 'wall-yard': {
      const pbr = makeWallPbr('yardwall', drawYardWall, rx, ry, 0.76, 0.96, 2.2);
      mat = new THREE.MeshStandardMaterial({
        ...pbr,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughness: 1,
        metalness: 0.04,
      });
      break;
    }
  }

  materialCache.set(key, mat);
  return mat;
}

export function materialForKind(kind: Block['kind']): THREE.MeshStandardMaterial {
  switch (kind) {
    case 'floor':
      return getMaterial('floor-terrazzo', 12, 10);
    case 'wall':
      return getMaterial('wall-plaster', 2, 1);
    case 'door':
      return getMaterial('door-wood', 1, 1);
    case 'vaultDoor':
      return getMaterial('vault-steel', 1, 1);
    case 'prop':
      return getMaterial('prop-cabinet', 1, 1);
  }
}

export function scaleGeometryUv(geo: THREE.BufferGeometry, rx: number, ry: number): void {
  if (Math.abs(rx - 1) < 1e-4 && Math.abs(ry - 1) < 1e-4) return;
  const uv = geo.getAttribute('uv');
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry);
  }
  uv.needsUpdate = true;
}

export function blockVariantAndRepeat(
  b: Block,
  missionId = '',
): { variant: MaterialVariant; rx: number; ry: number } {
  const maxHoriz = Math.max(b.size.x, b.size.z);
  if (b.kind === 'floor') {
    if (b.surface) {
      const tile = b.surface.startsWith('carpet') ? 1.8 : b.surface === 'security' ? 2.4 : 4;
      return { variant: `floor-${b.surface}`, rx: b.size.x / tile, ry: b.size.z / tile };
    }
    if (b.id?.startsWith('roadFloor')) {
      return { variant: 'floor-asphalt', rx: Math.max(1, b.size.x / 3), ry: Math.max(1, b.size.z / 3) };
    }
    if (b.pos.z < -12 || b.size.z >= 80 || missionId === 'm04-sektor4') {
      return { variant: 'floor-asphalt', rx: Math.max(1, b.size.x / 3), ry: Math.max(1, b.size.z / 3) };
    }
    if (missionId in SHOP_LOOK) {
      if (missionId === 's03-juwelier') return { variant: 'floor-marble', rx: b.size.x / 4, ry: b.size.z / 4 };
      return { variant: 'floor-shop', rx: b.size.x / 2.4, ry: b.size.z / 2.4 };
    }
    if (missionId === 'm00-probelauf' || missionId === 'm09-muenzamt') {
      return { variant: 'floor-concrete', rx: Math.max(1, b.size.x / 4), ry: Math.max(1, b.size.z / 4) };
    }
    if (missionId === 'm06-coldvault') {
      return { variant: 'floor-tiles', rx: Math.max(1, b.size.x / 2.4), ry: Math.max(1, b.size.z / 2.4) };
    }
    if (missionId === 'm07-mirage' && b.pos.x > 20) {
      return { variant: 'floor-concrete', rx: Math.max(1, b.size.x / 4), ry: Math.max(1, b.size.z / 4) };
    }
    return { variant: 'floor-terrazzo', rx: Math.max(1, b.size.x / 2.4), ry: Math.max(1, b.size.z / 2.4) };
  }
  if (b.kind === 'wall') {
    const repX = Math.max(1, maxHoriz / 3.2);
    if (missionId in SHOP_LOOK) return { variant: SHOP_LOOK[missionId], rx: maxHoriz / 3.2, ry: 1 };
    if (b.size.y >= 4.5 && maxHoriz >= 60) {
      return { variant: 'wall-concrete', rx: Math.max(1, maxHoriz / 4), ry: Math.max(1, b.size.y / 2.5) };
    }
    if (missionId === 'm00-probelauf') {
      if (b.pos.x >= 4 && b.pos.z <= 2) return { variant: 'wall-woodpanels', rx: repX, ry: 1 };
      if (b.pos.z <= -8 || b.pos.x <= -10) return { variant: 'wall-tech', rx: repX, ry: 1 };
      return { variant: b.pos.z > 10 ? 'wall-yard' : 'wall-concrete', rx: repX, ry: 1 };
    }
    if (missionId === 'm02-konvoi') {
      if (Math.abs(b.pos.z) >= 56 || b.pos.x >= 6.5) return { variant: 'wall-yard', rx: repX, ry: 1 };
      if (b.pos.x <= -7 && b.pos.z <= -15) return { variant: 'wall-tech', rx: repX, ry: 1 };
      return { variant: 'wall-concrete', rx: repX, ry: 1 };
    }
    if (missionId === 'm09-muenzamt' && b.pos.x > 20.2) {
      return { variant: b.pos.x < 28.2 && b.pos.z > 2.2 ? 'wall-woodpanels' : 'wall-concrete', rx: repX, ry: 1 };
    }
    if (missionId === 'm09-muenzamt') {
      const isVault = b.pos.x >= 8 && Math.abs(b.pos.z) <= 6;
      const isLocker = b.pos.x <= -14 && b.pos.z <= 0 && b.size.z > b.size.x;
      const isYard = b.pos.z >= 13 || b.pos.z <= -13;
      return {
        variant: isVault ? 'wall-vault' : isLocker ? 'wall-glass-blocks' : isYard ? 'wall-yard' : 'wall-concrete',
        rx: repX,
        ry: 1,
      };
    }
    if (missionId === 'm06-coldvault') {
      const isVault = Math.abs(b.pos.x) <= 7 && b.pos.z >= 4;
      const isLocker = b.pos.x <= -14 && b.pos.z <= 0 && b.size.z > b.size.x;
      return {
        variant: isVault ? 'wall-vault' : isLocker ? 'wall-glass-blocks' : b.pos.z < -8 ? 'wall-concrete' : 'wall-tech',
        rx: repX,
        ry: 1,
      };
    }
    if (missionId === 'm04-sektor4') {
      if (b.pos.x >= 15 && b.pos.z <= -8) return { variant: 'wall-tech', rx: repX, ry: 1 };
      if (b.pos.x >= 24 && b.pos.z > 0 && b.size.z > b.size.x) return { variant: 'wall-glass-blocks', rx: repX, ry: 1 };
      if (b.pos.z < -20 || b.pos.x < -20) return { variant: 'wall-yard', rx: repX, ry: 1 };
      return { variant: 'wall-concrete', rx: repX, ry: 1 };
    }
    if (missionId === 'm07-mirage' && (b.pos.z > 14.2 || Math.abs(b.pos.y - 1.8) > 3)) {
      const variant = b.pos.y < -0.2 ? (b.pos.x > -1.2 && b.pos.z < 13.9 ? 'wall-vault' : b.pos.x > -6.2 && b.pos.z < 13.9 ? 'wall-tech' : 'wall-concrete') : b.pos.y > 4 && b.pos.z < 5.8 ? (b.pos.x > -12.2 ? 'wall-tech' : 'wall-woodpanels') : 'wall-casino';
      return { variant, rx: repX, ry: 1 };
    }
    if (missionId === 'm07-mirage') {
      const isBack = b.pos.x >= 10;
      const isVip = b.pos.x <= -8 && b.pos.z <= 0;
      return {
        variant: isBack ? (b.pos.z > 4 ? 'wall-vault' : 'wall-tech') : isVip ? 'wall-woodpanels' : 'wall-casino',
        rx: repX,
        ry: 1,
      };
    }
    if (missionId === 'm03-kronberg') {
      const isVault = b.pos.x <= -6 && b.pos.z >= 3;
      const isSec = b.pos.x >= 10 && b.pos.z >= 5;
      const isSalon = b.pos.x >= 4 && b.pos.z <= 0;
      return {
        variant: isVault ? 'wall-vault' : isSec ? 'wall-tech' : isSalon ? 'wall-woodpanels' : b.pos.x < -4 ? 'wall-casino' : 'wall-gallery',
        rx: repX,
        ry: 1,
      };
    }
    if (missionId === 'm05-vandenberg') {
      const isVault = b.pos.x <= -6 && b.pos.z >= 3;
      const isSec = b.pos.x >= 10 && b.pos.z >= 5;
      const isLock = b.pos.x >= 6 && b.pos.z <= -5 && b.size.x > b.size.z;
      return {
        variant: isVault ? 'wall-vault' : isSec ? 'wall-tech' : isLock ? 'wall-glass-blocks' : 'wall-woodpanels',
        rx: repX,
        ry: 1,
      };
    }
    if (missionId === 'm08-belvedere') {
      const isVault = b.pos.x <= -14 && b.pos.z >= 3;
      const isAtelier = b.pos.x <= -14 && b.pos.z <= 0;
      const isSec = b.pos.x >= 10 && b.pos.z >= 5;
      return {
        variant: isVault ? 'wall-vault' : isSec ? 'wall-tech' : isAtelier ? 'wall-woodpanels' : 'wall-gallery',
        rx: repX,
        ry: 1,
      };
    }
    if (missionId === 'm10-reserve' && (b.pos.z > 16.2 || b.pos.y < 0 || b.pos.y > 4.6)) {
      return { variant: b.pos.y < 0 ? (b.pos.x > 14.8 && b.pos.z < 15.9 ? 'wall-vault' : b.pos.x > 9.8 && b.pos.z < 15.9 ? 'wall-tech' : 'wall-concrete') : b.pos.y > 4.6 && b.pos.x < 3.8 && b.pos.z < 15.9 ? 'wall-woodpanels' : 'wall-limestone', rx: repX, ry: 1 };
    }
    if (missionId === 'm10-reserve') {
      const isVault = b.pos.x >= 9.8 && b.pos.z >= -6.5 && b.pos.z <= 6.5;
      const isTech =
        (b.pos.x >= -8.2 && b.pos.x <= 4.2 && (b.pos.z >= 5.8 || b.pos.z <= -5.8)) ||
        (b.pos.x >= 9.8 && b.pos.z <= -5.8);
      const isOffice = b.pos.x <= -8 && b.pos.z >= 2;
      const isAirlock = b.pos.x <= -14 && b.pos.z < -2 && b.size.z > b.size.x;
      return {
        variant: isVault ? 'wall-vault' : isTech ? 'wall-tech' : isOffice ? 'wall-woodpanels' : isAirlock ? 'wall-glass-blocks' : 'wall-limestone',
        rx: repX,
        ry: 1,
      };
    }
    if (b.pos.z < -12.1) return { variant: 'wall-yard', rx: repX, ry: 1 };
    if (b.pos.z > 2.2 && b.pos.x >= -6.2 && b.pos.x <= 6.2) return { variant: 'wall-vault', rx: repX, ry: 1 };
    if (b.pos.x >= 5.2 && b.pos.z >= 2.2) return { variant: 'wall-tech', rx: repX, ry: 1 };
    if (b.pos.x >= 5.2 && b.pos.z < 2.2) return { variant: 'wall-woodpanels', rx: repX, ry: 1 };
    return { variant: 'wall-limestone', rx: repX, ry: 1 };
  }
  if (b.kind === 'door') {
    return { variant: b.id === 'secDoor' || b.surface === 'security' ? 'door-security' : 'door-wood', rx: 1, ry: 1 };
  }
  if (b.kind === 'vaultDoor') {
    return { variant: 'vault-steel', rx: 1, ry: 1 };
  }
  return { variant: 'prop-cabinet', rx: Math.max(1, maxHoriz / 2), ry: Math.max(1, b.size.y / 1.5) };
}

export function materialForBlock(b: Block, missionId = ''): THREE.MeshStandardMaterial {
  const { variant, rx, ry } = blockVariantAndRepeat(b, missionId);
  return getMaterial(variant, rx, ry);
}

// ── Prozedurale Einzelbildschirm-Texturen für Monitore (keine leeren Flächen) ─

export type ScreenKind = 'cam-lobby' | 'cam-vault' | 'floorplan' | 'telemetry' | 'cam-office' | 'console-log';

export function createSingleMonitorTexture(kind: ScreenKind, online: boolean): THREE.CanvasTexture {
  const key = `mon:${kind}:${online ? 'on' : 'off'}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = createCanvas(256, 160);
  const w = 256;
  const h = 160;

  if (!online) {
    ctx.fillStyle = '#150b0d';
    ctx.fillRect(0, 0, w, h);
    // Dezente Scanlines
    ctx.fillStyle = 'rgba(255, 80, 80, 0.06)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    ctx.strokeStyle = 'rgba(255, 77, 79, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#ff5a5f';
    ctx.font = 'bold 18px Consolas, monospace';
    ctx.fillText('SIGNAL LOST', 66, 76);
    ctx.fillStyle = '#b06a6e';
    ctx.font = '12px Consolas, monospace';
    ctx.fillText('SYSTEM OFFLINE', 72, 100);
  } else {
    ctx.fillStyle = '#0a1620';
    ctx.fillRect(0, 0, w, h);

    // Feines Raster
    ctx.strokeStyle = 'rgba(72, 185, 235, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 16; x < w; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 16; y < h; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (kind === 'floorplan') {
      // Grundrisskarte der Bankfiliale
      ctx.strokeStyle = '#4ad7c7';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 30, 208, 104);
      ctx.beginPath();
      ctx.moveTo(24, 72);
      ctx.lineTo(232, 72);
      ctx.moveTo(86, 30);
      ctx.lineTo(86, 72);
      ctx.moveTo(164, 30);
      ctx.lineTo(164, 134);
      ctx.stroke();
      // Tresor-Highlight & Kamerapunkte
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.fillRect(88, 32, 74, 38);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(38, 76, 4, 0, Math.PI * 2);
      ctx.arc(158, 78, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9be8ff';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText('GRUNDRISS · FILIALE SÜD', 12, 18);
      ctx.fillStyle = '#4ad7c7';
      ctx.font = '10px Consolas, monospace';
      ctx.fillText('TRESOR: VERRIEGELT', 92, 55);
    } else if (kind === 'telemetry') {
      // Statusdiagramme & Balken
      ctx.fillStyle = '#9be8ff';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText('SICHERHEITS-TELEMETRIE', 12, 18);
      const bars = [0.82, 0.64, 0.91, 0.48, 0.76, 0.88, 0.55];
      bars.forEach((v, i) => {
        const bh = Math.round(v * 76);
        ctx.fillStyle = v > 0.85 ? '#3ecf6e' : '#38bdf8';
        ctx.fillRect(24 + i * 30, 122 - bh, 18, bh);
      });
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(18, 138);
      ctx.lineTo(68, 130);
      ctx.lineTo(118, 142);
      ctx.lineTo(175, 128);
      ctx.lineTo(238, 134);
      ctx.stroke();
    } else if (kind === 'console-log') {
      ctx.fillStyle = '#9be8ff';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText('EREIGNIS-TERMINAL', 12, 18);
      const lines = [
        '23:41:02 [OK] CAM-01 ONLINE',
        '23:41:05 [OK] CAM-02 ONLINE',
        '23:42:18 [OK] TRESOR RIEGEL ZU',
        '23:44:00 [OK] WACHE STREIFE',
        '23:45:12 [OK] FUNK CHECK NOMINAL',
        '23:46:40 [OK] ALARM BEREIT',
      ];
      ctx.fillStyle = '#6ee7b7';
      ctx.font = '10px Consolas, monospace';
      lines.forEach((l, i) => ctx.fillText(l, 14, 42 + i * 18));
    } else {
      // Kamera-Rasteransichten mit stilisierter Raumperspektive
      const title =
        kind === 'cam-lobby' ? 'CAM 01 · SCHALTERHALLE' : kind === 'cam-vault' ? 'CAM 02 · TRESORFRONT' : 'CAM 03 · BÜROFLUR';
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(42, 34, 172, 86);
      ctx.beginPath();
      ctx.moveTo(8, 150);
      ctx.lineTo(42, 120);
      ctx.moveTo(248, 150);
      ctx.lineTo(214, 120);
      ctx.moveTo(8, 22);
      ctx.lineTo(42, 34);
      ctx.moveTo(248, 22);
      ctx.lineTo(214, 34);
      ctx.stroke();

      // Zielkreuz & REC-Indikator
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(120, 77);
      ctx.lineTo(136, 77);
      ctx.moveTo(128, 69);
      ctx.lineTo(128, 85);
      ctx.stroke();

      ctx.fillStyle = '#ff4d4f';
      ctx.beginPath();
      ctx.arc(16, 15, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b4ecff';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText(title, 26, 19);
      ctx.fillStyle = '#3ecf6e';
      ctx.font = '10px Consolas, monospace';
      ctx.fillText('REC ● 24 FPS · IR-NACHT', 14, h - 10);
    }

    // Subtile Scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

/** Prozedurale Papier-Textur für Dokumente & Zettel auf Tischen/Pinnwand. */
export function createPaperTexture(seed = 1): THREE.CanvasTexture {
  const key = `paper:${seed}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = createCanvas(128, 160);
  ctx.fillStyle = seed % 2 === 0 ? '#e5dec9' : '#ebe8df';
  ctx.fillRect(0, 0, 128, 160);

  // Briefkopf & Textzeilen
  ctx.fillStyle = '#2d4563';
  ctx.fillRect(14, 14, 52, 8);
  ctx.fillStyle = '#5c6673';
  for (let y = 34; y < 142; y += 11) {
    const lineW = 48 + ((y * seed * 17) % 52);
    ctx.fillRect(14, y, Math.min(98, lineW), 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}
