import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { QualityPreset } from './quality';

/**
 * Globale Licht-, Nebel-, Bloom- und Staub-Atmosphäre nach `docs/grafik_konzept.md` §1 & §6:
 * - ACESFilmicToneMapping mit missionsspezifischer Belichtung (Standard 1.0, Tunnel 1.35)
 * - UnrealBloomPass (Stärke 0.6, Radius 0.4, Schwelle 0.85 → nur Emissives glühen)
 * - FogExp2 je Mission (0.018 innen / 0.028 Tunnel / 0.012 außen)
 * - 8-seitige additive Fake-Lichtkegel + Boden-Lichtflecken + gebündelte Staubpartikel (`THREE.Points`)
 */

export interface MissionAtmosphere {
  bgColor: number;
  fogColor: number;
  fogDensity: number;
  exposure: number;
  hemiSky: number;
  hemiGround: number;
  hemiBase: number;
  moonColor: number;
  moonIntensity: number;
  envIntensity: number;
}

const DEFAULT_ATMOSPHERE: MissionAtmosphere = {
  bgColor: 0x0e1624,
  fogColor: 0x0e1624,
  fogDensity: 0.018,
  exposure: 1.04,
  hemiSky: 0xa0b2cc,
  hemiGround: 0x3b3f48,
  hemiBase: 0.38,
  moonColor: 0x89ace0,
  moonIntensity: 0.28,
  envIntensity: 0.52,
};

export const MISSION_ATMOSPHERE: Record<string, MissionAtmosphere> = {
  'm00-probelauf': {
    ...DEFAULT_ATMOSPHERE,
    bgColor: 0x0d1522,
    fogColor: 0x0d1522,
    fogDensity: 0.0055,
    exposure: 1.06,
    hemiSky: 0xb0bfd4,
    hemiBase: 0.42,
  },
  'm01-lindenhof': {
    ...DEFAULT_ATMOSPHERE,
    bgColor: 0x0e1624,
    fogColor: 0x0e1624,
    fogDensity: 0.0055,
    exposure: 1.04,
    hemiGround: 0x3b3f48,
    hemiBase: 0.48,
  },
  'm02-konvoi': {
    bgColor: 0x0f1219,
    fogColor: 0x161418,
    fogDensity: 0.0072,
    exposure: 1.35,
    hemiSky: 0x9a8468,
    hemiGround: 0x242834,
    hemiBase: 0.46,
    moonColor: 0xffc88a,
    moonIntensity: 0.22,
    envIntensity: 0.58,
  },
  'm03-kronberg': {
    ...DEFAULT_ATMOSPHERE,
    bgColor: 0x0c1320,
    fogColor: 0x0c1320,
    fogDensity: 0.0055,
    exposure: 1.06,
    hemiBase: 0.36,
  },
  'm04-sektor4': {
    ...DEFAULT_ATMOSPHERE,
    bgColor: 0x0b1628,
    fogColor: 0x0e1d33,
    fogDensity: 0.0046,
    exposure: 1.28,
    hemiSky: 0xb2c8e6,
    hemiGround: 0x45566c,
    hemiBase: 1.1,
    moonIntensity: 1.05,
    envIntensity: 0.88,
  },
  'm05-vandenberg': {
    ...DEFAULT_ATMOSPHERE,
    bgColor: 0x0d1523,
    fogColor: 0x0d1523,
    fogDensity: 0.0045,
    exposure: 1.15,
    hemiSky: 0xaabcd6,
    hemiGround: 0x3e495c,
    hemiBase: 0.82,
    moonIntensity: 0.48,
    envIntensity: 0.76,
  },
  'm06-coldvault': {
    ...DEFAULT_ATMOSPHERE,
    bgColor: 0x071019,
    fogColor: 0x071019,
    fogDensity: 0.0078,
    exposure: 1.15,
    hemiSky: 0x82cde8,
    hemiGround: 0x304254,
    hemiBase: 0.68,
    envIntensity: 0.72,
  },
  'm07-mirage': {
    ...DEFAULT_ATMOSPHERE,
    bgColor: 0x160f19,
    fogColor: 0x18101c,
    fogDensity: 0.0046,
    exposure: 1.16,
    hemiSky: 0xdab0a4,
    hemiGround: 0x523945,
    hemiBase: 0.84,
    moonIntensity: 0.52,
    envIntensity: 0.78,
  },
  'm08-belvedere': {
    ...DEFAULT_ATMOSPHERE,
    bgColor: 0x0a101b,
    fogColor: 0x0a101b,
    fogDensity: 0.0055,
    exposure: 1.02,
    hemiBase: 0.3,
    moonIntensity: 0.22,
  },
  'm09-muenzamt': {
    ...DEFAULT_ATMOSPHERE,
    bgColor: 0x10141c,
    fogColor: 0x11161f,
    fogDensity: 0.0055,
    exposure: 1.08,
    hemiSky: 0xc9a882,
    hemiGround: 0x2a2d36,
    hemiBase: 0.38,
  },
  'm10-reserve': {
    ...DEFAULT_ATMOSPHERE,
    bgColor: 0x0c1421,
    fogColor: 0x0c1421,
    fogDensity: 0.0048,
    exposure: 1.14,
    hemiSky: 0xaabcd6,
    hemiGround: 0x3d485a,
    hemiBase: 0.8,
    moonIntensity: 0.48,
    envIntensity: 0.76,
  },
  ...Object.fromEntries(['s01-tankstelle', 's02-supermarkt', 's03-juwelier', 's04-pfandhaus', 's05-elektromarkt', 's06-postamt', 's07-stadtbank', 's08-depot', 's09-hotel'].map((id) => [id, {
    ...DEFAULT_ATMOSPHERE, fogDensity: 0.0048, exposure: 1.1, hemiSky: 0xb9c2cf, hemiGround: 0x4a463f, hemiBase: 0.62, moonIntensity: 0.4,
  }])),
};

