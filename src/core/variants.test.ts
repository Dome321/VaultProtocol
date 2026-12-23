import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import { HeistSession } from './heist';
import { normalize, sub, vec3 } from './math';
import { NavGrid } from './navgrid';
import { resolveVariants, variantPositions } from './variants';

const DT = 1 / 60;

describe('Variation pro Einsatz (C3)', () => {
  it('gleicher Seed → gleiche Welt; verschiedene Seeds decken alle Fundorte und Routen ab', () => {
    expect(resolveVariants(GREYBOX_MISSION, 42)).toEqual(resolveVariants(GREYBOX_MISSION, 42));
    const keyPos = new Set<string>();
    const routes = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      const m = resolveVariants(GREYBOX_MISSION, seed);
      const k = m.interactables.find((i) => i.id === 'keycard')!;
      keyPos.add(`${k.pos.x},${k.pos.z}`);
      routes.add(JSON.stringify(m.guards.map((g) => g.waypoints[0])));
      expect(k.altPositions).toBeUndefined();
      expect(m.guards.every((g) => g.altRoutes === undefined)).toBe(true);
    }
    expect(keyPos.size).toBe(3);
    expect(routes.size).toBeGreaterThanOrEqual(4);
  });

  it('jeder Schlüsselkarten-Fundort ist erreichbar und aufnehmbar', () => {
    const nav = NavGrid.fromMission(GREYBOX_MISSION);
    nav.open('officeDoor'); // die Bürotür lässt sich ohne Werkzeug öffnen
    for (const pos of variantPositions(GREYBOX_MISSION, 'keycard')) {
      // begehbaren Standpunkt in Griffweite (≤ 1,5 m) suchen
      const stand = [0.5, 0.75, 1, 1.25, 1.5]
        .flatMap((r) => Array.from({ length: 8 }, (_, k) => vec3(pos.x + r * Math.cos((k * Math.PI) / 4), 0, pos.z + r * Math.sin((k * Math.PI) / 4))))
        .find((p) => nav.isWalkable(p));
      expect(stand, `kein Standpunkt bei ${pos.x},${pos.z}`).toBeDefined();
      expect(nav.findPath(GREYBOX_MISSION.playerStart, stand!), `Weg zu ${stand!.x.toFixed(2)},${stand!.z.toFixed(2)}`).not.toBeNull();

      const m = {
        ...GREYBOX_MISSION, guards: [], civilians: [],
        interactables: GREYBOX_MISSION.interactables.map((i) => (i.id === 'keycard' ? { ...i, pos } : i)),
      };
      const s = new HeistSession(m, () => false);
      // Bürotür öffnen, falls die Karte im Büro liegt
      const door = m.interactables.find((i) => i.id === 'officeDoor')!;
      const dFrom = vec3(door.pos.x - 1, 1, door.pos.z);
      for (let t = 0; t < 4; t += DT) s.update(DT, { pos: dFrom, lookDir: normalize(sub(door.pos, dFrom)), stance: 'crouch', moving: false, holdingInteract: true });
      s.update(DT, { pos: dFrom, lookDir: normalize(sub(door.pos, dFrom)), stance: 'crouch', moving: false, holdingInteract: false }); // loslassen
      const from = vec3(stand!.x, 1, stand!.z);
      for (let t = 0; t < 2 && !s.inventory.has('keycard'); t += DT) {
        s.update(DT, { pos: from, lookDir: normalize(sub(pos, from)), stance: 'crouch', moving: false, holdingInteract: true });
      }
      expect(s.inventory.has('keycard'), `Karte bei ${pos.x},${pos.z}`).toBe(true);
    }
  });

  it('alle Wachrouten sind begehbar und zusammenhängend', () => {
    const nav = NavGrid.fromMission(GREYBOX_MISSION);
    for (const g of GREYBOX_MISSION.guards) {
      for (const route of [g.waypoints, ...(g.altRoutes ?? [])]) {
        for (let i = 0; i < route.length; i++) {
          expect(nav.isWalkable(route[i]), `${g.id} Punkt ${i}`).toBe(true);
          expect(nav.findPath(route[i], route[(i + 1) % route.length]), `${g.id} ${i}→${i + 1}`).not.toBeNull();
        }
      }
    }
  });
});
