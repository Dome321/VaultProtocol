/**
 * Einstieg der Web-Fassung: erst CrazyGames verbinden und den Spielstand holen, dann das Spiel starten
 * (es liest Sprache, Tasten und Einstellungen gleich beim Laden).
 */
import { portal, type PortalSdk } from './portal';

const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
/** Länger wartet niemand auf eine Schnittstelle, die vielleicht geblockt ist. */
const PATIENCE = 3500;

function script(src: string): Promise<void> {
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => no(new Error(src));
    document.head.appendChild(s);
  });
}

async function connect(): Promise<void> {
  await script(SDK_URL);
  const sdk = (window as unknown as { CrazyGames?: { SDK?: PortalSdk } }).CrazyGames?.SDK;
  if (!sdk) return;
  await sdk.init();
  if (late || sdk.environment === 'disabled') return;
  portal.attach(sdk, localStorage);
}

let late = false;
portal.load(true);
await Promise.race([
  connect().catch((e: unknown) => console.info('CrazyGames:', e)),
  new Promise<void>((r) => setTimeout(r, PATIENCE)),
]);
late = true;

try {
  // Ohne eigene Wahl gilt die Sprache, die CrazyGames für den Spieler nennt
  if (portal.locale && !localStorage.getItem('vaultprotocol.lang')) {
    const lang = /^de\b/i.test(portal.locale) ? 'de' : 'en';
    (globalThis as { VAULT_LANG?: string }).VAULT_LANG = lang;
    document.documentElement.lang = lang;
  }
} catch { /* Speicher gesperrt */ }

// Leertaste, Pfeile und Mausrad dürfen nicht die Seite rund um das Spiel verschieben
const typing = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;
window.addEventListener('keydown', (e) => {
  if (!typing(e.target) && /^(Space|Tab|Arrow\w+|PageUp|PageDown|Home|End|Quote|Slash)$/.test(e.code) && !(e.code === 'Space' && e.target instanceof HTMLButtonElement)) e.preventDefault();
});
window.addEventListener('wheel', (e) => {
  for (let el = e.target as Element | null; el; el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
    if (e.deltaY < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return;
  }
  e.preventDefault();
}, { passive: false });
window.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => document.hidden && portal.keep());
window.addEventListener('pagehide', () => portal.keep());

await import('../main');

export {};
