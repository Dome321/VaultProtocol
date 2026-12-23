import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MissionDefinition } from '../../core/mission';
import { batchStaticGroup } from './staticBatch';

/**
 * A46 – Kahle Wände beleben (zweite Welle):
 * Gliedert jede leere Wandfläche (> 4 m) in allen Missionen automatisch und z-fighting-frei
 * über `InstancedMesh`-Batches (ca. 18 Draw-Calls gesamt für beliebig große Gebäude):
 * - Pilaster/Wandvorlagen alle ~3,6 m + Sockel
 * - Horizontale Zierleiste bei 2,4 m
 * - Lüftungsgitter, Feuerlöscher-Kästen, Fluchtwegschilder
 * - Infotafeln/Plakate in Missionsfarbe (3 wechselnde Motive)
 * - Steckdosen & Lichtschalter
 */

export interface ReservedWallZone {
  x: number;
  z: number;
  radius: number;
  /** True für 1,2 m hohe Holzpaneele: sperrt nur untere Sockel/Kästen, lässt Zierleiste/Plakate darüber zu. */
  lowerOnly?: boolean;
}

interface MissionPalette {
  bg: string;
  accent: string;
  sub: string;
  sectorTitle: string;
  infoTitle: string;
  ruleTitle: string;
  trimHex: number;
  pilasterHex: number;
}

