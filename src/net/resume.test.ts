import { describe, expect, it } from 'vitest';
import { forgetMatch, lastMatch, rememberMatch, RESUME_MS } from './resume';

const store = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage;
};

describe('Zurück ins Spiel', () => {
  it('merkt sich die Partie und vergisst sie nach einer Weile', () => {
    const s = store();
    rememberMatch(s, '?koop&steam=1&lobby=2', 'm01-lindenhof', 1000);
    expect(lastMatch(s, 5000)).toMatchObject({ query: '?koop&steam=1&lobby=2', mission: 'm01-lindenhof' });
    expect(lastMatch(s, 1000 + RESUME_MS)).toBeNull();
    forgetMatch(s);
    expect(lastMatch(s, 5000)).toBeNull();
  });
  it('führt den Gastgeber nur zurück, solange sein Server noch läuft', () => {
    const s = store();
    rememberMatch(s, '?koop', 'm01-lindenhof', 1000, 'start-1');
    expect(lastMatch(s, 2000, 'start-1')).not.toBeNull();
    expect(lastMatch(s, 2000, 'start-2')).toBeNull();
  });
  it('nimmt nichts Fremdes an', () => {
    const s = store();
    rememberMatch(s, 'https://boese.example', 'x', 1000);
    expect(lastMatch(s, 2000)).toBeNull();
    s.setItem('vaultprotocol.koopLast', '{kaputt');
    expect(lastMatch(s, 2000)).toBeNull();
  });
});