export function getMissionAtmosphere(missionId: string): MissionAtmosphere {
  return MISSION_ATMOSPHERE[missionId] ?? DEFAULT_ATMOSPHERE;
}

export interface LampConeSpec {
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  color: number;
  opacity: number;
  powered: boolean;
}

interface ConeEntry {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  powered: boolean;
  baseOpacity: number;
}

interface DustVolume {
  cx: number;
  cz: number;
  topY: number;
  height: number;
  radius: number;
  powered: boolean;
  startIdx: number;
  count: number;
}

const CONE_VERT = /* glsl */ `
varying vec3 vNormalView;
varying vec3 vViewPos;
varying float vUvY;
varying float vWorldY;

void main() {
  vUvY = uv.y;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldY = worldPos.y;
  vec4 mvPos = viewMatrix * worldPos;
  vViewPos = mvPos.xyz;
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const CONE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uFogDensity;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying float vUvY;
varying float vWorldY;

void main() {
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(-vViewPos);
  // Streifende Ränder werden durchsichtig, Mitte bleibt weich sichtbar (keine Kegel-Dreiecke)
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float edgeFade = pow(ndv, 1.65);

  // Höhen-/Längenverlauf über uv.y: oben/Objektiv 1.0, unten/Ende sanft auf 0
  float tUp = clamp(vUvY, 0.0, 1.0);
  float heightFade = mix(0.12, 1.0, tUp);
  float floorFade = smoothstep(0.0, 0.30, vWorldY);
  // Läuft zum offenen Ende ganz aus, sonst steht dort eine sichtbare Scheibe
  float bottomFade = smoothstep(0.0, 0.75, tUp);

  // Kameranähe: innerhalb des Kegels unsichtbar, bis 2.5 m weich einblenden
  float dist = length(vViewPos);
  float camFade = smoothstep(0.8, 2.5, dist);
  float fogFade = exp(-uFogDensity * uFogDensity * dist * dist);

  float alpha = uOpacity * edgeFade * heightFade * floorFade * bottomFade * camFade * fogFade;
  if (alpha < 0.001) discard;
  gl_FragColor = vec4(uColor, alpha);
}
`;

/**
 * Erzeugt ein weiches Fresnel-/Höhen-/Kamera-ShaderMaterial für Lichtkegel (A47):
 * keine sichtbaren Dreieckskanten, verliert sich über dem Boden und blendet bei Kameranähe aus.
 */
export function createSoftLightConeMaterial(color: number, opacity: number, fogDensity = 0.018): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uFogDensity: { value: fogDensity },
    },
    vertexShader: CONE_VERT,
    fragmentShader: CONE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
  });
}