const MISSION_PALETTES: Record<string, MissionPalette> = {
  'm00-probelauf': {
    bg: '#111c2b',
    accent: '#38bdf8',
    sub: 'TRAININGSANLAGE · SEKTOR A',
    sectorTitle: 'TAKTSCHLEUSE 01',
    infoTitle: 'ÜBUNGSHINWEIS',
    ruleTitle: 'SICHERHEITSZONE',
    trimHex: 0x303b4a,
    pilasterHex: 0x2a3340,
  },
  'm01-lindenhof': {
    bg: '#13211e',
    accent: '#d4af4a',
    sub: 'LINDENHOF BANK AG · FILIALE SÜD',
    sectorTitle: 'SCHALTER & TRESOR',
    infoTitle: 'KUNDENINFORMATION',
    ruleTitle: 'BETRIEBSANWEISUNG',
    trimHex: 0x3e3226,
    pilasterHex: 0x333b48,
  },
  'm02-konvoi': {
    bg: '#1a1f28',
    accent: '#f59e0b',
    sub: 'AUTOBAHNTUNNEL B7 · NOTRUF',
    sectorTitle: 'FLUCHTWEG · 250 M',
    infoTitle: 'TUNNELBETRIEB',
    ruleTitle: 'NOTFALLVERHALTEN',
    trimHex: 0x38414e,
    pilasterHex: 0x2d3440,
  },
  'm03-kronberg': {
    bg: '#171d2e',
    accent: '#e2b758',
    sub: 'PRIVATSAMMLUNG KRONBERG',
    sectorTitle: 'AUSSTELLUNGSFLÜGEL',
    infoTitle: 'SAMMLUNGSARCHIV',
    ruleTitle: 'ALARMSICHERUNG',
    trimHex: 0x453428,
    pilasterHex: 0x313845,
  },
  'm04-sektor4': {
    bg: '#131d29',
    accent: '#ea580c',
    sub: 'ZOLLDEPOT SEKTOR 4 · KAI',
    sectorTitle: 'FRACHTBEREICH C',
    infoTitle: 'ZOLLPROTOKOLL',
    ruleTitle: 'ARBEITSSICHERHEIT',
    trimHex: 0x333c48,
    pilasterHex: 0x2a313c,
  },
  'm05-vandenberg': {
    bg: '#21151d',
    accent: '#d9a441',
    sub: 'PRIVATBANK VANDENBERG',
    sectorTitle: 'VORSTAND & TRESOR',
    infoTitle: 'HAUSORDNUNG',
    ruleTitle: 'ZUTRITTSKONTROLLE',
    trimHex: 0x483126,
    pilasterHex: 0x343944,
  },
  'm06-coldvault': {
    bg: '#0c1d2c',
    accent: '#22d3ee',
    sub: 'KRYO-RECHENZENTRUM COLDVAULT',
    sectorTitle: 'SERVERGANG -12 °C',
    infoTitle: 'KÜHLKREISLAUF',
    ruleTitle: 'ESD-SCHUTZZONE',
    trimHex: 0x243446,
    pilasterHex: 0x1e2938,
  },
  'm07-mirage': {
    bg: '#26121b',
    accent: '#fbbf24',
    sub: 'CASINO GRAND MIRAGE · VIP',
    sectorTitle: 'SALON & KASSA',
    infoTitle: 'ABENDPROGRAMM',
    ruleTitle: 'SICHERHEITSDIENST',
    trimHex: 0x542c33,
    pilasterHex: 0x3b1f29,
  },
  'm08-belvedere': {
    bg: '#14201c',
    accent: '#cbd5e1',
    sub: 'GALERIE BELVEDERE · SAMMLUNG',
    sectorTitle: 'SAAL A · MODERNE',
    infoTitle: 'KURATORIUM',
    ruleTitle: 'BERÜHRUNG VERBOTEN',
    trimHex: 0x3f3328,
    pilasterHex: 0x2f3742,
  },
  'm09-muenzamt': {
    bg: '#1b1d24',
    accent: '#d97706',
    sub: 'STAATLICHES MÜNZAMT NORD',
    sectorTitle: 'PRÄGESTRASSE II',
    infoTitle: 'SCHICHTPLAN',
    ruleTitle: 'GEHÖRSCHUTZPFLICHT',
    trimHex: 0x393f4a,
    pilasterHex: 0x2b313a,
  },
  'm10-reserve': {
    bg: '#121822',
    accent: '#e2bd5a',
    sub: 'BUNDESRESERVE · ZENTRALBAU',
    sectorTitle: 'SICHERHEITSTRAKT',
    infoTitle: 'DIENSTVORSCHRIFT',
    ruleTitle: 'ZWEI-MANN-PRINZIP',
    trimHex: 0x343c48,
    pilasterHex: 0x28303b,
  },
  's01-tankstelle': {
    bg: '#241a18', accent: '#f0b92a', sub: 'TANKSTELLE NORDRING', sectorTitle: 'KRAFTSTOFFPREISE', infoTitle: 'WASCHPROGRAMME', ruleTitle: 'RAUCHEN VERBOTEN',
    trimHex: 0x8a3529, pilasterHex: 0xa9a69c,
  },
  's02-supermarkt': {
    bg: '#17261c', accent: '#e0b23c', sub: 'MARKT AM RING', sectorTitle: 'ANGEBOTE DER WOCHE', infoTitle: 'KUNDENKARTE', ruleTitle: 'PFANDRÜCKGABE',
    trimHex: 0x4d7257, pilasterHex: 0xb0afa3,
  },
  's03-juwelier': {
    bg: '#22151d', accent: '#c8a55a', sub: 'JUWELIER PERLGASSE', sectorTitle: 'TRAURINGE', infoTitle: 'GOLDANKAUF', ruleTitle: 'VIDEOÜBERWACHT',
    trimHex: 0x7c6636, pilasterHex: 0x4a3440,
  },
  's04-pfandhaus': {
    bg: '#241c12', accent: '#d9a441', sub: 'PFANDHAUS KRANICH', sectorTitle: 'ANKAUF UND PFAND', infoTitle: 'GOLDPREIS HEUTE', ruleTitle: 'AUSWEISPFLICHT',
    trimHex: 0x6e5128, pilasterHex: 0x5b4a34,
  },
  's05-elektromarkt': {
    bg: '#101c2a', accent: '#46b4ea', sub: 'ELEKTROMARKT VOLTEK', sectorTitle: 'NEUHEITEN', infoTitle: 'REPARATURSERVICE', ruleTitle: 'VIDEOÜBERWACHT',
    trimHex: 0x3f5f80, pilasterHex: 0x9aa3ac,
  },
  's06-postamt': {
    bg: '#2a2210', accent: '#e8b530', sub: 'POSTAMT SÜDRING', sectorTitle: 'BRIEFMARKEN', infoTitle: 'PAKETGRÖSSEN', ruleTitle: 'BITTE ABSTAND HALTEN',
    trimHex: 0x7e6326, pilasterHex: 0x9c947e,
  },
  's07-stadtbank': {
    bg: '#13231d', accent: '#cfae5e', sub: 'STADTBANK ALTMARKT', sectorTitle: 'ZINSEN AKTUELL', infoTitle: 'ÖFFNUNGSZEITEN', ruleTitle: 'DISKRETION BITTE',
    trimHex: 0x3f5a4f, pilasterHex: 0x8f958c,
  },
  's08-depot': {
    bg: '#1a1f24', accent: '#e0ac45', sub: 'WERTTRANSPORT WEST', sectorTitle: 'TOURENPLAN', infoTitle: 'SCHICHTWECHSEL', ruleTitle: 'WAFFEN ABLEGEN',
    trimHex: 0x4c555b, pilasterHex: 0x6c757a,
  },
  's09-hotel': {
    bg: '#2a1219', accent: '#d9b86c', sub: 'GRANDHOTEL AURELIA', sectorTitle: 'ABENDPROGRAMM', infoTitle: 'ZIMMERSERVICE', ruleTitle: 'BITTE NICHT STÖREN',
    trimHex: 0x7a5e34, pilasterHex: 0x4e2a34,
  },
};

