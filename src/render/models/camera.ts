import { floorOf } from '../ground';
import * as THREE from 'three';
import type { CameraState, SecurityCamera } from '../../core/camera';
import { createSoftVisionConeMaterial, createSoftVisionFloorMaterial } from '../atmosphere';
import type { OcclusionWorld } from '../raycast';
import { batchStaticGroup } from './staticBatch';

/**
 * Überwachungskamera mit Wandhalterung, Gelenkarm, dunkler Linse, Betriebs-LED
 * sowie einem sauberen, exakt am Objektiv angesetzten halbtransparenten 3D-Sichtkegel-Volumen
 * + wandabgeschnittener Bodenprojektion (weicher Randverlauf, depthWrite: false, null Z-Fighting).
 */

const CAM_COLOR: Record<CameraState, number> = {
  active: 0x38b6d4,
  alarmed: 0xef4444,
  off: 0x080a0e,
};

const PERIM_SEGMENTS = 24;
const LENS_FORWARD_OFFSET = 0.31; // exakter Abstand vom Drehpunkt bis zur Objektiv-Vorderkante

const sharedCamMat = {
  mount: new THREE.MeshStandardMaterial({ color: 0x242a33, roughness: 0.48, metalness: 0.72 }),
  body: new THREE.MeshStandardMaterial({ color: 0xd4dbe3, roughness: 0.42, metalness: 0.22 }),
  hood: new THREE.MeshStandardMaterial({ color: 0x28303b, roughness: 0.55, metalness: 0.42 }),
  lens: new THREE.MeshStandardMaterial({ color: 0x0b1017, roughness: 0.12, metalness: 0.92 }),
};

export class CameraVisual {
  private readonly mountGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly ledMat: THREE.MeshBasicMaterial;
  private readonly jamRing: THREE.Mesh;
  private readonly jamRingMat: THREE.MeshBasicMaterial;

  // 3D-Sichtkegel-Volumen (exakt am Objektiv angesetzt, Fresnel-weich, Deckkraft <= 0.08)
  private readonly volMesh: THREE.Mesh;
  private readonly volPosAttr: THREE.BufferAttribute;
  private readonly volNormAttr: THREE.BufferAttribute;
  private readonly volMat: THREE.ShaderMaterial;

  // Weiches Boden-Sichtfeld (<= 0.12) mit polygonOffset (null Z-Fighting)
  private readonly floorMesh: THREE.Mesh;
  private readonly floorPosAttr: THREE.BufferAttribute;
  private readonly floorMat: THREE.ShaderMaterial;

  // Klare 2-cm-Boden-Randkontur (Deckkraft ~0.35)
  private readonly rimMesh: THREE.Mesh;
  private readonly rimPosAttr: THREE.BufferAttribute;
  private readonly rimMat: THREE.MeshBasicMaterial;

  private readonly tmpTarget = new THREE.Vector3();
  private lastFx = NaN;
  private lastFz = NaN;
  private lastOccVer = -1;
  private lastCross = 0;
  private reversalPulse = 0;
  private lastSyncMs = performance.now();

