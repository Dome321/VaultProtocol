import * as THREE from 'three';
import type { VehicleId } from '../core/headquarters';
import { boxModel, type BoxPart } from './models/boxModel';
import { createCar, carLamps } from './models/vehicles';

/**
 * Kulisse des Startbilds: Halle mit offenem Tor, Fluchtwagen, Beute und Straße im Regen.
 * Die Figur steht im Nullpunkt und blickt nach +z. Eigene Lichter gibt es nicht, damit deren Zahl in der Szene gleich bleibt.
 */

const GATE_Z = -7.2;
const STREET_Z = -12.2;
const YELLOW = 0xffd400;

/** Fester Zufall: gleiches Bild bei jedem Start. */
const noise = (i: number) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function texture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const skyline = () => texture(2048, 768, (c) => {
  const sky = c.createLinearGradient(0, 0, 0, 768);
  sky.addColorStop(0, '#0b1220');
  sky.addColorStop(0.6, '#1f2c42');
  sky.addColorStop(1, '#5a4a45');
  c.fillStyle = sky;
  c.fillRect(0, 0, 2048, 768);
  let n = 0;
  for (const [layer, body, lit] of [[0, '#1a2436', 0.28], [1, '#121a28', 0.36], [2, '#0b1019', 0.42]] as const) {
    for (let x = -40; x < 2048;) {
      const w = 80 + noise(n++) * 130;
      const h = [470, 360, 230][layer] * (0.55 + noise(n++) * 0.6);
      const y = 768 - h;
      c.fillStyle = body;
      c.fillRect(x, y, w, h);
      if (noise(n++) > 0.6) c.fillRect(x + w * 0.4, y - 34, 6, 34);
      const step = 15 + layer * 5;
      for (let wx = x + 9; wx < x + w - 10; wx += step) {
        for (let wy = y + 14; wy < 750; wy += step * 1.25) {
          const v = noise(n++);
          if (v > lit) continue;
          c.fillStyle = v < 0.05 ? '#bcd8ff' : v < lit * 0.6 ? '#ffd58e' : '#c98f52';
          c.globalAlpha = 0.45 + noise(n++) * 0.5;
          c.fillRect(wx, wy, step * 0.45, step * 0.6);
        }
      }
      c.globalAlpha = 1;
      x += w + noise(n++) * 14;
    }
  }
});

const concrete = () => texture(1024, 1024, (c) => {
  c.fillStyle = '#55575a';
  c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = noise(i) > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
    const r = 2 + noise(i + 0.3) * 26;
    c.fillRect(noise(i + 0.1) * 1024, noise(i + 0.2) * 1024, r, r * 0.6);
  }
  c.strokeStyle = 'rgba(0,0,0,0.45)';
  c.lineWidth = 3;
  for (const p of [0, 512]) {
    c.strokeRect(p, -4, 512, 1032);
    c.strokeRect(-4, p, 1032, 512);
  }
  // Reifenspuren zum Tor
  c.strokeStyle = 'rgba(0,0,0,0.22)';
  c.lineWidth = 16;
  for (const x of [600, 690]) {
    c.beginPath();
    c.moveTo(x, 0);
    c.bezierCurveTo(x + 10, 300, x - 60, 420, x - 40, 700);
    c.stroke();
  }
});

const glowTexture = () => texture(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});

/** Beute auf einer Palette: Geldbündel, Barren und zwei Taschen. */
function loot(): BoxPart[] {
  const p: BoxPart[] = [];
  for (const z of [-0.36, 0, 0.36]) p.push([0, 0.05, z, 1.2, 0.09, 0.1, 0x6b5334]);
  for (let i = 0; i < 7; i++) p.push([-0.52 + i * 0.173, 0.11, 0, 0.13, 0.03, 0.86, 0x84683f]);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      for (let z = 0; z < 5; z++) {
        if (y === 3 && (x + z) % 3 === 0) continue;
        const at: [number, number, number] = [-0.42 + x * 0.17, 0.16 + y * 0.07, -0.32 + z * 0.15 + noise(x + y * 7 + z * 31) * 0.012];
        p.push([...at, 0.155, 0.062, 0.07 + 0.06, 0x6f8f68], [...at, 0.05, 0.065, 0.133, 0xe6dfc8]);
      }
    }
  }
  for (let y = 0; y < 3; y++) for (let z = 0; z < 5 - y; z++) p.push([0.42, 0.155 + y * 0.062, -0.3 + z * 0.13 + y * 0.065, 0.24, 0.055, 0.1, 0xe0ac2e]);
  return p;
}

