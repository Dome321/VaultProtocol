import { describe, expect, it } from 'vitest';
import { newCampaign } from './campaign';
import { exportCode, importCode, importErrorText } from './savecode';

function sample() {
  const s = newCampaign();
  s.balance = 123456;
  s.owned.push('drill' as never);
  s.challenges.push('m01-lindenhof:ghost');
  s.boards['m01-lindenhof'] = [{ rank: 'A', loot: 20000, time: 245, ghost: true, difficulty: 'hard', date: '2026-12-21' }];
  return s;
}

describe('Spielstand-Code', () => {
  it('Export → Import ergibt denselben Spielstand', () => {
    const s = sample();
    const code = exportCode(s);
    expect(code).toMatch(/^VP1\.[A-Za-z0-9+/=]+\.[0-9a-z]+$/);
    const r = importCode(code);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state).toEqual(s);
  });

  it('verträgt Leerzeichen und Zeilenumbrüche beim Einfügen', () => {
    const code = exportCode(sample());
    const messy = `  ${code.slice(0, 20)}\n${code.slice(20, 40)} ${code.slice(40)}\n`;
    expect(importCode(messy).ok).toBe(true);
  });

  it('weist falsches Format, Beschädigung und fremde Daten ab', () => {
    const code = exportCode(sample());
    expect(importCode('hallo')).toEqual({ ok: false, reason: 'format' });
    expect(importCode('VP2' + code.slice(3))).toEqual({ ok: false, reason: 'format' });
    expect(importCode('VP1.%%%.abc')).toEqual({ ok: false, reason: 'format' });
    // abgeschnitten
    const [p, body, sum] = code.split('.');
    expect(importCode(`${p}.${body.slice(0, -8)}.${sum}`).ok).toBe(false);
    // ein Zeichen geändert
    const flipped = body.slice(0, 10) + (body[10] === 'A' ? 'B' : 'A') + body.slice(11);
    expect(importCode(`${p}.${flipped}.${sum}`).ok).toBe(false);
    // gültiger Code, aber kein Spielstand
    const json = JSON.stringify({ hallo: 1 });
    const b64 = btoa(json);
    let h = 2166136261;
    for (let i = 0; i < json.length; i++) h = Math.imul(h ^ json.charCodeAt(i), 16777619);
    expect(importCode(`VP1.${b64}.${(h >>> 0).toString(36)}`)).toEqual({ ok: false, reason: 'data' });
  });

  it('Fehlertexte sind deutsch und vorhanden', () => {
    for (const r of ['format', 'checksum', 'data'] as const) expect(importErrorText(r).length).toBeGreaterThan(10);
  });
});
