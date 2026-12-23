import type { AlarmMount } from '../../core/alarmMount';
import * as THREE from 'three';
import type { Vec3 } from '../../core/math';
import type { LaserState } from '../../core/security';
import type { DrillJob } from '../../core/tools';
import { batchStaticGroup } from './staticBatch';

/**
 * Sicherheits- & Heist-Geräte für Meilenstein 2 (alle sauber versetzt, null Z-Fighting):
 * - Stromkasten mit animiertem Hauptschalter-Hebel & Status-LED
 * - Laser-Emitter + zweischichtiger roter Laserstrahl
 * - Thermobohrer auf Dreibein-Stativ mit rotierendem Bohrer, Funken & Fortschritts-Anzeige am Bohrer
 * - Aufgebohrte Schließfach-Tür
 * - Stiller Alarmknopf (unter Tresen / am Monitorpult)
 * - Blendgranate + Blitz-Sphäre bei Detonation
 */

const matSteel = new THREE.MeshStandardMaterial({ color: 0x3a4350, roughness: 0.48, metalness: 0.65 });
const matDark = new THREE.MeshStandardMaterial({ color: 0x1d232b, roughness: 0.58, metalness: 0.48 });
const matYellow = new THREE.MeshStandardMaterial({ color: 0xdca01e, roughness: 0.42, metalness: 0.35 });
const matChrome = new THREE.MeshStandardMaterial({ color: 0xc8d2de, roughness: 0.22, metalness: 0.92 });
const matRed = new THREE.MeshStandardMaterial({ color: 0xc82828, roughness: 0.4, metalness: 0.25 });

/**
 * Industrieller Stromkasten (an der Bürowand-Hallenseite bei x = 4.75, y = 1.3, z = -9.5).
 * Hauptschalter-Hebel kippt bei Stromausfall nach unten und LED wechselt von Grün auf Rot.
 */
export function createPowerBoxModel(pos: Vec3, faceEast = false): { group: THREE.Group; setPower(on: boolean): void } {
  const group = new THREE.Group();
  // Sauber 1 cm vor Wand/Technikschrank: standardmäßig Richtung −X, bei faceEast Richtung +X gedreht
  group.position.set(pos.x + (faceEast ? -0.06 : 0.06), pos.y, pos.z);
  if (faceEast) group.rotation.y = Math.PI;

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.44), matSteel);
  box.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.52, 0.38), matDark);
  door.position.x = -0.076;

  // Gelbes Hochspannungs-Warnschild (sauber abgesetzt)
  const warn = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.14, 0.14), matYellow);
  warn.position.set(-0.094, 0.08, 0);
  warn.rotation.x = Math.PI / 4;

  // Beweglicher Hauptschalter-Hebel seitlich
  const leverPivot = new THREE.Group();
  leverPivot.position.set(-0.06, 0.02, 0.24);
  const leverArm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.03), matChrome);
  leverArm.position.y = 0.08;
  const leverGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.09, 10), matRed);
  leverGrip.rotation.x = Math.PI / 2;
  leverGrip.position.set(0, 0.17, 0.025);
  leverPivot.add(leverArm, leverGrip);

  // Kabelrohre nach oben & unten
  for (const dy of [-0.65, 0.72]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.85, 8), matDark);
    pipe.position.set(0.02, dy, -0.08);
    group.add(pipe);
  }

  const ledMat = new THREE.MeshBasicMaterial({ color: 0x3ecf6e });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), ledMat);
  led.position.set(-0.094, 0.21, -0.11);

  ledMat.userData.dynamicMat = true;
  leverPivot.userData.noBatch = true;
  group.add(box, door, warn, leverPivot, led);
  batchStaticGroup(group, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });
  batchStaticGroup(leverPivot, { preserveLocalOrigin: true, mergeVertexColors: true, mergeMetalIntoMatte: true, forceCastShadow: false });

  const setPower = (on: boolean) => {
    leverPivot.rotation.z = on ? 0.2 : 2.35;
    ledMat.color.setHex(on ? 0x3ecf6e : 0xef4444);
  };
  setPower(true);

  return { group, setPower };
}

