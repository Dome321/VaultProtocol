/**
 * Paket für CrazyGames: baut die Web-Fassung, prüft sie gegen die Vorgaben der Seite und packt sie.
 * Aufruf: `npm run web` → release-web/VaultProtocol-CrazyGames.zip (index.html liegt oben im Archiv)
 * `VAULT_ADS=1` schaltet die Werbepausen frei; beim ersten Start auf der Seite sind sie verboten.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist-web');
const release = join(root, 'release-web');
execFileSync(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--logLevel', 'error'], { cwd: root, stdio: 'inherit', env: { ...process.env, VAULT_EDITION: 'web' } });

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const files = walk(dist);
const mb = files.reduce((n, f) => n + statSync(f).size, 0) / 1e6;
const problems = [];
if (mb > 50) problems.push(`${mb.toFixed(1)} MB, erlaubt sind 50`);
if (files.length > 1500) problems.push(`${files.length} Dateien, erlaubt sind 1500`);
const html = readFileSync(join(dist, 'index.html'), 'utf8');
if (/(?:src|href)="\/(?!\/)|url\(\/(?!\/)/.test(html)) problems.push('Pfad beginnt mit / statt relativ');
if (files.some((f) => /\.(mp3|map)$/.test(f))) problems.push('Schussaufnahme oder Quelltext-Karte im Paket');
const code = files.filter((f) => /\.(js|css|html)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
// Echte Waffenmarken, Texte über Tote und fremde Adressen haben in dieser Fassung nichts zu suchen
for (const w of ['Glock', 'Beretta', 'Walther', 'Desert Eagle', 'AK-47', 'M4A1', 'Barrett', 'Dragunow', 'Kampfmesser', 'Combat knife', 'getötet', 'Civilians killed', 'Blutrinne', 'deadly at any range']) if (code.includes(w)) problems.push(`Text „${w}“`);
const ok = /^https?:\/\/(sdk\.crazygames\.com|www\.w3\.org|localhost|127\.0\.0\.1)/;
for (const [u] of code.matchAll(/https?:\/\/[a-z0-9.-]+\.[a-z]{2,}[^\s"'`)\\]*/gi)) if (!ok.test(u) && !/github\.com|jcgt\.org|wikipedia|threejs|khronos|mozilla|chromium|webkit|shadertoy|arxiv|doi\.org/i.test(u)) problems.push(`Adresse ${u}`);
if (problems.length) {
  console.error(`Nicht gepackt:\n- ${[...new Set(problems)].join('\n- ')}`);
  process.exit(1);
}

mkdirSync(release, { recursive: true });
const zip = join(release, 'VaultProtocol-CrazyGames.zip');
rmSync(zip, { force: true });
execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, '-C', dist, ...readdirSync(dist)]);
const shop = join(root, 'media', 'crazygames');
if (existsSync(shop)) for (const f of walk(shop)) {
  const to = join(release, relative(shop, f));
  mkdirSync(join(to, '..'), { recursive: true });
  copyFileSync(f, to);
}
console.log(`Fertig: ${zip}, ${files.length} Dateien, ${mb.toFixed(1)} MB entpackt, ${(statSync(zip).size / 1e6).toFixed(1)} MB gepackt`);
