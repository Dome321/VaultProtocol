import type { Rng, Vec3 } from './math';

/**
 * Werkzeuge: Bohrer (läuft von selbst, verklemmt sich gelegentlich) und Dietrich-Minispiel.
 */

export interface DrillConfig {
  /** Sekunden reine Bohrzeit. */
  duration: number;
  /** Bereich, nach wie vielen Laufsekunden er sich verklemmt. */
  jamMin: number;
  jamMax: number;
  noiseRadius: number;
}

export const DEFAULT_DRILL: Omit<DrillConfig, 'duration'> = { jamMin: 8, jamMax: 18, noiseRadius: 10 };
/** Schneidbrenner: verklemmt nie, lauter. */
export const DEFAULT_THERMITE: Omit<DrillConfig, 'duration'> = { jamMin: 1e9, jamMax: 1e9, noiseRadius: 14 };
export const DEFAULT_TORCH: Omit<DrillConfig, 'duration'> = { jamMin: 1e9, jamMax: 1e9, noiseRadius: 12 };

export class DrillJob {
  progress = 0;
  jammed = false;
  done = false;
  private untilJam: number;

  constructor(
    readonly id: string,
    readonly pos: Vec3,
    readonly cfg: DrillConfig,
    private readonly rng: Rng,
  ) {
    this.untilJam = rng.range(cfg.jamMin, cfg.jamMax);
  }

  get running(): boolean {
    return !this.done && !this.jammed;
  }

  /** Gibt 'jammed' oder 'done' zurück, wenn das in diesem Schritt passiert. */
  update(dt: number): 'jammed' | 'done' | null {
    if (!this.running) return null;
    this.progress = Math.min(1, this.progress + dt / this.cfg.duration);
    if (this.progress >= 1) {
      this.done = true;
      return 'done';
    }
    this.untilJam -= dt;
    if (this.untilJam <= 0) {
      this.jammed = true;
      return 'jammed';
    }
    return null;
  }

  fix(): void {
    if (!this.jammed) return;
    this.jammed = false;
    this.untilJam = this.rng.range(this.cfg.jamMin, this.cfg.jamMax);
  }
}

export interface LockpickConfig {
  pins: number;
  /** Breite des Treffer-Fensters (Anteil 0..1). */
  window: number;
  /** Zeiger-Durchläufe pro Sekunde (hin und zurück = 1). */
  speed: number;
}

export const DEFAULT_LOCKPICK: Omit<LockpickConfig, 'pins'> = { window: 0.2, speed: 0.7 };
/** Hacking: schmaleres Fenster, schnellerer Zeiger. */
export const DEFAULT_HACK: Omit<LockpickConfig, 'pins'> = { window: 0.15, speed: 0.9 };

/**
 * Dietrich: Ein Zeiger pendelt 0 → 1 → 0. Drückt der Spieler, während er im Fenster steht,
 * rastet ein Stift ein (neues Fenster). Daneben = ein Stift fällt zurück.
 */
export class LockpickGame {
  /** 'hack' = Hacking-Terminal: gleiche Bedienung, aber Fehlversuche zählen als Rückverfolgung. */
  kind: 'lockpick' | 'hack' = 'lockpick';
  /** Fehlversuche (beim Hacken: nach `maxMisses` wird der Einbruch entdeckt). */
  misses = 0;
  maxMisses = Infinity;
  pinsSet = 0;
  indicator = 0;
  window: [number, number] = [0, 0];
  private t = 0;

  constructor(
    readonly targetId: string,
    readonly cfg: LockpickConfig,
    private readonly rng: Rng,
  ) {
    this.newWindow();
  }

  get pins(): number {
    return this.cfg.pins;
  }

  get done(): boolean {
    return this.pinsSet >= this.cfg.pins;
  }

  update(dt: number): void {
    this.t += dt * this.cfg.speed;
    const phase = this.t % 1;
    this.indicator = phase < 0.5 ? phase * 2 : 2 - phase * 2;
  }

  /** Aktion: true = Stift gesetzt, false = daneben. */
  press(): boolean {
    const [a, b] = this.window;
    if (this.indicator >= a && this.indicator <= b) {
      this.pinsSet++;
      if (!this.done) this.newWindow();
      return true;
    }
    this.pinsSet = Math.max(0, this.pinsSet - 1);
    this.misses++;
    return false;
  }

  private newWindow(): void {
    const w = this.cfg.window;
    const start = this.rng.range(0.05, 0.95 - w);
    this.window = [start, start + w];
  }
}
