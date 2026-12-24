import { padContext, type PadContext } from '../input/gamepad';
import { inPlay, inputDevice, padPlaying, playWithPad, releasePointer, stick } from '../input/pointer';
import { loadShots } from '../audio/shotSamples';
import * as THREE from 'three';
import { heistAudio, type SoundWorld } from '../audio/sound';
import { PlayerState, spreadDir } from '../core/combat';
import type { HeistEvent } from '../core/heist';
import { Rng } from '../core/math';
import { DEFAULT_AIM_FACTOR, resolveWeapon, weaponById, type WeaponBuild } from '../core/weapons';
import { RANGE_FLOOR, type RangeScene } from '../render/weapons/range';
import { shotPower, ViewRecoil } from '../render/weapons/recoil';
import { FirstPersonWeapon } from '../render/weapons/view';
import { getUserSettings } from './settings';

const EYE = 1.62;
const WALK = 2.6;

/** Waffe ausprobieren: steht im Schießstand, schießt mit denselben Kampfwerten wie im Einsatz. Endet mit Esc. */
export class WeaponTrial {
  readonly camera: THREE.PerspectiveCamera;
  private readonly view: FirstPersonWeapon;
  private readonly state: PlayerState;
  private readonly hud: HTMLElement;
  private readonly rng = new Rng(20261222);
  private readonly keys = new Set<string>();
  private readonly settings = getUserSettings();
  private yaw = 0;
  private pitch = -0.02;
  private readonly recoil = new ViewRecoil();
  private firing = false;
  private aiming = false;
  private shots = 0;
  private hits = 0;
  private last = '';
  private lastFor = 0;
  private drag = false;
  private done = false;
  private readonly off: (() => void)[] = [];

