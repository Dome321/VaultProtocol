import type { PoliceCall } from '../core/police';

/** Was die Einheiten rufen: nur als Text zu lesen, gesprochen wird im Spiel nichts. Die Auswahl hängt nur am Ereignis, damit im Koop alle denselben Satz lesen. */
export const CALL_LINES: Record<PoliceCall, readonly string[]> = {
  arrive: ['Polizei! Das Gebäude ist umstellt!'],
  surrender: ['Polizei! Hände hoch!', 'Waffe fallen lassen, sofort!', 'Auf den Boden! Hände, wo ich sie sehe!'],
  contact: ['Kontakt! Täter in Sicht!', 'Da ist er! Täter bewaffnet!', 'Sichtkontakt!'],
  advance: ['Ich rücke vor!', 'Vorwärts, dranbleiben!', 'Wechsle die Stellung!'],
  cover: ['Gib mir Deckung!', 'Ich sichere, geh du!', 'Halte die Linie, ich decke dich!'],
  hit: ['Stehe unter Beschuss!', 'In Deckung!', 'Er schießt auf uns!'],
  backup: ['Brauche Verstärkung!', 'Zentrale, schickt mehr Leute!'],
  hostage: ['Achtung, Geiseln im Raum!', 'Zivilisten gefesselt, Vorsicht!'],
  holdFire: ['Nicht schießen, Geisel in der Linie!', 'Kein freies Schussfeld!'],
  lost: ['Sichtkontakt verloren!', 'Wo ist er hin?'],
  flash: ['Blendgranate raus!', 'Augen zu, Blendgranate!'],
};

export function callLine(call: PoliceCall, by: string): string {
  let h = 0;
  for (const c of by) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const l = CALL_LINES[call];
  return l[h % l.length];
}
