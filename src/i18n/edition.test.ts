import { describe, expect, it } from 'vitest';
import { BRANDS, editionPlugin, OWN_NAMES } from '../../scripts/edition.mjs';
import { WEAPONS } from '../core/weaponCatalog';
import dict from './en.json';

const files = import.meta.glob<string>(['../**/*.ts', '!../**/*.test.ts'], { eager: true, query: '?raw', import: 'default' });
const catalog = files['../core/weaponCatalog.ts'];

describe('Veröffentlichte Fassung', () => {
  const build = () => editionPlugin(true).transform(catalog, 'C:\\x\\src\\core\\weaponCatalog.ts')!.code;

  it('ersetzt jeden Markennamen und lässt die Kennungen', () => {
    const code = build();
    expect(BRANDS.test(catalog)).toBe(false);
    expect(code.match(BRANDS)).toBeNull();
    expect([...code.matchAll(/^ {4}id: '([^']+)', name/gm)].map((m) => m[1])).toEqual(WEAPONS.map((w) => w.id));
  });

  it('vergibt keinen Namen doppelt und kennt ihn auf Englisch', () => {
    const names = [...build().matchAll(/^ {4}id: '[^']+', name: '([^']+)'/gm)].map((m) => m[1]);
    expect(new Set(names).size).toBe(names.length);
    expect(Object.values(OWN_NAMES).filter((n) => !(n in dict))).toEqual([]);
  });

  it('nennt außerhalb des Katalogs nirgends eine Marke im Text', () => {
    const hits = Object.entries(files).filter(([f]) => !f.endsWith('weaponCatalog.ts')).flatMap(([f, c]) => c.split('\n').filter((l) => !/^\s*(\/\/|\/?\*)/.test(l)).flatMap((l) => [...l.replace(/\/\/ .*$|\/\*.*?\*\//g, '').matchAll(/(['`])(?:(?!\1).)*\1/g)].filter((m) => BRANDS.test(m[0])).map((m) => `${f}: ${m[0]}`)));
    expect(hits).toEqual([]);
  });
});
