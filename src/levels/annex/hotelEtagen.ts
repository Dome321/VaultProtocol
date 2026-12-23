import { placeAnnex, type Annex } from '../../core/annex';
import { glass, open, withOpenings } from '../../core/facade';
import { vec3 } from '../../core/math';
import type { StairDef } from '../../core/storeys';
import { item, stairwell, wallKit } from '../kit';

/**
 * Grandhotel Aurelia: Suiten im Obergeschoss, Weinkeller und Hoteltresor im Keller. Beide liegen genau über bzw. unter der Lobby.
 *
 *   oben  z=24 ┌───────── Suitenflur ──────────┐   unten z=24 ┌─────────┬ Flur ┬─────┬──────────┐
 *         z=19 ├──[ ]──┬──[ ]───┬──[ ]─────────┤              │ Wein-   │      │ ║ ║ │          │
 *              │ Rosen │ Garten │ Präsidenten- │              │ keller  [      [ Vor-▓ Hotel-   │
 *              │ suite │ suite  │ suite  │Schlaf│              │         │      │raum │ tresor   │
 *         z=0  └───────┴────────┴────────┴─────┘         z=6  └─────────┴──────┴─────┴──────────┘
 *           x=-22   x=-10     x=2      x=12   x=22          x=-22      x=-6   x=6  x=11       x=22
 */
export const HOTEL_UP = 5;
export const HOTEL_DOWN = -4.2;
const { wall, door, floor } = wallKit(3.6);
const LASERS = ['Vorraum 1', 'Vorraum 2'];

export const HOTEL_TREPPE: Annex & { stairs: StairDef[]; width: number } = stairwell({
  x: -12, z: 24, up: HOTEL_UP, down: HOTEL_DOWN, surface: 'marble', house: 4.5, access: 'staff', upGap: open(3, 5), downGap: { from: -0.8, to: 0.8, door: 'kellerDoor' },
});
const EAST = -12 + HOTEL_TREPPE.width;

