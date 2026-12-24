import { afterEach, describe, expect, it, vi } from 'vitest';
import { collect, translate } from '../../scripts/i18n.mjs';
import type { HeistSession, PlayerFrameInput } from '../core/heist';
import type { MissionDefinition } from '../core/mission';
import dict from './en.json';
import names from './names.json';

const files = import.meta.glob<string>(['../**/*.ts', '!../**/*.test.ts', '!../i18n/**'], { eager: true, query: '?raw', import: 'default' });
const known = (k: string) => k in dict || k in names || (/^(.*) \d+$/.exec(k)?.[1] ?? '-') in names;
const holes = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join();

async function game(lang: 'de' | 'en') {
  vi.resetModules();
  (globalThis as { VAULT_LANG?: string }).VAULT_LANG = lang;
  const { HeistSession } = await import('../core/heist');
  const { applyLiving } = await import('../core/living');
  const { WEAPONS } = await import('../core/weaponCatalog');
  const maps = await Promise.all(Object.values(import.meta.glob<Record<string, unknown>>('../levels/*.ts')).map((f) => f()));
  const missions = [...new Map(maps.flatMap((m) => Object.values(m)).filter((v): v is MissionDefinition => !!v && typeof v === 'object' && 'guards' in v && 'extraction' in v).map((m) => [m.id, m])).values()]
    .sort((a, b) => a.id.localeCompare(b.id));
  return { HeistSession, applyLiving, WEAPONS, missions };
}
afterEach(() => { delete (globalThis as { VAULT_LANG?: string }).VAULT_LANG; });

describe('Englische Fassung', () => {
  it('kennt jeden Text des Spiels', () => {
    const missing = Object.entries(files).flatMap(([f, code]) => collect(f, code.replace(/\r/g, '')).flatMap((s) => s.segs.flatMap((g) => (g.key && !known(g.key) ? [`${f}: ${g.key}`] : []))));
    expect(missing).toEqual([]);
  });

  it('zeigt nach der Umschaltung wirklich englische Texte', async () => {
    const { missions } = await game('en');
    expect(missions.find((m) => m.id === 'm01-lindenhof')!.name).toBe('Lindenhof Branch');
    expect((await import('./lang')).tr('Laser 3')).toBe('Laser 3');
    expect((await import('./lang')).tr('Arbeiter 2')).toBe('Worker 2');
  });

  it('setzt in jeder Übersetzung dieselben Werte ein', () => {
    expect(Object.entries(dict).filter(([k, v]) => holes(k) !== holes(v))).toEqual([]);
  });

  it('lässt Kennungen, Vergleiche und Seitenteile in Ruhe', () => {
    const t = (code: string) => translate('/src/a.ts', code, { Tür: 'Door', 'Tür {0} öffnen': 'Open door {0}', 'von {0}': 'by {0}' });
    expect(t("const a = { id: 'Tür' }; if (b === 'Tür') c('Tür');")).toContain("{ id: 'Tür' }; if (b === 'Tür') c((__en?`Door`:'Tür'));");
    expect(t('x = `Tür ${n + 1} öffnen`;')).toContain('(__en?`Open door ${n + 1}`:`Tür ${n + 1} öffnen`)');
    expect(t('x = `<b title="Tür">von ${g.id}</b>`;')).toContain('<b title="Door">by ${__tr(g.id)}</b>');
  });

  it('hat für jede Wache, Kamera und Person einen Namen', async () => {
    const { missions } = await game('de');
    const ids = missions.flatMap((m) => [...m.guards, ...(m.cameras ?? []), ...(m.civilians ?? [])].map((x) => x.id));
    expect([...new Set(ids)].filter((i) => /\p{Lu}/u.test(i) && !known(i))).toEqual([]);
  });

  it('spielt sich Schritt für Schritt wie die deutsche, damit beide zusammen im Koop spielen können', async () => {
    const run = async (lang: 'de' | 'en') => {
      const g = await game(lang);
      return g.missions.map((base, i) => {
        const m = g.applyLiving(base, 100 + i);
        const s: HeistSession = new g.HeistSession(m, () => true, undefined, { seed: 100 + i });
        const input = (t: number): PlayerFrameInput => ({
          pos: { x: m.playerStart.x + Math.sin(t / 90) * 2, y: m.playerStart.y, z: m.playerStart.z + Math.cos(t / 70) * 2 }, lookDir: { x: Math.sin(t / 50), y: 0, z: Math.cos(t / 50) },
          stance: 'stand', moving: true, holdingInteract: t % 200 > 40,
        });
        for (let t = 0; t < 60 * 20; t++) s.update(1 / 60, input(t));
        const at = (x: { id: string; pos: { x: number; z: number }; state?: unknown }) => [x.id, x.pos.x.toFixed(6), x.pos.z.toFixed(6), x.state];
        return JSON.stringify([m.id, s.status, s.elapsed, s.guards.map(at), s.civilians.map(at), s.police.units.map(at), s.completed, m.interactables.map((x) => x.id)]);
      });
    };
    const de = await run('de');
    const en = await run('en');
    expect(de.length).toBeGreaterThan(18);
    expect(en).toEqual(de);
  });

  it('ändert keine Kennung der Tarnungen, die im Spielstand steht', async () => {
    const ids = async (l: 'de' | 'en') => (await game(l)).WEAPONS.map((w) => [w.id, ...w.skins.map((s) => s.id)]);
    expect(await ids('en')).toEqual(await ids('de'));
  });
});
