import * as THREE from 'three';
import {
  isMelee, reticleOf, RETICLE_COLORS, RETICLE_SHAPES, skinOf, weaponById,
  type AttachmentId, type AttachmentSlot, type Reticle, type SkinPattern, type WeaponBuild, type WeaponClass, type WeaponId,
} from '../../core/weapons';
import { Forge, type LensMask, type Look, type Part } from './forge';
import { optic, type GunBuilder, type Mounts, type Optic, type Spot } from './kit';
import { WEB } from '../../edition';
import { BATONS } from './batons';
import { KNIVES, type KnifeMounts } from './knives';
import { LONGGUNS } from './longguns';
import { PISTOLS } from './pistols';

/**
 * Baut aus einer Zusammenstellung (`WeaponBuild`) das fertige Waffenmodell.
 * Verwendet von Werkstatt, Ego-Ansicht, Mitspielern und Ausstellungsstücken. Mündung −z, oben +y, rechts +x, Meter.
 */
export interface WeaponModelRig {
  group: THREE.Group;
  /** Bewegliche Teile; Ruhelage in `userData.rest`. */
  parts: Partial<Record<Part, THREE.Group>>;
  slide: THREE.Group;
  mag: THREE.Group;
  cylinder?: THREE.Group;
  muzzlePoint: THREE.Vector3;
  /** Punkt, der beim Zielen in der Bildmitte liegt (Kimme oder Augenlinse). */
  aimOffset: THREE.Vector3;
  /** Richtung, in die das Magazin herausgezogen wird. */
  magDir: THREE.Vector3;
  eject: THREE.Vector3;
  hand: THREE.Vector3;
  support: THREE.Vector3 | null;
  hotspots: Partial<Record<AttachmentSlot | 'skin', THREE.Vector3>>;
  /** Optik mit Zielbild in der Linse; `null` = offene Visierung. */
  optic: {
    id: AttachmentId | 'factory';
    lens: THREE.Mesh;
    setZoom: (scale: number) => void;
    /** Beim Zielen gibt die Linse den Blick frei: Tubus und Lauf davor werden ausgespart. */
    clear: (camera: THREE.Camera | null) => void;
    mask: LensMask;
  } | null;
  bead: THREE.Mesh | null;
  laserBeam?: THREE.Mesh;
  partCount: number;
  id: WeaponId;
  cls: WeaponClass;
  mutated: boolean;
  skinPattern: SkinPattern | 'factory';
  dispose: () => void;
}

/** Werksfarben: Gehäuse, Griffteile, Akzent; `true` = Griffteile aus Holz. */
const FACTORY: Record<WeaponId, readonly [number, number, number, boolean?]> = {
  k9: [0x565c64, 0x2f3237, 0xc8cdd3], bruno: [0x6b7178, 0x966444, 0xc8a468, true], kolibri: [0x343940, 0x202328, 0x9aa2ad], wespe: [0x3b4148, 0x25282d, 0xdfb824],
  hammer: [0x4c5157, 0x94694a, 0xc0c6ce, true], falke: [0x4b5246, 0x272b25, 0xb8b292], nadel: [0x4a4f55, 0x5b5f55, 0xd4d0c4], ambos: [0x383d43, 0x25282c, 0xc49540],
  ppk: [0x42464b, 0x2a2422, 0xb9bec4], glock17: [0x3f4347, 0x2a2c2f, 0xb0b5ba], m92: [0x3a3d42, 0x232426, 0xb9bec4], m1911: [0x5a6067, 0x8c5c3e, 0xc9ccd0, true],
  p226: [0x43474c, 0x252629, 0xaab0b6], deagle: [0x9aa1a8, 0x1b1c1e, 0xdfe3e6], uzi: [0x33373c, 0x231e1a, 0xa0a6ac], mp5: [0x2b2f33, 0x1d1f22, 0xa0a6ac],
  p90: [0x24272b, 0x2a2d31, 0x9aa1a8], spas12: [0x2e3236, 0x1e2023, 0xa0a6ac], ak47: [0x45494d, 0xa5744a, 0xb9bdc1, true], m4a1: [0x34383d, 0x212428, 0xa6acb2],
  aug: [0x2b2e32, 0x5f6b45, 0xb7bf9a], svd: [0x44484c, 0xa06f48, 0xb4b9be, true], awm: [0x2c3034, 0x55603f, 0xa5ab8a], m82: [0x3e4247, 0x2a2c2f, 0xb4b9be],
  m249: [0x30343a, 0x232629, 0xa3a88f],
  kampfmesser: [0x8d949b, 0x5a3820, 0xb9bec3], springer: [0xc3c8cd, 0x17181a, 0xd8dce0], butterfly: [0xb8bec4, 0x9aa1a8, 0xe0e4e7], karambit: [0x7f868d, 0x24272b, 0xc3c8cd],
  machete: [0x9aa0a5, 0x3a241a, 0xc9ced2],
};

