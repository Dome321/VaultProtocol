import { DEFAULT_CAMERA, type CameraConfig } from './camera';
import { DEFAULT_GUARD, type GuardConfig } from './guard';

/**
 * Schwierigkeitsgrade: schärfere Wahrnehmung, schnellerer Funk, frühere Polizei, weniger Pager-Ausreden,
 * mehr Schaden – dafür ein Beute-Multiplikator in der Kampagne.
 * Vertrag: docs/vertrag_m5.md (Abschnitt 6)
 */
export type Difficulty = 'normal' | 'hard' | 'pro';

export interface DifficultyConfig {
  label: string;
  /** Multiplikator auf alle Entdeckungsraten (Wachen, Kameras, Sweeper). */
  detection: number;
  /** Multiplikator auf die Funkverzögerung der Wachen und die Reaktionszeit der Kamera-Operatoren. */
  reaction: number;
  /** Sekunden, um die die Polizei früher kommt. */
  policeEarlier: number;
  /** Weniger erlaubte Pager-Antworten. */
  pagersLess: number;
  /** Multiplikator auf erlittenen Schaden. */
  damageTaken: number;
  /** Dehnt die Pausen zwischen den Polizeiwellen. */
  policePace: number;
  /** So viele Polizisten weniger zugleich. */
  policeFewer: number;
  /** Erholung in Lebenspunkten je Sekunde, wenn man eine Weile nicht getroffen wurde. */
  recover: number;
  /** Multiplikator auf die ausgezahlte Beute (Kampagne). */
  loot: number;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  normal: { label: 'Normal', detection: 1, reaction: 1, policeEarlier: 0, pagersLess: 0, damageTaken: 0.8, policePace: 1.3, policeFewer: 3, recover: 7, loot: 1 },
  hard: { label: 'Schwer', detection: 1.45, reaction: 0.8, policeEarlier: 8, pagersLess: 1, damageTaken: 1.2, policePace: 1.2, policeFewer: 1, recover: 3, loot: 1.25 },
  pro: { label: 'Profi', detection: 2.3, reaction: 0.6, policeEarlier: 15, pagersLess: 2, damageTaken: 1.6, policePace: 1, policeFewer: 0, recover: 0, loot: 1.6 },
};

export const isDifficulty = (v: unknown): v is Difficulty => typeof v === 'string' && v in DIFFICULTIES;

export function guardConfigFor(d: Difficulty): GuardConfig {
  const c = DIFFICULTIES[d];
  if (d === 'normal') return DEFAULT_GUARD;
  return {
    ...DEFAULT_GUARD,
    radioDelay: DEFAULT_GUARD.radioDelay * c.reaction,
    challenges: d === 'pro' ? 0 : DEFAULT_GUARD.challenges,
    vision: { ...DEFAULT_GUARD.vision, baseRate: DEFAULT_GUARD.vision.baseRate * c.detection },
  };
}

export function cameraConfigFor(d: Difficulty): CameraConfig {
  const c = DIFFICULTIES[d];
  if (d === 'normal') return DEFAULT_CAMERA;
  return {
    ...DEFAULT_CAMERA,
    operatorDelay: DEFAULT_CAMERA.operatorDelay * c.reaction,
    warnings: d === 'pro' ? 0 : DEFAULT_CAMERA.warnings,
    vision: { ...DEFAULT_CAMERA.vision, baseRate: DEFAULT_CAMERA.vision.baseRate * c.detection },
  };
}
