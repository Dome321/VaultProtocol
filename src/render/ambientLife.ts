import * as THREE from 'three';
import { batchStaticGroup } from './models/staticBatch';

/**
 * A42 – Lebendige Umgebung (konzept §4):
 * - Mindestens 5 dauerhaft bewegte Details je Mission (Uhr mit Sekundenzeiger, drehende Lüfter 0,5 U/s,
 *   blinkende Server-LEDs, Dampf/Abluft mit 1,5 m Ausblendung, Außen-Scheinwerfer-Lichtstreifen & Regen).
 * - Alle Partikel laufen gebündelt in einem einzigen `THREE.Points`-Draw-Call (0 GC im Frame-Loop).
 */

export interface AnimatedFan {
  rotor: THREE.Group;
  speedRad: number; // Standard 0,5 U/s = Math.PI rad/s
}

export interface WallClockHandle {
  group: THREE.Group;
  minuteHand: THREE.Mesh;
  hourHand: THREE.Mesh;
  secondHand: THREE.Mesh;
}

interface SteamPlume {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  startIdx: number;
  count: number;
}

interface PassingCar {
  mesh: THREE.Mesh;
  axis: 'x' | 'z';
  min: number;
  max: number;
  speed: number;
  t: number;
}

export class LivingEnvironmentSystem {
  readonly group = new THREE.Group();
  private readonly fans: AnimatedFan[] = [];
  private readonly clocks: WallClockHandle[] = [];
  private readonly cars: PassingCar[] = [];
  private readonly rainLines: THREE.LineSegments | null = null;
  private readonly rainPosAttr: THREE.BufferAttribute | null = null;
  private readonly rainBaseY: Float32Array | null = null;

  private readonly steamPlumes: SteamPlume[] = [];
  private steamPoints: THREE.Points | null = null;
  private steamPosAttr: THREE.BufferAttribute | null = null;
  private steamColAttr: THREE.BufferAttribute | null = null;
  private steamSeeds: Float32Array | null = null;

  private rainActive = false;

  readonly fanUnits: THREE.Group[] = [];

