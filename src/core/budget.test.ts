import { describe, expect, it } from 'vitest';
import { HeistSession } from './heist';
import { normalize, sub, vec3 } from './math';
import type { MissionDefinition } from './mission';
import { GREYBOX_MISSION } from '../levels/greybox';
import { KONVOI_MISSION } from '../levels/konvoi';
import { KRONBERG_MISSION } from '../levels/kronberg';
import { SEKTOR4_MISSION } from '../levels/sektor4';
import { VANDENBERG_MISSION } from '../levels/vandenberg';
import { COLDVAULT_MISSION } from '../levels/coldvault';
import { MIRAGE_MISSION } from '../levels/mirage';
import { BELVEDERE_MISSION } from '../levels/belvedere';
import { MUENZAMT_MISSION } from '../levels/muenzamt';
import { RESERVE_MISSION } from '../levels/reserve';

/**
 * Leistungsbudget Sichtlinien (Raycasts). Gemessen im Browser (Rapier): ~1,7 µs pro Aufruf
 * → 600 Aufrufe ≈ 1 ms von 16,7 ms pro Frame. Durchschnitt muss klein bleiben, Spitzen (Polizei sucht
 * gleichzeitig Deckung) sind erlaubt, solange sie unter MAX_PER_FRAME bleiben.
 */
const AVG_PER_FRAME = 36;
const MAX_PER_FRAME = 600;

const ALL: MissionDefinition[] = [
  GREYBOX_MISSION, KONVOI_MISSION, KRONBERG_MISSION, SEKTOR4_MISSION, VANDENBERG_MISSION,
  COLDVAULT_MISSION, MIRAGE_MISSION, BELVEDERE_MISSION, MUENZAMT_MISSION, RESERVE_MISSION,
];

describe('Leistungsbudget: Sichtlinien pro Frame', () => {
  for (const M of ALL) {
    it(`${M.id}: Schleichen und 60 s Lautphase im Budget`, () => {
      let n = 0;
      // Abwechselnd frei/blockiert, damit die Deckungssuche der Polizei den teuren Pfad nimmt
      const s = new HeistSession(M, () => (n++ & 1) === 0);
      const p = { pos: M.playerStart, lookDir: normalize(sub(vec3(0, 1, 0), M.playerStart)), stance: 'stand' as const, moving: true, holdingInteract: false };
      let max = 0;
      let sum = 0;
      const frames = 60 * 70;
      for (let i = 0; i < frames; i++) {
        if (i === 600) (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Budget-Test');
        n = 0;
        s.update(1 / 60, p);
        max = Math.max(max, n);
        sum += n;
      }
      expect(sum / frames, 'Durchschnitt').toBeLessThanOrEqual(AVG_PER_FRAME);
      expect(max, 'Spitze').toBeLessThanOrEqual(MAX_PER_FRAME);
    });
  }
});

/** Volle Belagerung (10–12 Einheiten): die drei teuersten Level, unverwundbarer Spieler, 240 s Lautphase. */
describe('Leistungsbudget: volle Polizeistärke', () => {
  for (const M of [SEKTOR4_MISSION, MIRAGE_MISSION, BELVEDERE_MISSION]) {
    it(`${M.id}: Belagerung im Budget`, () => {
      let n = 0;
      // Nur „Profi“ schickt die volle Stärke
      const s = new HeistSession(M, () => (n++ & 1) === 0, undefined, { difficulty: 'pro' });
      const player = (s as unknown as { player: { health: number } }).player;
      const p = { pos: M.playerStart, lookDir: normalize(sub(vec3(0, 1, 0), M.playerStart)), stance: 'stand' as const, moving: true, holdingInteract: false };
      (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Budget-Test');
      let max = 0;
      let sum = 0;
      let units = 0;
      const frames = 60 * 240;
      for (let i = 0; i < frames; i++) {
        player.health = 100;
        n = 0;
        s.update(1 / 60, p);
        max = Math.max(max, n);
        sum += n;
        units = Math.max(units, s.police.aliveUnits().length);
      }
      expect(units, 'Einheiten').toBeGreaterThanOrEqual(10);
      expect(sum / frames, 'Durchschnitt').toBeLessThanOrEqual(AVG_PER_FRAME);
      expect(max, 'Spitze').toBeLessThanOrEqual(MAX_PER_FRAME);
    });
  }
});