function hall(): BoxPart[] {
  const p: BoxPart[] = [];
  const WALL = 0x3d4146;
  const RIB = 0x4a4f55;
  const STEEL = 0x24272b;
  // Torwand mit Öffnung, Trapezblech
  p.push([-10.4, 2.6, GATE_Z, 7, 5.2, 0.3, WALL], [11.4, 2.6, GATE_Z, 7, 5.2, 0.3, WALL], [0.5, 4.75, GATE_Z, 14.8, 0.9, 0.3, WALL]);
  for (let x = -13.6; x < 14.8; x += 0.55) if (x < -7.1 || x > 8.1) p.push([x, 2.6, GATE_Z + 0.19, 0.24, 5.2, 0.08, RIB]);
  // Torrahmen und hochgezogenes Rolltor
  p.push([-6.85, 2.2, GATE_Z + 0.1, 0.24, 4.4, 0.5, STEEL], [7.85, 2.2, GATE_Z + 0.1, 0.24, 4.4, 0.5, STEEL], [0.5, 4.38, GATE_Z + 0.22, 14.9, 0.5, 0.5, STEEL]);
  for (let i = 0; i < 4; i++) p.push([0.5, 4.08 - i * 0.12, GATE_Z + 0.05, 14.5, 0.1, 0.06, i % 2 ? 0x5b6169 : 0x6a7079]);
  // Warnstreifen am Torrahmen
  for (let i = 0; i < 8; i++) for (const x of [-6.72, 7.72]) p.push([x, 0.18 + i * 0.3, GATE_Z + 0.37, 0.16, 0.15, 0.02, i % 2 ? YELLOW : 0x15171a]);
  // Seitenwände, Deckenträger
  for (const x of [-9.5, 9.5]) p.push([x, 2.6, -1, 0.3, 5.2, 13, WALL]);
  for (const z of [-5.4, -2.6, 0.2]) p.push([0, 4.95, z, 19, 0.3, 0.2, STEEL], [0, 4.78, z, 19, 0.05, 0.34, STEEL]);
  p.push([0, 5.25, -1, 19.4, 0.12, 13, 0x2a2d31]);
  // Werkbank rechts, Regal links, Fässer
  p.push([6.6, 0.88, -5.9, 2.6, 0.08, 0.8, 0x8a6a42], [5.5, 0.42, -5.9, 0.1, 0.84, 0.7, STEEL], [7.7, 0.42, -5.9, 0.1, 0.84, 0.7, STEEL], [6.2, 1.02, -5.9, 0.5, 0.2, 0.34, 0xa8332a], [7.2, 0.99, -5.8, 0.36, 0.14, 0.26, 0x33506e]);
  for (const y of [0.3, 1.1, 1.9]) p.push([-8.2, y, -5.6, 2.2, 0.06, 0.7, 0x50565e]);
  for (const x of [-9.2, -7.2]) p.push([x, 1.1, -5.6, 0.06, 2.2, 0.7, 0x50565e]);
  for (let i = 0; i < 6; i++) p.push([-8.8 + (i % 3) * 0.62, 0.52 + Math.floor(i / 3) * 0.8, -5.6, 0.5, 0.36, 0.5, [0x8c6b43, 0x4b5b45, 0x5c3b32][i % 3]]);
  return p;
}

export class HomeStage {
  readonly group = new THREE.Group();
  private readonly dyn: { car: THREE.Group; dir: 1 | -1; z: number; period: number; at: number }[] = [];
  private readonly rain: THREE.LineSegments;
  private readonly dust: THREE.Points;
  private readonly beam: THREE.Mesh<THREE.ConeGeometry, THREE.MeshBasicMaterial>;
  private readonly tube: THREE.MeshBasicMaterial;
  private readonly beacons: THREE.PointsMaterial;
  private car: THREE.Group | null = null;
  private carId: VehicleId | null = null;

