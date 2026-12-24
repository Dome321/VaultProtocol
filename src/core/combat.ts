import type { MutationEffect, WeaponId } from './weapons';
import { add, clamp, distance, normalize, scale, sub, vec3, type Rng, type Vec3 } from './math';

/**
 * Kampf-Grundlagen: Spielerzustand (Leben, Munition, Blendung), Waffe, Trefferprüfung.
 * Ziele sind senkrechte Zylinder (Füße bei pos.y = 0).
 */

export interface WeaponConfig {
  damage: number;
  /** Sekunden zwischen zwei Schüssen. */
  interval: number;
  magazine: number;
  reloadTime: number;
  /** Streuung (Radiant). */
  spread: number;
  range: number;
  /** Hörweite des Schusses (mit Schalldämpfer kleiner). */
  noiseRadius: number;
  /** Waffe aus dem Katalog (`weapons.ts`), fehlt bei der einfachen Dienstpistole der Tests. */
  id?: WeaponId;
  /** Kugeln je Schuss (Schrot). */
  pellets?: number;
  /** Halbautomatik: jeder Schuss braucht einen neuen Abzug. */
  semi?: boolean;
  /** Lauftempo mit der Waffe in der Hand (Faktor). */
  mobility?: number;
  /** Streuung beim Zielen (Faktor). */
  aimFactor?: number;
  /** Vergrößerung beim Zielen. */
  zoom?: number;
  mutation?: MutationEffect;
  /** Messer: schlägt statt zu schießen, `range` ist die Armlänge. */
  melee?: {
    /** Halber Öffnungswinkel des Schlags (Radiant). */
    arc: number;
    /** Dauer beim Überwältigen (Faktor). */
    takedown: number;
    /** Trifft alle im Bogen statt nur den Nächsten. */
    sweep?: boolean;
  };
}

/** Waffenwechsel dauert so lange (Sekunden). */
export const SWITCH_TIME = 0.45;
/** Lauftempo beim Zielen (Faktor). */
export const AIM_SPEED = 0.6;

/** Eine mitgeführte Waffe mit ihrer Munition. */
export interface CarriedWeapon {
  readonly config: WeaponConfig;
  ammo: number;
  reserve: number;
}

export const PISTOL: WeaponConfig = {
  damage: 34, interval: 0.28, magazine: 12, reloadTime: 1.6, spread: 0.012, range: 40, noiseRadius: 40,
};

/** Erholung beginnt nach so vielen Sekunden ohne Treffer und reicht bis zu diesem Anteil. */
const RECOVER_AFTER = 5;
const RECOVER_TO = 0.7;

/** Schalldämpfer: leiser, etwas weniger Schaden. */
export function withSilencer(w: WeaponConfig): WeaponConfig {
  return { ...w, damage: Math.round(w.damage * 0.85), noiseRadius: 8 };
}

export class PlayerState {
  health: number;
  /** Mitgeführte Waffen (Hauptwaffe zuerst) und die gerade benutzte. */
  readonly weapons: CarriedWeapon[];
  active = 0;
  /** Zielt gerade (rechte Maustaste). */
  aiming = false;
  /** Abzug war im letzten Schritt gedrückt (für Halbautomatik). */
  triggerHeld = false;
  /** Sammler für das selbstfüllende Magazin. */
  private regen = 0;
  /** Verbleibende Nachladezeit (0 = bereit). */
  reloading = 0;
  /** Verbleibende Blendung in Sekunden. */
  flashed = 0;
  cooldown = 0;

  constructor(
    weapon: WeaponConfig | readonly WeaponConfig[],
    reserveMags = 4,
    /** 100, mit Schutzweste 150. */
    readonly maxHealth = 100,
  ) {
    this.health = maxHealth;
    const list = Array.isArray(weapon) ? (weapon as readonly WeaponConfig[]) : [weapon as WeaponConfig];
    this.weapons = list.map((config) => ({ config, ammo: config.magazine, reserve: config.magazine * reserveMags }));
  }

  get weapon(): WeaponConfig {
    return this.weapons[this.active].config;
  }

  get ammo(): number {
    return this.weapons[this.active].ammo;
  }

  set ammo(n: number) {
    this.weapons[this.active].ammo = n;
  }

  get reserve(): number {
    return this.weapons[this.active].reserve;
  }

  set reserve(n: number) {
    this.weapons[this.active].reserve = n;
  }

  /** Leere Hände: die Waffe steckt weg, `active` merkt sich die zuletzt benutzte. */
  unarmed = false;

  /** Waffe wegstecken. */
  holster(): boolean {
    if (this.unarmed || !this.alive) return false;
    this.unarmed = true;
    this.reloading = 0;
    return true;
  }

