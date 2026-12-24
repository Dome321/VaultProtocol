import { kennung } from '../i18n/lang';
import { hitChance, missPoint } from './combat';
import type { PathFn } from './guard';
import { angleXZ, distance, distanceXZ, normalizeXZ, sub, vec3, type Rng, type Vec3, wrapAngle } from './math';
import { Mover } from './mover';
import type { PoliceWay } from './mission';
import type { NavGrid } from './navgrid';
import type { Stance } from './perception';

/**
 * Polizei-KI für die Lautphase.
 *
 * Eskalation (Sekunden seit Alarm):
 *   1 Streife      – zwei Streifenpolizisten rücken vor
 *   2 Absperrung   – Eingänge werden gehalten; mit Geiseln beginnt die Verhandlung (verschiebt den Zugriff)
 *   3 Zugriff      – Trupps (Schild + 2 Einsatzkräfte) in Wellen; abwechselnd Frontalangriff und Flanke
 *   4 Belagerung   – schnellere Wellen, mehr Einheiten, bessere Treffsicherheit
 * Ein getöteter Zivilist beendet jede Verhandlung: sofortiger Zugriff.
 *
 * Trupp-Taktik: geteiltes Wissen (letzte bekannte Spielerposition), Deckungssuche (Punkte, die der
 * Spieler geduckt nicht sieht, stehend aber beschießbar sind), Flankieren (Deckung auf der anderen Seite
 * als der Frontaltrupp), Schildträger drückt frontal vor, Einsatzkräfte werfen Blendgranaten.
 */

export type PoliceRole = 'patrol' | 'swat' | 'shield';
export type PoliceTask = 'assault' | 'flank' | 'hold';
export type PoliceUnitState = 'advance' | 'cover' | 'engage' | 'down';

export interface RoleStats {
  health: number;
  speed: number;
  accuracy: number;
  damage: number;
  fireInterval: number;
  range: number;
  flashbangs: number;
}

export const ROLE_STATS: Record<PoliceRole, RoleStats> = {
  patrol: { health: 60, speed: 3.0, accuracy: 0.32, damage: 7, fireInterval: 0.9, range: 24, flashbangs: 0 },
  swat: { health: 120, speed: 3.3, accuracy: 0.45, damage: 10, fireInterval: 0.6, range: 28, flashbangs: 1 },
  shield: { health: 140, speed: 2.1, accuracy: 0.3, damage: 7, fireInterval: 1.0, range: 20, flashbangs: 0 },
};

/** Halber Öffnungswinkel, in dem der Schild Schüsse abfängt. */
/** Ab dem Zugriff: so viele Sekunden ohne Sichtkontakt, dann ortet die Zentrale den Spieler. */
export const POLICE_INTEL_AFTER = 15;
/** So lange (s) taumelt eine getroffene Einheit, danach ist sie `STEADY` s lang standfest. */
export const STAGGER = 0.4;
const STEADY = 0.9;
const SHIELD_SHOVE = 60;
export const SHIELD_ARC = (65 * Math.PI) / 180;

/** So nah kommt keine Einheit an einen Spieler heran; sonst steht sie ihm im Gesicht. */
export const POLICE_MIN_GAP = 2.4;
/** Wer den Spieler so nah vor sich sieht, bleibt stehen und schießt, statt weiterzulaufen. */
const STAND_GAP = 5;

/** Sekunden, die der erste Trupp zum Aufbrechen des Eingangs braucht. */
export const BREACH_TIME = 1.6;

export const STAGE_NAMES = ['Ruhe', 'Streife', 'Absperrung', 'Zugriff', 'Belagerung'] as const;

export interface PoliceConfig {
  arrival: number;
  perimeterAt: number;
  assaultAt: number;
  siegeAt: number;
  waveInterval: number;
  siegeWaveInterval: number;
  maxUnits: number;
  siegeMaxUnits: number;
  negotiationBase: number;
  negotiationPerHostage: number;
  negotiationMax: number;
  /** Zeitgewinn pro freigelassener Geisel. */
  releaseBonus: number;
  /** Obergrenze der gesamten Zugriffs-Verschiebung (Verhandlung + Freilassungen), Sekunden. */
  maxAssaultDelay: number;
  /** Reaktionszeit, bevor eine Einheit nach Sichtkontakt schießt. */
  reactionTime: number;
}

export const DEFAULT_POLICE: PoliceConfig = {
  arrival: 20,
  perimeterAt: 45,
  assaultAt: 75,
  siegeAt: 180,
  waveInterval: 30,
  siegeWaveInterval: 20,
  maxUnits: 8,
  siegeMaxUnits: 12,
  negotiationBase: 30,
  negotiationPerHostage: 15,
  negotiationMax: 90,
  releaseBonus: 40,
  maxAssaultDelay: 150,
  reactionTime: 0.6,
};

