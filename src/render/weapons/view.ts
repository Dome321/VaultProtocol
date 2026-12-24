import { WEB } from '../../edition';
import { shotPower } from './recoil';
import * as THREE from 'three';
import type { Gadget } from '../player';
import { SWITCH_TIME } from '../../core/combat';
import { plainBuild, reticleOf, type WeaponBuild } from '../../core/weapons';
import { cutLens, type LensMask, type Part } from './forge';
import { createHand, gloveMaterial, type HandPose } from './hands';
import { createWeaponModel, type WeaponModelRig } from './model';
import { SniperScope } from './reticle';

/** Sichtfeld, mit dem die Waffe gezeichnet wird – unabhängig von Einstellung und Vergrößerung. */
const VIEW_FOV = 54;
/** Alles rückt zur Kamera und wird kleiner: sieht gleich aus, steckt aber nicht in Wänden. */
const DEPTH = 0.5;
/** Durch eine Optik liegt die Linse sehr nah am Auge, sonst schneidet die Kamera sie weg. */
const DEPTH_AIM = 0.72;

const { lerp, clamp, smoothstep, degToRad } = THREE.MathUtils;
const NO_MASK = new THREE.Vector4();
const Z_AXIS = new THREE.Vector3(0, 0, 1);
/** Sehr weicher An- und Auslauf (5. Grades): keine sichtbare Stufe zwischen Schwung und Ruhe. */
const glide = (t: number, a: number, b: number): number => {
  const k = clamp((t - a) / (b - a), 0, 1);
  return k * k * k * (k * (k * 6 - 15) + 10);
};
const X_AXIS = new THREE.Vector3(1, 0, 0);
/** Messerhaltung: Klinge nach links oben vorn, die flache Seite zum Auge, die Schneide nach außen. */
const KNIFE_HOLD = (() => {
  const back = new THREE.Vector3(0.55, -0.62, 0.56).normalize();
  const x = new THREE.Vector3(0, 0, -1).addScaledVector(back, back.z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(back, x), back));
})();
/** 0 → 1 → 0 zwischen `a` und `b`. */
const bump = (t: number, a: number, b: number): number => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI));
/** 0 vor `a`, 1 zwischen `b` und `c`, wieder 0 nach `d`. */
const hold = (t: number, a: number, b: number, c: number, d: number): number => smoothstep(t, a, b) * (1 - smoothstep(t, c, d));

export interface WeaponViewState {
  moveDist: number;
  ammo: number;
  magazine: number;
  reloading: number;
  reloadTime: number;
  interval: number;
  bagCarried: boolean;
  holstered: boolean;
  /** Mit leeren Händen: Ausrüstung in der rechten Hand. */
  gadget?: Gadget | null;
  crouching: boolean;
  interacting: boolean;
  aiming: boolean;
  zoom: number;
}

interface Feel {
  hip: readonly [number, number, number];
  kick: number;
  climb: number;
  roll: number;
  slide: number;
}

const FEEL: Record<WeaponModelRig['cls'], Feel> = {
  pistol: { hip: [0.115, -0.115, -0.36], kick: 0.03, climb: 0.14, roll: 0.05, slide: 0.034 },
  revolver: { hip: [0.115, -0.115, -0.36], kick: 0.045, climb: 0.26, roll: 0.07, slide: 0 },
  machinePistol: { hip: [0.115, -0.12, -0.33], kick: 0.018, climb: 0.05, roll: 0.04, slide: 0.03 },
  smg: { hip: [0.115, -0.125, -0.29], kick: 0.018, climb: 0.035, roll: 0.03, slide: 0.04 },
  shotgun: { hip: [0.12, -0.125, -0.29], kick: 0.07, climb: 0.17, roll: 0.05, slide: 0 },
  rifle: { hip: [0.115, -0.13, -0.28], kick: 0.024, climb: 0.045, roll: 0.03, slide: 0.05 },
  sniper: { hip: [0.12, -0.135, -0.27], kick: 0.075, climb: 0.15, roll: 0.05, slide: 0 },
  lmg: { hip: [0.12, -0.14, -0.27], kick: 0.022, climb: 0.03, roll: 0.03, slide: 0.045 },
  melee: { hip: [0.12, -0.1, -0.34], kick: 0, climb: 0, roll: 0, slide: 0 },
};

/** Flinten mit Vorderschaftrepetierung und Gewehre mit Kammerstängel laden von Hand durch. */
const PUMP = new Set(['hammer']);
const BOLT = new Set(['nadel', 'awm']);
/** Röhrenmagazine werden Patrone für Patrone gefüllt. */
const TUBE = new Set(['hammer', 'spas12']);

const SWING = 0.34;
const INSPECT = 2.6;

let flashTex: THREE.CanvasTexture | null = null;

