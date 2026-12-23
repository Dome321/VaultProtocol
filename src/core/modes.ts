/** Spielmodi für den Schnellstart. „Klassisch“ ist der normale Einsatz der Kampagne. */
export type HeistMode = 'klassisch' | 'lautlos' | 'sturm' | 'zeit';

/** Überfallklasse: bestimmt Dauer, Aufwand und was man vorher braucht. */
export type HeistClass = 'schnell' | 'mittel' | 'gross';

export const HEIST_CLASSES: Record<HeistClass, { label: string; desc: string }> = {
  schnell: { label: 'Schnell', desc: 'Rein, Kasse leer, raus. Offene Türen, keine Ausrüstung nötig, 3 bis 6 Minuten.' },
  mittel: { label: 'Mittel', desc: 'Verschlossene Türen, Wachen und ein Tresor. 10 bis 20 Minuten.' },
  gross: { label: 'Groß', desc: 'Mehrere Sicherheitsstufen, die man vorher planen sollte. 25 Minuten und mehr.' },
};

export const MODES: Record<HeistMode, { label: string; desc: string; /** Aufschlag auf die Beute. */ bonus: number }> = {
  klassisch: { label: 'Klassisch', desc: 'Leise oder laut, wie du willst.', bonus: 0 },
  lautlos: { label: 'Lautlos', desc: 'Der erste Alarm beendet den Einsatz.', bonus: 0.2 },
  sturm: { label: 'Sturm', desc: 'Der Alarm läuft von Anfang an, die Polizei ist unterwegs.', bonus: 0.25 },
  zeit: { label: 'Zeitdruck', desc: 'Raus sein, bevor die Uhr abläuft.', bonus: 0.15 },
};

/** Zeitlimit in Sekunden für „Zeitdruck“. */
export const TIME_LIMIT: Record<HeistClass, number> = { schnell: 240, mittel: 600, gross: 30 * 60 };

export const isHeistMode = (v: unknown): v is HeistMode => typeof v === 'string' && Object.hasOwn(MODES, v);