  constructor(private readonly range: RangeScene, private readonly canvas: HTMLCanvasElement, private readonly build: WeaponBuild, private readonly onExit: () => void) {
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, 16 / 9, 0.05, 80);
    this.camera.rotation.order = 'YXZ';
    this.state = new PlayerState(resolveWeapon(build), 1);
    this.camera.position.set(this.state.weapon.melee ? -3.3 : 0, EYE, this.state.weapon.melee ? -0.3 : 0.4);
    range.scene.add(this.camera);
    range.reset();
    void loadShots([build.id]);
    this.view = new FirstPersonWeapon(this.camera);
    this.view.setBuild(build);
    this.view.onFoley = (k, id) => heistAudio.weaponFoley(k, id);
    this.hud = document.createElement('div');
    this.hud.className = 'arm-trial';
    this.hud.innerHTML = `<div class="tr-cross"></div><div class="tr-last"></div>
      <div class="tr-box"><strong></strong><b class="tr-ammo"></b><span class="tr-rate"></span></div>
      <div class="tr-keys">${this.keysText()}</div>`;
    this.hud.querySelector('strong')!.textContent = weaponById(build.id)!.name;
    document.body.appendChild(this.hud);
    this.listen();
    this.sound([{ type: 'weaponSwitched', operative: 0, index: 0 }]);
    if (inputDevice() === 'pad') {
      this.padBefore = { ...padContext };
      Object.assign(padContext, { place: 'mission', canUse: () => false });
      playWithPad();
    } else void Promise.resolve(canvas.requestPointerLock?.()).catch(() => undefined);
  }

  /** Belegung des Controllers vor dem Schießstand. */
  private padBefore: PadContext | null = null;

  private keysText(): string {
    const pad = inputDevice() === 'pad';
    const k = (keys: string, onPad: string): string => `<b>${pad ? onPad : keys}</b>`;
    return `${k('Linksklick', 'RT')} ${this.state.weapon.melee ? 'zuschlagen' : `schießen  ${k('Rechtsklick', 'LT')} zielen  ${k('R', 'X')} nachladen`}  ${k('I', 'R3')} betrachten  ${k('Esc', 'Menü')} zurück zur Werkstatt`;
  }

  private on<K extends keyof WindowEventMap>(t: Window | Document | HTMLElement, type: K | 'pointerlockchange', fn: (e: WindowEventMap[K]) => void): void {
    t.addEventListener(type, fn as EventListener, true);
    this.off.push(() => t.removeEventListener(type, fn as EventListener, true));
  }

  private listen(): void {
    let locked = false;
    this.on(document, 'pointerlockchange', () => {
      if (inPlay()) locked = true;
      else if (locked) this.exit();
    });
    this.on(window, 'keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Escape') return this.exit();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyI' || (e.code === 'KeyV' && padPlaying())) this.view.triggerInspect();
      if (e.code === 'KeyR') {
        if (this.state.weapon.melee) this.view.triggerInspect();
        else this.reload();
      }
    });
    this.on(window, 'keyup', (e) => void this.keys.delete(e.code));
    this.on(window, 'mousedown', (e) => {
      if (e.target !== this.canvas && !inPlay()) return;
      if (e.button === 0) this.firing = true;
      if (e.button === 2) this.aiming = true;
      this.drag = !inPlay();
    });
    this.on(window, 'mouseup', (e) => {
      if (e.button === 0) this.firing = false;
      if (e.button === 2) this.aiming = false;
      this.drag = false;
    });
    this.on(this.canvas, 'contextmenu', (e) => e.preventDefault());
    this.on(window, 'mousemove', (e) => {
      if (!this.drag && !inPlay()) return;
      const sens = 0.0022 * this.settings.mouseSensitivity * (this.camera.fov / this.settings.fov);
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens * (this.settings.invertY ? -1 : 1), -1.3, 1.3);
    });
  }

  /** Derselbe Klang wie im Einsatz: der Tonteil braucht dazu nur die Waffe in der Hand. */
  private sound(events: HeistEvent[]): void {
    const world: { [K in keyof SoundWorld]: unknown } = {
      viewIndex: 0, player: this.state, carried: null,
      operatives: [{ index: 0, pos: this.camera.position, yaw: this.yaw, state: this.state }],
      police: { active: false, units: [] },
      // Vier Wände um den Schießstand: der Schuss hallt wie in einem Innenraum
      mission: { id: 'waffentest', blocks: [] },
    };
    heistAudio.processEvents(events, world as SoundWorld);
  }

  private reload(): void {
    this.state.reserve = this.state.magazine;
    // Auch mit vollem Magazin: hier will man das Nachladen ansehen
    this.state.ammo = Math.min(this.state.ammo, this.state.magazine - 1);
    if (this.state.startReload()) this.sound([{ type: 'reload', done: false }]);
  }

  /** Für Browser-Tests. */
  input(o: { fire?: boolean; aim?: boolean; yaw?: number; pitch?: number }): void {
    this.firing = o.fire ?? this.firing;
    this.aiming = o.aim ?? this.aiming;
    this.yaw = o.yaw ?? this.yaw;
    this.pitch = o.pitch ?? this.pitch;
  }

  private note(text: string): void {
    this.last = text;
    this.lastFor = 1.8;
  }

  private shoot(moving: boolean): void {
    const s = this.state;
    const w = s.weapon;
    const eye = this.camera.position;
    const look = this.camera.getWorldDirection(new THREE.Vector3());
    this.shots++;
    if (w.melee) {
      this.view.triggerSwing();
      const t = this.range.reach(eye, look, w.range, w.melee.arc);
      this.sound([{ type: 'melee', operative: 0, weapon: w.id, from: eye, to: eye, hit: t ? 'guard' : null }]);
      if (!t) return;
      t.wobble = 1;
      this.hits++;
      this.note(`Getroffen: ${Math.round(w.damage)} Schaden`);
      return;
    }
    this.view.triggerShot();
    this.recoil.shoot(this.build, s.aiming);
    this.view.getWorldMuzzlePos(this.muzzle);
    this.range.vfx.recordShotVisual({
      shooterKey: 'test', muzzlePos: { ...this.muzzle }, from: eye, to: eye.clone().addScaledVector(look, 20), dir: look, weaponClass: this.view.weapon.cls,
      suppressed: this.build.attachments.muzzle === 'suppressor', firstInStep: true, spawnTracer: false, withSmokeAndSparks: true, isLocal: true, power: shotPower(this.build.id),
    });
    if (this.view.weapon.cls !== 'revolver' && !(s.aiming && (w.zoom ?? 1) >= 2)) {
      this.view.getWorldEjectPos(this.eject);
      this.range.vfx.spawnCasing(this.eject, Math.cos(this.yaw), -Math.sin(this.yaw));
    }
    const m = w.mutation;
    const aim = s.aiming ? (w.aimFactor ?? DEFAULT_AIM_FACTOR) : 1;
    const spread = w.spread * aim * (moving ? 2 : 1);
    const rays = (w.pellets ?? 1) * (m?.kind === 'multishot' ? m.shots : 1);
    this.sound([{ type: 'shot', by: 'player', from: eye, to: eye, hit: null, operative: 0, weapon: w.id, mutation: m?.kind }]);
    let damage = 0;
    let far = 0;
    let ring: number | null = null;
    for (let i = 0; i < rays; i++) {
      const fan = m?.kind === 'multishot' && i >= (w.pellets ?? 1) ? Math.max(spread, 0.03) : spread;
      const hit = this.range.cast(eye, spreadDir(look, fan, this.rng), w.range);
      if (!hit) continue;
      const paper = hit.target?.kind === 'paper';
      this.range.vfx.spawnImpact(hit.point, hit.normal, hit.target?.kind === 'steel' ? 'metal' : hit.target ? 'wood' : 'concrete', true, !hit.target);
      if (m?.kind === 'explosive') this.range.vfx.spawnExplosion(hit.point, m.radius);
      if (!hit.target) continue;
      const r = this.range.strike(hit, w.damage);
      if (paper) ring = Math.max(ring ?? 0, r ?? 0);
      damage += w.damage;
      far = Math.abs(hit.target.z - 0.4);
    }
    if (damage > 0) {
      this.hits++;
      this.note(`${ring !== null ? `Ring ${ring}, ` : ''}${Math.round(damage)} Schaden auf ${Math.round(far)} m`);
      if (m?.kind === 'refund') s.ammo = Math.min(w.magazine, s.ammo + m.rounds);
    }
  }

  private readonly muzzle = new THREE.Vector3();
  private readonly eject = new THREE.Vector3();

  update(dt: number): void {
    const s = this.state;
    const w = s.weapon;
    if (s.tick(dt)) this.sound([{ type: 'reload', done: true }]);
    s.aiming = this.aiming && !w.melee;
    const f = Number(this.keys.has('KeyW')) - Number(this.keys.has('KeyS')) + stick.y;
    const r = Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA')) + stick.x;
    const n = Math.max(1, Math.hypot(f, r));
    const p = this.camera.position;
    const [px, pz] = [p.x, p.z];
    const step = (WALK * dt * (s.aiming ? 0.6 : 1)) / n;
    p.x = THREE.MathUtils.clamp(p.x + (r * Math.cos(this.yaw) - f * Math.sin(this.yaw)) * step, -RANGE_FLOOR.x, RANGE_FLOOR.x);
    p.z = THREE.MathUtils.clamp(p.z + (-r * Math.sin(this.yaw) - f * Math.cos(this.yaw)) * step, RANGE_FLOOR.far, RANGE_FLOOR.near);
    const moved = Math.hypot(p.x - px, p.z - pz);

    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.camera.updateMatrixWorld();
    const pulled = this.firing && !(w.semi && s.triggerHeld);
    s.triggerHeld = this.firing;
    if (pulled) {
      if (s.ammo <= 0 && s.reloading === 0) {
        this.sound([{ type: 'dryFire' }]);
        this.reload();
      }
      else if (s.tryFire()) this.shoot(moved > 0.0005);
      else if (s.cooldown > 0) s.triggerHeld = false;
    }
    this.recoil.update(dt);
    this.recoil.apply(this.camera);
    const zoom = w.zoom ?? 1.15;
    const fov = s.aiming ? this.settings.fov / zoom : this.settings.fov;
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 14);
    this.camera.updateProjectionMatrix();
    this.view.update(dt, {
      moveDist: moved, ammo: s.ammo, magazine: s.magazine, reloading: s.reloading, reloadTime: w.reloadTime, interval: w.interval,
      bagCarried: false, holstered: false, crouching: false, interacting: false, aiming: s.aiming, zoom,
    });
    this.range.update(dt);

    this.lastFor -= dt;
    const set = (sel: string, text: string) => {
      const el = this.hud.querySelector<HTMLElement>(sel)!;
      if (el.textContent !== text) el.textContent = text;
    };
    set('.tr-last', this.lastFor > 0 ? this.last : '');
    set('.tr-ammo', w.melee ? '' : s.reloading > 0 ? 'Lädt nach' : `${s.ammo} / ${s.magazine}`);
    set('.tr-rate', this.shots ? `${this.hits} von ${this.shots} getroffen` : '');
    this.hud.querySelector<HTMLElement>('.tr-cross')!.style.display = s.aiming ? 'none' : '';
  }

  exit(): void {
    if (this.done) return;
    this.done = true;
    for (const f of this.off) f();
    // Anzeige zuerst: auch wenn beim Abbau etwas schiefgeht, bleibt keine Leiste stehen
    this.hud.remove();
    this.keys.clear();
    this.firing = this.aiming = this.drag = false;
    releasePointer();
    if (this.padBefore) Object.assign(padContext, this.padBefore);
    this.view.dispose();
    this.camera.removeFromParent();
    this.onExit();
  }
}
