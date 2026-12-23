import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SkinDef } from '../../core/weaponSkins';
import { skinSurface, TILE } from './skinTextures';

/**
 * Werkzeug zum Bauen der Waffenmodelle. Alle Maße in Millimetern, Seitenansicht: `f` = nach vorn (Mündung), `y` = nach oben.
 * Profile werden ausgestanzt und an den Kanten gefast; die Fasen sind heller, das wirkt wie blank gescheuertes Metall.
 * Im Modell gilt danach wie im Spiel: Mündung −z, oben +y, rechts +x, Meter.
 */

/** Oberfläche eines Teils. */
export type Tag =
  /** Gehäuse: trägt die Tarnung. */
  | 'H'
  /** Griffstücke, Schaft: Kunststoff oder Holz, mit Tarnung ebenfalls bemalt. */
  | 'F'
  /** Dunkler Stahl. */
  | 'M'
  /** Blanker Stahl. */
  | 'C'
  /** Schwarzer Kunststoff, Gummi. */
  | 'P'
  /** Akzentfarbe der Tarnung. */
  | 'A'
  /** Messing (Patronen). */
  | 'R'
  /** Leuchtpunkte am Visier. */
  | 'S'
  /** Leuchtteile der Mutation. */
  | 'X'
  /** Glas. */
  | 'L';

/** Bewegliche Baugruppen. */
export type Part = 'body' | 'slide' | 'mag' | 'cylinder' | 'hammer' | 'trigger' | 'blade' | 'handleA' | 'handleB';

/** Punkt im Profil: vorn, oben, Rundung der Ecke. */
export type Pt = readonly [f: number, y: number, r?: number];

interface ShapeOpts {
  x?: number;
  bevel?: number;
  holes?: readonly (readonly Pt[])[];
  color?: number;
  /** Rundungen glatt statt facettiert schattieren. */
  smooth?: boolean;
}

export interface Look {
  /** Gehäuse, Griffteile, Akzent. */
  colors: readonly [number, number, number];
  /** Griffteile aus Holz statt Kunststoff (nur ohne Tarnung). */
  wood: boolean;
  skin: SkinDef | undefined;
  glow: number;
  mutated: boolean;
}

const MM = 0.001;
const STEEL = 0x40454b;
const CHROME = 0xaab0b6;
const RUBBER = 0x232629;
const BRASS = 0xc99a3f;

/** Ecken abrunden: Punkte mit `r` werden durch einen kleinen Bogen ersetzt. */
export function roundProfile(pts: readonly Pt[]): [number, number][] {
  const out: [number, number][] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [px, py, r = 0] = pts[i];
    if (r <= 0) {
      out.push([px, py]);
      continue;
    }
    const a = pts[(i + n - 1) % n];
    const b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - px, a[1] - py);
    const lb = Math.hypot(b[0] - px, b[1] - py);
    const ra = Math.min(r, la * 0.49);
    const rb = Math.min(r, lb * 0.49);
    const s = [px + ((a[0] - px) / la) * ra, py + ((a[1] - py) / la) * ra];
    const e = [px + ((b[0] - px) / lb) * rb, py + ((b[1] - py) / lb) * rb];
    const steps = Math.max(2, Math.min(7, Math.round(r / 3) + 2));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      out.push([u * u * s[0] + 2 * u * t * px + t * t * e[0], u * u * s[1] + 2 * u * t * py + t * t * e[1]]);
    }
  }
  return out;
}

const area = (p: readonly (readonly [number, number])[]): number => p.reduce((s, [x, y], i) => {
  const [u, v] = p[(i + 1) % p.length];
  return s + x * v - u * y;
}, 0);

type Bucket = Map<string, THREE.BufferGeometry[]>;

// Feine Oberflächen: einmal gemalt, für alle Waffen gemeinsam
let grain: THREE.Texture | null = null;
let stipple: THREE.Texture | null = null;
function detail(kind: 'metal' | 'poly'): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const known = kind === 'metal' ? grain : stipple;
  if (known) return known;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  g.fillStyle = kind === 'metal' ? '#b4b4b4' : '#808080';
  g.fillRect(0, 0, s, s);
  let seed = 4711;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (kind === 'metal') {
    // Schlieren und Kratzer: helle Stellen rauer, dunkle glatter
    for (let i = 0; i < 900; i++) {
      g.globalAlpha = 0.1 + r() * 0.2;
      g.fillStyle = r() < 0.5 ? '#ffffff' : '#5a5a5a';
      g.fillRect(r() * s, r() * s, 10 + r() * 90, 1);
    }
    for (let i = 0; i < 40; i++) {
      g.globalAlpha = 0.5;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 0.6;
      g.beginPath();
      const x = r() * s;
      const y = r() * s;
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 40);
      g.stroke();
    }
  } else {
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const v = 90 + r() * 110;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x * 4 + (y % 2) * 2, y * 4, 3, 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (kind === 'poly') t.repeat.set(5, 5);
  if (kind === 'metal') grain = t;
  else stipple = t;
  return t;
}

