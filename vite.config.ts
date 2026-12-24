import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { demoGuard, editionPlugin, isDemo, LEVEL } from './scripts/edition.mjs';
import { i18nPlugin } from './scripts/i18n.mjs';
import { licensePlugin } from './scripts/licenses.mjs';
import { isWeb, webDict, webPlugin, webTexts } from './scripts/webedition.mjs';

const texts = (file: string) => JSON.parse(readFileSync(new URL(`./src/i18n/${file}.json`, import.meta.url), 'utf8')) as Record<string, string>;

export default defineConfig({
  // Relative Pfade: Spieleportale liefern das Spiel aus einem Unterordner aus
  base: './',
  define: { __VAULT_WEB__: JSON.stringify(isWeb()), __VAULT_DEMO__: JSON.stringify(isDemo()), __VAULT_ADS__: JSON.stringify(isWeb() && process.env.VAULT_ADS === '1') },
  plugins: [demoGuard(), webPlugin(), editionPlugin(), i18nPlugin({ ...texts('en'), ...(isWeb() ? webDict(webTexts()) : {}) }, texts('names')), licensePlugin()],
  server: { port: 5173 },
  // Rapier-compat bettet sein WASM ein (~4 MB) – lokal unkritisch.
  // Demo: Karten, die niemand benutzt, sollen auch nicht im Paket liegen (`demoGuard` prüft es)
  build: { ...(isDemo() ? { rolldownOptions: { treeshake: { moduleSideEffects: (id: string) => !LEVEL.test(id) } } } : {}), chunkSizeWarningLimit: 6000, outDir: isWeb() ? 'dist-web' : isDemo() ? 'dist-demo' : 'dist' },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // Manche Prüfung spielt ganze Einsätze durch; unter Last reichen 5 s dafür nicht
    testTimeout: 30_000,
  },
});
