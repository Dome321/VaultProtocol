import { distanceXZ, vec3, type Vec3 } from './math';
import { Mover } from './mover';
import type { PathFn } from './guard';
import { DEFAULT_VISION, visibilityRate, type VisionConfig } from './perception';

/**
 * KI-Komplize (Meilenstein 5): folgt geduckt, wartet, trägt Beute zum Fluchtpunkt oder lenkt Wachen ab.
 * Reine Logik – die Session liefert Taschen, Fluchtzonen und Sicht der Wachen. Vertrag: docs/vertrag_m5.md §12.
 */
export type CrewCommand = 'follow' | 'hold' | 'carry' | 'distract' | 'jamCamera';

/** Was der Komplize gerade tut. `fetch` = geht zur Tasche, `returning` = abgeliefert, kommt zurück zum Spieler. */
export type CrewState = 'follow' | 'hold' | 'fetch' | 'carry' | 'returning' | 'down';

/** Minimale Taschen-Sicht (kompatibel zu `LootBag`). */
export interface CrewBag {
  id: string;
  pos: Vec3;
}

export interface CrewZone {
  pos: Vec3;
  radius: number;
}

export interface CrewContext<B extends CrewBag> {
  playerPos: Vec3;
  /** Am Boden liegende Taschen. */
  bags: B[];
  /** Fluchtzonen (Hauptfluchtpunkt + freigeschaltete Wege). */
  zones: CrewZone[];
  /** Darf sie aufrecht aufholen? (Session: keine wache Wache in der Nähe oder ohnehin Lautphase.) Standard: nein. */
  safeToRun?: boolean;
}

export type CrewResult<B> =
  | { type: 'pickedUp'; bag: B }
  | { type: 'delivered'; bag: B }
  | { type: 'noBag' }
  | { type: 'unreachable' }
  | { type: 'noise'; at: Vec3 }
  /** Kamera-Störung angefordert (Session sucht die Kamera). */
  | { type: 'jam' };

export const CREW_SPEED = 1.7;
/** Aufrecht aufholen (m/s) und ab welchem Abstand (m). */
export const CREW_RUN_SPEED = 3.0;
export const CREW_CATCHUP_DIST = 6;
export const CREW_FOLLOW_DIST = 1.8;
/** Taschen in diesem Umkreis um den Komplizen nimmt er auf „Tragen“-Befehl. */
export const CREW_PICKUP_RANGE = 4;
/** Ablenkung: Geräusch-Radius am Standort des Komplizen. */
export const CREW_DISTRACT_RADIUS = 8;
/** Entdeckungsbalken sinkt pro Sekunde, wenn keine Wache hinsieht. */
const EXPOSURE_DECAY = 0.25;
export const CREW_MAX_HEALTH = 100;
/** Gesundheit nach dem Wiederbeleben. */
export const CREW_REVIVE_HEALTH = 50;

/** Greifweite beim Aufnehmen einer Tasche. */
const PICKUP_REACH = 1.2;

export class Companion<B extends CrewBag = CrewBag> {
  state: CrewState = 'follow';
  bag: B | null = null;
  /** Entdeckungsbalken 0..1 über alle Wachen; bei 1 ist der Komplize entdeckt. */
  exposure = 0;
  health = CREW_MAX_HEALTH;
  private readonly mover: Mover;
  private holdAt: Vec3;
  private carryTarget: Vec3 | null = null;
  private fetchBag: B | null = null;
  /** Läuft gerade aufrecht (Aufholen) statt geduckt. */
  upright = false;

  constructor(
    readonly id: string,
    readonly name: string,
    pos: Vec3,
    pathFn: PathFn,
  ) {
    this.mover = new Mover({ ...pos }, vec3(0, 0, 1), pathFn);
    this.holdAt = { ...pos };
  }

  get pos(): Vec3 {
    return this.mover.pos;
  }

