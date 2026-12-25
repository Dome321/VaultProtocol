import { distanceXZ, normalizeXZ, rotateTowardsXZ, sub, add, scale, type Vec3, vec3 } from './math';
import {
  DEFAULT_VISION,
  canHear,
  stepDetection,
  visibilityRate,
  type NoiseEvent,
  type Stance,
  type VisionConfig,
} from './perception';

/**
 * Wachen-Zustandsmaschine.
 * Grundsatz: Verdacht führt zuerst zum Nachsehen, nicht zum sofortigen Alarm.
 *
 *  patrol ──(sieht/hört etwas)──> suspicious ──(Zeit um)──> investigate ──(nichts gefunden)──> patrol
 *     └──────────(Balken voll / Bewusstlosen gefunden)──────> alarmed ──(Funkverzögerung)──> Alarm
 *  jeder Zustand außer alarmed ──(Takedown)──> down (bewusstlos, endgültig)
 */

export type GuardState = 'patrol' | 'suspicious' | 'investigate' | 'alarmed' | 'down';

export type GuardEvent =
  | { type: 'stateChanged'; guardId: string; from: GuardState; to: GuardState }
  | { type: 'spotted'; guardId: string; at: Vec3 }
  | { type: 'bodyFound'; guardId: string; at: Vec3 }
  /** „He, Sie da!“: erste Sichtung auf Abstand, die Wache kommt nachsehen, statt zu funken. */
  | { type: 'challenged'; guardId: string; at: Vec3 }
  | { type: 'alarmRaised'; guardId: string };

/** Liefert eine begehbare Route (ohne Startpunkt) oder null. */
export type PathFn = (from: Vec3, to: Vec3) => Vec3[] | null;

export interface GuardConfig {
  patrolSpeed: number;
  investigateSpeed: number;
  turnSpeed: number;
  waypointPause: number;
  suspiciousDuration: number;
  lookAroundDuration: number;
  /** Zeit zwischen Entdeckung und Funkspruch – Fenster für spätere Gegenmaßnahmen. */
  radioDelay: number;
  /** So oft verwarnt eine Wache erst, statt Alarm zu schlagen. */
  challenges: number;
  /** Multiplikator auf die Entdeckungsrate, wenn die Wache bereits alarmbereit ist. */
  alertRateMultiplier: number;
  vision: VisionConfig;
}

/** Alarmierte Wache rückt vor, wenn sie den Spieler so lange nicht mehr sieht (Sekunden). */
const ALARMED_PURSUE_AFTER = 3;

/** Näher dran gibt es keine Verwarnung; danach bleibt der Verdacht so hoch. */
const CHALLENGE_MIN_DISTANCE = 2.2;
const CHALLENGE_RESET = 0.3;
/** So viel Zeit (s) bleibt nach der Verwarnung, um aus dem Blick zu gehen. */
export const CHALLENGE_GRACE = 3;

export const DEFAULT_GUARD: GuardConfig = {
  patrolSpeed: 1.4,
  investigateSpeed: 1.9,
  turnSpeed: 2.6,
  waypointPause: 2,
  suspiciousDuration: 2.5,
  lookAroundDuration: 4,
  radioDelay: 4.5,
  challenges: 1,
  alertRateMultiplier: 1.5,
  vision: DEFAULT_VISION,
};

/** Was die Wache in diesem Frame über den Spieler wahrnehmen kann. */
export interface GuardSenses {
  playerPos: Vec3;
  playerStance: Stance;
  lightLevel: number;
  hasLineOfSight: boolean;
  noises: NoiseEvent[];
  /** Eindeutiger Überfall (Beute auf der Schulter, Schüsse): keine Verwarnung mehr. */
  provoked?: boolean;
  /** Bewusstlose Kollegen mit freier Sichtlinie (Filter erfolgt in der Session). */
  bodies?: Vec3[];
}

export class Guard {
  state: GuardState = 'patrol';
  detection = 0;
  facing: Vec3;
  /** Punkt, den die Wache gerade prüft (letzte bekannte Position / Geräuschquelle). */
  focusPoint: Vec3 | null = null;
  /** Aktuelle Route (für Debug-Darstellung lesbar). */
  path: Vec3[] = [];