/**
 * Laser-Lichtschranke: zwei Emitter-Gehäuse an den Endpunkten `a` und `b` + zweischichtiger Strahl.
 */
export function createLaserVisual(laser: LaserState, scene: THREE.Scene): { setActive(active: boolean, nowMs: number): void } {
  const dx = laser.b.x - laser.a.x;
  const dz = laser.b.z - laser.a.z;
  const len = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);

  // Emitter-Gehäuse an beiden Enden
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2838 });
  for (const pt of [laser.a, laser.b]) {
    const em = new THREE.Group();
    em.position.set(pt.x, pt.y, pt.z);
    em.rotation.y = yaw;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.12), matDark);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.04, 10), ledMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.z = pt === laser.a ? 0.06 : -0.06;
    em.add(housing, lens);
    scene.add(em);
  }

  // Zweischichtiger Laserstrahl (heller Kern + weiche Aura)
  const beamGroup = new THREE.Group();
  beamGroup.position.set((laser.a.x + laser.b.x) / 2, laser.a.y, (laser.a.z + laser.b.z) / 2);
  beamGroup.rotation.y = yaw;

  const coreMat = new THREE.MeshBasicMaterial({ color: 0xff3040, transparent: true, opacity: 0.92, depthWrite: false });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 8), coreMat);
  core.rotation.x = Math.PI / 2;

  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xff1828,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, len, 8), glowMat);
  glow.rotation.x = Math.PI / 2;

  beamGroup.add(core, glow);
  beamGroup.renderOrder = 4;
  scene.add(beamGroup);

  const setActive = (active: boolean, nowMs: number) => {
    beamGroup.visible = active;
    ledMat.color.setHex(active ? 0xff2838 : 0x331418);
    if (active) {
      glowMat.opacity = 0.2 + 0.08 * Math.sin(nowMs / 80);
    }
  };

  return { setActive };
}

/**
 * Thermobohrer auf Dreibein-Stativ + Funken + World-Space Fortschrittsanzeige direkt am Bohrer!
 */