const GLOW: Record<WeaponId, number> = {
  k9: 0x38bdf8, bruno: 0x60a5fa, kolibri: 0x34d399, wespe: 0xa3e635, hammer: 0xff6b2b, falke: 0xf43f5e, nadel: 0x2dd4bf, ambos: 0xffb020,
  ppk: 0x7fb4ff, glock17: 0x7dff5a, m92: 0xffc46b, m1911: 0x8fc6ff, p226: 0x6fe3ff, deagle: 0xffb52e, uzi: 0xff5fe0, mp5: 0x4f8cff, p90: 0xa56bff, spas12: 0xff5a12,
  ak47: 0xff8a2a, m4a1: 0xc07bff, aug: 0x7fd4ff, svd: 0x4dffc3, awm: 0x7aa2ff, m82: 0xff7a10, m249: 0xffd21f,
  kampfmesser: 0xbfe0ff, springer: 0xff3a5a, butterfly: 0xd8ff4a, karambit: 0x6bff7a, machete: 0xff4a12,
};

/** Leuchtfarbe der Betäubungswaffen (Web-Fassung). */
const STUN_GLOW = 0x35c8ff;
const BATON_COLORS: readonly [number, number, number, boolean?] = [0x3a4048, 0x1c1f23, 0xd9a916];

const v3 = ([f, y, x = 0]: Spot): THREE.Vector3 => new THREE.Vector3(x / 1000, y / 1000, -f / 1000);

// ── Zielbild in der Linse ───────────────────────────────────────────────────

const RETICLE_VERT = /* glsl */ `
varying vec3 vPos;
varying vec3 vAxis;
varying vec3 vUp;
varying vec2 vLens;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vPos = p.xyz;
  vAxis = (modelViewMatrix * vec4(0.0, 0.0, -1.0, 0.0)).xyz;
  vUp = (modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  vLens = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * p;
}`;

