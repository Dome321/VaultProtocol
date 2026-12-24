import { WEB } from '../edition';
import {
  loadSettings,
  sanitizeSettings,
  serializeSettings,
  SETTINGS_KEY,
  SETTINGS_LIMITS,
  type Settings,
} from '../core/settings';

/**
 * UI-Wrapper um `src/core/settings.ts` (Vertrag M5 §11):
 * - Speichert unter `SETTINGS_KEY` und feuert `vault:settings` CustomEvent für `main.ts` (`player.ts` + Kamera-FOV)
 * - Benachrichtigt `HeistAudio` live bei Lautstärke-Änderungen
 */

export { SETTINGS_KEY, SETTINGS_LIMITS, type Settings };

function readInitial(): Settings {
  try {
    return loadSettings(localStorage.getItem(SETTINGS_KEY));
  } catch {
    return sanitizeSettings(null);
  }
}

let current: Settings = readInitial();
const listeners = new Set<(s: Settings) => void>();

export function getUserSettings(): Readonly<Settings> {
  return current;
}

export function updateUserSettings(mutator: (prev: Settings) => Settings): Readonly<Settings> {
  current = sanitizeSettings(mutator(current));
  try {
    localStorage.setItem(SETTINGS_KEY, serializeSettings(current));
  } catch {
    // Speicher nicht verfügbar
  }
  window.dispatchEvent(new CustomEvent<Settings>('vault:settings', { detail: current }));
  for (const fn of listeners) fn(current);
  return current;
}

export function onUserSettingsChange(fn: (s: Settings) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Kurzübersicht mit den Standardtasten; angezeigt wird die eigene Belegung (`shownKey`). */
export const KEYBINDINGS: readonly { action: string; keys: string[] }[] = [
  { action: 'Laufen', keys: ['W A S D'] },
  { action: 'Rennen (laut) / Ducken (leise)', keys: ['Shift', 'C'] },
  { action: 'Springen', keys: ['Leertaste'] },
  { action: 'Halten: benutzen, fesseln, überwältigen', keys: ['F'] },
  { action: 'Leute bedrohen, Wache stoppen', keys: ['Q'] },
  { action: 'Hände frei / Waffen / Ausrüstung', keys: ['1', '2 bis 6', 'E'] },
  { action: 'Schießen / Zielen / Nachladen', keys: ['Maus links', 'rechts', 'R'] },
  { action: 'Münze werfen / Kameras stören', keys: ['T', 'H'] },
  { action: 'Tasche oder Körper ablegen', keys: ['G'] },
  { action: 'Halten: Übersicht', keys: ['Tab'] },
  { action: 'Wegweiser an und aus / Plan', keys: ['B', 'N'] },
  { action: 'Halten: Komplizin Mara rufen', keys: ['V'] },
  { action: 'Waffe ansehen / Ton aus', keys: ['I', 'M'] },
  { action: 'Pause', keys: WEB ? ['P'] : ['Esc', 'P'] },
];