export class DrillVisual {
  readonly group = new THREE.Group();
  private readonly bit: THREE.Mesh;
  private readonly motor: THREE.Group;
  private readonly hubY: number;
  private readonly statusMat: THREE.MeshBasicMaterial;
  private readonly sparks: THREE.Group;
  private readonly smokePuffs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; offset: number }[] = [];
  private readonly screenCanvas: HTMLCanvasElement;
  private readonly screenCtx: CanvasRenderingContext2D;
  private readonly screenTex: THREE.CanvasTexture;
  private readonly screenBillboard: THREE.Mesh;
  private lastText = '';

  constructor(drill: DrillJob, scene: THREE.Scene) {
    // Bohrer steht knapp vor den Schließfächern (x - 0.36) und zeigt Richtung +X ins Regal
    this.group.position.set(drill.pos.x - 0.38, 0, drill.pos.z);

    // 3 stabile Stativ-Beine (exakt bodenbündig ab y = 0 bis Motorhöhe y = 1.18)
    const hubY = Math.max(0.95, drill.pos.y - 0.05);
    this.hubY = hubY;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + 0.5;
      const footX = Math.cos(a) * 0.34;
      const footZ = Math.sin(a) * 0.34;
      const legLen = Math.hypot(footX, hubY, footZ);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, legLen, 8), matDark);
      leg.position.set(footX / 2, hubY / 2, footZ / 2);
      leg.lookAt(footX, 0, footZ);
      leg.rotateX(Math.PI / 2);
      leg.castShadow = true;
      this.group.add(leg);
    }

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.1, 12), matDark);
    collar.position.y = hubY;
    this.group.add(collar);

    // Gelb-schwarzes Bohrer-Motorgehäuse (zeigt entlang +X ins Schließfach)
    this.motor = new THREE.Group();
    this.motor.position.set(0, hubY + 0.08, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.24), matYellow);
    body.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.22), matDark);
    cap.position.x = -0.22;
    const chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.1, 12), matChrome);
    chuck.rotation.z = Math.PI / 2;
    chuck.position.x = 0.24;

    this.bit = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.26, 8), matChrome);
    this.bit.rotation.z = -Math.PI / 2;
    this.bit.position.x = 0.38;

    this.statusMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const statusLed = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.04), this.statusMat);
    statusLed.position.set(0.05, 0.135, 0);

    this.motor.add(body, cap, chuck, this.bit, statusLed);
    this.group.add(this.motor);

    // Orange leuchtende Funken-Partikel (Bloom!) + aufsteigender Rauchfaden (A43)
    this.sparks = new THREE.Group();
    this.sparks.position.set(0.48, hubY + 0.08, 0);
    const sparkMat = new THREE.MeshStandardMaterial({
      color: 0xffa94d,
      emissive: 0xff6b1a,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.085), sparkMat);
      sp.position.set((Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.16, (Math.random() - 0.5) * 0.16);
      sp.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      this.sparks.add(sp);
    }
    this.group.add(this.sparks);

    const smokeGeo = new THREE.BoxGeometry(0.075, 0.075, 0.075);
    for (let i = 0; i < 6; i++) {
      const smat = new THREE.MeshBasicMaterial({ color: 0x9ca3af, transparent: true, opacity: 0.35, depthWrite: false });
      const sm = new THREE.Mesh(smokeGeo, smat);
      sm.position.set(0.46, hubY + 0.12, 0);
      sm.visible = false;
      this.group.add(sm);
      this.smokePuffs.push({ mesh: sm, mat: smat, offset: i / 6 });
    }

    // World-Space Fortschrittsanzeige direkt über dem Bohrer
    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 256;
    this.screenCanvas.height = 96;
    this.screenCtx = this.screenCanvas.getContext('2d')!;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenBillboard = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.27),
      new THREE.MeshBasicMaterial({ map: this.screenTex, transparent: true, depthTest: false }),
    );
    this.screenBillboard.position.set(0, hubY + 0.44, 0);
    this.screenBillboard.renderOrder = 12;
    this.group.add(this.screenBillboard);

    scene.add(this.group);
  }

  sync(drill: DrillJob, camera: THREE.Camera, nowMs: number): void {
    const blink = Math.sin(nowMs / 120) > 0;
    if (drill.running) {
      this.bit.rotation.x += 0.65;
      // Bohrer-Vibration ±2 mm bei 25 Hz (nowMs * 0.15708)
      const vib = Math.sin(nowMs * 0.15708) * 0.002;
      this.motor.position.set(vib, this.hubY + 0.08 + Math.cos(nowMs * 0.19) * 0.002, Math.sin(nowMs * 0.21) * 0.002);
      this.sparks.visible = true;
      this.sparks.rotation.x = nowMs * 0.025;
      this.statusMat.color.setHex(0x38bdf8);

      for (let i = 0; i < this.smokePuffs.length; i++) {
        const p = this.smokePuffs[i];
        const phase = (nowMs * 0.0008 + p.offset) % 1;
        p.mesh.visible = true;
        p.mesh.position.set(0.46 + Math.sin(phase * 5 + i) * 0.06, this.hubY + 0.12 + phase * 0.85, Math.cos(phase * 4 + i) * 0.06);
        p.mesh.scale.setScalar(0.65 + phase * 1.35);
        p.mat.opacity = Math.sin(phase * Math.PI) * 0.34;
      }
    } else if (drill.jammed) {
      this.motor.position.set(0, this.hubY + 0.08, 0);
      this.sparks.visible = false;
      for (const p of this.smokePuffs) p.mesh.visible = false;
      this.statusMat.color.setHex(blink ? 0xef4444 : 0x450a0a);
    } else {
      this.motor.position.set(0, this.hubY + 0.08, 0);
      this.sparks.visible = false;
      for (const p of this.smokePuffs) p.mesh.visible = false;
      this.statusMat.color.setHex(0x3ecf6e);
    }

    // Billboard Richtung Kamera + Canvas-Update nur bei Textänderung
    this.screenBillboard.quaternion.copy(camera.quaternion);
    const pct = Math.round(drill.progress * 100);
    const key = drill.done ? 'done' : drill.jammed ? `jam:${blink}` : `run:${pct}`;
    if (key !== this.lastText) {
      this.lastText = key;
      const ctx = this.screenCtx;
      ctx.clearRect(0, 0, 256, 96);
      ctx.fillStyle = drill.jammed ? 'rgba(65,12,12,0.92)' : 'rgba(10,16,24,0.88)';
      ctx.fillRect(4, 4, 248, 88);
      ctx.strokeStyle = drill.done ? '#3ecf6e' : drill.jammed ? '#ef4444' : '#38bdf8';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, 248, 88);

      ctx.fillStyle = drill.done ? '#6ee7b7' : drill.jammed ? '#fca5a5' : '#e2e8f0';
      ctx.font = "bold 24px 'Barlow Condensed', sans-serif";
      const label = drill.done ? 'OFFEN ✓' : drill.jammed ? 'VERKLEMMT!' : `BOHRER ${pct} %`;
      ctx.fillText(label, 22, 42);

      // Fortschrittsbalken
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(20, 58, 216, 18);
      ctx.fillStyle = drill.done ? '#3ecf6e' : drill.jammed ? '#ef4444' : '#f5b82e';
      ctx.fillRect(20, 58, Math.round(216 * drill.progress), 18);
      this.screenTex.needsUpdate = true;
    }
  }
}