const RETICLE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform int uShape;
uniform float uSize;
uniform float uTan;
uniform float uTint;
uniform bool uRound;
varying vec3 vPos;
varying vec3 vAxis;
varying vec3 vUp;
varying vec2 vLens;
float seg(vec2 p, vec2 a, vec2 b, float w) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  float d = length(pa - ba * h);
  float e = fwidth(d) + 1e-5;
  return 1.0 - smoothstep(w - e, w + e, d);
}
float ring(vec2 p, float r, float w) {
  float d = abs(length(p) - r);
  float e = fwidth(d) + 1e-5;
  return 1.0 - smoothstep(w - e, w + e, d);
}
float disc(vec2 p, float r) {
  float d = length(p);
  float e = fwidth(d) + 1e-5;
  return 1.0 - smoothstep(r - e, r + e, d);
}
float shape(vec2 p) {
  float w = 0.07;
  if (uShape == 0) return disc(p, 0.24);
  if (uShape == 1) return max(seg(p, vec2(-1.0, 0.0), vec2(1.0, 0.0), w), seg(p, vec2(0.0, -1.0), vec2(0.0, 1.0), w));
  if (uShape == 2) return max(seg(p, vec2(-0.75), vec2(0.75), w), seg(p, vec2(-0.75, 0.75), vec2(0.75, -0.75), w));
  if (uShape == 3) return ring(p, 0.85, w);
  if (uShape == 4) return max(ring(p, 0.95, w), disc(p, 0.16));
  if (uShape == 5) return max(seg(p, vec2(-0.6, -0.65), vec2(0.0), 0.09), seg(p, vec2(0.6, -0.65), vec2(0.0), 0.09));
  if (uShape == 6) return max(max(seg(p, vec2(-1.1, 0.0), vec2(-0.3, 0.0), w), seg(p, vec2(0.3, 0.0), vec2(1.1, 0.0), w)), seg(p, vec2(0.0, -0.3), vec2(0.0, -1.2), w));
  if (uShape == 7) return max(max(seg(p, vec2(-1.1, 0.0), vec2(-0.35, 0.0), w), seg(p, vec2(0.35, 0.0), vec2(1.1, 0.0), w)), max(seg(p, vec2(0.0, -1.1), vec2(0.0, -0.35), w), seg(p, vec2(0.0, 0.35), vec2(0.0, 1.1), w)));
  if (uShape == 8) {
    float m = max(seg(p, vec2(-3.4, 0.0), vec2(3.4, 0.0), 0.035), seg(p, vec2(0.0, -3.4), vec2(0.0, 3.4), 0.035));
    for (int i = 1; i <= 4; i++) {
      float o = float(i) * 0.6;
      m = max(m, max(max(disc(p - vec2(o, 0.0), 0.09), disc(p + vec2(o, 0.0), 0.09)), max(disc(p - vec2(0.0, o), 0.09), disc(p + vec2(0.0, o), 0.09))));
    }
    return m;
  }
  vec2 q = abs(p);
  return max(max(seg(q, vec2(0.85, 0.85), vec2(0.45, 0.85), w), seg(q, vec2(0.85, 0.85), vec2(0.85, 0.45), w)), disc(p, 0.1));
}
void main() {
  if (uRound && dot(vLens, vLens) > 1.0) discard;
  // Zielbild im Unendlichen: nur Blickrichtungen nahe der Waffenachse treffen es
  vec3 axis = vAxis;
  vec2 dir = vPos.xy / -vPos.z - axis.xy / -axis.z;
  vec2 up = normalize(vUp.xy + vec2(0.0, 1e-5));
  vec2 p = vec2(dir.x * up.y - dir.y * up.x, dot(dir, up)) / (uTan * uSize);
  float m = shape(p);
  float halo = exp(-dot(p, p) * 1.4) * 0.10;
  float edge = uRound ? smoothstep(0.72, 1.0, length(vLens)) * 0.55 : 0.0;
  vec3 glass = vec3(0.16, 0.30, 0.42);
  float a = max(m, max(uTint, edge));
  vec3 col = mix(mix(glass, vec3(0.01), edge), uColor, m) + uColor * halo * (1.0 - m);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

export function reticleMaterial(r: Reticle, round: boolean, tint = 0.06): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: RETICLE_VERT, fragmentShader: RETICLE_FRAG, transparent: true, depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(RETICLE_COLORS[r.color]) },
      uShape: { value: RETICLE_SHAPES.indexOf(r.shape) },
      uSize: { value: [0.02, 0.034, 0.054][r.size - 1] },
      uTan: { value: 1 }, uTint: { value: tint }, uRound: { value: round },
    },
  });
}

// ── Zusammenbau ─────────────────────────────────────────────────────────────

const BUILDERS: Partial<Record<WeaponId, GunBuilder>> = { ...PISTOLS, ...LONGGUNS };

