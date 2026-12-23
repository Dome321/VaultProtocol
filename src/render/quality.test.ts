import { describe, expect, it } from 'vitest';
import { createFpsDowngradeTracker, evaluateFpsDowngrade, QUALITY_PRESETS } from './quality';

describe('Qualitätsstufen & Auto-Downgrade (A52)', () => {
  it('Niedrig-Preset deaktiviert Bloom, Schatten, Lichtkegel und Partikel', () => {
    const low = QUALITY_PRESETS.low;
    expect(low.enableBloom).toBe(false);
    expect(low.shadowsEnabled).toBe(false);
    expect(low.enableLightCones).toBe(false);
    expect(low.enableSparks).toBe(false);
    expect(low.enableDust).toBe(false);
  });

  it('schaltet nach 5 s dauerhaft < 40 FPS stufenweise herunter und respektiert Pausen/Cooldown', () => {
    const t = createFpsDowngradeTracker();
    // Stabile 60 FPS -> kein Downgrade
    for (let i = 0; i < 400; i++) {
      expect(evaluateFpsDowngrade(t, 1 / 60, 'high', 20_000 + i * 16, 0)).toBeNull();
    }
    // Tab-Pause (dt = 1.5 s) -> wird ignoriert
    expect(evaluateFpsDowngrade(t, 1.5, 'high', 30_000, 0)).toBeNull();

    // Manuelle Auswahl vor 2 s -> noch im 10-s-Cooldown
    for (let i = 0; i < 200; i++) {
      expect(evaluateFpsDowngrade(t, 1 / 25, 'high', 31_000 + i * 40, 30_000)).toBeNull();
    }

    // Nach 5+ s bei ~25 FPS schaltet high -> medium
    let next = null;
    for (let i = 0; i < 160; i++) {
      const res = evaluateFpsDowngrade(t, 1 / 25, 'high', 50_000 + i * 40, 30_000);
      if (res) {
        next = res;
        break;
      }
    }
    expect(next).toBe('medium');

    // Bei weiterhin ~25 FPS über weitere 5 s schaltet medium -> low
    let nextLow = null;
    for (let i = 0; i < 160; i++) {
      const res = evaluateFpsDowngrade(t, 1 / 25, 'medium', 60_000 + i * 40, 30_000);
      if (res) {
        nextLow = res;
        break;
      }
    }
    expect(nextLow).toBe('low');
  });
});