  /** Hat den Spieler in diesem Frame gesehen (für das Lagebild im Alarm). */
  sawPlayer = false;
  private waypointIndex = 0;
  private timer = 0;
  /** Sekunden ohne Sicht auf den Spieler im Alarmzustand. */
  private lostSight = 0;
  private alarmSent = false;
  private lookAroundBase: Vec3 = vec3(0, 0, 1);
  private pathTarget: Vec3 | null = null;
  private pathRetry = 0;
  private pathFailed = false;

  constructor(
    readonly id: string,
    public pos: Vec3,
    readonly waypoints: Vec3[],
    readonly cfg: GuardConfig = DEFAULT_GUARD,
    private readonly pathFn: PathFn | null = null,
  ) {
    this.facing = waypoints.length > 0 ? normalizeXZ(sub(waypoints[0], pos)) : vec3(0, 0, 1);
    if (this.facing.x === 0 && this.facing.z === 0) this.facing = vec3(0, 0, 1);
  }

  get conscious(): boolean {
    return this.state !== 'down';
  }

  /** Hände oben: so lange funkt die Wache nicht und lässt sich auch von vorn überwältigen. */
  surrendered = 0;
  private surrenderUsed = false;
  private challengesUsed = 0;
  private grace = 0;

  /** Mit gezogener Waffe angeschrien, bevor der Funkspruch raus ist. Klappt bei jeder Wache nur einmal. */
  get canIntimidate(): boolean {
    return !this.surrenderUsed && !this.alarmSent && (this.state === 'alarmed' || this.state === 'suspicious');
  }

  intimidate(seconds: number): boolean {
    if (!this.canIntimidate) return false;
    this.surrenderUsed = true;
    this.surrendered = seconds;
    return true;
  }

  /** Bewusstlos schlagen. Nicht möglich, wenn die Wache bereits Alarm schlägt und die Hände nicht oben hat. */
  knockOut(): boolean {
    if (this.state === 'down' || (this.state === 'alarmed' && this.surrendered <= 0)) return false;
    this.surrendered = 0;
    this.state = 'down';
    this.detection = 0;
    this.path = [];
    return true;
  }

  /** Neue Patrouillenroute (z. B. Schichtende: zum Ausgang). Startet beim ersten Punkt. */
  reroute(points: Vec3[]): void {
    this.waypoints.splice(0, this.waypoints.length, ...points.map((p) => ({ ...p })));
    this.waypointIndex = 0;
    this.path = [];
  }

  /**
   * Funkspruch im Alarm (Suchtrupp): eine patrouillierende Wache läuft zur gemeldeten Position und sucht dort.
   * Eine alarmierte Wache übernimmt die neue Position als Ziel. false = nicht ansprechbar.
   */
  alert(at: Vec3): GuardEvent[] {
    const events: GuardEvent[] = [];
    if (this.state === 'down') return events;
    if (this.state === 'alarmed') {
      if (this.lostSight > 0) this.focusPoint = { ...at };
      return events;
    }
    if (this.state === 'investigate' && this.focusPoint && distanceXZ(this.focusPoint, at) < 2) return events;
    this.focusPoint = { ...at };
    this.transition('investigate', events);
    return events;
  }

  /** Tödlich getroffen – geht immer, auch im Alarmzustand. */
  kill(): void {
    this.state = 'down';
    this.detection = 0;
    this.path = [];
  }