let woodMap: THREE.Texture | null = null;
function woodTexture(): THREE.Texture | null {
  woodMap ??= skinSurface({ id: '__holz', name: '', price: 0, pattern: 'wood', colors: [0xd2c2b2, 0x8f7c6c, 0xf2eae0] }).map;
  return woodMap;
}

let studio: THREE.Texture | null = null;
/** Gemaltes Fotostudio als Spiegelbild im Metall; ohne das wirkt Stahl in dunklen Räumen schwarz. Gilt für jeden Renderer. */
export function studioEnvironment(): THREE.Texture | null {
  if (studio || typeof document === 'undefined') return studio;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#a9aeb4');
  sky.addColorStop(0.42, '#666b70');
  sky.addColorStop(0.52, '#3a3c3f');
  sky.addColorStop(1, '#1c1d1e');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 256);
  const box = (x: number, y: number, w: number, h: number, col: string, soft: number) => {
    g.shadowColor = col;
    g.shadowBlur = soft;
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  // Lichtwannen: kühl von vorn oben, warm von links, schmaler Streifen rechts
  box(40, 22, 150, 26, '#ffffff', 14);
  box(270, 34, 60, 62, '#fff1d8', 18);
  box(405, 48, 14, 88, '#dcebff', 10);
  box(210, 60, 10, 60, '#ffffff', 8);
  studio = new THREE.CanvasTexture(c);
  studio.mapping = THREE.EquirectangularReflectionMapping;
  studio.colorSpace = THREE.SRGBColorSpace;
  return studio;
}

/** Freie Sicht durch die Optik: Bildausschnitt (Mitte, halbe Größe in NDC), in dem die Waffe nicht gezeichnet wird. */
export interface LensMask {
  rect: { value: THREE.Vector4 };
  round: { value: number };
}

