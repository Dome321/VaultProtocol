import type { Difficulty } from './difficulty';
import { vec3, type Vec3 } from './math';
import { stepDetection, visibilityRate, type Stance, type VisionConfig } from './perception';

/**
 * Überwachungskamera: schwenkt hin und her, füllt wie eine Wache einen Entdeckungsbalken.
 * Bei vollem Balken meldet der Operator nach einer Verzögerung Alarm – wer vorher die Kameras im
 * Sicherheitsraum abschaltet, verhindert den Alarm noch.
 */

export type CameraState = 'active' | 'alarmed' | 'off';

export interface CameraSpawn {
  /** Gibt es erst ab dieser Schwierigkeit. */
  minDifficulty?: Difficulty;
  id: string;
  pos: Vec3;
  /** Mittlere Blickrichtung (Radiant, 0 = +Z, π/2 = +X). */
  yaw: number;
  /** Neigung nach unten (Radiant, positiv = nach unten). */
  pitch: number;
  /** Gesamter Schwenkbereich (Radiant). 0 = starr. */
  sweep: number;
  /** Schwenkgeschwindigkeit (Zyklen-Faktor). */
  sweepSpeed: number;
}

export interface CameraConfig {
  vision: VisionConfig;
  operatorDelay: number;
  /** So oft schickt der Operator erst eine Wache, statt Alarm zu geben. */
  warnings: number;
}

export const DEFAULT_CAMERA: CameraConfig = {
  vision: {
    coreHalfAngle: (28 * Math.PI) / 180,
    peripheralHalfAngle: (34 * Math.PI) / 180,
    range: 13,
    baseRate: 0.5,
    decayRate: 0.25,
    suspiciousThreshold: 0.35,
  },
  operatorDelay: 5,
  warnings: 2,
};

const OPERATOR_GRACE = 8;

export type CameraEvent =
  | { type: 'spotted'; cameraId: string; at: Vec3 }
  | { type: 'bodyFound'; cameraId: string; at: Vec3 }
  /** Der Operator ist nicht sicher und schickt erst jemanden hin. */
  | { type: 'operatorCheck'; cameraId: string; at: Vec3 }
  | { type: 'alarmRaised'; cameraId: string };

export interface CameraSenses {
  playerPos: Vec3;
  playerStance: Stance;
  lightLevel: number;
  hasLineOfSight: boolean;
  /** Eindeutiger Überfall: sofort melden. */
  provoked?: boolean;
  /** Bewusstlose mit freier Sichtlinie zur Kamera. */
  bodies: Vec3[];
}

export class SecurityCamera {
  state: CameraState = 'active';
  detection = 0;
  facing: Vec3;
  private t = 0;
  private alarmTimer = 0;
  private alarmSent = false;
  private warningsUsed = 0;
  /** Nach einer Verwarnung sieht der Operator kurz woanders hin. */
  private grace = 0;
  private seenAt: Vec3 | null = null;

  constructor(
    readonly spawn: CameraSpawn,
    readonly cfg: CameraConfig = DEFAULT_CAMERA,
  ) {
    this.facing = this.dirAt(0);
  }

  get id(): string {
    return this.spawn.id;
  }

  get pos(): Vec3 {
    return this.spawn.pos;
  }

  /** Restzeit einer vorübergehenden Störung (Sekunden), 0 = nicht gestört. */
  jammedFor = 0;

  /** Abschalten (Sicherheitsraum). Ein bereits gemeldeter Alarm bleibt bestehen. */
  disable(): void {
    this.state = 'off';
    this.detection = 0;
    this.jammedFor = 0;
  }

  /** Wieder einschalten (Admin). */
  enable(): void {
    if (this.state === 'off') this.state = 'active';
    this.jammedFor = 0;
  }

  /** Läuft noch, oder hat zwar etwas gesehen, aber der Operator hat noch nicht gemeldet. */
  get jammable(): boolean {
    return this.state === 'active' || (this.state === 'alarmed' && !this.alarmSent);
  }

  /** Vorübergehend stören: aus für `seconds`, danach wieder aktiv. Bricht auch die laufende Prüfung des Operators ab. */
  jam(seconds: number): boolean {
    if (!this.jammable) return false;
    this.alarmTimer = 0;
    this.state = 'off';
    this.detection = 0;
    this.jammedFor = seconds;
    return true;
  }

  update(dt: number, s: CameraSenses): CameraEvent[] {
    const events: CameraEvent[] = [];
    if (this.jammedFor > 0) {
      this.jammedFor = Math.max(0, this.jammedFor - dt);
      if (this.jammedFor === 0) this.state = 'active';
      return events;
    }
    if (this.state === 'off') return events;

    if (this.state === 'active') {
      this.t += dt;
      this.facing = this.dirAt(this.t);
      this.grace = Math.max(0, this.grace - dt);
      const rate = this.grace > 0 ? 0 : this.sees(s.playerPos, s.playerStance, s.lightLevel, s.hasLineOfSight);
      this.detection = stepDetection(this.detection, rate, dt, this.cfg.vision);
      const body = s.bodies.find((b) => this.sees(b, 'stand', 1, true) > 0);
      if (body) {
        this.state = 'alarmed';
        this.seenAt = null;
        events.push({ type: 'bodyFound', cameraId: this.id, at: { ...body } });
      } else if (this.detection >= 1) {
        this.state = 'alarmed';
        this.seenAt = s.provoked ? null : { ...s.playerPos };
        events.push({ type: 'spotted', cameraId: this.id, at: { ...s.playerPos } });
      }
    } else if (this.state === 'alarmed' && !this.alarmSent) {
      this.alarmTimer += dt;
      if (this.alarmTimer >= this.cfg.operatorDelay && this.seenAt && !s.provoked && this.warningsUsed < this.cfg.warnings) {
        this.warningsUsed++;
        this.alarmTimer = 0;
        this.detection = 0;
        this.grace = OPERATOR_GRACE;
        this.state = 'active';
        events.push({ type: 'operatorCheck', cameraId: this.id, at: { ...this.seenAt } });
      } else if (this.alarmTimer >= this.cfg.operatorDelay) {
        this.alarmSent = true;
        events.push({ type: 'alarmRaised', cameraId: this.id });
      }
    }
    return events;
  }

  private sees(target: Vec3, stance: Stance, light: number, los: boolean): number {
    return visibilityRate(
      { observerPos: this.pos, observerFacing: this.facing, targetPos: target, targetStance: stance, lightLevel: light, hasLineOfSight: los },
      this.cfg.vision,
    );
  }

  private dirAt(t: number): Vec3 {
    const { yaw, pitch, sweep, sweepSpeed } = this.spawn;
    const a = yaw + (sweep / 2) * Math.sin(t * sweepSpeed);
    const c = Math.cos(pitch);
    return vec3(Math.sin(a) * c, -Math.sin(pitch), Math.cos(a) * c);
  }
}
