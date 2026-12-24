import type { MissionDefinition } from '../core/mission';
import type { MissionPlan } from '../core/planboard';
import { paintPlan } from '../ui/planMap';
import { DEFAULT_FIT, type CharacterFit } from '../core/character';
import { createCharacter } from './models/character';
import { createFpsDowngradeTracker, evaluateFpsDowngrade, getLastManualQualityChangeMs, getQualityPreset, onQualityChange, pixelRatio, setQualityLevel } from './quality';
import * as THREE from 'three';
import {
  CELL, footprint, displayed, furnitureById, HQ_HEIGHT, hqSpawn, type HqDef, type HqLayout, type PlacedItem, type Rotation, type Surface, type VehicleId,
} from '../core/headquarters';
import { itemBox, WALL_ITEM_Y, type Ghost } from '../core/hqbuild';
import { configureTexture, createProceduralEnvironment, getMaterial } from './materials';
import { createFurniture, displaySpots, createVehicle } from './models/hqFurniture';
import type { BlockyHumanoidRig } from './models/humanoid';
import { HomeStage } from './homeStage';

/**
 * 3D-Ansicht des Hauptquartiers: Raum mit Wand-, Boden- und Deckenbelag, Möbel, Vorschau im Baumodus, eigene Figur im Menü.
 * Eigene, kleine Szene (unabhängig von den Missionen). Koordinaten wie `core/headquarters.ts`.
 */

export type HqView = { kind: 'self'; /** Figur in der freien Fläche links (Schnellstart). */ lobby?: boolean; /** Im eigenen Raum statt vor der Startkulisse. */ room?: boolean } | { kind: 'vehicle'; id: VehicleId } | { kind: 'walk' };

/** Ausstellungsplatz für Fahrzeuge, weit weg vom Raum. */
const SHOWROOM = new THREE.Vector3(200, 0, 0);
/** Startkulisse, ebenfalls weit weg. */
const HOME = new THREE.Vector3(300, 0, 0);
const YELLOW = 0xffd400;
const RED = 0xe5341d;

const canvasTexture = (draw: (c: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture => {
  const el = document.createElement('canvas');
  el.width = el.height = 512;
  draw(el.getContext('2d')!, 512);
  const t = configureTexture(new THREE.CanvasTexture(el));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

/** Fester Zufall für Muster (gleiches Bild bei jedem Start). */
const noise = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Klinker im Läuferverband, 1 Kachel = 2 × 2 m. */
const brickTexture = () => canvasTexture((c, s) => {
  c.fillStyle = '#b9ab98';
  c.fillRect(0, 0, s, s);
  const rows = 24;
  const cols = 8;
  for (let r = 0; r < rows; r++) for (let k = -1; k < cols; k++) {
    const n = noise(r * 31 + ((k + cols) % cols));
    c.fillStyle = `rgb(${126 + n * 48},${56 + n * 26},${42 + n * 18})`;
    c.fillRect((k + (r % 2) / 2) * (s / cols) + 2, r * (s / rows) + 2, s / cols - 4, s / rows - 4);
  }
});

/** Riffelblech mit versetzten Rauten, 1 Kachel = 2 × 2 m. */
const treadTexture = () => canvasTexture((c, s) => {
  c.fillStyle = '#7f858b';
  c.fillRect(0, 0, s, s);
  const n = 24;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    c.save();
    c.translate((x + 0.5) * (s / n), (y + 0.5) * (s / n));
    c.rotate((x + y) % 2 ? Math.PI / 4 : -Math.PI / 4);
    c.fillStyle = '#5e646a';
    c.fillRect(-7, -1, 14, 5);
    c.fillStyle = '#b4bac0';
    c.fillRect(-7, -3, 14, 4);
    c.restore();
  }
});

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** Material eines Belags; Texturen wiederholen sich alle 2 m (UV wird in `uvByMeters` gesetzt). */
function surfaceMaterial(id: string, surface: Surface): THREE.MeshStandardMaterial {
  const key = `${surface}:${id}`;
  const known = cache.get(key);
  if (known) return known;
  const tint = (m: THREE.MeshStandardMaterial, color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const x = m.clone();
    x.color.setHex(color);
    x.setValues(extra);
    return x;
  };
  const plain = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const make = (): THREE.MeshStandardMaterial => {
    switch (id) {
      case 'putz-weiss': return plain(0xe4e0d6);
      case 'putz-gruen': return plain(0x2f5a45);
      case 'putz-rot': return plain(0x7a2a25);
      case 'putz-blau': return plain(0x6b8397);
      case 'ziegel': return new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9 });
      case 'holz': return tint(getMaterial(surface === 'floor' ? 'prop-wood' : 'wall-woodpanels'), 0xffffff);
      case 'fliesen': return tint(getMaterial('floor-checker'), 0xffffff);
      case 'riffelblech': return new THREE.MeshStandardMaterial({ map: treadTexture(), roughness: 0.45, metalness: 0.6 });
      case 'marmor': return tint(getMaterial('floor-marble'), 0xffffff);
      default: return tint(getMaterial(surface === 'floor' ? 'floor-concrete' : surface === 'wall' ? 'wall-concrete' : 'ceiling'), surface === 'floor' ? 0xd8d8d8 : 0xffffff);
    }
  };
  const m = make();
  cache.set(key, m);
  return m;
}