/** Treffer wirft die Einheit kurz aus dem Tritt, außer sie hat sich gerade erst gefangen. */
function stagger(u: PoliceUnit, time: number): void {
  if (u.steady > 0) return;
  u.stagger = time;
  u.steady = time + STEADY;
}

export function recover(u: PoliceUnit, dt: number): void {
  u.stagger = Math.max(0, u.stagger - dt);
  u.steady = Math.max(0, u.steady - dt);
}

export class PoliceUnit {
  state: PoliceUnitState = 'advance';
  health: number;
  flashbangs: number;
  /** Gewählter Deckungspunkt (null = keiner gefunden). */
  cover: Vec3 | null = null;
  /** Aktuelles Laufziel (Deckung oder direktes Vorrücken). */
  goal: Vec3 | null = null;
  readonly mover: Mover;
  /** Fußweg vom Wagen bis hinter den Eingang (außerhalb der Karte, daher ohne Wegsuche). */
  approach: Vec3[] = [];
  /** Tür, vor der die Einheit wartet, bis sie offen ist. */
  door: string | null = null;
  /** Sekunden mit Sichtkontakt (Reaktionszeit). */
  aim = 0;
  /** Sekunden ohne Sichtkontakt. */
  unseen = 0;
  fireCooldown = 0;
  decide = 0;
  /** Restzeit unter Beschuss. */
  suppressed = 0;
  /** Taumelt nach einem Treffer: steht und schießt nicht. */
  stagger = 0;
  /** Danach kurz standfest, damit Dauerfeuer niemanden festnagelt. */
  steady = 0;

  /** Wartet, bis die Kameraden in Stellung sind. */
  held = 0;
  /** Prüft alle 1,5 s, ob die Einheit wirklich vorankommt. */
  private stuckIn = 1.5;
  private stuckAt: Vec3 | null = null;

  constructor(
    readonly id: string,
    readonly role: PoliceRole,
    readonly task: PoliceTask,
    pos: Vec3,
    readonly holdPoint: Vec3,
    pathFn: PathFn,
  ) {
    this.health = ROLE_STATS[role].health;
    this.flashbangs = ROLE_STATS[role].flashbangs;
    this.mover = new Mover({ ...pos }, vec3(0, 0, 1), pathFn, 5);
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

  eye(): Vec3 {
    return vec3(this.pos.x, this.pos.y + 1.6, this.pos.z);
  }

  /** true, wenn sie laufen will, aber seit 1,5 s fast auf der Stelle tritt. */
  isStuck(dt: number, moving: boolean): boolean {
    if (!moving) {
      this.stuckAt = null;
      return false;
    }
    if (!this.stuckAt) {
      this.stuckAt = { ...this.pos };
      this.stuckIn = 1.5;
      return false;
    }
    this.stuckIn -= dt;
    if (this.stuckIn > 0) return false;
    const stuck = distanceXZ(this.pos, this.stuckAt) < 0.25;
    this.stuckAt = null;
    return stuck;
  }
}

/** Ein Spieler, auf den die Polizei zielen kann (Koop: mehrere). */
export interface PoliceTarget {
  pos: Vec3;
  stance: Stance;
  moving: boolean;
}

/** Zurufe der Einheiten. Reine Meldung; was gesagt wird, entscheidet die Anzeige. */
export type PoliceCall = 'arrive' | 'surrender' | 'contact' | 'advance' | 'cover' | 'hit' | 'backup' | 'hostage' | 'holdFire' | 'lost' | 'flash';

/** Frühestens so oft ruft überhaupt jemand, und so oft derselbe Satz. */
const CALL_GAP = 2.4;
const CALL_REPEAT = 11;
/** So nah an der Schusslinie darf niemand Unbeteiligtes stehen. */
export const LINE_CLEARANCE = 0.55;
/** Näher als hier an einer Geisel wird nicht gestürmt und nicht geblendet. */
const HOSTAGE_CARE = 4;
/** Nach einem Treffer: so lange unter Druck, sucht neue Deckung und schießt ungenauer. */
const SUPPRESSED = 1.4;

export interface PoliceContext {
  dt: number;
  /** Spieler 0 bzw. Crew-Anführer (Lagebild der Zentrale). */
  playerPos: Vec3;
  playerStance: Stance;
  playerMoving: boolean;
  /** Koop: alle einsatzfähigen Spieler (Standard: nur der obige). Index = `target` in Treffer-Ereignissen. */
  targets?: PoliceTarget[];
  los: (a: Vec3, b: Vec3) => boolean;
  nav: NavGrid;
  rng: Rng;
  hostages: number;
  civiliansKilled: number;
  /** Unbeteiligte im Gebäude; `tied` = gefesselte Geisel. */
  bystanders?: readonly { pos: Vec3; tied: boolean }[];
}

export type PoliceEvent =
  | { type: 'policeCall'; call: PoliceCall; by: string; pos: Vec3 }
  | { type: 'policeStage'; stage: number; name: string }
  | { type: 'shot'; by: string; from: Vec3; to: Vec3; hit: 'player' | null }
  | { type: 'playerHit'; damage: number; by: string; target?: number }
  | { type: 'flashbangThrown'; pos: Vec3 }
  | { type: 'flashbang'; pos: Vec3; strength: number; target?: number }
  /** Zentrale hat den Spieler geortet, Einheiten rücken auf die neue Position vor. */
  | { type: 'intel' }
  /** Eingang aufgebrochen. */
  | { type: 'breach'; door: string; pos: Vec3 };

export interface Flashbang {
  pos: Vec3;
  fuse: number;
}

export class PoliceDirector {
  active = false;
  stage = 0;
  maxStage = 0;
  sinceAlarm = 0;
  assaultDelay = 0;
  readonly units: PoliceUnit[] = [];
  readonly flashbangs: Flashbang[] = [];
  lastKnown: Vec3 | null = null;
  /** Aufgebrochene Eingänge; davor läuft hier die Zeit bis zum Durchbruch. */
  readonly breaching = new Map<string, number>();
  /** Sekunden, seit keine Einheit den Spieler gesehen hat (für die Ortung durch die Zentrale). */
  blindTime = 0;
  private nextWave = 0;
  private spawned = 0;
  private squads = 0;
  private events: PoliceEvent[] = [];
  private callWait = 0;
  private readonly called = new Map<PoliceCall, number>();
  private readonly hostagesSeen = new Set<string>();

