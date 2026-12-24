import * as THREE from 'three';
import { reticleOf, resolveWeapon, weaponById, type WeaponBuild } from '../core/weapons';
import { getQualityPreset, pixelRatio } from '../render/quality';
import { studioEnvironment } from '../render/weapons/forge';
import { createWeaponModel, type WeaponModelRig } from '../render/weapons/model';
import { RangeScene } from '../render/weapons/range';
import { paintScope } from '../render/weapons/reticle';
import { FirstPersonWeapon } from '../render/weapons/view';
import { WeaponTrial } from './weaponRange';

export type Spot = keyof WeaponModelRig['hotspots'];

const FOV = 26;
const { lerp, clamp, degToRad } = THREE.MathUtils;

/** Werkstattwand hinter der Waffe: Lochblech mit Rahmen. */
function pegboard(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3b3e41';
  g.fillRect(0, 0, 128, 128);
  for (const x of [32, 96]) for (const y of [32, 96]) {
    g.fillStyle = '#17181a';
    g.beginPath();
    g.arc(x, y, 7, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#4d5155';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y + 1, 8, 0.2, Math.PI - 0.2);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/**
 * 3D-Teil der Werkstatt mit einem einzigen Renderer: große Ansicht der Waffe, kleine Listenbilder, das Bild durchs Visier und der Schießstand.
 * Kleine Bilder entstehen in einer Ecke derselben Fläche und werden sofort in eigene 2D-Flächen kopiert.
 */
export class ArmoryStage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.05, 20);
  private readonly pivot = new THREE.Group();
  private readonly wall: THREE.Mesh;
  private readonly key: THREE.DirectionalLight;
  private rig: WeaponModelRig | null = null;
  private buildKey = '';
  private yaw = 0;
  private pitch = 0;
  private wantYaw = -0.12;
  private wantPitch = 0.08;
  private readonly focus = new THREE.Vector3();
  private readonly wantFocus = new THREE.Vector3();
  private dist = 1;
  private wantDist = 1;
  private readonly size = new THREE.Vector3(0.3, 0.2, 0.05);
  private spot: Spot | null = null;
  private drag: { x: number; y: number } | null = null;
  private last = performance.now();
  private range: RangeScene | null = null;
  private scopeCam: THREE.PerspectiveCamera | null = null;
  private scopeView: FirstPersonWeapon | null = null;
  private trial: WeaponTrial | null = null;
  private jobs: (() => void)[] = [];
  private readonly off: () => void;

  constructor(readonly canvas: HTMLCanvasElement, private readonly onFrame: () => void) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: getQualityPreset().level !== 'minimal', powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(pixelRatio());
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.3;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(0x303234);
    this.scene.add(new THREE.HemisphereLight(0xf2f5f8, 0x4a4845, 2.3));
    this.key = new THREE.DirectionalLight(0xffffff, 2.6);
    this.key.position.set(-0.7, 1.5, 1.9);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0006;
    this.key.shadow.radius = 5;
    const rim = new THREE.DirectionalLight(0xffe9b0, 1.3);
    rim.position.set(2.2, 0.6, 0.7);
    const peg = pegboard();
    peg.repeat.set(60, 60);
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({ map: peg, roughness: 0.75, metalness: 0.2, envMap: studioEnvironment(), envMapIntensity: 0.35 }));
    this.wall.receiveShadow = true;
    this.scene.add(this.key, this.key.target, rim, this.wall, this.pivot);

    const down = (e: PointerEvent) => (this.drag = { x: e.clientX, y: e.clientY });
    const move = (e: PointerEvent) => {
      if (!this.drag || this.trial) return;
      this.wantYaw += (e.clientX - this.drag.x) * 0.008;
      this.wantPitch = clamp(this.wantPitch + (e.clientY - this.drag.y) * 0.006, -1.1, 1.1);
      this.drag = { x: e.clientX, y: e.clientY };
    };
    const up = () => (this.drag = null);
    const wheel = (e: WheelEvent) => {
      if (this.trial) return;
      this.zoomBy = clamp(this.zoomBy * (e.deltaY > 0 ? 1.1 : 0.9), 0.45, 1.4);
      this.frame();
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('wheel', wheel, { passive: true });
    canvas.addEventListener('dblclick', this.straighten);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('resize', this.resize);
    this.off = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('resize', this.resize);
    };
    this.resize();
    this.renderer.setAnimationLoop(this.loop);
  }

  private zoomBy = 1;

  straighten = (): void => {
    // Volle Drehungen behalten, sonst wirbelt die Waffe zurück
    this.wantYaw = -0.12 + Math.round(this.wantYaw / (Math.PI * 2)) * Math.PI * 2;
    this.wantPitch = 0.08;
    this.zoomBy = 1;
    this.frame();
  };

  private resize = (): void => {
    const w = this.canvas.clientWidth || 800;
    const h = this.canvas.clientHeight || 500;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.frame();
  };

  setBuild(b: WeaponBuild): void {
    const key = JSON.stringify(b);
    if (key === this.buildKey) return;
    const other = this.rig?.id !== b.id;
    this.buildKey = key;
    if (this.rig) {
      this.pivot.remove(this.rig.group);
      this.rig.dispose();
    }
    const rig = createWeaponModel(b);
    // Der Laserstrahl ist 14 m lang: bliebe er dran, würde die Kamera ihn mit einrahmen und die Waffe wäre ein Punkt
    rig.laserBeam?.removeFromParent();
    rig.group.rotation.y = -Math.PI / 2;
    rig.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o !== rig.optic?.lens) o.castShadow = o.receiveShadow = true;
    });
    this.pivot.add(rig.group);
    this.rig = rig;
    // Mittelpunkt nur beim Waffenwechsel neu setzen, sonst springt das Bild bei jedem Aufsatz
    rig.group.position.set(0, 0, 0);
    this.pivot.rotation.set(0, 0, 0);
    this.pivot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.group);
    box.getSize(this.size);
    rig.group.position.sub(box.getCenter(new THREE.Vector3()));
    if (other) {
      this.zoomBy = 1;
      this.wantYaw = -0.12;
      this.wantPitch = 0.08;
      this.dist = 0;
    }
    this.frame();
  }

  private inset = 0;

  /** Gewählte Stelle und Höhe der Teileleiste, die unten Platz wegnimmt. */
  setSpot(s: Spot | null, inset: number): void {
    this.spot = s;
    this.inset = inset;
    this.frame();
  }

  /** Kameraabstand und Blickpunkt bestimmen: ganze Waffe, bei gewählter Stelle etwas näher heran. */
  private frame(): void {
    const t = Math.tan(degToRad(FOV / 2));
    // Platz für Beschriftungen oben und unten sowie die Leiste mit den Teilen
    const w = this.canvas.clientWidth || 800;
    const h = this.canvas.clientHeight || 500;
    const [above, below] = [200, 100 + this.inset];
    const free = Math.max(0.2, (h - above - below) / h);
    this.camera.setViewOffset(w, h, 0, (below - above) / 2, w, h);
    const fit = Math.max((this.size.x * 0.56) / (t * this.camera.aspect), (this.size.y * 0.5) / (t * free)) + this.size.z;
    this.wantDist = Math.max(0.3, fit) * this.zoomBy;
    this.wantFocus.set(0, 0, 0);
    const p = this.spot && this.rig?.hotspots[this.spot];
    if (p) {
      this.rig!.group.updateMatrix();
      this.wantFocus.copy(p).applyMatrix4(this.rig!.group.matrix).multiplyScalar(0.06);
      this.wantFocus.z = 0;
    }
    if (this.dist === 0) {
      this.dist = this.wantDist * 1.12;
      this.focus.copy(this.wantFocus);
      this.yaw = this.wantYaw - 0.5;
    }
    const wall = 0.12 + Math.max(this.size.x * 0.2, 0.05);
    this.wall.position.z = -wall;
    const s = this.key.shadow.camera;
    s.left = s.bottom = -this.size.x;
    s.right = s.top = this.size.x;
    s.near = 0.5;
    s.far = 4;
    s.updateProjectionMatrix();
  }

  /** Bildschirmpunkte der Anbaustellen in CSS-Pixeln der Fläche. */
  spots(): [Spot, number, number][] {
    const rig = this.rig;
    if (!rig) return [];
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const v = new THREE.Vector3();
    return (Object.entries(rig.hotspots) as [Spot, THREE.Vector3][]).map(([id, p]) => {
      rig.group.localToWorld(v.copy(p)).project(this.camera);
      return [id, ((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
    });
  }

  /** Kleines Bild in einer Ecke rechnen und auf `to` kopieren; vor dem Hauptbild derselben Runde. */
  private snap(to: HTMLCanvasElement, scene: THREE.Scene, cam: THREE.PerspectiveCamera): void {
    const r = this.renderer;
    const pr = r.getPixelRatio();
    const w = Math.min(to.width / pr, this.canvas.clientWidth);
    const h = Math.min(to.height / pr, this.canvas.clientHeight);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    r.setViewport(0, 0, w, h);
    r.setScissor(0, 0, w, h);
    r.setScissorTest(true);
    r.render(scene, cam);
    r.setScissorTest(false);
    r.setViewport(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    to.getContext('2d')!.drawImage(r.domElement, 0, r.domElement.height - Math.round(h * pr), Math.round(w * pr), Math.round(h * pr), 0, 0, to.width, to.height);
  }

  private thumbScene: THREE.Scene | null = null;

  /** Listenbild einer Waffe; eins je Bild, damit nichts ruckelt. */
  thumb(to: HTMLCanvasElement, b: WeaponBuild): void {
    this.jobs.push(() => {
      if (!this.thumbScene) {
        this.thumbScene = new THREE.Scene();
        const l = new THREE.DirectionalLight(0xffffff, 3.4);
        l.position.set(-0.5, 1.2, 2);
        this.thumbScene.add(new THREE.HemisphereLight(0xffffff, 0x70747a, 2.8), l);
      }
      this.thumbScene.background = new THREE.Color(to.dataset.bg ?? '#141516');
      const rig = createWeaponModel(b);
      rig.laserBeam?.removeFromParent();
      rig.group.rotation.y = -Math.PI / 2;
      this.thumbScene.add(rig.group);
      rig.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(rig.group);
      const c = box.getCenter(new THREE.Vector3());
      const s = box.getSize(new THREE.Vector3());
      const cam = new THREE.PerspectiveCamera(12, 1, 0.1, 30);
      const half = Math.max(s.y * 0.56, (s.x * 0.53) / (to.width / to.height));
      cam.position.set(c.x, c.y, c.z + half / Math.tan(degToRad(6)));
      this.snap(to, this.thumbScene, cam);
      this.thumbScene.remove(rig.group);
      rig.dispose();
    });
  }

  private rangeScene(): RangeScene {
    return (this.range ??= new RangeScene());
  }

  /** Blick durchs Visier auf die Scheibe im Schießstand, so wie er im Einsatz aussieht. */
  scopePicture(to: HTMLCanvasElement, b: WeaponBuild): void {
    this.jobs = this.jobs.filter((j) => j !== this.scopeJob);
    this.scopeJob = () => {
      const range = this.rangeScene();
      if (!this.scopeCam) {
        this.scopeCam = new THREE.PerspectiveCamera(75, 1.6, 0.05, 80);
        this.scopeCam.rotation.order = 'YXZ';
        this.scopeCam.position.set(0, 1.62, 0.4);
        this.scopeView = new FirstPersonWeapon(this.scopeCam, undefined, false);
      }
      const cam = this.scopeCam;
      range.scene.add(cam);
      const cfg = resolveWeapon(b);
      const zoom = cfg.zoom ?? 1.15;
      cam.fov = 75 / zoom;
      cam.lookAt(0, 1.58, -20);
      cam.updateMatrixWorld();
      this.scopeView!.setBuild(b);
      for (let i = 0; i < 90; i++) {
        this.scopeView!.update(1 / 60, {
          moveDist: 0, ammo: cfg.magazine, magazine: cfg.magazine, reloading: 0, reloadTime: cfg.reloadTime, interval: cfg.interval,
          bagCarried: false, holstered: false, crouching: false, interacting: false, aiming: true, zoom,
        });
      }
      range.update(0);
      // Aussparung der Optik hängt vom Seitenverhältnis des kleinen Bildes ab
      cam.aspect = to.width / to.height;
      // Ohne das schwarze Zielfernrohrbild nur die Bildmitte zeigen, sonst wird die Optik winzig
      const sniper = weaponById(b.id)!.cls === 'sniper';
      const cut = sniper ? 1 : 0.55;
      cam.setViewOffset(to.width, to.height, (to.width * (1 - cut)) / 2, (to.height * (1 - cut)) / 2, to.width * cut, to.height * cut);
      cam.updateProjectionMatrix();
      this.scopeView!.weapon.optic?.clear(this.scopeView!.group.visible ? cam : null);
      this.snap(to, range.scene, cam);
      cam.removeFromParent();
      if (sniper) {
        const o = document.createElement('canvas');
        paintScope(o, to.width, to.height, zoom, reticleOf(b));
        to.getContext('2d')!.drawImage(o, 0, 0);
      }
    };
    this.jobs.unshift(this.scopeJob);
  }

  private scopeJob: () => void = () => undefined;

  /** Schießstand mit genau dieser Zusammenstellung, auch mit noch nicht gekauften Teilen. */
  startTrial(b: WeaponBuild, onExit: () => void): void {
    if (this.trial) return;
    this.trial = new WeaponTrial(this.rangeScene(), this.canvas, b, () => {
      this.trial = null;
      onExit();
      this.resize(); // erst jetzt steht die Werkstatt wieder in ihrer Aufteilung
    });
    this.resize();
  }

  get testing(): WeaponTrial | null {
    return this.trial;
  }

  private loop = (): void => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.trial) {
      const t = this.trial;
      t.camera.aspect = this.canvas.clientWidth / this.canvas.clientHeight;
      t.update(dt);
      this.renderer.render(this.range!.scene, t.camera);
      return;
    }
    this.jobs.shift()?.();
    const k = 1 - Math.exp(-dt * 9);
    this.yaw = lerp(this.yaw, this.wantYaw, k);
    this.pitch = lerp(this.pitch, this.wantPitch, k);
    this.dist = lerp(this.dist, this.wantDist, k);
    this.focus.lerp(this.wantFocus, k);
    this.pivot.rotation.set(this.pitch, this.yaw + Math.sin(now / 2600) * 0.03, 0);
    this.camera.position.set(this.focus.x, this.focus.y, this.focus.z + this.dist);
    this.camera.lookAt(this.focus);
    this.camera.updateMatrixWorld();
    this.pivot.updateMatrixWorld(true);
    this.renderer.render(this.scene, this.camera);
    this.onFrame();
  };

  dispose(): void {
    this.trial?.exit();
    this.renderer.setAnimationLoop(null);
    this.off();
    this.rig?.dispose();
    this.scopeView?.dispose();
    this.range?.dispose();
    this.wall.geometry.dispose();
    ((this.wall.material as THREE.MeshStandardMaterial).map as THREE.Texture).dispose();
    (this.wall.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

