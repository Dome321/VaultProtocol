import type { Difficulty } from './difficulty';
import { distanceToSegmentXZ, type Vec3 } from './math';
import type { Stance } from './perception';

/**
 * Lichtschranken (Laser). Ein Strahl verläuft waagerecht von a nach b in Höhe a.y.
 * Optional blinkend: onTime Sekunden an, offTime Sekunden aus, verschoben um phase.
 */

export interface LaserSpawn {
  /** Gibt es erst ab dieser Schwierigkeit. */
  minDifficulty?: Difficulty;
  id: string;
  a: Vec3;
  b: Vec3;
  onTime?: number;
  offTime?: number;
  phase?: number;
}

export interface LaserState {
  id: string;
  a: Vec3;
  b: Vec3;
  active: boolean;
}

/** Körpermaße des Spielers über dem Boden (für Strahlhöhe). */
export const BODY_TOP: Record<Stance, number> = { crouch: 1.1, stand: 1.8, sprint: 1.8 };
/** Abstand Körpermitte (PlayerFrameInput.pos) zu den Füßen. */
export const BODY_CENTER: Record<Stance, number> = { crouch: 0.55, stand: 1.0, sprint: 1.0 };
export const BODY_RADIUS = 0.3;

export function laserActiveAt(spawn: LaserSpawn, time: number, powerOn: boolean): boolean {
  if (!powerOn) return false;
  if (!spawn.onTime || !spawn.offTime) return true;
  const cycle = spawn.onTime + spawn.offTime;
  const t = (((time + (spawn.phase ?? 0)) % cycle) + cycle) % cycle;
  return t < spawn.onTime;
}

/** Berührt der Spielerkörper den Strahl? */
export function laserTouches(laser: LaserState, playerPos: Vec3, stance: Stance): boolean {
  if (!laser.active) return false;
  const feet = playerPos.y - BODY_CENTER[stance];
  const h = laser.a.y;
  if (h < feet + 0.05 || h > feet + BODY_TOP[stance]) return false;
  return distanceToSegmentXZ(playerPos, laser.a, laser.b) < BODY_RADIUS;
}