/** Aufgebohrte Schließfach-Tür (wird angezeigt, sobald der Bohrer fertig ist). */
export function createDrilledSafeOverlay(pos: Vec3): THREE.Group {
  const g = new THREE.Group();
  g.position.set(pos.x + 0.14, pos.y + 0.25, pos.z);
  const cavity = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.22, 0.34),
    new THREE.MeshBasicMaterial({ color: 0x05070a }),
  );
  const ajarDoor = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.34), matSteel);
  ajarDoor.position.set(-0.14, 0, -0.14);
  ajarDoor.rotation.y = 1.05;
  const scorch = new THREE.Mesh(
    new THREE.RingGeometry(0.02, 0.055, 12),
    new THREE.MeshBasicMaterial({
      color: 0xff9f1c,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  scorch.rotation.y = Math.PI / 2;
  scorch.position.set(-0.035, 0, 0.06);
  g.add(cavity, ajarDoor, scorch);
  return g;
}

/** Stiller Alarmknopf (unter Tresen bzw. am Monitorpult montiert). */
export function createAlarmButtonModel(mount: AlarmMount): THREE.Group {
  const g = new THREE.Group();
  g.position.set(mount.pos.x, mount.pos.y, mount.pos.z);
  g.rotation.y = mount.yaw;
  const head = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.05), matYellow);
  base.position.z = 0.025;
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 8), matRed);
  btn.rotation.x = Math.PI / 2;
  btn.position.z = 0.065;
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.012), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  led.position.set(0.052, 0.052, 0.054);
  head.add(base, btn, led);
  if (mount.kind === 'desk') {
    // Steht flach auf der Platte, Knopf nach oben
    head.rotation.x = -Math.PI / 2;
    head.position.set(0, 0.014, -0.02);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.014, 0.17), matDark);
    foot.position.set(0, 0.007, -0.02);
    g.add(foot);
  } else if (mount.kind === 'post') {
    head.position.y = 1.05;
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.06), matDark);
    pole.position.set(0, 0.55, -0.03);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.3), matDark);
    foot.position.y = 0.015;
    g.add(pole, foot);
  } else {
    // Kabelrohr zur Decke
    const pipe = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1.1, 0.022), matSteel);
    pipe.position.set(0, 0.62, 0.012);
    g.add(pipe);
  }
  g.add(head);
  return g;
}

/** Taktische Blendgranate (fliegt/liegt am Boden vor Detonation). */
export function createFlashbangModel(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.14, 12), matSteel);
  body.position.y = 0.07;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 }));
  band.position.y = 0.095;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.03, 10), matDark);
  cap.position.y = 0.155;
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  led.position.y = 0.175;
  g.add(body, band, cap, led);
  return g;
}
