import { LANG } from '../i18n/lang';
import type { PoliceCall } from '../core/police';

/** Was die Einheiten rufen. Die Auswahl hängt nur am Ereignis, damit im Koop alle denselben Satz lesen. */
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

let voice: SpeechSynthesisVoice | null | undefined;

/** Stimme der Spielsprache, die auf dem Rechner installiert ist. Onlinestimmen scheiden aus: das Spiel läuft ohne Internet. */
function gameVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === 'undefined') return null;
  if (voice) return voice;
  const all = speechSynthesis.getVoices();
  if (!all.length) return null; // Liste kommt erst nach dem ersten Abruf
  voice = all.find((v) => v.localService && v.lang.startsWith(LANG) && /stefan|conrad|mann|david|mark|george|\bmale/i.test(v.name)) ?? all.find((v) => v.localService && v.lang.startsWith(LANG)) ?? null;
  return voice;
}

export function warmVoices(): void {
  gameVoice();
}

const RADIO_VOICE: Record<string, { female: boolean; pitch: number; rate: number }> = {
  Mara: { female: true, pitch: 1.12, rate: 1.12 }, Brandl: { female: true, pitch: 0.8, rate: 1.02 }, Vandenberg: { female: false, pitch: 0.62, rate: 0.98 },
};

/** Funkspruch der Geschichte: ruhiger als die Rufe der Polizei, Frauen mit Frauenstimme, falls der Rechner eine hat. */
export function speakRadio(text: string, by: string, volume: number): boolean {
  const base = gameVoice();
  const how = RADIO_VOICE[by];
  if (!base || !how || volume < 0.05) return false;
  const pool = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.startsWith(LANG));
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = how.female ? (pool.find((v) => /hedda|katja|anna|petra|zira|hazel|susan|samantha|female|frau/i.test(v.name)) ?? base) : base;
  u.lang = u.voice.lang;
  u.volume = Math.min(1, volume);
  u.rate = how.rate;
  u.pitch = how.pitch;
  speechSynthesis.speak(u);
  return true;
}

/** Spricht den Satz. false, wenn keine Stimme da ist oder noch jemand redet. */
export function speak(text: string, volume: number, by: string): boolean {
  const v = gameVoice();
  if (!v || volume < 0.05 || speechSynthesis.speaking) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v;
  u.lang = v.lang;
  u.volume = Math.min(1, volume);
  u.rate = 1.35;
  u.pitch = 0.45 + (by.length % 4) * 0.12;
  speechSynthesis.speak(u);
  return true;
}