const OBEN: Annex = {
  objectives: [{ id: 'collier', label: 'Collier aus der Präsidentensuite sichern', optional: true }],
  blocks: [
    floor(-22, 0, -10, 19, 'carpet-plum'), floor(-10, 0, 2, 19, 'carpet'), floor(2, 0, 22, 19, 'carpet-casino'), floor(-22, 19, 22, 24, 'carpet'),
    ...withOpenings(wall(-22, 0, 22, 0), glass(-20, -12), glass(-8, 0), glass(4, 10), glass(14, 20)),
    ...withOpenings(wall(-22, 0, -22, 24), glass(4, 12)), ...withOpenings(wall(22, 0, 22, 24), glass(4, 12)),
    wall(-22, 24, -12, 24), wall(EAST, 24, 22, 24),
    wall(-22, 19, -16.8, 19), wall(-15.2, 19, -4.8, 19), wall(-3.2, 19, 6, 19), wall(7.6, 19, 22, 19),
    door('rosenDoor', -16, 19, 'x', 1.6), door('gartenDoor', -4, 19, 'x', 1.6), door('praesidentDoor', 6.8, 19, 'x', 1.6),
    wall(-10, 0, -10, 19), wall(2, 0, 2, 19), wall(12, 0, 12, 8), wall(12, 10, 12, 19),
    item('pflanze', -21.2, 23.2, 0.9, 1.7, 0.9), item('pflanze', 21.2, 19.8, 0.9, 1.7, 0.9), item('gepaeckwagen', -8, 19.8, 1.3, 1.7, 0.8), item('sofa', 14.6, 23.4, 2.6, 0.9, 0.9), item('pflanze', 12.6, 23.3, 0.9, 1.7, 0.9),
    // Rosensuite
    item('pflanze', -10.8, 18.2, 0.9, 1.7, 0.9), item('pflanze', 1.2, 18.2, 0.9, 1.7, 0.9), item('pflanze', 11.2, 0.9, 0.9, 1.7, 0.9), item('pflanze', 21.2, 18.2, 0.9, 1.7, 0.9), item('saeule', 11.2, 17.6, 0.7, 3.6, 0.7),
    item('bett', -20.4, 8, 2.4, 0.9, 2.2, { face: 'e' }), item('sofa', -13.6, 3, 2.6, 0.9, 0.9, { face: 'n' }), item('schreibtisch', -11, 12, 1, 0.8, 2), item('tresor', -21.3, 14.4, 0.9, 1.1, 0.9),
    // Gartensuite
    item('bett', -8.4, 8, 2.4, 0.9, 2.2, { face: 'e' }), item('sofa', -2, 3, 2.6, 0.9, 0.9, { face: 'n' }), item('schreibtisch', 1, 12, 1, 0.8, 2), item('aktenregal', -9.6, 14, 0.5, 2, 3),
    // Präsidentensuite
    item('sofa', 4.4, 5, 0.9, 0.9, 2.6, { face: 'e' }), item('esstisch', 8, 5, 2, 0.8, 2), item('barschrank', 2.5, 13, 0.5, 2.2, 3.4), item('schreibtisch', 9.4, 13.4, 2.4, 0.8, 1.1, { face: 'n' }), item('vitrine', 19.6, 15, 1.8, 1.05, 0.8),
    item('bett', 17, 2.2, 2.6, 0.9, 2.4, { face: 'n' }), item('sofa', 21.2, 8, 0.9, 0.9, 2.4), item('aktenregal', 14.4, 18.6, 3.6, 2.2, 0.5),
  ],
  interactables: [
    { id: 'rosenDoor', label: 'Rosensuite knacken (Dietrich)', pos: vec3(-16, 1.2, 19), radius: 2, holdTime: 0.4, effect: { open: 'rosenDoor', lockpick: { pins: 3 } } },
    { id: 'gartenDoor', label: 'Gartensuite knacken (Dietrich)', pos: vec3(-4, 1.2, 19), radius: 2, holdTime: 0.4, effect: { open: 'gartenDoor', lockpick: { pins: 3 } } },
    { id: 'praesidentDoor', label: 'Präsidentensuite öffnen (Generalschlüssel)', pos: vec3(6.8, 1.2, 19), radius: 2, holdTime: 1.5, requires: 'generalkarte', effect: { open: 'praesidentDoor' } },
    { id: 'zimmersafe', label: 'Zimmertresor aufhebeln', pos: vec3(-20.9, 0.9, 14.4), radius: 2, holdTime: 9, noiseRadius: 6, show: 'none', effect: { loot: 32000, bagKind: 'jewelry' } },
    { id: 'reisekasse', label: 'Reisekasse einpacken', pos: vec3(0.8, 1, 12), radius: 2, holdTime: 3, altPositions: [vec3(-9.2, 1.2, 14)], show: 'cash', effect: { loot: 28000 } },
    { id: 'tresorkarte', label: 'Tresorkarte der Hoteldirektorin nehmen', pos: vec3(9.4, 0.9, 13.2), radius: 2, holdTime: 1, altPositions: [vec3(8, 0.95, 5)], show: 'bonds', effect: { give: 'tresorkarte' } },
    { id: 'zeitcode', label: 'Zeitschlosscode aus den Akten suchen', pos: vec3(14.4, 1.3, 18.2), radius: 2, holdTime: 4, show: 'none', effect: { give: 'zeitcode' } },
    { id: 'halskette', label: 'Vitrine mit dem Collier', pos: vec3(19.6, 1.1, 15), radius: 1.9, holdTime: 1, effect: { glassCase: { sensors: 'suite' }, loot: 85000, bagKind: 'jewelry', completes: 'collier' } },
  ],
  guards: [
    { id: 'Etagenwache', pos: vec3(-20, 0, 21.5), waypoints: [vec3(-20, 0, 21.5), vec3(20, 0, 21.5)] },
    { id: 'Leibwache', pos: vec3(14.5, 0, 9), waypoints: [vec3(14.5, 0, 9), vec3(5.5, 0, 9), vec3(6.4, 0, 16), vec3(5.5, 0, 9), vec3(14.5, 0, 9), vec3(17.5, 0, 12.6)] },
  ],
  cameras: [{ id: 'Kamera Suitenflur', pos: vec3(21.65, 3.1, 23.6), yaw: -Math.PI * 0.55, pitch: 0.3, sweep: 0.3, sweepSpeed: 0.4 }],
  civilians: [{ id: 'Zimmergast', pos: vec3(-14, 0, 8), waypoints: [vec3(-14, 0, 8), vec3(-14, 0, 14)] }],
  socialZones: [{ pos: vec3(0, 0, 21.5), size: vec3(44, 4, 5), access: 'staff' }],
  lightZones: [
    { pos: vec3(-16, 1.5, 9.5), size: vec3(12, 4, 19), level: 0.45 }, { pos: vec3(-4, 1.5, 9.5), size: vec3(12, 4, 19), level: 0.3 }, { pos: vec3(7, 1.5, 9.5), size: vec3(10, 4, 19), level: 0.6 },
    { pos: vec3(17, 1.5, 9.5), size: vec3(10, 4, 19), level: 0.4 }, { pos: vec3(0, 1.5, 21.5), size: vec3(44, 4, 5), level: 0.65 },
  ],
};