/** Quader mit Belag im 2-m-Raster auf allen Seiten. */
function coveredBox(w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const u = Math.abs(n.getX(i)) > 0.5 ? d : w;
    const v = Math.abs(n.getY(i)) > 0.5 ? d : h;
    uv.setXY(i, (uv.getX(i) * u) / 2, (uv.getY(i) * v) / 2);
  }
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Klinge (−z) nach unten, flache Seite in den Raum. */
const BLADE_DOWN = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0));

export class HqScene {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  /** Liefert das Modell einer ausgestellten Waffe (kommt aus der Waffenkammer). */
  weaponModel: ((weaponId: string) => THREE.Object3D | null) | null = null;
  /** Aktueller Plan; er hängt gezeichnet auf der Planungstafel. */
  planPicture: (() => { mission: MissionDefinition; plan: MissionPlan; routes: boolean } | null) | null = null;
  private planCanvas: HTMLCanvasElement | null = null;
  private planTexture: THREE.CanvasTexture | null = null;

  private hq!: HqDef;
  private layout!: HqLayout;
  private readonly shell = new THREE.Group();
  private readonly south = new THREE.Group();
  private readonly furniture = new THREE.Group();
  private readonly models = new Map<number, THREE.Object3D>();
  private readonly spinning: THREE.Object3D[] = [];
  private readonly ghost = new THREE.Group();
  private ghostKey = '';
  private readonly ghostMat = new THREE.MeshBasicMaterial({ color: YELLOW, transparent: true, opacity: 0.55, depthWrite: false });
  private readonly frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: YELLOW }));
  private self: BlockyHumanoidRig;
  private fitKey = JSON.stringify(DEFAULT_FIT);
  /** Führungslicht für die Figur im Menü. */
  private readonly keyLight = new THREE.SpotLight(0xfff0da, 34, 9, 0.5, 0.7, 1.6);
  private readonly showroom = new THREE.Group();
  private readonly showLights: [THREE.SpotLight, number][] = [];
  private readonly home = new HomeStage();
  private vehicle: THREE.Object3D | null = null;
  /** Kamera im Menü: gleitet zum Ziel, statt zu springen. */
  private readonly camAt = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly goalAt = new THREE.Vector3();
  private readonly goalLook = new THREE.Vector3();
  private readonly mouse = new THREE.Vector2();
  private cut = true;
  private vehicleId: VehicleId | null = null;
  private view: HqView = { kind: 'self' };
  private time = 0;
  /** Beim Abräumen der Szene aufrufen. */
  readonly offQuality: () => void;
  private readonly fps = createFpsDowngradeTracker();
  private lastFrame = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: getQualityPreset().level !== 'minimal', powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(pixelRatio());
    this.renderer.shadowMap.enabled = getQualityPreset().shadowsEnabled;
    this.offQuality = onQualityChange((p) => this.renderer.setPixelRatio(pixelRatio(p)));
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.05, 120);
    this.scene.background = new THREE.Color(0x141516);
    this.scene.environment = createProceduralEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.35;
    this.scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x5a4a3a, 0.75), this.shell, this.south, this.furniture, this.ghost, this.frame, this.showroom);
    this.frame.visible = false;

    this.self = createCharacter(DEFAULT_FIT);
    this.scene.add(this.self.root, this.keyLight, this.keyLight.target);

    // Ausstellungsplatz: dunkler Boden mit gelber Standlinie
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x2c2e31, roughness: 0.55, metalness: 0.2 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const key = new THREE.SpotLight(0xfff1dc, 260, 30, 0.7, 0.6);
    key.position.set(-5, 8, 7);
    key.target.position.set(0, 0.5, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    const rim = new THREE.SpotLight(0xdfe6ff, 70, 30, 0.8, 0.8);
    rim.position.set(7, 5, -6);
    rim.target.position.set(0, 0.5, 0);
    for (const x of [-1.7, 1.7]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.01, 6), new THREE.MeshStandardMaterial({ color: YELLOW, roughness: 0.8 }));
      line.position.set(x, 0.005, 0);
      this.showroom.add(line);
    }
    this.showroom.add(floor);
    // Alle Lichter bleiben immer in der Szene: Eine andere Anzahl hieße, alle Shader neu zu bauen (Ruckler beim Blättern)
    for (const l of [key, rim]) {
      l.position.add(SHOWROOM);
      l.target.position.add(SHOWROOM);
      this.scene.add(l, l.target);
      this.showLights.push([l, l.intensity]);
    }
    this.showroom.position.copy(SHOWROOM);
    this.home.group.position.copy(HOME);
    this.scene.add(this.home.group);
    this.home.setVehicle('kastenwagen');
    this.showroom.visible = false;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointermove', (e) => this.mouse.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1));
  }

  /** Eigene Figur umziehen. */
  setCharacter(fit: CharacterFit): void {
    const key = JSON.stringify(fit);
    if (key === this.fitKey) return;
    this.fitKey = key;
    const next = createCharacter(fit);
    next.root.position.copy(this.self.root.position);
    next.root.visible = this.self.root.visible;
    this.scene.remove(this.self.root);
    this.scene.add(next.root);
    this.self = next;
  }

  resize(): void {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  /** Gebäude samt Einrichtung zeigen (auch als Vorschau vor dem Kauf). */
  setHq(hq: HqDef, layout: HqLayout): void {
    this.hq = hq;
    this.layout = layout;
    this.buildShell();
    this.refreshItems();
    this.setView(this.view);
  }

  private clear(g: THREE.Group): void {
    // Materialien und Möbelgeometrien sind geteilt bzw. klein; nur eigene Quader freigeben
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
      if (o instanceof THREE.Light && 'shadow' in o) (o as THREE.SpotLight).shadow?.map?.dispose();
    });
    g.clear();
  }

  /** Boden, Wände, Decke, Lampen – nach jedem Anstrich neu. */
  buildShell(): void {
    const { hq, layout } = this;
    const W = hq.w * CELL;
    const D = hq.d * CELL;
    const T = 0.3;
    this.clear(this.shell);
    this.clear(this.south);
    const put = (g: THREE.Group, m: THREE.Mesh, x: number, y: number, z: number) => {
      m.position.set(x, y, z);
      g.add(m);
    };
    const wall = surfaceMaterial(layout.paint.wall, 'wall');
    const dark = surfaceMaterial('beton', 'wall');
    put(this.shell, coveredBox(W + 2 * T, 0.2, D + 2 * T, surfaceMaterial(layout.paint.floor, 'floor')), 0, -0.1, 0);
    const roof = coveredBox(W + 2 * T, 0.2, D + 2 * T, surfaceMaterial(layout.paint.roof, 'roof'));
    roof.castShadow = false;
    put(this.shell, roof, 0, HQ_HEIGHT + 0.1, 0);
    put(this.shell, coveredBox(W + 2 * T, HQ_HEIGHT, T, wall), 0, HQ_HEIGHT / 2, -D / 2 - T / 2);
    put(this.shell, coveredBox(T, HQ_HEIGHT, D, wall), -W / 2 - T / 2, HQ_HEIGHT / 2, 0);
    put(this.shell, coveredBox(T, HQ_HEIGHT, D, wall), W / 2 + T / 2, HQ_HEIGHT / 2, 0);
    // Südwand mit Eingang (im Menü ausgeblendet, damit die Kamera hineinsieht)
    const doorX = -W / 2 + hq.door * CELL;
    const left = doorX + W / 2;
    const right = W / 2 - doorX - 2 * CELL;
    const sz = D / 2 + T / 2;
    put(this.south, coveredBox(left, HQ_HEIGHT, T, wall), -W / 2 + left / 2, HQ_HEIGHT / 2, sz);
    put(this.south, coveredBox(right, HQ_HEIGHT, T, wall), W / 2 - right / 2, HQ_HEIGHT / 2, sz);
    put(this.south, coveredBox(2 * CELL, HQ_HEIGHT - 2.15, T, wall), doorX + CELL, 2.15 + (HQ_HEIGHT - 2.15) / 2, sz);
    const steel = getMaterial('door-security');
    put(this.south, new THREE.Mesh(new THREE.BoxGeometry(2 * CELL, 2.15, 0.08), steel), doorX + CELL, 1.075, D / 2 + 0.1);
    put(this.south, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.07), new THREE.MeshStandardMaterial({ color: YELLOW, roughness: 0.6 })), doorX + 2 * CELL - 0.14, 1.05, D / 2 + 0.03);
    // Fußleiste und Deckenträger geben dem Raum Maßstab
    for (const [w, d, x, z] of [[W, 0.03, 0, -D / 2 + 0.015], [0.03, D, -W / 2 + 0.015, 0], [0.03, D, W / 2 - 0.015, 0]]) put(this.shell, coveredBox(w, 0.12, d, dark), x, 0.06, z);
    const steps = Math.max(2, Math.round(W / 4));
    for (let i = 1; i < steps; i++) put(this.shell, coveredBox(0.16, 0.18, D, dark), -W / 2 + (W / steps) * i, HQ_HEIGHT - 0.09, 0);
    // Leuchten: Röhren überall, echtes Licht an höchstens sechs Stellen (Leistung)
    const nx = Math.max(1, Math.min(3, Math.round(W / 6)));
    const nz = Math.max(1, Math.min(2, Math.round(D / 7)));
    const tube = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffeacb, emissiveIntensity: 2.2 });
    const power = 11 + (W * D) / (nx * nz) * 0.42;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const x = -W / 2 + (W / nx) * (i + 0.5) + 0.35;
      const z = -D / 2 + (D / nz) * (k + 0.5);
      put(this.shell, new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 1.5), dark), x, HQ_HEIGHT - 0.24, z);
      put(this.shell, new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 1.4), tube), x, HQ_HEIGHT - 0.29, z);
      const lamp = new THREE.PointLight(0xffe6c4, power, 0, 1.7);
      lamp.position.set(x, HQ_HEIGHT - 0.55, z);
      this.shell.add(lamp);
      if (i === Math.floor(nx / 2) && k === nz - 1) {
        lamp.castShadow = true;
        lamp.shadow.mapSize.set(1024, 1024);
        lamp.shadow.bias = -0.002;
        lamp.shadow.normalBias = 0.03;
      }
    }
    // Auf immer sechs Lampen auffüllen: gleiche Lichterzahl in jedem Gebäude
    for (let i = nx * nz; i < 6; i++) this.shell.add(new THREE.PointLight(0xffffff, 0, 1));
  }

  /** Möbel nach jeder Änderung an der Einrichtung abgleichen. */
  refreshItems(): void {
    this.clear(this.furniture);
    this.models.clear();
    this.spinning.length = 0;
    for (const it of this.layout.items) {
      const m = this.model(it);
      this.models.set(it.uid, m);
      this.furniture.add(m);
    }
    this.showSouthItems();
  }

  /** Bild auf der Planungstafel nachzeichnen. */
  refreshPlan(): void {
    const p = this.planPicture?.();
    if (!p) return;
    if (!this.planCanvas) {
      this.planCanvas = document.createElement('canvas');
      this.planCanvas.width = 1024;
      this.planCanvas.height = 648;
      this.planTexture = new THREE.CanvasTexture(this.planCanvas);
      this.planTexture.colorSpace = THREE.SRGBColorSpace;
      this.planTexture.anisotropy = 8;
    }
    paintPlan(this.planCanvas, p.mission, p.plan, { guards: p.routes, cameras: true, targets: true });
    this.planTexture!.needsUpdate = true;
  }

  private model(it: Pick<PlacedItem, 'item' | 'x' | 'z' | 'rot' | 'content'>): THREE.Object3D {
    const def = furnitureById(it.item)!;
    const g = def.category === 'bau' ? this.wallPiece(it.item, def.w * CELL, def.h) : createFurniture(it.item);
    if (it.content) {
      const hangs = def.mount === 'wall';
      displayed(it).forEach((id, i) => {
        const gun = id && this.weaponModel?.(id);
        if (!gun) return;
        const [x, y, width] = displaySpots(it.item)[i];
        // Messer hängen mit der Spitze nach unten nebeneinander
        if (it.item === 'messerbrett') gun.children[0].setRotationFromMatrix(BLADE_DOWN);
        const box = new THREE.Box3().setFromObject(gun);
        const size = box.getSize(new THREE.Vector3());
        const k = Math.min(it.item === 'messerbrett' ? 1.5 : 1.2, width / (it.item === 'messerbrett' ? size.y : size.x));
        const mid = box.getCenter(new THREE.Vector3());
        gun.children[0].position.sub(mid);
        gun.scale.setScalar(k);
        gun.position.set(x, y + (hangs ? WALL_ITEM_Y : 0), hangs ? -0.2 + Math.min(0.11, size.z * k * 0.5 + 0.02) : 0);
        if (it.item === 'podest') this.spinning.push(gun);
        g.add(gun);
      });
    }
    if (it.item === 'planungstafel' && this.planPicture) {
      this.refreshPlan();
      if (this.planTexture) {
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.14), new THREE.MeshStandardMaterial({ map: this.planTexture, roughness: 0.85, emissive: 0xffffff, emissiveMap: this.planTexture, emissiveIntensity: 0.75 }));
        sheet.position.set(0, 1.15, 0.032);
        g.add(sheet);
      }
    }
    this.place(g, it.item, it.x, it.z, it.rot);
    return g;
  }

  private place(o: THREE.Object3D, item: string, x: number, z: number, rot: Rotation): void {
    const f = footprint(furnitureById(item)!, x, z, rot);
    o.position.set((f.x + f.w / 2 - this.hq.w / 2) * CELL, 0, (f.z + f.d / 2 - this.hq.d / 2) * CELL);
    o.rotation.y = -rot * (Math.PI / 2);
  }

  private wallPiece(id: string, w: number, h: number): THREE.Group {
    const g = new THREE.Group();
    const mat = surfaceMaterial(this.layout.paint.wall, 'wall');
    const add = (m: THREE.Mesh, x: number, y: number) => {
      m.position.set(x, y, 0);
      g.add(m);
    };
    const frame = getMaterial('prop-metal');
    if (id === 'glaswand') {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.2, 0.03), new THREE.MeshStandardMaterial({ color: 0xbfd6de, transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false }));
      add(glass, 0, h / 2);
      for (const y of [0.05, h - 0.05]) add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.5), frame), 0, y);
      for (const x of [-w / 2 + 0.03, 0, w / 2 - 0.03]) add(new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.2, 0.12), frame), x, h / 2);
    } else if (id === 'tuer') {
      // Offener Durchgang mit Zarge und aufgeklapptem Blatt
      add(coveredBox(w, h - 2.1, 0.5, mat), 0, 2.1 + (h - 2.1) / 2);
      for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.1, 0.52), getMaterial('prop-wood-dark')), s * (w / 2 - 0.025), 1.05);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.05, 0.86), getMaterial('door-wood'));
      leaf.position.set(w / 2 - 0.08, 1.03, 0.66);
      g.add(leaf);
    } else add(coveredBox(w, h, 0.5, mat), 0, h / 2);
    return g;
  }

  /** Vorschau des Möbels in der Hand: gelb = passt, rot = passt nicht. */
  setGhost(ghost: Ghost | null, moving: number | null): void {
    for (const [uid, m] of this.models) m.visible = uid !== moving;
    this.ghost.visible = ghost !== null;
    if (!ghost) {
      this.ghostKey = '';
      return;
    }
    if (this.ghostKey !== ghost.item) {
      this.ghostKey = ghost.item;
      this.clear(this.ghost);
      const def = furnitureById(ghost.item)!;
      const m = def.category === 'bau' ? this.wallPiece(ghost.item, def.w * CELL, def.h) : createFurniture(ghost.item);
      m.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.material = this.ghostMat;
        o.castShadow = o.receiveShadow = false;
      });
      // Pfeil zur Vorderseite, damit die Drehung klar ist
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 3), this.ghostMat);
      arrow.rotation.set(Math.PI / 2, 0, 0);
      arrow.position.set(0, 0.04, (def.d * CELL) / 2 + 0.22);
      m.add(arrow);
      this.ghost.add(m);
    }
    this.ghostMat.color.setHex(ghost.result === 'ok' ? YELLOW : RED);
    this.place(this.ghost.children[0], ghost.item, ghost.x, ghost.z, ghost.rot);
  }

  /** Rahmen um das anvisierte Möbel. */
  setTarget(uid: number | null): void {
    const it = uid === null ? undefined : this.layout.items.find((i) => i.uid === uid);
    const b = it && itemBox(this.hq, it);
    this.frame.visible = !!b;
    if (!b) return;
    this.frame.position.set(b.pos.x, b.pos.y, b.pos.z);
    this.frame.scale.set(b.size.x + 0.04, b.size.y + 0.04, b.size.z + 0.04);
  }

  /** Was an der Südwand hängt, verschwindet im Menü mit der Wand. */
  private showSouthItems(): void {
    const walk = this.view.kind === 'walk';
    for (const it of this.layout.items) {
      if (furnitureById(it.item)?.mount === 'wall' && it.rot === 2) this.models.get(it.uid)!.visible = walk;
    }
  }

  /** Eigener Fluchtwagen in der Startkulisse. */
  setOwnVehicle(id: VehicleId): void {
    this.home.setVehicle(id);
  }

  setView(view: HqView): void {
    // Zwischen Raum, Ausstellung und Startkulisse liegt kein Weg: dort beginnt die Fahrt neu
    const place = (v: HqView) => (v.kind === 'self' && !v.room ? 'home' : v.kind);
    if (place(this.view) !== place(view)) this.cut = true;
    const home = place(view) === 'home';
    this.view = view;
    const walk = view.kind === 'walk';
    const car = view.kind === 'vehicle';
    this.south.visible = walk;
    this.self.root.visible = view.kind === 'self';
    this.keyLight.intensity = view.kind === 'self' ? 34 : 0;
    // Dieselben zwei Scheinwerfer leuchten Ausstellung und Startkulisse aus
    this.showLights.forEach(([l, power], i) => {
      const at = home ? HOME : SHOWROOM;
      l.intensity = car ? power : home ? [230, 90][i] : 0;
      l.position.copy(at).add(home ? new THREE.Vector3(...([[-3.4, 4.6, 4.4], [4.5, 4.4, -8.6]] as const)[i]) : new THREE.Vector3(...([[-5, 8, 7], [7, 5, -6]] as const)[i]));
      l.target.position.copy(at).add(home ? new THREE.Vector3(1.4, 0.6, -2) : new THREE.Vector3(0, 0.5, 0));
    });
    this.home.group.visible = home;
    this.showroom.visible = car;
    this.shell.visible = this.furniture.visible = !car && !home;
    this.showSouthItems();
    if (view.kind === 'vehicle' && view.id !== this.vehicleId) {
      if (this.vehicle) this.showroom.remove(this.vehicle);
      this.vehicle = createVehicle(view.id);
      this.vehicleId = view.id;
      this.showroom.add(this.vehicle);
    }
    if (walk) return;
    // Bildmitte liegt links unter dem Menü, das Motiv steht rechts
    this.camera.fov = 45;
    this.camera.updateProjectionMatrix();
    if (car) {
      this.goalAt.set(SHOWROOM.x - 2.1, 1.9, 9);
      this.goalLook.set(SHOWROOM.x - 2.1, 0.75, 0);
    } else {
      const s = home ? HOME : hqSpawn(this.hq);
      this.self.root.position.set(s.x, 0, s.z);
      const side = view.kind === 'self' && view.lobby ? 0.62 : -0.35;
      this.goalAt.set(s.x + side, 1.5, s.z + 3.3);
      this.goalLook.set(s.x + side, 1.12, s.z);
      this.keyLight.position.set(s.x - 1.6, 2.7, s.z + 2.9);
      this.keyLight.target.position.set(s.x, 1.1, s.z);
    }
  }

  /** Fahrt, leichtes Schweben und Blick zur Maus. */
  private moveCamera(dt: number): void {
    if (this.cut) {
      this.cut = false;
      // Einstieg: von etwas weiter hinten und oben heranfahren
      this.camAt.copy(this.goalAt).add(new THREE.Vector3(-0.5, 0.28, 1.5));
      this.camLook.copy(this.goalLook);
    }
    const k = 1 - Math.exp(-dt * 2.6);
    this.camAt.lerp(this.goalAt, k);
    this.camLook.lerp(this.goalLook, k);
    const t = this.time;
    this.camera.position.copy(this.camAt).add(new THREE.Vector3(Math.sin(t * 0.23) * 0.07 + this.mouse.x * 0.1, Math.sin(t * 0.31) * 0.025 - this.mouse.y * 0.05, 0));
    this.camera.lookAt(this.camLook);
  }

  /** Shader im Ladebild bauen, auch für Möbel und Wagen, die erst später zu sehen sind. */
  async prepare(): Promise<void> {
    this.renderer.debug.checkShaderErrors = false;
    const hidden: THREE.Object3D[] = [];
    if (!this.vehicle) {
      this.vehicle = createVehicle('kombi' as VehicleId);
      this.showroom.add(this.vehicle);
    }
    this.scene.traverse((o) => {
      if (!o.visible) hidden.push(o), (o.visible = true);
    });
    const done = this.renderer.compileAsync(this.scene, this.camera);
    for (const o of hidden) o.visible = false;
    await done;
    this.renderer.render(this.scene, this.camera);
  }

  render(dt: number): void {
    // Schon das Menü merkt, wenn der Rechner nicht mitkommt: So startet der erste Überfall gleich flüssig
    const now = performance.now();
    const slower = evaluateFpsDowngrade(this.fps, (now - this.lastFrame) / 1000, getQualityPreset().level, now, getLastManualQualityChangeMs());
    this.lastFrame = now;
    if (slower) setQualityLevel(slower, { auto: true });
    this.time += dt;
    const t = this.time;
    if (this.view.kind !== 'walk') this.moveCamera(dt);
    if (this.view.kind === 'self') {
      // Atmen, Gewicht verlagern, Umsehen, ab und zu Handschuh richten
      const breathe = Math.sin(t * 1.7);
      const shift = Math.sin(t * 0.45);
      const look = Math.sin(t * 0.31) * Math.sin(t * 0.83);
      const fix = Math.max(0, Math.sin(t * 0.37 - 1)) ** 6;
      this.self.root.rotation.y = -0.22;
      this.self.rig.position.set(shift * 0.025, 0, 0);
      this.self.upperBody.rotation.set(0.015 + breathe * 0.008, shift * 0.05, -shift * 0.02);
      // Der Kopf folgt der Maus, solange der Blick nicht wandert
      this.self.headGroup.rotation.set(fix * 0.35 + breathe * 0.01 + this.mouse.y * 0.12, look * 0.4 + this.mouse.x * 0.4, 0);
      this.self.leftHip.rotation.set(0, 0, -0.07 - shift * 0.02);
      this.self.rightHip.rotation.set(0, 0, 0.07 - shift * 0.02);
      this.self.leftKnee.rotation.x = Math.max(0, shift) * 0.12;
      this.self.rightKnee.rotation.x = Math.max(0, -shift) * 0.12;
      this.self.leftShoulder.rotation.set(-0.12 - fix * 0.75, 0, -0.1 + fix * 0.3);
      this.self.leftElbow.rotation.x = -0.25 - fix * 1.2;
      this.self.rightShoulder.rotation.set(-0.12 - fix * 0.7, 0, 0.1 - fix * 0.35);
      this.self.rightElbow.rotation.x = -0.25 - fix * 1.25;
    }
    if (this.vehicle && this.view.kind === 'vehicle') this.vehicle.rotation.y = 0.75 + Math.sin(t * 0.25) * 0.6;
    if (this.home.group.visible) this.home.update(t);
    for (const s of this.spinning) s.rotation.y = t * 0.6;
    this.renderer.render(this.scene, this.camera);
  }
}
