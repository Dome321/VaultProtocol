import type { PathFn } from './guard';
import { angleXZ, distance, distanceXZ, sub, vec3, type Vec3 } from './math';
import { Mover, facingFromYaw } from './mover';
import { canHear, stepDetection, visibilityRate, type NoiseEvent, type Stance, type VisionConfig } from './perception';

/**
 * Zivilisten (Angestellte, Reinigungskraft).
 *
 *  idle ──(sieht Spieler, Stealth)──> toAlarm ──(Knopf erreicht)──> stiller Alarm ──> fleeing
 *  idle ──(Lautphase: sieht Spieler / Schuss in der Nähe)──> cowering / fleeing
 *  jeder Zustand ──(Einschüchtern: Q)──> cowering ──(Zeit um)──> toAlarm (Stealth) bzw. fleeing (laut)
 *  cowering ──(Kabelbinder)──> tied (Geisel) ──(freilassen)──> released (geht hinaus)
 *  getroffen ──> down
 */

export type CivilianState = 'idle' | 'toAlarm' | 'fleeing' | 'cowering' | 'tied' | 'released' | 'down';

export interface CivilianSpawn {
  id: string;
  pos: Vec3;
  /** Laufrunde; leer = steht/sitzt fest. */
  waypoints?: Vec3[];
  /** Blickrichtung, wenn stationär (Radiant, 0 = +z). */
  yaw?: number;
}

export const CIVILIAN_VISION: VisionConfig = {
  coreHalfAngle: (50 * Math.PI) / 180,
  peripheralHalfAngle: (85 * Math.PI) / 180,
  range: 12,
  baseRate: 2.2,
  decayRate: 0.3,
  suspiciousThreshold: 0.35,
};

export interface CivilianConfig {
  walkSpeed: number;
  runSpeed: number;
  /** Wie lange ein eingeschüchterter Zivilist still hält. */
  cowerTime: number;
  /** Zeit am Alarmknopf bis zum Auslösen. */
  pressTime: number;
  /** Ohne Alarmknopf: so lange flüchten, bis per Telefon Alarm geschlagen wird. */
  phoneDelay: number;
  shoutRange: number;
  /** Max. Winkel zwischen Blickrichtung des Spielers und Zivilist beim Einschüchtern. */
  shoutAngle: number;
  gunshotPanicRange: number;
}

export const DEFAULT_CIVILIAN: CivilianConfig = {
  walkSpeed: 1.1,
  runSpeed: 3.6,
  cowerTime: 22,
  pressTime: 1.2,
  phoneDelay: 8,
  shoutRange: 10,
  shoutAngle: (35 * Math.PI) / 180,
  gunshotPanicRange: 15,
};

/** Vor dem Weglaufen: so lange sichtbar unruhig. */
export const RESTLESS_SECONDS = 6;
/** Ein Bewaffneter in Sicht hält Eingeschüchterte auf diese Entfernung am Boden, ganz nah auch ohne Sicht. */
export const WATCH_RANGE = 14;
const WATCH_NEAR = 4.5;

/** So lange steht ein Zivilist wie angewurzelt, bevor er zum Alarmknopf läuft. */
export const SHOCK_SECONDS = 0.7;

export interface CivilianSenses {
  playerPos: Vec3;
  playerStance: Stance;
  playerLookDir: Vec3;
  lightLevel: number;
  hasLineOfSight: boolean;
  loud: boolean;
  shout: boolean;
  gunshotAt: Vec3 | null;
  /** Geräusche (Schritte, Werkzeug …): Zivilisten drehen sich dorthin um. */
  noises?: readonly NoiseEvent[];
  alarmButtons: readonly Vec3[];
  /** Wohin Flüchtende und Freigelassene laufen. */
  exit: Vec3;
}