  /** Waffe wechseln oder ziehen (bricht das Nachladen ab). */
  switchTo(index: number): boolean {
    if ((index === this.active && !this.unarmed) || !this.weapons[index] || !this.alive) return false;
    this.unarmed = false;
    this.active = index;
    this.reloading = 0;
    this.regen = 0;
    this.cooldown = SWITCH_TIME;
    return true;
  }

  get magazine(): number {
    return this.weapon.magazine;
  }

  get alive(): boolean {
    return this.health > 0;
  }

  /** Zeit fortschreiben; gibt true zurück, wenn ein Nachladen gerade fertig wurde. */
  tick(dt: number): boolean {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.flashed = Math.max(0, this.flashed - dt);
    this.sinceHit += dt;
    const full = this.maxHealth * RECOVER_TO;
    if (this.recover > 0 && this.alive && this.sinceHit > RECOVER_AFTER && this.health < full) this.health = Math.min(full, this.health + this.recover * dt);
    const m = this.weapon.mutation;
    if (m?.kind === 'regen' && this.reloading === 0 && this.ammo < this.weapon.magazine) {
      this.regen += dt;
      while (this.regen >= m.every && this.ammo < this.weapon.magazine) {
        this.regen -= m.every;
        this.ammo++;
      }
    }
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        this.reloading = 0;
        const take = Math.min(this.weapon.magazine - this.ammo, this.reserve);
        this.ammo += take;
        this.reserve -= take;
        return true;
      }
    }
    return false;
  }

  startReload(): boolean {
    if (this.reloading > 0 || this.ammo >= this.weapon.magazine || this.reserve <= 0) return false;
    this.reloading = this.weapon.reloadTime;
    return true;
  }

  /** Versucht zu feuern (verbraucht Munition). */
  tryFire(): boolean {
    if (this.cooldown > 0 || this.reloading > 0 || this.ammo <= 0 || !this.alive) return false;
    if (!this.weapon.melee) this.ammo--;
    this.cooldown = this.weapon.interval;
    return true;
  }

  /** Erholung (Lebenspunkte je Sekunde), sobald man einige Sekunden nicht getroffen wurde; füllt nur bis zu einem Teil. */
  recover = 0;
  private sinceHit = 0;

  /** Unverwundbar (nur durch Admin-Eingriff im Koop). */
  invincible = false;

  /** Leben zurückgeben (Mutation „Adrenalin“). */
  heal(amount: number): void {
    if (this.alive) this.health = Math.min(this.maxHealth, this.health + amount);
  }

  damage(amount: number): void {
    if (this.invincible) return;
    this.sinceHit = 0;
    this.health = Math.max(0, this.health - amount);
  }
}

export interface ShotTarget {
  id: string;
  kind: 'police' | 'guard' | 'civilian';
  /** Fußpunkt */
  pos: Vec3;
  radius: number;
  height: number;
}

/** Abstand entlang des Strahls bis zum Zylinder oder null. */
export function rayCylinder(origin: Vec3, dir: Vec3, t: ShotTarget): number | null {
  const ox = origin.x - t.pos.x;
  const oz = origin.z - t.pos.z;
  const a = dir.x * dir.x + dir.z * dir.z;
  if (a < 1e-9) return null;
  const b = 2 * (ox * dir.x + oz * dir.z);
  const c = ox * ox + oz * oz - t.radius * t.radius;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  for (const d of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
    if (d < 0) continue;
    const y = origin.y + dir.y * d;
    if (y >= t.pos.y && y <= t.pos.y + t.height) return d;
  }
  return null;
}

export interface ShotResult {
  to: Vec3;
  target: ShotTarget | null;
}

/** Ab diesem Anteil der Körperhöhe zählt ein Treffer als Kopftreffer. */
export const HEAD_FROM = 0.83;
export const HEAD_DAMAGE = 2;

/** Trifft der Strahl bei `at` den Kopf? */
export const isHeadshot = (at: Vec3, t: ShotTarget): boolean => at.y >= t.pos.y + t.height * HEAD_FROM;

/**
 * Schuss entlang dir (normalisiert): nächstes Ziel mit freier Sichtlinie, sonst der Wandtreffer
 * (per Halbierungssuche über die Sichtlinien-Funktion) bzw. das Reichweitenende.
 */
