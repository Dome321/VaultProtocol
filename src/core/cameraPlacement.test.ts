import { describe, expect, it } from 'vitest';
import type { MissionDefinition } from './mission';

const files = import.meta.glob<Record<string, unknown>>('../levels/*.ts', { eager: true });
const missions = Object.entries(files).filter(([f]) => !f.includes('.test.')).flatMap(([, m]) => Object.values(m))
  .filter((v): v is MissionDefinition => !!v && typeof v === 'object' && 'blocks' in v && 'guards' in v);

describe('Kameras', () => {
  it('schauen in den Raum und nicht gegen die eigene Wand', () => {
    expect(missions.length).toBeGreaterThanOrEqual(11);
    const blind: string[] = [];
    for (const m of missions) {
      for (const c of m.cameras ?? []) {
        for (let d = 0.6; d <= 2.5; d += 0.1) {
          const [x, z] = [c.pos.x + Math.sin(c.yaw) * d, c.pos.z + Math.cos(c.yaw) * d];
          const y = c.pos.y - Math.tan(c.pitch) * d;
          const hit = m.blocks.find((b) => b.kind === 'wall' && Math.abs(x - b.pos.x) < b.size.x / 2 && Math.abs(y - b.pos.y) < b.size.y / 2 && Math.abs(z - b.pos.z) < b.size.z / 2);
          if (hit) {
            blind.push(`${m.id} ${c.id} nach ${d.toFixed(1)} m`);
            break;
          }
        }
      }
    }
    expect(blind).toEqual([]);
  });

  it('hängen an einer sichtbaren Wand', () => {
    const loose = missions.flatMap((m) => (m.cameras ?? []).filter((c) => !m.blocks.some((b) => b.kind !== 'floor' && b.look !== 'open' && b.size.y > 1
      && Math.abs(c.pos.x - b.pos.x) < b.size.x / 2 + 0.7 && Math.abs(c.pos.z - b.pos.z) < b.size.z / 2 + 0.7)).map((c) => `${m.id} ${c.id}`));
    expect(loose).toEqual([]);
  });
});
