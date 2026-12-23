import * as THREE from 'three';

/**
 * A55 – 12 prozedurale 512-px-Kunstmotive mit Passepartout, 4 Rahmenvarianten & Bilderleuchte.
 * Alle Texturen & Materialien sind pro Motiv/Rahmen gecacht (minimaler Draw-Call- & Speicher-Fußabdruck).
 */

export type PaintingMotif =
  | 'mountain'
  | 'harbor'
  | 'abstract'
  | 'rainCity'
  | 'stillLife'
  | 'polyPortrait'
  | 'sailboat'
  | 'forest'
  | 'geoRelief'
  | 'historicMap'
  | 'polyHorse'
  | 'sunset';

export const PAINTING_MOTIFS: readonly PaintingMotif[] = [
  'mountain',
  'harbor',
  'abstract',
  'rainCity',
  'stillLife',
  'polyPortrait',
  'sailboat',
  'forest',
  'geoRelief',
  'historicMap',
  'polyHorse',
  'sunset',
];

export type FrameStyle = 'gold' | 'wood' | 'black' | 'alu';

export const FRAME_STYLES: readonly FrameStyle[] = ['gold', 'wood', 'black', 'alu'];

const artTexCache = new Map<PaintingMotif, THREE.CanvasTexture>();

const FRAME_MATS: Record<FrameStyle, THREE.MeshStandardMaterial> = {
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.34, metalness: 0.78, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.64, metalness: 0.06, flatShading: true }),
  black: new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.42, metalness: 0.25, flatShading: true }),
  alu: new THREE.MeshStandardMaterial({ color: 0xb6c2d2, roughness: 0.26, metalness: 0.85, flatShading: true }),
};

const sharedMat = {
  matBoard: new THREE.MeshStandardMaterial({ color: 0xeae5d9, roughness: 0.9, metalness: 0.0, flatShading: true }),
  brassLamp: new THREE.MeshStandardMaterial({ color: 0xc9a654, roughness: 0.32, metalness: 0.82, flatShading: true }),
  lampBulb: new THREE.MeshBasicMaterial({ color: 0xfff0cc }),
  plaque: new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.28, metalness: 0.85, flatShading: true }),
};

