import { NO_GEAR, type Gear } from './character';
import type { PlayerState } from './combat';
import { HoldInteraction } from './interaction';
import type { LootBag } from './heist';
import type { Vec3 } from './math';
import type { LockpickGame } from './tools';
import type { WeaponBuild } from './weapons';

/**
 * Ein Crew-Mitglied unter Spielerkontrolle (Koop: bis zu 4). Hält alles, was pro Spieler gilt –
 * Ausrüstung, Beutetaschen-Inventar, Ziele und Pager teilt sich das Team in der `HeistSession`.
 * Vertrag: docs/koop_bauplan.md (K1)
 */
/** Ab so vielen Sekunden ohne Eingabe gilt ein Koop-Mitspieler als weg. */
export const OPERATIVE_GONE_AFTER = 3;

export class Operative {
  /** Letzte bekannte Position (aus der Eingabe). */
  pos: Vec3;
  /** Blickrichtung (0 = −z), nur für die Karte. */
  yaw = 0;
  /** Getragene Beutetasche. */
  carried: LootBag | null = null;
  /** Id der geschulterten bewusstlosen Wache. */
  carriedBody: string | null = null;
  /** Laufendes Dietrich-/Hacking-Minispiel. */
  minigame: LockpickGame | null = null;
  /** Fällt gerade nicht auf (Social Stealth). */
  blendedIn = false;
  /** Restzeit (s), in der man nach Drohungen oder Schüssen als Täter erkannt wird. */
  menace = 0;
  readonly hold = new HoldInteraction();
  /** Lichtschranken, die dieser Spieler gerade berührt. */
  readonly touchingLasers = new Set<string>();
  /** War im letzten Schritt einsatzfähig (für das Ereignis `operativeDown`). */
  wasAlive = true;
  /** Sekunden ohne Eingabe (Koop: Mitspieler getrennt oder noch beim Laden). */
  absentFor = 0;
  /** Lauftempo-Faktor (nur durch Admin-Eingriff verändert). */
  speedFactor = 1;
  /** Wirkung der eigenen Kleidung (Schuhe, Handschuhe, Tragegestell). */
  gear: Readonly<Gear> = NO_GEAR;
  /** Zusammenstellung der Waffen in derselben Reihenfolge wie `state.weapons` (leer: einfache Dienstpistole). */
  builds: readonly WeaponBuild[] = [];

  /** Waffe in der Hand samt Aufsätzen und Tarnung. */
  get build(): WeaponBuild | undefined {
    return this.builds[this.state.active];
  }

  constructor(
    /** Platz in der Crew (0 = Host bzw. Einzelspieler). */
    readonly index: number,
    readonly state: PlayerState,
    start: Vec3,
  ) {
    this.pos = { ...start };
  }

  /** Hat die Partie verlassen: zählt nicht mehr zur Crew, bis wieder Eingaben kommen. */
  get gone(): boolean {
    return this.absentFor >= OPERATIVE_GONE_AFTER;
  }

  get alive(): boolean {
    return this.state.alive;
  }
}

/** Startposition für Crew-Mitglied `index`: nebeneinander um den Missionsstart. */
export function operativeStart(start: Vec3, index: number): Vec3 {
  const offsets = [0, 0.9, -0.9, 1.8];
  return { x: start.x + (offsets[index] ?? index), y: start.y, z: start.z };
}