const VISION_CONE_VERT = /* glsl */ `
varying vec3 vNormalView;
varying vec3 vViewPos;
varying float vUvY;
varying float vWorldY;

void main() {
  vUvY = uv.y;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldY = worldPos.y;
  vec4 mvPos = viewMatrix * worldPos;
  vViewPos = mvPos.xyz;
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const VISION_CONE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uInsideFade;
uniform float uFogDensity;
varying vec3 vNormalView;
varying vec3 vViewPos;
varying float vUvY;
varying float vWorldY;

void main() {
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(-vViewPos);
  // Weicher Fresnel-Rand statt harter Dreieckskante
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float edgeFade = pow(ndv, 1.55);
  float apexFade = smoothstep(0.0, 0.14, vUvY);
  float endFade = 1.0 - smoothstep(0.38, 1.0, vUvY) * 0.72;
  float floorFade = smoothstep(0.02, 0.28, vWorldY);
  float dist = length(vViewPos);
  float camFade = smoothstep(1.0, 2.8, dist);
  float fogFade = exp(-uFogDensity * uFogDensity * dist * dist);

  float alpha = min(0.08, uOpacity) * uInsideFade * edgeFade * apexFade * endFade * floorFade * camFade * fogFade;
  if (alpha < 0.001) discard;
  gl_FragColor = vec4(uColor, alpha);
}
`;

/**
 * Weiches 3D-Sichtkegel-Volumen für Kameras (#67/#68):
 * Fresnel-Ausblendung an Kanten, Verblassen zur Weite/Spitze und vor der Kamera, Deckkraft <= 0.08.
 */
export function createSoftVisionConeMaterial(color: number, opacity: number, fogDensity = 0.018): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: Math.min(0.08, opacity) },
      uInsideFade: { value: 1.0 },
      uFogDensity: { value: fogDensity },
    },
    vertexShader: VISION_CONE_VERT,
    fragmentShader: VISION_CONE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
  });
}

const VISION_FLOOR_VERT = /* glsl */ `
attribute float aRadial;
varying float vRadial;
varying vec3 vViewPos;

void main() {
  vRadial = aRadial;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = mvPos.xyz;
  gl_Position = projectionMatrix * mvPos;
}
`;

const VISION_FLOOR_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uFogDensity;
varying float vRadial;
varying vec3 vViewPos;