export type CivilianEvent =
  | { type: 'civilianCowering'; id: string }
  | { type: 'civilianAlarmRun'; id: string }
  /** Unbewacht: richtet sich auf und sieht sich um. Letzte Gelegenheit, bevor sie wegläuft. */
  | { type: 'civilianRestless'; id: string; pos: Vec3 }
  | { type: 'silentAlarm'; by: string };

export class Civilian {
  state: CivilianState = 'idle';
  detection = 0;
  readonly mover: Mover;
  private timer = 0;
  private wp = 0;
  private button: Vec3 | null = null;
  private lookTarget: Vec3 | null = null;
  private lookTimer = 0;
  /** Schrecksekunde: erst erstarren und hinsehen, dann laufen. */
  private shock = 0;
  /** Hat schon Alarm geschlagen (nur einmal). */
  private alarmed = false;
  /** Draußen angekommen (geflohen / freigelassen) → nicht mehr im Gebäude. */
  gone = false;

  constructor(
    readonly id: string,
    pos: Vec3,
    readonly waypoints: Vec3[],
    yaw: number,
    pathFn: PathFn,
    readonly cfg: CivilianConfig = DEFAULT_CIVILIAN,
  ) {
    this.mover = new Mover({ ...pos }, facingFromYaw(yaw), pathFn, 4);
  }

  get pos(): Vec3 {
    return this.mover.pos;
  }

  get facing(): Vec3 {
    return this.mover.facing;
  }

  get alive(): boolean {
    return this.state !== 'down';
  }

  /** Kann als Geisel genommen werden (Kabelbinder). */
  get canBeTied(): boolean {
    return this.state !== 'tied' && this.state !== 'down' && this.state !== 'released' && !this.gone;
  }

  /** Lange unbewacht: hebt den Kopf und will gleich los. */
  get restless(): boolean {
    return this.state === 'cowering' && this.timer >= this.cfg.cowerTime - RESTLESS_SECONDS;
  }

  /** Steht gerade starr vor Schreck. */
  get shocked(): boolean {
    return this.state === 'toAlarm' && this.shock > 0;
  }

  eye(): Vec3 {
    return vec3(this.pos.x, this.pos.y + 1.6, this.pos.z);
  }

  tie(): void {
    if (!this.canBeTied) return;
    this.state = 'tied';
    this.mover.stop();
  }

  /** Jemand packt sie zum Fesseln: stehen bleiben, nicht mehr weglaufen. */
  grab(): void {
    if (this.canBeTied) this.cower();
  }

  release(): void {
    if (this.state !== 'tied') return;
    this.state = 'released';
  }

  kill(): void {
    this.state = 'down';
    this.mover.stop();
  }

