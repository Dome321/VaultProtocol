import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { PlayerFrameInput } from '../core/heist';
import type { CrewCommand } from '../core/crew';
import type { Stance } from '../core/perception';
import type { Vec3 } from '../core/math';
import type { Physics } from './physics';
import { inputDevice, padPlaying, playWithPad, releasePointer, stick } from '../input/pointer';

const HALF_HEIGHT = 0.5;
const RADIUS = 0.35;
/** Abstand Kapselmitte → Füße */
const FOOT_OFFSET = HALF_HEIGHT + RADIUS;

const SPEED: Record<Stance, number> = { crouch: 1.7, stand: 3.3, sprint: 5.6 };
const EYE: Record<'crouch' | 'stand', number> = { crouch: 1.0, stand: 1.62 };
const GRAVITY = 21;
const JUMP = 6.35;
const GROUND_ACCEL = 28;
const GROUND_DECEL = 24;
const AIR_ACCEL = 7.5;
const COYOTE_TIME = 0.11;
const JUMP_BUFFER = 0.12;
const MOUSE_SENS = 0.0022;

/** First-Person-Steuerung: WASD, Shift, C (Ducken umschalten), Space, F halten, Maus. */
/** Ausrüstung, die man in die Hand nehmen kann: Münze zum Ablenken, Störsender gegen Kameras. */
export type Gadget = 'coin' | 'jammer';

export class PlayerController {
  yaw = 0;
  pitch = 0;
  /** Faktor auf MOUSE_SENS (Einstellungen). */
  sensitivity = 1;
  /** Kamerabewegung beim Laufen und Landen: 0 = ruhig, 1 = voll. */
  shake = 1;
  /** Y-Achse invertieren (Einstellungen). */
  invertY = false;
  crouching = false;
  private wantStand = false;
  private vx = 0;
  private vz = 0;
  private vy = 0;
  private grounded = false;
  private wasGrounded = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private bobPhase = 0;
  private bobAmount = 0;
  private landingDip = 0;
  private landingVel = 0;
  private cameraRoll = 0;
  private eyeHeight = EYE.stand;
  private readonly keys = new Set<string>();
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly collider: RAPIER.Collider;
  private readonly physics: Physics;
  private movingNow = false;
  /** Für automatisierte Browser-Tests (?test): Eingaben ohne Pointer-Lock zulassen. */
  forceActive = false;
  /** Vom Core gesetzt: Gewichts-Malus der Beutetasche (1 = keiner). */
  speedMultiplier = 1;
  /** Von einem Türblatt beiseitegeschoben werden; Wände halten weiter stand. */
  nudge(dx: number, dz: number): void {
    this.controller.computeColliderMovement(this.collider, { x: dx, y: 0, z: dz });
    const m = this.controller.computedMovement();
    const t = this.collider.translation();
    this.collider.setTranslation({ x: t.x + m.x, y: t.y, z: t.z + m.z });
  }

  /** Käme ein geschobener Wagen an diese Stelle mit? Sonst bleibt man stehen oder rutscht an der Wand entlang. */
  canStand: ((x: number, z: number) => boolean) | null = null;
  /** Vom Core gesetzt: Sprint mit schwerer Tasche verboten. */
  sprintAllowed = true;
  private dropPressed = false;
  /** Nächster Befehl an den Komplizen (aus Befehlsrad/HUD oder Tasten), einmalig verbraucht. */
  private pendingCrew: CrewCommand | null = null;
  /** Tasten-Flanken (F, R, Q), je einmal an die Logik gemeldet. */
  private readonly edges = new Set<string>();
  private mouseDown = false;
  private aimDown = false;
  /** Gewünschter Waffenplatz (Tasten 1/2) oder 'next' (Mausrad), einmalig verbraucht. */
  private pendingWeapon: number | 'next' | 'prev' | 'hand' | null = null;
  /** Sichtfeld aus den Einstellungen; Zielen verkleinert es um `zoom`. */
  baseFov = 75;
  /** Vergrößerung der aktuellen Waffe beim Zielen (vom Core gesetzt). */
  zoom = 1;