  get facing(): Vec3 {
    return this.mover.facing;
  }

  get moving(): boolean {
    return this.mover.path.length > 0;
  }

  /** Befehl ausführen. Liefert sofortige Ergebnisse (z. B. aufgenommene Tasche, Geräusch). */
  get down(): boolean {
    return this.state === 'down';
  }

  /**
   * Treffer einstecken. Bei 0 geht sie zu Boden und lässt die getragene Tasche fallen (Rückgabe), sonst null.
   */
  hit(damage: number): { downed: boolean; dropped: B | null } {
    if (this.down) return { downed: false, dropped: null };
    this.health = Math.max(0, this.health - damage);
    if (this.health > 0) return { downed: false, dropped: null };
    this.state = 'down';
    this.upright = false;
    this.mover.path = [];
    this.fetchBag = null;
    const dropped = this.bag;
    if (dropped) dropped.pos = vec3(this.pos.x, this.pos.y + 0.25, this.pos.z);
    this.bag = null;
    return { downed: true, dropped };
  }

  revive(): void {
    if (!this.down) return;
    this.health = CREW_REVIVE_HEALTH;
    this.state = 'follow';
  }

  command(cmd: CrewCommand, ctx: CrewContext<B>): CrewResult<B>[] {
    const out: CrewResult<B>[] = [];
    if (this.down) return out;
    if (cmd === 'follow') {
      this.state = this.bag ? 'carry' : 'follow';
    } else if (cmd === 'hold') {
      // Auch mit Tasche: anhalten und behalten; „folgen“ setzt das Tragen fort
      this.state = 'hold';
      this.carryTarget = null;
      this.holdAt = { ...this.pos };
    } else if (cmd === 'jamCamera') {
      // Ausführung in der Session (braucht Kameras + Sichtlinie); hier nur Gültigkeit
      out.push({ type: 'jam' });
    } else if (cmd === 'distract') {
      out.push({ type: 'noise', at: { ...this.pos } });
      this.state = 'hold';
      this.carryTarget = null;
      this.holdAt = { ...this.pos };
    } else if (!this.bag) {
      // Nächste Tasche in Reichweite (Komplize oder Spieler)
      const near = ctx.bags
        .filter((b) => distanceXZ(b.pos, this.pos) <= CREW_PICKUP_RANGE || distanceXZ(b.pos, ctx.playerPos) <= CREW_PICKUP_RANGE)
        .sort((a, b) => distanceXZ(a.pos, this.pos) - distanceXZ(b.pos, this.pos))[0];
      if (!near) {
        out.push({ type: 'noBag' });
      } else if (distanceXZ(near.pos, this.pos) <= PICKUP_REACH) {
        out.push(this.take(near));
      } else {
        this.fetchBag = near;
        this.state = 'fetch';
      }
    }
    return out;
  }