function mulberry(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawMotifOnCanvas(motif: PaintingMotif): THREE.CanvasTexture {
  const hit = artTexCache.get(motif);
  if (hit) return hit;

  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  if (motif === 'mountain') {
    const sky = ctx.createLinearGradient(0, 0, 0, S * 0.65);
    sky.addColorStop(0, '#182b49');
    sky.addColorStop(0.55, '#6b4c63');
    sky.addColorStop(1, '#e09b63');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#fce3a6';
    ctx.beginPath();
    ctx.arc(365, 145, 44, 0, Math.PI * 2);
    ctx.fill();
    // Ferne Gipfel + Schneekappen
    ctx.fillStyle = '#334460';
    ctx.beginPath();
    ctx.moveTo(0, 340);
    ctx.lineTo(130, 140);
    ctx.lineTo(240, 265);
    ctx.lineTo(360, 120);
    ctx.lineTo(512, 310);
    ctx.lineTo(512, 360);
    ctx.lineTo(0, 360);
    ctx.fill();
    ctx.fillStyle = '#dce6f2';
    ctx.beginPath();
    ctx.moveTo(130, 140);
    ctx.lineTo(164, 186);
    ctx.lineTo(118, 178);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(360, 120);
    ctx.lineTo(405, 178);
    ctx.lineTo(334, 168);
    ctx.closePath();
    ctx.fill();
    // Bergsee-Spiegelung & Tannen
    ctx.fillStyle = '#1b2d42';
    ctx.fillRect(0, 350, S, 162);
    ctx.fillStyle = 'rgba(245, 200, 130, 0.25)';
    for (let y = 365; y < 490; y += 16) ctx.fillRect(320, y, 90 - (y - 365) * 0.4, 5);
    ctx.fillStyle = '#101d19';
    for (let x = 20; x < 240; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, 385);
      ctx.lineTo(x + 14, 310 - (x % 3) * 18);
      ctx.lineTo(x + 28, 385);
      ctx.fill();
    }
  } else if (motif === 'harbor') {
    const night = ctx.createLinearGradient(0, 0, 0, S);
    night.addColorStop(0, '#0a1524');
    night.addColorStop(0.54, '#1a324d');
    night.addColorStop(0.58, '#0c1b2c');
    night.addColorStop(1, '#07101b');
    ctx.fillStyle = night;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#f8e6b4';
    ctx.beginPath();
    ctx.arc(120, 108, 32, 0, Math.PI * 2);
    ctx.fill();
    // Kräne & Schiffsrumpf
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(310, 290);
    ctx.lineTo(310, 110);
    ctx.lineTo(445, 85);
    ctx.stroke();
    ctx.fillStyle = '#182230';
    ctx.fillRect(180, 268, 260, 46);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(380, 244, 48, 24);
    for (let x = 80; x < 440; x += 48) {
      ctx.fillStyle = x % 96 === 0 ? 'rgba(251, 191, 36, 0.35)' : 'rgba(125, 211, 252, 0.32)';
      ctx.fillRect(x, 325, 26, 95);
    }
  } else if (motif === 'abstract') {
    ctx.fillStyle = '#18222e';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#c89b3c';
    ctx.fillRect(38, 42, 175, 275);
    ctx.fillStyle = '#255e7a';
    ctx.beginPath();
    ctx.arc(348, 190, 110, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a63e4a';
    ctx.fillRect(235, 315, 225, 138);
    ctx.strokeStyle = '#efe8d8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(36, 440);
    ctx.lineTo(465, 58);
    ctx.stroke();
    ctx.fillStyle = '#e5dfd2';
    ctx.fillRect(46, 355, 155, 92);
  } else if (motif === 'rainCity') {
    const sky = ctx.createLinearGradient(0, 0, 0, S);
    sky.addColorStop(0, '#101827');
    sky.addColorStop(0.6, '#1f2d42');
    sky.addColorStop(1, '#151b26');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, S, S);
    // Häuserschlucht Perspektive
    ctx.fillStyle = '#182230';
    ctx.fillRect(0, 40, 150, 310);
    ctx.fillRect(362, 20, 150, 330);
    for (let y = 70; y < 320; y += 36) {
      for (let x = 24; x < 120; x += 32) {
        ctx.fillStyle = (x + y) % 3 === 0 ? '#facc15' : '#60a5fa';
        ctx.fillRect(x, y, 16, 20);
        ctx.fillRect(x + 362, y - 10, 16, 20);
      }
    }
    // Nasse Straße & rote Schirme
    ctx.fillStyle = '#1c2536';
    ctx.fillRect(0, 345, S, 167);
    for (let rx = 70; rx < 450; rx += 54) {
      ctx.fillStyle = rx % 108 === 0 ? 'rgba(248, 113, 113, 0.35)' : 'rgba(250, 204, 21, 0.3)';
      ctx.fillRect(rx, 360, 18, 130);
    }
    ctx.fillStyle = '#d94848';
    ctx.beginPath();
    ctx.arc(245, 340, 36, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#0f141c';
    ctx.fillRect(237, 340, 16, 56);
    ctx.strokeStyle = 'rgba(200,225,255,0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 65; i++) {
      const rx = (i * 53) % S;
      const ry = (i * 79) % S;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 26);
      ctx.stroke();
    }
  } else if (motif === 'stillLife') {
    const bg = ctx.createLinearGradient(0, 0, S, S);
    bg.addColorStop(0, '#2b2420');
    bg.addColorStop(1, '#1a1512');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#4e3524';
    ctx.fillRect(0, 345, S, 167);
    // Falten-Tuch
    ctx.fillStyle = '#cfc5b4';
    ctx.beginPath();
    ctx.moveTo(40, 375);
    ctx.lineTo(295, 345);
    ctx.lineTo(445, 445);
    ctx.lineTo(50, 460);
    ctx.fill();
    // Facettierter Krug
    ctx.fillStyle = '#2d6878';
    ctx.fillRect(145, 190, 95, 165);
    ctx.fillStyle = '#3f899c';
    ctx.fillRect(172, 130, 42, 60);
    // Schale mit Früchten
    ctx.fillStyle = '#c99b44';
    ctx.beginPath();
    ctx.arc(328, 305, 76, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#c84b3e';
    ctx.beginPath();
    ctx.arc(298, 285, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0a938';
    ctx.beginPath();
    ctx.arc(352, 278, 30, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif === 'polyPortrait') {
    ctx.fillStyle = '#141e30';
    ctx.fillRect(0, 0, S, S);
    const tris: [number, number, number, number, number, number, string][] = [
      [256, 70, 175, 165, 256, 175, '#e8bfa0'],
      [256, 70, 256, 175, 338, 165, '#cfa07e'],
      [175, 165, 256, 175, 195, 315, '#dca988'],
      [256, 175, 338, 165, 315, 315, '#b87f5d'],
      [256, 175, 195, 315, 315, 315, '#c99372'],
      [195, 315, 315, 315, 256, 365, '#a87050'],
      [135, 512, 256, 355, 256, 512, '#3b5878'],
      [377, 512, 256, 355, 256, 512, '#243a54'],
      [175, 165, 256, 70, 160, 115, '#3b2820'],
      [338, 165, 256, 70, 355, 115, '#261a14'],
    ];
    for (const [x1, y1, x2, y2, x3, y3, col] of tris) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#1b2028';
    ctx.fillRect(212, 188, 28, 12);
    ctx.fillRect(274, 188, 28, 12);
  } else if (motif === 'sailboat') {
    const sea = ctx.createLinearGradient(0, 0, 0, S);
    sea.addColorStop(0, '#1e385b');
    sea.addColorStop(0.56, '#d98a52');
    sea.addColorStop(0.6, '#133a5e');
    sea.addColorStop(1, '#0c233a');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, S, S);
    // Großes Segel & Fock
    ctx.fillStyle = '#f2ede4';
    ctx.beginPath();
    ctx.moveTo(255, 78);
    ctx.lineTo(255, 310);
    ctx.lineTo(130, 310);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#dfd7c8';
    ctx.beginPath();
    ctx.moveTo(268, 110);
    ctx.lineTo(372, 305);
    ctx.lineTo(268, 305);
    ctx.closePath();
    ctx.fill();
    // Rumpf
    ctx.fillStyle = '#252f3d';
    ctx.beginPath();
    ctx.moveTo(118, 322);
    ctx.lineTo(394, 322);
    ctx.lineTo(356, 362);
    ctx.lineTo(156, 362);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let w = 0; w < 6; w++) ctx.fillRect(70 + w * 68, 382 + (w % 2) * 28, 55, 6);
  } else if (motif === 'forest') {
    const mist = ctx.createLinearGradient(0, 0, 0, S);
    mist.addColorStop(0, '#1e323c');
    mist.addColorStop(0.55, '#3b5c58');
    mist.addColorStop(1, '#14241e');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, S, S);
    // Lichtstrahlen schräg
    ctx.fillStyle = 'rgba(220, 240, 210, 0.14)';
    ctx.beginPath();
    ctx.moveTo(140, 0);
    ctx.lineTo(280, 0);
    ctx.lineTo(440, S);
    ctx.lineTo(240, S);
    ctx.fill();
    const rnd = mulberry(42);
    for (let i = 0; i < 14; i++) {
      const tx = 20 + i * 36 + rnd() * 14;
      const tw = 12 + (i % 3) * 7;
      ctx.fillStyle = i % 2 === 0 ? '#111b17' : '#1b2c25';
      ctx.fillRect(tx, 0, tw, S);
    }
  } else if (motif === 'geoRelief') {
    ctx.fillStyle = '#242b36';
    ctx.fillRect(0, 0, S, S);
    const cols = ['#c9a24b', '#3b5875', '#d9d2c5', '#874c45'];
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 6; col++) {
        const x = 32 + col * 76;
        const y = 32 + row * 76;
        ctx.fillStyle = cols[(row + col) % cols.length];
        ctx.beginPath();
        ctx.moveTo(x + 36, y);
        ctx.lineTo(x + 72, y + 36);
        ctx.lineTo(x + 36, y + 72);
        ctx.lineTo(x, y + 36);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (motif === 'historicMap') {
    ctx.fillStyle = '#dcd1b6';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = '#6c5a44';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, S - 48, S - 48);
    // Flussbogen
    ctx.strokeStyle = '#5c7c8c';
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.moveTo(0, 340);
    ctx.bezierCurveTo(160, 220, 320, 390, S, 240);
    ctx.stroke();
    // Stadtviertel-Raster & Bastionsring
    ctx.strokeStyle = '#4c3e2e';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(256, 256);
      ctx.lineTo(256 + Math.cos(a) * 165, 256 + Math.sin(a) * 165);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(256, 256, 120, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#8b3a3a';
    ctx.fillRect(90, 82, 24, 24);
    ctx.fillStyle = '#3b2e21';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText('PLAN · ANNO MDCCXLII', 135, 68);
  } else if (motif === 'polyHorse') {
    ctx.fillStyle = '#7c4536';
    ctx.fillRect(0, 0, S, S);
    const horseTris: [number, number, number, number, number, number, string][] = [
      [145, 265, 285, 220, 245, 315, '#e6dcc8'],
      [285, 220, 345, 145, 320, 245, '#d4c4aa'],
      [345, 145, 405, 175, 360, 198, '#efe8da'],
      [145, 265, 105, 350, 172, 295, '#c2b096'],
      [172, 295, 130, 425, 155, 425, '#b09e84'],
      [245, 315, 220, 425, 244, 425, '#d6c8b0'],
      [320, 245, 365, 420, 340, 420, '#c8b69b'],
      [285, 220, 320, 245, 245, 315, '#ded2bc'],
    ];
    for (const [x1, y1, x2, y2, x3, y3, col] of horseTris) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // sunset
    const sun = ctx.createLinearGradient(0, 0, 0, S);
    sun.addColorStop(0, '#1c1836');
    sun.addColorStop(0.35, '#8c3448');
    sun.addColorStop(0.62, '#e69138');
    sun.addColorStop(0.65, '#2b1e36');
    sun.addColorStop(1, '#121024');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(256, 295, 86, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = 'rgba(253, 230, 138, 0.35)';
    for (let y = 345; y < 485; y += 18) ctx.fillRect(256 - (500 - y) * 0.4, y, (500 - y) * 0.8, 6);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  artTexCache.set(motif, tex);
  return tex;
}

/**
 * Erstellt ein vollständiges Kunstwerk (512-px-Motiv, Passepartout, 4 Rahmenarten, optional Bilderleuchte).
 * Ursprung an der Rückseite (Wandkontakt), hängt `2 cm` vor der Wand ohne Z-Fighting.
 */
export function createArtPaintingModel(
  motif: PaintingMotif,
  frameStyle: FrameStyle,
  width = 1.4,
  height = 1.0,
  withPictureLight = true,
  isStealable = false,
): THREE.Group {
  const g = new THREE.Group();
  const frameMat = FRAME_MATS[frameStyle];

  // Passepartout-Rückplatte (2 cm vor Wand)
  const matW = width - 0.08;
  const matH = height - 0.08;
  const backing = new THREE.Mesh(new THREE.BoxGeometry(matW, matH, 0.022), sharedMat.matBoard);
  backing.position.z = 0.02;
  backing.receiveShadow = true;
  g.add(backing);

  // 4 abgeschrägte Rahmenleisten
  const railT = Math.min(0.075, width * 0.045);
  const railD = 0.046;
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(width, railT, railD), frameMat);
  topRail.position.set(0, height / 2 - railT / 2, 0.028);
  const botRail = new THREE.Mesh(new THREE.BoxGeometry(width, railT, railD), frameMat);
  botRail.position.set(0, -height / 2 + railT / 2, 0.028);
  const leftRail = new THREE.Mesh(new THREE.BoxGeometry(railT, height - railT * 2, railD), frameMat);
  leftRail.position.set(-width / 2 + railT / 2, 0, 0.028);
  const rightRail = new THREE.Mesh(new THREE.BoxGeometry(railT, height - railT * 2, railD), frameMat);
  rightRail.position.set(width / 2 - railT / 2, 0, 0.028);
  topRail.castShadow = true;
  botRail.castShadow = true;
  leftRail.castShadow = true;
  rightRail.castShadow = true;
  g.add(topRail, botRail, leftRail, rightRail);

  // Motiv-Leinwand mittig mit breitem Passepartout-Rand
  const inset = Math.min(0.24, Math.max(0.14, Math.min(width, height) * 0.16));
  const artW = Math.max(0.3, width - inset * 2);
  const artH = Math.max(0.3, height - inset * 2);
  const tex = drawMotifOnCanvas(motif);
  const artMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: isStealable ? 0.45 : 0.62,
    metalness: 0.03,
    emissive: isStealable ? 0x262018 : 0x161c26,
    emissiveMap: tex,
    emissiveIntensity: isStealable ? 0.38 : 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(artW, artH), artMat);
  canvasMesh.position.z = 0.036;
  g.add(canvasMesh);

  // Bilderleuchte darüber
  if (withPictureLight) {
    const barW = Math.min(0.85, width * 0.52);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.22), sharedMat.brassLamp);
    arm.position.set(0, height / 2 + 0.1, 0.1);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.038, 0.068), sharedMat.brassLamp);
    hood.position.set(0, height / 2 + 0.1, 0.21);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(barW - 0.05, 0.01, 0.038), sharedMat.lampBulb);
    bulb.position.set(0, height / 2 + 0.08, 0.21);
    g.add(arm, hood, bulb);
  }

  // Stehlbare Gemälde behalten ein deutliches Goldplättchen zur Sofort-Erkennung
  if (isStealable) {
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.018), sharedMat.plaque);
    plaque.position.set(0, -height / 2 - 0.085, 0.014);
    g.add(plaque);
  }

  return g;
}
