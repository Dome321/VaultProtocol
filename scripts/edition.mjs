/**
 * Fassungen aus einem Code (`VAULT_EDITION=public|web|demo`). Dieser Quelltext benutzt überall eigene Waffennamen,
 * hier ließen sich Namen für die veröffentlichten Fassungen beim Bauen ersetzen.
 */
export const OWN_NAMES = {};
/** Woran ein Markenname zu erkennen ist (Prüfung des fertigen Pakets). */
export const BRANDS = /Walther|Glock|Beretta|\bColt\b|SIG Sauer|Desert Eagle|\bUzi\b|\bHK MP5|\bFN (P90|M249)|SPAS-12|AK-47|M4A1\b(?!')|Steyr|Dragunow|Dragunov|Accuracy AWM|Barrett|Heckler/;

export const isPublic = () => ['public', 'web', 'demo'].includes(process.env.VAULT_EDITION ?? '');

export function editionPlugin(on = isPublic()) {
  return {
    name: 'vault-edition',
    enforce: 'pre',
    transform(code, id) {
      if (!on || !id.replace(/\\/g, '/').endsWith('/src/core/weaponCatalog.ts')) return null;
      return { code: code.replace(/(id: '[^']+', name: )'([^']+)'/g, (all, head, name) => (OWN_NAMES[name] ? `${head}'${OWN_NAMES[name]}'` : all)), map: null };
    },
  };
}

export const isDemo = () => process.env.VAULT_EDITION === 'demo';
export const LEVEL = /[\\/]src[\\/]levels[\\/]/;
/** Karten der Demo (und was sie brauchen); alles andere aus `src/levels/` darf nicht im Paket landen. */
const DEMO_LEVELS = /levels[\\/](greybox|probelauf|tankstelle|juwelier|kit)\.ts$/;

export function demoGuard() {
  return {
    name: 'vault-demo',
    generateBundle(_opt, bundle) {
      if (!isDemo()) return;
      const extra = Object.values(bundle).flatMap((c) => Object.entries(c.modules ?? {})).filter(([id, m]) => LEVEL.test(id) && !DEMO_LEVELS.test(id) && m.renderedLength > 0).map(([id]) => id);
      if (extra.length) this.error(`Gesperrte Karten stecken in der Demo: ${extra.join(', ')}`);
    },
  };
}
