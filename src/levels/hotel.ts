import { withAnnex } from '../core/annex';
import { glass, withOpenings } from '../core/facade';
import { vec3 } from '../core/math';
import type { Block, MissionDefinition } from '../core/mission';
import { HOTEL_DOWN, HOTEL_KELLER, HOTEL_OBEN, HOTEL_TREPPE, HOTEL_UP } from './annex/hotelEtagen';
import { item, sign, wallKit } from './kit';

/**
 * Großer Überfall „Grandhotel Aurelia“ auf drei Ebenen (Straße im Süden = −z). Im Erdgeschoss ist man als Gast
 * unauffällig, hinter der Personaltür nur mit Uniform. Oben die Suiten, im Keller Weinkeller und Hoteltresor.
 * Kette: Generalschlüssel → Präsidentensuite (Tresorkarte, Zeitschlosscode) → Keller, Vorraum mit Lasern → Zeitschloss → Hoteltresor.
 *
 *            z=24 ┌──────────┬──[Treppenhaus]──┬─────────────┐
 *  Hof ──[Lieferung]  Küche  │ Personalflur     Wäscherei    │
 *  (Wagen)   z=14 ├──────────┴[Personal]───────┼─────────────┤
 *                 │                  Rezeption [ Sicherheit   │
 *                 │  Bar            Lobby      ├─────────────┤ z=9
 *                 │                            [ Boutique     │
 *            z=0  └── Fenster ───── offen ─────┴─ Fenster ───┘
 *      x=-32    x=-22      x=-8              x=10          x=22
 */
const H = 4.5;
const { wall, floor, edge, door } = wallKit(H);

const blocks: Block[] = [
  floor(-22, 0, -8, 14, 'carpet-plum'), floor(-8, 0, 10, 14, 'marble'), floor(10, 0, 22, 9, 'carpet'), floor(10, 9, 22, 14, 'tiles'),
  floor(-22, 14, -8, 24, 'tiles'), floor(-8, 14, 10, 24, 'concrete'), floor(10, 14, 22, 24, 'tiles'),
  { id: 'roadFloorS', pos: vec3(-2, -0.1, -7), size: vec3(60, 0.2, 14), kind: 'floor' },
  { id: 'roadFloorW', pos: vec3(-27, -0.1, 13), size: vec3(10, 0.2, 26), kind: 'floor' },
  ...withOpenings(wall(-22, 0, 0, 0), glass(-20.6, -15.4), glass(-14.4, -9.2), glass(-7, -1)),
  ...withOpenings(wall(2.4, 0, 22, 0), glass(3.4, 9), glass(11.4, 16), glass(17, 21)),
  ...withOpenings(wall(-22, 0, -22, 19), glass(3, 11)), wall(-22, 20.5, -22, 24), door('lieferDoor', -22, 19.75, 'z'),
  ...withOpenings(wall(22, 0, 22, 24), glass(2, 7)),
  wall(-22, 24, 1, 24), wall(2.6, 24, 22, 24), door('treppenDoor', 1.8, 24, 'x', 1.6),
  wall(-8, 0, -8, 5), wall(-8, 8, -8, 18), wall(-8, 20, -8, 24),
  wall(-22, 14, -6.5, 14), wall(-5, 14, 22, 14), door('personalDoor', -5.75, 14, 'x'),
  wall(10, 0, 10, 4), wall(10, 5.5, 10, 11), wall(10, 12.5, 10, 18), wall(10, 20, 10, 24), wall(10, 9, 22, 9),
  door('boutiqueDoor', 10, 4.75, 'z'), door('wachDoor', 10, 11.75, 'z', 1.5, 'security'),
  // Lobby
  item('theke', 2, 11, 6, 1.1, 0.9, { face: 's' }), item('aktenregal', 2, 13.6, 5, 2.2, 0.5), item('sofa', -4, 3.4, 2.6, 0.9, 0.9, { face: 'n' }), item('sofa', -4, 7.2, 2.6, 0.9, 0.9, { face: 's' }), item('sofa', 9.2, 2.2, 0.9, 0.9, 2.4),
  item('saeule', -3.4, 11.8, 0.8, H, 0.8), item('saeule', 7.4, 11.8, 0.8, H, 0.8), item('saeule', -7.2, 1, 0.8, H, 0.8), item('saeule', 7.2, 6.4, 0.8, H, 0.8),
  item('pflanze', -0.7, 0.9, 0.9, 1.8, 0.9), item('pflanze', 3.1, 0.9, 0.9, 1.8, 0.9), item('pflanze', -7.3, 13.2, 0.9, 1.8, 0.9), item('pflanze', 9.2, 9.6, 0.9, 1.8, 0.9),
  // Bar
  item('pflanze', -21.2, 1, 0.9, 1.8, 0.9), item('pflanze', -8.8, 1, 0.9, 1.8, 0.9), item('pflanze', -21.2, 13.2, 0.9, 1.8, 0.9),
  item('barschrank', -16, 13.6, 7, 2.6, 0.5, { face: 's' }), item('theke', -16, 11.4, 7, 1.1, 0.8, { face: 's' }), item('esstisch', -19, 3.4, 2, 0.8, 2), item('esstisch', -13.4, 3.4, 2, 0.8, 2), item('esstisch', -19, 7.6, 2, 0.8, 2), item('esstisch', -13.4, 7.6, 2, 0.8, 2),
  // Boutique, Sicherheit
  item('vitrine', 14, 3.4, 1.8, 1.05, 0.8), item('vitrine', 18.4, 3.4, 1.8, 1.05, 0.8), item('theke', 17, 7, 3.4, 1.05, 0.8, { face: 's' }),
  item('konsole', 17, 13.3, 4, 1.1, 0.9, { face: 's' }), item('serverschrank', 21.5, 11.4, 0.7, 2.2, 2.6),
  // Küche, Personalflur, Wäscherei
  item('kuechenzeile', -15, 23.4, 9, 1, 0.9, { face: 's' }), item('kuechenzeile', -14.6, 18.6, 6, 1, 1, { face: 's' }), item('kuehlregal', -19.4, 14.7, 3.4, 2.1, 0.9), item('regal', -11.6, 14.6, 4, 2.1, 0.7),
  item('kisten', -3, 23, 2.4, 1.3, 1.4), item('schreibtisch', 7.4, 15, 1.8, 0.8, 0.9),
  item('waschmaschinen', 21.4, 19, 0.8, 1, 6), item('werkbank', 15.4, 23.3, 5, 0.9, 0.9), item('kisten', 15, 18, 2.4, 1.1, 1.6),
  { id: 'getawayVan', pos: vec3(-29.4, 1.1, 9), size: vec3(2.1, 2.2, 4.4), kind: 'prop' },
  sign('GRANDHOTEL AURELIA', 1.2, 5, -0.42, 8),
  edge('W', -32, -14, -32, 26), edge('S', -32, -14, 28, -14), edge('E', 28, -14, 28, 0), edge('N', -32, 26, -22, 26), edge('NE', 22, 0, 28, 0), edge('NW', -22, 24, -22, 26),
];