  addCeilingFan(x: number, y: number, z: number, radius = 0.62, speedU = 0.5): THREE.Group {
    const unit = new THREE.Group();
    unit.position.set(x, y, z);

    const matMetal = new THREE.MeshStandardMaterial({ color: 0x262e3a, roughness: 0.48, metalness: 0.65, flatShading: true });
    const matBlade = new THREE.MeshStandardMaterial({ color: 0x3b4656, roughness: 0.42, metalness: 0.5, flatShading: true });

    // Achteckiger Lüfterkranz an der Decke
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.42, radius * 0.46, 0.12, 8), matMetal);
    collar.position.y = -0.05;
    unit.add(collar);

    const rotor = new THREE.Group();
    rotor.position.y = -0.11;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 8), matMetal);
    rotor.add(hub);

    const bladeGeo = new THREE.BoxGeometry(radius, 0.018, 0.14);
    for (let i = 0; i < 4; i++) {
      const holder = new THREE.Group();
      holder.rotation.y = (i * Math.PI) / 2;
      const blade = new THREE.Mesh(bladeGeo, matBlade);
      blade.position.x = radius * 0.5;
      blade.rotation.x = 0.24;
      holder.add(blade);
      rotor.add(holder);
    }
    unit.add(rotor);
    batchStaticGroup(rotor, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true });
    this.group.add(unit);
    this.fanUnits.push(unit);
    this.fans.push({ rotor, speedRad: speedU * Math.PI * 2 });
    return unit;
  }

  addWallClock(x: number, y: number, z: number, rotY: number): WallClockHandle {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotY;

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.45, metalness: 0.6, flatShading: true });
    const dialMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x1e293b,
      emissiveIntensity: 0.22,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const handMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const secMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 8), frameMat);
    rim.rotation.x = Math.PI / 2;
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.044, 8), dialMat);
    dial.rotation.x = Math.PI / 2;
    group.add(rim, dial);

    // 4 Stunden-Markierungen (12/3/6/9)
    const tickMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.036, 0.01), tickMat);
      tick.position.set(Math.sin(a) * 0.16, Math.cos(a) * 0.16, 0.025);
      tick.rotation.z = -a;
      group.add(tick);
    }

    const hourGeo = new THREE.BoxGeometry(0.018, 0.1, 0.01);
    hourGeo.translate(0, 0.04, 0);
    const hourHand = new THREE.Mesh(hourGeo, handMat);
    hourHand.position.z = 0.028;

    const minGeo = new THREE.BoxGeometry(0.012, 0.145, 0.01);
    minGeo.translate(0, 0.06, 0);
    const minuteHand = new THREE.Mesh(minGeo, handMat);
    minuteHand.position.z = 0.032;

    const secGeo = new THREE.BoxGeometry(0.007, 0.165, 0.008);
    secGeo.translate(0, 0.065, 0);
    const secondHand = new THREE.Mesh(secGeo, secMat);
    secondHand.position.z = 0.036;

    hourHand.userData.noBatch = true;
    minuteHand.userData.noBatch = true;
    secondHand.userData.noBatch = true;
    group.add(hourHand, minuteHand, secondHand);
    batchStaticGroup(group, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, unifyFlatShading: true });
    this.group.add(group);
    const handle = { group, hourHand, minuteHand, secondHand };
    this.clocks.push(handle);
    return handle;
  }

  addSteamVent(x: number, y: number, z: number, rotY = 0, dirX = 0, dirZ = 0): void {
    const grille = new THREE.Group();
    grille.position.set(x, y, z);
    grille.rotation.y = rotY;
    const matFrame = new THREE.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.55, metalness: 0.55, flatShading: true });
    const matSlat = new THREE.MeshStandardMaterial({ color: 0x11161f, roughness: 0.7, metalness: 0.3, flatShading: true });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.045), matFrame);
    grille.add(box);
    for (let i = -2; i <= 2; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.055), matSlat);
      slat.position.y = i * 0.05;
      slat.rotation.x = 0.35;
      grille.add(slat);
    }
    batchStaticGroup(grille, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true });
    this.group.add(grille);

    this.steamPlumes.push({
      x: x + dirX * 0.08,
      y: y + 0.05,
      z: z + dirZ * 0.08,
      vx: dirX * 0.25,
      vz: dirZ * 0.25,
      startIdx: 0,
      count: 26,
    });
  }

  addPassingTrafficStreak(x: number, y: number, z: number, axis: 'x' | 'z', min: number, max: number, speed: number, color = 0xfff3c4): void {
    const isX = axis === 'x';
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(isX ? 2.4 : 0.14, 0.08, isX ? 0.14 : 2.4),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    this.cars.push({ mesh, axis, min, max, speed, t: Math.random() });
  }

  /** Außenregen; `roof` = überdachte Fläche, in der kein Tropfen fallen darf. */
  addExteriorRain(
    centerX: number, centerZ: number, spanX: number, spanZ: number, count = 90,
    roof?: { minX: number; maxX: number; minZ: number; maxZ: number },
  ): void {
    if (this.rainLines) return;
    const pos = new Float32Array(count * 6);
    const baseY = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      let rx: number;
      let rz: number;
      do {
        rx = centerX + (Math.random() - 0.5) * spanX;
        rz = centerZ + (Math.random() - 0.5) * spanZ;
      } while (roof && rx > roof.minX && rx < roof.maxX && rz > roof.minZ && rz < roof.maxZ);
      const ry = Math.random() * 6.5;
      baseY[i] = ry;
      pos[i * 6] = rx;
      pos[i * 6 + 1] = ry;
      pos[i * 6 + 2] = rz;
      pos[i * 6 + 3] = rx - 0.04;
      pos[i * 6 + 4] = ry - 0.34;
      pos[i * 6 + 5] = rz;
    }
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(pos, 3);
    geo.setAttribute('position', attr);
    const lines = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0x94b8db, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    lines.frustumCulled = false;
    this.group.add(lines);
    (this as unknown as { rainLines: THREE.LineSegments; rainPosAttr: THREE.BufferAttribute; rainBaseY: Float32Array }).rainLines = lines;
    (this as unknown as { rainPosAttr: THREE.BufferAttribute }).rainPosAttr = attr;
    (this as unknown as { rainBaseY: Float32Array }).rainBaseY = baseY;
    this.rainActive = true;
  }

  finalizeSteam(): void {
    if (this.steamPoints) {
      this.group.remove(this.steamPoints);
      this.steamPoints.geometry.dispose();
    }
    let total = 0;
    for (const p of this.steamPlumes) {
      p.startIdx = total;
      total += p.count;
    }
    if (total === 0) return;

    const pos = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    const seeds = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      seeds[i] = (i * 0.137) % 1;
      col[i * 3] = 0.78;
      col[i * 3 + 1] = 0.85;
      col[i * 3 + 2] = 0.92;
    }
    const geo = new THREE.BufferGeometry();
    this.steamPosAttr = new THREE.BufferAttribute(pos, 3);
    this.steamColAttr = new THREE.BufferAttribute(col, 3);
    geo.setAttribute('position', this.steamPosAttr);
    geo.setAttribute('color', this.steamColAttr);

    const mat = new THREE.PointsMaterial({
      size: 0.06,
      transparent: true,
      opacity: 0.14,
      vertexColors: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.steamPoints = new THREE.Points(geo, mat);
    this.steamPoints.frustumCulled = false;
    this.group.add(this.steamPoints);
    this.steamSeeds = seeds;
  }

  update(dt: number, elapsedSec: number, powerOn: boolean): void {
    // 1) Deckenventilatoren (0,5 U/s bei Strom an, trudeln bei Stromausfall aus)
    const fanMult = powerOn ? 1 : 0.12;
    for (const f of this.fans) {
      f.rotor.rotation.y += f.speedRad * fanMult * dt;
    }

    // 2) Wanduhren (echte Spielzeit mit Sekundenzeiger)
    const baseHourSec = 22 * 3600 + 15 * 60 + elapsedSec; // Einsatzabend ~22:15
    for (const c of this.clocks) {
      const s = baseHourSec % 60;
      const m = (baseHourSec / 60) % 60;
      const h = (baseHourSec / 3600) % 12;
      c.secondHand.rotation.z = -(s / 60) * Math.PI * 2;
      c.minuteHand.rotation.z = -(m / 60) * Math.PI * 2;
      c.hourHand.rotation.z = -(h / 12) * Math.PI * 2;
    }

    // 3) Dampf/Abluft aus Lüftungsgittern (steigt 1,5 m auf und blendet aus)
    if (this.steamPosAttr && this.steamColAttr && this.steamSeeds) {
      const pos = this.steamPosAttr.array as Float32Array;
      const col = this.steamColAttr.array as Float32Array;
      for (const p of this.steamPlumes) {
        for (let i = 0; i < p.count; i++) {
          const idx = p.startIdx + i;
          const phase = (elapsedSec * 0.45 + this.steamSeeds[idx]) % 1;
          const h = phase * 1.5;
          const fade = Math.sin(phase * Math.PI) * (powerOn ? 1 : 0.35);
          const wobble = Math.sin(elapsedSec * 2.2 + i * 1.3) * 0.08 * phase;
          pos[idx * 3] = p.x + p.vx * h + wobble;
          pos[idx * 3 + 1] = p.y + h;
          pos[idx * 3 + 2] = p.z + p.vz * h + Math.cos(elapsedSec * 1.8 + i) * 0.06 * phase;
          col[idx * 3] = 0.72 * fade;
          col[idx * 3 + 1] = 0.8 * fade;
          col[idx * 3 + 2] = 0.88 * fade;
        }
      }
      this.steamPosAttr.needsUpdate = true;
      this.steamColAttr.needsUpdate = true;
    }

    // 4) Vorbeifahrende Scheinwerfer-Lichtstreifen draußen/im Tunnel
    for (const car of this.cars) {
      const span = car.max - car.min;
      car.t = (car.t + (car.speed * dt) / Math.max(1, span)) % 1;
      const pos = car.min + (car.t < 0 ? car.t + 1 : car.t) * span;
      if (car.axis === 'z') car.mesh.position.z = pos;
      else car.mesh.position.x = pos;
    }

    // 5) Außenregen (schräge Linien)
    if (this.rainActive && this.rainPosAttr && this.rainBaseY) {
      const pos = this.rainPosAttr.array as Float32Array;
      const n = this.rainBaseY.length;
      for (let i = 0; i < n; i++) {
        this.rainBaseY[i] -= 11.5 * dt;
        if (this.rainBaseY[i] < 0) this.rainBaseY[i] += 6.5;
        const y = this.rainBaseY[i];
        pos[i * 6 + 1] = y;
        pos[i * 6 + 4] = y - 0.34;
      }
      this.rainPosAttr.needsUpdate = true;
    }
  }
}
