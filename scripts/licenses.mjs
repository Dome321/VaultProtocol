/** Lizenztexte aller mitgelieferten Teile. Liegt als `licenses.txt` im Spiel und als LIZENZEN.txt im Paket. */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const read = (...p) => readFileSync(join(root, ...p), 'utf8').trim();

export function licenseText() {
  const mit = read('node_modules', 'ws', 'LICENSE').split(/\r?\n/).filter((l) => !/^Copyright/.test(l)).join('\n').trim();
  const parts = ['three', '@dimforge/rapier3d-compat', 'ws'].map((n) => `${n} ${JSON.parse(read('node_modules', n, 'package.json')).version}\n\n${read('node_modules', n, 'LICENSE')}`);
  parts.push(`Node.js ${process.version} (Windows package only)\n\nCopyright Node.js contributors. All rights reserved.\n\n${mit}\n\nNode.js components: https://github.com/nodejs/node/blob/${process.version}/LICENSE`);
  parts.push(`Barlow Condensed (font)\n\n${read('public', 'fonts', 'LICENSE.txt')}`);
  parts.push('Gunshot recordings: The Free Firearm Sound Library (Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney), CC0\nhttps://opengameart.org/content/the-free-firearm-sound-library');
  return parts.join(`\n\n${'='.repeat(78)}\n\n`).replace(/\r?\n/g, '\r\n');
}

/** Legt `licenses.txt` neben die index.html und zeigt sie auch auf dem Entwicklungsserver. */
export function licensePlugin() {
  return {
    name: 'vault-licenses',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: `\uFEFF${licenseText()}` });
    },
    configureServer(server) {
      server.middlewares.use('/licenses.txt', (_req, res) => {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(licenseText());
      });
    },
  };
}
