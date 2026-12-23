import { describe, expect, it } from 'vitest';
import { newCampaign, deserialize, serialize } from './campaign';
import { buyPart, CHARACTER_ITEMS, CHARACTER_SLOTS, DEFAULT_FIT, gearOf, newCharacter, NO_GEAR, sanitizeCharacter, sanitizeFit, wearPart } from './character';
import { HeistSession } from './heist';
import type { MissionDefinition } from './mission';
import { GREYBOX_MISSION } from '../levels/greybox';

describe('Eigene Figur', () => {
  it('hat je Platz ein kostenloses Teil und eindeutige Ids', () => {
    expect(new Set(CHARACTER_ITEMS.map((i) => i.id)).size).toBe(CHARACTER_ITEMS.length);
    for (const slot of CHARACTER_SLOTS) expect(CHARACTER_ITEMS.find((i) => i.id === DEFAULT_FIT[slot])).toMatchObject({ slot, price: 0 });
    expect(gearOf(DEFAULT_FIT)).toEqual(NO_GEAR);
  });

  it('kauft, zieht an und lehnt ab, was nicht passt', () => {
    const w = { balance: 40000 };
    const c = newCharacter();
    expect(buyPart(w, c, 'gummi')).toBe('ok');
    expect(w.balance).toBe(2000);
    expect(c.fit.shoes).toBe('gummi');
    expect(buyPart(w, c, 'gummi')).toBe('alreadyOwned');
    expect(buyPart(w, c, 'gold')).toBe('insufficientFunds');
    expect(wearPart(c, 'gold')).toBe(false);
    expect(wearPart(c, 'stiefel')).toBe(true);
    expect(gearOf({ ...c.fit, shoes: 'gummi', gloves: 'griff' })).toMatchObject({ stepNoise: 0.7, hold: 0.85, speed: 1 });
  });

  it('übersteht Speichern und verwirft Unsinn', () => {
    const s = newCampaign();
    s.balance = 1e6;
    buyPart(s, s.character, 'eimer');
    expect(deserialize(serialize(s)).character).toEqual(s.character);
    expect(sanitizeCharacter({ owned: ['eimer', 'eimer', 5, 'gibtsnicht'], fit: { mask: 'gold', shoes: 'eimer' } })).toEqual({ owned: ['eimer'], fit: DEFAULT_FIT });
    expect(sanitizeFit({ mask: 'gold', back: { x: 1 } })).toEqual({ ...DEFAULT_FIT, mask: 'gold' });
  });

  it('wirkt im Einsatz: Tempo, Halten und Schritte', () => {
    const run = (fit: Partial<typeof DEFAULT_FIT>) => {
      const m = GREYBOX_MISSION as MissionDefinition;
      const s = new HeistSession(m, () => false, undefined, { seed: 1, gear: [gearOf({ ...DEFAULT_FIT, ...fit })] });
      const target = m.interactables.find((i) => i.holdTime > 0.5 && !i.requires)!;
      const pos = { x: target.pos.x + 0.6, y: target.pos.y, z: target.pos.z };
      let steps = 0;
      for (; steps < 1200; steps++) {
        const f = s.update(1 / 60, { pos, moving: false, stance: 'stand', yaw: 0, lookDir: { x: -1, y: 0, z: 0 }, holdingInteract: true } as never);
        if (f.holdRatio === 0 && steps > 2) break;
      }
      return { steps, speed: s.speedMultiplier() };
    };
    const plain = run({});
    const geared = run({ gloves: 'mechanik', shoes: 'lauf' });
    expect(geared.speed / plain.speed).toBeCloseTo(1.07, 5);
    expect(geared.steps / plain.steps).toBeGreaterThan(0.7);
    expect(geared.steps / plain.steps).toBeLessThan(0.8);
  });
});
