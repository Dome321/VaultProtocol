/**
 * Spieler-Einstellungen (unabhängig vom Spielstand, eigener Speicherschlüssel). Laden ist robust:
 * fehlende/kaputte Werte fallen auf die Standardwerte zurück, Zahlen werden auf den gültigen Bereich begrenzt.
 */
export const SETTINGS_KEY = 'vaultprotocol.settings';

export type Subtitles = 'off' | 'normal' | 'big';
export const SUBTITLES: readonly Subtitles[] = ['off', 'normal', 'big'];

export interface Settings {
  /** Faktor auf die Grund-Mausempfindlichkeit (1 = Standard). */
  mouseSensitivity: number;
  /** Y-Achse invertieren. */
  invertY: boolean;
  /** Hilfen: Pfeile am Boden, Zielmarke und Tipps. Aus, bis man sie einschaltet. */
  help: boolean;
  /** Vertikales Sichtfeld in Grad. */
  fov: number;
  /** Kamerabewegung beim Laufen, Landen und Schießen (0 = ruhig, 1 = voll). */
  shake: number;
  /** Drehgeschwindigkeit mit dem Controller (1 = Standard). */
  padSensitivity: number;
  /** Untertitel für Funk und Zurufe. */
  subtitles: Subtitles;
  /** Lautstärken 0..1. */
  volume: { master: number; effects: number; music: number };
}

export const SETTINGS_LIMITS = {
  mouseSensitivity: [0.2, 3],
  fov: [60, 100],
  shake: [0, 1],
  padSensitivity: [0.2, 3],
  volume: [0, 1],
} as const;

export const DEFAULT_SETTINGS: Settings = {
  mouseSensitivity: 1,
  invertY: false,
  help: false,
  fov: 75,
  shake: 1,
  padSensitivity: 1,
  subtitles: 'normal',
  volume: { master: 0.8, effects: 1, music: 0.6 },
};

function clampNum(v: unknown, [lo, hi]: readonly [number, number], fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}

/** Beliebige Daten → gültige Einstellungen. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const vol = (typeof r.volume === 'object' && r.volume ? r.volume : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  return {
    mouseSensitivity: clampNum(r.mouseSensitivity, SETTINGS_LIMITS.mouseSensitivity, d.mouseSensitivity),
    invertY: typeof r.invertY === 'boolean' ? r.invertY : d.invertY,
    help: typeof r.help === 'boolean' ? r.help : d.help,
    fov: Math.round(clampNum(r.fov, SETTINGS_LIMITS.fov, d.fov)),
    shake: clampNum(r.shake, SETTINGS_LIMITS.shake, d.shake),
    padSensitivity: clampNum(r.padSensitivity, SETTINGS_LIMITS.padSensitivity, d.padSensitivity),
    subtitles: SUBTITLES.includes(r.subtitles as Subtitles) ? (r.subtitles as Subtitles) : d.subtitles,
    volume: {
      master: clampNum(vol.master, SETTINGS_LIMITS.volume, d.volume.master),
      effects: clampNum(vol.effects, SETTINGS_LIMITS.volume, d.volume.effects),
      music: clampNum(vol.music, SETTINGS_LIMITS.volume, d.volume.music),
    },
  };
}

export function loadSettings(json: string | null): Settings {
  if (!json) return sanitizeSettings(null);
  try {
    return sanitizeSettings(JSON.parse(json));
  } catch {
    return sanitizeSettings(null);
  }
}

export function serializeSettings(s: Settings): string {
  return JSON.stringify(sanitizeSettings(s));
}

/** Effektive Lautstärke eines Kanals (Master × Kanal). */
export function channelVolume(s: Settings, channel: 'effects' | 'music'): number {
  return s.volume.master * s.volume[channel];
}