  constructor() {
    const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.15 });
    const shell = new THREE.Mesh(boxModel(hall()), painted);
    shell.receiveShadow = true;
    const stack = new THREE.Mesh(boxModel(loot()), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 }));
    stack.position.set(1.75, 0, -1.35);
    stack.rotation.y = -0.35;
    stack.castShadow = stack.receiveShadow = true;

    const ground = concrete();
    ground.wrapS = ground.wrapT = THREE.RepeatWrapping;
    ground.repeat.set(3, 2.2);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(19, 14), new THREE.MeshStandardMaterial({ map: ground, roughness: 0.62, metalness: 0.1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = -0.2;
    floor.receiveShadow = true;
    const street = new THREE.Mesh(new THREE.PlaneGeometry(70, 12), new THREE.MeshStandardMaterial({ color: 0x1d2127, roughness: 0.22, metalness: 0.3 }));
    street.rotation.x = -Math.PI / 2;
    street.position.set(0, -0.04, GATE_Z - 6);
    const marks: BoxPart[] = [];
    for (let x = -30; x < 30; x += 4) marks.push([x, -0.03, STREET_Z, 1.8, 0.01, 0.14, 0xb9bdc2]);
    marks.push([0, 0.03, STREET_Z - 4.2, 70, 0.14, 1.6, 0x4b4e52]);
    for (let i = 0; i < 26; i++) marks.push([-6.4 + i * 0.56, 0.004, GATE_Z + 0.75, 0.28, 0.01, 0.3, i % 2 ? YELLOW : 0x15171a]);
    const paint = new THREE.Mesh(boxModel(marks), painted);
    const city = new THREE.Mesh(new THREE.PlaneGeometry(58, 21.75), new THREE.MeshBasicMaterial({ map: skyline(), toneMapped: false }));
    city.position.set(0.5, 8.6, -27);
    this.group.add(shell, stack, floor, street, paint, city);

    // Straßenlaternen mit Lichthof
    const glow = glowTexture();
    const lampParts: BoxPart[] = [];
    for (const x of [-9, 1.5, 12]) {
      lampParts.push([x, 2.4, STREET_Z - 3.8, 0.12, 4.8, 0.12, 0x22262b], [x, 4.8, STREET_Z - 3.3, 0.14, 0.1, 1.1, 0x22262b]);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffc27a, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75 }));
      halo.position.set(x, 4.65, STREET_Z - 2.8);
      halo.scale.setScalar(2.6);
      this.group.add(halo);
    }
    this.group.add(new THREE.Mesh(boxModel(lampParts), painted));

    // Leuchtröhre mit Lichtkegel
    this.tube = new THREE.MeshBasicMaterial({ color: 0xfff2d8 });
    const tube = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.12), this.tube);
    tube.position.set(1.5, 4.55, -2.6);
    this.beam = new THREE.Mesh(
      new THREE.ConeGeometry(2.5, 4.5, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.02, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.beam.position.set(1.5, 2.3, -2.6);
    this.group.add(tube, this.beam);

    // Regen vor dem Tor
    const drops = new Float32Array(420 * 6);
    for (let i = 0; i < 420; i++) {
      const [x, y, z] = [-14 + noise(i) * 28, noise(i + 0.4) * 7, GATE_Z - 0.6 - noise(i + 0.7) * 9];
      drops.set([x, y, z, x - 0.05, y + 0.34, z], i * 6);
    }
    const rainGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(drops, 3));
    this.rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xb8cde8, transparent: true, opacity: 0.3, depthWrite: false }));
    const upper = new THREE.LineSegments(rainGeo, this.rain.material);
    upper.position.y = 7;
    this.rain.add(upper);
    this.rain.frustumCulled = upper.frustumCulled = false;

    // Staub im Licht
    const motes = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i++) motes.set([-2.5 + noise(i + 0.2) * 7, 0.3 + noise(i + 0.5) * 3.4, -4.5 + noise(i + 0.8) * 5], i * 3);
    this.dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(motes, 3)), new THREE.PointsMaterial({ map: glow, color: 0xffe9c8, size: 0.035, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));

    // Warnlichter auf den Dächern
    const roofs = new Float32Array([-14, 11.2, -26.8, -3.5, 12.8, -26.8, 7, 10.6, -26.8, 16, 12, -26.8]);
    this.beacons = new THREE.PointsMaterial({ map: glow, color: 0xff3b2a, size: 0.9, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.group.add(this.rain, this.dust, new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(roofs, 3)), this.beacons));

    // Vorbeifahrende Autos
    for (const [id, dir, z, period, at] of [['limousine', 1, STREET_Z + 1.7, 11, 0.55], ['kombi', -1, STREET_Z - 1.7, 14, 0.1], ['rallye', 1, STREET_Z + 1.7, 23, 0.8]] as const) {
      const car = createCar(id);
      car.rotation.y = (dir * Math.PI) / 2;
      const lamps = carLamps(car);
      lamps.head.color.setHex(0xfff1cf);
      lamps.tail.color.setHex(0xff2a18);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff0cc, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
      halo.position.set(0, 0.7, 2.4);
      halo.scale.setScalar(1.9);
      car.add(halo);
      this.group.add(car);
      this.dyn.push({ car, dir, z, period, at });
    }
  }

  setVehicle(id: VehicleId): void {
    if (id === this.carId) return;
    if (this.car) this.group.remove(this.car);
    this.carId = id;
    this.car = createCar(id);
    this.car.position.set(3.3, 0, -4.7);
    this.car.rotation.y = -0.62;
    this.group.add(this.car);
  }

  update(t: number): void {
    this.rain.position.y = -((t * 9) % 7);
    this.dust.position.set(Math.sin(t * 0.11) * 0.3, Math.sin(t * 0.17) * 0.22, 0);
    // Röhre flackert selten kurz
    const f = t % 13;
    const on = f > 12.6 && Math.sin(t * 70) > 0 ? 0.35 : 1;
    this.tube.color.setRGB(on, on * 0.95, on * 0.85);
    this.beam.material.opacity = 0.02 * on;
    this.beacons.opacity = Math.max(0, Math.sin(t * 2)) ** 3;
    for (const d of this.dyn) {
      const u = (t / d.period + d.at) % 1;
      d.car.position.set(d.dir * (u * 60 - 30), -0.04, d.z);
      d.car.visible = Math.abs(d.car.position.x) < 24;
    }
    if (this.car) {
      // Zündung an: Standlicht atmet, Blinker beim Entriegeln
      const lamps = carLamps(this.car);
      const k = 0.55 + Math.sin(t * 0.9) * 0.08;
      lamps.head.color.setRGB(k * 1.5, k * 1.4, k * 1.15);
      const wink = t % 17 < 1.2 && Math.sin(t * 16) > 0;
      lamps.tail.color.setRGB(wink ? 1.6 : 0.55, wink ? 0.6 : 0.05, 0.03);
    }
  }
}
