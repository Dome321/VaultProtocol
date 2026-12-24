import { describe, expect, it } from 'vitest';
import { BATONS } from './batons';
import { Forge } from './forge';

describe('Schockstäbe der Web-Fassung', () => {
  it.each(Object.keys(BATONS) as (keyof typeof BATONS)[])('%s lässt sich mit allen Teilen bauen', (id) => {
    for (const att of [{}, { blade: 'serrated', handle: 'ringhandle' }, { blade: 'blackblade', handle: 'cordhandle' }] as const) {
      const k = new Forge({ colors: [0x8d949b, 0x24272b, 0xc3c8cd], wood: false, skin: undefined, glow: 0x35c8ff, mutated: false });
      const m = BATONS[id](k, att);
      expect(k.parts).toBeGreaterThan(6);
      expect(m.tip[0]).toBeGreaterThan(60);
      expect(k.finish().children.length).toBeGreaterThan(0);
      k.dispose();
    }
  });
});
