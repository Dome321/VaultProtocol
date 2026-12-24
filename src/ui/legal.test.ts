import { describe, expect, it } from 'vitest';
import { licenseText } from '../../scripts/licenses.mjs';
import { clearOwnData, imprintReady } from './legal';

const files = import.meta.glob<string>(['../**/*.ts', '!../**/*.test.ts'], { eager: true, query: '?raw', import: 'default' });

describe('Über das Spiel', () => {
  it('löscht nur eigene Einträge', () => {
    const data = new Map([['vaultprotocol.campaign', '1'], ['vp.quality', 'low'], ['fremd', 'x']]);
    const store = { get length() { return data.size; }, key: (i: number) => [...data.keys()][i] ?? null, removeItem: (k: string) => void data.delete(k) } as Storage;
    expect(clearOwnData(store)).toBe(2);
    expect([...data.keys()]).toEqual(['fremd']);
  });

  it('zeigt das Impressum erst, wenn es ausgefüllt ist', () => {
    const full = { name: 'A', street: 'B', city: 'C', country: '', email: 'D' };
    expect(imprintReady(full)).toBe(true);
    expect(imprintReady({ ...full, street: '' })).toBe(false);
  });

  it('nennt jede mitgelieferte Bibliothek mit Lizenztext', () => {
    const t = licenseText();
    for (const s of ['three ', 'rapier3d-compat', 'ws ', 'Node.js', 'SIL OPEN FONT LICENSE', 'CC0', 'Apache License']) expect(t).toContain(s);
  });

  it('verspricht beim Datenschutz nichts Falsches: keine fremde Adresse im Spiel', () => {
    const calls = Object.entries(files).flatMap(([f, c]) => [...c.matchAll(/(fetch|sendBeacon|XMLHttpRequest|new WebSocket|new EventSource)\s*\(\s*([^)]*)/g)].map((m) => `${f}: ${m[0]}`));
    expect(calls.filter((c) => /https?:\/\/[a-z]/i.test(c))).toEqual([]);
    expect(Object.values(files).join('\n')).not.toMatch(/googletagmanager|google-analytics|sentry\.io|document\.cookie/);
    const keys = Object.values(files).flatMap((c) => [...c.matchAll(/(?:local|session)Storage\.setItem\('([^']+)'/g)].map((m) => m[1]));
    expect(keys.filter((k) => !/^(vaultprotocol|vp)\./.test(k))).toEqual([]);
  });
});
