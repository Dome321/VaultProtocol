/**
 * Koop-Server zum Selbststarten: `npm run host` oder die Startdatei im Paket.
 * Zeigt die Adresse, die der Gastgeber seinen Mitspielern gibt.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startHost, type GameHost } from './host';

const port = Number(process.env.PORT ?? 8080);
const root = resolve(import.meta.dirname, '..', 'dist');
/** Meldungen im Fenster: Deutsch auf deutschem Windows, sonst Englisch. */
const say = (de: string, english: string): string => (Intl.DateTimeFormat().resolvedOptions().locale.startsWith('de') ? de : english);

if (!existsSync(join(root, 'index.html'))) {
  console.error(say('dist/ fehlt – bitte zuerst `npm run build` (oder `npm run host`, das baut automatisch).', 'dist/ is missing, run `npm run build` first (or `npm run host`, which builds it).'));
  process.exit(1);
}

/** Gestartet von VaultProtocol.exe: Fortschritt auf der Ausgabe melden und mit dem Startprogramm enden. */
const starter = process.env.VAULT_START === '1';
if (starter) process.stdin.on('end', () => process.exit(0)).on('error', () => process.exit(0)).resume();

let host: GameHost;
try {
  // Passwort vorab setzen geht auch: PASSWORT=… vor dem Start; sonst im Admin-Menü der Lobby
  host = await startHost({ root, port, bans: resolve(import.meta.dirname, 'gesperrt.json'), password: process.env.PASSWORT ?? null, warn: (de, en) => console.error(say(de, en)), signal: starter ? (what, value) => console.log(`@${what} ${value.replace(/[^0-9.]/g, '')}`) : undefined });
} catch (e) {
  console.error((e as NodeJS.ErrnoException).code === 'EADDRINUSE' ? say(`\n  Port ${port} ist belegt – läuft das Spiel schon in einem anderen Fenster?\n`, `\n  Port ${port} is in use. Is the game already running in another window?\n`) : e);
  process.exit(1);
}
console.log(say('\n  VAULT PROTOCOL – Koop-Server läuft\n', '\n  VAULT PROTOCOL - co-op server is running\n'));
console.log(say('  Nur EINER startet dieses Fenster. Alle anderen öffnen im Browser seine Adresse:\n', '  Only ONE player starts this window. Everybody else opens the address in a browser:\n'));
host.lan().forEach((ip, i) => console.log(`  ${i === 0 ? say('Für Mitspieler: ', 'For friends:    ') : say('  (sonst diese) ', '  (or this one) ')} ${ip}`));
console.log(`\n  ${say('Auf diesem PC:', 'On this PC:   ')}    http://localhost:${port}/`);
console.log(say('\n  Beenden mit Strg+C.\n', '\n  Press Ctrl+C to stop.\n'));
