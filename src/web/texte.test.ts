import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error Bau-Skript ohne Typen
import { swapTexts, webTexts } from '../../scripts/webedition.mjs';

const texts = webTexts() as Record<string, [string, string, string?]>;
const files = (dir: URL): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(new URL(`${e.name}/`, dir)) : /\.ts$/.test(e.name) && !/\.test\.ts$/.test(e.name) ? [readFileSync(new URL(e.name, dir), 'utf8')] : []));
const code = files(new URL('../', import.meta.url)).join('\n').replace(/^\s*(\/\/|\/?\*).*$/gm, '');

describe('Texte der Web-Fassung', () => {
  it('jeder Ersatz findet seine Stelle im Code', () => {
    const lost = Object.keys(texts).filter((k) => !(/\s/.test(k) ? code.includes(k) : code.includes(`'${k}'`)));
    expect(lost).toEqual([]);
  });

  it('nennt keine Klingen, Kugeln oder Toten', () => {
    const bad = /messer|klinge|kugel(?!blitz)|munition|töt|tödlich|blut|knife|blade|bullet|kill|deadly|blood|ammo/i;
    expect(Object.values(texts).flat().filter((t) => t && bad.test(t))).toEqual([]);
    const left = swapTexts(code, texts) as string;
    for (const w of ['Kampfmesser', 'Blutrinne', 'Blutmond', 'gezielt tödlich', 'verletzt und getötet']) expect(left, w).not.toContain(w);
  });
});