  constructor(
    physics: Physics,
    start: Vec3,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly dom: HTMLElement,
  ) {
    this.physics = physics;
    this.collider = physics.createPlayer({ x: start.x, y: start.y + 0.1, z: start.z }, HALF_HEIGHT, RADIUS);
    this.controller = physics.world.createCharacterController(0.02);
    this.controller.setSlideEnabled(true);
    this.controller.enableAutostep(0.35, 0.2, false);
    this.controller.enableSnapToGround(0.32);
    this.controller.setMaxSlopeClimbAngle((45 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((32 * Math.PI) / 180);

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyC' && !e.repeat) {
        if (this.crouching) {
          if (this.physics.hasHeadroom(this.feet())) {
            this.crouching = false;
            this.wantStand = false;
          } else {
            this.wantStand = true;
          }
        } else {
          this.crouching = true;
          this.wantStand = false;
        }
      }
      if (e.code === 'Space' && !e.repeat && this.locked) this.jumpBufferTimer = JUMP_BUFFER;
      if (e.code === 'KeyG' && !e.repeat && this.locked) this.dropPressed = true;
      if ((e.code === 'KeyF' || e.code === 'KeyR' || e.code === 'KeyQ' || e.code === 'KeyT' || e.code === 'KeyH' || e.code === 'KeyI') && !e.repeat && this.locked) this.edges.add(e.code);
      // Im Befehlsrad (V gehalten) wählen die Ziffern Befehle, keine Waffen
      if (/^Digit[1-9]$/.test(e.code) && !e.repeat && this.locked && !this.keys.has('KeyV')) this.pickSlot(Number(e.code.slice(5)));
      if (e.code === 'KeyE' && !e.repeat && this.locked) this.pickSlot(this.weaponCount + 2);
      if (e.code === 'KeyQ') this.gadget = null; // Drohen zieht die Waffe
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    document.addEventListener('pointerlockchange', () => {
      if (!this.pointerLocked) {
        this.unlockedAt = performance.now();
        this.mouseDown = false;
        this.aimDown = false;
        return;
      }
      this.lockedOnce = true;
      this.onLockWait?.(null);
      // Doch noch gelungen: der Notbetrieb ohne Maussperre ist vorbei
      if (this.lockFallback) {
        this.lockFallback = false;
        this.forceActive = false;
      }
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
      this.aimDown = false;
    });
    this.dom.addEventListener('mousedown', (e) => {
      if (e.button === 0 && this.gadget && this.locked) this.edges.add(this.gadget === 'coin' ? 'KeyT' : 'KeyH');
      else if (e.button === 0 && (this.pointerLocked || this.lockFallback)) this.mouseDown = true;
      if (e.button === 2 && this.locked) this.aimDown = true;
    });
    this.dom.addEventListener('contextmenu', (e) => e.preventDefault());
    this.dom.addEventListener('wheel', (e) => {
      if (!this.locked) return;
      this.gadget = null;
      this.pendingWeapon = e.deltaY < 0 ? 'prev' : 'next';
    }, { passive: true });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.aimDown = false;
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      // Durchs Zielfernrohr dreht die Maus entsprechend langsamer
      const sens = MOUSE_SENS * this.sensitivity * (this.camera.fov / this.baseFov);
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens * (this.invertY ? -1 : 1), -1.45, 1.45);
    });
  }

  get locked(): boolean {
    return this.forceActive || this.pointerLocked;
  }

  /** Echte Maussperre (unabhängig von `forceActive`) – nötig für 360°-Maussteuerung auch im ?test-Modus. */
  get pointerLocked(): boolean {
    return document.pointerLockElement === this.dom || padPlaying();
  }

  /** Pointer-Lock wurde verweigert: Spiel läuft trotzdem (Maus dreht nur bei Bewegung über dem Fenster). */
  lockFallback = false;
  /** Wird aufgerufen, wenn auf den Ausweichmodus umgeschaltet wird (main.ts schließt dann das Briefing). */
  onLockFallback: (() => void) | null = null;

  /** Zeitpunkt, zu dem die Maus zuletzt freigegeben wurde. */
  private unlockedAt = -Infinity;

  /** Auf dieser Seite schon einmal gelungen: dann ist ein Fehlschlag nur vorübergehend. */
  private lockedOnce = false;
  private lockTimer: ReturnType<typeof setTimeout> | undefined;
  /** 'soon': der Browser gibt die Maus gleich wieder her. 'click': er will erst einen Klick (nach Esc). null: erledigt. */
  onLockWait: ((state: 'soon' | 'click' | null) => void) | null = null;

  /** Pause mit der Taste P: Maus freigeben, auch wenn ohne Maussperre gespielt wird. */
  pause(): void {
    if (this.lockFallback) {
      this.lockFallback = this.forceActive = false;
      document.dispatchEvent(new Event('pointerlockchange'));
    } else releasePointer();
  }

  /** Doch nicht weiterspielen: eine wartende Anfrage verwerfen. */
  cancelLock(): void {
    clearTimeout(this.lockTimer);
    this.onLockWait?.(null);
  }

  requestLock(): void {
    clearTimeout(this.lockTimer);
    if (this.pointerLocked) return;
    if (inputDevice() === 'pad') {
      this.onLockWait?.(null);
      return playWithPad();
    }
    // Nach Esc sperren Browser die Maus rund 1,3 s lang nicht wieder
    const wait = 1350 - (performance.now() - this.unlockedAt);
    if (wait > 0) {
      this.onLockWait?.('soon');
      this.lockTimer = setTimeout(() => this.requestLock(), wait);
      return;
    }
    let settled = false;
    const failed = (err?: unknown): void => {
      if (settled || this.pointerLocked) return;
      settled = true;
      document.removeEventListener('pointerlockerror', failed);
      // Esc selbst gilt im Browser nicht als Bestätigung, ein Klick schon. Nur wenn auch ein echter Klick
      // nie hilft (eingebettete Browser), läuft das Spiel ohne Maussperre weiter.
      if (this.lockedOnce || navigator.userActivation?.isActive === false) {
        if (!this.lockFallback) this.onLockWait?.('click');
        return;
      }
      if (this.lockFallback) return;
      console.warn('Pointer-Lock nicht verfügbar – spiele ohne Maussperre weiter.', err);
      this.lockFallback = true;
      this.forceActive = true;
      this.onLockFallback?.();
    };
    document.addEventListener('pointerlockerror', failed, { once: true });
    try {
      Promise.resolve(this.dom.requestPointerLock()).then(() => {
        settled = true;
        document.removeEventListener('pointerlockerror', failed);
      }, failed);
    } catch (err) {
      failed(err);
    }
  }

  /** Zielt der Spieler (rechte Maustaste)? */
  get aiming(): boolean {
    return this.locked && (this.aimDown || this.keys.has('__aim'));
  }

  stance(): Stance {
    if (this.crouching) return 'crouch';
    if (this.keys.has('ShiftLeft') && this.movingNow && this.sprintAllowed && !this.aiming) return 'sprint';
    return 'stand';
  }

  update(dt: number): void {
    const active = this.locked;
    let fwd = (active && this.keys.has('KeyW') ? 1 : 0) - (active && this.keys.has('KeyS') ? 1 : 0);
    let side = (active && this.keys.has('KeyD') ? 1 : 0) - (active && this.keys.has('KeyA') ? 1 : 0);
    if (active && !fwd && !side) [fwd, side] = [stick.y, stick.x];
    /** Mit dem Stick geht es auch langsamer. */
    const push = Math.min(1, Math.hypot(fwd, side)) || 1;
    this.movingNow = fwd !== 0 || side !== 0;

    // Verzögertes Aufstehen, sobald über dem Spieler wieder Kopffreiheit herrscht
    if (this.crouching && this.wantStand && this.physics.hasHeadroom(this.feet())) {
      this.crouching = false;
      this.wantStand = false;
    }

    // Sprinten im Ducken hebt das Ducken auf (wenn Kopffreiheit vorhanden)
    if (this.crouching && this.keys.has('ShiftLeft') && this.movingNow && this.sprintAllowed) {
      if (this.physics.hasHeadroom(this.feet())) {
        this.crouching = false;
        this.wantStand = false;
      }
    }

    const stance = this.stance();
    const speed = SPEED[stance] * this.speedMultiplier * push;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // Kamera schaut bei yaw = 0 nach -Z
    let targetX = -sin * fwd + cos * side;
    let targetZ = -cos * fwd - sin * side;
    const len = Math.hypot(targetX, targetZ);
    if (len > 0) {
      targetX = (targetX / len) * speed;
      targetZ = (targetZ / len) * speed;
    }

    // Realistische Boden-/Luft-Trägheit statt starrer Sofort-Geschwindigkeit
    if (dt > 0) {
      const rate = this.grounded ? (len > 0 ? GROUND_ACCEL : GROUND_DECEL) : len > 0 ? AIR_ACCEL : 1.5;
      const blend = Math.min(1, dt * rate);
      this.vx += (targetX - this.vx) * blend;
      this.vz += (targetZ - this.vz) * blend;
      if (len === 0 && Math.hypot(this.vx, this.vz) < 0.02) {
        this.vx = 0;
        this.vz = 0;
      }
    } else {
      this.vx = targetX;
      this.vz = targetZ;
    }

    // Coyote-Time & Jump-Buffer für griffiges, präzises Sprunggefühl
    this.coyoteTimer = this.grounded ? COYOTE_TIME : Math.max(0, this.coyoteTimer - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.vy = JUMP;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    const prevVy = this.vy;
    this.vy -= GRAVITY * dt;
    if (this.grounded && this.vy < 0) this.vy = -1.1;

    this.controller.computeColliderMovement(this.collider, { x: this.vx * dt, y: this.vy * dt, z: this.vz * dt });
    const m = { ...this.controller.computedMovement() };
    const t = this.collider.translation();
    if (this.canStand && (m.x || m.z) && !this.canStand(t.x + m.x, t.z + m.z)) {
      if (this.canStand(t.x + m.x, t.z)) m.z = 0;
      else if (this.canStand(t.x, t.z + m.z)) m.x = 0;
      else m.x = m.z = 0;
    }
    this.collider.setTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });

    this.wasGrounded = this.grounded;
    this.grounded = this.controller.computedGrounded();
    if (this.grounded && !this.wasGrounded && prevVy < -3.2) {
      // Spürbares, weiches Kamera-Einfedern bei Landung
      this.landingVel = Math.max(-1.6, prevVy * 0.14);
    }
    if (this.grounded && this.vy < 0) this.vy = 0;

    // Landungs-Feder (kritisch gedämpfte Feder für Kamera-Impuls)
    if (dt > 0) {
      const springK = 140;
      const damping = 18;
      this.landingVel += (-springK * this.landingDip - damping * this.landingVel) * dt;
      this.landingDip = THREE.MathUtils.clamp(this.landingDip + this.landingVel * dt, -0.14, 0.06);
    }

    // Weiche Ducken-Animation
    const targetEye = EYE[this.crouching ? 'crouch' : 'stand'];
    this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 11);

    // Organisches Schritt-Headbobbing + subtiles Strafe-Neigen
    const horizSpeed = Math.hypot(this.vx, this.vz);
    const bobTarget = this.grounded && horizSpeed > 0.25 ? Math.min(1, horizSpeed / 5.2) : 0;
    this.bobAmount += (bobTarget - this.bobAmount) * Math.min(1, dt * 10);
    if (this.grounded && horizSpeed > 0.15) {
      const freq = stance === 'sprint' ? 11.2 : stance === 'crouch' ? 6.4 : 8.5;
      this.bobPhase += dt * freq;
    }
    const bobAmp = stance === 'sprint' ? 0.038 : stance === 'crouch' ? 0.012 : 0.022;
    const bobY = Math.sin(this.bobPhase * 2) * bobAmp * this.bobAmount * this.shake;
    const bobSide = Math.cos(this.bobPhase) * bobAmp * 0.45 * this.bobAmount * this.shake;

    const targetRoll = active ? -side * (stance === 'sprint' ? 0.018 : 0.011) : 0;
    this.cameraRoll += (targetRoll - this.cameraRoll) * Math.min(1, dt * 10);

    // Zielen: Sichtfeld weich verengen
    const targetFov = this.aiming ? this.baseFov / this.zoom : this.baseFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (dt > 0 ? Math.min(1, dt * 14) : 1);
      this.camera.updateProjectionMatrix();
    }

    const feet = this.feet();
    this.camera.position.set(
      feet.x + cos * bobSide,
      feet.y + this.eyeHeight + this.landingDip * this.shake + bobY,
      feet.z - sin * bobSide,
    );
    this.camera.rotation.set(this.pitch, this.yaw, this.cameraRoll * this.shake, 'YXZ');
  }

  /** Figur an eine Stelle setzen (Fußpunkt). */
  moveTo(feet: Vec3): void {
    this.collider.setTranslation({ x: feet.x, y: feet.y + FOOT_OFFSET + 0.02, z: feet.z });
  }

  feet(): Vec3 {
    const t = this.collider.translation();
    return { x: t.x, y: t.y - FOOT_OFFSET, z: t.z };
  }

  lookDir(): Vec3 {
    const v = new THREE.Vector3();
    this.camera.getWorldDirection(v);
    return { x: v.x, y: v.y, z: v.z };
  }

  /** Eingabe für die Spiellogik. `pos` = Körpermitte (für Sichtprüfung der Wachen). */
  frameInput(): PlayerFrameInput {
    const f = this.feet();
    const bodyY = f.y + (this.crouching ? 0.55 : 1.0);
    return {
      pos: { x: f.x, y: bodyY, z: f.z },
      lookDir: this.lookDir(),
      stance: this.stance(),
      moving: this.movingNow && this.grounded,
      holdingInteract: this.locked && this.keys.has('KeyF'),
      dropBag: this.consumeDrop(),
      actionPressed: this.consumeEdge('KeyF'),
      reload: this.consumeEdge('KeyR'),
      shout: this.consumeEdge('KeyQ'),
      crewCommand: this.consumeCrew(),
      throwItem: this.consumeEdge('KeyT'),
      jammer: this.consumeEdge('KeyH'),
      firing: this.locked && (this.mouseDown || this.keys.has('__fire')),
      eyePos: this.eye(),
      aiming: this.aiming,
      switchWeapon: this.consumeWeapon(),
    };
  }

  /** Waffe betrachten (nur Bild, die Spiellogik weiß davon nichts). */
  consumeInspect(): boolean {
    return this.consumeEdge('KeyI');
  }

  /** Waffe wechseln: Platz (0/1) oder 'next' – für Mausrad, Tasten und Browser-Tests. */
  switchWeapon(to: number | 'next' | 'prev' | 'hand'): void {
    this.pendingWeapon = to;
  }

  /** Waffen im Inventar (setzt main.ts); Platz 1 ist die Hand, danach die Waffen, zuletzt die Ausrüstung. */
  weaponCount = 0;
  /** Verfügbare Ausrüstung in dieser Reihenfolge. */
  gadgets: () => Gadget[] = () => [];
  /** Ausrüstung in der Hand: Linksklick benutzt sie. */
  gadget: Gadget | null = null;

  private pickSlot(n: number): void {
    if (n <= this.weaponCount + 1) {
      this.gadget = null;
      this.pendingWeapon = n === 1 ? 'hand' : n - 2;
    } else if (n === this.weaponCount + 2) {
      // Noch einmal drücken blättert weiter
      const all = this.gadgets();
      if (!all.length) return;
      this.gadget = all[((this.gadget ? all.indexOf(this.gadget) : -1) + 1) % all.length];
      this.pendingWeapon = 'hand';
    }
  }

  private consumeWeapon(): number | 'next' | 'prev' | 'hand' | undefined {
    const w = this.pendingWeapon ?? undefined;
    this.pendingWeapon = null;
    return w;
  }

  private consumeEdge(code: string): boolean {
    return this.edges.delete(code);
  }

  /** Für Browser-Tests: Tastendruck (F/R/Q/T) einspeisen bzw. Feuer halten ('__fire'). */
  press(code: string): void {
    this.edges.add(code);
  }

  hold(code: string, down: boolean): void {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  /** Tastendruck G genau einmal melden. */
  /** Befehl an den Komplizen absetzen (für das Befehlsrad im HUD und Browser-Tests). */
  crewCommand(cmd: CrewCommand): void {
    this.pendingCrew = cmd;
  }

  private consumeCrew(): CrewCommand | undefined {
    const c = this.pendingCrew ?? undefined;
    this.pendingCrew = null;
    return c;
  }

  private consumeDrop(): boolean {
    const d = this.dropPressed;
    this.dropPressed = false;
    return d;
  }

  /** Augenposition für Interaktionen (näher an dem, was der Spieler sieht). */
  eye(): Vec3 {
    return { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z };
  }
}