  constructor(
    readonly entries: Vec3[],
    private readonly pathFn: PathFn,
    readonly cfg: PoliceConfig = DEFAULT_POLICE,
    readonly ways: readonly (PoliceWay & { doorPos?: Vec3 })[] = [],
  ) {}

  get stageName(): string {
    return STAGE_NAMES[this.stage];
  }

  /** Sekunden bis zur nächsten Eskalationsstufe (null = höchste Stufe oder inaktiv). */
  get secondsToNextStage(): number | null {
    if (!this.active) return null;
    const c = this.cfg;
    const at = [c.arrival, c.perimeterAt, c.assaultAt + this.assaultDelay, c.siegeAt + this.assaultDelay][this.stage];
    return at === undefined ? null : Math.max(0, at - this.sinceAlarm);
  }

  aliveUnits(): PoliceUnit[] {
    return this.units.filter((u) => u.alive);
  }

  /** Alarm: Polizei ist unterwegs, kennt den Ort, an dem der Alarm ausgelöst wurde. */
  start(alarmPos: Vec3): void {
    if (this.active) return;
    this.active = true;
    this.lastKnown = feetOf(alarmPos);
  }

  /** Geisel freigelassen: vor dem Zugriff mehr Zeit, danach verzögert sich die nächste Welle. */
  hostageReleased(): void {
    if (this.stage < 3) this.assaultDelay = Math.min(this.cfg.maxAssaultDelay, this.assaultDelay + this.cfg.releaseBonus);
    else this.nextWave += this.cfg.releaseBonus / 2;
  }

  /** Schaden an einer Einheit. 'blocked' = vom Schild abgefangen. */
  damageUnit(id: string, amount: number, from: Vec3, head = false): 'blocked' | 'hit' | 'down' | null {
    const u = this.units.find((x) => x.id === id);
    if (!u?.alive) return null;
    if (u.role === 'shield' && angleXZ(u.facing, sub(from, u.pos)) < SHIELD_ARC) {
      // Schwere Treffer drücken auch den Schildträger kurz zurück
      if (amount >= SHIELD_SHOVE) stagger(u, STAGGER);
      return 'blocked';
    }
    u.health -= amount;
    // Getroffene Einheiten wissen, woher geschossen wurde
    this.lastKnown = feetOf(from);
    u.suppressed = SUPPRESSED;
    if (u.role !== 'shield' && u.task !== 'hold') {
      // Unter Beschuss die Stellung wechseln
      u.goal = null;
      u.cover = null;
      u.decide = 0;
      u.held = 9;
    }
    if (u.health <= 0) {
      u.health = 0;
      u.state = 'down';
      u.mover.stop();
      return 'down';
    }
    stagger(u, head ? STAGGER * 2 : STAGGER);
    return 'hit';
  }