  update(dt: number, senses: GuardSenses): GuardEvent[] {
    const events: GuardEvent[] = [];
    if (this.state === 'down') return events;
    this.timer += dt;

    if (this.surrendered > 0) {
      this.surrendered = Math.max(0, this.surrendered - dt);
      this.turnTowards(senses.playerPos, dt);
      return events;
    }
    // 1) Sicht auf den Spieler
    let rate = this.sees(senses.playerPos, senses.playerStance, senses.lightLevel, senses.hasLineOfSight);
    if (this.state !== 'patrol') rate *= this.cfg.alertRateMultiplier;
    this.grace = senses.provoked ? 0 : Math.max(0, this.grace - dt);
    if (this.grace > 0) rate = 0;
    if (this.state !== 'alarmed') this.detection = stepDetection(this.detection, rate, dt, this.cfg.vision);
    const seesPlayer = rate > 0;
    this.sawPlayer = seesPlayer;

    // 2) Bewusstlose Kollegen: gut beleuchtet gedacht, sofortiger Alarm
    const body = this.state !== 'alarmed' ? senses.bodies?.find((b) => this.sees(b, 'stand', 1, true) > 0) : undefined;

    // 3) Übergänge
    if (body) {
      this.focusPoint = { ...body };
      this.transition('alarmed', events);
      events.push({ type: 'bodyFound', guardId: this.id, at: { ...body } });
    } else if (this.state !== 'alarmed' && this.detection >= 1 && this.challengesUsed < this.cfg.challenges && !senses.provoked
      && distanceXZ(this.pos, senses.playerPos) > CHALLENGE_MIN_DISTANCE) {
      this.challengesUsed++;
      this.grace = CHALLENGE_GRACE;
      this.detection = CHALLENGE_RESET;
      this.focusPoint = { ...senses.playerPos };
      this.transition('investigate', events);
      events.push({ type: 'challenged', guardId: this.id, at: { ...senses.playerPos } });
    } else if (this.state !== 'alarmed' && this.detection >= 1) {
      this.focusPoint = { ...senses.playerPos };
      this.transition('alarmed', events);
      events.push({ type: 'spotted', guardId: this.id, at: { ...senses.playerPos } });
    } else if (this.state === 'patrol' || this.state === 'investigate') {
      const heard = senses.noises.find((n) => canHear(this.pos, n));
      if (seesPlayer && this.detection >= this.cfg.vision.suspiciousThreshold) {
        this.focusPoint = { ...senses.playerPos };
        this.transition('suspicious', events);
      } else if (heard) {
        this.focusPoint = { ...heard.pos };
        this.transition('suspicious', events);
      }
    } else if (this.state === 'suspicious') {
      if (seesPlayer) {
        this.focusPoint = { ...senses.playerPos };
        this.timer = 0; // solange sie etwas sieht, bleibt sie stehen und starrt
      } else if (this.timer >= this.cfg.suspiciousDuration) {
        this.transition('investigate', events);
      }
    }

    // 4) Verhalten im aktuellen Zustand
    switch (this.state) {
      case 'patrol':
        this.doPatrol(dt);
        break;
      case 'suspicious':
        if (this.focusPoint) this.turnTowards(this.focusPoint, dt);
        break;
      case 'investigate':
        this.doInvestigate(dt, events);
        break;
      case 'alarmed':
        if (seesPlayer) {
          this.focusPoint = { ...senses.playerPos };
          this.lostSight = 0;
        } else this.lostSight += dt;
        // Spieler aus den Augen verloren: nach dem Funkspruch zur letzten bekannten Position vorrücken
        if (this.alarmSent && this.lostSight > ALARMED_PURSUE_AFTER && this.focusPoint && distanceXZ(this.pos, this.focusPoint) > 1) {
          this.navigate(this.focusPoint, this.cfg.investigateSpeed, dt);
        } else this.turnTowards(this.focusPoint ?? senses.playerPos, dt);
        if (!this.alarmSent && this.timer >= this.cfg.radioDelay) {
          this.alarmSent = true;
          events.push({ type: 'alarmRaised', guardId: this.id });
        }
        break;
    }
    return events;
  }

  eyePos(): Vec3 {
    return vec3(this.pos.x, this.pos.y + 1.6, this.pos.z);
  }

  private sees(target: Vec3, stance: Stance, light: number, los: boolean): number {
    return visibilityRate(
      {
        observerPos: this.eyePos(),
        observerFacing: this.facing,
        targetPos: target,
        targetStance: stance,
        lightLevel: light,
        hasLineOfSight: los,
      },
      this.cfg.vision,
    );
  }

  private transition(to: GuardState, events: GuardEvent[]): void {
    if (to === this.state) {
      this.timer = 0;
      return;
    }
    events.push({ type: 'stateChanged', guardId: this.id, from: this.state, to });
    this.state = to;
    this.timer = 0;
    this.pathTarget = null;
  }

