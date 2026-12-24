import { levelOf } from './level';

/**
 * Ab welcher Stufe es etwas zu kaufen gibt. Was hier fehlt, ist von Anfang an im Angebot, darunter alles,
 * was eine Kampagnen-Mission zwingend braucht. Schon Gekauftes bleibt immer erhalten.
 */
export const LEVEL_GATE: Readonly<Record<string, number>> = {
  // Waffen
  glock17: 2, springer: 2, m92: 3, machete: 3, m1911: 4, bruno: 5, butterfly: 5, p226: 6, wespe: 6, kolibri: 7, karambit: 7,
  uzi: 8, hammer: 8, deagle: 9, mp5: 10, spas12: 11, ak47: 12, falke: 12, p90: 13, m4a1: 14, aug: 15, nadel: 16, svd: 17,
  ambos: 18, awm: 20, m249: 21, m82: 23,
  // Werkzeug
  faltwagen: 3, jammer: 4, emp: 5,
  // Masken und Kleidung
  clown: 2, overall: 2, schweisser: 3, oliv: 3, sturm: 4, arzt: 4, atem: 5, leder: 5, eimer: 6, geschaeft: 6, sonnenbrille: 7,
  zirkus: 8, gummi: 8, harlekin: 9, anzug: 9, griff: 9, taktisch: 10, lauf: 10, visier: 11, wachmann: 12, tragegestell: 13,
  neonmaske: 14, neon: 15, mechanik: 16, weiss: 18, gold: 25,
};

/** Sonderaufträge öffnen sich über ihre Vormission oder über die Stufe. */
export const CONTRACT_LEVEL: Readonly<Record<string, number>> = { 's07-stadtbank': 4, 's08-depot': 8, 's09-hotel': 12 };

export const gateOf = (id: string): number => LEVEL_GATE[id] ?? 1;

/** Ohne Angabe der Punkte (Koop-Leihgut, Tests) gilt keine Stufe. */
export const gateOpen = (xp: number | undefined, id: string): boolean => xp === undefined || levelOf(xp) >= gateOf(id);