  /** Ausgespäht: durch Wände sichtbare Marke. */
  readonly mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, depthTest: false }));

  constructor(cam: SecurityCamera, scene: THREE.Scene) {
    this.mountGroup.position.set(cam.pos.x, cam.pos.y, cam.pos.z);
    this.mark.position.y = 0.26;
    this.mark.renderOrder = 12;
    this.mark.visible = false;
    this.mountGroup.add(this.mark);

    // Wandhalterung & Gelenkarm (zeigt zur Wand hinter der Kamera)
    const wallYaw = cam.spawn.yaw + Math.PI;
    const armHolder = new THREE.Group();
    armHolder.rotation.y = wallYaw;

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.036), sharedCamMat.mount);
    plate.position.set(0, 0.04, 0.27);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.28, 10), sharedCamMat.mount);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, 0.04, 0.13);
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), sharedCamMat.mount);
    armHolder.add(plate, arm, joint);
    this.mountGroup.add(armHolder);

    // Kamerakopf mit Blendschutz, versenkter dunkler Linse & Betriebs-LED
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.135, 0.32), sharedCamMat.body);
    body.position.set(0, -0.015, 0.08);
    body.castShadow = true;

    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.028, 0.37), sharedCamMat.hood);
    hood.position.set(0, 0.064, 0.1);

    const lensBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.065, 14), sharedCamMat.hood);
    lensBarrel.rotation.x = Math.PI / 2;
    lensBarrel.position.set(0, -0.015, 0.265);

    const lensGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.016, 14), sharedCamMat.lens);
    lensGlass.rotation.x = Math.PI / 2;
    lensGlass.position.set(0, -0.015, 0.298);

    this.ledMat = new THREE.MeshBasicMaterial({ color: CAM_COLOR.active });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), this.ledMat);
    led.position.set(0.062, 0.024, 0.252);

    this.jamRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.jamRing = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.21, 24), this.jamRingMat);
    this.jamRing.position.set(0, -0.015, 0.315);
    this.jamRing.visible = false;

    this.ledMat.userData.dynamicMat = true;
    this.jamRing.userData.noBatch = true;
    batchStaticGroup(armHolder, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
    this.headGroup.add(body, hood, lensBarrel, lensGlass, led, this.jamRing);
    batchStaticGroup(this.headGroup, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
    this.mountGroup.add(this.headGroup);
    scene.add(this.mountGroup);

    // ── 1) Weiches 3D-Sichtkegel-Volumen (Fresnel-Shader, <= 0.08) ─────────
    const volPos = new Float32Array(PERIM_SEGMENTS * 3 * 3);
    const volNorm = new Float32Array(PERIM_SEGMENTS * 3 * 3);
    const volUv = new Float32Array(PERIM_SEGMENTS * 3 * 2);
    for (let i = 0; i < PERIM_SEGMENTS; i++) {
      const base = i * 6;
      volUv[base] = 0.5;
      volUv[base + 1] = 0.0; // Spitze am Objektiv
      volUv[base + 2] = 0.0;
      volUv[base + 3] = 1.0; // Ende am Boden/Wand
      volUv[base + 4] = 1.0;
      volUv[base + 5] = 1.0;
    }
    const volGeo = new THREE.BufferGeometry();
    this.volPosAttr = new THREE.BufferAttribute(volPos, 3);
    this.volNormAttr = new THREE.BufferAttribute(volNorm, 3);
    volGeo.setAttribute('position', this.volPosAttr);
    volGeo.setAttribute('normal', this.volNormAttr);
    volGeo.setAttribute('uv', new THREE.BufferAttribute(volUv, 2));

    this.volMat = createSoftVisionConeMaterial(CAM_COLOR.active, 0.055);
    this.volMesh = new THREE.Mesh(volGeo, this.volMat);
    this.volMesh.frustumCulled = false;
    this.volMesh.renderOrder = 3;
    scene.add(this.volMesh);

    // ── 2) Weiche Boden-Projektionsfläche (<= 0.12) mit polygonOffset ──────
    const floorPos = new Float32Array(PERIM_SEGMENTS * 3 * 3);
    const floorRadial = new Float32Array(PERIM_SEGMENTS * 3);
    for (let i = 0; i < PERIM_SEGMENTS; i++) {
      const rb = i * 3;
      floorRadial[rb] = 0.0;
      floorRadial[rb + 1] = 1.0;
      floorRadial[rb + 2] = 1.0;
    }
    const floorGeo = new THREE.BufferGeometry();
    this.floorPosAttr = new THREE.BufferAttribute(floorPos, 3);
    floorGeo.setAttribute('position', this.floorPosAttr);
    floorGeo.setAttribute('aRadial', new THREE.BufferAttribute(floorRadial, 1));
    this.floorMat = createSoftVisionFloorMaterial(CAM_COLOR.active, 0.085);
    this.floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
    this.floorMesh.frustumCulled = false;
    this.floorMesh.renderOrder = 2;
    scene.add(this.floorMesh);

    // ── 3) Klare 2-cm-Randkontur am Boden (Deckkraft 0,35) ───────────────────
    const rimPos = new Float32Array(PERIM_SEGMENTS * 6 * 3);
    const rimGeo = new THREE.BufferGeometry();
    this.rimPosAttr = new THREE.BufferAttribute(rimPos, 3);
    rimGeo.setAttribute('position', this.rimPosAttr);
    this.rimMat = new THREE.MeshBasicMaterial({
      color: CAM_COLOR.active,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.rimMesh = new THREE.Mesh(rimGeo, this.rimMat);
    this.rimMesh.frustumCulled = false;
    this.rimMesh.renderOrder = 4;
    scene.add(this.rimMesh);
  }

  sync(
    cam: SecurityCamera,
    occlusion: OcclusionWorld,
    nowMs: number,
    isLoud = false,
    powerOn = true,
    viewerCam?: THREE.Camera,
  ): void {
    const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastSyncMs) / 1000));
    this.lastSyncMs = nowMs;
    this.reversalPulse = Math.max(0, this.reversalPulse - dt);

    const off = cam.state === 'off' || !powerOn;
    const blink = Math.sin(nowMs / 105) > 0;

    if (off) {
      this.tmpTarget.set(cam.pos.x + cam.facing.x * 0.3, cam.pos.y - 1.5, cam.pos.z + cam.facing.z * 0.3);
      this.headGroup.lookAt(this.tmpTarget);
      if (powerOn && cam.jammedFor > 0) {
        const flicker = Math.sin(nowMs / 75) > -0.15;
        const frac = Math.max(0.15, Math.min(1, cam.jammedFor / 20));
        this.ledMat.color.setHex(flicker ? 0xf59e0b : CAM_COLOR.off);
        this.jamRing.visible = true;
        this.jamRing.scale.setScalar(0.75 + frac * 0.55);
        this.jamRingMat.color.setHex(cam.jammedFor <= 4 && !blink ? 0xef4444 : 0x38bdf8);
        this.jamRingMat.opacity = flicker ? 0.55 + frac * 0.35 : 0.22;
      } else {
        this.ledMat.color.setHex(CAM_COLOR.off);
        this.jamRing.visible = false;
      }
      this.volMesh.visible = false;
      this.floorMesh.visible = false;
      this.rimMesh.visible = false;
      return;
    }

    this.jamRing.visible = false;

    // Richtungsumkehr des Kameramotors erkennen -> kurzer LED-Puls (A42)
    if (!Number.isNaN(this.lastFx)) {
      const cross = this.lastFx * cam.facing.z - this.lastFz * cam.facing.x;
      if (Math.abs(cross) > 0.00025) {
        if (this.lastCross !== 0 && Math.sign(cross) !== Math.sign(this.lastCross)) {
          this.reversalPulse = 0.28;
        }
        this.lastCross = cross;
      }
    }

    this.tmpTarget.set(cam.pos.x + cam.facing.x, cam.pos.y + cam.facing.y, cam.pos.z + cam.facing.z);
    this.headGroup.lookAt(this.tmpTarget);

    const activeColor =
      cam.state === 'alarmed'
        ? CAM_COLOR.alarmed
        : cam.detection > 0.55
          ? 0xf59223
          : cam.detection > 0.08
            ? 0xf5c842
            : CAM_COLOR.active;

    const pulseOn = this.reversalPulse > 0;
    this.ledMat.color.setHex(
      cam.state === 'alarmed' && blink ? 0xffffff : pulseOn ? 0xa5f3fc : activeColor,
    );

    // Im Lautphase-Gefecht Kamera-Sichtkegel ausblenden (verhindert rotes Bild & spart Raycasts)
    if (isLoud) {
      this.volMesh.visible = false;
      this.floorMesh.visible = false;
      this.rimMesh.visible = false;
      return;
    }

    this.volMesh.visible = true;
    this.floorMesh.visible = true;
    this.rimMesh.visible = true;

    let insideFade = 1;
    if (viewerCam) {
      const dx = viewerCam.position.x - cam.pos.x;
      const dy = viewerCam.position.y - cam.pos.y;
      const dz = viewerCam.position.z - cam.pos.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      const range = cam.cfg.vision.range * 0.78;
      if (distSq < range * range) {
        const dLen = Math.sqrt(distSq) || 1;
        const fLen = Math.hypot(cam.facing.x, cam.facing.y, cam.facing.z) || 1;
        const dot = (dx * cam.facing.x + dy * cam.facing.y + dz * cam.facing.z) / (dLen * fLen);
        const cosCone = Math.cos(cam.cfg.vision.coreHalfAngle * 1.15);
        if (dot > cosCone || distSq < 4.5) {
          insideFade = 0.25;
        }
      }
    }

    this.volMat.uniforms.uColor.value.setHex(activeColor);
    this.volMat.uniforms.uOpacity.value = Math.min(
      0.08,
      cam.state === 'alarmed' ? (blink ? 0.075 : 0.048) : 0.052 + cam.detection * 0.025,
    );
    this.volMat.uniforms.uInsideFade.value = insideFade;
    this.floorMat.uniforms.uColor.value.setHex(activeColor);
    this.floorMat.uniforms.uOpacity.value = Math.min(
      0.12,
      (cam.state === 'alarmed' ? (blink ? 0.115 : 0.068) : 0.072 + cam.detection * 0.042) *
        (insideFade < 1 ? 0.55 : 1),
    );
    this.rimMat.color.setHex(activeColor);
    this.rimMat.opacity = cam.state === 'alarmed' ? (blink ? 0.48 : 0.28) : 0.35 + cam.detection * 0.1;

    this.updateVolumetricCone(cam, occlusion);
  }

  /**
   * Erzeugt ein echtes, am Objektiv angesetztes 3D-Kegelvolumen + Boden-Ellipse,
   * deren Perimeter-Strahlen gegen Wände, Tresen und Boden abgeschnitten werden.
   */
  private updateVolumetricCone(cam: SecurityCamera, occlusion: OcclusionWorld): void {
    if (
      occlusion.version === this.lastOccVer &&
      Math.abs(cam.facing.x - this.lastFx) < 0.004 &&
      Math.abs(cam.facing.z - this.lastFz) < 0.004
    ) {
      return;
    }
    this.lastOccVer = occlusion.version;
    this.lastFx = cam.facing.x;
    this.lastFz = cam.facing.z;

    const f = cam.facing;
    const fLen = Math.hypot(f.x, f.y, f.z) || 1;
    const fx = f.x / fLen;
    const fy = f.y / fLen;
    const fz = f.z / fLen;

    // Exakte Objektiv-Position (ragt nie nach hinten aus der Wand!)
    const lx = cam.pos.x + fx * LENS_FORWARD_OFFSET;
    const ly = cam.pos.y + fy * LENS_FORWARD_OFFSET - 0.015;
    const lz = cam.pos.z + fz * LENS_FORWARD_OFFSET;
    const lensOrigin = { x: lx, y: ly, z: lz };

    // Orthonormale Basis (right, up) senkrecht zur Blickrichtung
    let rx = -fz;
    let rz = fx;
    const rLen = Math.hypot(rx, rz) || 1;
    rx /= rLen;
    rz /= rLen;
    // up = cross(forward, right)
    const ux = fy * rz;
    const uy = fz * rx - fx * rz;
    const uz = -fy * rx;

    const halfAngle = cam.cfg.vision.coreHalfAngle * 0.72;
    const tanH = Math.tan(halfAngle);
    const tanV = tanH * 0.62; // breites Überwachungs-Seitenverhältnis (16:10)
    const maxRange = cam.cfg.vision.range * 0.72;
    const yFloor = floorOf(cam.pos.y - 1) + 0.02;

    const ptsX = new Float32Array(PERIM_SEGMENTS);
    const ptsY = new Float32Array(PERIM_SEGMENTS);
    const ptsZ = new Float32Array(PERIM_SEGMENTS);
    const normX = new Float32Array(PERIM_SEGMENTS);
    const normY = new Float32Array(PERIM_SEGMENTS);
    const normZ = new Float32Array(PERIM_SEGMENTS);

    let centerFloorX = 0;
    let centerFloorZ = 0;

    for (let i = 0; i < PERIM_SEGMENTS; i++) {
      const theta = (i * Math.PI * 2) / PERIM_SEGMENTS;
      const c = Math.cos(theta) * tanH;
      const s = Math.sin(theta) * tanV;

      let dx = fx + rx * c + ux * s;
      let dy = fy + uy * s;
      let dz = fz + rz * c + uz * s;
      const dLen = Math.hypot(dx, dy, dz) || 1;
      dx /= dLen;
      dy /= dLen;
      dz /= dLen;

      // Schnitt mit Bodenebene y = yFloor begrenzen
      const distFloor = dy < -1e-4 ? (yFloor - ly) / dy : maxRange;
      const rayMax = Math.min(maxRange, Math.max(0.25, distFloor));
      const hit = occlusion.castRay(lensOrigin, { x: dx, y: dy, z: dz }, rayMax);

      const hx = lx + dx * hit;
      const hy = Math.max(yFloor, ly + dy * hit);
      const hz = lz + dz * hit;
      ptsX[i] = hx;
      ptsY[i] = hy;
      ptsZ[i] = hz;
      centerFloorX += hx;
      centerFloorZ += hz;

      // Glatte radiale Kegel-Normale für kantenfreien Fresnel-Shader
      const vx = hx - lx;
      const vy = hy - ly;
      const vz = hz - lz;
      const proj = vx * fx + vy * fy + vz * fz;
      const nx = vx - fx * proj;
      const ny = vy - fy * proj;
      const nz = vz - fz * proj;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      normX[i] = nx / nLen;
      normY[i] = ny / nLen;
      normZ[i] = nz / nLen;
    }
    centerFloorX /= PERIM_SEGMENTS;
    centerFloorZ /= PERIM_SEGMENTS;

    const volArr = this.volPosAttr.array as Float32Array;
    const normArr = this.volNormAttr.array as Float32Array;
    const floorArr = this.floorPosAttr.array as Float32Array;
    const rimArr = this.rimPosAttr.array as Float32Array;

    // 2 cm breites Konturband am Umfang des Boden-Sichtfelds
    const inX = new Float32Array(PERIM_SEGMENTS);
    const inZ = new Float32Array(PERIM_SEGMENTS);
    for (let i = 0; i < PERIM_SEGMENTS; i++) {
      const dx = centerFloorX - ptsX[i];
      const dz = centerFloorZ - ptsZ[i];
      const d = Math.hypot(dx, dz) || 1;
      inX[i] = ptsX[i] + (dx / d) * 0.02;
      inZ[i] = ptsZ[i] + (dz / d) * 0.02;
    }

    for (let i = 0; i < PERIM_SEGMENTS; i++) {
      const next = (i + 1) % PERIM_SEGMENTS;
      const base = i * 9;

      // 3D-Kegelmantel mit nach AUSSEN gerichteten Normalen (FrontSide = von innen unsichtbar!)
      volArr[base] = lx;
      volArr[base + 1] = ly;
      volArr[base + 2] = lz;
      volArr[base + 3] = ptsX[next];
      volArr[base + 4] = ptsY[next];
      volArr[base + 5] = ptsZ[next];
      volArr[base + 6] = ptsX[i];
      volArr[base + 7] = ptsY[i];
      volArr[base + 8] = ptsZ[i];

      let ax = (normX[i] + normX[next]) * 0.5;
      let ay = (normY[i] + normY[next]) * 0.5;
      let az = (normZ[i] + normZ[next]) * 0.5;
      const aLen = Math.hypot(ax, ay, az) || 1;
      ax /= aLen;
      ay /= aLen;
      az /= aLen;
      normArr[base] = ax;
      normArr[base + 1] = ay;
      normArr[base + 2] = az;
      normArr[base + 3] = normX[next];
      normArr[base + 4] = normY[next];
      normArr[base + 5] = normZ[next];
      normArr[base + 6] = normX[i];
      normArr[base + 7] = normY[i];
      normArr[base + 8] = normZ[i];

      // Weiche Boden-Projektion
      floorArr[base] = centerFloorX;
      floorArr[base + 1] = yFloor;
      floorArr[base + 2] = centerFloorZ;
      floorArr[base + 3] = ptsX[i];
      floorArr[base + 4] = yFloor;
      floorArr[base + 5] = ptsZ[i];
      floorArr[base + 6] = ptsX[next];
      floorArr[base + 7] = yFloor;
      floorArr[base + 8] = ptsZ[next];

      // 2-cm-Randkontur (2 Dreiecke pro Segment)
      const rb = i * 18;
      const ryPos = yFloor + 0.005;
      rimArr[rb] = ptsX[i];
      rimArr[rb + 1] = ryPos;
      rimArr[rb + 2] = ptsZ[i];
      rimArr[rb + 3] = inX[i];
      rimArr[rb + 4] = ryPos;
      rimArr[rb + 5] = inZ[i];
      rimArr[rb + 6] = ptsX[next];
      rimArr[rb + 7] = ryPos;
      rimArr[rb + 8] = ptsZ[next];

      rimArr[rb + 9] = ptsX[next];
      rimArr[rb + 10] = ryPos;
      rimArr[rb + 11] = ptsZ[next];
      rimArr[rb + 12] = inX[i];
      rimArr[rb + 13] = ryPos;
      rimArr[rb + 14] = inZ[i];
      rimArr[rb + 15] = inX[next];
      rimArr[rb + 16] = ryPos;
      rimArr[rb + 17] = inZ[next];
    }

    this.volPosAttr.needsUpdate = true;
    this.volNormAttr.needsUpdate = true;
    this.floorPosAttr.needsUpdate = true;
    this.rimPosAttr.needsUpdate = true;
  }
}

/** Wiederverwendbare Fabrik (Alias für modulare Architektur). */
export function createSecurityCamera(cam: SecurityCamera, scene: THREE.Scene): CameraVisual {
  return new CameraVisual(cam, scene);
}
