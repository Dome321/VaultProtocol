import type { Difficulty } from './difficulty';
import { distanceXZ, vec3, type Vec3 } from './math';
import type { Stance } from './perception';

/**
 * Wandernde Erfassungsbereiche: Suchscheinwerfer (Lichtkegel am Boden, vom Turm geführt) und
 * Patrouillen-Drohnen (fliegen eine Route ab, Kamera blickt nach unten). Steht der Spieler im Kreis
 * und hat das Gerät freie Sicht, füllt sich die Entdeckungsanzeige; voll → Meldung (Funk-Alarm).
 * Vertrag: docs/vertrag_m4.md (Mission 4)
 */

export interface SweeperSpawn {
  /** Gibt es erst ab dieser Schwierigkeit. */
  minDifficulty?: Difficulty;
  id: string;
  /** heat = fester Wärmesensor (Serverraum): braucht keine Sichtlinie, Ducken hilft nicht. */
  /** motion = Infrarot-Bewegungsmelder: erfasst nur Bewegung (geduckt langsamer), Stillstehen baut ab. */
  kind: 'searchlight' | 'drone' | 'heat' | 'motion';
  /** Route des Kreismittelpunkts am Boden (y = 0). Wird hin und zurück (Scheinwerfer) bzw. im Kreis (Drohne) abgefahren. */
  path: Vec3[];
  /** Geschwindigkeit in m/s. */
  speed: number;
  /** Radius des erfassten Kreises am Boden. */
  radius: number;
  /** Höhe der Quelle (Scheinwerfer: Mast-Position separat; Drohne: Flughöhe). */
  height: number;
  /** Scheinwerfer: Standort des Masts (Sichtlinien-Prüfung von hier). Drohne: ignoriert. */
  mast?: Vec3;
  /** Sekunden im Kreis bis zur vollen Anzeige (Standard 1,5). */
  fillTime?: number;
  /** Fällt mit dem Strom aus (Scheinwerfer Standard: true, Drohne: false). */
  powered?: boolean;
}

export type SweeperEvent = { type: 'sweeperSpotted'; id: string } | { type: 'sweeperDisabled'; id: string };

export class Sweeper {
  /** Kreismittelpunkt am Boden. */
  pos: Vec3;
  detection = 0;
  active = true;
  spotted = false;
  private seg = 0;
  private dir = 1;

  /** Kurzform für `spawn.id`. */
  get id(): string {
    return this.spawn.id;
  }

  constructor(readonly spawn: SweeperSpawn) {
    this.pos = { ...spawn.path[0] };
  }

  /** Position der Quelle (für Sicht und Darstellung). */
  get source(): Vec3 {
    const s = this.spawn;
    return s.kind === 'searchlight' && s.mast ? { ...s.mast } : vec3(this.pos.x, s.height, this.pos.z);
  }

  get fillTime(): number {
    return this.spawn.fillTime ?? 1.5;
  }

  disable(): SweeperEvent[] {
    if (!this.active) return [];
    this.active = false;
    this.detection = 0;
    return [{ type: 'sweeperDisabled', id: this.spawn.id }];
  }

  contains(p: Vec3): boolean {
    return this.active && distanceXZ(p, this.pos) <= this.spawn.radius;
  }

  update(
    dt: number,
    player: { pos: Vec3; stance: Stance; moving?: boolean },
    los: (a: Vec3, b: Vec3) => boolean,
  ): SweeperEvent[] {
    if (!this.active) return [];
    this.move(dt);
    // geduckt ist man im Lichtkreis kaum kleiner – nur etwas langsamer erfasst
    const heat = this.spawn.kind === 'heat';
    const motion = this.spawn.kind === 'motion';
    const inside = this.contains(player.pos) && (heat || los(this.source, player.pos)) && (!motion || !!player.moving);
    const crouchFactor = heat ? 1 : motion ? 0.35 : 0.7;
    const rate = (1 / this.fillTime) * (player.stance === 'crouch' ? crouchFactor : 1);
    this.detection = inside ? Math.min(1, this.detection + rate * dt) : Math.max(0, this.detection - 0.5 * dt);
    if (!this.spotted && this.detection >= 1) {
      this.spotted = true;
      return [{ type: 'sweeperSpotted', id: this.spawn.id }];
    }
    return [];
  }

  private move(dt: number): void {
    const path = this.spawn.path;
    if (path.length < 2) return;
    let left = this.spawn.speed * dt;
    const loop = this.spawn.kind === 'drone';
    while (left > 0) {
      const nextIdx = this.seg + this.dir;
      const target = path[((nextIdx % path.length) + path.length) % path.length];
      const d = distanceXZ(this.pos, target);
      if (d > left) {
        this.pos = vec3(this.pos.x + ((target.x - this.pos.x) / d) * left, 0, this.pos.z + ((target.z - this.pos.z) / d) * left);
        return;
      }
      this.pos = { ...target };
      left -= d;
      this.seg = ((nextIdx % path.length) + path.length) % path.length;
      if (!loop && (this.seg === path.length - 1 || this.seg === 0)) this.dir = -this.dir;
    }
  }
}