export function resolveShot(
  origin: Vec3,
  dir: Vec3,
  targets: readonly ShotTarget[],
  los: (a: Vec3, b: Vec3) => boolean,
  range: number,
): ShotResult {
  const hits = targets
    .map((t) => ({ t, d: rayCylinder(origin, dir, t) }))
    .filter((h): h is { t: ShotTarget; d: number } => h.d !== null && h.d <= range)
    .sort((x, y) => x.d - y.d);
  for (const h of hits) {
    const p = add(origin, scale(dir, h.d));
    if (los(origin, add(origin, scale(dir, Math.max(0, h.d - 0.05))))) return { to: p, target: h.t };
  }
  // Wandtreffer suchen
  const end = add(origin, scale(dir, range));
  if (los(origin, end)) return { to: end, target: null };
  let lo = 0;
  let hi = range;
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    if (los(origin, add(origin, scale(dir, mid)))) lo = mid;
    else hi = mid;
  }
  return { to: add(origin, scale(dir, lo)), target: null };
}

/** Alle Ziele auf dem Strahl bis zur nächsten Wand (Durchschlag), nächstes zuerst. */
export function resolvePierce(
  origin: Vec3,
  dir: Vec3,
  targets: readonly ShotTarget[],
  los: (a: Vec3, b: Vec3) => boolean,
  range: number,
): { to: Vec3; targets: ShotTarget[] } {
  const wall = resolveShot(origin, dir, [], los, range).to;
  const reach = distance(origin, wall) + 0.05;
  const hit = targets
    .map((t) => ({ t, d: rayCylinder(origin, dir, t) }))
    .filter((h): h is { t: ShotTarget; d: number } => h.d !== null && h.d <= reach)
    .sort((x, y) => x.d - y.d)
    .map((h) => h.t);
  return { to: wall, targets: hit };
}

/** Alle Ziele in Armlänge vor dem Spieler, das nächste zuerst. */
export function resolveMelee(
  origin: Vec3,
  dir: Vec3,
  targets: readonly ShotTarget[],
  los: (a: Vec3, b: Vec3) => boolean,
  range: number,
  arc: number,
): ShotTarget[] {
  const flat = Math.hypot(dir.x, dir.z) || 1;
  return targets
    .map((t) => {
      const dx = t.pos.x - origin.x;
      const dz = t.pos.z - origin.z;
      const d = Math.hypot(dx, dz);
      return { t, d: Math.max(0, d - t.radius), cos: d < 0.01 ? 1 : (dx * dir.x + dz * dir.z) / (d * flat) };
    })
    .filter((h) => h.d <= range && h.cos >= Math.cos(arc) && Math.abs(origin.y - (h.t.pos.y + h.t.height * 0.6)) < 1.6 && los(origin, targetCenter(h.t)))
    .sort((a, b) => a.d - b.d)
    .map((h) => h.t);
}

/** Mitte eines Ziels (für Sprungblitz, Explosion, Zielsuche). */
export const targetCenter = (t: ShotTarget): Vec3 => vec3(t.pos.x, t.pos.y + t.height * 0.6, t.pos.z);

/** Zielsuche: Richtung zum nächstliegenden sichtbaren Gegner im Kegel, sonst unverändert. */
export function homeIn(
  origin: Vec3,
  dir: Vec3,
  targets: readonly ShotTarget[],
  los: (a: Vec3, b: Vec3) => boolean,
  range: number,
  cone: number,
): Vec3 {
  let best = dir;
  let bestDot = Math.cos(cone);
  for (const t of targets) {
    const c = targetCenter(t);
    if (distance(origin, c) > range) continue;
    const to = normalize(sub(c, origin));
    const dot = to.x * dir.x + to.y * dir.y + to.z * dir.z;
    if (dot > bestDot && los(origin, c)) {
      bestDot = dot;
      best = to;
    }
  }
  return best;
}

/** Streuung: Richtung um einen kleinen Zufallswinkel verdrehen. */
export function spreadDir(dir: Vec3, spread: number, rng: Rng): Vec3 {
  return normalize(vec3(dir.x + rng.range(-spread, spread), dir.y + rng.range(-spread, spread), dir.z + rng.range(-spread, spread)));
}

export interface IncomingFire {
  accuracy: number;
  shooter: Vec3;
  target: Vec3;
  targetMoving: boolean;
  targetCrouched: boolean;
}

/** Trefferwahrscheinlichkeit eines Polizeischusses auf den Spieler. */
export function hitChance(f: IncomingFire): number {
  const d = distance(f.shooter, f.target);
  let p = f.accuracy * clamp(1.25 - d / 22, 0.15, 1);
  if (f.targetMoving) p *= 0.7;
  if (f.targetCrouched) p *= 0.8;
  return clamp(p, 0, 0.95);
}

/** Fehlschuss-Endpunkt: knapp neben dem Ziel. */
export function missPoint(shooter: Vec3, target: Vec3, rng: Rng): Vec3 {
  const dir = normalize(sub(target, shooter));
  const side = vec3(-dir.z, 0, dir.x);
  return add(add(target, scale(side, rng.range(-0.9, 0.9))), vec3(0, rng.range(-0.4, 0.6), 0));
}
