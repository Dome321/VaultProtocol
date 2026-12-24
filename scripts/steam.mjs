/**
 * Baut die Steam-Fassung: eigenes Programm mit eingebautem Koop-Server, Erfolgen, Cloud und Einladungen.
 *   npm run steam              → release-steam/spiel/
 *   npm run steam -- --demo    → release-steam/demo/
 *   npm run steam -- --test    → release-steam/test/  (mit Steam-Ersatz und Entwicklerwerkzeugen, nie ausliefern)
 * Electron und steamworks.js liegen fertig gebaut in `steam-werkzeuge/` (nicht im Repository, Prüfsummen in `steam-werkzeuge.json`).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { BRANDS } from './edition.mjs';
import { licenseText } from './licenses.mjs';

const root = resolve(import.meta.dirname, '..');
const demo = process.argv.includes('--demo');
const testing = process.argv.includes('--test');
const tools = process.env.VAULT_STEAM_TOOLS ?? join(root, 'steam-werkzeuge');
const TOOLS = {
  'electron-v45.8.2-win32-x64.zip': 'https://github.com/electron/electron/releases/tag/v45.8.2',
  'steamworks.js-0.4.0.tgz': 'https://registry.npmjs.org/steamworks.js/-/steamworks.js-0.4.0.tgz',
};
const sums = JSON.parse(readFileSync(join(root, 'scripts', 'steam-werkzeuge.json'), 'utf8'));
for (const [name, from] of Object.entries(TOOLS)) {
  const file = join(tools, name);
  if (!existsSync(file)) throw new Error(`Es fehlt ${file}\nQuelle: ${from}`);
  if (createHash('sha256').update(readFileSync(file)).digest('hex') !== sums[name]) throw new Error(`Falsche Prüfsumme: ${file}`);
}
const ids = JSON.parse(readFileSync(join(root, 'desktop', 'steam.json'), 'utf8'));
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const title = demo ? 'Vault Protocol Demo' : 'Vault Protocol';
const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
const csc = join(process.env.SystemRoot ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');

// ── Spiel ──
const dist = join(root, demo ? 'dist-demo' : 'dist');
if (!process.argv.includes('--quick')) {
  execFileSync(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit', env: { ...process.env, VAULT_EDITION: demo ? 'demo' : 'public' } });
}
const code = readdirSync(join(dist, 'assets')).filter((n) => n.endsWith('.js')).map((n) => readFileSync(join(dist, 'assets', n), 'utf8')).join('\n');
if (BRANDS.test(code)) throw new Error(`Markenname im Paket: ${BRANDS.exec(code)[0]}`);

// ── Programm ──
const out = join(root, 'release-steam', (testing ? 'test' : '') + (demo ? 'demo' : testing ? '' : 'spiel'));
rmSync(out, { recursive: true, force: true });
const app = join(out, 'resources', 'app');
mkdirSync(app, { recursive: true });
execFileSync(tar, ['-xf', join(tools, 'electron-v45.8.2-win32-x64.zip'), '-C', out]);
rmSync(join(out, 'resources', 'default_app.asar'), { force: true });
rmSync(join(out, 'version'), { force: true });
for (const f of readdirSync(join(out, 'locales'))) if (!/^(de|en-US)\.pak$/.test(f)) rmSync(join(out, 'locales', f));
renameSync(join(out, 'LICENSE'), join(out, 'LICENSE.electron.txt'));

cpSync(dist, join(app, 'dist'), { recursive: true });
cpSync(join(root, 'scripts', 'spiel.ico'), join(app, 'spiel.ico'));
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'vault-protocol', productName: title, version, main: 'main.cjs' }, null, 2));
await build({
  entryPoints: { main: join(root, 'desktop', 'main.ts'), preload: join(root, 'desktop', 'preload.ts') },
  outdir: app, outExtension: { '.js': '.cjs' }, bundle: true, platform: 'node', format: 'cjs', target: 'node22', minifySyntax: true,
  external: ['electron', 'bufferutil', 'utf-8-validate'],
  define: { __TESTING__: String(testing), __DEMO__: String(demo), __VAULT_WEB__: 'false', __VAULT_ADS__: 'false', __VAULT_DEMO__: String(demo) },
});
if (!testing && /VAULT_FAKE|VAULT_APP_ID/.test(readFileSync(join(app, 'main.cjs'), 'utf8'))) throw new Error('Prüfcode im ausgelieferten Programm');

const sw = join(app, 'steamworks');
mkdirSync(sw, { recursive: true });
execFileSync(tar, ['-xf', join(tools, 'steamworks.js-0.4.0.tgz'), '-C', sw, '--strip-components=1', 'package/index.js', 'package/LICENSE', 'package/dist/win64/steam_api64.dll', 'package/dist/win64/steamworksjs.win32-x64-msvc.node']);
writeFileSync(join(sw, 'package.json'), '{"type":"commonjs"}');
writeFileSync(join(out, 'LIZENZEN.txt'), `\uFEFF${licenseText()}\n\n${'='.repeat(60)}\nElectron (MIT)\n\n${readFileSync(join(out, 'LICENSE.electron.txt'), 'utf8')}\nChromium und seine Bestandteile: LICENSES.chromium.html\n\n${'='.repeat(60)}\nsteamworks.js (MIT)\n\n${readFileSync(join(sw, 'LICENSE'), 'utf8')}\nSteamworks SDK: © Valve Corporation\n`);

// ── Programmdatei: Name, Symbol, Angaben ──
const exe = join(out, 'VaultProtocol.exe');
renameSync(join(out, 'electron.exe'), exe);
const temp = join(root, 'release-steam', `zwischen-${demo ? 'demo' : 'spiel'}`);
mkdirSync(temp, { recursive: true });
writeFileSync(join(temp, 'info.cs'), `\uFEFFusing System.Reflection;
[assembly: AssemblyTitle("${title}")] [assembly: AssemblyProduct("${title}")] [assembly: AssemblyVersion("${version}.0")] [assembly: AssemblyFileVersion("${version}.0")]
static class P { static void Main() { } }`);
execFileSync(csc, ['/nologo', '/target:winexe', `/out:${join(temp, 'info.exe')}`, `/win32icon:${join(root, 'scripts', 'spiel.ico')}`, join(temp, 'info.cs')], { stdio: 'inherit' });
execFileSync(csc, ['/nologo', '/platform:x64', '/codepage:65001', `/out:${join(temp, 'resource.exe')}`, join(root, 'scripts', 'ExeResource.cs')], { stdio: 'inherit' });
execFileSync(join(temp, 'resource.exe'), [join(temp, 'info.exe'), exe], { stdio: 'inherit' });

// Electron-Schalter abstellen, mit denen sich das Programm als gewöhnliches Node missbrauchen ließe (https://www.electronjs.org/docs/latest/tutorial/fuses)
const bytes = readFileSync(exe);
const mark = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX');
const at = bytes.indexOf(mark);
if (at < 0 || bytes[at + mark.length] !== 1) throw new Error('Electron-Schalter nicht gefunden');
const wire = at + mark.length + 2;
for (const fuse of [0, 2, 3, 7]) if (bytes[wire + fuse] === 0x31) bytes[wire + fuse] = 0x30;
writeFileSync(exe, bytes);
rmSync(temp, { recursive: true, force: true });

const size = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).reduce((n, f) => n + statSync(join(f.parentPath, f.name)).size, 0);
console.log(`Fertig: ${out} (${(size(out) / 1e6).toFixed(0)} MB)`);
if (!testing) {
  // Beschreibung für SteamPipe: `steamcmd +login NAME +run_app_build <Datei> +quit`, Anleitung in media/steam/STEAM.md
  const [appId, depotId] = demo ? [ids.demoAppId, ids.demoDepotId] : [ids.appId, ids.depotId];
  if (!appId || !depotId) console.warn('Hinweis: In desktop/steam.json fehlen App- und Depot-ID. Das Programm läuft so ohne Steam, hochladen geht noch nicht.');
  else {
    writeFileSync(join(root, 'release-steam', `hochladen_${demo ? 'demo' : 'spiel'}.vdf`), `"AppBuild"
{
  "AppID" "${appId}"
  "Desc" "${title} ${version}"
  "ContentRoot" "${out.replaceAll('\\', '\\\\')}"
  "BuildOutput" "${join(root, 'release-steam', 'protokoll').replaceAll('\\', '\\\\')}"
  "Depots"
  {
    "${depotId}"
    {
      "FileMapping" { "LocalPath" "*" "DepotPath" "." "recursive" "1" }
    }
  }
}
`);
  }
}