  update(ctx: PoliceContext): PoliceEvent[] {
    this.events = [];
    if (!this.active) return this.events;
    this.sinceAlarm += ctx.dt;
    this.callWait -= ctx.dt;
    this.updateStages(ctx);
    this.updateWaves(ctx);
    this.updateBreaches(ctx.dt);
    for (const u of this.units) if (u.alive) this.updateUnit(u, ctx);
    this.updateIntel(ctx);
    this.separate(ctx);
    this.updateFlashbangs(ctx);
    return this.events;
  }

  // ── Eskalation ───────────────────────────────────────────────────────────

  /** Zuruf, wenn nicht gerade schon jemand ruft. */
  private call(call: PoliceCall, u: PoliceUnit, urgent = false): void {
    if (this.callWait > 0 && !urgent) return;
    if (this.sinceAlarm - (this.called.get(call) ?? -99) < CALL_REPEAT) return;
    this.called.set(call, this.sinceAlarm);
    this.callWait = CALL_GAP;
    this.events.push({ type: 'policeCall', call, by: u.id, pos: u.eye() });
  }

  /** Steht jemand Unbeteiligtes oder ein Kamerad in der Schusslinie? */
  private lineBlocked(u: PoliceUnit, eye: Vec3, to: Vec3, ctx: PoliceContext): 'civilian' | 'mate' | null {
    for (const b of ctx.bystanders ?? []) if (nearLine(eye, to, b.pos)) return 'civilian';
    for (const o of this.units) if (o !== u && o.alive && nearLine(eye, to, o.pos)) return 'mate';
    return null;
  }

  private updateStages(ctx: PoliceContext): void {
    const c = this.cfg;
    const t = this.sinceAlarm;
    if (ctx.civiliansKilled > 0) this.assaultDelay = 0;
    if (this.stage < 1 && t >= c.arrival) {
      this.setStage(1);
      this.spawn('patrol', 'assault', 0);
      this.spawn('patrol', 'assault', 0);
    }
    if (this.stage < 2 && t >= c.perimeterAt) {
      this.setStage(2);
      this.entries.forEach((_, i) => this.spawn('patrol', 'hold', i));
      this.call('arrive', this.units[this.units.length - 1], true);
      if (ctx.civiliansKilled === 0 && ctx.hostages > 0) {
        this.assaultDelay = Math.min(c.negotiationMax, c.negotiationBase + c.negotiationPerHostage * ctx.hostages);
      }
    }
    const killedEarly = ctx.civiliansKilled > 0 && this.stage >= 1;
    if (this.stage < 3 && (t >= c.assaultAt + this.assaultDelay || killedEarly)) {
      this.setStage(3);
      this.nextWave = 0;
    }
    if (this.stage < 4 && this.stage >= 3 && t >= c.siegeAt + this.assaultDelay) this.setStage(4);
  }

  private setStage(stage: number): void {
    this.stage = stage;
    this.maxStage = Math.max(this.maxStage, stage);
    this.events.push({ type: 'policeStage', stage, name: STAGE_NAMES[stage] });
  }

  private updateWaves(ctx: PoliceContext): void {
    if (this.stage < 3) return;
    this.nextWave -= ctx.dt;
    const max = this.stage >= 4 ? this.cfg.siegeMaxUnits : this.cfg.maxUnits;
    if (this.nextWave > 0) return;
    // Die Absperrung belegt Plätze: dann kommt ein kleinerer Trupp statt gar keiner. Der erste Zugriff kommt immer.
    const alive = this.aliveUnits();
    const size = Math.max(1, Math.min(3, max - alive.filter((u) => u.task === 'hold').length));
    if (this.squads > 0 && alive.length + size > max) return;
    const count = Math.max(1, Math.min(size, max - alive.length));
    const entry = this.squads % this.entries.length;
    const task: PoliceTask = this.squads % 2 === 0 ? 'assault' : 'flank';
    for (let i = 0; i < count; i++) this.spawn(i === 0 ? 'shield' : 'swat', task, entry);
    this.squads++;
    this.nextWave = this.stage >= 4 ? this.cfg.siegeWaveInterval : this.cfg.waveInterval;
  }