/** Mündungsfeuer: gezackter Stern zum Auge hin, dazu zwei Flammenzungen längs des Laufs. */
function muzzleFlash(): THREE.Group {
  if (!flashTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.translate(128, 128);
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 126);
    glow.addColorStop(0, WEB ? 'rgba(150,230,255,0.75)' : 'rgba(255,214,140,0.75)');
    glow.addColorStop(0.35, WEB ? 'rgba(50,160,255,0.28)' : 'rgba(255,140,40,0.28)');
    glow.addColorStop(1, WEB ? 'rgba(20,90,255,0)' : 'rgba(255,90,10,0)');
    g.fillStyle = glow;
    g.fillRect(-128, -128, 256, 256);
    for (const [r, inner, col] of (WEB ? [[112, 26, 'rgba(60,170,255,0.8)'], [78, 20, 'rgba(140,230,255,0.95)'], [42, 15, '#f0fcff']] : [[112, 26, 'rgba(255,150,50,0.8)'], [78, 20, 'rgba(255,214,120,0.95)'], [42, 15, '#fffbe8']]) as [number, number, string][]) {
      g.fillStyle = col;
      g.beginPath();
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const len = i % 2 ? inner : r * (0.62 + ((i * 37) % 10) / 26);
        g.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      }
      g.fill();
    }
    flashTex = new THREE.CanvasTexture(c);
    flashTex.colorSpace = THREE.SRGBColorSpace;
  }
  const mat = new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), mat));
  for (const r of [0, Math.PI / 2]) {
    const tongue = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.1).rotateY(Math.PI / 2).translate(0, 0, -0.08), mat);
    tongue.rotation.z = r;
    g.add(tongue);
  }
  return g;
}

/** Waffe, Hände und Zieloptik in der Ego-Ansicht. */
export class FirstPersonWeapon {
  readonly group = new THREE.Group();
  /** Waffe samt Händen, hängt mit dem Griff an der Kamera. */
  private readonly rigRoot = new THREE.Group();
  private readonly gun = new THREE.Group();
  private readonly muzzle: THREE.Group;
  private readonly glove = gloveMaterial();
  private readonly gloveMask: LensMask = { rect: { value: new THREE.Vector4() }, round: { value: 1 } };
  private readonly hands: Record<Exclude<HandPose, 'open'>, { root: THREE.Group; trigger: THREE.Object3D | null }>;
  private readonly workHands = new THREE.Group();
  /** Leere Hände, rechts mit Münze oder Störsender. */
  private readonly bareHands = new THREE.Group();
  private readonly coin = new THREE.Group();
  private readonly jammer = new THREE.Group();
  private bare = 0;
  private hold = 0;
  private readonly cache = new Map<string, WeaponModelRig>();
  private readonly scope: SniperScope | null;
  private rig: WeaponModelRig;
  private build: WeaponBuild = plainBuild('k9');
  private key = '';

  private time = 0;
  private sway = new THREE.Vector2();
  private walk = 0;
  private lastYaw: number | null = null;
  private lastPitch = 0;
  private crouch = 0;
  private aim = 0;
  private work = 0;
  private depth = DEPTH;
  /** Sekunden seit dem letzten Schuss. */
  private sinceShot = 99;
  private kick = 0;
  private kickVel = 0;
  private climb = 0;
  private climbVel = 0;
  private side = 0;
  private flash = 0;
  private draw = 0;
  private drawTime = 0.5;
  private cylinder = 0;
  private cylinderTo = 0;
  private swing = 0;
  private swingKind = 0;
  private inspect = 0;
  private wasReloading = false;

