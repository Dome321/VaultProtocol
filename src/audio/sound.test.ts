import { describe, expect, it, vi } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import { KONVOI_MISSION } from '../levels/konvoi';
import { SEKTOR4_MISSION } from '../levels/sektor4';
import { WEAPONS, type GunId, type KnifeId } from '../core/weapons';
import {
  buildImpulseSamples,
  computeDistanceAttenuation,
  dbToLinear,
  DISTANT_LOWPASS_DISTANCE,
  DISTANT_LOWPASS_HZ,
  INDOOR_IR_SECONDS,
  isCarpetUnder,
  isKnifeSoundId,
  isPositionIndoors,
  KNIFE_SOUND,
  MAX_ACTIVE_VOICES,
  OUTDOOR_IR_SECONDS,
  sampleShotVariation,
  SUPPRESSOR_GAIN_DB,
  SUPPRESSOR_LOWPASS_HZ,
  VoicePool,
  WEAPON_SOUND,
  type KnownWeaponSoundId,
} from './sound';

const ALL_25_FIREARMS: KnownWeaponSoundId[] = [
  'k9', 'bruno', 'kolibri', 'wespe', 'hammer', 'falke', 'nadel', 'ambos',
  'ppk', 'glock17', 'm92', 'm1911', 'p226', 'deagle',
  'uzi', 'mp5', 'p90', 'spas12', 'ak47', 'm4a1', 'aug',
  'svd', 'awm', 'm82', 'm249',
];

const ALL_5_KNIVES = ['kampfmesser', 'springer', 'butterfly', 'karambit', 'machete'] as const;

