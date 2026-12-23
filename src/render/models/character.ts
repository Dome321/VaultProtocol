import * as THREE from 'three';
import type { CharacterFit } from '../../core/character';
import { createBlockyHumanoid, flatMat, makeOctaPrismGeometry, makeWedgeGeometry, type BlockyHumanoidRig } from './humanoid';

/** Eigene Figur mit angezogenen Teilen (`core/character.ts`). Blickrichtung +z, Füße auf y = 0. */

export const CHARACTER_ACCENT_HEX: Record<string, number> = {
  gelb: 0xffd400,
  weissband: 0xf2f2f2,
  rot: 0xe5341d,
  gruen: 0x3fae5a,
  cyan: 0x27e1ff,
  pink: 0xff2fa0,
  lila: 0x9b5cff,
  orange: 0xff8a1f,
};

type FabricKind = 'twill' | 'leather' | 'knit' | 'pinstripe' | 'checker';

const OUTFIT: Record<string, { torso: number; vest?: number; pants: number; fabric: FabricKind }> = {
  arbeit: { torso: 0x46505c, vest: 0x2a2f36, pants: 0x3a3a3c, fabric: 'twill' },
  overall: { torso: 0xc4571c, vest: 0xa84714, pants: 0xb84f17, fabric: 'twill' },
  oliv: { torso: 0x5a6040, vest: 0x44492f, pants: 0x3e3c33, fabric: 'twill' },
  anzug: { torso: 0x262a3a, vest: 0x1d2030, pants: 0x222636, fabric: 'pinstripe' },
  weiss: { torso: 0xe6e2d8, vest: 0xf1eee6, pants: 0x1c1d20, fabric: 'twill' },
  geschaeft: { torso: 0x181a1f, vest: 0x14161b, pants: 0x17191e, fabric: 'twill' },
  taktisch: { torso: 0x353b34, vest: 0x232722, pants: 0x2d322c, fabric: 'twill' },
  kapuze: { torso: 0x3f4959, vest: 0x343d4c, pants: 0x283a52, fabric: 'knit' },
  leder: { torso: 0x1d1b1c, vest: 0x151415, pants: 0x23252a, fabric: 'leather' },
  neon: { torso: 0x0f1115, vest: 0x0f1115, pants: 0x0f1115, fabric: 'twill' },
  zirkus: { torso: 0x7e1c2e, vest: 0x621524, pants: 0x1e2236, fabric: 'checker' },
  arzt: { torso: 0xeff2f4, vest: 0xdce3e8, pants: 0x2b5d6c, fabric: 'twill' },
  wachmann: { torso: 0x3a4d63, vest: 0x253344, pants: 0x1c232d, fabric: 'twill' },
};

const SHOES: Record<string, number> = { stiefel: 0x1c1d20, gummi: 0x4a3b2c, lauf: 0xe8e8e8 };
const GLOVES: Record<string, number> = { stoff: 0x22252a, griff: 0x8a5a2b, mechanik: 0xb8bcc2 };

const fabricTexCache = new Map<string, THREE.CanvasTexture>();

/** Prozedurale 128-px-Stoffstruktur (Köper, Leder, Strick, Nadelstreifen, Karo) in neutraler Helligkeit (wird mit mat.color multipliziert); Node-sicher. */
function getFabricTexture(kind: FabricKind, seedHex: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const key = `${kind}:${seedHex.toString(16)}`;
  const hit = fabricTexCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = 'rgb(240,240,240)';
  ctx.fillRect(0, 0, 128, 128);

  if (kind === 'twill') {
    ctx.strokeStyle = 'rgb(255,255,255)';
    ctx.lineWidth = 2;
    for (let i = -128; i < 256; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgb(210,210,210)';
    for (let i = -128; i < 256; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i + 4, 0);
      ctx.lineTo(i + 132, 128);
      ctx.stroke();
    }
  } else if (kind === 'knit') {
    for (let y = 0; y < 128; y += 8) {
      for (let x = 0; x < 128; x += 8) {
        ctx.fillStyle = (x + y) % 16 === 0 ? 'rgb(255,255,255)' : 'rgb(206,206,206)';
        ctx.fillRect(x, y, 4, 6);
        ctx.fillRect(x + 4, y + 2, 3, 5);
      }
    }
  } else if (kind === 'leather') {
    let seed = (seedHex ^ 0x9e3779b9) >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgb(255,255,255)' : 'rgb(198,198,198)';
      ctx.fillRect(rand() * 124, rand() * 124, 3 + rand() * 4, 2 + rand() * 3);
    }
  } else if (kind === 'pinstripe') {
    ctx.fillStyle = 'rgb(255,255,255)';
    for (let x = 4; x < 128; x += 16) ctx.fillRect(x, 0, 2, 128);
  } else if (kind === 'checker') {
    ctx.fillStyle = 'rgb(122,126,158)';
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        if (((x + y) / 32) % 2 === 0) ctx.fillRect(x, y, 32, 32);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  fabricTexCache.set(key, tex);
  return tex;
}

function applyFabricToMaterial(mat: THREE.MeshStandardMaterial | undefined, kind: FabricKind, hex: number): void {
  if (!mat) return;
  const tex = getFabricTexture(kind, hex);
  if (tex) {
    mat.map = tex;
    mat.needsUpdate = true;
  }
  if (kind === 'leather') {
    mat.roughness = 0.52;
    mat.metalness = 0.16;
  }
}

