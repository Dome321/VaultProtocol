import { describe, expect, it } from 'vitest';
import { vec3 } from '../core/math';
import type { Block } from '../core/mission';
import { WallCulling } from './wallCulling';

const wall = (extra: Partial<Block> = {}): Block => ({ pos: vec3(0, 1.8, 0), size: vec3(10, 3.6, 0.3), kind: 'wall', ...extra });
const eye = vec3(0, 1.6, -6);

describe('Figuren hinter Wänden weglassen', () => {
  it('verdeckt hinter der Wand, sichtbar daneben, davor, durch Glas und von oben', () => {
    const c = new WallCulling([wall()]);
    expect(c.check(eye, vec3(0, 0, 6))).toBe(false);
    expect(c.check(eye, vec3(14, 0, 6))).toBe(true);
    expect(c.check(eye, vec3(0, 0, -1))).toBe(true);
    expect(c.check(vec3(0, 6, -6), vec3(0, 0, 6))).toBe(true);
    expect(new WallCulling([wall({ look: 'glass', opaque: false })]).check(eye, vec3(0, 0, 6))).toBe(true);
    expect(new WallCulling([wall({ pos: vec3(0, 0.5, 0), size: vec3(10, 1, 0.3) })]).check(eye, vec3(0, 0, 6))).toBe(true);
  });

  it('eine Schulter an der Kante reicht', () => {
    const c = new WallCulling([wall()]);
    expect(c.check(eye, vec3(10.4, 0, 6))).toBe(true);
    expect(c.check(eye, vec3(8, 0, 6))).toBe(false);
  });

  it('bleibt kurz nach dem Verschwinden noch stehen', () => {
    const c = new WallCulling([wall()]);
    expect(c.visible('a', eye, vec3(14, 0, 6), 1)).toBe(true);
    expect(c.visible('a', eye, vec3(0, 0, 6), 1.1)).toBe(true);
    expect(c.visible('a', eye, vec3(0, 0, 6), 1.5)).toBe(false);
  });
});
