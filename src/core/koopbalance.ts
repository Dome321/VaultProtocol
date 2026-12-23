import type { GuardSpawn } from './mission';
import type { PoliceConfig } from './police';

/**
 * Koop-Balance (C62): Missionen skalieren mit der Spielerzahl. Bei einem Spieler ändert sich nichts.
 * Alles hängt nur von den Missionsdaten und der Spielerzahl ab → auf allen Rechnern gleich (Lockstep).
 * Vertrag: docs/koop_bauplan.md
 */
export interface KoopBalance {
  /** Zusätzliche Wachen (eine je weiterem Spieler). */
  extraGuards: number;
  /** Multiplikator auf die Entdeckungsrate von Wachen und Kameras. */
  detection: number;
  /** Zusätzliche erlaubte Pager-Antworten (mehr Wachen → mehr Takedowns nötig). */
  pagersBonus: number;
  /** Sekunden, um die die Polizei früher kommt. */
  policeEarlier: number;
  /** Zusätzliche Einheiten im Einsatz (Zugriff und Belagerung). */
  extraPoliceUnits: number;
  /** Multiplikator auf den Abstand der Angriffswellen. */
  waveInterval: number;
}

export function koopBalance(players: number): KoopBalance {
  const n = Math.max(0, Math.min(3, Math.floor(players) - 1));
  return {
    extraGuards: n,
    detection: 1 + 0.1 * n,
    pagersBonus: n >= 2 ? 1 : 0,
    policeEarlier: 3 * n,
    extraPoliceUnits: 2 * n,
    waveInterval: 1 - 0.1 * n,
  };
}

/** Polizei-Werte für die Crew-Größe. */
export function scalePolice(cfg: PoliceConfig, b: KoopBalance): PoliceConfig {
  if (b.extraGuards === 0) return cfg;
  return {
    ...cfg,
    arrival: Math.max(5, cfg.arrival - b.policeEarlier),
    maxUnits: cfg.maxUnits + b.extraPoliceUnits,
    siegeMaxUnits: cfg.siegeMaxUnits + b.extraPoliceUnits,
    waveInterval: cfg.waveInterval * b.waveInterval,
    siegeWaveInterval: cfg.siegeWaveInterval * b.waveInterval,
  };
}

/**
 * Zusätzliche Wachen: gleichmäßig verteilte bestehende Patrouillen, in Gegenrichtung gelaufen und
 * auf halber Strecke gestartet – so bewacht die Crew nicht dieselbe Lücke zweimal.
 * Ausweise/Fingerabdrücke werden nicht kopiert (sonst gäbe es Schlüsselgegenstände doppelt).
 */
export function extraGuardSpawns(guards: readonly GuardSpawn[], count: number): GuardSpawn[] {
  const pool = guards.filter((g) => !g.spawnOn && g.waypoints.length >= 2);
  if (count <= 0 || pool.length === 0) return [];
  const out: GuardSpawn[] = [];
  for (let k = 0; k < count; k++) {
    const g = pool[Math.floor(((k + 0.5) * pool.length) / count) % pool.length];
    const rev = [...g.waypoints].reverse();
    const start = Math.floor(rev.length / 2);
    const waypoints = [...rev.slice(start), ...rev.slice(0, start)].map((w) => ({ ...w }));
    out.push({ id: `${g.id}-koop${k + 1}`, pos: { ...waypoints[0] }, waypoints });
  }
  return out;
}
