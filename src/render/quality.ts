/**
 * Grafik-Qualitätsstufen (Niedrig / Mittel / Hoch), persistent in localStorage.
 * Steuert Pixelratio, Schattenwerfer, Licht-Budget und Partikeleffekte ohne Eingriff in main.ts.
 */

export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualityPreset {
  level: QualityLevel;
  label: string;
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  maxShadowLights: number;
  shadowMapSize: number;
  maxZoneLights: number;
  enableSparks: boolean;
  enableBloom: boolean;
  enableLightCones: boolean;
  enableDust: boolean;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  low: {
    level: 'low',
    label: 'Niedrig',
    maxPixelRatio: 1,
    shadowsEnabled: false,
    maxShadowLights: 0,
    shadowMapSize: 256,
    maxZoneLights: 2,
    enableSparks: false,
    enableBloom: false,
    enableLightCones: false,
    enableDust: false,
  },
  medium: {
    level: 'medium',
    label: 'Mittel',
    maxPixelRatio: 1.5,
    shadowsEnabled: true,
    maxShadowLights: 1,
    shadowMapSize: 512,
    maxZoneLights: 5,
    enableSparks: true,
    enableBloom: true,
    enableLightCones: true,
    enableDust: true,
  },
  high: {
    level: 'high',
    label: 'Hoch',
    maxPixelRatio: 2,
    shadowsEnabled: true,
    maxShadowLights: 2,
    shadowMapSize: 1024,
    maxZoneLights: 8,
    enableSparks: true,
    enableBloom: true,
    enableLightCones: true,
    enableDust: true,
  },
};

const STORAGE_KEY = 'vp.quality';
const listeners = new Set<(preset: QualityPreset) => void>();
let lastManualChangeMs = -Infinity;

export function getLastManualQualityChangeMs(): number {
  return lastManualChangeMs;
}

export interface FpsDowngradeTracker {
  windowSec: number;
  windowFrames: number;
  lowStreakSec: number;
}

export function createFpsDowngradeTracker(): FpsDowngradeTracker {
  return { windowSec: 0, windowFrames: 0, lowStreakSec: 0 };
}

/**
 * Wertet laufende Frame-Zeiten aus und schaltet bei dauerhaft < 40 FPS über ≥ 5 s automatisch
 * eine Qualitätsstufe herunter (`high -> medium -> low`), ignoriert Tab-Pausen (`dt >= 0.25 s`)
 * und wartet nach manueller Auswahl mindestens 10 s ab.
 */
export function evaluateFpsDowngrade(
  tracker: FpsDowngradeTracker,
  dtSec: number,
  currentLevel: QualityLevel,
  nowMs: number,
  manualChangeMs: number,
): QualityLevel | null {
  if (currentLevel === 'low') {
    tracker.windowSec = 0;
    tracker.windowFrames = 0;
    tracker.lowStreakSec = 0;
    return null;
  }
  if (!(dtSec > 0.001 && dtSec < 0.25)) {
    return null;
  }
  if (nowMs - manualChangeMs < 10_000) {
    tracker.windowSec = 0;
    tracker.windowFrames = 0;
    tracker.lowStreakSec = 0;
    return null;
  }

  tracker.windowSec += dtSec;
  tracker.windowFrames += 1;
  if (tracker.windowSec < 1.0) return null;

  const avgFps = tracker.windowFrames / tracker.windowSec;
  if (avgFps < 40) {
    tracker.lowStreakSec += tracker.windowSec;
  } else if (avgFps >= 42) {
    tracker.lowStreakSec = 0;
  }
  tracker.windowSec = 0;
  tracker.windowFrames = 0;

  if (tracker.lowStreakSec >= 5.0) {
    tracker.lowStreakSec = 0;
    return currentLevel === 'high' ? 'medium' : 'low';
  }
  return null;
}

function loadInitial(): QualityLevel {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  } catch {
    // localStorage im eingeschränkten Kontext ignorieren
  }
  return 'medium';
}

let currentLevel: QualityLevel = loadInitial();

export function getQualityPreset(): QualityPreset {
  return QUALITY_PRESETS[currentLevel];
}

export function setQualityLevel(level: QualityLevel, options?: { auto?: boolean }): QualityPreset {
  currentLevel = level;
  if (!options?.auto) {
    lastManualChangeMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }
  try {
    localStorage.setItem(STORAGE_KEY, level);
  } catch {
    // ignorieren
  }
  const preset = QUALITY_PRESETS[level];
  for (const cb of listeners) cb(preset);
  return preset;
}

export function onQualityChange(cb: (preset: QualityPreset) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
