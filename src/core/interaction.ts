import { angleXZ, distance, sub, type Vec3 } from './math';

/**
 * Interaktionen per Halten von F. Bewusst großzügiger Blickkegel,
 * damit Interaktionen nicht „hakelig“ wirken.
 */

export interface Interactable {
  id: string;
  label: string;
  pos: Vec3;
  /** Reichweite in Metern. */
  radius: number;
  /** Haltedauer in Sekunden (0 = sofort). */
  holdTime: number;
  /** Benötigte Gegenstände im Inventar, z. B. 'keycard'. */
  requires?: string | string[];
  /** Geräusch-Radius während der Interaktion (0 = lautlos). */
  noiseRadius?: number;
  enabled: boolean;
}

export interface InteractionQuery {
  playerPos: Vec3;
  lookDir: Vec3;
  inventory: ReadonlySet<string>;
}

export const MAX_INTERACT_ANGLE = (40 * Math.PI) / 180;

export type FocusResult =
  | { kind: 'none' }
  | { kind: 'ready'; target: Interactable }
  | { kind: 'locked'; target: Interactable; missing: string };

/** Wählt das passendste Objekt: in Reichweite, im Blickkegel, kleinster Winkel gewinnt. */
export function findFocus(items: readonly Interactable[], q: InteractionQuery): FocusResult {
  let best: Interactable | null = null;
  let bestScore = Infinity;
  for (const it of items) {
    if (!it.enabled) continue;
    const toIt = sub(it.pos, q.playerPos);
    const dist = distance(it.pos, q.playerPos);
    if (dist > it.radius) continue;
    // Ganz nah: Winkel egal (verhindert, dass man direkt davor „vorbeiguckt“).
    const angle = dist < 0.8 ? 0 : angleXZ(q.lookDir, toIt);
    if (angle > MAX_INTERACT_ANGLE) continue;
    const score = angle * 2 + dist * 0.25;
    if (score < bestScore) {
      bestScore = score;
      best = it;
    }
  }
  if (!best) return { kind: 'none' };
  const missing = [best.requires ?? []].flat().find((r) => !q.inventory.has(r));
  if (missing) return { kind: 'locked', target: best, missing };
  return { kind: 'ready', target: best };
}

/** Fortschritt einer Halte-Interaktion. Loslassen oder Zielwechsel setzt zurück. */
export class HoldInteraction {
  targetId: string | null = null;
  progress = 0;
  /** Nach Abschluss muss F erst losgelassen werden, sonst löst Dauerhalten mehrfach aus. */
  private latched = false;

  /** Gibt die ID zurück, wenn die Interaktion in diesem Frame abgeschlossen wurde. */
  update(dt: number, focus: FocusResult, holding: boolean): string | null {
    if (!holding) {
      this.latched = false;
      this.reset();
      return null;
    }
    if (this.latched || focus.kind !== 'ready') {
      this.reset();
      return null;
    }
    const t = focus.target;
    if (this.targetId !== t.id) {
      this.targetId = t.id;
      this.progress = 0;
    }
    this.progress = t.holdTime <= 0 ? 1 : Math.min(1, this.progress + dt / t.holdTime);
    if (this.progress >= 1) {
      this.reset();
      this.latched = true;
      return t.id;
    }
    return null;
  }

  ratio(): number {
    return this.progress;
  }

  reset(): void {
    this.targetId = null;
    this.progress = 0;
  }
}
