import { angleXZ, clamp, distance, sub, type Vec3 } from './math';

/**
 * Graduelle Wahrnehmung: Statt Sofort-Alarm füllt sich ein Entdeckungsbalken (0..1).
 * Die Füllrate hängt von Distanz, Sichtwinkel, Haltung und Licht ab.
 */

export type Stance = 'stand' | 'crouch' | 'sprint';

export interface VisionConfig {
  /** Halber Öffnungswinkel des Kernsichtfelds (Radiant). */
  coreHalfAngle: number;
  /** Halber Öffnungswinkel des peripheren Sichtfelds (Radiant). */
  peripheralHalfAngle: number;
  /** Maximale Sichtweite in Metern. */
  range: number;
  /** Füllrate pro Sekunde auf kurzer Distanz bei voller Sichtbarkeit. */
  baseRate: number;
  /** Abbaurate pro Sekunde, wenn der Spieler nicht gesehen wird. */
  decayRate: number;
  /** Ab hier wird die Wache misstrauisch. */
  suspiciousThreshold: number;
}

export const DEFAULT_VISION: VisionConfig = {
  coreHalfAngle: (55 * Math.PI) / 180,
  peripheralHalfAngle: (95 * Math.PI) / 180,
  range: 16,
  baseRate: 1.1,
  decayRate: 0.2,
  suspiciousThreshold: 0.35,
};

export const STANCE_FACTOR: Record<Stance, number> = {
  crouch: 0.45,
  stand: 1,
  sprint: 1.35,
};

export interface VisionInput {
  observerPos: Vec3;
  observerFacing: Vec3;
  targetPos: Vec3;
  targetStance: Stance;
  /** Lichtstärke am Ziel, 0 (stockdunkel) .. 1 (hell). */
  lightLevel: number;
  /** Ergebnis eines Raycasts aus dem Renderer/der Physik. */
  hasLineOfSight: boolean;
}

/**
 * Wie schnell (pro Sekunde) sich der Entdeckungsbalken füllt. 0 = nicht sichtbar.
 */
export function visibilityRate(input: VisionInput, cfg: VisionConfig = DEFAULT_VISION): number {
  if (!input.hasLineOfSight) return 0;
  const dist = distance(input.observerPos, input.targetPos);
  if (dist > cfg.range) return 0;

  const angle = angleXZ(input.observerFacing, sub(input.targetPos, input.observerPos));
  let angleFactor: number;
  if (angle <= cfg.coreHalfAngle) angleFactor = 1;
  else if (angle <= cfg.peripheralHalfAngle) angleFactor = 0.3;
  else return 0;

  // Nah = schnell, am Rand der Sichtweite = sehr langsam (quadratischer Abfall).
  const distFactor = clamp(1 - dist / cfg.range, 0, 1) ** 2 * 2.2 + 0.05;
  const light = clamp(0.15 + 0.85 * input.lightLevel, 0, 1);
  return cfg.baseRate * angleFactor * distFactor * STANCE_FACTOR[input.targetStance] * light;
}

/** Schreitet den Entdeckungsbalken fort und gibt den neuen Wert (0..1) zurück. */
export function stepDetection(current: number, rate: number, dt: number, cfg: VisionConfig = DEFAULT_VISION): number {
  if (rate > 0) return clamp(current + rate * dt, 0, 1);
  return clamp(current - cfg.decayRate * dt, 0, 1);
}

/** Geräusch, das von Spieler oder Umgebung ausgeht. */
export interface NoiseEvent {
  pos: Vec3;
  /** Hörweite in Metern. */
  radius: number;
  source: 'footstep' | 'sprint' | 'door' | 'gunshot' | 'tool' | 'scuffle' | 'power' | 'shout' | 'throw';
}

export const NOISE_RADIUS: Record<NoiseEvent['source'], number> = {
  footstep: 2.5,
  sprint: 7,
  door: 6,
  tool: 9,
  scuffle: 3.5,
  gunshot: 40,
  /** Stromausfall: Wachen in der Nähe sehen am Stromkasten nach. */
  power: 14,
  /** Anschreien von Zivilisten. */
  shout: 9,
  /** Geworfene Münze/Glas: Ablenkung am Aufschlagort. */
  throw: 7,
};

export function canHear(listenerPos: Vec3, noise: NoiseEvent): boolean {
  return distance(listenerPos, noise.pos) <= noise.radius;
}
