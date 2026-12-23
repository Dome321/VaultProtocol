/**
 * Baut ein weitergebbares Windows-Paket: Spiel (dist/) + gebündelter Koop-Server + Node (node.cab) + Startdateien.
 * Aufruf: `npm run paket` → release/VaultProtocol/ und release/VaultProtocol.zip
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, cpSync, statSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'release', 'VaultProtocol');
rmSync(join(root, 'release'), { recursive: true, force: true });
mkdirSync(join(out, 'server'), { recursive: true });

cpSync(join(root, 'dist'), join(out, 'dist'), { recursive: true });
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
const mit = readFileSync(join(root, 'node_modules', 'ws', 'LICENSE'), 'utf8').split(/\r?\n/).filter((l) => !/^Copyright/.test(l)).join('\n').trim();
const notices = ['three', '@dimforge/rapier3d-compat', 'ws'].map((n) => {
  const { version } = JSON.parse(readFileSync(join(root, 'node_modules', n, 'package.json'), 'utf8'));
  return `${n} ${version}\n\n${readFileSync(join(root, 'node_modules', n, 'LICENSE'), 'utf8').trim()}`;
});
notices.push(`Node.js ${process.version}\n\nCopyright Node.js contributors. All rights reserved.\n\n${mit}\n\nBestandteile von Node.js: https://github.com/nodejs/node/blob/${process.version}/LICENSE`);
notices.push('Schrift Barlow: SIL Open Font License 1.1, siehe dist/fonts/LICENSE.txt');
notices.push('Schussaufnahmen: The Free Firearm Sound Library (Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney), CC0\nhttps://opengameart.org/content/the-free-firearm-sound-library');
writeFileSync(join(out, 'LIZENZEN.txt'), '\uFEFF' + notices.join(`\n\n${'='.repeat(78)}\n\n`).replace(/\r?\n/g, '\r\n'));

const bat = [
  '@echo off',
  'chcp 65001 >nul',
  'title Vault Protocol',
  'cd /d "%~dp0"',
  'if not exist "%~dp0server\\relay.mjs" (echo Bitte die ZIP-Datei zuerst komplett entpacken. & pause & exit /b 1)',
  'if not exist "%~dp0node.exe" (echo Erster Start: Spiel wird vorbereitet ... & "%SystemRoot%\\System32\\expand.exe" "%~dp0node.cab" "%~dp0node.exe" >nul)',
  'if not exist "%~dp0node.exe" (echo Entpacken fehlgeschlagen. Ordner z. B. auf den Desktop legen. & pause & exit /b 1)',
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
Doppelklicken genügt. Das Spiel öffnet sich als eigenes Fenster, Schließen beendet alles. Der Spielstand der EXE ist vom Browser getrennt.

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
const zip = join(root, 'release', 'VaultProtocol.zip');
execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, '-C', join(root, 'release'), 'VaultProtocol']);
console.log(`Fertig: ${zip}`);

// VaultProtocol.exe: eine Datei zum Doppelklicken. Der Übersetzer csc.exe gehört zu jedem Windows (.NET Framework 4)
const csc = join(process.env.SystemRoot ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
const exe = join(root, 'release', 'VaultProtocol.exe');
execFileSync(csc, [
  '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001', `/out:${exe}`, `/win32icon:${join(root, 'scripts', 'spiel.ico')}`, `/resource:${zip},spiel.zip`,
  '/r:System.IO.Compression.dll', '/r:System.IO.Compression.FileSystem.dll', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', join(root, 'scripts', 'Starter.cs'),
], { stdio: 'inherit' });
console.log(`Fertig: ${exe} (${(statSync(exe).size / 1e6).toFixed(1)} MB)`);
