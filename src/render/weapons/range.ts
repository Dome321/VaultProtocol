import * as THREE from 'three';
import type { Vec3 } from '../../core/math';
import { CombatVfxPool } from '../combatVfx';
import { getMaterial } from '../materials';

/** Schießstand der Werkstatt: Halle mit Klappzielen, Ringscheiben und einer Stoffpuppe für Messer. Schussrichtung −z. */
export interface RangeHit {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  /** Getroffenes Ziel, sonst Wand oder Boden. */
  target: RangeTarget | null;
  distance: number;
}

export interface RangeTarget {
  kind: 'steel' | 'paper' | 'dummy';
  group: THREE.Group;
  /** Fußpunkt und Entfernung zur Standlinie. */
  z: number;
  health: number;
  /** Klappziel: 0 = steht, 1 = liegt. */
  down: number;
  downFor: number;
  wobble: number;
}

const HALF = 5;
const HEIGHT = 3.4;
const BACK = -33;
const FRONT = 4;
/** Bereich, in dem sich der Schütze bewegen darf. */
export const RANGE_FLOOR = { x: 4.2, near: 3, far: -0.35 } as const;
const STEEL_HEALTH = 100;
const DUMMY = { x: -3.3, z: -1.9 } as const;

function canvasMap(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const paperMap = () => canvasMap(512, 512, (g) => {
  g.fillStyle = '#efe9d8';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9; i++) {
    const r = 236 - i * 25;
    g.beginPath();
    g.arc(256, 256, r, 0, Math.PI * 2);
    g.fillStyle = i < 4 ? '#efe9d8' : i < 8 ? '#1b1d1f' : '#e5341d';
    g.fill();
    g.strokeStyle = i < 4 ? '#1b1d1f' : '#efe9d8';
    g.lineWidth = 2.5;
    g.stroke();
    if (i < 8) {
      g.fillStyle = i < 4 ? '#1b1d1f' : '#efe9d8';
      g.font = '700 17px "Barlow Condensed", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.fillText(String(i + 1), 256 + dx * (r - 12), 256 + dy * (r - 12));
    }
  }
});

const signMap = (text: string) => canvasMap(256, 128, (g) => {
  g.fillStyle = '#ffd400';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#141516';
  g.font = '800 104px "Barlow Condensed", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 70);
});