describe('A65 Waffenklänge', () => {
  it('deckt alle aktuellen und 17 neuen Schusswaffen mit gültigen 4-Schichten-Parametern ab', () => {
    for (const w of WEAPONS) {
      if (w.cls === 'melee') expect(KNIFE_SOUND[w.id as KnifeId]).toBeDefined();
      else expect(WEAPON_SOUND[w.id as GunId]).toBeDefined();
    }
    for (const id of ALL_25_FIREARMS) {
      const s = WEAPON_SOUND[id];
      expect(s.attackMs).toBeGreaterThanOrEqual(2);
      expect(s.attackMs).toBeLessThanOrEqual(6);
      expect(s.decayMs).toBeGreaterThanOrEqual(40);
      expect(s.decayMs).toBeLessThanOrEqual(90);
      expect(s.bandHz).toBeGreaterThanOrEqual(900);
      expect(s.bandHz).toBeLessThanOrEqual(3500);
      expect(s.pressStartHz).toBeGreaterThanOrEqual(140);
      expect(s.pressStartHz).toBeLessThanOrEqual(160);
      expect(s.pressEndHz).toBeGreaterThanOrEqual(45);
      expect(s.pressEndHz).toBeLessThanOrEqual(60);
      expect(s.pressMs).toBeGreaterThanOrEqual(60);
      expect(s.pressMs).toBeLessThanOrEqual(120);
      expect(s.mechHz).toBeGreaterThanOrEqual(2500);
      expect(s.mechHz).toBeLessThanOrEqual(6000);
    }
    // Charakter-Differenzierung: kleines Kaliber hoch, großes tief + mehr Druck
    expect(WEAPON_SOUND.ppk.bandHz).toBeGreaterThan(WEAPON_SOUND.falke.bandHz);
    expect(WEAPON_SOUND.falke.bandHz).toBeGreaterThan(WEAPON_SOUND.m82.bandHz);
    expect(WEAPON_SOUND.deagle.pressGain).toBeGreaterThan(WEAPON_SOUND.k9.pressGain * 2.5);
    expect(WEAPON_SOUND.m82.pressGain).toBeGreaterThan(WEAPON_SOUND.k9.pressGain * 3);
    expect(WEAPON_SOUND.hammer.casing).toBe('plastic');
    expect(WEAPON_SOUND.spas12.casing).toBe('plastic');
    expect(WEAPON_SOUND.nadel.mechKind).toBe('bolt');
    expect(WEAPON_SOUND.awm.mechKind).toBe('bolt');
    expect(WEAPON_SOUND.bruno.reloadType).toBe('revolver');
    expect(WEAPON_SOUND.hammer.reloadType).toBe('shotgun');
    expect(WEAPON_SOUND.m249.reloadType).toBe('belt');
    expect(WEAPON_SOUND.ambos.reloadType).toBe('belt');
  });

  it('deckt alle 5 Messer-Kennungen ab', () => {
    for (const k of ALL_5_KNIVES) {
      expect(isKnifeSoundId(k)).toBe(true);
      expect(KNIFE_SOUND[k]).toBeDefined();
    }
    expect(KNIFE_SOUND.springer.drawKind).toBe('spring');
    expect(KNIFE_SOUND.butterfly.drawKind).toBe('butterfly');
    expect(KNIFE_SOUND.kampfmesser.drawKind).toBe('scrape');
    expect(KNIFE_SOUND.machete.drawKind).toBe('scrape');
  });

  it('hält zufällige Variation bei ±4 % Tonhöhe und ±1,5 dB Lautstärke', () => {
    for (const r of [0, 0.25, 0.5, 0.75, 1]) {
      const v = sampleShotVariation(() => r);
      expect(v.pitchFactor).toBeGreaterThanOrEqual(0.9599);
      expect(v.pitchFactor).toBeLessThanOrEqual(1.0401);
      expect(v.gainFactor).toBeGreaterThanOrEqual(dbToLinear(-1.5) - 1e-6);
      expect(v.gainFactor).toBeLessThanOrEqual(dbToLinear(1.5) + 1e-6);
    }
  });

  it('hält Schalldämpfer-, Hall- und Distanzkonstanten exakt ein', () => {
    expect(SUPPRESSOR_GAIN_DB).toBe(-14);
    expect(SUPPRESSOR_LOWPASS_HZ).toBe(1100);
    expect(DISTANT_LOWPASS_DISTANCE).toBe(25);
    expect(DISTANT_LOWPASS_HZ).toBe(2000);

    const sr = 10000;
    const irIn = buildImpulseSamples(sr, true, () => 0.9);
    const irOut = buildImpulseSamples(sr, false, () => 0.9);
    expect(irIn.length).toBe(INDOOR_IR_SECONDS * sr);
    expect(irOut.length).toBe(OUTDOOR_IR_SECONDS * sr);
    // Außen-IR zeigt deutliche Echos bei 180 ms und 410 ms
    expect(Math.abs(irOut[Math.round(0.18 * sr)])).toBeGreaterThan(Math.abs(irOut[Math.round(0.10 * sr)]) * 1.5);
    expect(Math.abs(irOut[Math.round(0.41 * sr)])).toBeGreaterThan(Math.abs(irOut[Math.round(0.32 * sr)]) * 1.5);

    expect(computeDistanceAttenuation(0, true)).toBe(1);
    expect(computeDistanceAttenuation(10, false)).toBeLessThan(1);
    expect(computeDistanceAttenuation(40, false)).toBeLessThan(computeDistanceAttenuation(10, false));
  });

  it('erkennt Innenräume/Decken und Teppichflächen pro Mission korrekt', () => {
    // M1 Lindenhof: Lobby/Büro innen, Fluchtstraße außen, Ost-Flügel Teppich
    expect(isPositionIndoors(GREYBOX_MISSION.id, GREYBOX_MISSION.blocks, { x: 0, y: 0, z: 0 })).toBe(true);
    expect(isPositionIndoors(GREYBOX_MISSION.id, GREYBOX_MISSION.blocks, { x: -8, y: 0, z: -17 })).toBe(false);
    expect(isCarpetUnder(GREYBOX_MISSION.id, GREYBOX_MISSION.blocks, { x: 8, y: 0, z: -4 })).toBe(true);
    expect(isCarpetUnder(GREYBOX_MISSION.id, GREYBOX_MISSION.blocks, { x: 0, y: 0, z: -4 })).toBe(false);

    // M2 Konvoi: unter Tunneldach innen vs. außerhalb (Pannenbucht / Portal) außen
    expect(isPositionIndoors(KONVOI_MISSION.id, KONVOI_MISSION.blocks, { x: 0, y: 0, z: 0 })).toBe(true);
    expect(isPositionIndoors(KONVOI_MISSION.id, KONVOI_MISSION.blocks, { x: -9.2, y: 0, z: 64 })).toBe(false);
    expect(isPositionIndoors(KONVOI_MISSION.id, KONVOI_MISSION.blocks, { x: 0, y: 0, z: 85 })).toBe(false);

    // M4 Sektor 4: Zollbüro innen vs. Containerhof/Steg außen
    expect(isPositionIndoors(SEKTOR4_MISSION.id, SEKTOR4_MISSION.blocks, { x: 24, y: 0, z: -20 })).toBe(true);
    expect(isPositionIndoors(SEKTOR4_MISSION.id, SEKTOR4_MISSION.blocks, { x: 0, y: 0, z: 10 })).toBe(false);
  });

  it('begrenzt aktive Stimmen auf 24 und entfernt die leiseste zuerst', () => {
    const pool = new VoicePool();
    const stoppedIds: number[] = [];
    for (let i = 0; i < MAX_ACTIVE_VOICES; i++) {
      pool.add(
        {
          gain: i === 5 ? 0.01 : 0.2 + i * 0.01,
          endTime: 10,
          stop: () => stoppedIds.push(i),
        },
        0,
      );
    }
    expect(pool.voices.length).toBe(24);
    expect(stoppedIds).toEqual([]);

    const extraStop = vi.fn();
    pool.add({ gain: 0.5, endTime: 10, stop: extraStop }, 0);
    expect(pool.voices.length).toBe(24);
    expect(stoppedIds).toEqual([5]);
    expect(extraStop).not.toHaveBeenCalled();
  });
});