interface Span {
  start: number;
  end: number;
}

interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  ry: number;
  sx: number;
  sy: number;
  sz: number;
}

function subtractIntervals(start: number, end: number, blocked: Span[]): Span[] {
  const sorted = blocked
    .filter((s) => s.end > start && s.start < end)
    .sort((a, b) => a.start - b.start);
  const out: Span[] = [];
  let cursor = start;
  for (const b of sorted) {
    if (b.start > cursor + 0.05) {
      out.push({ start: cursor, end: Math.min(end, b.start) });
    }
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < end - 0.05) out.push({ start: cursor, end });
  return out;
}

function makeVentTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252c36';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#586475';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);
  for (let y = 18; y < 112; y += 11) {
    ctx.fillStyle = '#0f141c';
    ctx.fillRect(16, y, 224, 5);
    ctx.fillStyle = '#475569';
    ctx.fillRect(16, y + 5, 224, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeExitSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0d5e3a';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#ecfdf5';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 84);
  // Piktogramm Tür + Pfeil rechts (rein geometrisch)
  ctx.fillStyle = '#ecfdf5';
  ctx.fillRect(28, 18, 46, 60);
  ctx.fillStyle = '#0d5e3a';
  ctx.fillRect(42, 34, 14, 14);
  ctx.fillRect(36, 48, 12, 22);
  ctx.fillRect(52, 50, 14, 18);
  // Pfeil + Schrift
  ctx.fillStyle = '#ecfdf5';
  ctx.fillRect(92, 42, 34, 12);
  ctx.beginPath();
  ctx.moveTo(126, 30);
  ctx.lineTo(148, 48);
  ctx.lineTo(126, 66);
  ctx.closePath();
  ctx.fill();
  ctx.font = "bold 20px Consolas, 'Barlow Condensed', sans-serif";
  ctx.fillText('NOTAUSGANG', 154, 55);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeMissionPosterTexture(pal: MissionPalette, variant: 0 | 1 | 2): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, 384, 256);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, 364, 236);

  // Farbbalken oben
  ctx.fillStyle = pal.accent;
  ctx.fillRect(10, 10, 364, 42);
  ctx.fillStyle = '#0f172a';
  ctx.font = "bold 20px Consolas, 'Barlow Condensed', sans-serif";
  const title = variant === 0 ? pal.sectorTitle : variant === 1 ? pal.infoTitle : pal.ruleTitle;
  ctx.fillText(title, 24, 38);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = "600 13px 'Barlow Condensed', sans-serif";
  ctx.fillText(pal.sub, 24, 74);

  if (variant === 0) {
    // Schematische Grundriss-/Sektorgrafik
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 94, 152, 126);
    ctx.strokeRect(42, 112, 58, 42);
    ctx.strokeRect(108, 112, 54, 90);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(42, 162, 58, 40);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '14px Consolas, monospace';
    ctx.fillText('ZONE A  [OK]', 196, 120);
    ctx.fillText('ZONE B  [CODE]', 196, 148);
    ctx.fillText('TRESOR  [SICHER]', 196, 176);
    ctx.fillText('NOTRUF  [AKTIV]', 196, 204);
  } else if (variant === 1) {
    // Balken-/Info-Zeilen
    const labels = ['01 KONTROLLE: DURCHGÄNGIG', '02 AUSWEISPFLICHT: AKTIV', '03 KAMERA-NETZ: ONLINE', '04 WACHWECHSEL: 22:00'];
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '15px Consolas, monospace';
    labels.forEach((lbl, i) => {
      ctx.fillStyle = pal.accent;
      ctx.fillRect(26, 102 + i * 32, 10, 14);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(lbl, 46, 115 + i * 32);
    });
  } else {
    // Warnsymbol & Sicherheitsregel
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(76, 106);
    ctx.lineTo(122, 198);
    ctx.lineTo(30, 198);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.font = 'bold 40px Consolas, monospace';
    ctx.fillText('!', 65, 184);
    ctx.fillStyle = '#f1f5f9';
    ctx.font = "bold 16px 'Barlow Condensed', sans-serif";
    ctx.fillText('ZUTRITT GEREGELT', 148, 128);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px Consolas, monospace';
    ctx.fillText('SCHLÜSSELKARTE BEREITHALTEN', 148, 162);
    ctx.fillText('SICHTKONTAKT BEWAHREN', 148, 190);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Flache Wandstücke, die breiter als eine Pfeilerlücke hängen: Mitte (x, z) und halbe Breite. */
const HANGINGS: Record<string, readonly (readonly [x: number, z: number, half: number])[]> = {
  'm00-probelauf': [[2.2, -10.24, 1.1]],
  'm01-lindenhof': [[14.83, 6.4, 0.74]],
  'm02-konvoi': [[-7.75, -50, 0.46], [-7.75, -10, 0.46], [-7.75, 10, 0.46], [-7.75, 50, 0.46]],
  'm05-vandenberg': [[-8.2, -3.83, 0.24]],
  's07-stadtbank': [[-4, 10.17, 0.24]],
  's08-depot': [[-15.82, 19.6, 1]],
  's03-juwelier': [[-4.5, 10.17, 0.24]],
  's05-elektromarkt': [[-6.5, 14.17, 0.24]],
};

function addBoxInstances(
  parent: THREE.Group,
  list: InstanceTransform[],
  material: THREE.Material,
  castShadow = false,
): void {
  if (list.length === 0) return;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const inst = new THREE.InstancedMesh(geo, material, list.length);
  inst.castShadow = castShadow;
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, t.ry, 0);
    dummy.scale.set(t.sx, t.sy, t.sz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
}

function addPlaneInstances(
  parent: THREE.Group,
  list: InstanceTransform[],
  material: THREE.Material,
): void {
  if (list.length === 0) return;
  const geo = new THREE.PlaneGeometry(1, 1);
  const inst = new THREE.InstancedMesh(geo, material, list.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, t.ry, 0);
    dummy.scale.set(t.sx, t.sy, 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
}

export function buildMissionWallDetails(
  mission: MissionDefinition,
  reservedZones: ReservedWallZone[],
): THREE.Group {
  const root = new THREE.Group();
  const mid = mission.id;
  const pal = MISSION_PALETTES[mid] ?? MISSION_PALETTES['m01-lindenhof'];

  const floors = mission.blocks.filter((b) => b.kind === 'floor' && !b.spawnOn);
  const walls = mission.blocks.filter((b) => b.kind === 'wall' && !b.spawnOn);
  const doorsAndVaults = mission.blocks.filter(
    (b) => (b.kind === 'door' || b.kind === 'vaultDoor') && !b.spawnOn,
  );
  const baseY = floors[0] ? floors[0].pos.y + floors[0].size.y / 2 : 0;
  const tallProps = mission.blocks.filter(
    (b) => b.kind === 'prop' && !b.spawnOn && b.pos.y + b.size.y / 2 - baseY > 1.15,
  );

  const hasFloorAt = (px: number, pz: number): boolean =>
    floors.some(
      (f) =>
        Math.abs(px - f.pos.x) <= f.size.x / 2 + 0.3 &&
        Math.abs(pz - f.pos.z) <= f.size.z / 2 + 0.3,
    );

  /** Straßenseite: Steckdosen, Fluchtwegschilder und Zierleisten gehören nur nach drinnen. Bei den Karten mit Hof (s…) reicht die Außenwand über die Hoffläche hinaus. */
  const isStreet = (px: number, pz: number): boolean => {
    const at = floors.filter((f) => Math.abs(px - f.pos.x) <= f.size.x / 2 + 0.02 && Math.abs(pz - f.pos.z) <= f.size.z / 2 + 0.02);
    return (at.length > 0 || mid.startsWith('s')) && at.every((f) => f.id?.startsWith('roadFloor'));
  };

  // Batch-Listen für minimalen Draw-Call-Overhead
  const pilasters: InstanceTransform[] = [];
  const plinths: InstanceTransform[] = [];
  const trims: InstanceTransform[] = [];
  const ventFrames: InstanceTransform[] = [];
  const ventFaces: InstanceTransform[] = [];
  const fireBoxes: InstanceTransform[] = [];
  const fireGlass: InstanceTransform[] = [];
  const fireTanks: InstanceTransform[] = [];
  const fireNozzles: InstanceTransform[] = [];
  const exitFrames: InstanceTransform[] = [];
  const exitFaces: InstanceTransform[] = [];
  const posterFrames: InstanceTransform[] = [];
  const posterFaces: [InstanceTransform[], InstanceTransform[], InstanceTransform[]] = [[], [], []];
  const outletPlates: InstanceTransform[] = [];
  const switchDots: InstanceTransform[] = [];
  const hangings = HANGINGS[mid] ?? [];
  const extinguisherCoords: { x: number; z: number }[] = [];
  const hasNearExtinguisher = (px: number, pz: number): boolean =>
    extinguisherCoords.some((c) => Math.hypot(c.x - px, c.z - pz) < 12.0);

  for (let wi = 0; wi < walls.length; wi++) {
    const w = walls[wi];
    if (w.look) continue; // A53: Keine Pilaster, Leisten, Poster oder Schalter an Glas-/Offen-Öffnungen
    const alongX = w.size.x >= w.size.z;
    const len = alongX ? w.size.x : w.size.z;
    const thick = alongX ? w.size.z : w.size.x;
    const height = w.size.y;
    const maxHoriz = Math.max(w.size.x, w.size.z);

    // Nur Wände > 4 m und ab Raumhöhe 2,2 m gliedern (keine niedrigen Mäuerchen/Riesenzäune > 65 m mit Schaltern)
    if (len < 4.0 || height < 2.2) continue;
    const isOuterYardWall =
      (maxHoriz >= 60 && height >= 4.5) ||
      (mid === 'm01-lindenhof' && w.pos.z < -12.1) ||
      (mid === 'm04-sektor4' && (w.pos.z < -22.5 || w.pos.x < -25));

    const tAxisX = alongX ? 1 : 0;
    const tAxisZ = alongX ? 0 : 1;
    const baseWallY = w.pos.y - height / 2;

    for (const dir of [1, -1] as const) {
      const nX = alongX ? 0 : dir;
      const nZ = alongX ? dir : 0;
      const ry = alongX ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      const faceDist = thick / 2;

      // Prüfe ob diese Wandseite an mindestens zwei Punkten über begehbarem Boden liegt (Innenraum/Hof)
      let seesFloor = false;
      for (const frac of [-0.35, 0, 0.35]) {
        const sx = w.pos.x + tAxisX * (len * frac) + nX * (faceDist + 0.55);
        const sz = w.pos.z + tAxisZ * (len * frac) + nZ * (faceDist + 0.55);
        if (hasFloorAt(sx, sz)) {
          seesFloor = true;
          break;
        }
      }
      if (!seesFloor) continue;
      const outside = isOuterYardWall || isStreet(w.pos.x + nX * (faceDist + 0.55), w.pos.z + nZ * (faceDist + 0.55));

      // Sperrbereiche auf dieser Wandseite sammeln (Querwände, Türen, große Möbel, Interaktionen, feste Schilder)
      const blockedFull: Span[] = [];
      const blockedLower: Span[] = [];

      const projectU = (px: number, pz: number): number =>
        (px - w.pos.x) * tAxisX + (pz - w.pos.z) * tAxisZ;
      const distNormal = (px: number, pz: number): number =>
        ((px - w.pos.x) * nX + (pz - w.pos.z) * nZ) - faceDist;

      // 1) Quer- oder Nachbarwände
      for (let oi = 0; oi < walls.length; oi++) {
        if (oi === wi) continue;
        const o = walls[oi];
        const oLenAlongT = alongX ? o.size.x : o.size.z;
        const oLenAlongN = alongX ? o.size.z : o.size.x;
        const dn = (o.pos.x - w.pos.x) * nX + (o.pos.z - w.pos.z) * nZ;
        if (dn + oLenAlongN / 2 > faceDist - 0.05 && dn - oLenAlongN / 2 < faceDist + 0.35) {
          const u = projectU(o.pos.x, o.pos.z);
          blockedFull.push({ start: u - oLenAlongT / 2 - 0.25, end: u + oLenAlongT / 2 + 0.25 });
        }
      }

      // 2) Türen & Tresortüren
      for (const d of doorsAndVaults) {
        const dn = Math.abs(distNormal(d.pos.x, d.pos.z));
        if (dn < 0.7) {
          const dSpanT = alongX ? d.size.x : d.size.z;
          const u = projectU(d.pos.x, d.pos.z);
          blockedFull.push({ start: u - dSpanT / 2 - 0.35, end: u + dSpanT / 2 + 0.35 });
        }
      }

      // 3) Hohe Schränke / Monitorwände / Server nahe der Wandfläche
      for (const p of tallProps) {
        const dn = distNormal(p.pos.x, p.pos.z);
        const pHalfN = (alongX ? p.size.z : p.size.x) / 2;
        if (dn - pHalfN < 0.65 && dn + pHalfN > -0.1) {
          const pSpanT = alongX ? p.size.x : p.size.z;
          const u = projectU(p.pos.x, p.pos.z);
          blockedLower.push({ start: u - pSpanT / 2 - 0.3, end: u + pSpanT / 2 + 0.3 });
        }
      }

      // 4) Interaktionen (Schalter, Stromkästen, Terminals etc.)
      for (const it of mission.interactables) {
        const dn = distNormal(it.pos.x, it.pos.z);
        if (dn > -0.3 && dn < 0.9) {
          const u = projectU(it.pos.x, it.pos.z);
          blockedLower.push({ start: u - 0.75, end: u + 0.75 });
        }
      }

      // 5) Externe Markenschilder / Whiteboards / Holzpaneele
      for (const rz of reservedZones) {
        const dn = distNormal(rz.x, rz.z);
        if (dn > -0.4 && dn < 0.85) {
          const u = projectU(rz.x, rz.z);
          if (rz.lowerOnly) {
            blockedLower.push({ start: u - rz.radius, end: u + rz.radius });
          } else {
            blockedFull.push({ start: u - rz.radius, end: u + rz.radius });
          }
        }
      }

      const margin = 0.45;
      const openForTrim = subtractIntervals(-len / 2 + margin, len / 2 - margin, blockedFull);
      const openForDecor = subtractIntervals(
        -len / 2 + margin,
        len / 2 - margin,
        [...blockedFull, ...blockedLower],
      );

      const toWorld = (u: number, y: number, offN: number, sx: number, sy: number, sz: number): InstanceTransform => ({
        x: w.pos.x + tAxisX * u + nX * (faceDist + offN),
        y: baseWallY + y,
        z: w.pos.z + tAxisZ * u + nZ * (faceDist + offN),
        ry,
        sx,
        sy,
        sz,
      });

      // Horizontale Zierleiste (2,4 m), Sockel (4,5 cm) & Deckenabschluss (Höhe - 5 cm) auf allen freien Teilstücken
      const trimY = Math.min(2.4, height - 0.28);
      if (trimY > 1.8 && !outside) {
        for (const seg of openForTrim) {
          const segLen = seg.end - seg.start;
          if (segLen < 1.0) continue;
          const midU = (seg.start + seg.end) / 2;
          trims.push(toWorld(midU, trimY, 0.022, segLen, 0.075, 0.038));
          if (height >= 2.8) {
            trims.push(toWorld(midU, height - 0.05, 0.024, segLen, 0.085, 0.044));
          }
          plinths.push(toWorld(midU, 0.045, 0.02, segLen, 0.09, 0.036));
        }
      }

      // Pilaster alle ~3,6 m in offenen Strecken (>= 2,4 m) + gezielte Deko-Buchten dazwischen
      const pilasterH = Math.min(height - 0.04, 4.46);
      let detailSeq = 0;

      for (const seg of openForDecor) {
        const segLen = seg.end - seg.start;
        if (segLen < 1.8) continue;

        const step = 3.6;
        const count = Math.max(0, Math.floor((segLen - 1.2) / step));
        const pilUs: number[] = [];

        if (count >= 1) {
          const totalSpan = count * step;
          const u0 = (seg.start + seg.end - totalSpan) / 2;
          for (let k = 0; k <= count; k++) {
            const pu = u0 + k * step;
            if (pu > seg.start + 0.35 && pu < seg.end - 0.35) {
              pilUs.push(pu);
              // Pilaster leicht vor der Zierleiste (offN = 0.047, Tiefe 0.09 -> Rückseite exakt bei +0.002)
              const pil = toWorld(pu, pilasterH / 2, 0.047, 0.22, pilasterH, 0.09);
              // Hängt hier eine Tafel oder Uhr, entfällt der Pfeiler, sonst schnitte er sie durch
              if (hangings.some(([x, z, half]) => Math.hypot(pil.x - x, pil.z - z) < half + 0.2)) continue;
              pilasters.push(pil);
              plinths.push(toWorld(pu, 0.07, 0.056, 0.26, 0.14, 0.108));
            }
          }
        }

        if (outside) continue;

        // Wandbuchten zwischen den Pilastern ermitteln (oder ganzes Teilstück)
        const bayEdges = [seg.start, ...pilUs, seg.end];
        for (let bi = 0; bi < bayEdges.length - 1; bi++) {
          const b0 = bayEdges[bi] + (bi === 0 ? 0.25 : 0.35);
          const b1 = bayEdges[bi + 1] - (bi === bayEdges.length - 2 ? 0.25 : 0.35);
          const bw = b1 - b0;
          if (bw < 1.25) continue;
          const bu = (b0 + b1) / 2;

          // Steckdose (y = 0.36) + Lichtschalter (y = 1.28) deutlich sparsamer (max. alle 3 Buchten)
          if ((wi * 2 + bi + detailSeq) % 3 === 0 && bw >= 1.7) {
            outletPlates.push(toWorld(b0 + 0.28, 0.36, 0.011, 0.14, 0.085, 0.018));
            outletPlates.push(toWorld(b0 + 0.28, 1.28, 0.011, 0.095, 0.095, 0.018));
            switchDots.push(toWorld(b0 + 0.28, 1.3, 0.022, 0.02, 0.012, 0.006));
          }

          // Variierte Hauptelemente (#76 #4): höchstens ein Feuerlöscher je Raum (Abstand >= 12 m)
          const slot = (wi * 5 + detailSeq * 3 + (dir > 0 ? 0 : 2)) % 5;
          detailSeq++;
          const midPtX = w.pos.x + tAxisX * bu + nX * faceDist;
          const midPtZ = w.pos.z + tAxisZ * bu + nZ * faceDist;

          if (slot === 0 && bw >= 1.85) {
            // Infotafel / Plakat in Missionsfarbe (y = 1.62)
            const pVar = ((wi + bi) % 3) as 0 | 1 | 2;
            posterFrames.push(toWorld(bu, 1.62, 0.018, 1.16, 0.76, 0.032));
            posterFaces[pVar].push(toWorld(bu, 1.62, 0.036, 1.08, 0.68, 1));
          } else if (slot === 1 && !hasNearExtinguisher(midPtX, midPtZ)) {
            extinguisherCoords.push({ x: midPtX, z: midPtZ });
            fireBoxes.push(toWorld(bu, 1.25, 0.072, 0.38, 0.56, 0.14));
            fireTanks.push(toWorld(bu, 1.21, 0.085, 0.15, 0.38, 0.11));
            fireNozzles.push(toWorld(bu, 1.43, 0.09, 0.08, 0.06, 0.06));
            fireGlass.push(toWorld(bu, 1.25, 0.145, 0.28, 0.44, 0.012));
          } else if (slot === 2) {
            const exitY = Math.min(height - 0.3, 2.66);
            exitFrames.push(toWorld(bu, exitY, 0.024, 0.5, 0.2, 0.044));
            exitFaces.push(toWorld(bu, exitY, 0.048, 0.46, 0.17, 1));
          } else if (slot === 3 && height >= 2.95) {
            const ventY = Math.min(height - 0.3, 2.72);
            ventFrames.push(toWorld(bu, ventY, 0.016, 0.56, 0.28, 0.028));
            ventFaces.push(toWorld(bu, ventY, 0.032, 0.52, 0.24, 1));
          } else if (bw >= 2.4 && (wi + bi) % 2 === 1) {
            // Einzelne ruhige Wartungsklappe unten, übrige Flächen bleiben sauber
            ventFrames.push(toWorld(bu, 0.42, 0.016, 0.48, 0.24, 0.026));
            ventFaces.push(toWorld(bu, 0.42, 0.031, 0.44, 0.2, 1));
          }
        }
      }
    }
  }

  // Materialien für alle Instanced-Batches (alle mit flatShading / polygonOffset gegen Flackern)
  const pilasterMat = new THREE.MeshStandardMaterial({
    color: pal.pilasterHex,
    roughness: 0.76,
    metalness: 0.12,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: pal.trimHex,
    roughness: 0.68,
    metalness: 0.18,
    flatShading: true,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x1c222b,
    roughness: 0.58,
    metalness: 0.42,
    flatShading: true,
  });
  const ventTex = makeVentTexture();
  const ventFaceMat = new THREE.MeshStandardMaterial({
    map: ventTex,
    roughness: 0.55,
    metalness: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const fireBoxMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.46,
    metalness: 0.32,
    flatShading: true,
  });
  const fireTankMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.35,
    metalness: 0.4,
    flatShading: true,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.3,
    metalness: 0.8,
    flatShading: true,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const exitTex = makeExitSignTexture();
  const exitFaceMat = new THREE.MeshStandardMaterial({
    map: exitTex,
    emissive: 0x10b981,
    emissiveMap: exitTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const outletMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee9,
    roughness: 0.52,
    metalness: 0.08,
    flatShading: true,
  });
  const switchDotMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  addBoxInstances(root, pilasters, pilasterMat, false);
  addBoxInstances(root, plinths, slateMat, false);
  addBoxInstances(root, trims, trimMat, false);
  addBoxInstances(root, ventFrames, slateMat, false);
  addPlaneInstances(root, ventFaces, ventFaceMat);
  addBoxInstances(root, fireBoxes, fireBoxMat, false);
  addBoxInstances(root, fireTanks, fireTankMat, false);
  addBoxInstances(root, fireNozzles, brassMat, false);
  addBoxInstances(root, fireGlass, glassMat, false);
  addBoxInstances(root, exitFrames, slateMat, false);
  addPlaneInstances(root, exitFaces, exitFaceMat);
  addBoxInstances(root, posterFrames, slateMat, false);
  const totalPosters = posterFaces[0].length + posterFaces[1].length + posterFaces[2].length;
  if (totalPosters > 0) {
    // Alle 3 Plakatvarianten in einen gemeinsamen 1152×256-Atlas packen = 1 Draw-Call statt 3!
    const atlas = document.createElement('canvas');
    atlas.width = 384 * 3;
    atlas.height = 256;
    const actx = atlas.getContext('2d')!;
    for (let v = 0; v < 3; v++) {
      const t = makeMissionPosterTexture(pal, v as 0 | 1 | 2);
      const src = t.image as HTMLCanvasElement;
      actx.drawImage(src, v * 384, 0);
      t.dispose();
    }
    const atlasTex = new THREE.CanvasTexture(atlas);
    atlasTex.colorSpace = THREE.SRGBColorSpace;
    const posterMat = new THREE.MeshStandardMaterial({
      map: atlasTex,
      roughness: 0.45,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const basePlane = new THREE.PlaneGeometry(1, 1);
    const posterGeos: THREE.BufferGeometry[] = [];
    const dummy = new THREE.Object3D();
    for (let v = 0; v < 3; v++) {
      const u0 = v / 3;
      const u1 = (v + 1) / 3;
      for (const tr of posterFaces[v]) {
        const g = basePlane.clone();
        const uv = g.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
        dummy.position.set(tr.x, tr.y, tr.z);
        dummy.rotation.set(0, tr.ry, 0);
        dummy.scale.set(tr.sx, tr.sy, 1);
        dummy.updateMatrix();
        g.applyMatrix4(dummy.matrix);
        posterGeos.push(g);
      }
    }
    basePlane.dispose();
    const mergedPosters = mergeGeometries(posterGeos, false);
    for (const pg of posterGeos) pg.dispose();
    if (mergedPosters) root.add(new THREE.Mesh(mergedPosters, posterMat));
  }
  addBoxInstances(root, outletPlates, outletMat, false);
  addBoxInstances(root, switchDots, switchDotMat, false);
  exitFaceMat.userData.dynamicMat = true;
  root.userData.exitFaceMat = exitFaceMat;
  batchStaticGroup(root, { includeInstanced: true, mergeVertexColors: true, mergeMetalIntoMatte: true, preserveLocalOrigin: true });

  return root;
}
