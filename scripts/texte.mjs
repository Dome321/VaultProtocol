/** Listet alle Texte ohne englische Übersetzung (`--alle` zeigt alle): node scripts/texte.mjs */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { collect } from './i18n.mjs';

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.ts$/.test(e.name) && !/\.(test|d)\.ts$/.test(e.name) ? [`${d}/${e.name}`] : []));
const dict = existsSync('src/i18n/en.json') ? JSON.parse(readFileSync('src/i18n/en.json', 'utf8')) : {};
const names = JSON.parse(readFileSync('src/i18n/names.json', 'utf8'));
const all = process.argv.includes('--alle');
const seen = new Set();
for (const f of walk('src').filter((x) => !x.includes('/i18n/'))) {
  const keys = collect(f, readFileSync(f, 'utf8')).flatMap((s) => s.segs.flatMap((g) => g.key ?? [])).filter((k) => !seen.has(k) && seen.add(k) && (all || !(k in dict || k in names || (/^(.*) \d+$/.exec(k)?.[1] ?? '') in names)));
  if (keys.length) console.log(`## ${f} ${keys.length}\n${keys.map((k) => JSON.stringify(k)).join('\n')}`);
}