  update(dt: number, ctx: CrewContext<B>): CrewResult<B>[] {
    const out: CrewResult<B>[] = [];
    if (this.down) return out;
    if (this.state !== 'follow' && this.state !== 'returning') this.upright = false;
    if (this.state === 'follow' || this.state === 'returning') {
      const gap = distanceXZ(this.pos, ctx.playerPos);
      // Aufholen: weit zurück und niemand in der Nähe → aufrecht; nah dran wieder geduckt (Hysterese)
      if (ctx.safeToRun && gap > CREW_CATCHUP_DIST) this.upright = true;
      else if (!ctx.safeToRun || gap < CREW_FOLLOW_DIST + 1) this.upright = false;
      if (gap > CREW_FOLLOW_DIST) this.mover.moveTo(ctx.playerPos, this.upright ? CREW_RUN_SPEED : CREW_SPEED, dt);
      else {
        this.mover.path = [];
        if (this.state === 'returning') this.state = 'follow';
      }
    } else if (this.state === 'hold') {
      if (distanceXZ(this.pos, this.holdAt) > 0.2) this.mover.moveTo(this.holdAt, CREW_SPEED, dt);
    } else if (this.state === 'fetch') {
      const bag = this.fetchBag;
      // Tasche inzwischen weg (Spieler hat sie genommen) → wieder folgen
      if (!bag || !ctx.bags.includes(bag)) {
        this.fetchBag = null;
        this.state = 'follow';
      } else if (distanceXZ(this.pos, bag.pos) <= PICKUP_REACH) {
        out.push(this.take(bag));
      } else if (this.mover.moveTo(bag.pos, CREW_SPEED, dt) === 'unreachable') {
        // Nicht erreichbar: aufgeben und wieder folgen (einmal melden)
        this.fetchBag = null;
        this.state = 'follow';
        out.push({ type: 'unreachable' });
      }
    } else if (this.state === 'carry' && this.bag) {
      const zone = this.nearestZone(ctx.zones);
      this.carryTarget ??= zone ? { ...zone.pos } : null;
      if (!zone || !this.carryTarget) return out;
      const res = this.mover.moveTo(this.carryTarget, CREW_SPEED * 0.85, dt);
      if (res === 'unreachable') {
        // Kein Weg zum Fluchtpunkt: mit Tasche stehen bleiben, bis der Spieler neu befiehlt (einmal melden)
        this.state = 'hold';
        this.carryTarget = null;
        this.holdAt = { ...this.pos };
        out.push({ type: 'unreachable' });
        return out;
      }
      if (distanceXZ(this.pos, zone.pos) <= zone.radius) {
        const bag = this.bag;
        bag.pos = vec3(this.pos.x, this.pos.y + 0.25, this.pos.z);
        this.bag = null;
        this.carryTarget = null;
        this.state = 'returning';
        out.push({ type: 'delivered', bag });
      }
    }
    if (this.bag) this.bag.pos = vec3(this.pos.x, this.pos.y + 0.9, this.pos.z);
    return out;
  }

  /**
   * Entdeckungsbalken fortschreiben. `observers` = Wachen mit Augenposition, Blickrichtung und Sichtlinien-Ergebnis.
   * Gibt die ID der Wache zurück, die den Komplizen entdeckt hat, sonst null.
   */
  updateExposure(
    dt: number,
    lightLevel: number,
    observers: { id: string; eye: Vec3; facing: Vec3; hasLineOfSight: () => boolean; vision?: VisionConfig }[],
  ): string | null {
    const target = vec3(this.pos.x, this.upright ? 1.1 : 0.55, this.pos.z);
    let best = 0;
    let bestId: string | null = null;
    for (const o of observers) {
      const vision = o.vision ?? DEFAULT_VISION;
      // Billige Vorprüfung (Reichweite/Winkel) mit angenommener Sicht, erst dann der teure Raycast
      const input = { observerPos: o.eye, observerFacing: o.facing, targetPos: target, targetStance: this.upright ? ('stand' as const) : ('crouch' as const), lightLevel, hasLineOfSight: true };
      if (visibilityRate(input, vision) <= 0 || !o.hasLineOfSight()) continue;
      const rate = visibilityRate(input, vision) * (this.moving ? 1 : 0.7);
      if (rate > best) {
        best = rate;
        bestId = o.id;
      }
    }
    this.exposure = best > 0 ? Math.min(1, this.exposure + best * dt) : Math.max(0, this.exposure - EXPOSURE_DECAY * dt);
    return this.exposure >= 1 ? bestId : null;
  }

  private take(bag: B): CrewResult<B> {
    this.fetchBag = null;
    this.bag = bag;
    this.state = 'carry';
    this.carryTarget = null;
    return { type: 'pickedUp', bag };
  }

  private nearestZone(zones: CrewZone[]): CrewZone | null {
    return [...zones].sort((a, b) => distanceXZ(a.pos, this.pos) - distanceXZ(b.pos, this.pos))[0] ?? null;
  }
}