  private spawn(role: PoliceRole, task: PoliceTask, entryIndex: number): void {
    const e = this.entries[entryIndex];
    const n = this.spawned++;
    // leicht versetzt, damit sie nicht aufeinander stehen
    const off = ((n % 3) - 1) * 0.6;
    const way = this.ways[entryIndex];
    const at = way?.from ?? e;
    const pos = vec3(at.x + off, 0, at.z + (((n >> 1) % 2) - 0.5) * 0.6);
    const label = kennung(role === 'shield' ? 'Schild' : role === 'swat' ? 'Einsatzkraft' : 'Streife');
    const unit = new PoliceUnit(`${label} ${n + 1}`, role, task, pos, { ...e }, this.pathFn);
    if (way) {
      // Vor der Tür kurz sammeln, dann mitten hindurch
      const gate = way.doorPos ?? e;
      const out = normalizeXZ(sub(way.from, gate));
      if (way.door && !this.isOpen(way.door)) unit.door = way.door;
      unit.approach = [vec3(gate.x + out.x * (way.door ? 1.3 : 2), 0, gate.z + out.z * (way.door ? 1.3 : 2)), { ...e }];
      unit.mover.facing = vec3(-out.x, 0, -out.z);
    }
    this.units.push(unit);
  }

  /**
   * Ortung: Ab dem Zugriff gibt die Zentrale (Kamerabilder, Anrufe) den Einheiten den aktuellen Aufenthaltsort durch,
   * wenn sie den Spieler eine Weile nicht gesehen haben – sonst warten sie ewig am Alarmort, während man in Ruhe plündert.
   */
  private updateIntel(ctx: PoliceContext): void {
    const seen = this.units.some((u) => u.alive && u.aim > 0);
    this.blindTime = seen ? 0 : this.blindTime + ctx.dt;
    if (this.stage < 3 || this.blindTime < POLICE_INTEL_AFTER) return;
    this.blindTime = 0;
    this.lastKnown = vec3(ctx.playerPos.x, ctx.nav.groundY(ctx.playerPos), ctx.playerPos.z);
    // neue Lage: alle Einheiten planen ihre Deckung neu
    for (const u of this.units) if (u.alive) u.decide = 0;
    this.events.push({ type: 'intel' });
  }

  // ── Einheiten ────────────────────────────────────────────────────────────

  private isOpen(door: string): boolean {
    return (this.breaching.get(door) ?? 1) <= 0;
  }

  /** Vom Wagen zum Eingang; true, solange die Einheit noch unterwegs ist. */
  private walkIn(u: PoliceUnit, dt: number): boolean {
    const next = u.approach[0];
    if (!next) return false;
    const d = distanceXZ(u.pos, next);
    // Hinter dem Vordermann warten, bis die Tür offen ist
    const waiting = u.door !== null && !this.isOpen(u.door) && u.approach.length === 1;
    if (waiting) return true;
    const step = ROLE_STATS[u.role].speed * dt;
    const dir = normalizeXZ(sub(next, u.pos));
    if (d > step) {
      u.mover.pos = vec3(u.pos.x + dir.x * step, 0, u.pos.z + dir.z * step);
      u.mover.facing = vec3(dir.x, 0, dir.z);
      return true;
    }
    u.mover.pos = { ...next };
    u.approach.shift();
    // Nicht alle suchen im selben Moment Deckung
    if (!u.approach.length) u.decide = (this.units.indexOf(u) % 5) * 0.1;
    if (u.door && u.approach.length === 1 && !this.breaching.has(u.door)) this.breaching.set(u.door, BREACH_TIME);
    return u.approach.length > 0;
  }

  /** Türen, an denen gerade gearbeitet wird. */
  private updateBreaches(dt: number): void {
    for (const [door, left] of this.breaching) {
      if (left <= 0) continue;
      this.breaching.set(door, left - dt);
      if (left - dt <= 0) this.events.push({ type: 'breach', door, pos: { ...(this.ways.find((w) => w.door === door)?.doorPos ?? this.entries[0]) } });
    }
  }

