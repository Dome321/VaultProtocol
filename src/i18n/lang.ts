/**
 * Sprache des Spiels. Geschrieben ist es auf Deutsch, `scripts/i18n.mjs` setzt beim Bauen die englischen Texte aus `en.json` daneben.
 * Hier steht nur, was erst zur Laufzeit feststeht: gewählte Sprache, Namen aus Kennungen, Zahlen und Geld.
 */
import names from './names.json';

const KEY = 'vaultprotocol.lang';
export type Lang = 'de' | 'en';

function pick(): Lang {
  const forced = (globalThis as { VAULT_LANG?: Lang }).VAULT_LANG;
  if (forced) return forced;
  if (!('document' in globalThis)) return 'de'; // Server und Tests
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'de' || saved === 'en') return saved;
  } catch { /* Speicher gesperrt */ }
  return /^de\b/i.test(navigator.language) ? 'de' : 'en';
}

export const LANG: Lang = pick();
export const en = LANG === 'en';
export const LOCALE = en ? 'en-US' : 'de-DE';

/** Wählt die Sprache. Die Texte stehen seit dem Laden fest, deshalb baut sich die Seite neu auf. */
export function setLang(lang: Lang): void {
  localStorage.setItem(KEY, lang);
  (globalThis as unknown as { location: { reload(): void } }).location.reload();
}

/** Namen von Wachen, Kameras und Tarnungen sind zugleich Kennungen (Koop, Spielstand) und bleiben deshalb deutsch gespeichert. */
export function tr(id: string): string {
  if (!en) return id;
  const map = names as Record<string, string>;
  const m = /^(.*?)( \d+)$/.exec(id);
  return map[id] ?? (m && map[m[1]] ? map[m[1]] + m[2] : id);
}

/** Markiert einen Text als Kennung: Er wird nicht übersetzt. */
export const kennung = (id: string): string => id;

export const num = (n: number, opt?: Intl.NumberFormatOptions): string => n.toLocaleString(LOCALE, opt);
export const usd = (n: number): string => (en ? `$${num(n)}` : `${num(n)} $`);
