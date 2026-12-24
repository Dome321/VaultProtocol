import { describe, expect, it } from 'vitest';
import { channelVolume, DEFAULT_SETTINGS, loadSettings, sanitizeSettings, serializeSettings } from './settings';

describe('Einstellungen', () => {
  it('leer oder kaputt → Standardwerte', () => {
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings('{kaputt')).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings('42')).toEqual(DEFAULT_SETTINGS);
  });

  it('Werte werden begrenzt, falsche Typen ersetzt, fehlende ergänzt', () => {
    const s = sanitizeSettings({ mouseSensitivity: 99, fov: 10.4, invertY: 'ja', volume: { master: -1, music: 0.3 } });
    expect(s).toEqual({ mouseSensitivity: 3, fov: 60, invertY: false, help: false, shake: 1, padSensitivity: 1, subtitles: 'normal', volume: { master: 0, effects: 1, music: 0.3 } });
    expect(sanitizeSettings({ mouseSensitivity: NaN }).mouseSensitivity).toBe(1);
  });

  it('Speichern und Laden ergibt dieselben Einstellungen', () => {
    const s = { mouseSensitivity: 1.7, invertY: true, help: true, fov: 90, shake: 0.5, padSensitivity: 1.4, subtitles: 'big' as const, volume: { master: 0.5, effects: 0.4, music: 0 } };
    expect(loadSettings(serializeSettings(s))).toEqual(s);
  });

  it('Kanal-Lautstärke = Master × Kanal', () => {
    const s = sanitizeSettings({ volume: { master: 0.5, effects: 0.8, music: 0.2 } });
    expect(channelVolume(s, 'effects')).toBeCloseTo(0.4);
    expect(channelVolume(s, 'music')).toBeCloseTo(0.1);
  });
});