  private updateUnit(u: PoliceUnit, ctx: PoliceContext): void {
    const st = ROLE_STATS[u.role];
    const dt = ctx.dt;
    const eye = u.eye();
    // Ziel: der nächste Spieler in Sicht, sonst der nächste überhaupt
    const targets = targetsOf(ctx);
    let ti = 0;
    let best = Infinity;
    let bestSeen = false;
    targets.forEach((t, i) => {
      const d = distance(eye, t.pos);
      const seen = d <= st.range + 6 && ctx.los(eye, t.pos);
      if ((seen && !bestSeen) || (seen === bestSeen && d < best)) {
        ti = i;
        best = d;
        bestSeen = seen;
      }
    });
    const tgt = targets[ti];
    const dist = best;
    const sees = bestSeen;
    if (sees) {
      this.lastKnown = vec3(tgt.pos.x, ctx.nav.groundY(tgt.pos), tgt.pos.z);
      u.aim += dt;
      u.unseen = 0;
    } else {
      u.aim = 0;
      u.unseen += dt;
    }
    u.fireCooldown -= dt;
    u.decide -= dt;
    u.suppressed = Math.max(0, u.suppressed - dt);
    recover(u, dt);
    if (sees && u.aim <= dt) this.call(dist < 9 && !this.called.has('surrender') ? 'surrender' : 'contact', u);
    if (u.suppressed > SUPPRESSED - dt * 1.5) this.call(this.stage < 3 && this.aliveUnits().length < 3 ? 'backup' : 'hit', u);
    if (!sees && u.unseen > 5 && u.unseen < 5 + dt * 1.5 && u.state === 'cover') this.call('lost', u);
    const guarded = (ctx.bystanders ?? []).some((b) => b.tied && distanceXZ(b.pos, sees ? tgt.pos : (this.lastKnown ?? tgt.pos)) < HOSTAGE_CARE && Math.abs(b.pos.y - tgt.pos.y) < 3);
    this.spotHostages(u, eye, ctx);

    const target = this.lastKnown;
    let moving = false;
    if (u.stagger > 0) {
      // Taumelt: erst fangen, dann weiter
      u.mover.stop();
      u.goal = null;
    } else if (this.walkIn(u, dt)) moving = u.approach.length > 1 || u.door === null || this.isOpen(u.door);
    else if (u.task === 'hold') {
      moving = !sees && u.mover.moveTo(u.holdPoint, st.speed, dt) === 'moving';
    } else if (u.role === 'shield' && target) {
      // Schild drückt frontal bis auf ~2,5 m an den Spieler heran
      const away = normalizeXZ(sub(u.pos, target));
      // Hält er Geiseln fest, bleibt der Schild auf Abstand
      const gap = guarded ? 6 : 2.5;
      const goal = vec3(target.x + away.x * gap, target.y, target.z + away.z * gap);
      const ok = ctx.nav.isWalkable(goal) ? goal : target;
      moving = distanceXZ(u.pos, target) > gap + 0.3 && u.mover.moveTo(ok, st.speed, dt) === 'moving';
    } else if (sees && distanceXZ(u.pos, tgt.pos) < STAND_GAP) {
      // Nahkampf: stehen und schießen. Danach neu entscheiden, nicht zum alten Ziel weiterlaufen.
      u.goal = null;
      u.cover = null;
      u.decide = Math.max(u.decide, 0.4);
    } else if (target) {
      const compromised = u.cover !== null && ctx.los(playerEyeAt(tgt.pos, ctx.nav), vec3(u.cover.x, u.cover.y + 1.0, u.cover.z));
      const atGoal = u.goal !== null && distanceXZ(u.pos, u.goal) < 0.3;
      if (u.decide <= 0 && (!u.goal || compromised || (atGoal && u.unseen > 4))) {
        const d = distanceXZ(u.pos, target);
        const others = this.units.filter((o) => o !== u && o.alive && o.role !== 'shield' && o.task === u.task && !o.approach.length);
        const running = others.filter((o) => o.state === 'advance').length;
        if (others.length && running * 2 >= others.length + 1 && u.held < 2 && d > 6) {
          // Einer läuft, die anderen sichern: warten, bis die Kameraden stehen
          u.held += 0.4;
          u.decide = 0.4;
          this.call('cover', u);
        } else {
          const near = guarded ? 5 : 3;
          const maxR = Math.min(10, Math.max(near + 0.5, d * 0.75));
          u.cover = this.findCover(u, target, ctx, Math.min(near, maxR - 0.5), maxR);
          // keine Deckung gefunden: direkt Richtung Ziel vorrücken
          u.goal = u.cover ?? (d > (guarded ? 7 : 4) ? { ...target } : null);
          u.decide = 1.5;
          u.held = 0;
          if (u.goal && d > 6) this.call('advance', u);
        }
      }
      if (u.goal && !atGoal) moving = u.mover.moveTo(u.goal, st.speed, dt) === 'moving';
    }

    if (u.isStuck(dt, moving && !u.approach.length)) {
      // Kommt nicht voran (Engstelle, Kamerad im Weg): anderes Ziel suchen
      u.goal = null;
      u.cover = null;
      u.decide = Math.min(u.decide, 0.3);
      u.mover.stop();
    }
    if (sees && this.keepGap(u, tgt.pos, st.speed * 0.8 * dt, ctx.nav)) moving = true;
    if (sees) u.mover.turnTowards(tgt.pos, dt);
    u.state = sees ? 'engage' : moving ? 'advance' : 'cover';

    // Schießen
    const ready = u.stagger <= 0 && sees && dist <= st.range && u.aim >= this.cfg.reactionTime && u.fireCooldown <= 0;
    const blocked = ready ? this.lineBlocked(u, eye, tgt.pos, ctx) : null;
    if (blocked) {
      // Nicht durch Unbeteiligte oder Kameraden schießen: kurz warten und eine andere Stellung suchen
      u.fireCooldown = 0.35;
      if (blocked === 'civilian') this.call('holdFire', u);
      if (blocked === 'civilian' && u.role !== 'shield' && u.task !== 'hold' && u.decide <= 0) {
        u.goal = null;
        u.cover = null;
      }
    } else if (ready) {
      const acc = st.accuracy * (this.stage >= 4 ? 1.25 : 1) * (moving ? 0.6 : 1) * (u.suppressed > 0 ? 0.6 : 1);
      const p = hitChance({
        accuracy: acc, shooter: eye, target: tgt.pos,
        targetMoving: tgt.moving, targetCrouched: tgt.stance === 'crouch',
      });
      const hit = ctx.rng.next() < p;
      const to = hit ? { ...tgt.pos } : missPoint(eye, tgt.pos, ctx.rng);
      this.events.push({ type: 'shot', by: u.id, from: eye, to, hit: hit ? 'player' : null });
      if (hit) this.events.push({ type: 'playerHit', damage: st.damage, by: u.id, ...(ctx.targets ? { target: ti } : {}) });
      u.fireCooldown = st.fireInterval * ctx.rng.range(0.85, 1.25);
    }

    // Blendgranate: Spieler hat sich versteckt → herausdrängen
    if (u.flashbangs > 0 && target && !guarded && u.unseen > 2 && u.unseen < 6) {
      const d = distanceXZ(u.pos, target);
      if (d >= 3 && d <= 14) {
        u.flashbangs--;
        const pos = vec3(target.x, target.y + 0.3, target.z);
        this.flashbangs.push({ pos, fuse: 1.2 });
        this.events.push({ type: 'flashbangThrown', pos: { ...pos } });
        this.call('flash', u, true);
      }
    }
  }