export function createWeaponModel(build: WeaponBuild): WeaponModelRig {
  const def = weaponById(build.id) ?? weaponById('k9')!;
  const skin = skinOf(def.id, build.skin);
  const [c0, c1, c2, wood = false] = WEB && isMelee(def.id) ? BATON_COLORS : FACTORY[def.id];
  const look: Look = { colors: skin ? skin.colors : [c0, c1, c2], wood: !skin && wood, skin, glow: WEB ? STUN_GLOW : GLOW[def.id], mutated: build.mutated };
  const k = new Forge(look);
  const att = build.attachments;

  const owned: { dispose: () => void }[] = [];
  let m: Mounts | null = null;
  let kn: KnifeMounts | null = null;
  let sight: Optic | null = null;
  let sightId: AttachmentId | 'factory' | null = null;
  if (isMelee(def.id)) kn = (WEB ? BATONS : KNIVES)[def.id as keyof typeof KNIVES](k, att);
  else {
    m = BUILDERS[def.id]!(k, att);
    sightId = att.sight ?? (def.cls === 'sniper' ? 'factory' : null);
    sight = sightId ? optic(k, sightId, m.sight) : null;
  }
  if (WEB && m) {
    // Energiezelle und Ring an der Mündung: jede Waffe ist als Betäubungswaffe zu erkennen
    const [f0, f1, y, w] = m.glow[0];
    k.b('body', 'X', f0, f1, y - 1.6, y + 1.6, w + 1.1, { bevel: 0.3 });
    if (!build.mutated) k.ring('body', 'X', m.muzzleR + 1.6, 1.2, m.barrel[0], m.barrel[1]);
  }
  if (build.mutated) {
    for (const [f0, f1, y, w] of (m ?? kn)!.glow) {
      k.b('body', 'X', f0, f1, y - 1.3, y + 1.3, w + 1.1, { bevel: 0.3 });
      for (let i = 0; i < 3; i++) k.b('body', 'X', f0 + (f1 - f0) * (0.2 + i * 0.3), f0 + (f1 - f0) * (0.2 + i * 0.3) + 5, y - 3.4, y + 3.4, w + 1, { bevel: 0.4, slant: 3 });
    }
    if (m) k.ring('body', 'X', m.muzzleR + 1.6, 1.2, m.barrel[0], m.barrel[1]);
  }

  const partCount = k.parts;
  const group = k.finish();
  const part = (p: Part): THREE.Group => k.groups.get(p) ?? (() => {
    const g = new THREE.Group();
    g.userData.rest = new THREE.Vector3();
    g.userData.noBatch = true;
    group.add(g);
    k.groups.set(p, g);
    return g;
  })();
  const slide = part('slide');
  const mag = part('mag');

  let lensInfo: WeaponModelRig['optic'] = null;
  if (sight && sightId) {
    const geo = sight.rect ? new THREE.PlaneGeometry(sight.rect[0] / 500, sight.rect[1] / 500) : new THREE.CircleGeometry(sight.radius / 1000, 36);
    const mat = reticleMaterial(reticleOf(build), !sight.rect);
    const lens = new THREE.Mesh(geo, mat);
    lens.position.copy(v3(sight.lens));
    lens.renderOrder = 6;
    lens.userData.noBatch = true;
    group.add(lens);
    owned.push(geo, mat);
    const half: [number, number] = sight.rect ? [sight.rect[0] / 1000, sight.rect[1] / 1000] : [sight.radius / 1000, sight.radius / 1000];
    k.mask.round.value = sight.rect ? 0 : 1;
    const [mid, edge] = [new THREE.Vector3(), new THREE.Vector3()];
    lensInfo = {
      id: sightId, lens, mask: k.mask, setZoom: (s) => (mat.uniforms.uTan.value = s),
      clear: (cam) => {
        if (!cam) return void (k.mask.rect.value.z = 0);
        lens.updateWorldMatrix(true, false);
        cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
        lens.localToWorld(mid.set(0, 0, 0)).project(cam);
        lens.localToWorld(edge.set(half[0], half[1], 0)).project(cam);
        k.mask.rect.value.set(mid.x, mid.y, Math.abs(edge.x - mid.x) * 0.985, Math.abs(edge.y - mid.y) * 0.985);
      },
    };
  }

  // Leuchtpunkt auf dem Korn: ohne Aufsatz immer ein klarer Zielpunkt genau in der Bildmitte
  let bead: THREE.Mesh | null = null;
  if (m && !sight) {
    const geo = new THREE.CircleGeometry(1, 20);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff4a1c, depthTest: false, depthWrite: false, transparent: true, toneMapped: false });
    bead = new THREE.Mesh(geo, mat);
    bead.position.copy(v3([Math.max(m.muzzle[0] - 14, m.aim[0] + 60), m.aim[1]]));
    bead.renderOrder = 7;
    // Klein anlegen: die Werkstatt rahmt das ganze Modell ein; in der Hand setzt die Ansicht die Größe je nach Abstand
    bead.scale.setScalar(0.001);
    bead.visible = false;
    bead.userData.noBatch = true;
    group.add(bead);
    owned.push(geo, mat);
  }

  let laserBeam: THREE.Mesh | undefined;
  if (m && (att.rail === 'laser' || att.rail === 'greenlaser')) {
    const len = 14;
    const geo = new THREE.CylinderGeometry(0.0007, 0.0011, len, 6, 1, true);
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 0, -len / 2);
    const mat = new THREE.MeshBasicMaterial({ color: att.rail === 'laser' ? 0xff2a1f : 0x3bff5a, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
    laserBeam = new THREE.Mesh(geo, mat);
    laserBeam.position.copy(v3([m.rail[0] + 38, m.rail[1], m.rail[2]]));
    laserBeam.userData.noBatch = true;
    group.add(laserBeam);
    owned.push(geo, mat);
  }

  const hotspots: WeaponModelRig['hotspots'] = {};
  if (m) {
    const spots: Partial<Record<AttachmentSlot, Spot | undefined>> = {
      sight: sight ? [m.sight[0], sight.y] : [m.sight[0], m.sight[1] + 8], muzzle: m.muzzle, barrel: m.barrel, magazine: m.mag, grip: m.grip, rail: m.rail, stock: m.stock,
    };
    for (const s of def.slots) if (spots[s]) hotspots[s] = v3(spots[s]);
    hotspots.skin = v3([m.eject[0] - 30, m.eject[1] - 8, m.eject[2]]);
  } else if (kn) {
    hotspots.blade = v3(kn.blade);
    hotspots.handle = v3(kn.handle);
    hotspots.skin = v3(kn.skin);
  }

  return {
    group, parts: Object.fromEntries(k.groups) as WeaponModelRig['parts'], slide, mag, cylinder: k.groups.get('cylinder'),
    muzzlePoint: v3(m ? m.muzzle : kn!.tip),
    aimOffset: sight ? v3(sight.lens) : m ? v3(m.aim) : new THREE.Vector3(),
    magDir: m ? new THREE.Vector3(0, m.magDir[1], -m.magDir[0]).normalize() : new THREE.Vector3(0, -1, 0),
    eject: m ? v3(m.eject) : new THREE.Vector3(),
    hand: m ? v3(m.hand) : v3(kn!.hand),
    support: m?.support ? v3(m.support) : null,
    hotspots, optic: lensInfo, bead, laserBeam, partCount, id: def.id, cls: def.cls, mutated: build.mutated, skinPattern: skin?.pattern ?? 'factory',
    dispose: () => {
      k.dispose();
      for (const o of owned) o.dispose();
    },
  };
}

export const SLOT_LABEL_DE: Record<AttachmentSlot, string> = {
  sight: 'Visier', muzzle: 'Mündung', barrel: 'Lauf', magazine: 'Magazin', grip: 'Griff', rail: 'Schiene', stock: 'Schulterstütze', blade: 'Klinge', handle: 'Messergriff',
};

export const CLASS_LABEL_DE: Record<WeaponClass, string> = {
  pistol: 'Pistole', revolver: 'Revolver', machinePistol: 'Reihenpistole', smg: 'Maschinenpistole', shotgun: 'Flinte', rifle: 'Sturmgewehr', sniper: 'Präzisionsgewehr', lmg: 'Maschinengewehr', melee: 'Messer',
};
