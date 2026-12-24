import { WEB } from '../edition';
import * as THREE from 'three';
import type { Vec3 } from '../core/math';
import type { MissionDefinition } from '../core/mission';
import { batchStaticGroup } from './models/staticBatch';
import { configureTexture } from './materials';

/**
 * Alarm- und Kampf-VFX-System (A49 + A67):
 * - Mündungsrauch: 2–4 weiche unregelmäßige 128-px-Wolken pro Schuss (0,6 s Aufstieg & Drehung),
 *   bei Schalldämpfer mehr Rauch / kein Blitz; bei > 8 Schüssen in 1,5 s dünner 2-s-Rauchfaden.
 * - Mündungsfeuer: 3 waffenspezifische Formen (Pistole kurz-rund, Gewehr 3-zackig, Flinte breiter Kegel),
 *   35 ms Dauer + genau ein wiederverwendetes PointLight.
 * - Einschläge je Material (`plaster`, `concrete`, `wood`, `metal`, `glass`), max. 60 Einschusslöcher (1 Atlas-Draw-Call).
 * - Leuchtspur + Luftflimmern nur bei jedem 3. Schuss (50 ms).
 * - Alles streng gepoolt & per Instancing gebündelt: maximal ≤ 12 Zeichenaufrufe auch im Dauerfeuer.
 */

export type ImpactSurface = 'plaster' | 'concrete' | 'wood' | 'metal' | 'glass';
export type MuzzleShape = 'pistol' | 'rifle' | 'shotgun';

/** Farbe der Betäubungsladungen (Web-Fassung). */
export const STUN_COLOR = 0x8fe6ff;
export const MAX_CASINGS = 40;
export const MAX_DECALS = 1200;
export const MAX_SMOKE = 72;
export const MAX_DEBRIS = 72;
export const MAX_SHIMMER = 12;
export const MAX_TRACERS = 16;
export const MAX_FLASHES = 6;
export const MAX_EXPLOSIONS = 6;
export const MAX_ARCS = 10;
export const MAX_LASERS = WEB ? 16 : 6;

export const MUZZLE_FLASH_DURATION = 0.05; // 50 ms
/** So lange klingt der Lichtschein im Raum nach (s). */
const MUZZLE_LIGHT_DURATION = 0.09;
export const SMOKE_PUFF_DURATION = 0.6; // 0,6 s
export const TRACER_DURATION = 0.05; // 50 ms
export const SUSTAINED_FIRE_WINDOW = 1.5;
export const SUSTAINED_FIRE_THRESHOLD = 8;
export const SMOKE_RIBBON_DURATION = 2.0;

const SURFACE_INDEX: Record<ImpactSurface, number> = {
  plaster: 0,
  concrete: 1,
  wood: 2,
  metal: 3,
  glass: 4,
};

export function resolveMuzzleShape(cls?: string): MuzzleShape {
  if (cls === 'shotgun') return 'shotgun';
  if (cls === 'rifle' || cls === 'sniper' || cls === 'lmg' || cls === 'smg') return 'rifle';
  return 'pistol';
}

