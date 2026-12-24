import type { PlayerFrameInput } from '../core/heist';
import { vec3, type Vec3 } from '../core/math';

/**
 * Verlauf einer Koop-Partie: Wer die Verbindung verliert, rechnet damit alles nach und steigt wieder ein.
 * Eine Eingabe wird zu kurzem Text (rund 60 Zeichen), damit auch lange Einsätze in den Speicher passen.
 */
const POS = 1e4;
const LOOK = 1e5;
const STANCES = ['stand', 'crouch', 'sprint'] as const;
const FLAGS = ['moving', 'holdingInteract', 'dropBag', 'actionPressed', 'firing', 'reload', 'aiming', 'shout', 'throwItem', 'jammer'] as const;

const put = (v: Vec3, k: number): string => `${Math.round(v.x * k)},${Math.round(v.y * k)},${Math.round(v.z * k)}`;

export function packInput(x: PlayerFrameInput | null): string {
  if (!x) return '';
  let flags = 0;
  FLAGS.forEach((f, i) => (flags |= x[f] ? 1 << i : 0));
  const out = [put(x.pos, POS), put(x.lookDir, LOOK), STANCES.indexOf(x.stance), flags, x.eyePos ? put(x.eyePos, POS) : '', x.switchWeapon ?? '', x.crewCommand ?? ''];
  return out.join(';').replace(/;+$/, '');
}

export function unpackInput(s: string): PlayerFrameInput | null {
  if (!s) return null;
  const [pos, look, stance, flags, eye, weapon, crew] = s.split(';');
  const vec = (t: string, k: number): Vec3 => {
    const [x, y, z] = t.split(',').map((n) => Number(n) / k);
    return vec3(x, y, z);
  };
  const bits = Number(flags);
  const out: PlayerFrameInput = { pos: vec(pos, POS), lookDir: vec(look, LOOK), stance: STANCES[Number(stance)], moving: false, holdingInteract: false };
  FLAGS.forEach((f, i) => {
    if (bits & (1 << i)) out[f] = true;
  });
  if (eye) out.eyePos = vec(eye, POS);
  if (weapon) out.switchWeapon = (/^\d$/.test(weapon) ? Number(weapon) : weapon) as PlayerFrameInput['switchWeapon'];
  if (crew) out.crewCommand = crew as PlayerFrameInput['crewCommand'];
  return out;
}

/** Auf Übertragungsgenauigkeit bringen: Alle Rechner, auch später Dazugestoßene, sehen exakt dieselben Zahlen. */
export const exact = (x: PlayerFrameInput): PlayerFrameInput => unpackInput(packInput(x))!;

export const packRow = (row: readonly (PlayerFrameInput | null)[]): string => row.map(packInput).join('|');
export const unpackRow = (s: string): (PlayerFrameInput | null)[] => s.split('|').map(unpackInput);
