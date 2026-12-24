import { WEB } from '../edition';
import { desktop } from '../desktop';
import { portal } from '../web/portal';
import imprint from '../imprint.json';
import { esc, type Menu, type MenuEntry, type MenuPage } from './menu';

/** Angaben des Herausgebers aus `src/imprint.json`. Leer = in der privaten Fassung nicht nötig, der Punkt fehlt dann. */
export const imprintReady = (i: typeof imprint = imprint): boolean => Boolean(i.name && i.street && i.city && i.email);

/** Alles, was das Spiel im Browser ablegt, beginnt mit einem dieser Wörter. */
const OWN_KEYS = /^(vaultprotocol|vp)\./;

export function clearOwnData(store: Storage): number {
  const mine = Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((k) => OWN_KEYS.test(k));
  for (const k of mine) store.removeItem(k);
  return mine.length;
}

const CONTENT = `<h2>Inhalte</h2>
  <p>Das Spiel handelt von Raubüberfällen. Menschen werden mit Schusswaffen und Messern bedroht, gefesselt, verletzt und getötet.</p>
  <p>Ein Einsatz spielt in einem Casino. Glücksspiel gibt es nicht, auch keine Käufe mit echtem Geld. Alkohol ist zu sehen.</p>
  <p>Beim Alarm blinkt rotes Licht, Schüsse blitzen und sind laut.</p>
  <p>Personen, Firmen und Orte sind erfunden.</p>`;

const PRIVACY = WEB ? `<h2>Datenschutz</h2>
  <p>Das Spiel schickt dem Entwickler nichts.</p>
  <p><b>Auf deinem Gerät</b> liegen Spielstand, Einstellungen und Pläne, bis du sie löschst.</p>
  <p><b>Auf CrazyGames</b> speichert die Seite denselben Spielstand in deinem Konto, falls du angemeldet bist. Für alles, was die Seite selbst tut, gilt ihre Datenschutzerklärung.</p>
  <p>Die Funkstimmen spricht dein Gerät selbst.</p>` : `<h2>Datenschutz</h2>
  <p>Das Spiel schickt dem Entwickler nichts. Es gibt keine Anmeldung, keine Werbung, keine Auswertung und keine Cookies.</p>
  <p><b>Auf deinem Gerät</b> liegen Spielstand, Einstellungen, Pläne und dein Spielername, bis du sie löschst.</p>
  <p><b>Mit Freunden</b> verbindet sich dein Spiel direkt mit dem PC des Gastgebers. Er bekommt deinen Spielernamen, deine Netzwerkadresse und deine Spielzüge. Im eigenen WLAN sehen andere Spieler sein offenes Spiel mit Name und Spielerzahl.</p>
  <p>Sperrt der Gastgeber jemanden, merkt sich sein PC Name und Netzwerkadresse, bis er die Sperre aufhebt.</p>
  <p>Die Funkstimmen spricht dein Gerät selbst.</p>`;

const STEAM = `<p><b>In der Steam-Cloud</b> liegt derselbe Spielstand, falls du sie eingeschaltet hast. Erfolge und Einladungen laufen über Steam. Dort gilt die Datenschutzerklärung von Valve. Spielst du über Steam mit Freunden, verbindet Steam eure PCs. Dabei kann dein Freund deine Netzwerkadresse sehen.</p>`;

const PARTS: readonly (readonly [string, string])[] = [
  ['Three.js', 'MIT'],
  ['Rapier', 'Apache 2.0'],
  ...(WEB ? [] : [['ws', 'MIT'], ['Node.js', 'MIT']] as const),
  ...(desktop ? [['Electron', 'MIT'], ['steamworks.js', 'MIT']] as const : []),
  ['Barlow Condensed', 'SIL OFL 1.1'],
  ...(WEB ? [] : [['Free Firearm Sound Library', 'CC0']] as const),
];
const LICENSES = `<h2>Lizenzen</h2>
  <ul>${PARTS.map(([name, license]) => `<li><b>${name}</b> ${license}</li>`).join('')}</ul>
  <p>Enter öffnet alle Texte in voller Länge.</p>`;

/** Lizenztexte über dem Spiel zeigen: auf Spieleseiten darf kein neues Fenster aufgehen. */
async function showLicenses(): Promise<void> {
  const text = await fetch('licenses.txt').then((r) => (r.ok ? r.text() : ''), () => '');
  const root = document.createElement('div');
  root.id = 'licenses';
  root.style.cssText = 'position:fixed;inset:0;z-index:900;background:#141516;color:#fff;overflow:auto;padding:24px 32px;font:500 16px/1.4 "Barlow Condensed","Arial Narrow",sans-serif;white-space:pre-wrap';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Zurück';
  close.style.cssText = 'position:sticky;top:0;float:right;background:#ffd400;color:#141516;border:0;padding:10px 24px;font:700 20px "Barlow Condensed","Arial Narrow",sans-serif;cursor:pointer';
  const end = () => {
    window.removeEventListener('keydown', onKey, true);
    root.remove();
  };
  const onKey = (e: KeyboardEvent) => {
    e.stopImmediatePropagation();
    if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Backspace') {
      e.preventDefault();
      end();
    }
  };
  close.onclick = end;
  root.append(close, text);
  window.addEventListener('keydown', onKey, true);
  document.body.appendChild(root);
  close.focus();
}

export function createLegal(menu: Menu): MenuPage {
  const wipe: MenuPage = {
    title: 'Daten löschen',
    entries: () => [
      { label: 'Alles löschen', action: () => { clearOwnData(localStorage); clearOwnData(sessionStorage); portal.forget(); location.reload(); }, detail: '<h2>Alles löschen</h2><p>Spielstand, Einstellungen, Pläne und Name verschwinden von diesem Gerät. Das lässt sich nicht rückgängig machen.</p>' },
      { label: 'Behalten', action: () => menu.back() },
    ],
  };
  return {
    title: 'Über das Spiel',
    entries: (): MenuEntry[] => [
      { label: 'Inhalte', detail: CONTENT },
      { label: 'Datenschutz', detail: desktop?.steam ? PRIVACY + STEAM : PRIVACY },
      { label: 'Daten löschen', action: () => menu.push(wipe) },
      { label: 'Lizenzen', action: () => (WEB ? void showLicenses() : window.open('licenses.txt', '_blank', 'noopener')), detail: LICENSES },
      ...(imprintReady() ? [{ label: 'Impressum', detail: `<h2>Impressum</h2><p>${[imprint.name, imprint.street, imprint.city, imprint.country, imprint.email].filter(Boolean).map(esc).join('<br>')}</p>` }] : []),
    ],
  };
}