  private doPatrol(dt: number): void {
    if (this.waypoints.length === 0) return;
    const target = this.waypoints[this.waypointIndex];
    if (this.navigate(target, this.cfg.patrolSpeed, dt) !== 'moving') {
      // am Wegpunkt (oder unerreichbar): kurz warten, dann weiter
      if (this.timer >= this.cfg.waypointPause) {
        this.waypointIndex = (this.waypointIndex + 1) % this.waypoints.length;
        this.timer = 0;
      }
    } else {
      this.timer = 0;
    }
  }

  private doInvestigate(dt: number, events: GuardEvent[]): void {
    if (!this.focusPoint) {
      this.transition('patrol', events);
      return;
    }
    const nav = distanceXZ(this.pos, this.focusPoint) < 0.6 ? 'arrived' : this.navigate(this.focusPoint, this.cfg.investigateSpeed, dt);
    if (nav === 'moving') {
      this.lookAroundBase = this.facing;
      this.timer = 0;
      return;
    }
    // Angekommen oder unerreichbar: umsehen, Blick pendelt um die Ankunftsrichtung
    const swing = Math.sin(this.timer * 1.6) * 1.2;
    const base = Math.atan2(this.lookAroundBase.x, this.lookAroundBase.z) + swing;
    this.facing = rotateTowardsXZ(this.facing, vec3(Math.sin(base), 0, Math.cos(base)), this.cfg.turnSpeed * dt);
    if (this.timer >= this.cfg.lookAroundDuration) {
      this.focusPoint = null;
      this.transition('patrol', events);
    }
  }

  /**
   * Läuft zum Ziel – mit Pfadfindung, falls vorhanden, sonst geradlinig.
   * 'arrived' = da, 'moving' = unterwegs, 'unreachable' = kein Weg.
   */
  private navigate(target: Vec3, speed: number, dt: number): 'arrived' | 'moving' | 'unreachable' {
    if (distanceXZ(this.pos, target) < 0.05) {
      this.path = [];
      return 'arrived';
    }
    if (!this.pathFn) return this.moveTowards(target, speed, dt) ? 'arrived' : 'moving';

    if (!this.pathTarget || distanceXZ(this.pathTarget, target) > 0.3) {
      // Nach einem Fehlschlag nicht jedes Frame neu suchen (A* ist nicht gratis)
      if (this.pathFailed && this.pathRetry > 0) {
        this.pathRetry -= dt;
        return 'unreachable';
      }
      const p = this.pathFn(this.pos, target);
      this.pathTarget = { ...target };
      this.pathFailed = !p;
      this.pathRetry = 1;
      this.path = p ?? [];
      if (!p) return 'unreachable';
    }
    if (this.path.length === 0) return this.pathTarget && distanceXZ(this.pos, target) < 0.6 ? 'arrived' : 'unreachable';

    const next = this.path[0];
    if (this.moveTowards(next, speed, dt)) {
      this.path.shift();
      if (this.path.length === 0) return 'arrived';
    }
    return 'moving';
  }

  /** Bewegt die Wache geradlinig in der Bodenebene; true, wenn das Ziel erreicht ist. */
  private moveTowards(target: Vec3, speed: number, dt: number): boolean {
    const dist = Math.hypot(target.x - this.pos.x, target.z - this.pos.z);
    if (dist < 0.05) return true;
    const dir = normalizeXZ(sub(target, this.pos));
    this.facing = rotateTowardsXZ(this.facing, dir, this.cfg.turnSpeed * dt);
    const step = Math.min(dist, speed * dt);
    const y = this.pos.y + (target.y - this.pos.y) * (step / dist);
    this.pos = add(this.pos, scale(dir, step));
    this.pos.y = this.pathFn ? y : 0;
    return distanceXZ(this.pos, target) < 0.05;
  }

  private turnTowards(point: Vec3, dt: number): void {
    const dir = normalizeXZ(sub(point, this.pos));
    if (dir.x === 0 && dir.z === 0) return;
    this.facing = rotateTowardsXZ(this.facing, dir, this.cfg.turnSpeed * dt);
  }
}
