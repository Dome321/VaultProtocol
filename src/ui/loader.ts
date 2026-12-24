/** Ladebild aus `index.html`: Tresorscheibe, Name des Einsatzes, Fortschritt. Bleibt über das Neuladen der Seite hinweg gleich. */
import { WEB } from '../edition';
import { portal } from '../web/portal';
import { heistAudio } from '../audio/sound';

const KEY = 'vp.loader';
const TIPS = [
  'Ein Dietrich ist leise. Ein Bohrer nicht.',
  'Kameras drehen sich weiter, wenn niemand hinsieht. Warte den richtigen Moment ab.',
  'Bewusstlose Wachen haben ein Funkgerät. Antworte, bevor die Zentrale misstrauisch wird.',
  'Geduckt hören dich Wachen erst, wenn du fast neben ihnen stehst.',
  'Ohne Strom sehen Kameras nichts. Du allerdings auch weniger.',
  'Wirf eine Münze, wenn eine Wache im Weg steht.',
  'Schwere Beute macht dich langsam. Bring sie weg, bevor es laut wird.',
  'Im Hauptquartier kannst du jeden Einsatz vorher auf der Tafel planen.',
  'Die Polizei kommt durch den Haupteingang. Such dir vorher einen anderen Weg.',
  'Zielfernrohre stellst du in der Waffenkammer ein, bis hin zu Form und Farbe des Fadenkreuzes.',
];

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
const root = () => el('loader');
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Zwei Bilder abwarten, damit der Browser das Ladebild wirklich gezeichnet hat, bevor gerechnet wird. */
export const nextPaint = () => new Promise<void>((r) => {
  requestAnimationFrame(() => requestAnimationFrame(() => r()));
  setTimeout(r, 120); // verdeckter Tab zeichnet nicht
});

function setText(title: string, tip: string): void {
  const h = el('ld-title');
  if (h && title && h.innerText.trim() !== title) h.textContent = title;
  const p = el('ld-tip');
  if (p) p.textContent = tip;
}

export const loader = {
  /** Text setzen, ohne das Bild zu wechseln (nach dem Start der Seite). */
  begin(title: string): void {
    let tip = '';
    try {
      const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { title?: string; tip?: string } | null;
      if (kept?.title === title) tip = kept.tip ?? '';
    } catch { /* ohne Tipp */ }
    setText(title, tip || TIPS[Math.floor(Math.random() * TIPS.length)]);
    root()?.classList.remove('gone');
    heistAudio.startLoadingMusic();
  },
  /** Statt des Tipps sagen, was gerade passiert. */
  note(text: string): void {
    setText('', text);
  },
  progress(part: number): void {
    const f = el('ld-fill');
    if (f) f.style.transform = `scaleX(${Math.max(0.03, Math.min(1, part))})`;
  },
  /** Alle Schriftschnitte sind geladen; danach springt kein Text mehr um. */
  fonts(): Promise<unknown> {
    return Promise.race([Promise.all([500, 700, 800].map((w) => document.fonts.load(`${w} 20px 'Barlow Condensed'`))), wait(2500)]);
  },
  async done(): Promise<void> {
    this.progress(1);
    await wait(260);
    heistAudio.stopLoadingMusic();
    root()?.classList.add('gone');
    sessionStorage.removeItem(KEY);
    if (WEB) portal.load(false);
  },
  /** Vor einem Seitenwechsel: erst weich abdecken, dann `go`. Die neue Seite beginnt mit demselben Bild. */
  async leave(title: string, go: () => void): Promise<void> {
    portal.keep();
    const tip = TIPS[Math.floor(Math.random() * TIPS.length)];
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ title, tip }));
    } catch { /* privater Modus */ }
    setText(title, tip);
    this.progress(0.03);
    root()?.classList.add('in');
    root()?.classList.remove('gone');
    heistAudio.startLoadingMusic();
    await wait(320);
    go();
  },
};
