import { describe, expect, it } from 'vitest';
import { distance, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';
import { NavGrid } from './navgrid';

const files = import.meta.glob<Record<string, unknown>>('../levels/*.ts', { eager: true });
const levels = Object.values(files).flatMap((m) => Object.values(m)).filter((v): v is MissionDefinition => !!v && typeof v === 'object' && 'blocks' in v && 'guards' in v);
/** Werkzeuge aus dem Laden, die man mitbringt statt sie im Gebäude zu finden. */
const TOOLS = new Set(['drill', 'torch', 'thermite', 'glasscutter', 'cloner', 'emp', 'jammer', 'spikestrip', 'badge', 'fingerprint']); // Ausweis und Fingerabdruck stammen von einer Wache

describe('Aufgabenketten der Karten', () => {
  it.each(levels.map((m) => [m.name, m] as const))('%s: Kennungen eindeutig, Ziele, Schlüssel und Türen vorhanden', (_n, m) => {
    const ids = m.interactables.map((i) => i.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i), 'doppelte Kennung').toEqual([]);
    const goals = new Set(m.objectives.map((o) => o.id));
    const gives = new Set(m.interactables.map((i) => i.effect.give));
    const blocks = new Set(m.blocks.map((b) => b.id));
    for (const i of m.interactables) {
      if (i.effect.completes) expect(goals.has(i.effect.completes), `${i.id} → Ziel ${i.effect.completes}`).toBe(true);
      for (const need of [i.requires ?? []].flat()) if (!TOOLS.has(need)) expect(gives.has(need), `${i.id} braucht ${need}`).toBe(true);
      if (i.effect.open) expect(blocks.has(i.effect.open), `${i.id} öffnet ${i.effect.open}`).toBe(true);
    }
  });

  /** Läuft die Karte gedanklich ab: alles Erreichbare benutzen, dadurch Türen öffnen und Schlüssel finden, bis nichts Neues dazukommt. */
  it.each(levels.filter((m) => /^s0/.test(m.id)).map((m) => [m.name, m] as const))('%s: jede Beute ist vom Start aus erreichbar und kommt zum Wagen', (_n, m) => {
    const nav = NavGrid.fromMission(m);
    const start = vec3(m.playerStart.x, 0, m.playerStart.z);
    const storeys = m.storeys ?? [0];
    const stand = (p: Vec3, r: number): Vec3 | undefined => {
      const y = storeys.filter((f) => f <= p.y).sort((a, b) => b - a)[0];
      const spots = [0.6, 1, 1.4].flatMap((d) => Array.from({ length: 12 }, (_, i) => vec3(p.x + Math.sin((i * Math.PI) / 6) * d, y, p.z + Math.cos((i * Math.PI) / 6) * d)));
      return spots.find((q) => distance(vec3(q.x, y + 1.2, q.z), p) < r && nav.isWalkable(q) && nav.findPath(start, q));
    };
    const have = new Set<string>(TOOLS);
    const done = new Set<string>();
    for (let changed = true; changed;) {
      changed = false;
      for (const i of m.interactables) {
        if (done.has(i.id) || ![i.requires ?? []].flat().every((n) => have.has(n))) continue;
        // jeder mögliche Fundort muss gehen, nicht nur der erste
        if (![i.pos, ...(i.altPositions ?? [])].every((p) => stand(p, i.radius))) continue;
        done.add(i.id);
        if (i.effect.give) have.add(i.effect.give);
        if (i.effect.open) nav.open(i.effect.open);
        changed = true;
      }
    }
    expect(m.interactables.filter((i) => !done.has(i.id)).map((i) => i.id)).toEqual([]);
    expect(nav.findPath(start, vec3(m.extraction.pos.x, 0, m.extraction.pos.z))).not.toBeNull();
    for (const g of m.guards) for (const w of [g.pos, ...g.waypoints]) expect(nav.isWalkable(w), `${g.id} ${w.x}/${w.z}`).toBe(true);
  });
});