const foamMap = () => {
  const t = canvasMap(256, 256, (g) => {
    g.fillStyle = '#2b2d30';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const [px, py] = [x * 32, y * 32];
      for (const [col, pts] of [['#3d4044', [0, 0, 32, 0, 16, 16]], ['#34373b', [0, 0, 16, 16, 0, 32]], ['#212326', [32, 0, 32, 32, 16, 16]], ['#1a1c1e', [0, 32, 16, 16, 32, 32]]] as const) {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(px + pts[0], py + pts[1]);
        g.lineTo(px + pts[2], py + pts[3]);
        g.lineTo(px + pts[4], py + pts[5]);
        g.fill();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

export class RangeScene {
  readonly scene = new THREE.Scene();
  readonly targets: RangeTarget[] = [];
  readonly vfx = new CombatVfxPool();
  private readonly solids: THREE.Mesh[] = [];
  private readonly owned: { dispose(): void }[] = [];
  private readonly holes: THREE.InstancedMesh;
  private holeCount = 0;
  private readonly ray = new THREE.Raycaster();

  constructor() {
    this.scene.background = new THREE.Color(0x141516);
    this.scene.fog = new THREE.Fog(0x1a1c1e, 26, 60);
    this.room();
    this.holes = new THREE.InstancedMesh(this.own(new THREE.CircleGeometry(0.011, 10)), this.own(new THREE.MeshBasicMaterial({ color: 0x08090a, polygonOffset: true, polygonOffsetFactor: -4 })), 160);
    this.holes.count = 0;
    this.holes.frustumCulled = false;
    this.scene.add(this.holes, this.vfx.group);

    this.steel(-2.4, -8);
    this.steel(2.3, -15);
    this.steel(-1.9, -24);
    this.paper(1.35, -11);
    this.paper(0, -20);
    this.paper(2, -29);
    this.dummy();
  }

  private own<T extends { dispose(): void }>(o: T): T {
    this.owned.push(o);
    return o;
  }

  private box(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, parent: THREE.Object3D = this.scene, solid = true): THREE.Mesh {
    const m = new THREE.Mesh(this.own(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    if (solid) this.solids.push(m);
    return m;
  }

  private room(): void {
    const len = FRONT - BACK;
    const mid = (FRONT + BACK) / 2;
    const foam = foamMap();
    foam.repeat.set(len / 1.6, 2);
    const wall = this.own(new THREE.MeshStandardMaterial({ map: this.own(foam), roughness: 0.95 }));
    this.box(HALF * 2, 0.2, len, 0, -0.1, mid, getMaterial('floor-concrete', 5, 18));
    this.box(HALF * 2, 0.2, len, 0, HEIGHT + 0.1, mid, getMaterial('ceiling', 5, 18));
    for (const s of [-1, 1]) this.box(0.2, HEIGHT, len, s * (HALF + 0.1), HEIGHT / 2, mid, wall);
    this.box(HALF * 2, HEIGHT, 0.2, 0, HEIGHT / 2, FRONT + 0.1, getMaterial('wall-concrete', 5, 2));
    // Kugelfang: schräge Stahllamellen vor der Rückwand
    this.box(HALF * 2, HEIGHT, 0.2, 0, HEIGHT / 2, BACK - 0.1, getMaterial('wall-concrete', 5, 2));
    const steel = getMaterial('prop-metal');
    for (let i = 0; i < 7; i++) {
      const slat = this.box(HALF * 2, 0.5, 0.05, 0, 0.26 + i * 0.47, BACK + 0.35, steel);
      slat.rotation.x = -0.5;
    }
    // Pult mit Lücke links für die Messerpuppe
    this.box(6.2, 0.07, 0.55, 1.9, 1, -0.75, getMaterial('prop-wood-dark'));
    this.box(6.2, 0.96, 0.05, 1.9, 0.48, -0.98, steel);
    const yellow = this.own(new THREE.MeshStandardMaterial({ color: 0xffd400, roughness: 0.6 }));
    this.box(6.2, 0.05, 0.02, 1.9, 0.94, -0.47, yellow, this.scene, false);
    for (const x of [-1.25, 1.75, 4.75]) this.box(0.06, 2.3, 1.1, x, 1.15, -0.7, steel);
    for (let d = 5; d <= 30; d += 5) {
      this.box(HALF * 2, 0.012, 0.07, 0, 0.004, -d, yellow, this.scene, false);
      const sign = new THREE.Mesh(this.own(new THREE.PlaneGeometry(0.7, 0.35)), this.own(new THREE.MeshStandardMaterial({ map: this.own(signMap(String(d))), roughness: 0.7 })));
      sign.position.set(HALF - 0.02, 2.2, -d);
      sign.rotation.y = -Math.PI / 2;
      const left = sign.clone();
      left.position.x = -HALF + 0.02;
      left.rotation.y = Math.PI / 2;
      this.scene.add(sign, left);
    }
    // Lichtleisten
    const tube = this.own(new THREE.MeshBasicMaterial({ color: 0xfdf6e6 }));
    for (let z = 1.5; z > BACK; z -= 6.5) {
      this.box(3.4, 0.05, 0.14, 0, HEIGHT - 0.05, z, tube, this.scene, false).castShadow = false;
      const l = new THREE.PointLight(0xfff0d8, z > 0 ? 7 : 24, 13, 1.7);
      l.position.set(0, HEIGHT - 0.4, z);
      this.scene.add(l);
    }
    this.scene.add(new THREE.HemisphereLight(0xe8edf2, 0x3a3632, 1.15));
    const sun = new THREE.DirectionalLight(0xffffff, 0.7);
    sun.position.set(3, 5, 1);
    this.scene.add(sun);
  }

  private target(kind: RangeTarget['kind'], x: number, z: number, health: number): RangeTarget {
    const t: RangeTarget = { kind, group: new THREE.Group(), z, health, down: 0, downFor: 0, wobble: 0 };
    t.group.position.set(x, 0, z);
    this.scene.add(t.group);
    this.targets.push(t);
    return t;
  }

  /** Klappziel in Mannhöhe: dicke Stahlsilhouette auf einem Scharnier. */
  private steel(x: number, z: number): void {
    const t = this.target('steel', x, z, STEEL_HEALTH);
    const s = new THREE.Shape();
    const pts = [[-0.2, 0], [0.2, 0], [0.2, 0.62], [0.26, 0.7], [0.26, 1.16], [0.2, 1.28], [0.09, 1.33], [0.09, 1.38], [0.13, 1.44], [0.13, 1.6], [0.08, 1.68], [-0.08, 1.68], [-0.13, 1.6], [-0.13, 1.44], [-0.09, 1.38], [-0.09, 1.33], [-0.2, 1.28], [-0.26, 1.16], [-0.26, 0.7], [-0.2, 0.62]] as const;
    s.setFromPoints(pts.map(([px, py]) => new THREE.Vector2(px, py)));
    const plate = new THREE.Mesh(
      this.own(new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 })),
      this.own(new THREE.MeshStandardMaterial({ color: 0xd9dcdf, roughness: 0.55, metalness: 0.25 })),
    );
    plate.castShadow = true;
    plate.userData.target = t;
    t.group.add(plate);
    this.solids.push(plate);
    const mark = this.own(new THREE.MeshStandardMaterial({ color: 0xe5341d, roughness: 0.6 }));
    for (const [w, h, y] of [[0.2, 0.24, 1], [0.13, 0.1, 1.53]]) {
      const m = new THREE.Mesh(this.own(new THREE.PlaneGeometry(w, h)), mark);
      m.position.set(0, y, 0.034);
      t.group.add(m);
    }
    this.box(0.9, 0.06, 0.3, x, 0.03, z, getMaterial('prop-metal'));
  }

  private paper(x: number, z: number): void {
    const t = this.target('paper', x, z, Infinity);
    const mat = getMaterial('prop-metal');
    const board = this.box(1.04, 1.04, 0.04, 0, 1.58, -0.03, getMaterial('prop-wood'), t.group);
    board.userData.target = t;
    const sheet = new THREE.Mesh(this.own(new THREE.PlaneGeometry(0.96, 0.96)), this.own(new THREE.MeshStandardMaterial({ map: this.own(paperMap()), roughness: 0.9 })));
    sheet.position.set(0, 1.58, -0.005);
    sheet.userData.target = t;
    this.solids.push(sheet);
    t.group.add(sheet);
    // Hängt an einer Laufschiene
    for (const s of [-1, 1]) this.box(0.03, HEIGHT - 2.1, 0.03, s * 0.42, (HEIGHT + 2.1) / 2, -0.03, mat, t.group, false);
    this.box(0.1, 0.07, 9, x, HEIGHT - 0.03, z + 2, mat, this.scene, false);
  }

  private dummy(): void {
    const t = this.target('dummy', DUMMY.x, DUMMY.z, Infinity);
    const cloth = getMaterial('prop-fabric');
    const steel = getMaterial('prop-metal');
    const add = (w: number, h: number, d: number, y: number, mat: THREE.Material, x = 0) => {
      const m = this.box(w, h, d, x, y, 0, mat, t.group);
      m.userData.target = t;
    };
    this.box(0.6, 0.06, 0.6, DUMMY.x, 0.03, DUMMY.z, steel);
    add(0.09, 0.8, 0.09, 0.45, steel);
    add(0.44, 0.62, 0.26, 1.14, cloth);
    add(0.56, 0.16, 0.24, 1.47, cloth);
    add(0.22, 0.28, 0.22, 1.72, cloth);
    const tape = this.own(new THREE.MeshStandardMaterial({ color: 0xffd400, roughness: 0.7 }));
    for (const y of [0.98, 1.3]) {
      const band = new THREE.Mesh(this.own(new THREE.BoxGeometry(0.45, 0.05, 0.27)), tape);
      band.position.y = y;
      t.group.add(band);
    }
  }

  /** Nächster Treffer auf dem Strahl. Liegende Klappziele halten nichts auf. */
  cast(from: Vec3, dir: Vec3, range: number): RangeHit | null {
    this.scene.updateMatrixWorld();
    this.ray.set(new THREE.Vector3(from.x, from.y, from.z), new THREE.Vector3(dir.x, dir.y, dir.z));
    this.ray.far = range;
    for (const h of this.ray.intersectObjects(this.solids, false)) {
      const target = (h.object.userData.target as RangeTarget | undefined) ?? null;
      if (target?.kind === 'steel' && target.down > 0.2) continue;
      return { point: h.point, normal: h.face!.normal.clone().transformDirection(h.object.matrixWorld), target, distance: h.distance };
    }
    return null;
  }

  /** Treffer eintragen; liefert die Ringzahl bei Scheiben. */
  strike(h: RangeHit, damage: number): number | null {
    const t = h.target;
    if (!t) return null;
    t.wobble = 1;
    if (t.kind === 'steel') {
      t.health -= damage;
      if (t.health <= 0) t.downFor = 2.6;
      return null;
    }
    if (t.kind === 'dummy') return null;
    const m = new THREE.Matrix4().lookAt(h.normal, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).setPosition(h.point.clone().addScaledVector(h.normal, 0.004));
    const i = this.holeCount++ % 160;
    this.holes.setMatrixAt(i, m);
    this.holes.count = Math.min(160, this.holeCount);
    this.holes.instanceMatrix.needsUpdate = true;
    const r = Math.hypot(h.point.x - t.group.position.x, h.point.y - 1.58);
    return Math.max(0, Math.min(10, 10 - Math.floor(r / 0.047)));
  }

  /** Puppe in Reichweite des Messers? */
  reach(from: Vec3, dir: Vec3, range: number, arc: number): RangeTarget | null {
    const dx = DUMMY.x - from.x;
    const dz = DUMMY.z - from.z;
    const d = Math.hypot(dx, dz);
    const flat = Math.hypot(dir.x, dir.z) || 1;
    return d - 0.25 <= range && (dx * dir.x + dz * dir.z) / (d * flat) >= Math.cos(arc) ? this.targets.find((t) => t.kind === 'dummy')! : null;
  }

  update(dt: number): void {
    for (const t of this.targets) {
      t.wobble = Math.max(0, t.wobble - dt * 2.2);
      if (t.downFor > 0) {
        t.downFor -= dt;
        if (t.downFor <= 0) t.health = STEEL_HEALTH;
      }
      t.down += ((t.downFor > 0 ? 1 : 0) - t.down) * Math.min(1, dt * (t.downFor > 0 ? 14 : 5));
      const shake = Math.sin(t.wobble * 26) * t.wobble;
      if (t.kind === 'steel') t.group.rotation.x = -t.down * 1.5 + shake * 0.05;
      else if (t.kind === 'paper') t.group.rotation.y = shake * 0.03;
      else t.group.rotation.z = shake * 0.07;
    }
    this.vfx.update(dt);
  }

  reset(): void {
    this.holeCount = this.holes.count = 0;
    for (const t of this.targets) t.downFor = Math.min(t.downFor, 0.01);
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
    this.vfx.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) && !(o instanceof THREE.Line)) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
    this.holes.dispose();
  }
}