  update(dt: number, s: CivilianSenses): CivilianEvent[] {
    const events: CivilianEvent[] = [];
    if (this.state === 'down' || this.state === 'tied' || this.gone) return events;
    this.timer += dt;

    // Einschüchtern wirkt immer (außer bei Freigelassenen)
    if (s.shout && this.state !== 'released' && this.hearsShout(s)) {
      if (this.state !== 'cowering') events.push({ type: 'civilianCowering', id: this.id });
      this.cower();
    } else if (s.gunshotAt && this.state !== 'released' && this.state !== 'cowering'
      && distance(this.pos, s.gunshotAt) <= this.cfg.gunshotPanicRange) {
      events.push({ type: 'civilianCowering', id: this.id });
      this.cower();
    }

    // Wahrnehmung
    const rate = visibilityRate(
      {
        observerPos: this.eye(), observerFacing: this.facing, targetPos: s.playerPos, targetStance: s.playerStance,
        lightLevel: s.lightLevel, hasLineOfSight: s.hasLineOfSight,
      },
      CIVILIAN_VISION,
    );
    this.detection = stepDetection(this.detection, rate, dt, CIVILIAN_VISION);

    // Geräusch gehört: kurz hinsehen
    const heard = s.noises?.find((n) => n.source !== 'gunshot' && canHear(this.pos, n));
    if (heard && this.state === 'idle') {
      this.lookTarget = { ...heard.pos };
      this.lookTimer = 3;
    }
    this.lookTimer = Math.max(0, this.lookTimer - dt);

    switch (this.state) {
      case 'idle':
        if (this.detection >= 1) {
          if (s.loud) this.setState('fleeing');
          else this.startAlarmRun(s, events);
        } else if (this.lookTimer > 0 && this.lookTarget) {
          this.mover.turnTowards(this.lookTarget, dt);
        } else {
          this.wander(dt);
        }
        break;
      case 'cowering':
        // Solange der Täter in Sicht ist, traut sich niemand aufzustehen
        if (distance(this.pos, s.playerPos) < (s.hasLineOfSight ? WATCH_RANGE : WATCH_NEAR)) this.timer = 0;
        else if (this.restless && this.timer - dt < this.cfg.cowerTime - RESTLESS_SECONDS) events.push({ type: 'civilianRestless', id: this.id, pos: { ...this.pos } });
        if (this.timer >= this.cfg.cowerTime) {
          if (s.loud) this.setState('fleeing');
          else this.startAlarmRun(s, events);
        }
        break;
      case 'toAlarm': {
        if (this.shock > 0) {
          this.shock -= dt;
          this.timer = 0;
          this.mover.turnTowards(s.playerPos, dt);
          break;
        }
        const r = this.button ? this.mover.moveTo(this.button, this.cfg.runSpeed, dt) : 'unreachable';
        if (r === 'moving') {
          this.timer = 0;
        } else if (this.timer >= this.cfg.pressTime) {
          this.raise(events);
          this.setState('fleeing');
        }
        break;
      }
      case 'fleeing':
        if (!this.alarmed && !s.loud && this.timer >= this.cfg.phoneDelay) this.raise(events);
        if (this.mover.moveTo(s.exit, this.cfg.runSpeed, dt) === 'arrived') this.gone = true;
        break;
      case 'released':
        if (this.mover.moveTo(s.exit, this.cfg.walkSpeed, dt) === 'arrived') this.gone = true;
        break;
    }
    return events;
  }

  private hearsShout(s: CivilianSenses): boolean {
    const d = distanceXZ(this.pos, s.playerPos);
    if (d > this.cfg.shoutRange) return false;
    // ganz nah reicht Anschreien auch ohne direkt hinzusehen
    return d < 3 || (s.hasLineOfSight && angleXZ(s.playerLookDir, sub(this.pos, s.playerPos)) <= this.cfg.shoutAngle);
  }

  private cower(): void {
    this.setState('cowering');
    this.mover.stop();
  }

  private startAlarmRun(s: CivilianSenses, events: CivilianEvent[]): void {
    if (this.alarmed) {
      this.setState('fleeing');
      return;
    }
    let best: Vec3 | null = null;
    for (const b of s.alarmButtons) if (!best || distanceXZ(this.pos, b) < distanceXZ(this.pos, best)) best = b;
    this.button = best;
    this.shock = SHOCK_SECONDS;
    this.setState(best ? 'toAlarm' : 'fleeing');
    if (best) events.push({ type: 'civilianAlarmRun', id: this.id });
  }

  private raise(events: CivilianEvent[]): void {
    if (this.alarmed) return;
    this.alarmed = true;
    events.push({ type: 'silentAlarm', by: this.id });
  }

  private wander(dt: number): void {
    if (this.waypoints.length === 0) return;
    const target = this.waypoints[this.wp];
    if (this.mover.moveTo(target, this.cfg.walkSpeed, dt) !== 'moving') {
      if (this.timer >= 3) {
        this.wp = (this.wp + 1) % this.waypoints.length;
        this.timer = 0;
      }
    } else {
      this.timer = 0;
    }
  }

  private setState(to: CivilianState): void {
    if (this.state === to) {
      this.timer = 0;
      return;
    }
    this.state = to;
    this.timer = 0;
    if (to !== 'toAlarm') this.button = null;
  }
}