  constructor(private readonly camera: THREE.PerspectiveCamera, sleeve = 0x2a3140, overlay = true) {
    this.scope = overlay && typeof document !== 'undefined' ? new SniperScope() : null;
    this.group.userData.noBatch = true;
    cutLens(this.glove, this.gloveMask);
    this.muzzle = muzzleFlash();
    this.muzzle.visible = false;
    this.gun.add(this.muzzle);
    this.hands = {
      grip: createHand('grip', this.glove, sleeve), wrap: createHand('wrap', this.glove, sleeve), support: createHand('support', this.glove, sleeve),
      knife: createHand('knife', this.glove, sleeve), pinch: createHand('pinch', this.glove, sleeve),
    };
    for (const h of Object.values(this.hands)) this.rigRoot.add(h.root);
    this.rigRoot.add(this.gun);
    this.group.add(this.rigRoot, this.workHands);
    // Arbeitende Hände beim Halten von [F]
    for (const s of [-1, 1]) {
      const h = createHand('support', this.glove, sleeve).root;
      h.scale.x = -s;
      h.position.set(s * 0.1, -0.1, -0.36);
      h.rotation.set(0.5, s * 0.2, Math.PI);
      const w = new THREE.Group();
      w.add(h);
      this.workHands.add(w);
    }
    this.workHands.visible = false;
    for (const s of [-1, 1]) {
      const h = createHand('open', this.glove, sleeve).root;
      h.scale.x = s;
      const w = new THREE.Group();
      w.add(h);
      this.bareHands.add(w);
    }
    const dark = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.6, metalness: 0.3 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a92e, roughness: 0.3, metalness: 0.9, envMap: this.glove.envMap });
    this.coin.add(new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.004, 14).rotateX(Math.PI / 2), gold));
    this.jammer.add(new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.1, 0.024), dark));
    for (const x of [-0.018, 0, 0.018]) this.jammer.add(new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.07 - Math.abs(x), 0.007).translate(x, 0.08, 0), dark));
    this.jammer.add(new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, 0.002).translate(0, 0.022, 0.013), new THREE.MeshBasicMaterial({ color: 0x35d0ff })));
    this.bareHands.children[1].add(this.coin, this.jammer);
    this.bareHands.visible = false;
    this.group.add(this.bareHands);
    camera.add(this.group);
    this.rig = this.rigFor(this.build);
    this.attach(this.rig);
  }

  private rigFor(b: WeaponBuild): WeaponModelRig {
    const key = JSON.stringify(b);
    let r = this.cache.get(key);
    if (!r) {
      r = createWeaponModel(b);
      // Vor nächtlichen Straßen ginge die Waffe sonst im Dunkel unter
      r.group.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (m instanceof THREE.MeshStandardMaterial && !m.userData.near) {
          m.userData.near = true;
          m.envMapIntensity *= 1.7;
        }
      });
      this.cache.set(key, r);
      // Mehr als ein volles Inventar braucht niemand; in der Werkstatt kämen sonst Hunderte zusammen
      for (const [old, rig] of this.cache) {
        if (this.cache.size <= 6) break;
        if (rig === this.rig) continue;
        this.cache.delete(old);
        rig.dispose();
      }
    }
    return r;
  }

  private attach(rig: WeaponModelRig): void {
    this.rig.group.removeFromParent();
    this.rig = rig;
    this.gun.add(rig.group);
    this.muzzle.position.copy(rig.muzzlePoint).add(new THREE.Vector3(0, 0, -0.05));
    this.cylinder = this.cylinderTo = 0;
    const knife = rig.cls === 'melee';
    this.drawTime = knife ? (rig.id === 'butterfly' ? 0.7 : rig.id === 'springer' ? 0.5 : 0.55) : rig.cls === 'pistol' || rig.cls === 'revolver' ? 0.45 : 0.62;
    this.draw = this.drawTime;
    this.inspect = 0;
    this.swing = 0;
  }

  setBuild(b: WeaponBuild): void {
    const key = JSON.stringify(b);
    if (key === this.key) return;
    this.key = key;
    this.build = b;
    this.attach(this.rigFor(b));
  }

  get weapon(): WeaponModelRig {
    return this.rig;
  }

  /** Zusammenstellung, die gerade in der Hand liegt. */
  get current(): WeaponBuild {
    return this.build;
  }

  /** Handgriffe zum Mithören: Anlegen, Absetzen, Betrachten. */
  onFoley: ((kind: 'aimIn' | 'aimOut' | 'inspect', id: string) => void) | null = null;
  private wasAiming = false;

  triggerSwitch(): void {
    this.draw = Math.max(this.draw, this.drawTime, SWITCH_TIME);
    this.inspect = 0;
  }

  triggerShot(): void {
    const f = FEEL[this.rig.cls];
    const soft = this.build.attachments.muzzle === 'brake' || this.build.attachments.muzzle === 'compensator' ? 0.7 : 1;
    const calm = 1 - this.aim * 0.45;
    const power = shotPower(this.rig.id);
    this.kickVel += f.kick * 34 * power * soft * (1 - this.aim * 0.25);
    this.climbVel += f.climb * 30 * power * soft * calm;
    this.side += (Math.random() - 0.5) * f.roll * calm;
    this.sinceShot = 0;
    this.flash = this.build.attachments.muzzle === 'suppressor' ? 0 : 0.055;
    this.muzzle.rotation.z = Math.random() * Math.PI * 2;
    const wide = this.rig.cls === 'shotgun' || this.rig.cls === 'sniper' || this.rig.cls === 'revolver' ? 1.5 : this.rig.cls === 'pistol' ? 0.8 : 1;
    this.muzzle.scale.setScalar(wide * (this.aim > 0.5 ? 0.55 : 1) * (this.build.attachments.muzzle === 'brake' ? 1.25 : 0.85 + Math.random() * 0.35));
    if (this.rig.cylinder) this.cylinderTo += Math.PI / 3;
    this.inspect = 0;
  }

  /** Messerhieb. */
  triggerSwing(): void {
    this.swing = SWING;
    this.swingKind = this.rig.id === 'kampfmesser' || this.rig.id === 'springer' ? (this.swingKind === 2 ? 0 : 2) : this.swingKind === 0 ? 1 : 0;
    this.inspect = 0;
  }

  /** Waffe in der Hand drehen und betrachten; Messer wirbeln dabei. */
  triggerInspect(): void {
    if (this.inspect <= 0 && this.draw <= 0 && this.swing <= 0) {
      this.inspect = INSPECT;
      this.onFoley?.('inspect', this.rig.id);
    }
  }

  /** Punkt der Waffe dort im Raum, wo er auf dem Bildschirm zu sehen ist. */
  private worldPoint(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    this.gun.updateWorldMatrix(true, false);
    this.gun.localToWorld(out.copy(p));
    this.camera.worldToLocal(out).multiplyScalar(1 / this.depth);
    return this.camera.localToWorld(out);
  }

  getWorldMuzzlePos(out = new THREE.Vector3()): THREE.Vector3 {
    return this.worldPoint(this.rig.muzzlePoint, out);
  }

  getWorldEjectPos(out = new THREE.Vector3()): THREE.Vector3 {
    return this.worldPoint(this.rig.eject, out);
  }

  private pose(name: Exclude<HandPose, 'open'>, visible: boolean, at?: THREE.Vector3): THREE.Group {
    const h = this.hands[name].root;
    h.visible = visible;
    h.rotation.set(0, 0, 0);
    if (at) h.position.copy(at);
    return h;
  }

  private rest(p: Part): THREE.Group | null {
    const g = this.rig.parts[p];
    if (!g) return null;
    g.position.copy(g.userData.rest as THREE.Vector3);
    g.rotation.set(0, 0, 0);
    return g;
  }

  update(dt: number, s: WeaponViewState): void {
    const rig = this.rig;
    const f = FEEL[rig.cls];
    const knife = rig.cls === 'melee';
    const gunLong = !knife && rig.support !== null;
    this.time += dt;
    this.sinceShot += dt;
    const ease = (v: number, to: number, speed: number) => v + (to - v) * Math.min(1, dt * speed);

    // ── Zustände ────────────────────────────────────────────────────────────
    this.work = ease(this.work, s.interacting ? 1 : 0, 14);
    this.workHands.visible = this.work > 0.04;
    if (this.workHands.visible) {
      const w = Math.sin(this.time * 22) * 0.008;
      this.workHands.position.set(0, -0.12 * (1 - this.work), 0);
      this.workHands.children[0].position.set(w, w * 0.8, -Math.abs(w));
      this.workHands.children[1].position.set(-w, -w * 0.8, Math.abs(w));
    }
    // Leere Hände: rechts und links unten im Bild, sie schwingen beim Gehen; mit Ausrüstung hebt sich die rechte
    this.bare = ease(this.bare, s.holstered && !s.interacting && !s.bagCarried ? 1 : 0, 10);
    this.hold = ease(this.hold, s.gadget ? 1 : 0, 10);
    // Leere Hände: im Stehen unten aus dem Bild, beim Gehen schwingen sie knapp herein, beim Rennen pumpen die Arme sichtbar
    const speed = s.moveDist / Math.max(dt, 0.001);
    const pace = s.moveDist > 0.0006 ? clamp(0.35 + (speed - 1.5) * 0.17, 0.35, 1) : 0;
    this.stride = ease(this.stride, pace, pace > this.stride ? 6 : 3.5);
    const shown = Math.max(this.stride, this.hold);
    this.bareHands.visible = this.bare > 0.03 && shown > 0.02;
    if (this.bareHands.visible) {
      this.coin.visible = s.gadget === 'coin';
      this.jammer.visible = s.gadget === 'jammer';
      this.bareHands.position.set(0, -0.2 * (1 - this.bare) - 0.17 * (1 - shown), 0);
      const swing = Math.sin(this.walk * 0.5) * this.stride;
      const [l, r] = this.bareHands.children;
      // Arme laufen gegengleich: vorn steigt die Hand, hinten verschwindet sie
      for (const [h, side, k] of [[l, -1, swing], [r, 1, -swing * (1 - this.hold)]] as const) {
        h.position.set(side * (0.19 - k * 0.025 - (side > 0 ? this.hold * 0.05 : 0)), -0.175 + k * 0.05 - this.crouch * 0.01 + (side > 0 ? this.hold * 0.065 : 0), -0.29 - k * 0.075);
        h.rotation.set(0.12 + k * 0.38, side * 0.2, side * (-0.42 + (side > 0 ? this.hold * 0.3 : 0)));
      }
    }
    this.draw = Math.max(0, this.draw - dt);
    this.swing = Math.max(0, this.swing - dt);
    this.inspect = s.reloading > 0 || s.aiming || s.interacting ? 0 : Math.max(0, this.inspect - dt);
    const reload = s.reloading > 0 ? clamp(1 - s.reloading / Math.max(0.3, s.reloadTime), 0, 1) : 0;
    if (this.wasReloading && s.reloading <= 0) this.sinceShot = 99;
    this.wasReloading = s.reloading > 0;
    const canAim = s.aiming && !knife && !s.holstered && !s.interacting && s.reloading <= 0 && this.draw < 0.12;
    if (canAim !== this.wasAiming) this.onFoley?.(canAim ? 'aimIn' : 'aimOut', rig.id);
    this.wasAiming = canAim;
    this.aim = ease(this.aim, canAim ? 1 : 0, 14);
    this.crouch = ease(this.crouch, s.crouching ? 1 : 0, 9);

    // Nur Präzisionsgewehre verdecken den Bildschirm
    const black = canAim && rig.cls === 'sniper' && this.aim > 0.72;
    this.scope?.update(black, s.zoom, reticleOf(this.build), clamp(this.sway.x * 14 + this.side * 2, -1, 1), clamp(-this.sway.y * 14 - this.climb * 3, -1, 1));

    const tan = Math.tan(degToRad(this.camera.fov) / 2) / Math.tan(degToRad(VIEW_FOV) / 2);
    this.depth = lerp(DEPTH, DEPTH_AIM, this.aim);
    this.group.scale.set(tan * this.depth, tan * this.depth, this.depth);
    rig.optic?.setZoom(tan);
    this.rigRoot.visible = !s.holstered && this.work < 0.75 && !black;

    // ── Federn: Rückstoß, Schwanken, Schritte ───────────────────────────────
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) {
      const h = Math.min(left, 0.008);
      this.kickVel += (-420 * this.kick - 30 * this.kickVel) * h;
      this.kick += this.kickVel * h;
      this.climbVel += (-210 * this.climb - 21 * this.climbVel) * h;
      this.climb += this.climbVel * h;
    }
    this.kick = clamp(this.kick, -0.02, 0.09);
    this.climb = clamp(this.climb, -0.05, 0.5);
    this.side = ease(this.side, 0, 9);
    const { x: pitch, y: yaw } = this.camera.rotation;
    if (this.lastYaw !== null) {
      let dy = yaw - this.lastYaw;
      if (dy > Math.PI) dy -= Math.PI * 2;
      if (dy < -Math.PI) dy += Math.PI * 2;
      this.sway.x = clamp(this.sway.x - dy * 0.2, -0.04, 0.04);
      this.sway.y = clamp(this.sway.y + (pitch - this.lastPitch) * 0.2, -0.03, 0.03);
    }
    this.lastYaw = yaw;
    this.lastPitch = pitch;
    this.sway.multiplyScalar(1 - Math.min(1, dt * 9));
    if (s.moveDist > 0.0006) this.walk += Math.min(s.moveDist, 0.2) * 4.8;
    const loose = 1 - this.aim * 0.82;
    const bobX = Math.cos(this.walk * 0.5) * 0.008 * loose;
    const bobY = -Math.abs(Math.sin(this.walk)) * 0.008 * loose + Math.sin(this.time * 1.9) * 0.0022 * loose;

    // ── Grundhaltung: Hüfte ↔ Ziel ──────────────────────────────────────────
    // Fernrohre sitzen dicht vor dem Auge: der Rückstoß darf sie nicht hinter die Bildebene schieben
    const tube = !!rig.optic && rig.optic.id !== 'reflex' && rig.optic.id !== 'holo';
    const eye = rig.optic ? (tube ? 0.075 : 0.145) : gunLong ? Math.max(0.13, 0.205 - rig.aimOffset.z) : 0.25;
    if (rig.bead) {
      // gleiche Größe im Bild, egal wie lang der Lauf ist
      rig.bead.visible = this.aim > 0.85;
      rig.bead.scale.setScalar((eye + rig.aimOffset.z - rig.bead.position.z) * 0.0042);
    }
    const ax = -rig.aimOffset.x;
    const ay = -rig.aimOffset.y;
    const az = -eye - rig.aimOffset.z;
    const [hx, hy, hz] = f.hip;
    const pos = this.rigRoot.position;
    const rot = this.rigRoot.rotation;
    pos.set(lerp(hx - this.crouch * 0.02, ax, this.aim) + bobX + this.sway.x * loose, lerp(hy - this.crouch * 0.01, ay, this.aim) + bobY + this.sway.y * loose, lerp(hz, az, this.aim) + this.kick * lerp(1, tube ? 0.05 : 0.65, this.aim));
    rot.set(
      lerp(0.02, 0, this.aim) + this.climb * (1 - this.aim * 0.55) + this.sway.y * 1.2 * loose,
      lerp(0.05, 0, this.aim) + this.sway.x * 1.3 * loose + this.side * 0.4 * loose,
      lerp(-0.03 + this.crouch * 0.12, 0, this.aim) - this.sway.x * 1.1 * loose + this.side * loose,
    );
    this.gun.position.set(0, 0, 0);
    this.gun.rotation.set(0, 0, 0);

    // ── Bewegliche Teile ────────────────────────────────────────────────────
    const slide = this.rest('slide')!;
    const mag = this.rest('mag')!;
    const hammer = this.rest('hammer');
    const trig = this.rest('trigger');
    const pull = clamp(1 - this.sinceShot / 0.12, 0, 1);
    if (trig) trig.rotation.x = -pull * 0.34;
    if (this.hands.grip.trigger) this.hands.grip.trigger.position.z = pull * 0.006;
    if (hammer) hammer.rotation.x = rig.cls === 'revolver' ? (this.sinceShot < 0.05 ? 0 : hold(this.sinceShot, 0.12, 0.3, 90, 91) * 0.7) : this.sinceShot < 0.03 ? 0 : 0.5;

    const right = rig.hand;
    const left = this.poseHands(s, rig, gunLong, knife);
    if (knife) this.animateKnife(dt);
    else {
      // Verschluss: schnell zurück, etwas langsamer vor; bleibt bei leerer Pistole hinten
      const cycle = f.slide * (this.sinceShot < 0.03 ? this.sinceShot / 0.03 : Math.max(0, 1 - (this.sinceShot - 0.03) / 0.055));
      const empty = rig.cls === 'pistol' && s.ammo === 0 && this.sinceShot > 0.03 && (s.reloading <= 0 || reload < 0.8);
      slide.position.z += empty ? f.slide : cycle;
      if (PUMP.has(rig.id) && s.reloading <= 0) {
        const p = bump(this.sinceShot, 0.2, Math.min(0.78, s.interval));
        slide.position.z += p * 0.095;
        left.position.z += p * 0.095;
        rot.x += p * 0.05;
        rot.z += p * 0.07;
      } else if (BOLT.has(rig.id) && s.reloading <= 0 && s.ammo > 0) this.workBolt(slide, clamp((this.sinceShot - 0.28) / Math.min(0.85, s.interval - 0.35), 0, 1));
      if (rig.cylinder) {
        this.cylinder = ease(this.cylinder, this.cylinderTo, 22);
        const c = this.rest('cylinder')!;
        c.rotation.z = this.cylinder;
      }
      if (s.reloading > 0) this.animateReload(reload, left, slide, mag);
    }

    // ── Ziehen, Betrachten ──────────────────────────────────────────────────
    if (this.draw > 0) {
      // Messer sind schnell oben, das Aufklappen soll man sehen
      const d = knife ? Math.max(0, (this.draw / this.drawTime - 0.6) / 0.4) : this.draw / this.drawTime;
      const k = d * d * (3 - 2 * d);
      pos.y -= k * 0.26;
      pos.z += k * 0.05;
      rot.x -= k * (knife ? 0.5 : 0.9);
      rot.y += k * 0.3;
      rot.z += k * 0.25;
    }
    if (this.inspect > 0 && !knife) {
      const t = 1 - this.inspect / INSPECT;
      const a = hold(t, 0, 0.16, 0.44, 0.58);
      const b = hold(t, 0.46, 0.62, 0.86, 1);
      pos.x -= (a + b) * 0.07;
      pos.y += (a + b) * 0.045;
      rot.y += a * 0.95 - b * 0.75;
      rot.z += a * 0.5 - b * 0.85;
      rot.x += a * 0.15 + b * 0.2;
    }
    if (s.bagCarried) {
      pos.x += 0.02;
      this.hands.wrap.root.visible = this.hands.support.root.visible = false;
    }

    // ── Mündungsfeuer, Laser ────────────────────────────────────────────────
    this.flash = Math.max(0, this.flash - dt);
    this.muzzle.visible = this.flash > 0 && this.rigRoot.visible;
    if (knife) this.rigRoot.quaternion.multiply(KNIFE_HOLD);
    rig.optic?.clear(this.aim > 0.55 && this.rigRoot.visible ? this.camera : null);
    this.gloveMask.rect.value.copy(rig.optic?.mask.rect.value ?? NO_MASK);
    this.gloveMask.round.value = rig.optic?.mask.round.value ?? 1;
    if (rig.laserBeam) rig.laserBeam.visible = this.draw <= 0 && s.reloading <= 0 && this.aim < 0.5 && this.inspect <= 0;
    void right;
  }

  /** Hände an die Griffpunkte setzen; liefert die linke Hand. */
  private poseHands(s: WeaponViewState, rig: WeaponModelRig, long: boolean, knife: boolean): THREE.Group {
    this.pose('knife', knife, new THREE.Vector3(0, rig.hand.y, 0));
    const g = this.pose('grip', !knife, rig.hand);
    g.position.y += 0.006;
    // Griffwinkel: Hand folgt der Neigung
    g.rotation.x = rig.cls === 'pistol' || rig.cls === 'revolver' ? 0.2 : 0.24;
    this.pose('pinch', false);
    const w = this.pose('wrap', !knife && !long, rig.hand);
    w.position.y += 0.004;
    w.rotation.x = g.rotation.x;
    const sup = this.pose('support', long && !knife, rig.support ?? rig.hand);
    if (rig.optic?.id === undefined && s.crouching) sup.position.z += 0;
    return long ? sup : w;
  }

  /** Kammerstängel: hoch, zurück, vor, runter; `t` 0..1. */
  private workBolt(slide: THREE.Group, t: number): void {
    if (t <= 0 || t >= 1) return;
    const turn = hold(t, 0.05, 0.22, 0.74, 0.92);
    const back = hold(t, 0.22, 0.44, 0.5, 0.74);
    // dreht um die Achse des Verschlusses, etwa 48 mm über dem Abzug
    const y = 0.048;
    slide.rotation.z = turn * 0.95;
    slide.position.x += Math.sin(slide.rotation.z) * y;
    slide.position.y += y - Math.cos(slide.rotation.z) * y;
    slide.position.z += back * 0.085;
    const g = this.hands.grip.root;
    const k = hold(t, 0, 0.14, 0.86, 1);
    g.position.x += k * 0.03;
    g.position.y += k * 0.055 + turn * 0.02;
    g.position.z += k * 0.02 + back * 0.085;
    g.rotation.z -= k * 0.5;
    this.rigRoot.rotation.z += k * 0.12;
    this.rigRoot.rotation.x += back * 0.05;
  }

  private idle = 0;
  /** 0 = steht, 1 = rennt; steuert, wie weit die leeren Hände ins Bild kommen. */
  private stride = 0;

  private animateReload(t: number, left: THREE.Group, slide: THREE.Group, mag: THREE.Group): void {
    const rig = this.rig;
    const { position: pos, rotation: rot } = this.rigRoot;
    const pinch = this.hands.pinch.root;
    const tilt = hold(t, 0, 0.12, 0.84, 1);
    /** Linke Hand an einen Punkt der Waffe führen. */
    const reach = (p: THREE.Vector3, k: number, dx = 0, dy = 0, dz = 0) => {
      left.visible = false;
      pinch.visible = true;
      pinch.position.set(lerp(left.position.x, p.x + dx, k), lerp(left.position.y, p.y + dy, k), lerp(left.position.z, p.z + dz, k));
    };
    const magAt = (rig.hotspots.magazine ?? rig.hand).clone();

    if (rig.cls === 'revolver') {
      const c = rig.cylinder!;
      const open = hold(t, 0.1, 0.2, 0.8, 0.88);
      c.position.x -= open * 0.036;
      c.position.y -= open * 0.012;
      c.rotation.z = this.cylinder + t * 5;
      const dump = bump(t, 0.2, 0.44);
      rot.x += tilt * 0.15 + dump * 0.95;
      rot.z += tilt * 0.45;
      pos.y += tilt * 0.03 + dump * 0.04;
      reach(c.position, smoothstep(t, 0.04, 0.16) * (1 - smoothstep(t, 0.86, 1)), -0.02, -0.02 - bump(t, 0.44, 0.66) * 0.16, 0.06 + bump(t, 0.6, 0.74) * 0.02);
      return;
    }
    if (TUBE.has(rig.id)) {
      const n = 5;
      const inT = clamp((t - 0.08) / 0.72, 0, 1);
      const phase = (inT * n) % 1;
      rot.z -= tilt * 0.7;
      rot.x += tilt * 0.26;
      rot.y += tilt * 0.2;
      pos.y += tilt * 0.08;
      pos.x -= tilt * 0.04;
      pos.z -= tilt * 0.05;
      const push = inT > 0 && inT < 1 ? smoothstep(phase, 0.35, 0.8) : 0;
      if (t < 0.84) reach(new THREE.Vector3(0, 0, -0.05), smoothstep(t, 0, 0.1), -0.012, -0.07 + push * 0.045, 0.05 - push * 0.05);
      pos.z += bump(phase, 0.62, 0.95) * 0.006;
      const rack = bump(t, 0.85, 0.99);
      slide.position.z += rack * 0.095;
      left.position.z += rack * 0.095;
      return;
    }
    // Leeres Magazin fällt frei heraus, die Hand holt das neue von unten, setzt es an und schlägt es ein
    const fall = clamp((t - 0.13) / 0.17, 0, 1);
    const fresh = t > 0.33;
    const rise = 1 - glide(t, 0.34, 0.6);
    const out = fresh ? rise * 0.3 + (1 - smoothstep(t, 0.58, 0.64)) * 0.022 : fall * fall * 0.55;
    mag.visible = fresh || fall < 1;
    mag.position.addScaledVector(rig.magDir, out);
    mag.position.x -= fresh ? rise * 0.09 : 0;
    mag.position.z += fresh ? rise * 0.05 : fall * 0.03;
    mag.rotation.x += fresh ? rise * 0.7 : fall * fall * 0.9;
    mag.rotation.z += fresh ? -rise * 0.5 : fall * 0.3;
    // Schacht nach innen drehen, damit man den Magazinwechsel sieht
    const short = rig.cls === 'pistol' || rig.cls === 'machinePistol';
    rot.z -= tilt * (rig.id === 'p90' ? -0.25 : short ? 0.5 : 0.62);
    rot.x += tilt * (short ? 0.42 : 0.3);
    rot.y += tilt * 0.22;
    pos.y += tilt * (short ? 0.15 : 0.075);
    pos.x -= tilt * (short ? 0.065 : 0.045);
    pos.z -= tilt * (short ? 0 : 0.05);
    // Ruck, wenn das Magazin einrastet
    const click = bump(t, 0.59, 0.69);
    pos.y += click * 0.02;
    rot.x += click * 0.05;
    const grab = glide(t, 0.03, 0.26) * (1 - glide(t, 0.66, 0.8));
    if (grab > 0.02) {
      const hand = magAt.addScaledVector(rig.magDir, (fresh ? out : 0.32) + (rig.cls === 'pistol' ? 0.03 : -0.012));
      reach(hand, grab, fresh ? -rise * 0.09 : -0.09, 0, fresh ? rise * 0.05 + 0.004 : 0.05);
    }
    // Verschluss: Pistole Schlitten vor, sonst Spannhebel
    if (rig.cls === 'pistol') {
      // Daumen löst den Fanghebel: der Schlitten schnellt vor, die Waffe nickt nach
      if (t > 0.72) slide.position.z = Math.max(slide.position.z, (slide.userData.rest as THREE.Vector3).z + 0.034 * (1 - smoothstep(t, 0.83, 0.85)));
      const snap = bump(t, 0.82, 0.94);
      pos.z -= snap * 0.012;
      rot.x -= snap * 0.07;
    } else {
      const rack = bump(t, 0.8, 0.92);
      if (BOLT.has(rig.id)) this.workBolt(slide, clamp((t - 0.72) / 0.26, 0, 1));
      else {
        slide.position.z += rack * 0.055;
        const k = hold(t, 0.72, 0.8, 0.88, 0.96);
        if (k > 0) reach(new THREE.Vector3(-0.055, -0.015, rig.eject.z + 0.02), k, 0, 0, rack * 0.055);
        rot.z += k * 0.18;
        rot.y -= k * 0.12;
      }
    }
  }

  // ── Messer ────────────────────────────────────────────────────────────────

  private animateKnife(dt: number): void {
    const rig = this.rig;
    const { position: pos, rotation: rot } = this.rigRoot;
    pos.y += Math.sin(this.time * 1.4) * 0.003;
    const drawn = this.draw > 0 ? 1 - this.draw / this.drawTime : 1;
    const look = this.inspect > 0 ? 1 - this.inspect / INSPECT : -1;
    if (look >= 0) {
      const k = hold(look, 0, 0.14, 0.84, 1);
      pos.x -= k * 0.075;
      pos.y += k * 0.05;
      rot.y += k * 0.55;
      rot.z += k * Math.sin(look * Math.PI * 2) * 0.35;
    }
    if (rig.id === 'butterfly') {
      // Ein einziger durchgehender Schwung ohne Halt: die Klinge kreist um die gehaltene Hälfte, die freie Hälfte läuft ihr nach
      const whirl = (t: number, turns: number, from = 0) => {
        const a = from + (Math.PI * 2 * turns - from) * glide(t, 0, 0.9);
        const b = from * (1 - glide(t, 0.1, 1)) + Math.PI * 2 * Math.round(turns / 2) * glide(t, 0.1, 1);
        this.butterfly(a, b);
        rot.z += Math.sin(t * Math.PI) * 0.16;
        pos.y += Math.sin(t * Math.PI) * 0.018;
      };
      const still = this.swing <= 0 && this.draw <= 0 && look < 0;
      this.idle = still ? this.idle + dt : 0;
      const auto = this.idle - 2.4;
      if (this.draw > 0) whirl(drawn, 2, Math.PI);
      else if (look >= 0) whirl(look, 7);
      else if (auto > 0) {
        // wirbelt in der Ruhe von selbst, mal ein, mal drei Umdrehungen
        const long = Math.floor(auto / 3.4) % 2 === 1;
        const t = (auto % 3.4) / (long ? 1.15 : 0.6);
        if (t < 1) whirl(t, long ? 4 : 2);
        else this.butterfly(0, 0);
      } else this.butterfly(0, 0);
    } else if (rig.id === 'springer') {
      // Knopf: Klinge schnappt in wenigen Hundertsteln heraus und federt nach
      const t = this.draw > 0 ? drawn : look >= 0 ? (look < 0.42 ? 1 - smoothstep(look, 0.2, 0.34) : clamp((look - 0.62) * 6, 0, 1)) : 1;
      const open = this.draw > 0 ? clamp((t - 0.62) / 0.1, 0, 1) : t;
      const b = this.rest('blade')!;
      if (WEB) b.position.z += (1 - open) * 0.09;
      else b.rotation.x = Math.PI * (1 - open) + (this.draw > 0 && t > 0.72 ? Math.sin((t - 0.72) * 70) * Math.exp(-(t - 0.72) * 22) * 0.12 : 0);
      if (this.draw > 0) rot.z += bump(t, 0.6, 0.8) * 0.12;
    } else if (rig.id === 'karambit') {
      // Kreist um den Ring am Finger
      const turns = this.draw > 0 ? (1 - smoothstep(drawn, 0.2, 0.95)) * Math.PI * 2 : look >= 0 ? smoothstep(look, 0.18, 0.72) * Math.PI * 4 : 0;
      this.spinAround(0.1, -0.036, turns);
    } else if (look >= 0) this.spinAround(0.06, 0, bump(look, 0.3, 0.7) * 0.6);

    if (this.swing > 0) {
      const t = 1 - this.swing / SWING;
      const wind = bump(t, 0, 0.36);
      const cut = smoothstep(t, 0.16, 0.46);
      const back = 1 - smoothstep(t, 0.5, 1);
      const k = cut * back;
      if (this.swingKind === 2) {
        pos.x -= k * 0.1;
        pos.y += k * 0.05;
        pos.z += wind * 0.06 - k * 0.27;
        rot.x -= k * 0.5;
        rot.y -= k * 0.7;
      } else {
        const d = this.swingKind === 0 ? 1 : -1;
        pos.x += d * wind * 0.05 - (d > 0 ? k * 0.3 : k * 0.05 - bump(t, 0.05, 0.5) * -0.16);
        pos.y += k * 0.06 + (d < 0 ? bump(t, 0, 0.5) * 0.05 : 0);
        pos.z -= k * 0.15;
        rot.y += d * (-wind * 0.5 + k * 1.05);
        rot.x += k * 0.12;
        rot.z += d * k * 0.75;
      }
    }
  }

  /** `a` = Winkel der gehaltenen Griffhälfte zur Klinge, `b` = der freien Hälfte. */
  private butterfly(a: number, b: number): void {
    const A = this.rest('handleA');
    const B = this.rest('handleB');
    if (!A || !B) return;
    A.rotation.x = -a;
    B.rotation.x = b;
    // Hand hält Hälfte A: der Rest dreht sich um ihren Bolzen
    this.turnGun(A.position, a);
    // andersherum gehalten: Schneide zeigt zur anderen Seite, der Schwung läuft nach außen
    const roll = new THREE.Quaternion().setFromAxisAngle(Z_AXIS, Math.PI);
    this.gun.quaternion.premultiply(roll);
    this.gun.position.applyQuaternion(roll);
  }

  private spinAround(z: number, y: number, angle: number): void {
    this.turnGun(new THREE.Vector3(0, y, z), angle);
  }

  private turnGun(pivot: THREE.Vector3, angle: number): void {
    this.gun.rotation.x = angle;
    this.gun.position.copy(pivot).sub(pivot.clone().applyAxisAngle(X_AXIS, angle));
  }

  dispose(): void {
    this.scope?.dispose();
    for (const r of this.cache.values()) r.dispose();
    this.cache.clear();
    this.group.removeFromParent();
    this.glove.dispose();
  }
}