export const HOTEL_MISSION: MissionDefinition = withAnnex({
  id: 's09-hotel',
  name: 'Grandhotel Aurelia',
  playerStart: vec3(-2.4, 1, -4),
  ambientLight: 0.18,
  emergencyLight: 0.13,
  lightZones: [
    { pos: vec3(-15, 1.5, 7), size: vec3(14, 4, 14), level: 0.7 },
    { pos: vec3(1, 1.5, 7), size: vec3(18, 4, 14), level: 0.95 },
    { pos: vec3(16, 1.5, 4.5), size: vec3(12, 4, 9), level: 0.5 },
    { pos: vec3(16, 1.5, 11.5), size: vec3(12, 4, 5), level: 0.5 },
    { pos: vec3(-15, 1.5, 19), size: vec3(14, 4, 10), level: 0.65 },
    { pos: vec3(1, 1.5, 19), size: vec3(18, 4, 10), level: 0.55 },
    { pos: vec3(16, 1.5, 19), size: vec3(12, 4, 10), level: 0.4 },
  ],
  objectives: [
    { id: 'uniform', label: 'Uniform aus der Wäscherei anziehen', optional: true },
    { id: 'cams', label: 'Kameras in der Sicherheit abschalten', optional: true },
  ],
  loadout: ['zipties', 'silencer', 'armor'],
  blocks,
  storeys: [HOTEL_DOWN, 0, HOTEL_UP],
  interactables: [
    { id: 'personalDoor', label: 'Personaltür knacken (Dietrich)', pos: vec3(-5.75, 1.2, 14), radius: 2, holdTime: 0.4, effect: { open: 'personalDoor', lockpick: { pins: 3 } } },
    { id: 'lieferDoor', label: 'Lieferanteneingang knacken (Dietrich)', pos: vec3(-22, 1.2, 19.75), radius: 2.2, holdTime: 0.4, effect: { open: 'lieferDoor', lockpick: { pins: 3 } } },
    { id: 'treppenDoor', label: 'Treppenhaus knacken (Dietrich)', pos: vec3(1.8, 1.2, 24), radius: 2, holdTime: 0.4, effect: { open: 'treppenDoor', lockpick: { pins: 4 } } },
    { id: 'wachDoor', label: 'Sicherheit knacken (Dietrich)', pos: vec3(10, 1.2, 11.75), radius: 2, holdTime: 0.4, effect: { open: 'wachDoor', lockpick: { pins: 4 } } },
    { id: 'boutiqueDoor', label: 'Boutique knacken (Dietrich)', pos: vec3(10, 1.2, 4.75), radius: 2, holdTime: 0.4, effect: { open: 'boutiqueDoor', lockpick: { pins: 3 } } },
    { id: 'uniform', label: 'Uniform anziehen', pos: vec3(15.4, 1.1, 22.8), radius: 2, holdTime: 2, show: 'none', effect: { give: 'uniform', completes: 'uniform' } },
    { id: 'generalkarte', label: 'Generalschlüssel nehmen', pos: vec3(2, 1.2, 11.2), radius: 2, holdTime: 1, altPositions: [vec3(7.4, 0.9, 15), vec3(17, 1.2, 13)], show: 'bonds', effect: { give: 'generalkarte' } },
    { id: 'monitors', label: 'Kameras abschalten', pos: vec3(16, 1.1, 12.8), radius: 1.8, holdTime: 3, show: 'none', effect: { disableCameras: true, completes: 'cams' } },
    { id: 'suitenalarm', label: 'Vitrinenalarm der Präsidentensuite abschalten', pos: vec3(18.4, 1.1, 12.8), radius: 1.8, holdTime: 4, show: 'none', effect: { disableSensors: 'suite' } },
    { id: 'boutique1', label: 'Vitrine', pos: vec3(14, 1.1, 3.4), radius: 1.9, holdTime: 1, effect: { glassCase: {}, loot: 18000, bagKind: 'jewelry' } },
    { id: 'boutique2', label: 'Vitrine', pos: vec3(18.4, 1.1, 3.4), radius: 1.9, holdTime: 1, effect: { glassCase: {}, loot: 18000, bagKind: 'jewelry' } },
  ],
  sensors: [{ id: 'suite', label: 'Vitrinenalarm der Präsidentensuite', powered: false }],
  socialZones: [
    { pos: vec3(-6, 0, 7), size: vec3(32, 4, 14), access: 'public' },
    { pos: vec3(-2, 0, -7), size: vec3(60, 4, 14), access: 'public' },
    { pos: vec3(0, 0, 19), size: vec3(44, 4, 10), access: 'staff' },
  ],
  guards: [
    { id: 'Lobbywache', pos: vec3(6, 0, 2.6), waypoints: [vec3(6, 0, 2.6), vec3(6, 0, 9), vec3(-6.4, 0, 9.4), vec3(-10.8, 0, 6), vec3(-6.4, 0, 1.8)], altRoutes: [[vec3(-6.4, 0, 9.4), vec3(6, 0, 9), vec3(6, 0, 2.6), vec3(-6.4, 0, 1.8), vec3(-10.8, 0, 6)]] },
    { id: 'Personalwache', pos: vec3(-6, 0, 16.5), waypoints: [vec3(-6, 0, 16.5), vec3(8, 0, 17), vec3(8, 0, 21.5), vec3(-6, 0, 21)] },
    { id: 'Küchenwache', pos: vec3(-10, 0, 21), waypoints: [vec3(-10, 0, 21), vec3(-20, 0, 21), vec3(-20, 0, 16.6), vec3(-10, 0, 16.6)], minDifficulty: 'hard' },
  ],
  civilians: [
    { id: 'Rezeptionistin', pos: vec3(2.6, 0, 12.4), yaw: Math.PI },
    { id: 'Barkeeper', pos: vec3(-16, 0, 12.6), yaw: Math.PI },
    { id: 'Gast Lobby', pos: vec3(-2, 0, 5.3), waypoints: [vec3(-2, 0, 5.3), vec3(6.8, 0, 5.3)] },
    { id: 'Gast Bar', pos: vec3(-16.2, 0, 9.8), waypoints: [vec3(-16.2, 0, 9.8), vec3(-16.2, 0, 2)] },
    { id: 'Handwerker Küche', pos: vec3(-14, 0, 21.4), waypoints: [vec3(-14, 0, 21.4), vec3(-18, 0, 21.4)] },
  ],
  cameras: [
    { id: 'Kamera Lobby', pos: vec3(9.65, 3.8, 13.6), yaw: (-Math.PI * 3) / 4, pitch: 0.45, sweep: 0.9, sweepSpeed: 0.35 },
    { id: 'Kamera Personalflur', pos: vec3(9.65, 3.8, 14.5), yaw: -Math.PI / 4, pitch: 0.4, sweep: 0.6, sweepSpeed: 0.35 },
  ],
  alarmButtons: [vec3(0.4, 0, 12.3), vec3(17, 0, 12.4)],
  maxPagers: 3,
  police: { entries: [vec3(1.2, 0, 1.4), vec3(-20.6, 0, 19.75)], arrival: 28, ways: [{ from: vec3(1.2, 0, -10.8) }, { from: vec3(-28, 0, 21), door: 'lieferDoor' }] },
  extraction: { pos: vec3(-29.2, 0, 5.2), radius: 2, loudDelay: 40 },
}, HOTEL_TREPPE, HOTEL_OBEN, HOTEL_KELLER);