export function createCharacter(fit: CharacterFit): BlockyHumanoidRig {
  const o = OUTFIT[fit.outfit] ?? OUTFIT.arbeit;
  const noBalaclava = fit.mask === 'sonnenbrille' || fit.mask === 'clown' || fit.mask === 'harlekin';
  const rig = createBlockyHumanoid({
    torsoColor: o.torso,
    vestColor: fit.outfit === 'neon' ? undefined : o.vest,
    pantsColor: o.pants,
    shoeColor: SHOES[fit.shoes] ?? SHOES.stiefel,
    skinColor: 0xd0a282,
    gloveColor: GLOVES[fit.gloves] ?? GLOVES.stoff,
    balaclavaColor: noBalaclava ? undefined : 0x24272c,
    roughness: o.fabric === 'leather' ? 0.54 : 0.78,
    metalness: o.fabric === 'leather' ? 0.14 : 0.08,
  });

  applyFabricToMaterial(rig.materials.torso, o.fabric, o.torso);
  applyFabricToMaterial(rig.materials.vest, o.fabric, o.vest ?? o.torso);
  applyFabricToMaterial(rig.materials.pants, o.fabric === 'checker' ? 'twill' : o.fabric, o.pants);

  const accentHex = CHARACTER_ACCENT_HEX[fit.accent] ?? CHARACTER_ACCENT_HEX.gelb;
  const accent = flatMat(accentHex, 0.5, 0.1);
  const darkMetal = flatMat(0x2a2d32, 0.42, 0.68);
  const gunmetal = flatMat(0x4a5058, 0.45, 0.6);
  const torsoCloth = rig.materials.torso;
  const pantsCloth = rig.materials.pants;

  const box = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rx = 0,
    rz = 0,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    parent.add(m);
    return m;
  };
  const body = rig.upperBody;
  const head = rig.headGroup;

  // ── Abzeichen, Stoff-Gelenkfalten (Keile an Ellbogen, Knien, Taille) & Kleidung ──
  const wedge = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rx = 0,
    ry = 0,
  ) => {
    const m = new THREE.Mesh(makeWedgeGeometry(w, h, d, 0.25), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    parent.add(m);
    return m;
  };
  for (const elbow of [rig.leftElbow, rig.rightElbow]) {
    wedge(elbow, 0.084, 0.042, 0.016, 0, 0.014, 0.052, torsoCloth, 0.28);
    wedge(elbow, 0.084, 0.036, 0.014, 0, -0.024, -0.05, torsoCloth, -0.22, Math.PI);
  }
  for (const knee of [rig.leftKnee, rig.rightKnee]) {
    if (fit.outfit !== 'taktisch') {
      wedge(knee, 0.114, 0.046, 0.018, 0, 0.016, 0.068, pantsCloth, 0.24);
    }
    wedge(knee, 0.11, 0.044, 0.016, 0, -0.018, -0.068, pantsCloth, -0.24, Math.PI);
  }
  for (const s of [-1, 1]) {
    wedge(body, 0.15, 0.052, 0.02, s * 0.09, 0.068, 0.106, torsoCloth, 0.22);
    wedge(body, 0.14, 0.048, 0.018, s * 0.085, 0.068, -0.106, torsoCloth, -0.2, Math.PI);
  }

  if (fit.outfit === 'anzug' || fit.outfit === 'weiss' || fit.outfit === 'geschaeft') {
    const isWhite = fit.outfit === 'weiss';
    const isBusiness = fit.outfit === 'geschaeft';
    const shirt = flatMat(isWhite ? 0x202226 : 0xf2f2f0, 0.8, 0);
    const lapel = flatMat(isWhite ? 0xd8d3c8 : isBusiness ? 0x252832 : 0x343a50, 0.7, 0);
    // Hemd + Kragenecken + Revers
    box(body, 0.115, 0.25, 0.02, 0, 0.41, 0.123, shirt, -0.04);
    for (const s of [-1, 1]) {
      box(body, 0.052, 0.27, 0.02, s * 0.078, 0.4, 0.133, lapel, -0.04, s * 0.2);
      box(body, 0.044, 0.026, 0.016, s * 0.036, 0.525, 0.132, shirt, -0.08, -s * 0.35);
    }
    if (isBusiness) {
      // Schwarzer Einreiher, weißes Hemd, schmale Krawatte in Abzeichenfarbe, weiße Manschetten
      box(body, 0.026, 0.22, 0.012, 0, 0.39, 0.14, accent, -0.04);
      box(body, 0.036, 0.02, 0.014, 0, 0.506, 0.14, accent, -0.04);
      for (const y of [0.25, 0.17]) box(body, 0.016, 0.016, 0.012, 0, y, 0.13, darkMetal);
      for (const elbow of [rig.leftElbow, rig.rightElbow]) {
        box(elbow, 0.088, 0.022, 0.096, 0, -0.278, 0, shirt);
      }
    } else if (!isWhite) {
      // Nadelstreifen-Anzug: Krawatte, Einstecktuch, Knöpfe & Streifen
      box(body, 0.038, 0.2, 0.012, 0, 0.395, 0.141, accent, -0.04);
      box(body, 0.048, 0.02, 0.014, 0, 0.505, 0.14, accent, -0.04);
      box(body, 0.042, 0.02, 0.014, 0.115, 0.365, 0.136, accent, -0.04, -0.08);
      for (const y of [0.24, 0.17]) box(body, 0.016, 0.016, 0.012, 0, y, 0.128, darkMetal);
      for (const x of [-0.15, -0.11, 0.11, 0.15]) box(body, 0.006, 0.38, 0.006, x, 0.3, 0.126, lapel, -0.03);
    } else {
      // Weißer Abendanzug: Fliege + Kummerbund + Einstecktuch + Galonstreifen
      for (const s of [-1, 1]) box(body, 0.052, 0.036, 0.016, s * 0.028, 0.515, 0.142, accent, 0, s * 0.25);
      box(body, 0.022, 0.028, 0.018, 0, 0.515, 0.143, accent);
      box(body, 0.044, 0.02, 0.014, 0.115, 0.365, 0.136, accent, -0.04, -0.08);
      box(body, 0.396, 0.06, 0.236, 0, 0.11, 0, shirt);
      for (const thigh of [rig.leftThigh, rig.rightThigh]) {
        box(thigh, 0.012, 0.4, 0.024, thigh === rig.leftThigh ? -0.075 : 0.075, 0, 0, darkMetal);
      }
    }
  } else if (fit.outfit === 'neon') {
    // Wichtig: Ganz schwarzer Anzug, NUR 5–6 mm dünne Leuchtlinien in Abzeichenfarbe an Schultern, Ärmelnaht, Brust & Hosennaht
    const lineMat = new THREE.MeshStandardMaterial({
      color: 0x000000,
      emissive: accentHex,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.1,
      flatShading: true,
    });
    for (const s of [-1, 1]) {
      box(body, 0.13, 0.006, 0.006, s * 0.18, 0.588, 0, lineMat); // Schulternaht
      box(body, 0.006, 0.26, 0.006, s * 0.085, 0.38, 0.125, lineMat, -0.04, s * 0.16); // Brust-V-Linie
    }
    for (const ua of [rig.leftUpperArm, rig.rightUpperArm]) {
      const side = ua === rig.leftUpperArm ? 1 : -1;
      box(ua, 0.006, 0.3, 0.006, side * 0.054, 0, 0, lineMat); // Ärmelnaht oben
    }
    for (const fa of [rig.leftForearm, rig.rightForearm]) {
      const side = fa === rig.leftForearm ? 1 : -1;
      box(fa, 0.006, 0.26, 0.006, side * 0.046, 0, 0, lineMat); // Ärmelnaht unten
    }
    for (const thigh of [rig.leftThigh, rig.rightThigh]) {
      const side = thigh === rig.leftThigh ? -1 : 1;
      box(thigh, 0.006, 0.4, 0.006, side * 0.078, 0, 0, lineMat); // Hosennaht Oberschenkel
    }
    for (const shin of [rig.leftShin, rig.rightShin]) {
      const side = shin === rig.leftShin ? -1 : 1;
      box(shin, 0.006, 0.38, 0.006, side * 0.062, 0, 0, lineMat); // Hosennaht Unterschenkel
    }
  } else {
    if (fit.outfit === 'arbeit' || fit.outfit === 'overall' || fit.outfit === 'oliv') {
      for (const z of [0.131, -0.131]) box(body, 0.32, 0.036, 0.02, 0, 0.38, z, accent);
    }
    const pocket = flatMat(o.pants, 0.85, 0.02);
    // Gürtel mit Schnalle (außer Arztkittel/Zirkusanzug)
    if (fit.outfit !== 'arzt' && fit.outfit !== 'zirkus') {
      box(body, 0.4, 0.046, 0.24, 0, 0.09, 0, darkMetal);
      box(body, 0.065, 0.054, 0.016, 0, 0.09, 0.125, gunmetal);
    }
    if (fit.outfit === 'arbeit') {
      box(body, 0.1, 0.08, 0.028, 0.11, 0.23, 0.124, pocket);
      box(body, 0.08, 0.07, 0.05, 0.21, 0.07, 0.02, pocket);
      for (const knee of [rig.leftKnee, rig.rightKnee]) {
        box(knee, 0.122, 0.11, 0.024, 0, -0.06, 0.066, darkMetal);
      }
    } else if (fit.outfit === 'oliv') {
      for (const [x, y] of [[-0.1, 0.27], [0.1, 0.27], [-0.1, 0.16], [0.1, 0.16]]) {
        box(body, 0.12, 0.09, 0.03, x, y, 0.126, pocket);
        box(body, 0.124, 0.022, 0.034, x, y + 0.034, 0.128, pocket);
      }
      for (const s of [-1, 1]) box(body, 0.095, 0.016, 0.055, s * 0.16, 0.59, 0, pocket, 0, -s * 0.08);
      box(body, 0.19, 0.045, 0.18, 0, 0.57, -0.01, pocket);
    } else if (fit.outfit === 'overall') {
      box(body, 0.016, 0.42, 0.018, 0, 0.25, 0.132, darkMetal);
      box(body, 0.024, 0.032, 0.02, 0, 0.46, 0.135, gunmetal);
      for (const s of [-1, 1]) {
        box(body, 0.1, 0.085, 0.022, s * 0.1, 0.25, 0.13, pocket);
        box(body, 0.07, 0.03, 0.05, s * 0.07, 0.555, 0.07, pocket, 0.2, s * 0.22);
      }
      for (const knee of [rig.leftKnee, rig.rightKnee]) box(knee, 0.124, 0.032, 0.134, 0, -0.28, 0, accent);
    } else if (fit.outfit === 'taktisch') {
      // Plattenträger + drei Magazintaschen + Schulter-Funkgerät + Abzeichen-Klettband + Knieschoner
      const rigMat = flatMat(0x20241e, 0.78, 0.08);
      const pouchMat = flatMat(0x2d322a, 0.82, 0.05);
      box(body, 0.34, 0.34, 0.26, 0, 0.34, 0, rigMat);
      box(body, 0.16, 0.028, 0.018, 0, 0.42, 0.134, accent);
      for (const s of [-1, 1]) {
        box(body, 0.07, 0.03, 0.24, s * 0.12, 0.56, 0, rigMat);
      }
      for (const mx of [-0.095, 0, 0.095]) {
        box(body, 0.078, 0.115, 0.044, mx, 0.22, 0.142, pouchMat);
        box(body, 0.082, 0.024, 0.048, mx, 0.275, 0.145, darkMetal);
      }
      // Funkgerät an der linken Schulter
      box(body, 0.052, 0.1, 0.038, -0.14, 0.45, 0.136, darkMetal);
      box(body, 0.01, 0.13, 0.01, -0.155, 0.55, 0.136, gunmetal);
      for (const knee of [rig.leftKnee, rig.rightKnee]) {
        box(knee, 0.128, 0.12, 0.032, 0, -0.02, 0.068, darkMetal);
        box(knee, 0.128, 0.022, 0.132, 0, -0.02, 0, rigMat);
      }
    } else if (fit.outfit === 'kapuze') {
      // Kapuzenpulli mit abgelegter Kapuze hinten, Bauchtasche, Kordel & Jeans mit Seitennaht
      const hoodMat = flatMat(0x2f3847, 0.88, 0.02);
      const seamMat = flatMat(0x5274a0, 0.82, 0.02);
      box(body, 0.23, 0.085, 0.12, 0, 0.565, -0.08, hoodMat, 0.24);
      box(body, 0.24, 0.04, 0.14, 0, 0.545, -0.02, hoodMat);
      for (const s of [-1, 1]) {
        box(body, 0.012, 0.12, 0.012, s * 0.04, 0.47, 0.13, accent);
      }
      box(body, 0.24, 0.11, 0.034, 0, 0.16, 0.126, hoodMat);
      for (const thigh of [rig.leftThigh, rig.rightThigh]) {
        const s = thigh === rig.leftThigh ? -1 : 1;
        box(thigh, 0.012, 0.4, 0.014, s * 0.075, 0, 0, seamMat);
      }
    } else if (fit.outfit === 'leder') {
      // Schräger Reißverschluss (unverdeckt), asymmetrischer Kragen, Schulterklappen, Nieten & Armbinde
      const chrome = flatMat(0xcbd5e1, 0.25, 0.85);
      const zip = box(body, 0.018, 0.42, 0.016, -0.02, 0.31, 0.134, chrome, -0.04, -0.22);
      zip.name = 'lederZip';
      box(rig.leftUpperArm, 0.104, 0.034, 0.116, 0, 0.02, 0, accent);
      for (const s of [-1, 1]) {
        box(body, 0.095, 0.02, 0.06, s * 0.16, 0.588, 0, darkMetal, 0, -s * 0.08);
        box(body, 0.016, 0.016, 0.016, s * 0.18, 0.602, 0, chrome);
        box(body, 0.058, 0.12, 0.022, s * 0.09, 0.48, 0.128, torsoCloth, -0.05, s * 0.24);
        box(body, 0.014, 0.014, 0.014, s * 0.1, 0.52, 0.14, chrome);
      }
      for (const elbow of [rig.leftElbow, rig.rightElbow]) {
        box(elbow, 0.09, 0.026, 0.096, 0, -0.25, 0, chrome);
      }
    } else if (fit.outfit === 'zirkus') {
      // Karos (Texture), markanter weißer Rüschenkragen, drei riesige Knöpfe in Abzeichenfarbe
      const ruffle = flatMat(0xf5f2eb, 0.84, 0.02);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        box(body, 0.064, 0.046, 0.064, Math.sin(a) * 0.112, 0.578, Math.cos(a) * 0.112, ruffle, 0.16, (i % 2 ? 1 : -1) * 0.34);
      }
      for (const by of [0.44, 0.31, 0.18]) {
        const btn = new THREE.Mesh(makeOctaPrismGeometry(0.032, 0.032, 0.022), accent);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(0, by, 0.136);
        body.add(btn);
      }
    } else if (fit.outfit === 'arzt') {
      // Offener weißer Kittel mit Schoßteilen über türkiser Klinikkleidung, Brusttasche & Klemmbrett
      const board = flatMat(0x8a613b, 0.72, 0.05);
      const paper = flatMat(0xf8fafc, 0.85, 0);
      const innerShirt = flatMat(0x2b5d6c, 0.8, 0.04);
      box(body, 0.105, 0.34, 0.018, 0, 0.35, 0.121, innerShirt);
      for (const s of [-1, 1]) {
        box(body, 0.048, 0.26, 0.02, s * 0.078, 0.41, 0.131, torsoCloth, -0.04, s * 0.16);
      }
      box(rig.pelvis, 0.145, 0.16, 0.214, -0.102, 0, 0, torsoCloth);
      box(rig.pelvis, 0.145, 0.16, 0.214, 0.102, 0, 0, torsoCloth);
      // Klemmbrett in rechter Brusttasche / Seite
      box(body, 0.095, 0.145, 0.016, 0.115, 0.24, 0.136, board, 0, -0.06);
      box(body, 0.078, 0.115, 0.008, 0.115, 0.235, 0.145, paper, 0, -0.06);
      box(body, 0.04, 0.016, 0.016, 0.115, 0.305, 0.146, gunmetal, 0, -0.06);
    } else if (fit.outfit === 'wachmann') {
      // Stahlblaues Hemd, dunkle Krawatte, Funkgerät, Dienstgürtel mit Taschen & eigenes Abzeichen
      const tie = flatMat(0x161b24, 0.75, 0.05);
      box(body, 0.036, 0.23, 0.014, 0, 0.39, 0.132, tie, -0.04);
      for (const s of [-1, 1]) {
        box(body, 0.09, 0.022, 0.055, s * 0.16, 0.588, 0, darkMetal, 0, -s * 0.08);
        box(body, 0.065, 0.065, 0.035, s * 0.16, 0.09, 0.11, darkMetal);
      }
      box(body, 0.046, 0.09, 0.034, -0.145, 0.46, 0.13, darkMetal);
      box(body, 0.008, 0.11, 0.008, -0.158, 0.545, 0.13, gunmetal);
      const badge = new THREE.Mesh(makeOctaPrismGeometry(0.036, 0.032, 0.016), accent);
      badge.rotation.x = Math.PI / 2;
      badge.position.set(0.095, 0.425, 0.134);
      body.add(badge);
    }
  }

  // Maske: Kopf ist 0,20 × 0,24 × 0,22 um y = 0,18
  if (fit.mask === 'haube') {
    // Gerippter Umschlag-Rand & dezente Stirnnaht (bewahrt klassische Sturmhauben-Silhouette)
    const knit = flatMat(0x2f343c, 0.88, 0.02);
    const knitTrim = flatMat(0x1b1e23, 0.9, 0.02);
    box(head, 0.214, 0.044, 0.234, 0, 0.252, 0, knit);
    box(head, 0.216, 0.016, 0.236, 0, 0.232, 0.002, knitTrim);
    box(head, 0.06, 0.028, 0.234, 0, 0.302, 0, knit);
    box(head, 0.16, 0.022, 0.02, 0, 0.172, 0.112, knitTrim);
  } else if (fit.mask === 'tuch') {
    // Stoff-Mundtuch mit Kinnfalte + Knoten hinten & gepolsterte Schutzbrille mit Rahmen
    const cloth = accent;
    const strap = flatMat(0x1b1d20, 0.85, 0.05);
    const rim = flatMat(0x3a3d42, 0.48, 0.45);
    const glass = flatMat(0x7fb4c8, 0.1, 0.72);
    box(head, 0.218, 0.106, 0.236, 0, 0.108, 0.002, cloth);
    box(head, 0.16, 0.066, 0.03, 0, 0.086, 0.105, cloth, 0.16);
    box(head, 0.105, 0.048, 0.028, 0, 0.038, 0.092, cloth, 0.28);
    box(head, 0.05, 0.045, 0.04, 0, 0.105, -0.125, cloth, -0.2);
    box(head, 0.222, 0.028, 0.242, 0, 0.206, 0, strap);
    box(head, 0.19, 0.022, 0.034, 0, 0.206, 0.124, rim);
    for (const s of [-1, 1]) {
      box(head, 0.088, 0.068, 0.032, s * 0.052, 0.206, 0.126, rim);
      box(head, 0.064, 0.046, 0.012, s * 0.052, 0.206, 0.144, glass);
    }
  } else if (fit.mask === 'schweisser') {
    // Großes kantiges Schweißerschild mit angeschrägtem Kinnschutz, Scharnieren & Akzent-Sichtfenster
    const darkVisor = flatMat(0x0c1814, 0.08, 0.85);
    box(head, 0.228, 0.196, 0.028, 0, 0.202, 0.135, gunmetal);
    const chinWedge = new THREE.Mesh(makeWedgeGeometry(0.18, 0.092, 0.036, 0.72), gunmetal);
    chinWedge.position.set(0, 0.072, 0.126);
    chinWedge.rotation.x = 0.2;
    head.add(chinWedge);
    for (const s of [-1, 1]) {
      box(head, 0.022, 0.23, 0.155, s * 0.114, 0.18, 0.06, gunmetal);
      box(head, 0.032, 0.048, 0.048, s * 0.126, 0.24, 0.01, darkMetal);
      box(head, 0.016, 0.016, 0.016, s * 0.086, 0.278, 0.145, darkMetal);
    }
    box(head, 0.228, 0.024, 0.155, 0, 0.306, 0.06, gunmetal);
    box(head, 0.232, 0.022, 0.02, 0, 0.282, 0.142, darkMetal);
    box(head, 0.156, 0.074, 0.016, 0, 0.215, 0.154, accent);
    box(head, 0.13, 0.05, 0.012, 0, 0.215, 0.163, darkVisor);
  } else if (fit.mask === 'eimer') {
    // 8-eckiger Blecheimer mit Bördelrand, Ösen, Drahthaken-Henkel & ausgestanzten Sehschlitzen
    const tin = flatMat(0x9ca3ab, 0.52, 0.62);
    const rimTin = flatMat(0x70777e, 0.55, 0.6);
    const hole = flatMat(0x090a0c, 1, 0);
    const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.146, 0.172, 0.292, 8, 1), tin);
    pail.position.y = 0.186;
    pail.rotation.y = Math.PI / 8;
    head.add(pail);
    const topRing = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 8, 1), rimTin);
    topRing.position.y = 0.328;
    topRing.rotation.y = Math.PI / 8;
    head.add(topRing);
    const bottomBand = new THREE.Mesh(new THREE.CylinderGeometry(0.176, 0.178, 0.024, 8, 1), rimTin);
    bottomBand.position.y = 0.046;
    bottomBand.rotation.y = Math.PI / 8;
    head.add(bottomBand);
    for (const s of [-1, 1]) {
      box(head, 0.044, 0.042, 0.018, s * 0.042, 0.214, 0.14, rimTin);
      box(head, 0.032, 0.028, 0.018, s * 0.042, 0.214, 0.145, hole);
      box(head, 0.028, 0.036, 0.028, s * 0.154, 0.305, 0, rimTin);
      box(head, 0.012, 0.105, 0.012, s * 0.108, 0.365, 0, tin, 0, s * 0.56);
    }
    box(head, 0.15, 0.014, 0.014, 0, 0.408, 0, tin);
    box(head, 0.014, 0.25, 0.012, -0.095, 0.186, -0.11, rimTin);
  } else if (fit.mask === 'visier') {
    // Geschlossener Tactical-Helm mit Spiegelvisier, Atemgitter & Rückenkamm
    const shell = flatMat(0x16181b, 0.42, 0.32);
    const mirror = flatMat(0xe2ebf2, 0.05, 0.98);
    box(head, 0.236, 0.13, 0.256, 0, 0.272, -0.004, shell);
    box(head, 0.236, 0.2, 0.096, 0, 0.16, -0.084, shell);
    for (const s of [-1, 1]) {
      box(head, 0.024, 0.14, 0.13, s * 0.116, 0.14, -0.02, shell);
      box(head, 0.032, 0.05, 0.05, s * 0.122, 0.21, 0.025, darkMetal);
    }
    box(head, 0.224, 0.168, 0.03, 0, 0.174, 0.124, mirror, -0.1);
    box(head, 0.21, 0.054, 0.054, 0, 0.066, 0.108, shell);
    for (const sx of [-0.04, 0, 0.04]) box(head, 0.02, 0.024, 0.016, sx, 0.066, 0.134, darkMetal);
    box(head, 0.034, 0.016, 0.258, 0, 0.34, -0.004, accent);
  } else if (fit.mask === 'gold') {
    // Kantig facettierte Goldmaske (eigener Entwurf: scharfe Wangenkeile, schmale Augenschlitze, Halteband)
    const gold = flatMat(0xf0b429, 0.22, 0.94);
    const goldShade = flatMat(0xc98f16, 0.3, 0.9);
    const slit = flatMat(0x141008, 0.95, 0.05);
    box(head, 0.204, 0.22, 0.032, 0, 0.19, 0.122, gold);
    box(head, 0.144, 0.052, 0.032, 0, 0.066, 0.12, gold);
    box(head, 0.214, 0.026, 0.038, 0, 0.246, 0.13, gold);
    box(head, 0.034, 0.092, 0.038, 0, 0.184, 0.142, gold, -0.14);
    box(head, 0.224, 0.024, 0.236, 0, 0.205, 0, flatMat(0x1a1712, 0.85, 0.1));
    for (const s of [-1, 1]) {
      box(head, 0.056, 0.02, 0.012, s * 0.048, 0.214, 0.139, slit, 0, s * -0.12);
      box(head, 0.048, 0.056, 0.026, s * 0.064, 0.155, 0.136, goldShade, 0, s * 0.32);
      box(head, 0.02, 0.14, 0.032, s * 0.104, 0.185, 0.095, goldShade);
    }
    box(head, 0.072, 0.012, 0.012, 0, 0.106, 0.139, slit);
    box(head, 0.084, 0.016, 0.016, 0, 0.092, 0.136, goldShade);
  } else if (fit.mask === 'clown') {
    // Weißes Gesicht, rote kantige Nase, grüne Haarbüschel links/rechts, schiefes Lächeln
    const whitePaint = flatMat(0xf4f2ec, 0.72, 0.04);
    const noseRed = flatMat(0xe11d48, 0.45, 0.08);
    const hairGreen = flatMat(0x16a34a, 0.86, 0.02);
    const eyeDark = flatMat(0x111827, 0.9, 0.02);
    box(head, 0.208, 0.244, 0.226, 0, 0.18, 0, whitePaint);
    // Kantige rote Keilnase
    const nose = new THREE.Mesh(makeWedgeGeometry(0.044, 0.044, 0.048, 0.5), noseRed);
    nose.position.set(0, 0.165, 0.134);
    head.add(nose);
    // Schiefes aufgemaltes Lächeln & dunkle Augendreiecke
    box(head, 0.044, 0.014, 0.012, -0.028, 0.096, 0.118, noseRed, 0, -0.18);
    box(head, 0.044, 0.014, 0.012, 0.014, 0.102, 0.118, noseRed, 0, 0.12);
    box(head, 0.036, 0.014, 0.012, 0.052, 0.116, 0.118, noseRed, 0, 0.42);
    for (const s of [-1, 1]) {
      box(head, 0.036, 0.032, 0.012, s * 0.048, 0.214, 0.116, eyeDark);
      // Grüne Haarbüschel seitlich aus gestapelten kantigen Blöcken/Keilen
      box(head, 0.058, 0.11, 0.13, s * 0.122, 0.22, -0.005, hairGreen, 0, s * 0.22);
      box(head, 0.048, 0.08, 0.095, s * 0.145, 0.25, -0.015, hairGreen, 0, -s * 0.18);
    }
  } else if (fit.mask === 'harlekin') {
    // Senkrecht schwarz und weiß geteilt, kontrastierende Augen & goldene Träne
    const blackHalf = flatMat(0x14161a, 0.65, 0.08);
    const whiteHalf = flatMat(0xf4f2ec, 0.65, 0.05);
    const goldTear = flatMat(0xf5b82e, 0.25, 0.88);
    box(head, 0.105, 0.244, 0.228, -0.0525, 0.18, 0, blackHalf);
    box(head, 0.105, 0.244, 0.228, 0.0525, 0.18, 0, whiteHalf);
    // Kontrast-Augen & geteilte Lippen
    box(head, 0.042, 0.022, 0.014, -0.046, 0.212, 0.118, whiteHalf);
    box(head, 0.042, 0.022, 0.014, 0.046, 0.212, 0.118, blackHalf);
    box(head, 0.04, 0.014, 0.014, -0.02, 0.105, 0.118, whiteHalf);
    box(head, 0.04, 0.014, 0.014, 0.02, 0.105, 0.118, blackHalf);
    // Goldene Träne unter dem Auge
    const tear = new THREE.Mesh(makeWedgeGeometry(0.02, 0.036, 0.016, 0.5), goldTear);
    tear.position.set(0.046, 0.168, 0.122);
    head.add(tear);
  } else if (fit.mask === 'sturm') {
    // Sturmhaube mit eng anliegender gepanzerter Schutzbrille
    const hood = flatMat(0x282b31, 0.88, 0.03);
    const strap = flatMat(0x16181c, 0.85, 0.04);
    const goggleFrame = flatMat(0x3a4048, 0.45, 0.55);
    const lens = flatMat(0x2a5448, 0.12, 0.78);
    box(head, 0.212, 0.06, 0.228, 0, 0.275, 0, hood);
    box(head, 0.222, 0.034, 0.24, 0, 0.205, 0, strap);
    box(head, 0.194, 0.068, 0.034, 0, 0.205, 0.122, goggleFrame);
    box(head, 0.166, 0.044, 0.014, 0, 0.205, 0.141, lens);
    box(head, 0.022, 0.06, 0.02, 0, 0.205, 0.144, goggleFrame);
    box(head, 0.08, 0.036, 0.016, 0, 0.112, 0.112, strap);
  } else if (fit.mask === 'atem') {
    // Atemschutz-Halbmaske mit zentralem Ventil, Kopfband und zwei seitlichen Filterkartuschen
    const bodyMat = flatMat(0x1f242b, 0.62, 0.2);
    const filterMat = flatMat(0x333942, 0.52, 0.45);
    box(head, 0.218, 0.026, 0.236, 0, 0.135, 0, flatMat(0x14171c, 0.85, 0.08));
    box(head, 0.148, 0.105, 0.07, 0, 0.108, 0.118, bodyMat);
    const noseBridge = new THREE.Mesh(makeWedgeGeometry(0.08, 0.065, 0.055, 0.5), bodyMat);
    noseBridge.position.set(0, 0.168, 0.125);
    head.add(noseBridge);
    box(head, 0.054, 0.054, 0.028, 0, 0.106, 0.158, filterMat);
    for (const s of [-1, 1]) {
      const can = new THREE.Mesh(makeOctaPrismGeometry(0.042, 0.044, 0.055), filterMat);
      can.rotation.z = s * -0.45;
      can.rotation.x = Math.PI / 2;
      can.position.set(s * 0.095, 0.102, 0.148);
      head.add(can);
      const ring = new THREE.Mesh(makeOctaPrismGeometry(0.045, 0.045, 0.012), accent);
      ring.rotation.z = s * -0.45;
      ring.rotation.x = Math.PI / 2;
      ring.position.set(s * 0.105, 0.102, 0.156);
      head.add(ring);
    }
  } else if (fit.mask === 'neonmaske') {
    // Mattschwarz, Augen und Mund NUR als 4 mm dünne Leuchtlinien in der Abzeichenfarbe
    const matteBlack = flatMat(0x0c0d10, 0.92, 0.04);
    const glowLine = new THREE.MeshStandardMaterial({
      color: 0x000000,
      emissive: accentHex,
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.1,
      flatShading: true,
    });
    box(head, 0.214, 0.236, 0.03, 0, 0.184, 0.114, matteBlack);
    box(head, 0.22, 0.24, 0.23, 0, 0.182, 0, matteBlack);
    // 4 mm (0,004 m) Leuchtlinien für Augen & kantiges Grinsen
    for (const s of [-1, 1]) {
      box(head, 0.048, 0.004, 0.006, s * 0.044, 0.212, 0.132, glowLine, 0, s * -0.22);
      box(head, 0.022, 0.004, 0.006, s * 0.06, 0.116, 0.132, glowLine, 0, s * 0.55);
    }
    box(head, 0.088, 0.004, 0.006, 0, 0.104, 0.132, glowLine);
  } else if (fit.mask === 'sonnenbrille') {
    // Hut mit Krempe, dunkle Sonnenbrille, Stoppelbart am Unterkiefer
    const hatMat = flatMat(0x2d2723, 0.84, 0.04);
    const glassMat = flatMat(0x0a0d12, 0.08, 0.72);
    const frameMat = flatMat(0x1f2228, 0.38, 0.6);
    const stubble = flatMat(0x3f332c, 0.96, 0.02);
    // Krempenhut
    box(head, 0.32, 0.016, 0.34, 0, 0.268, 0.012, hatMat, 0.04);
    box(head, 0.218, 0.026, 0.236, 0, 0.288, 0.002, accent);
    box(head, 0.212, 0.082, 0.232, 0, 0.336, 0, hatMat);
    // Dunkle Brille mit Nasensteg & Bügeln
    box(head, 0.03, 0.014, 0.016, 0, 0.208, 0.122, frameMat);
    for (const s of [-1, 1]) {
      box(head, 0.072, 0.042, 0.014, s * 0.048, 0.205, 0.124, glassMat);
      box(head, 0.076, 0.008, 0.016, s * 0.048, 0.224, 0.124, frameMat);
      box(head, 0.01, 0.012, 0.18, s * 0.098, 0.212, 0.035, frameMat);
    }
    // Stoppelbart-Streifen an Kinn, Kiefer und Oberlippe
    box(head, 0.206, 0.068, 0.195, 0, 0.092, 0.02, stubble);
    box(head, 0.075, 0.016, 0.02, 0, 0.128, 0.112, stubble);
  }

  // Schuhe verfeinern
  if (fit.shoes === 'lauf') {
    const sole = flatMat(0xffffff, 0.6, 0.05);
    for (const shin of [rig.leftKnee, rig.rightKnee]) {
      box(shin, 0.118, 0.022, 0.274, 0, -0.49, 0.045, sole);
      box(shin, 0.12, 0.02, 0.2, 0, -0.455, 0.05, accent);
      box(shin, 0.114, 0.036, 0.024, 0, -0.435, -0.072, accent);
    }
  } else if (fit.shoes === 'gummi') {
    const rubber = flatMat(0x23201d, 0.94, 0.02);
    for (const shin of [rig.leftKnee, rig.rightKnee]) {
      box(shin, 0.12, 0.026, 0.276, 0, -0.488, 0.045, rubber);
    }
  } else {
    for (const shin of [rig.leftKnee, rig.rightKnee]) {
      box(shin, 0.118, 0.032, 0.124, 0, -0.39, 0.005, darkMetal);
    }
  }

  // Handschuhe verfeinern
  if (fit.gloves === 'mechanik') {
    for (const hand of [rig.leftHand, rig.rightHand]) {
      box(hand, 0.054, 0.03, 0.092, 0, -0.03, 0, accent);
      box(hand, 0.052, 0.028, 0.086, 0, 0.006, 0, darkMetal);
    }
  } else if (fit.gloves === 'griff') {
    const grip = flatMat(0x28211a, 0.92, 0.02);
    for (const hand of [rig.leftHand, rig.rightHand]) {
      box(hand, 0.048, 0.052, 0.084, 0, -0.052, 0.004, grip);
    }
  }

  // Tragegestell auf dem Rücken: externer Rohrrahmen, Diagonalstrebe, Schulter-/Hüftgurte, Packsack & Schnallen
  if (fit.back === 'tragegestell') {
    const tube = flatMat(0x8a8f95, 0.38, 0.72);
    const strap = flatMat(0x3a3224, 0.88, 0.04);
    const pack = flatMat(0x4c4433, 0.85, 0.02);
    for (const s of [-1, 1]) {
      box(body, 0.024, 0.64, 0.024, s * 0.132, 0.29, -0.17, tube);
      box(body, 0.042, 0.35, 0.018, s * 0.132, 0.38, 0.138, strap);
      box(body, 0.042, 0.018, 0.305, s * 0.132, 0.596, -0.01, strap);
      box(body, 0.022, 0.022, 0.14, s * 0.132, -0.02, -0.23, tube);
    }
    // Brustgurt mit Schnalle
    box(body, 0.26, 0.026, 0.016, 0, 0.34, 0.142, strap);
    box(body, 0.046, 0.032, 0.02, 0, 0.34, 0.146, gunmetal);
    // Querstreben & Diagonale
    for (const y of [0.02, 0.22, 0.42, 0.6]) box(body, 0.285, 0.022, 0.022, 0, y, -0.17, tube);
    box(body, 0.018, 0.38, 0.018, 0, 0.31, -0.17, tube, 0, 0.58);
    // Tragfläche + verzurrter Packsack + Rolle oben
    box(body, 0.285, 0.022, 0.15, 0, -0.02, -0.235, tube);
    box(body, 0.25, 0.28, 0.125, 0, 0.14, -0.242, pack);
    box(body, 0.26, 0.095, 0.11, 0, 0.36, -0.236, strap);
    for (const sx of [-0.08, 0.08]) {
      box(body, 0.022, 0.38, 0.016, sx, 0.22, -0.308, strap);
      box(body, 0.03, 0.03, 0.02, sx, 0.15, -0.312, gunmetal);
    }
  }

  rig.root.traverse((m) => (m.castShadow = true));
  return rig;
}
