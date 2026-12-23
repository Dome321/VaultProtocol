import { describe, expect, it } from 'vitest';
import { VANDENBERG_MISSION as M } from '../levels/vandenberg';
import { resolveVariants } from './variants';
import { dailySeed } from './daily';

const key = (p: { x: number; z: number }) => `${p.x},${p.z}`;

describe('Tages-Variante: Patrouillen-Startpunkte', () => {
  it('ohne Option bleibt alles wie im Normalspiel', () => {
    expect(resolveVariants(M, 5).guards).toEqual(resolveVariants(M, 5).guards);
    const plain = resolveVariants(M, 5);
    // Wachen ohne Alternativrouten laufen im Normalspiel unverändert ab ihrem ersten Wegpunkt
    plain.guards.forEach((g, i) => {
      if (!M.guards[i].altRoutes?.length) expect(g.waypoints, g.id).toEqual(M.guards[i].waypoints);
    });
  });

  it('verschiebt Startpunkte je Tag, die Runde selbst bleibt dieselbe', () => {
    const starts = new Set<string>();
    for (let day = 1; day <= 10; day++) {
      const m = resolveVariants(M, dailySeed(`2026-12-${String(day).padStart(2, '0')}`, M.id), { shufflePatrolStart: true });
      const base = resolveVariants(M, dailySeed(`2026-12-${String(day).padStart(2, '0')}`, M.id));
      m.guards.forEach((g, i) => {
        // Vergleich mit derselben Variante ohne Verschiebung (Alternativrouten werden gleich gewählt)
        const orig = base.guards[i].waypoints.map(key);
        expect([...g.waypoints.map(key)].sort(), g.id).toEqual([...orig].sort());
        expect(key(g.pos)).toBe(key(g.waypoints[0]));
        // zyklische Verschiebung: Reihenfolge bleibt erhalten
        const k = orig.indexOf(key(g.waypoints[0]));
        expect(g.waypoints.map(key)).toEqual([...orig.slice(k), ...orig.slice(0, k)]);
      });
      starts.add(m.guards.map((g) => key(g.pos)).join('|'));
    }
    expect(starts.size).toBeGreaterThan(3);
  });

  it('gleicher Tag → gleiche Welt', () => {
    const seed = dailySeed('2026-12-21', M.id);
    expect(resolveVariants(M, seed, { shufflePatrolStart: true })).toEqual(resolveVariants(M, seed, { shufflePatrolStart: true }));
  });
});