const flashTexCache = new Map<MuzzleShape, THREE.CanvasTexture>();
function getMuzzleFlashTexture(shape: MuzzleShape): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const hit = flashTexCache.get(shape);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(255, 254, 236, 1.0)');
  g.addColorStop(0.32, WEB ? 'rgba(125, 228, 255, 0.92)' : 'rgba(255, 214, 112, 0.92)');
  g.addColorStop(0.68, WEB ? 'rgba(40, 150, 255, 0.42)' : 'rgba(255, 126, 28, 0.42)');
  g.addColorStop(1.0, WEB ? 'rgba(0, 90, 255, 0.0)' : 'rgba(255, 70, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();

  if (shape === 'pistol') {
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const r = i % 2 === 0 ? 40 : 28;
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else if (shape === 'rifle') {
    const pts = 12;
    for (let i = 0; i < pts; i++) {
      const a = (i * Math.PI * 2) / pts;
      const isMainProng = i === 0 || i === 4 || i === 8;
      const r = isMainProng ? 61 : i % 2 === 0 ? 34 : 16;
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else {
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI * 2) / 14;
      const r = 46 + ((i * 7) % 15);
      const x = 64 + Math.cos(a) * r * 1.15;
      const y = 64 + Math.sin(a) * r * 0.92;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  flashTexCache.set(shape, tex);
  return tex;
}

let smokeTexCache: THREE.CanvasTexture | null = null;
/** 128-px-Rauchtextur mit unregelmäßigem ausgefranstem Rand (niemals ein einfacher Kreis). */
function getSmokePuffTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (smokeTexCache) return smokeTexCache;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  const lobes: readonly [number, number, number, number][] = [
    [62, 64, 34, 0.34],
    [48, 52, 26, 0.28],
    [80, 56, 25, 0.26],
    [54, 80, 27, 0.25],
    [76, 76, 24, 0.22],
    [65, 42, 21, 0.2],
  ];
  for (const [cx, cy, r, alpha] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    grad.addColorStop(0.0, `rgba(232, 238, 245, ${alpha})`);
    grad.addColorStop(0.55, `rgba(205, 214, 224, ${alpha * 0.52})`);
    grad.addColorStop(1.0, 'rgba(180, 190, 202, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const wobble = 0.72 + Math.sin(a * 3 + cx) * 0.18 + Math.cos(a * 5 + cy) * 0.1;
      const px = cx + Math.cos(a) * r * wobble;
      const py = cy + Math.sin(a) * r * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  smokeTexCache = tex;
  return tex;
}

let impactAtlasCache: THREE.CanvasTexture | null = null;
/** 5-Felder-Atlas (640 × 128) für Putz, Beton, Holz, Metall und Glas-Sprung in einem Draw Call. */
function getImpactAtlasTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (impactAtlasCache) return impactAtlasCache;

  const tile = 128;
  const c = document.createElement('canvas');
  c.width = tile * 5;
  c.height = tile;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  const kinds: ImpactSurface[] = ['plaster', 'concrete', 'wood', 'metal', 'glass'];
  kinds.forEach((kind, idx) => {
    ctx.save();
    ctx.translate(idx * tile + 64, 64);
    if (kind === 'plaster') {
      ctx.fillStyle = 'rgba(235, 238, 240, 0.88)';
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.15;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 18, Math.sin(a) * 18, 9, 6, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#2c3036';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'concrete') {
      ctx.fillStyle = 'rgba(138, 146, 158, 0.78)';
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 18, Math.sin(a) * 18, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#0a0d12';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'wood') {
      ctx.strokeStyle = 'rgba(208, 152, 92, 0.9)';
      ctx.lineWidth = 4.5;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + (i % 2 ? 0.18 : -0.14);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 9, Math.sin(a) * 9);
        ctx.lineTo(Math.cos(a) * 36, Math.sin(a) * 36);
        ctx.stroke();
      }
      ctx.fillStyle = '#120c08';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'metal') {
      ctx.strokeStyle = 'rgba(218, 229, 245, 0.92)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(14, 18, 24, 0.96)';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(212, 240, 255, 0.92)';
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 + (i % 2 ? 0.1 : -0.12);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 50, Math.sin(a) * 50);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(14, 24, 38, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  const tex = configureTexture(new THREE.CanvasTexture(c), true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  impactAtlasCache = tex;
  return tex;
}

/** Erzeugt eine waffenspezifische Mündungsfeuer-Gruppe (für Wachen, Polizei, Koop-Mitspieler). */
export function createMuzzleStarGroup(scale = 1, shape: MuzzleShape = 'pistol'): THREE.Group {
  const g = new THREE.Group();
  const tex = getMuzzleFlashTexture(shape);
  const mat = new THREE.MeshBasicMaterial({
    map: tex ?? undefined,
    color: WEB ? STUN_COLOR : 0xffdf7a,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const w = shape === 'shotgun' ? 0.28 * scale : shape === 'rifle' ? 0.24 * scale : 0.16 * scale;
  const h = shape === 'rifle' ? 0.26 * scale : 0.2 * scale;
  const planeGeo = new THREE.PlaneGeometry(w, h);
  for (let i = 0; i < 3; i++) {
    const q = new THREE.Mesh(planeGeo, mat);
    q.rotation.y = Math.PI / 2;
    q.rotation.x = (i * Math.PI) / 3;
    g.add(q);
  }
  batchStaticGroup(g, { preserveLocalOrigin: true });
  return g;
}

function makeMuzzleFlashCrossGeometry(shape: MuzzleShape): THREE.BufferGeometry {
  const w = shape === 'shotgun' ? 0.36 : shape === 'rifle' ? 0.28 : 0.16;
  const h = shape === 'shotgun' ? 0.28 : shape === 'rifle' ? 0.24 : 0.16;
  const planes: THREE.BufferGeometry[] = [];

  if (shape === 'pistol') {
    // Kurz und rund: kompakte Kreuz-Finnen + frontale Scheibe
    for (let i = 0; i < 2; i++) {
      const p = new THREE.PlaneGeometry(w, h);
      p.rotateY(Math.PI / 2);
      p.translate(0, 0, w * 0.32);
      p.rotateZ((i * Math.PI) / 2);
      planes.push(p);
    }
    const front = new THREE.PlaneGeometry(0.16, 0.16);
    front.translate(0, 0, 0.04);
    planes.push(front);
  } else if (shape === 'rifle') {
    // Gewehr: drei ausgeprägte seitliche Zacken (0°, 120°, 240°) + Stirn-Zacken
    for (let i = 0; i < 3; i++) {
      const p = new THREE.PlaneGeometry(w, h);
      p.rotateY(Math.PI / 2);
      p.translate(0, h * 0.12, w * 0.42);
      p.rotateZ((i * Math.PI * 2) / 3);
      planes.push(p);
    }
    const front = new THREE.PlaneGeometry(0.26, 0.26);
    front.translate(0, 0, 0.03);
    planes.push(front);
  } else {
    // Flinte: breiter Kegel + gekreuzte breite Blast-Finnen
    const cone = new THREE.CylinderGeometry(0.18, 0.025, 0.34, 8, 1, true);
    const cuv = cone.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < cuv.count; k++) {
      // Mündungsansatz (v=0) in die helle Texturmitte, breiter Kegelrand nach außen
      const v = cuv.getY(k);
      cuv.setXY(k, 0.5 + (cuv.getX(k) - 0.5) * 0.25, 0.5 + v * 0.46);
    }
    cone.rotateX(Math.PI / 2);
    cone.translate(0, 0, 0.17);
    planes.push(cone);
    for (let i = 0; i < 3; i++) {
      const p = new THREE.PlaneGeometry(w, h);
      p.rotateY(Math.PI / 2);
      p.translate(0, 0, w * 0.42);
      p.rotateZ((i * Math.PI) / 3);
      planes.push(p);
    }
  }

  const posList: number[] = [];
  const uvList: number[] = [];
  const idxList: number[] = [];
  let vOffset = 0;
  for (const g of planes) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const idx = g.index!;
    for (let k = 0; k < pos.count; k++) {
      posList.push(pos.getX(k), pos.getY(k), pos.getZ(k));
      uvList.push(uv.getX(k), uv.getY(k));
    }
    for (let k = 0; k < idx.count; k++) {
      idxList.push(vOffset + idx.getX(k));
    }
    vOffset += pos.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(posList, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvList, 2));
  merged.setIndex(idxList);
  merged.computeVertexNormals();
  return merged;
}

// ── Alarm-Rundumleuchten (2–4 pro Mission) ──────────────────────────────────

interface BeaconEntry {
  domeIndex: number;
  spot: THREE.SpotLight | null;
  target: THREE.Object3D | null;
  baseX: number;
  baseZ: number;
  phase: number;
  isAmber: boolean;
}

export class AlarmBeaconSystem {
  readonly group = new THREE.Group();
  private readonly beacons: BeaconEntry[] = [];
  private readonly domeInst: THREE.InstancedMesh;
  private readonly domeColorTmp = new THREE.Color();
  private alarmBlend = 0;

  /** Lage der Alarmleuchten; die Szene hängt sie bis zur Decke ab. */
  readonly spots: readonly { x: number; y: number; z: number }[];

  constructor(mission: MissionDefinition) {
    const spots: { x: number; y: number; z: number }[] = [];
    const mid = mission.id;
    // Deckenhöhe des Erdgeschosses
    const ceilY =
      mid === 'm02-konvoi'
        ? 4.78
        : mid === 'm00-probelauf'
          ? 3.42
          : mid === 'm06-coldvault'
            ? 3.32
            : mid === 'm03-kronberg' || mid === 'm05-vandenberg'
              ? 3.12
              : mid === 'm07-mirage'
                ? 3.52
                : mid === 'm08-belvedere'
                  ? 3.92
                  : mid === 'm09-muenzamt' || mid === 'm10-reserve'
                    ? 4.42
                    : 2.92;

    if (mid === 'm02-konvoi') {
      spots.push({ x: -7.55, y: 2.8, z: -26 }, { x: 7.55, y: 2.8, z: 8 }, { x: -7.55, y: 2.8, z: 36 });
    } else if (mid === 'm04-sektor4') {
      spots.push({ x: 19.5, y: 3.1, z: -15 }, { x: 3.5, y: 3.5, z: -4 }, { x: -9.5, y: 3.5, z: 8 });
    } else {
      for (const ab of mission.alarmButtons ?? []) {
        if (spots.length < 2) spots.push({ x: ab.x, y: Math.min(ceilY, 2.75), z: ab.z });
      }
      for (const z of mission.lightZones) {
        if (spots.length >= 3) break;
        if (z.level < 0.35) continue;
        if (spots.some((s) => Math.hypot(s.x - z.pos.x, s.z - z.pos.z) < 6)) continue;
        spots.push({ x: z.pos.x, y: ceilY - 0.08, z: z.pos.z });
      }
      if (spots.length < 2) {
        spots.push({ x: -4, y: ceilY - 0.08, z: -4 }, { x: 4, y: ceilY - 0.08, z: 4 });
      }
    }

    const baseGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.07, 8);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1d232b, roughness: 0.45, metalness: 0.65 });
    const domeGeo = new THREE.CylinderGeometry(0.105, 0.125, 0.16, 8);
    const domeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const usedSpots = spots.slice(0, 4);
    this.spots = usedSpots;
    const baseInst = new THREE.InstancedMesh(baseGeo, baseMat, usedSpots.length);
    this.domeInst = new THREE.InstancedMesh(domeGeo, domeMat, usedSpots.length);
    const dummy = new THREE.Object3D();

    usedSpots.forEach((s, idx) => {
      const isAmber = idx % 2 === 1;
      const col = isAmber ? 0xff8a1f : 0xff2a24;

      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      baseInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(s.x, s.y - 0.11, s.z);
      dummy.updateMatrix();
      this.domeInst.setMatrixAt(idx, dummy.matrix);
      this.domeColorTmp.setHex(isAmber ? 0x452208 : 0x4a0f12);
      this.domeInst.setColorAt(idx, this.domeColorTmp);

      let spot: THREE.SpotLight | null = null;
      let target: THREE.Object3D | null = null;
      if (idx < 2) {
        spot = new THREE.SpotLight(col, 0, 18, Math.PI * 0.3, 1, 1.4);
        spot.position.set(s.x, s.y - 0.15, s.z);
        spot.castShadow = false;
        target = new THREE.Object3D();
        target.position.set(s.x + 4, 1.2, s.z);
        spot.target = target;
        this.group.add(spot, target);
      }

      this.beacons.push({
        domeIndex: idx,
        spot,
        target,
        baseX: s.x,
        baseZ: s.z,
        phase: idx * 1.9,
        isAmber,
      });
    });
    baseInst.instanceMatrix.needsUpdate = true;
    this.domeInst.instanceMatrix.needsUpdate = true;
    if (this.domeInst.instanceColor) this.domeInst.instanceColor.needsUpdate = true;
    this.group.add(baseInst, this.domeInst);
  }

  update(dt: number, active: boolean, nowSec: number): { blend: number; pulse: number } {
    const target = active ? 1 : 0;
    const step = dt / 0.6;
    if (this.alarmBlend < target) this.alarmBlend = Math.min(1, this.alarmBlend + step);
    else if (this.alarmBlend > target) this.alarmBlend = Math.max(0, this.alarmBlend - step);

    const pulse = 1 + 0.15 * Math.sin(nowSec * Math.PI * 2);
    let colorDirty = false;
    for (const b of this.beacons) {
      if (this.alarmBlend <= 0.005) {
        this.domeColorTmp.setHex(b.isAmber ? 0x452208 : 0x4a0f12);
        this.domeInst.setColorAt(b.domeIndex, this.domeColorTmp);
        colorDirty = true;
        if (b.spot) b.spot.intensity = 0;
        continue;
      }
      const angle = nowSec * Math.PI * 1.1 + b.phase;
      this.domeColorTmp.setHex(b.isAmber ? 0xff8a1f : 0xff2a24).multiplyScalar(Math.max(0.2, 1.6 * this.alarmBlend * pulse));
      this.domeInst.setColorAt(b.domeIndex, this.domeColorTmp);
      colorDirty = true;
      if (b.spot && b.target) {
        b.spot.intensity = 7 * this.alarmBlend * pulse;
        b.target.position.set(b.baseX + Math.sin(angle) * 7, 1.1, b.baseZ + Math.cos(angle) * 7);
      }
    }
    if (colorDirty && this.domeInst.instanceColor) this.domeInst.instanceColor.needsUpdate = true;
    return { blend: this.alarmBlend, pulse };
  }
}

// ── Gepoolte & per Instancing gebündelte Kampf-VFX ───────────────────────────

interface CasingEntry {
  x: number; y: number; z: number;
  rx: number; ry: number; rz: number;
  vx: number; vy: number; vz: number;
  drx: number; drz: number;
  bounces: number;
  life: number;
}

interface DecalEntry {
  active: boolean;
  /** Bewegliches Teil (Tür, Wagen), an dem das Loch haftet, und die Lage darin. */
  on: THREE.Object3D | null;
  local: THREE.Matrix4 | null;
  tile: number;
  px: number; py: number; pz: number;
  qx: number; qy: number; qz: number; qw: number;
}

interface SmokeEntry {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  rot: number;
  spin: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
  colorHex: number;
  life: number;
  maxLife: number;
}

interface DebrisEntry {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  rx: number; ry: number;
  sx: number; sy: number; sz: number;
  gravity: number;
  bounce: number;
  colorHex: number;
  life: number;
  maxLife: number;
}

interface ShimmerEntry {
  x: number; y: number; z: number;
  len: number;
  qx: number; qy: number; qz: number; qw: number;
  life: number;
  maxLife: number;
}

interface TracerEntry {
  x0: number; y0: number; z0: number;
  x1: number; y1: number; z1: number;
  life: number;
}

interface FlashEntry {
  shape: MuzzleShape;
  x: number; y: number; z: number;
  qx: number; qy: number; qz: number; qw: number;
  scale: number;
  life: number;
}

interface ExplosionEntry {
  x: number; y: number; z: number;
  light: THREE.PointLight;
  life: number;
  maxLife: number;
  targetRadius: number;
}

interface ChainArcEntry {
  pts: Float32Array;
  life: number;
  maxLife: number;
}

interface LaserBeamEntry {
  x: number; y: number; z: number;
  qx: number; qy: number; qz: number; qw: number;
  dist: number;
  life: number;
  maxLife: number;
}

export class CombatVfxPool {
  readonly group = new THREE.Group();

  private readonly casings: CasingEntry[] = [];
  private casingCursor = 0;
  private readonly casingInst: THREE.InstancedMesh;

  private readonly decals: DecalEntry[] = [];
  private decalCursor = 0;
  private readonly riding = new Set<number>();
  private readonly decalInst: THREE.InstancedMesh;
  private readonly decalTileAttr: THREE.InstancedBufferAttribute;
  private readonly decalAlphaAttr: THREE.InstancedBufferAttribute;

  private readonly smokes: SmokeEntry[] = [];
  private smokeCursor = 0;
  private readonly smokeInst: THREE.InstancedMesh;
  private readonly smokeAlphaAttr: THREE.InstancedBufferAttribute;

  private readonly debris: DebrisEntry[] = [];
  private debrisCursor = 0;
  private readonly debrisInst: THREE.InstancedMesh;

  private readonly shimmers: ShimmerEntry[] = [];
  private shimmerCursor = 0;
  private readonly shimmerInst: THREE.InstancedMesh;

  private readonly tracers: TracerEntry[] = [];
  private tracerCursor = 0;
  private readonly tracerLines: THREE.LineSegments;
  private readonly tracerPosAttr: THREE.BufferAttribute;

  private readonly flashes: FlashEntry[] = [];
  private flashCursor = 0;
  private readonly flashInstByShape: Record<MuzzleShape, THREE.InstancedMesh>;

  /** Genau ein wiederverwendetes Punktlicht für Mündungsfeuer (A67). */
  readonly muzzleLights: [THREE.PointLight];
  private muzzleLightLife = 0;
  private muzzleLightPeak = 0;

  private readonly explosions: ExplosionEntry[] = [];
  private explosionCursor = 0;
  private readonly expRingInst: THREE.InstancedMesh;
  private readonly expCoreInst: THREE.InstancedMesh;

  private readonly chainArcs: ChainArcEntry[] = [];
  private chainArcCursor = 0;
  private readonly chainLines: THREE.LineSegments;
  private readonly chainPosAttr: THREE.BufferAttribute;

  private readonly laserBeams: LaserBeamEntry[] = [];
  private laserBeamCursor = 0;
  private readonly laserInst: THREE.InstancedMesh;

  /** Pro-Schütze Historie für Dauerfeuer-Rauchfaden (> 8 Schüsse in 1,5 s → 2 s Faden) & jeden 3. Schuss Leuchtspur. */
  private readonly shooterTimestamps = new Map<string, number[]>();
  private readonly shooterShotCount = new Map<string, number>();
  private smokeRibbonTimer = 0;
  private smokeRibbonEmitAcc = 0;
  private lastMuzzlePos: Vec3 = { x: 0, y: 1.4, z: 0 };
  private simTime = 0;

  private static readonly tmpDummy = new THREE.Object3D();
  private static readonly tmpCol = new THREE.Color();
  private static readonly tmpQuat = new THREE.Quaternion();
  private static readonly tmpDir = new THREE.Vector3();
  private static readonly tmpZAxis = new THREE.Vector3(0, 0, 1);

  constructor() {
    // 1) Hülsen-Pool (1 Draw Call max, 0 wenn leer)
    const casingGeo = new THREE.BoxGeometry(0.03, 0.011, 0.011);
    const casingMat = new THREE.MeshStandardMaterial({ color: 0xd9b24c, roughness: 0.28, metalness: 0.88 });
    this.casingInst = new THREE.InstancedMesh(casingGeo, casingMat, MAX_CASINGS);
    this.casingInst.count = 0;
    this.casingInst.frustumCulled = false;
    this.casingInst.userData.noBatch = true;
    this.group.add(this.casingInst);
    for (let i = 0; i < MAX_CASINGS; i++) {
      this.casings.push({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, vx: 0, vy: 0, vz: 0, drx: 0, drz: 0, bounces: 0, life: 0 });
    }

    // 2) Einschusslöcher-Atlas (max. 60 Stück, 5 Materialien = genau 1 Draw Call)
    const decalGeo = new THREE.PlaneGeometry(0.16, 0.16);
    const tileArr = new Float32Array(MAX_DECALS);
    const alphaArr = new Float32Array(MAX_DECALS).fill(1);
    this.decalTileAttr = new THREE.InstancedBufferAttribute(tileArr, 1);
    this.decalAlphaAttr = new THREE.InstancedBufferAttribute(alphaArr, 1);
    decalGeo.setAttribute('aTile', this.decalTileAttr);
    decalGeo.setAttribute('aAlpha', this.decalAlphaAttr);

    const atlasTex = getImpactAtlasTexture();
    const decalMat = new THREE.MeshBasicMaterial({
      map: atlasTex ?? undefined,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    decalMat.customProgramCacheKey = () => 'impact_atlas_v1';
    decalMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aTile;\nattribute float aAlpha;\nvarying float vTile;\nvarying float vAlpha;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvTile = aTile;\nvAlpha = aAlpha;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTile;\nvarying float vAlpha;')
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            vec2 atlasUv = vec2((vMapUv.x + floor(vTile + 0.5)) * 0.2, vMapUv.y);
            vec4 sampledDiffuseColor = texture2D(map, atlasUv);
            diffuseColor *= sampledDiffuseColor;
          #endif
          diffuseColor.a *= vAlpha;`,
        );
    };
    this.decalInst = new THREE.InstancedMesh(decalGeo, decalMat, MAX_DECALS);
    this.decalInst.count = 0;
    this.decalInst.visible = false;
    this.decalInst.renderOrder = 2;
    this.decalInst.frustumCulled = false;
    this.decalInst.userData.noBatch = true;
    this.group.add(this.decalInst);
    for (let i = 0; i < MAX_DECALS; i++) {
      this.decals.push({ active: false, on: null, local: null, tile: 0, px: 0, py: 0, pz: 0, qx: 0, qy: 0, qz: 0, qw: 1 });
    }

    // 3) Weicher Mündungsrauch + Staubwolken + Dauerfeuer-Rauchfaden (1 Draw Call max)
    const smokeGeo = new THREE.PlaneGeometry(1, 1);
    const smokeAlphaArr = new Float32Array(MAX_SMOKE).fill(0);
    this.smokeAlphaAttr = new THREE.InstancedBufferAttribute(smokeAlphaArr, 1);
    smokeGeo.setAttribute('aSmokeAlpha', this.smokeAlphaAttr);
    const smokeTex = getSmokePuffTexture();
    const smokeMat = new THREE.MeshBasicMaterial({
      map: smokeTex ?? undefined,
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    smokeMat.customProgramCacheKey = () => 'smoke_alpha_v1';
    smokeMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aSmokeAlpha;\nvarying float vSmokeAlpha;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSmokeAlpha = aSmokeAlpha;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vSmokeAlpha;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vSmokeAlpha;');
    };
    this.smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
    this.smokeInst.count = 0;
    this.smokeInst.renderOrder = 3;
    this.smokeInst.frustumCulled = false;
    this.smokeInst.userData.noBatch = true;
    this.group.add(this.smokeInst);
    for (let i = 0; i < MAX_SMOKE; i++) {
      this.smokes.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        rot: 0, spin: 0, startScale: 0.1, endScale: 0.4,
        startOpacity: 0.4, colorHex: 0xdbe2ea, life: 0, maxLife: 0.6,
      });
    }

    // 4) Einschlag-Splitter, Putzkrümel, Betonstücke, Funken & Glasscherben (1 Draw Call max)
    const debrisGeo = new THREE.BoxGeometry(1, 1, 1);
    const debrisMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false });
    this.debrisInst = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_DEBRIS);
    this.debrisInst.count = 0;
    this.debrisInst.frustumCulled = false;
    this.debrisInst.userData.noBatch = true;
    this.group.add(this.debrisInst);
    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debris.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0,
        sx: 0.03, sy: 0.03, sz: 0.08, gravity: 10, bounce: 0.3,
        colorHex: 0xffd166, life: 0, maxLife: 0.3,
      });
    }

    // 5) Luftflimmern entlang schneller Schüsse (1 Draw Call max)
    const shimmerGeo = new THREE.PlaneGeometry(0.11, 1);
    shimmerGeo.rotateX(Math.PI / 2);
    const shimmerMat = new THREE.MeshBasicMaterial({
      color: 0xe6f2ff,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.shimmerInst = new THREE.InstancedMesh(shimmerGeo, shimmerMat, MAX_SHIMMER);
    this.shimmerInst.count = 0;
    this.shimmerInst.frustumCulled = false;
    this.shimmerInst.userData.noBatch = true;
    this.group.add(this.shimmerInst);
    for (let i = 0; i < MAX_SHIMMER; i++) {
      this.shimmers.push({ x: 0, y: 0, z: 0, len: 1, qx: 0, qy: 0, qz: 0, qw: 1, life: 0, maxLife: TRACER_DURATION });
    }

    // 6) Dünne Leuchtspur jeden 3. Schuss (50 ms, 1 Draw Call max)
    const tracerPts = new Float32Array(MAX_TRACERS * 6);
    this.tracerPosAttr = new THREE.BufferAttribute(tracerPts, 3);
    const tracerGeo = new THREE.BufferGeometry();
    tracerGeo.setAttribute('position', this.tracerPosAttr);
    tracerGeo.setDrawRange(0, 0);
    const tracerMat = new THREE.LineBasicMaterial({ color: 0xffebb5, transparent: true, opacity: 0.58, depthWrite: false });
    this.tracerLines = new THREE.LineSegments(tracerGeo, tracerMat);
    this.tracerLines.frustumCulled = false;
    this.tracerLines.userData.noBatch = true;
    this.group.add(this.tracerLines);
    for (let i = 0; i < MAX_TRACERS; i++) {
      this.tracers.push({ x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, life: 0 });
    }

    // 7) 3 Mündungsfeuer-Formen (Pistole, Gewehr 3-zackig, Flinte Kegel, max. 35 ms) + 1 Punktlicht
    const buildFlashInst = (shape: MuzzleShape) => {
      const geo = makeMuzzleFlashCrossGeometry(shape);
      const tex = getMuzzleFlashTexture(shape);
      const mat = new THREE.MeshBasicMaterial({
        map: tex ?? undefined,
        color: WEB ? STUN_COLOR : 0xffdf7a,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const inst = new THREE.InstancedMesh(geo, mat, MAX_FLASHES);
      inst.count = 0;
      inst.frustumCulled = false;
      inst.userData.noBatch = true;
      this.group.add(inst);
      return inst;
    };
    this.flashInstByShape = {
      pistol: buildFlashInst('pistol'),
      rifle: buildFlashInst('rifle'),
      shotgun: buildFlashInst('shotgun'),
    };
    for (let i = 0; i < MAX_FLASHES; i++) {
      this.flashes.push({ shape: 'pistol', x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, scale: 1, life: 0 });
    }

    const singleLight = new THREE.PointLight(WEB ? 0x58d0ff : 0xffcf66, 0, 13, 1.35);
    this.group.add(singleLight);
    this.muzzleLights = [singleLight];

    // 8) Explosionen, Kettenblitze & Nova-Laser (A58, 0 Draw Calls außerhalb von Mutationen)
    const expRingGeo = new THREE.RingGeometry(0.55, 1.0, 10);
    expRingGeo.rotateX(-Math.PI / 2);
    const expRingMat = new THREE.MeshBasicMaterial({
      color: WEB ? 0x2f9dff : 0xff8a1f, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.expRingInst = new THREE.InstancedMesh(expRingGeo, expRingMat, MAX_EXPLOSIONS);
    this.expRingInst.count = 0;
    this.expRingInst.frustumCulled = false;
    this.expRingInst.userData.noBatch = true;

    const expCoreGeo = new THREE.BoxGeometry(0.65, 0.65, 0.65);
    const expCoreMat = new THREE.MeshBasicMaterial({
      color: WEB ? STUN_COLOR : 0xffd400, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.expCoreInst = new THREE.InstancedMesh(expCoreGeo, expCoreMat, MAX_EXPLOSIONS);
    this.expCoreInst.count = 0;
    this.expCoreInst.frustumCulled = false;
    this.expCoreInst.userData.noBatch = true;
    this.group.add(this.expRingInst, this.expCoreInst);

    for (let i = 0; i < MAX_EXPLOSIONS; i++) {
      const light = new THREE.PointLight(WEB ? 0x4fb8ff : 0xff7b24, 0, 9, 1.6);
      this.group.add(light);
      this.explosions.push({ x: 0, y: 0, z: 0, light, life: 0, maxLife: 0.32, targetRadius: 2.5 });
    }

    const chainPts = new Float32Array(MAX_ARCS * 10 * 3);
    this.chainPosAttr = new THREE.BufferAttribute(chainPts, 3);
    const chainGeo = new THREE.BufferGeometry();
    chainGeo.setAttribute('position', this.chainPosAttr);
    chainGeo.setDrawRange(0, 0);
    this.chainLines = new THREE.LineSegments(chainGeo, new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.95 }));
    this.chainLines.frustumCulled = false;
    this.chainLines.userData.noBatch = true;
    this.group.add(this.chainLines);
    for (let i = 0; i < MAX_ARCS; i++) {
      this.chainArcs.push({ pts: new Float32Array(6 * 3), life: 0, maxLife: 0.18 });
    }

    const laserGeo = new THREE.BoxGeometry(0.032, 0.032, 1);
    const laserMat = new THREE.MeshBasicMaterial({
      color: WEB ? STUN_COLOR : 0xff3b9a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.laserInst = new THREE.InstancedMesh(laserGeo, laserMat, MAX_LASERS);
    this.laserInst.count = 0;
    this.laserInst.frustumCulled = false;
    this.laserInst.userData.noBatch = true;
    this.group.add(this.laserInst);
    for (let i = 0; i < MAX_LASERS; i++) {
      this.laserBeams.push({ x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, dist: 1, life: 0, maxLife: WEB ? 0.07 : 0.16 });
    }
  }

  get activeDecalCount(): number {
    let n = 0;
    for (const d of this.decals) if (d.active) n++;
    return n;
  }

  get activeSmokeCount(): number {
    let n = 0;
    for (const s of this.smokes) if (s.life > 0) n++;
    return n;
  }

  get activeTracerCount(): number {
    let n = 0;
    for (const t of this.tracers) if (t.life > 0) n++;
    return n;
  }

  get smokeRibbonActive(): boolean {
    return this.smokeRibbonTimer > 0;
  }

  setLocalMuzzlePos(pos: Vec3): void {
    this.lastMuzzlePos.x = pos.x;
    this.lastMuzzlePos.y = pos.y;
    this.lastMuzzlePos.z = pos.z;
  }

  spawnHitSparks(pos: Vec3, normal: Vec3): void {
    for (let k = 0; k < 3; k++) {
      this.spawnDebris(WEB ? STUN_COLOR : 0xffd166, pos, normal, 1.8, 3.8, 11, 0.35, 0.24, 0.024, 0.024, 0.065);
    }
  }

  recordShotVisual(opts: {
    shooterKey: string;
    muzzlePos: Vec3;
    from: Vec3;
    to: Vec3;
    dir: Vec3;
    weaponClass?: string;
    suppressed: boolean;
    firstInStep: boolean;
    spawnTracer: boolean;
    withSmokeAndSparks: boolean;
    isLocal: boolean;
    power?: number;
  }): void {
    const power = opts.power ?? 1;
    const count = (this.shooterShotCount.get(opts.shooterKey) ?? 0) + 1;
    this.shooterShotCount.set(opts.shooterKey, count);

    if (opts.firstInStep) {
      this.lastMuzzlePos = { ...opts.muzzlePos };
      if (opts.isLocal) {
        const hist = this.shooterTimestamps.get(opts.shooterKey) ?? [];
        hist.push(this.simTime);
        while (hist.length > 0 && this.simTime - hist[0] > SUSTAINED_FIRE_WINDOW) hist.shift();
        this.shooterTimestamps.set(opts.shooterKey, hist);
        if (hist.length > SUSTAINED_FIRE_THRESHOLD && !WEB) {
          this.smokeRibbonTimer = SMOKE_RIBBON_DURATION;
        }
      }

      if (!opts.suppressed) {
        this.spawnMuzzleLight(
          opts.isLocal
            ? {
                x: opts.muzzlePos.x + opts.dir.x * 0.48,
                y: opts.muzzlePos.y + opts.dir.y * 0.48,
                z: opts.muzzlePos.z + opts.dir.z * 0.48,
              }
            : opts.muzzlePos,
          power,
        );
        this.spawnMuzzleFlash(opts.muzzlePos, opts.dir, resolveMuzzleShape(opts.weaponClass), (opts.isLocal ? 0.85 : 1.0) * (0.75 + power * 0.3));
      }

      if (opts.withSmokeAndSparks && !WEB) {
        const puffCount = opts.suppressed ? 4 + Math.floor(Math.random() * 2) : Math.round((2 + Math.random() * 2) * power);
        this.spawnMuzzleSmoke(opts.muzzlePos, opts.dir, puffCount, opts.suppressed);
      }
    }

    if (WEB) this.spawnLaserBeam(opts.muzzlePos, opts.to);
    else if (opts.spawnTracer && count % 3 === 0) {
      this.spawnTracerAndShimmer(opts.from, opts.to, opts.dir);
    }
  }

  private spawnMuzzleFlash(pos: Vec3, dir: Vec3, shape: MuzzleShape, scale: number): void {
    const f = this.flashes[this.flashCursor];
    this.flashCursor = (this.flashCursor + 1) % MAX_FLASHES;
    CombatVfxPool.tmpDir.set(dir.x, dir.y, dir.z).normalize();
    CombatVfxPool.tmpQuat.setFromUnitVectors(CombatVfxPool.tmpZAxis, CombatVfxPool.tmpDir);
    f.shape = shape;
    f.x = pos.x + dir.x * 0.08;
    f.y = pos.y + dir.y * 0.08;
    f.z = pos.z + dir.z * 0.08;
    f.qx = CombatVfxPool.tmpQuat.x;
    f.qy = CombatVfxPool.tmpQuat.y;
    f.qz = CombatVfxPool.tmpQuat.z;
    f.qw = CombatVfxPool.tmpQuat.w;
    f.scale = scale;
    f.life = MUZZLE_FLASH_DURATION;
  }

  private spawnMuzzleSmoke(pos: Vec3, dir: Vec3, count: number, suppressed: boolean): void {
    for (let i = 0; i < count; i++) {
      this.spawnSmokePuff({
        x: pos.x + dir.x * (0.06 + i * 0.07),
        y: pos.y + dir.y * (0.06 + i * 0.07),
        z: pos.z + dir.z * (0.06 + i * 0.07),
        vx: dir.x * (0.55 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.28,
        vy: 0.34 + Math.random() * 0.32,
        vz: dir.z * (0.55 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.28,
        startScale: suppressed ? 0.14 : 0.1,
        endScale: suppressed ? 0.54 : 0.4,
        startOpacity: suppressed ? 0.56 : 0.38,
        colorHex: suppressed ? 0xcbd5e1 : 0xe2e8f0,
        maxLife: SMOKE_PUFF_DURATION,
      });
    }
  }

  private spawnSmokePuff(opts: {
    x: number; y: number; z: number;
    vx: number; vy: number; vz: number;
    startScale: number; endScale: number;
    startOpacity: number; colorHex: number; maxLife: number;
  }): void {
    const s = this.smokes[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE;
    s.x = opts.x;
    s.y = opts.y;
    s.z = opts.z;
    s.vx = opts.vx;
    s.vy = opts.vy;
    s.vz = opts.vz;
    s.rot = Math.random() * Math.PI * 2;
    s.spin = (Math.random() - 0.5) * 3.2;
    s.startScale = opts.startScale;
    s.endScale = opts.endScale;
    s.startOpacity = opts.startOpacity;
    s.colorHex = opts.colorHex;
    s.life = opts.maxLife;
    s.maxLife = opts.maxLife;
  }

  private spawnTracerAndShimmer(from: Vec3, to: Vec3, dir: Vec3): void {
    const tr = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % MAX_TRACERS;
    tr.x0 = from.x;
    tr.y0 = from.y - 0.08;
    tr.z0 = from.z;
    tr.x1 = to.x;
    tr.y1 = to.y;
    tr.z1 = to.z;
    tr.life = TRACER_DURATION;

    const dist = Math.max(0.5, Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z));
    const shimmerLen = Math.min(2.8, dist * 0.45);
    const sh = this.shimmers[this.shimmerCursor];
    this.shimmerCursor = (this.shimmerCursor + 1) % MAX_SHIMMER;
    CombatVfxPool.tmpDir.set(dir.x, dir.y, dir.z).normalize();
    CombatVfxPool.tmpQuat.setFromUnitVectors(CombatVfxPool.tmpZAxis, CombatVfxPool.tmpDir);
    sh.x = from.x + dir.x * (0.45 + shimmerLen * 0.5);
    sh.y = from.y - 0.08 + dir.y * (0.45 + shimmerLen * 0.5);
    sh.z = from.z + dir.z * (0.45 + shimmerLen * 0.5);
    sh.len = shimmerLen;
    sh.qx = CombatVfxPool.tmpQuat.x;
    sh.qy = CombatVfxPool.tmpQuat.y;
    sh.qz = CombatVfxPool.tmpQuat.z;
    sh.qw = CombatVfxPool.tmpQuat.w;
    sh.life = TRACER_DURATION;
    sh.maxLife = TRACER_DURATION;
  }

  spawnExplosion(at: Vec3, radius: number, withParticles = true): void {
    const e = this.explosions[this.explosionCursor];
    this.explosionCursor = (this.explosionCursor + 1) % MAX_EXPLOSIONS;
    e.x = at.x;
    e.y = Math.max(0, at.y - 0.15);
    e.z = at.z;
    e.targetRadius = Math.max(1.2, radius);
    e.life = 0.32;
    e.maxLife = 0.32;
    e.light.position.set(e.x, e.y + 0.6, e.z);
    e.light.intensity = 10;

    if (withParticles) {
      for (let i = 0; i < 8; i++) {
        this.spawnDebris(i % 2 === 0 ? 0xff7b24 : 0xffd400, at, { x: 0, y: 1, z: 0 }, 2.4, 5.2, 11, 0.3, 0.38, 0.075, 0.075, 0.075);
      }
      for (let i = 0; i < 4; i++) {
        this.spawnSmokePuff({
          x: at.x + (Math.random() - 0.5) * 0.5,
          y: at.y + 0.2,
          z: at.z + (Math.random() - 0.5) * 0.5,
          vx: (Math.random() - 0.5) * 1.4,
          vy: 0.7 + Math.random() * 0.8,
          vz: (Math.random() - 0.5) * 1.4,
          startScale: 0.35,
          endScale: 1.5,
          startOpacity: 0.55,
          colorHex: 0x6b7280,
          maxLife: 0.65,
        });
      }
    }
  }

  spawnChainArc(from: Vec3, to: Vec3, withParticles = true): void {
    const a = this.chainArcs[this.chainArcCursor];
    this.chainArcCursor = (this.chainArcCursor + 1) % MAX_ARCS;
    const segs = 5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = i === 0 || i === segs ? 0 : 0.24;
      a.pts[i * 3] = from.x + (to.x - from.x) * t + (Math.random() - 0.5) * jitter;
      a.pts[i * 3 + 1] = from.y + (to.y - from.y) * t + (Math.random() - 0.5) * jitter;
      a.pts[i * 3 + 2] = from.z + (to.z - from.z) * t + (Math.random() - 0.5) * jitter;
    }
    a.life = a.maxLife;
    if (withParticles) {
      for (let i = 0; i < 4; i++) {
        this.spawnDebris(0x7dd3fc, to, { x: 0, y: 1, z: 0 }, 1.6, 3.2, 9, 0.3, 0.22, 0.03, 0.03, 0.08);
      }
    }
  }

  spawnLaserBeam(from: Vec3, to: Vec3): void {
    const lb = this.laserBeams[this.laserBeamCursor];
    this.laserBeamCursor = (this.laserBeamCursor + 1) % MAX_LASERS;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.max(0.1, Math.hypot(dx, dy, dz));
    CombatVfxPool.tmpDir.set(dx / dist, dy / dist, dz / dist);
    CombatVfxPool.tmpQuat.setFromUnitVectors(CombatVfxPool.tmpZAxis, CombatVfxPool.tmpDir);
    lb.x = (from.x + to.x) * 0.5;
    lb.y = (from.y + to.y) * 0.5;
    lb.z = (from.z + to.z) * 0.5;
    lb.qx = CombatVfxPool.tmpQuat.x;
    lb.qy = CombatVfxPool.tmpQuat.y;
    lb.qz = CombatVfxPool.tmpQuat.z;
    lb.qw = CombatVfxPool.tmpQuat.w;
    lb.dist = dist;
    lb.life = lb.maxLife;
  }

  /** `power` ≈ 0,7–1,6 je Waffe. Dasselbe Licht für alle Schüsse: die Zahl der Lichter bleibt fest (kein Ruckeln). */
  spawnMuzzleLight(pos: Vec3, power = 1): void {
    const light = this.muzzleLights[0];
    light.position.set(pos.x, pos.y, pos.z);
    this.muzzleLightPeak = 26 * power;
    light.intensity = this.muzzleLightPeak;
    this.muzzleLightLife = MUZZLE_LIGHT_DURATION;
  }

  spawnCasing(origin: Vec3, rightX: number, rightZ: number): void {
    if (WEB) return;
    const c = this.casings[this.casingCursor];
    this.casingCursor = (this.casingCursor + 1) % MAX_CASINGS;
    c.x = origin.x;
    c.y = Math.max(0.25, origin.y);
    c.z = origin.z;
    c.rx = Math.random() * 3;
    c.ry = Math.random() * 3;
    c.rz = Math.random() * 3;
    const speed = 1.6 + Math.random() * 0.9;
    c.vx = rightX * speed + (Math.random() - 0.5) * 0.45;
    c.vy = 1.35 + Math.random() * 0.65;
    c.vz = rightZ * speed + (Math.random() - 0.5) * 0.45;
    c.drx = (Math.random() - 0.5) * 26;
    c.drz = (Math.random() - 0.5) * 26;
    c.bounces = 0;
    c.life = 10.0;
  }

  spawnImpact(pos: Vec3, normal: Vec3, surface: ImpactSurface, withParticles = true, withDecal = true, on: THREE.Object3D | null = null, size = 1): void {
    if (WEB && surface !== 'glass') return this.spawnStunImpact(pos, normal, withParticles);
    if (withDecal && !WEB) {
      const slot = this.decalCursor;
      const d = this.decals[slot];
      this.decalCursor = (this.decalCursor + 1) % MAX_DECALS;
      CombatVfxPool.tmpDir.set(normal.x, normal.y, normal.z).normalize();
      CombatVfxPool.tmpQuat.setFromUnitVectors(CombatVfxPool.tmpZAxis, CombatVfxPool.tmpDir);
      const roll = new THREE.Quaternion().setFromAxisAngle(CombatVfxPool.tmpZAxis, Math.random() * Math.PI * 2);
      CombatVfxPool.tmpQuat.multiply(roll);

      d.active = true;
      d.tile = SURFACE_INDEX[surface];
      d.px = pos.x + normal.x * 0.004;
      d.py = pos.y + normal.y * 0.004;
      d.pz = pos.z + normal.z * 0.004;
      d.qx = CombatVfxPool.tmpQuat.x;
      d.qy = CombatVfxPool.tmpQuat.y;
      d.qz = CombatVfxPool.tmpQuat.z;
      d.qw = CombatVfxPool.tmpQuat.w;
      const at = new THREE.Matrix4().compose(new THREE.Vector3(d.px, d.py, d.pz), CombatVfxPool.tmpQuat, new THREE.Vector3(size, size, 1));
      this.decalInst.setMatrixAt(slot, at);
      this.decalTileAttr.setX(slot, d.tile);
      d.on = on;
      d.local = on ? at.clone().premultiply(new THREE.Matrix4().copy(on.matrixWorld).invert()) : null;
      if (on) this.riding.add(slot);
      else this.riding.delete(slot);
      this.decalInst.count = Math.max(this.decalInst.count, slot + 1);
      this.decalInst.visible = true;
      this.decalInst.instanceMatrix.needsUpdate = true;
      this.decalTileAttr.needsUpdate = true;
    }

    if (!withParticles) return;

    if (surface === 'metal') {
      const count = 6 + Math.floor(Math.random() * 4);
      for (let i = 0; i < count; i++) {
        this.spawnDebris(0xffd166, pos, normal, 2.2, 4.5, 11, 0.45, 0.28, 0.025, 0.025, 0.085);
      }
    } else if (surface === 'glass') {
      for (let i = 0; i < 8; i++) {
        this.spawnDebris(0xbfe8ff, pos, normal, 1.4, 3.4, 9.8, 0.28, 0.72, 0.032, 0.014, 0.065);
      }
    } else if (surface === 'wood') {
      for (let i = 0; i < 6; i++) {
        this.spawnDebris(0xc8955c, pos, normal, 1.2, 3.0, 9.5, 0.2, 0.55, 0.018, 0.014, 0.095);
      }
    } else if (surface === 'plaster') {
      for (let i = 0; i < 3; i++) {
        this.spawnSmokePuff({
          x: pos.x + normal.x * 0.04,
          y: pos.y + normal.y * 0.04,
          z: pos.z + normal.z * 0.04,
          vx: normal.x * 0.45 + (Math.random() - 0.5) * 0.4,
          vy: 0.2 + Math.random() * 0.25,
          vz: normal.z * 0.45 + (Math.random() - 0.5) * 0.4,
          startScale: 0.14,
          endScale: 0.52,
          startOpacity: 0.42,
          colorHex: 0xebeef2,
          maxLife: 0.48,
        });
      }
      for (let i = 0; i < 5; i++) {
        this.spawnDebris(0xe5e7eb, pos, normal, 0.8, 2.2, 10, 0.15, 0.42, 0.028, 0.024, 0.028);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        this.spawnSmokePuff({
          x: pos.x + normal.x * 0.04,
          y: pos.y + normal.y * 0.04,
          z: pos.z + normal.z * 0.04,
          vx: normal.x * 0.5 + (Math.random() - 0.5) * 0.45,
          vy: 0.22 + Math.random() * 0.3,
          vz: normal.z * 0.5 + (Math.random() - 0.5) * 0.45,
          startScale: 0.16,
          endScale: 0.6,
          startOpacity: 0.46,
          colorHex: 0x9ca3af,
          maxLife: 0.52,
        });
      }
      for (let i = 0; i < 4; i++) {
        this.spawnDebris(0x6b7280, pos, normal, 0.9, 2.4, 11, 0.2, 0.4, 0.03, 0.03, 0.03);
      }
    }
  }

  /** Betäubungsladung an der Wand: kurze blaue Funken, kein Loch. */
  private spawnStunImpact(pos: Vec3, normal: Vec3, withParticles: boolean): void {
    this.spawnChainArc(pos, { x: pos.x + normal.x * 0.12 + (Math.random() - 0.5) * 0.4, y: pos.y + normal.y * 0.12 + (Math.random() - 0.5) * 0.4, z: pos.z + normal.z * 0.12 + (Math.random() - 0.5) * 0.4 }, false);
    if (withParticles) for (let i = 0; i < 4; i++) this.spawnDebris(STUN_COLOR, pos, normal, 1.4, 3.2, 9, 0.3, 0.26, 0.022, 0.022, 0.07);
  }

  /** Funken, die über einen Betäubten laufen (`at` = Körpermitte). */
  spawnStunned(at: Vec3): void {
    const spot = (): Vec3 => ({ x: at.x + (Math.random() - 0.5) * 0.7, y: at.y + (Math.random() - 0.5) * 0.5, z: at.z + (Math.random() - 0.5) * 0.7 });
    this.spawnChainArc(spot(), spot(), false);
  }

  private spawnDebris(
    colorHex: number,
    pos: Vec3,
    normal: Vec3,
    minSpd: number,
    maxSpd: number,
    gravity: number,
    bounce: number,
    life: number,
    sx: number,
    sy: number,
    sz: number,
  ): void {
    const p = this.debris[this.debrisCursor];
    this.debrisCursor = (this.debrisCursor + 1) % MAX_DEBRIS;
    const spd = minSpd + Math.random() * (maxSpd - minSpd);
    p.x = pos.x + normal.x * 0.03;
    p.y = pos.y + normal.y * 0.03;
    p.z = pos.z + normal.z * 0.03;
    p.vx = normal.x * spd * 0.7 + (Math.random() - 0.5) * spd;
    p.vy = normal.y * spd * 0.7 + Math.random() * spd * 0.75 + 0.3;
    p.vz = normal.z * spd * 0.7 + (Math.random() - 0.5) * spd;
    p.rx = (Math.random() - 0.5) * 14;
    p.ry = (Math.random() - 0.5) * 14;
    p.sx = sx;
    p.sy = sy;
    p.sz = sz;
    p.gravity = gravity;
    p.bounce = bounce;
    p.colorHex = colorHex;
    p.life = life;
    p.maxLife = life;
  }

  update(dt: number, camera?: THREE.Camera): void {
    this.simTime += dt;
    const d = CombatVfxPool.tmpDummy;
    const col = CombatVfxPool.tmpCol;

    if (this.smokeRibbonTimer > 0) {
      this.smokeRibbonTimer = Math.max(0, this.smokeRibbonTimer - dt);
      this.smokeRibbonEmitAcc += dt;
      if (this.smokeRibbonEmitAcc >= 0.09) {
        this.smokeRibbonEmitAcc -= 0.09;
        this.spawnSmokePuff({
          x: this.lastMuzzlePos.x + (Math.random() - 0.5) * 0.03,
          y: this.lastMuzzlePos.y + 0.02,
          z: this.lastMuzzlePos.z + (Math.random() - 0.5) * 0.03,
          vx: (Math.random() - 0.5) * 0.12,
          vy: 0.44 + Math.random() * 0.16,
          vz: (Math.random() - 0.5) * 0.12,
          startScale: 0.055,
          endScale: 0.22,
          startOpacity: 0.28,
          colorHex: 0xd1d8e0,
          maxLife: 0.85,
        });
      }
    }

    const muzzleLight = this.muzzleLights[0];
    if (this.muzzleLightLife > 0) {
      this.muzzleLightLife -= dt;
      if (this.muzzleLightLife <= 0) muzzleLight.intensity = 0;
      else muzzleLight.intensity = this.muzzleLightPeak * (this.muzzleLightLife / MUZZLE_LIGHT_DURATION) ** 2;
    }

    let casingCount = 0;
    for (const c of this.casings) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) continue;
      if (c.y > 0.012 || c.vy > 0.05) {
        c.vy -= 9.81 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        c.rx += c.drx * dt;
        c.rz += c.drz * dt;
        if (c.y <= 0.012) {
          c.y = 0.012;
          if (c.bounces < 2 && Math.abs(c.vy) > 0.45) {
            c.bounces++;
            c.vy = Math.abs(c.vy) * 0.42;
            c.vx *= 0.6;
            c.vz *= 0.6;
            c.drx *= 0.5;
            c.drz *= 0.5;
          } else {
            c.vy = c.vx = c.vz = c.drx = c.drz = 0;
            c.rx = c.rz = 0;
          }
        }
      }
      d.position.set(c.x, c.y, c.z);
      d.rotation.set(c.rx, c.ry, c.rz);
      d.scale.setScalar(1);
      d.updateMatrix();
      this.casingInst.setMatrixAt(casingCount++, d.matrix);
    }
    this.casingInst.count = casingCount;
    this.casingInst.visible = casingCount > 0;
    if (casingCount > 0) this.casingInst.instanceMatrix.needsUpdate = true;

    // Einschusslöcher bleiben den ganzen Einsatz; nur die an Türen und Wagen wandern mit ihrem Teil
    for (const slot of this.riding) {
      const { on, local } = this.decals[slot];
      let shown = !!on?.parent;
      for (let o = on; o && shown; o = o.parent) shown = o.visible;
      if (shown) this.decalInst.setMatrixAt(slot, d.matrix.multiplyMatrices(on!.matrixWorld, local!));
      else this.decalInst.setMatrixAt(slot, d.matrix.makeScale(0, 0, 0));
      this.decalInst.instanceMatrix.needsUpdate = true;
    }

    let smokeCount = 0;
    for (const s of this.smokes) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) continue;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vx *= Math.max(0, 1 - dt * 2.2);
      s.vz *= Math.max(0, 1 - dt * 2.2);
      s.rot += s.spin * dt;
      const t = 1 - s.life / s.maxLife;
      const sc = s.startScale + (s.endScale - s.startScale) * t;
      const alpha = s.startOpacity * (1 - t) * (t < 0.12 ? t / 0.12 : 1);
      d.position.set(s.x, s.y, s.z);
      if (camera) d.quaternion.copy(camera.quaternion);
      else d.quaternion.identity();
      CombatVfxPool.tmpQuat.setFromAxisAngle(CombatVfxPool.tmpZAxis, s.rot);
      d.quaternion.multiply(CombatVfxPool.tmpQuat);
      d.scale.setScalar(sc);
      d.updateMatrix();
      this.smokeInst.setMatrixAt(smokeCount, d.matrix);
      this.smokeInst.setColorAt(smokeCount, col.setHex(s.colorHex));
      this.smokeAlphaAttr.setX(smokeCount, alpha);
      smokeCount++;
    }
    this.smokeInst.count = smokeCount;
    this.smokeInst.visible = smokeCount > 0;
    if (smokeCount > 0) {
      this.smokeInst.instanceMatrix.needsUpdate = true;
      if (this.smokeInst.instanceColor) this.smokeInst.instanceColor.needsUpdate = true;
      this.smokeAlphaAttr.needsUpdate = true;
    }

    let debrisCount = 0;
    for (const p of this.debris) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.bounce > 0 && p.y < 0.025) {
        p.y = 0.025;
        p.vy = Math.abs(p.vy) * p.bounce;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }
      const shrink = Math.max(0.2, p.life / p.maxLife);
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(p.rx * (p.maxLife - p.life), p.ry * (p.maxLife - p.life), 0);
      d.scale.set(p.sx * shrink, p.sy * shrink, p.sz * shrink);
      d.updateMatrix();
      this.debrisInst.setMatrixAt(debrisCount, d.matrix);
      this.debrisInst.setColorAt(debrisCount, col.setHex(p.colorHex));
      debrisCount++;
    }
    this.debrisInst.count = debrisCount;
    this.debrisInst.visible = debrisCount > 0;
    if (debrisCount > 0) {
      this.debrisInst.instanceMatrix.needsUpdate = true;
      if (this.debrisInst.instanceColor) this.debrisInst.instanceColor.needsUpdate = true;
    }

    let shimmerCount = 0;
    for (const sh of this.shimmers) {
      if (sh.life <= 0) continue;
      sh.life -= dt;
      if (sh.life <= 0) continue;
      const ratio = sh.life / sh.maxLife;
      d.position.set(sh.x, sh.y, sh.z);
      d.quaternion.set(sh.qx, sh.qy, sh.qz, sh.qw);
      d.scale.set(1.2 * (1 - ratio * 0.4), 1, sh.len);
      d.updateMatrix();
      this.shimmerInst.setMatrixAt(shimmerCount++, d.matrix);
    }
    this.shimmerInst.count = shimmerCount;
    this.shimmerInst.visible = shimmerCount > 0;
    if (shimmerCount > 0) this.shimmerInst.instanceMatrix.needsUpdate = true;

    let tracerVerts = 0;
    const tArr = this.tracerPosAttr.array as Float32Array;
    for (const tr of this.tracers) {
      if (tr.life <= 0) continue;
      tr.life -= dt;
      if (tr.life <= 0) continue;
      const off = tracerVerts * 3;
      tArr[off] = tr.x0;
      tArr[off + 1] = tr.y0;
      tArr[off + 2] = tr.z0;
      tArr[off + 3] = tr.x1;
      tArr[off + 4] = tr.y1;
      tArr[off + 5] = tr.z1;
      tracerVerts += 2;
    }
    this.tracerLines.geometry.setDrawRange(0, tracerVerts);
    this.tracerLines.visible = tracerVerts > 0;
    if (tracerVerts > 0) this.tracerPosAttr.needsUpdate = true;

    const flashCounts: Record<MuzzleShape, number> = { pistol: 0, rifle: 0, shotgun: 0 };
    for (const f of this.flashes) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) continue;
      const inst = this.flashInstByShape[f.shape];
      const idx = flashCounts[f.shape]++;
      d.position.set(f.x, f.y, f.z);
      d.quaternion.set(f.qx, f.qy, f.qz, f.qw);
      d.scale.setScalar(f.scale * (0.7 + 0.5 * (f.life / MUZZLE_FLASH_DURATION)));
      d.updateMatrix();
      inst.setMatrixAt(idx, d.matrix);
    }
    for (const s of ['pistol', 'rifle', 'shotgun'] as const) {
      this.flashInstByShape[s].count = flashCounts[s];
      this.flashInstByShape[s].visible = flashCounts[s] > 0;
      if (flashCounts[s] > 0) this.flashInstByShape[s].instanceMatrix.needsUpdate = true;
    }

    let expCount = 0;
    for (const e of this.explosions) {
      if (e.life <= 0) continue;
      e.life -= dt;
      if (e.life <= 0) {
        e.light.intensity = 0;
        continue;
      }
      const p = 1 - e.life / e.maxLife;
      e.light.intensity = 10 * (1 - p);
      d.position.set(e.x, e.y + 0.04, e.z);
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(0.25 + p * e.targetRadius);
      d.updateMatrix();
      this.expRingInst.setMatrixAt(expCount, d.matrix);

      d.position.set(e.x, e.y + 0.35, e.z);
      d.rotation.set(0, p * 3.5, 0);
      d.scale.setScalar(0.4 + p * (e.targetRadius * 0.55));
      d.updateMatrix();
      this.expCoreInst.setMatrixAt(expCount, d.matrix);
      expCount++;
    }
    this.expRingInst.count = expCount;
    this.expCoreInst.count = expCount;
    this.expRingInst.visible = expCount > 0;
    this.expCoreInst.visible = expCount > 0;
    if (expCount > 0) {
      this.expRingInst.instanceMatrix.needsUpdate = true;
      this.expCoreInst.instanceMatrix.needsUpdate = true;
    }

    let chainVerts = 0;
    const cArr = this.chainPosAttr.array as Float32Array;
    for (const a of this.chainArcs) {
      if (a.life <= 0) continue;
      a.life -= dt;
      if (a.life <= 0) continue;
      for (let i = 0; i < 5; i++) {
        const dst = (chainVerts + i * 2) * 3;
        cArr[dst] = a.pts[i * 3];
        cArr[dst + 1] = a.pts[i * 3 + 1];
        cArr[dst + 2] = a.pts[i * 3 + 2];
        cArr[dst + 3] = a.pts[(i + 1) * 3];
        cArr[dst + 4] = a.pts[(i + 1) * 3 + 1];
        cArr[dst + 5] = a.pts[(i + 1) * 3 + 2];
      }
      chainVerts += 10;
    }
    this.chainLines.geometry.setDrawRange(0, chainVerts);
    this.chainLines.visible = chainVerts > 0;
    if (chainVerts > 0) this.chainPosAttr.needsUpdate = true;

    let laserCount = 0;
    for (const lb of this.laserBeams) {
      if (lb.life <= 0) continue;
      lb.life -= dt;
      if (lb.life <= 0) continue;
      const ratio = Math.max(0, lb.life / lb.maxLife);
      d.position.set(lb.x, lb.y, lb.z);
      d.quaternion.set(lb.qx, lb.qy, lb.qz, lb.qw);
      d.scale.set(0.6 + 0.8 * ratio, 0.6 + 0.8 * ratio, lb.dist);
      d.updateMatrix();
      this.laserInst.setMatrixAt(laserCount++, d.matrix);
    }
    this.laserInst.count = laserCount;
    this.laserInst.visible = laserCount > 0;
    if (laserCount > 0) this.laserInst.instanceMatrix.needsUpdate = true;
  }
}