export function cutLens(m: THREE.Material, mask: LensMask): void {
  m.onBeforeCompile = (s) => {
    s.uniforms.uMask = mask.rect;
    s.uniforms.uMaskRound = mask.round;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vMaskPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMaskPos = gl_Position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vMaskPos;\nuniform vec4 uMask;\nuniform float uMaskRound;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (uMask.z > 0.0) {
  vec2 mp = abs(vMaskPos.xy / vMaskPos.w - uMask.xy) / uMask.zw;
  if (mix(max(mp.x, mp.y), length(mp), uMaskRound) < 1.0) discard;
}`);
  };
}

export class Forge {
  readonly groups = new Map<Part, THREE.Group>();
  /** Zahl der einzelnen Teile (für Tests). */
  parts = 0;
  private readonly buckets = new Map<Part, Bucket>();
  private readonly pivots = new Map<Part, readonly [number, number, number]>();
  private readonly owned: THREE.Material[] = [];
  private readonly materials = new Map<string, THREE.Material>();

  constructor(readonly look: Look) {}

  group(p: Part): THREE.Group {
    let g = this.groups.get(p);
    if (!g) {
      g = new THREE.Group();
      g.name = p;
      this.groups.set(p, g);
      this.buckets.set(p, new Map());
    }
    return g;
  }

  /** Drehpunkt einer Baugruppe (vor dem ersten Teil setzen). */
  pivot(p: Part, f: number, y: number, x = 0): void {
    this.group(p);
    this.pivots.set(p, [f, y, x]);
  }

  /** Ausgestanztes Seitenprofil mit gefasten Kanten; `w` = Breite quer zur Waffe. */
  e(part: Part, tag: Tag, w: number, pts: readonly Pt[], o: ShapeOpts = {}): void {
    const outline = roundProfile(pts);
    if (area(outline) < 0) outline.reverse();
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const h of o.holes ?? []) {
      const hole = roundProfile(h);
      if (area(hole) > 0) hole.reverse();
      shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
    }
    const bevel = Math.min(o.bevel ?? 1, w * 0.45);
    const depth = Math.max(0.1, w - bevel * 2);
    let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, {
      depth, curveSegments: 1, steps: 1, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.85, bevelOffset: -bevel * 0.85, bevelSegments: 1,
    });
    g.translate(0, 0, -depth / 2);
    if (o.smooth) g = toCreasedNormals(g, 0.6);
    this.add(part, tag, g, o, 'z');
  }

  /** Vorderansicht (quer, hoch) entlang der Waffe gezogen: Rahmen, Gehäuse mit Querschnitt. */
  n(part: Part, tag: Tag, f0: number, f1: number, pts: readonly Pt[], o: ShapeOpts = {}): void {
    const outline = roundProfile(pts);
    if (area(outline) < 0) outline.reverse();
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const h of o.holes ?? []) {
      const hole = roundProfile(h);
      if (area(hole) > 0) hole.reverse();
      shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
    }
    const len = f1 - f0;
    const bevel = Math.min(o.bevel ?? 1, len * 0.45);
    let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.1, len - bevel * 2), curveSegments: 1, steps: 1, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.85, bevelOffset: -bevel * 0.85, bevelSegments: 1,
    });
    // Zeichenebene (quer, hoch), Tiefe → vorn: (x, y, z) → (f = z, y, quer = −x)
    g.rotateY(Math.PI / 2);
    g.translate(f0 + bevel, 0, 0);
    if (o.smooth) g = toCreasedNormals(g, 0.6);
    this.add(part, tag, g, o, 'x');
  }

  /** Offenes Rohr mit Wandstärke, zum Hindurchsehen. */
  h(part: Part, tag: Tag, rOut: number, rIn: number, f0: number, f1: number, y: number, o: ShapeOpts & { r2?: number; seg?: number } = {}): void {
    const seg = o.seg ?? 24;
    const len = f1 - f0;
    const at = (g: THREE.BufferGeometry) => {
      g.rotateZ(-Math.PI / 2);
      g.translate(f0 + len / 2, y, 0);
      return g;
    };
    this.add(part, tag, at(new THREE.CylinderGeometry(o.r2 ?? rOut, rOut, len, seg, 1, true)), { x: o.x, color: o.color });
    const inner = new THREE.CylinderGeometry(rIn, rIn, len, seg, 1, true);
    inner.scale(-1, 1, 1);
    const flat = inner.toNonIndexed();
    flat.computeVertexNormals();
    this.add(part, 'P', at(flat), { x: o.x, color: 0x0b0c0d });
    for (const [f, side, r] of [[f0, -1, rOut], [f1, 1, o.r2 ?? rOut]] as const) {
      const ring = new THREE.RingGeometry(rIn, r, seg);
      ring.rotateY((side * Math.PI) / 2);
      ring.translate(f, y, 0);
      this.add(part, tag, ring, { x: o.x, color: o.color });
    }
  }

  /** Gefaster Quader von `f0` bis `f1` und `y0` bis `y1`. */
  b(part: Part, tag: Tag, f0: number, f1: number, y0: number, y1: number, w: number, o: ShapeOpts & { r?: number; slant?: number } = {}): void {
    const s = o.slant ?? 0;
    const r = o.r ?? 0;
    this.e(part, tag, w, [[f0, y0, r], [f1, y0, r], [f1 + s, y1, r], [f0 + s, y1, r]], { bevel: Math.min(1, (f1 - f0) * 0.2, Math.abs(y1 - y0) * 0.2), ...o });
  }

  /** Rohr entlang der Waffe; mit `bore` sieht man vorn in den Lauf. */
  t(part: Part, tag: Tag, r: number, f0: number, f1: number, y: number, o: ShapeOpts & { r2?: number; seg?: number; bore?: number } = {}): void {
    const len = f1 - f0;
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, len, o.seg ?? 20, 1);
    g.rotateZ(-Math.PI / 2);
    g.translate(f0 + len / 2, y, 0);
    this.add(part, tag, g, o);
    if (o.bore) {
      const h = new THREE.CircleGeometry(o.bore, 16);
      h.rotateY(Math.PI / 2);
      h.translate(f1 + 0.15, y, 0);
      this.add(part, 'P', h, { x: o.x, color: 0x050506 });
      const ring = new THREE.RingGeometry(o.bore, (o.r2 ?? r) * 0.96, 20);
      ring.rotateY(Math.PI / 2);
      ring.translate(f1 + 0.2, y, 0);
      this.add(part, 'C', ring, { x: o.x, color: 0x767c82 });
    }
  }

  /** Bolzen oder Knopf quer zur Waffe. */
  x(part: Part, tag: Tag, r: number, w: number, f: number, y: number, o: ShapeOpts & { seg?: number } = {}): void {
    const g = new THREE.CylinderGeometry(r, r, w, o.seg ?? 14);
    g.rotateX(Math.PI / 2);
    g.translate(f, y, 0);
    this.add(part, tag, g, o);
  }

  /** Senkrechter Zylinder. */
  v(part: Part, tag: Tag, r: number, y0: number, y1: number, f: number, o: ShapeOpts & { r2?: number; seg?: number } = {}): void {
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, y1 - y0, o.seg ?? 16);
    g.translate(f, (y0 + y1) / 2, 0);
    this.add(part, tag, g, o);
  }

  /** Ring quer zur Waffe (Fingerring, Trageöse). */
  ring(part: Part, tag: Tag, r: number, thick: number, f: number, y: number, o: ShapeOpts = {}): void {
    const g = new THREE.TorusGeometry(r, thick, 10, 26);
    g.translate(f, y, 0);
    this.add(part, tag, g, o);
  }

  /** Montageschiene mit Zähnen. */
  rail(part: Part, f0: number, f1: number, y: number, w = 21, tag: Tag = 'M'): void {
    this.b(part, tag, f0, f1, y, y + 2.6, w * 0.76, { bevel: 0.4 });
    const n = Math.max(2, Math.floor((f1 - f0) / 10));
    const step = (f1 - f0) / n;
    for (let i = 0; i < n; i++) this.b(part, tag, f0 + i * step + step * 0.24, f0 + (i + 1) * step - step * 0.24, y + 2.4, y + 5.4, w, { bevel: 0.7 });
  }

  /** Griffrillen: feine schräge Stege auf beiden Seiten. */
  ribs(part: Part, tag: Tag, f0: number, f1: number, n: number, y0: number, y1: number, w: number, slant = 0): void {
    const step = (f1 - f0) / n;
    for (let i = 0; i < n; i++) this.b(part, tag, f0 + i * step, f0 + i * step + step * 0.5, y0, y1, w, { bevel: 0.25, slant });
  }

  /** Schraube mit Schlitz auf beiden Seiten. */
  screw(part: Part, f: number, y: number, w: number, r = 2.6): void {
    this.x(part, 'C', r, w + 0.8, f, y, { color: 0x7d848b });
    this.b(part, 'P', f - r * 0.8, f + r * 0.8, y - 0.35, y + 0.35, w + 1.1, { bevel: 0, color: 0x0b0c0d });
  }

  /** Eigene Geometrie in Millimetern (f, y, quer) einbauen. */
  raw(part: Part, tag: Tag, g: THREE.BufferGeometry, o: ShapeOpts = {}): void {
    this.add(part, tag, g, o);
  }

  private add(part: Part, tag: Tag, source: THREE.BufferGeometry, o: ShapeOpts, bevelAxis?: 'x' | 'z'): void {
    this.group(part);
    let g = source.index ? source.toNonIndexed() : source;
    if (o.x) g.translate(0, 0, o.x);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const nor = g.getAttribute('normal') as THREE.BufferAttribute;
    const uv = new Float32Array(pos.count * 2);
    const col = new Float32Array(pos.count * 3);
    const { key, color } = this.surface(tag, o.color);
    const base = new THREE.Color(color);
    const tile = TILE / MM;
    for (let i = 0; i < pos.count; i += 3) {
      // je Dreieck eine Projektionsrichtung, damit nichts verschmiert
      const nx = Math.abs(nor.getX(i) + nor.getX(i + 1) + nor.getX(i + 2));
      const ny = Math.abs(nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2));
      const nz = Math.abs(nor.getZ(i) + nor.getZ(i + 1) + nor.getZ(i + 2));
      for (let k = i; k < i + 3; k++) {
        const [x, y, z] = [pos.getX(k), pos.getY(k), pos.getZ(k)];
        const [u, v] = nz >= nx && nz >= ny ? [x, y] : ny >= nx ? [x, z + 40] : [z + 90, y];
        uv[k * 2] = u / tile;
        uv[k * 2 + 1] = v / tile;
        const lean = bevelAxis ? Math.abs(bevelAxis === 'z' ? nor.getZ(k) : nor.getX(k)) : 0;
        const edge = lean > 0.3 && lean < 0.95 ? (key === 'metal' ? 1.75 : 1.28) : 1;
        col[k * 3] = Math.min(1, base.r * edge);
        col[k * 3 + 1] = Math.min(1, base.g * edge);
        col[k * 3 + 2] = Math.min(1, base.b * edge);
      }
    }
    // f → −z, quer → x
    g.rotateY(Math.PI / 2);
    const [pf, py, px] = this.pivots.get(part) ?? [0, 0, 0];
    g.translate(-px, -py, pf);
    g.scale(MM, MM, MM);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    const bucket = this.buckets.get(part)!;
    bucket.set(key, [...(bucket.get(key) ?? []), g]);
    this.parts++;
    if (g !== source) source.dispose();
  }

  /** Material und Farbe zu einer Oberfläche. */
  private surface(tag: Tag, color?: number): { key: string; color: number } {
    const { colors, skin, wood } = this.look;
    const painted = !!skin && skin.pattern !== 'plain';
    switch (tag) {
      case 'H': return painted && color === undefined ? { key: 'skin', color: 0xffffff } : { key: 'metal', color: color ?? colors[0] };
      case 'F':
        if (painted && color === undefined) return { key: 'skin', color: 0xffffff };
        return wood && color === undefined ? { key: 'wood', color: colors[1] } : { key: 'poly', color: color ?? colors[1] };
      case 'M': return { key: 'metal', color: color ?? STEEL };
      case 'C': return { key: 'metal', color: color ?? CHROME };
      case 'P': return { key: 'poly', color: color ?? RUBBER };
      case 'A': return { key: 'metal', color: color ?? colors[2] };
      case 'R': return { key: 'metal', color: color ?? BRASS };
      case 'S': return { key: 'light', color: color ?? 0x6cff8e };
      case 'X': return { key: 'mut', color: color ?? this.look.glow };
      case 'L': return { key: 'glass', color: color ?? 0x9fc4e6 };
    }
  }

  readonly mask: LensMask = { rect: { value: new THREE.Vector4(0, 0, 0, 0) }, round: { value: 1 } };

  private material(key: string): THREE.Material {
    let m = this.materials.get(key);
    if (m) return m;
    const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, envMap: studioEnvironment(), ...p });
    if (key === 'skin') {
      const s = skinSurface(this.look.skin!);
      m = std({
        map: s.map, roughness: s.roughness, metalness: s.metalness, envMapIntensity: 1.15,
        ...(s.emissive ? { emissive: 0xffffff, emissiveMap: s.emissive, emissiveIntensity: s.glow } : {}),
      });
    } else if (key === 'metal') m = std({ roughness: 0.6, metalness: 0.5, roughnessMap: detail('metal'), envMapIntensity: 1.5 });
    else if (key === 'poly') m = std({ roughness: 0.78, metalness: 0.03, bumpMap: detail('poly'), bumpScale: 0.35, envMapIntensity: 0.8 });
    else if (key === 'wood') m = std({ map: woodTexture(), roughness: 0.46, metalness: 0.02, envMapIntensity: 0.9 });
    else if (key === 'light') m = new THREE.MeshBasicMaterial({ vertexColors: true });
    else if (key === 'mut') m = std({ roughness: 0.3, metalness: 0.2, emissive: this.look.glow, emissiveIntensity: 1.8 });
    else m = std({ roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.6 });
    cutLens(m, this.mask);
    this.materials.set(key, m);
    this.owned.push(m);
    return m;
  }

  /** Fasst je Baugruppe alle Teile gleicher Oberfläche zu einem Netz zusammen. */
  finish(): THREE.Group {
    const root = new THREE.Group();
    root.add(this.group('body'));
    for (const [part, bucket] of this.buckets) {
      const g = this.groups.get(part)!;
      if (part !== 'body') root.add(g);
      const [pf, py, px] = this.pivots.get(part) ?? [0, 0, 0];
      g.position.set(px * MM, py * MM, -pf * MM);
      g.userData.rest = g.position.clone();
      g.userData.noBatch = true;
      for (const [key, list] of bucket) {
        const merged = mergeGeometries(list)!;
        for (const x of list) x.dispose();
        const mesh = new THREE.Mesh(merged, this.material(key));
        if (key === 'glass') mesh.renderOrder = 3;
        g.add(mesh);
      }
      bucket.clear();
    }
    return root;
  }

  dispose(): void {
    for (const g of this.groups.values()) g.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    // Texturen gehören dem gemeinsamen Vorrat und bleiben
    for (const m of this.owned) m.dispose();
  }
}