  /** Geiseln melden, sobald eine Einheit sie zum ersten Mal sieht (je Einheit nur alle halbe Sekunde geprüft). */
  private spotHostages(u: PoliceUnit, eye: Vec3, ctx: PoliceContext): void {
    if (!ctx.bystanders?.length || Math.floor((this.sinceAlarm + ctx.dt) * 2) === Math.floor(this.sinceAlarm * 2)) return;
    for (const b of ctx.bystanders) {
      if (!b.tied) continue;
      const key = `${b.pos.x.toFixed(1)}|${b.pos.z.toFixed(1)}`;
      if (this.hostagesSeen.has(key) || distance(eye, b.pos) > 16 || !ctx.los(eye, vec3(b.pos.x, b.pos.y + 0.8, b.pos.z))) continue;
      this.hostagesSeen.add(key);
      this.call('hostage', u, true);
    }
  }

  /**
   * Deckungspunkt rund um das Ziel: der Spieler (Augenhöhe) sieht einen geduckten Polizisten dort nicht.
   * Bevorzugt Halbdeckung (stehend schießen möglich), kurze Wege, freie Plätze; Flanke = andere Seite.
   */
  private findCover(u: PoliceUnit, target: Vec3, ctx: PoliceContext, minR: number, maxR: number): Vec3 | null {
    const eye = playerEyeAt(target, ctx.nav);
    const front = this.units.filter((x) => x.alive && x.task === 'assault' && x !== u);
    const frontRef = front.length > 0 ? front[0].pos : this.entries[0];
    const frontBearing = Math.atan2(frontRef.x - target.x, frontRef.z - target.z);
    let best: Vec3 | null = null;
    let bestScore = Infinity;
    // Raster aus 24 Richtungen × Abstandsringen (Deckung hinter niedrigen Kisten ist schmal)
    const candidates: { a: number; p: Vec3 }[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + ctx.rng.range(-0.08, 0.08);
      for (let r = minR; r <= maxR; r += 0.8) {
        candidates.push({ a, p: vec3(target.x + Math.sin(a) * r, target.y, target.z + Math.cos(a) * r) });
      }
    }
    for (const { a, p } of candidates) {
      if (!ctx.nav.isWalkable(p)) continue;
      if (ctx.los(eye, vec3(p.x, p.y + 1.0, p.z))) continue; // geduckt sichtbar = keine Deckung
      const canShoot = ctx.los(eye, vec3(p.x, p.y + 1.6, p.z));
      let score = distanceXZ(u.pos, p) + (canShoot ? 0 : 4);
      if (canShoot && (ctx.bystanders ?? []).some((b) => nearLine(p, target, b.pos))) score += 8;
      // belegte Plätze ausschließen, nahe Nachbarn meiden
      const taken = this.units.some(
        (o) => o !== u && o.alive && ((o.goal && distanceXZ(o.goal, p) < 1.0) || distanceXZ(o.pos, p) < 0.9),
      );
      if (taken) continue;
      if (this.units.some((o) => o !== u && o.alive && o.goal && distanceXZ(o.goal, p) < 2)) score += 4;
      const diff = Math.abs(wrapAngle(a - frontBearing));
      if (u.task === 'flank') score += diff < (70 * Math.PI) / 180 ? 10 : 0;
      else score += diff * 1.5;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  /** Weicht vor dem Spieler zurück, wenn der Abstand zu klein ist; ist hinten kein Platz, zur Seite. */
  private keepGap(u: PoliceUnit, player: Vec3, step: number, nav: NavGrid): boolean {
    if (distanceXZ(u.pos, player) >= POLICE_MIN_GAP || u.approach.length) return false;
    const away = normalizeXZ(sub(u.pos, player));
    const base = Math.hypot(away.x, away.z) > 0.01 ? Math.atan2(away.x, away.z) : 0;
    for (const turn of [0, 0.7, -0.7, 1.3, -1.3]) {
      const a = base + turn;
      const probe = vec3(u.pos.x + Math.sin(a) * 0.35, u.pos.y, u.pos.z + Math.cos(a) * 0.35);
      if (!nav.isWalkable(probe)) continue;
      u.mover.pos = vec3(u.pos.x + Math.sin(a) * step, u.pos.y, u.pos.z + Math.cos(a) * step);
      return true;
    }
    return false;
  }

  /** Einheiten schieben sich auseinander, statt ineinander zu stehen. */
  private separate(ctx: PoliceContext): void {
    const alive = this.aliveUnits();
    const minDist = 0.75;
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i].mover;
        const b = alive[j].mover;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        if (d >= minDist || Math.abs(b.pos.y - a.pos.y) > 1.5) continue;
        const nx = d > 1e-4 ? dx / d : 1;
        const nz = d > 1e-4 ? dz / d : 0;
        const push = Math.min((minDist - d) / 2, 2 * ctx.dt);
        const pa = vec3(a.pos.x - nx * push, a.pos.y, a.pos.z - nz * push);
        const pb = vec3(b.pos.x + nx * push, b.pos.y, b.pos.z + nz * push);
        if (ctx.nav.isWalkable(pa)) a.pos = pa;
        if (ctx.nav.isWalkable(pb)) b.pos = pb;
      }
    }
  }