void main() {
  float radialMask = mix(0.45, 0.92, smoothstep(0.0, 1.0, vRadial));
  float dist = length(vViewPos);
  float fogFade = exp(-uFogDensity * uFogDensity * dist * dist);
  float alpha = min(0.12, uOpacity) * radialMask * fogFade;
  if (alpha < 0.001) discard;
  gl_FragColor = vec4(uColor, alpha);
}
`;

/**
 * Weiche Bodenprojektion für Kamera- und Wachen-Sichtkegel (#67/#68):
 * Füllung <= 0.12, radial weich, sodass Fugen/Boden darunter lesbar bleiben.
 */
export function createSoftVisionFloorMaterial(color: number, opacity: number, fogDensity = 0.018): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: Math.min(0.12, opacity) },
      uFogDensity: { value: fogDensity },
    },
    vertexShader: VISION_FLOOR_VERT,
    fragmentShader: VISION_FLOOR_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

let softPoolTexCache: THREE.CanvasTexture | null = null;
/** Weicher radialer Lichtfleck am Boden (Ausblendung über äußere 40 % des Radius). */
export function createSoftLightPoolTexture(): THREE.CanvasTexture {
  if (softPoolTexCache) return softPoolTexCache;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.88)');
  grad.addColorStop(0.38, 'rgba(255,255,255,0.68)');
  grad.addColorStop(0.60, 'rgba(255,255,255,0.40)');
  grad.addColorStop(0.78, 'rgba(255,255,255,0.13)');
  grad.addColorStop(0.91, 'rgba(255,255,255,0.03)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  softPoolTexCache = tex;
  return tex;
}

let dustTexCache: THREE.CanvasTexture | null = null;
function getDustSpriteTexture(): THREE.CanvasTexture {
  if (dustTexCache) return dustTexCache;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  dustTexCache = tex;
  return tex;
}

/**
 * Verwaltet alle 12-seitigen Fake-Lichtkegel + gebündelten Staubpartikel in einer Szene.
 * Alle Staubflocken laufen über einen einzigen `THREE.Points`-Draw-Call (0 GC im Loop).
 */
export class LightConeSystem {
  readonly group = new THREE.Group();
  private readonly cones: ConeEntry[] = [];
  private readonly dustVolumes: DustVolume[] = [];
  private dustPoints: THREE.Points | null = null;
  private dustPosAttr: THREE.BufferAttribute | null = null;
  private dustColAttr: THREE.BufferAttribute | null = null;
  private dustSeeds: Float32Array | null = null;
  private dustActive = true;
  private conesEnabled = true;
  private dustEnabled = true;
  private powerOn = true;
  private fogDensity = 0.018;

  private static sharedConeGeo: THREE.CylinderGeometry | null = null;

  constructor() {
    if (!LightConeSystem.sharedConeGeo) {
      // 12-seitiger offener Kegelstumpf: oben (y=+0.5) schmal an der Lampe, unten (y=-0.5) breit am Boden
      LightConeSystem.sharedConeGeo = new THREE.CylinderGeometry(0.14, 1, 1, 12, 1, true);
    }
  }

  setFogDensity(density: number): void {
    this.fogDensity = density;
    for (const c of this.cones) {
      c.mat.uniforms.uFogDensity.value = density;
    }
  }

  addCone(spec: LampConeSpec, particlesPerCone = 48): void {
    const mat = createSoftLightConeMaterial(spec.color, spec.opacity, this.fogDensity);
    const mesh = new THREE.Mesh(LightConeSystem.sharedConeGeo!, mat);
    mesh.position.set(spec.x, spec.y - spec.height / 2, spec.z);
    mesh.scale.set(spec.radius, spec.height, spec.radius);
    mesh.renderOrder = 3;
    this.group.add(mesh);
    this.cones.push({ mesh, mat, powered: spec.powered, baseOpacity: spec.opacity });

    if (particlesPerCone > 0) {
      this.dustVolumes.push({
        cx: spec.x,
        cz: spec.z,
        topY: spec.y - 0.12,
        height: Math.max(0.8, spec.height - 0.25),
        radius: Math.max(0.45, spec.radius * 0.62),
        powered: spec.powered,
        startIdx: 0,
        count: particlesPerCone,
      });
    }
  }

  /** Baut das gemeinsame `THREE.Points`-Objekt für alle Staubpartikel auf einmal. */
  finalizeDust(): void {
    if (this.dustPoints) {
      this.group.remove(this.dustPoints);
      this.dustPoints.geometry.dispose();
    }
    let total = 0;
    for (const v of this.dustVolumes) {
      v.startIdx = total;
      total += v.count;
    }
    if (total === 0) return;

    const positions = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);
    const seeds = new Float32Array(total * 3);
    let s = 1337;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (const v of this.dustVolumes) {
      for (let i = 0; i < v.count; i++) {
        const idx = v.startIdx + i;
        const angle = rnd() * Math.PI * 2;
        const fracY = rnd();
        const r = (0.15 + 0.85 * Math.sqrt(rnd())) * v.radius * (0.25 + 0.75 * fracY);
        positions[idx * 3] = v.cx + Math.cos(angle) * r;
        positions[idx * 3 + 1] = v.topY - fracY * v.height;
        positions[idx * 3 + 2] = v.cz + Math.sin(angle) * r;
        colors[idx * 3] = 1;
        colors[idx * 3 + 1] = 0.91;
        colors[idx * 3 + 2] = 0.76;

        seeds[idx * 3] = rnd() * Math.PI * 2;
        seeds[idx * 3 + 1] = 0.04 + rnd() * 0.025; // Sinkgeschwindigkeit ~0.05 m/s
        seeds[idx * 3 + 2] = r;
      }
    }

    const geo = new THREE.BufferGeometry();
    this.dustPosAttr = new THREE.BufferAttribute(positions, 3);
    this.dustColAttr = new THREE.BufferAttribute(colors, 3);
    geo.setAttribute('position', this.dustPosAttr);
    geo.setAttribute('color', this.dustColAttr);
    this.dustSeeds = seeds;

    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: getDustSpriteTexture(),
      size: 0.018, // 1–2 px feine Staubflocken statt unscharfer Kleckse (A45)
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.renderOrder = 4;
    this.group.add(this.dustPoints);
    this.syncVisibility();
  }

  applyQuality(preset: QualityPreset): void {
    this.conesEnabled = preset.enableLightCones;
    this.dustEnabled = preset.enableDust;
    this.syncVisibility();
  }

  setPower(on: boolean): void {
    this.powerOn = on;
    this.syncVisibility();
  }

  private syncVisibility(): void {
    for (const c of this.cones) {
      c.mesh.visible = this.conesEnabled && (!c.powered || this.powerOn);
    }
    this.dustActive = this.dustEnabled && this.powerOn;
    if (this.dustPoints) {
      this.dustPoints.visible = this.dustActive;
    }
  }

  update(dt: number, nowSec: number, cameraPos?: THREE.Vector3): void {
    if (!this.dustActive || !this.dustPosAttr || !this.dustSeeds) return;
    const arr = this.dustPosAttr.array as Float32Array;
    const colArr = this.dustColAttr?.array as Float32Array | undefined;
    const seeds = this.dustSeeds;
    for (const v of this.dustVolumes) {
      if (v.powered && !this.powerOn) continue;
      const bottomY = v.topY - v.height;
      for (let i = 0; i < v.count; i++) {
        const idx = (v.startIdx + i) * 3;
        let y = arr[idx + 1] - seeds[idx + 1] * dt;
        if (y < bottomY) y = v.topY;
        arr[idx + 1] = y;
        const phase = seeds[idx] + nowSec * 0.9;
        arr[idx] += Math.sin(phase) * 0.018 * dt;
        arr[idx + 2] += Math.cos(phase * 0.85) * 0.018 * dt;

        // Partikel näher als 1,5 m zur Kamera komplett ausblenden (sanft bis 2,2 m)
        if (colArr) {
          let vis = 1;
          if (cameraPos) {
            const dx = arr[idx] - cameraPos.x;
            const dy = arr[idx + 1] - cameraPos.y;
            const dz = arr[idx + 2] - cameraPos.z;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 <= 2.25) vis = 0; // < 1.5 m -> unsichtbar
            else if (d2 < 4.84) vis = (Math.sqrt(d2) - 1.5) / 0.7;
          }
          colArr[idx] = vis;
          colArr[idx + 1] = 0.91 * vis;
          colArr[idx + 2] = 0.76 * vis;
        }
      }
    }
    this.dustPosAttr.needsUpdate = true;
    if (this.dustColAttr) this.dustColAttr.needsUpdate = true;
  }
}

/**
 * Kapselt `EffectComposer` + `UnrealBloomPass` (Stärke 0.6, Radius 0.4, Schwelle 0.85) + `OutputPass`,
 * ohne `src/main.ts` ändern zu müssen. Auf Qualitätsstufe „Niedrig“ wird Bloom komplett umgangen.
 */
export class BloomPipeline {
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly origRender: THREE.WebGLRenderer['render'];
  private readonly sizeVec = new THREE.Vector2();
  private lastW = 0;
  private lastH = 0;
  private lastPr = 0;
  private activeInPass = false;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    camera: THREE.Camera,
    preset: QualityPreset,
  ) {
    this.origRender = renderer.render.bind(renderer);
    renderer.getSize(this.sizeVec);
    const pr = renderer.getPixelRatio();
    this.lastW = Math.max(1, Math.floor(this.sizeVec.x));
    this.lastH = Math.max(1, Math.floor(this.sizeVec.y));
    this.lastPr = pr;

    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(this.lastW * pr)),
      Math.max(1, Math.floor(this.lastH * pr)),
      { type: THREE.HalfFloatType, samples: preset.level === 'high' ? 4 : preset.level === 'medium' ? 2 : 0 },
    );
    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(this.lastW, this.lastH);

    this.composer.addPass(new RenderPass(scene, camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.lastW, this.lastH),
      0.44, // Dezent, überstrahlt kleine Räume nicht
      0.35, // Kompakter Glow-Radius
      1.08, // Schwelle > 1.0: Wände/Decken/Waffen bleiben matt, nur Emissives glühen!
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.bloomPass.enabled = preset.enableBloom;

    renderer.render = (s: THREE.Object3D, c: THREE.Camera) => {
      if (this.activeInPass || s !== this.scene || this.renderer.getRenderTarget() !== null) {
        this.origRender(s, c);
        return;
      }
      this.syncViewport();
      this.activeInPass = true;
      try {
        this.composer.render();
      } finally {
        this.activeInPass = false;
      }
    };
  }

  applyQuality(preset: QualityPreset): void {
    this.bloomPass.enabled = preset.enableBloom;
    this.syncViewport();
  }

  private syncViewport(): void {
    this.renderer.getSize(this.sizeVec);
    const w = Math.max(1, Math.floor(this.sizeVec.x));
    const h = Math.max(1, Math.floor(this.sizeVec.y));
    const pr = this.renderer.getPixelRatio();
    if (w !== this.lastW || h !== this.lastH || pr !== this.lastPr) {
      this.lastW = w;
      this.lastH = h;
      this.lastPr = pr;
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
      this.bloomPass.setSize(w, h);
    }
  }
}
