/**
 * „Zurück ins Spiel“: merkt sich die laufende Partie. Stürzt das Spiel ab oder schließt es jemand aus Versehen,
 * führt das Hauptmenü mit einem Klick zurück; der Gastgeber gibt den alten Platz wieder her (`RelayHub`).
 */
const KEY = 'vaultprotocol.koopLast';
/** So lange nach dem letzten Lebenszeichen lohnt der Versuch noch. */
export const RESUME_MS = 15 * 60_000;

export interface LastMatch {
  /** Alles nach dem „?“ der Seite: führt zum selben Gastgeber. */
  query: string;
  mission: string;
  at: number;
  /** Als Gastgeber: Kennung des Programmstarts. Nach einem Neustart gibt es die Partie nicht mehr. */
  run: string;
}

export function rememberMatch(store: Storage, query: string, mission: string, now: number, run = ''): void {
  store.setItem(KEY, JSON.stringify({ query, mission, at: now, run } satisfies LastMatch));
}

export function forgetMatch(store: Storage): void {
  store.removeItem(KEY);
}

export function lastMatch(store: Storage, now: number, run = ''): LastMatch | null {
  try {
    const m = JSON.parse(store.getItem(KEY) ?? 'null') as LastMatch | null;
    if (!m || typeof m.query !== 'string' || typeof m.mission !== 'string' || typeof m.at !== 'number') return null;
    // Nur Adressen des Spiels selbst, nichts anderes
    if (m.run && m.run !== run) return null;
    return m.query.startsWith('?koop') && now - m.at >= 0 && now - m.at < RESUME_MS ? m : null;
  } catch {
    return null;
  }
}
