import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../../core/weapons';
import { ViewRecoil } from './recoil';

const peakOf = (id: string, muzzle?: 'brake') => {
  const r = new ViewRecoil();
  r.shoot({ id, attachments: muzzle ? { muzzle } : {} } as never, false);
  let peak = 0;
  for (let i = 0; i < 90; i++) {
    r.update(1 / 60);
    peak = Math.max(peak, r.pitch);
  }
  return { peak, rest: Math.abs(r.pitch) + Math.abs(r.yaw) + Math.abs(r.roll) };
};

describe('Rückstoß im Blick', () => {
  const guns = WEAPONS.filter((w) => w.cls !== 'melee');
  it('bewegt jede Schusswaffe sichtbar und kehrt sauber zurück', () => {
    expect(guns.length).toBe(25);
    for (const w of guns) {
      const { peak, rest } = peakOf(w.id);
      expect(peak, w.id).toBeGreaterThan(0.003);
      expect(peak, w.id).toBeLessThan(0.076);
      expect(rest, w.id).toBeLessThan(0.0005);
    }
  });
  it('unterscheidet Bauarten und Mündungsbremse', () => {
    expect(peakOf('m82').peak).toBeGreaterThan(peakOf('mp5').peak * 3);
    expect(peakOf('deagle').peak).toBeGreaterThan(peakOf('k9').peak);
    expect(peakOf('ak47', 'brake').peak).toBeLessThan(peakOf('ak47').peak);
  });
  it('läuft im Dauerfeuer nicht davon', () => {
    const r = new ViewRecoil();
    for (let i = 0; i < 600; i++) {
      if (i % 4 === 0) r.shoot({ id: 'm249', attachments: {} } as never, false);
      r.update(1 / 60);
      expect(r.pitch).toBeLessThan(0.076);
    }
  });
});
