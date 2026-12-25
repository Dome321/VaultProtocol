/**
 * Baut ein weitergebbares Windows-Paket: Spiel (dist/) + gebündelter Koop-Server + Node (node.cab) + Startdateien.
 * Aufruf: `npm run paket` → release/VaultProtocol/ und release/VaultProtocol.zip
 */
import { execFileSync } from 'node:child_process';
import { cpSync, readdirSync, readFileSync, statSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { brotliCompressSync, constants as zlib } from 'node:zlib';
import { build } from 'esbuild';
import { isPublic } from './edition.mjs';
import { licenseText } from './licenses.mjs';

const root = resolve(import.meta.dirname, '..');
// Die veröffentlichte Fassung (eigene Waffennamen) liegt getrennt, damit sie die private nicht überschreibt
const release = join(root, isPublic() ? 'release-public' : 'release');
const out = join(release, 'VaultProtocol');
// Nur das eigene Paket ersetzen, daneben liegen Trailer und Shop-Dateien
for (const old of ['VaultProtocol', 'VaultProtocol.zip', 'VaultProtocol.exe']) rmSync(join(release, old), { recursive: true, force: true });
mkdirSync(join(out, 'server'), { recursive: true });

cpSync(join(root, 'dist'), join(out, 'dist'), { recursive: true });
// Das Spiel selbst mit Brotli packen (kleiner als in der ZIP); der Server packt es beim ersten Abruf aus
for (const f of readdirSync(join(out, 'dist', 'assets')).filter((n) => /^index-.*\.js$/.test(n))) {
  const file = join(out, 'dist', 'assets', f);
  const data = readFileSync(file);
  writeFileSync(`${file}.br`, brotliCompressSync(data, { params: { [zlib.BROTLI_PARAM_QUALITY]: 11, [zlib.BROTLI_PARAM_LGWIN]: 24, [zlib.BROTLI_PARAM_SIZE_HINT]: data.length } }));
  rmSync(file);
}
await build({
  entryPoints: [join(root, 'server', 'relay.ts')],
  outfile: join(out, 'server', 'relay.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['bufferutil', 'utf-8-validate'],
  // ws ist CommonJS und braucht require() für die Node-Module
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
// LZX-Archiv statt node.exe: spart ~10 MB; `expand` ist in jedem Windows enthalten, die Startdatei entpackt beim ersten Mal
execFileSync('makecab.exe', ['/D', 'CompressionType=LZX', '/D', 'CompressionMemory=21', process.execPath, join(out, 'node.cab')], { stdio: 'ignore' });
// Lizenztexte der mitgelieferten Bibliotheken: gehören zu jeder Weitergabe dazu
writeFileSync(join(out, 'LIZENZEN.txt'), `\uFEFF${licenseText()}`);

const bat = [
  '@echo off',
  'chcp 65001 >nul',
  'title Vault Protocol',
  'cd /d "%~dp0"',
  'if not exist "%~dp0server\\relay.mjs" (echo Bitte die ZIP-Datei zuerst komplett entpacken. / Please extract the whole ZIP file first. & pause & exit /b 1)',
  'if not exist "%~dp0node.exe" (echo Erster Start, Spiel wird vorbereitet ... / First start, preparing the game ... & "%SystemRoot%\\System32\\expand.exe" "%~dp0node.cab" "%~dp0node.exe" >nul)',
  'if not exist "%~dp0node.exe" (echo Entpacken fehlgeschlagen, Ordner auf den Desktop legen. / Extracting failed, move the folder to the desktop. & pause & exit /b 1)',
  'start "" /min cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:8080/"',
  // voller Pfad: sonst kann Windows ein anderes, installiertes Node nehmen (oder keines finden)
  '"%~dp0node.exe" "%~dp0server\\relay.mjs"',
  'pause',
  '',
].join('\r\n');
writeFileSync(join(out, 'Vault Protocol starten.bat'), bat);
writeFileSync(
  join(out, 'LIESMICH.txt'),
  `\uFEFFVAULT PROTOCOL – allein oder im Koop (bis 4 Spieler)

START
1. ZIP mit Rechtsklick > "Alle extrahieren" entpacken (nicht direkt aus der ZIP starten).
2. "Vault Protocol starten.bat" doppelklicken (Windows 10/11, 64 Bit). Installiert werden muss nichts.
   - Meldet sich SmartScreen: "Weitere Informationen" > "Trotzdem ausführen".
   - Fragt die Windows-Firewall: Zugriff für PRIVATE Netzwerke erlauben.
3. Der Browser öffnet das Hauptmenü. Das schwarze Fenster offen lassen, solange gespielt wird.

EINFACHER: VaultProtocol.exe (eigene Datei, enthält alles)
Doppelklicken genügt. Das Spiel öffnet sich im Vollbild, F11 schaltet um. Beenden: im Hauptmenü oder mit Alt+F4. Der Spielstand der EXE ist vom Browser getrennt.

ZUM ERSTEN MAL DABEI?
Schnellstart > "Tankstelle Nordring" ist der einfachste Überfall. Oben links steht das Ziel, gelbe Pfeile schaltest du mit B ein.
Wichtigste Tasten: W A S D laufen, Maus umsehen, F halten = benutzen, 1 = Hände frei, 2 = Waffe, Q = drohen, B = Hilfen an/aus.

KOOP IM SELBEN WLAN
Jeder startet das Spiel auf seinem PC, so behält auch jeder seinen eigenen Spielstand.
1. Einer: Mit Freunden > "Eigenes Spiel eröffnen".
2. Alle anderen: Mit Freunden. Dort steht das Spiel mit Name und Spielerzahl. Anklicken, "Bereit".
3. Alle stehen im Hauptquartier des Gastgebers. Er wählt die Mission und startet.
Ohne Paket geht es auch: die Adresse des Gastgebers (steht bei ihm rechts unten) in Chrome oder Edge öffnen.

Das Spiel erscheint nicht in der Liste?
- Beide Seiten müssen der Windows-Firewall den Zugriff erlaubt haben (Netzwerkprofil "Privat").
- Schul- und Gast-WLANs trennen Geräte oft voneinander. Dann hilft nur ein Handy-Hotspot, mit dem sich alle verbinden.
- Sonst: Mit Freunden > "Adresse eingeben" und die Adresse des Gastgebers eintippen.

Freunde außerhalb deines WLANs (Server-Modus)
- Gastgeber: Mit Freunden > "Über das Internet" und ein Passwort setzen. Ohne Passwort lässt der Server niemanden von außen herein.
- Im Router Port 8080 (TCP) auf den Gastgeber-PC freigeben und ihnen deine öffentliche Adresse geben: http://DEINE-IP:8080/?koop
- Die Verbindung ist nicht verschlüsselt: nimm ein Passwort, das du sonst nirgends benutzt, und schließe den Port nach dem Spielen wieder.
- Manche Anschlüsse (DS-Lite, viele Mobilfunknetze) erlauben keine Portfreigabe.

Admin-Menü (nur auf dem Gastgeber-PC): in der Lobby, im Menü mit Esc oder mit Taste P im Einsatz. Hinauswerfen, sperren, Mission verändern.
Ein Einsatz mit Eingriffen zählt für niemanden als Geld oder Rekord.

Beenden: das schwarze Fenster schließen.
`,
);
writeFileSync(
  join(out, 'README.txt'),
  `\uFEFFVAULT PROTOCOL - alone or in co-op (up to 4 players)

The game follows the language of your browser. Change it in the main menu: Settings > Language.

1. Right-click the ZIP file > "Extract all" (do not start it from inside the ZIP).
2. Double-click "Vault Protocol starten.bat" (Windows 10/11, 64 bit). Nothing gets installed.
   - If SmartScreen appears: "More info" > "Run anyway".
   - If the Windows firewall asks: allow access for PRIVATE networks.
3. Your browser opens the main menu. Keep the black window open while you play.

EASIER: VaultProtocol.exe (separate file, contains everything)
Double-click it. The game opens in full screen, F11 toggles it. Quit from the main menu or with Alt+F4. Its save is separate from the browser's.

KEYS
W A S D move, mouse looks, hold F to use, 1 = hands free, 2 = weapon, Q = threaten, B = assists on/off.

CO-OP ON THE SAME WI-FI
Everybody starts the game on their own PC and keeps their own save.
1. One player: With friends > "Open your own game".
2. Everybody else: With friends. The game is listed with name and number of players. Click it, then "Ready".
3. Everybody stands in the host's headquarters. The host picks the mission and starts.

The game is not listed?
- Both sides must have allowed access in the Windows firewall (network profile "Private").
- School and guest networks often keep devices apart. Use a phone hotspot that everybody joins.
- Otherwise: With friends > "Enter address" and type the host's address.

Friends outside your Wi-Fi
- Host: With friends > "Over the internet" and set a password. Without one the server lets nobody in from outside.
- Forward port 8080 (TCP) in your router to the host PC and give them http://YOUR-IP:8080/?koop
- The connection is not encrypted: use a password you use nowhere else and close the port afterwards.
`.replace(/\r?\n/g, '\r\n'),
);
if (isPublic() && !readFileSync(join(root, 'src', 'imprint.json'), 'utf8').match(/"name": "[^"]/)) console.warn('ACHTUNG: src/imprint.json ist leer, das Impressum fehlt in dieser Fassung.');
const zip = join(release, 'VaultProtocol.zip');
execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, '-C', release, 'VaultProtocol']);
console.log(`Fertig: ${zip}`);

// VaultProtocol.exe: eine Datei zum Doppelklicken. Der Übersetzer csc.exe gehört zu jedem Windows (.NET Framework 4)
const csc = join(process.env.SystemRoot ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
const exe = join(release, 'VaultProtocol.exe');
execFileSync(csc, [
  '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001', `/out:${exe}`, `/win32icon:${join(root, 'scripts', 'spiel.ico')}`, `/resource:${zip},spiel.zip`,
  ...['barlow-500.ttf', 'barlow-800.ttf'].map((f) => `/resource:${join(root, 'scripts', 'start', f)},${f}`),
  '/r:System.IO.Compression.dll', '/r:System.IO.Compression.FileSystem.dll', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', join(root, 'scripts', 'start', 'Starter.cs'), join(root, 'scripts', 'start', 'Titelbild.cs'),
], { stdio: 'inherit' });
console.log(`Fertig: ${exe} (${(statSync(exe).size / 1e6).toFixed(1)} MB)`);
