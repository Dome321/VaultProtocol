import { Rng, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

/**
 * Variation pro Einsatz: wählt per Seed einen Fundort je Objekt (`altPositions`) und eine Route je Wache
 * (`altRoutes`). Liefert eine aufgelöste Kopie ohne Alternativ-Felder – Renderer, Physik und Session
 * bekommen dieselbe Kopie und sehen so dieselbe Welt.
 */
export function resolveVariants(mission: MissionDefinition, seed: number, opts: VariantOptions = {}): MissionDefinition {
  const rng = new Rng(seed ^ 0x5eed);
  // Eigener Zufallsstrom, damit die Patrouillen-Verschiebung die übrigen Varianten eines Seeds nicht verändert
  const shift = new Rng(seed ^ 0xda1);
  const pick = <T>(options: T[]): T => options[Math.min(options.length - 1, Math.floor(rng.next() * options.length))];
  return {
    ...mission,
    interactables: mission.interactables.map(({ altPositions, ...it }) =>
      altPositions?.length ? { ...it, pos: { ...pick<Vec3>([it.pos, ...altPositions]) } } : it,
    ),
    guards: mission.guards.map(({ altRoutes, ...g }) => {
      let route = altRoutes?.length ? pick([g.waypoints, ...altRoutes]) : g.waypoints;
      if (opts.shufflePatrolStart && route.length > 1) {
        // Wache startet an einem anderen Punkt ihrer Runde (gleiche Runde, andere Phase)
        const k = Math.floor(shift.next() * route.length) % route.length;
        route = [...route.slice(k), ...route.slice(0, k)];
      }
      if (route === g.waypoints && !altRoutes?.length) return g;
      return { ...g, pos: { ...route[0] }, waypoints: route.map((w) => ({ ...w })) };
    }),
  };
}

export interface VariantOptions {
  /** Tages-Variante: Wachen beginnen an einem zufälligen Punkt ihrer Runde. */
  shufflePatrolStart?: boolean;
}

/** Alle denkbaren Varianten eines Objekts (für Tests und Planungs-UI). */
export function variantPositions(mission: MissionDefinition, interactableId: string): Vec3[] {
  const it = mission.interactables.find((i) => i.id === interactableId);
  return it ? [it.pos, ...(it.altPositions ?? [])] : [];
}