const beam = (id: string, x: number, phase: number) => ({ id, a: vec3(x, 0.9, 6.15), b: vec3(x, 0.9, 23.85), onTime: 2, offTime: 1.8, phase });

const UNTEN: Annex = {
  objectives: [{ id: 'depot', label: 'Hoteltresor im Keller leeren' }, { id: 'wein', label: 'Seltene Weine mitnehmen', optional: true }],
  blocks: [
    floor(-22, 6, -6, 24, 'concrete'), floor(-6, 6, 6, 24, 'tiles'), floor(6, 6, 11, 24, 'security'), floor(11, 6, 22, 24, 'marble'),
    wall(-22, 6, 22, 6), wall(-22, 6, -22, 24), wall(22, 6, 22, 24), wall(-22, 24, -12, 24), wall(EAST, 24, 22, 24),
    wall(-6, 6, -6, 14), wall(-6, 15.6, -6, 24), door('weinDoor', -6, 14.8, 'z', 1.6),
    wall(6, 6, 6, 14), wall(6, 15.6, 6, 24), door('vorraumDoor', 6, 14.8, 'z', 1.6, 'security'),
    wall(11, 6, 11, 13.6), wall(11, 16, 11, 24), { id: 'hotelTresor', pos: vec3(11, 1.8, 14.8), size: vec3(0.5, 3.6, 2.4), kind: 'door' },
    item('weinregal', -19.6, 12, 0.8, 2.1, 7), item('weinregal', -16, 12, 0.8, 2.1, 7), item('weinregal', -12.4, 12, 0.8, 2.1, 7), item('weinregal', -14, 23.4, 9, 2.1, 0.7), item('esstisch', -8.6, 20, 2, 0.8, 2),
    item('kisten', 5, 8.4, 1.4, 1.3, 3), item('kisten', -4.9, 21.4, 1.4, 1.1, 2.6),
    item('schliessfaecher', 16.5, 23.6, 9, 2.6, 0.5), item('schliessfaecher', 16.5, 6.4, 9, 2.6, 0.5), item('goldregal', 21.5, 14.8, 0.7, 2.1, 5), item('notenstapel', 15.6, 10.4, 2.6, 1.1, 1.3), item('notenstapel', 15.6, 19.4, 2.6, 1.1, 1.3),
  ],
  interactables: [
    { id: 'kellerDoor', label: 'Kellertür knacken (Dietrich)', pos: vec3(0, 1.2, 24), radius: 2, holdTime: 0.4, effect: { open: 'kellerDoor', lockpick: { pins: 5 } } },
    { id: 'weinDoor', label: 'Weinkeller knacken (Dietrich)', pos: vec3(-6, 1.2, 14.8), radius: 2, holdTime: 0.4, effect: { open: 'weinDoor', lockpick: { pins: 3 } } },
    { id: 'jahrgang1', label: 'Kiste mit seltenen Flaschen packen', pos: vec3(-16, 1.1, 12), radius: 1.9, holdTime: 4, show: 'none', effect: { loot: 24000, bagKind: 'bonds', completes: 'wein' } },
    { id: 'jahrgang2', label: 'Kiste mit seltenen Flaschen packen', pos: vec3(-14, 1.1, 23), radius: 1.9, holdTime: 4, show: 'none', effect: { loot: 24000, bagKind: 'bonds', completes: 'wein' } },
    { id: 'vorraumDoor', label: 'Tresorvorraum öffnen (Tresorkarte)', pos: vec3(6, 1.2, 14.8), radius: 2, holdTime: 1.5, requires: 'tresorkarte', effect: { open: 'vorraumDoor' } },
    { id: 'hotelTresor', label: 'Zeitschloss am Hoteltresor starten', pos: vec3(10.7, 1.3, 16.6), radius: 1.9, holdTime: 2, requires: 'zeitcode', show: 'terminal', effect: { timelock: { duration: 60 }, open: 'hotelTresor' } },
    { id: 'laserAus', label: 'Lichtschranken von innen abschalten', pos: vec3(11.4, 1.3, 17), radius: 1.8, holdTime: 1.5, show: 'terminal', effect: { disableLasers: LASERS } },
    { id: 'einlage1', label: 'Bargeld einpacken', pos: vec3(15.6, 1.1, 10.9), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 65000, completes: 'depot' } },
    { id: 'einlage2', label: 'Bargeld einpacken', pos: vec3(15.6, 1.1, 18.9), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 65000, completes: 'depot' } },
    { id: 'einlage3', label: 'Goldbarren einpacken', pos: vec3(21.1, 1.1, 14.8), radius: 2, holdTime: 3, show: 'none', effect: { loot: 95000, bagKind: 'gold', completes: 'depot' } },
  ],
  lasers: [beam(LASERS[0], 7.6, 0), { ...beam(LASERS[1], 9.4, 0.8), minDifficulty: 'hard' }],
  guards: [
    { id: 'Kellerwache', pos: vec3(0, 0, 8), waypoints: [vec3(0, 0, 8), vec3(0, 0, 21.6)] },
    { id: 'Tresorwache', pos: vec3(18.6, 0, 9), waypoints: [vec3(18.6, 0, 9), vec3(18.6, 0, 21)], minDifficulty: 'pro' },
  ],
  cameras: [{ id: 'Kamera Kellerflur', pos: vec3(5.65, 3.1, 6.5), yaw: -Math.PI / 6, pitch: 0.35, sweep: 0.5, sweepSpeed: 0.4 }],
  sweepers: [{ id: 'Bewegungsmelder Hoteltresor', kind: 'motion', path: [vec3(15.6, 0, 14.8)], speed: 0, radius: 2, height: 3.4, powered: true, minDifficulty: 'hard' }],
  lightZones: [
    { pos: vec3(-14, 1.5, 15), size: vec3(16, 4, 18), level: 0.35 }, { pos: vec3(0, 1.5, 15), size: vec3(12, 4, 18), level: 0.55 }, { pos: vec3(8.5, 1.5, 15), size: vec3(5, 4, 18), level: 0.5 }, { pos: vec3(16.5, 1.5, 15), size: vec3(11, 4, 18), level: 0.6 },
  ],
};

export const HOTEL_OBEN = placeAnnex(OBEN, { y: HOTEL_UP });
export const HOTEL_KELLER = placeAnnex(UNTEN, { y: HOTEL_DOWN });