  private updateFlashbangs(ctx: PoliceContext): void {
    for (let i = this.flashbangs.length - 1; i >= 0; i--) {
      const f = this.flashbangs[i];
      f.fuse -= ctx.dt;
      if (f.fuse > 0) continue;
      this.flashbangs.splice(i, 1);
      targetsOf(ctx).forEach((t, i) => {
        const d = distance(f.pos, t.pos);
        const seen = d < 8 && ctx.los(vec3(f.pos.x, f.pos.y + 0.2, f.pos.z), t.pos);
        this.events.push({ type: 'flashbang', pos: { ...f.pos }, strength: seen ? 1 - d / 8 : 0, ...(ctx.targets ? { target: i } : {}) });
      });
    }
  }
}

/** Ungefähre Bodenhöhe zu einem Punkt in Körper- oder Augenhöhe (genau rechnet es die Navigation aus). */
/** Liegt `p` zwischen `a` und `b` nah an der Linie (Grundriss, gleiche Etage)? */
function nearLine(a: Vec3, b: Vec3, p: Vec3): boolean {
  if (Math.abs(p.y - b.y) > 2.2) return false;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l2 = dx * dx + dz * dz;
  if (l2 < 0.01) return false;
  const t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2;
  if (t <= 0.02 || t >= 0.97) return false;
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) < LINE_CLEARANCE;
}

const feetOf = (p: Vec3): Vec3 => vec3(p.x, Math.abs(p.y) < 2.5 ? 0 : p.y - 1, p.z);

function targetsOf(ctx: PoliceContext): PoliceTarget[] {
  return ctx.targets?.length ? ctx.targets : [{ pos: ctx.playerPos, stance: ctx.playerStance, moving: ctx.playerMoving }];
}

function playerEyeAt(p: Vec3, nav: NavGrid): Vec3 {
  return vec3(p.x, nav.groundY(p) + 1.5, p.z);
}

