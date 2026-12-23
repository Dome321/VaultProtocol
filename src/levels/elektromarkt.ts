import { glass, withOpenings } from '../core/facade';
import { vec3 } from '../core/math';
import type { Block, MissionDefinition } from '../core/mission';
import { item, sign, wallKit } from './kit';

/**
 * Schneller Überfall „Elektromarkt Voltek“ (Meter, Parkplatz im Süden = −z).
 *
 *   z=20 ┌──── Warenlager ────┬─ Büro ─┐
 *   z=14 ├─────── Tür ────────┴─ Tür ──┤
 *        │ Regal  Regal  Regal  Regal  │
 *        │   Tisch   Tisch   Tisch     │
 *        │ Kasse Kasse                 │
 *   z=0  └─ Fenster ── offen ── Fenster┘
 */
const H = 3.6;
const { wall, edge, door } = wallKit(H);
const SHELVES = [-9.6, -3.2, 3.2, 9.6];
const TABLES: [string, number, number][] = [['Handys', -4.6, 6.4], ['Tablets', 0.6, 6.4], ['Kameras', 5.8, 6.4]];

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 10), size: vec3(26, 0.2, 20), kind: 'floor' },
  { id: 'roadFloorS', pos: vec3(0, -0.1, -8), size: vec3(38, 0.2, 16), kind: 'floor' },
  ...withOpenings(wall(-13, 0, -1.4, 0), glass(-12, -7.4), glass(-6.6, -2.2)),
  ...withOpenings(wall(1.4, 0, 13, 0), glass(2.2, 6.6), glass(7.4, 12)),
  wall(-13, 0, -13, 20),
  wall(13, 0, 13, 20),
  wall(-13, 20, 13, 20),
  wall(-13, 14, -4, 14),
  wall(-2.5, 14, 8.2, 14),
  wall(9.7, 14, 13, 14),
  wall(6, 14, 6, 20),
  door('lagerDoor', -3.25, 14, 'x'),
  door('bueroDoor', 8.95, 14, 'x'),
  ...SHELVES.map((x) => item('technikregal', x, 10.6, 3.6, 1.8, 0.9)),
  ...TABLES.map(([, x, z]) => item('vitrine', x, z, 2.4, 1.05, 0.9)),
  item('theke', -9, 3.6, 3.6, 1.05, 0.8, { face: 's' }),
  item('automat', 12.3, 3, 0.8, 1.9, 0.9),
  item('technikregal', -11.6, 17.2, 0.9, 2.2, 3.6),
  item('technikregal', -7.6, 17.2, 0.9, 2.2, 3.6),
  item('kisten', 0.4, 18.6, 2.8, 1.5, 1.6),
  item('kisten', 4.2, 18.6, 2, 1.1, 1.6),
  item('schreibtisch', 9, 17.8, 1.9, 0.8, 0.9),
  item('tresor', 12.2, 19.2, 1, 1.5, 0.9),
  { id: 'getawayVan', pos: vec3(7, 1.1, -4), size: vec3(4.4, 2.2, 2.1), kind: 'prop' },
  sign('ELEKTROMARKT VOLTEK', 0, 4.15, -0.2, 7),
  edge('W', -19, -16, -19, 0), edge('E', 19, -16, 19, 0), edge('S', -19, -16, 19, -16), edge('NW', -19, 0, -13, 0), edge('NE', 13, 0, 19, 0),
];

export const ELEKTROMARKT_MISSION: MissionDefinition = {
  id: 's05-elektromarkt',
  name: 'Elektromarkt Voltek',
  playerStart: vec3(1.8, 1, -6.4),
  ambientLight: 0.36,
  emergencyLight: 0.2,
  lightZones: [
    { pos: vec3(-6.5, 1.5, 7), size: vec3(13, 4, 14), level: 1 },
    { pos: vec3(6.5, 1.5, 7), size: vec3(13, 4, 14), level: 1 },
    { pos: vec3(-3.5, 1.5, 17), size: vec3(19, 4, 6), level: 0.65 },
    { pos: vec3(9.5, 1.5, 17), size: vec3(7, 4, 6), level: 0.8 },
  ],
  objectives: [
    { id: 'technik', label: 'Technik aus einer Vitrine in den Wagen bringen' },
    { id: 'palette', label: 'Neue Handys aus dem Lager holen', optional: true },
    { id: 'tresor', label: 'Tresor im Büro aufhebeln', optional: true },
  ],
  loadout: ['zipties'],
  blocks,
  interactables: [
    ...TABLES.map(([name, x, z], i) => ({
      id: `case${i + 1}`, label: `Vitrine ${name}`, pos: vec3(x, 1.1, z), radius: 1.9, holdTime: 1, effect: { glassCase: {}, loot: 8000, bagKind: 'bonds' as const, completes: 'technik' },
    })),
    { id: 'kasse', label: 'Kasse leeren', pos: vec3(-9, 1.1, 3.6), radius: 2, holdTime: 3.5, effect: { loot: 7000 } },
    { id: 'lagerDoor', label: 'Lagertür eintreten', pos: vec3(-3.25, 1.2, 14), radius: 2, holdTime: 1.4, noiseRadius: 9, effect: { open: 'lagerDoor' } },
    { id: 'bueroDoor', label: 'Bürotür eintreten', pos: vec3(8.95, 1.2, 14), radius: 2, holdTime: 1.4, noiseRadius: 9, effect: { open: 'bueroDoor' } },
    { id: 'palette', label: 'Handys einpacken', pos: vec3(0.4, 1.2, 18.4), radius: 2.1, holdTime: 6, effect: { loot: 27000, bagKind: 'bonds', completes: 'palette' } },
    { id: 'tresor', label: 'Tresor aufhebeln', pos: vec3(11.9, 0.9, 18.9), radius: 2, holdTime: 14, noiseRadius: 10, effect: { loot: 36000, completes: 'tresor' } },
  ],
  // Verkaufsraum und Straße: als Kunde fällt man nicht auf
  socialZones: [{ pos: vec3(0, 0, -3.1), size: vec3(70, 4, 33.8), access: 'public' }],
  guards: [
    { id: 'Ladendetektiv', pos: vec3(-6.4, 0, 8.4), waypoints: [vec3(-6.4, 0, 8.4), vec3(8.6, 0, 8.4), vec3(8.6, 0, 2.6), vec3(-5.6, 0, 2.6)] },
  ],
  cameras: [
    { id: 'Kamera Eingang', pos: vec3(-12.65, 3.1, 0.6), yaw: Math.PI / 4, pitch: 0.3, sweep: 0.6, sweepSpeed: 0.5 },
    { id: 'Kamera Regale', pos: vec3(12.65, 3.1, 13.4), yaw: (-Math.PI * 3) / 4, pitch: 0.3, sweep: 0.7, sweepSpeed: 0.45 },
  ],
  civilians: [
    { id: 'Kassiererin', pos: vec3(-9, 0, 4.7), yaw: Math.PI },
    { id: 'Verkäufer', pos: vec3(3.2, 0, 8.2), yaw: Math.PI },
    { id: 'Kunde', pos: vec3(-4.4, 0, 5), yaw: 0 },
    { id: 'Lagerist', pos: vec3(-9.6, 0, 17.6), yaw: 0 },
  ],
  alarmButtons: [vec3(-10.9, 0, 4.7)],
  police: { entries: [vec3(0, 0, 1.4)], arrival: 57, ways: [{ from: vec3(-3, 0, -12.6) }] },
  extraction: { pos: vec3(3.6, 0, -4), radius: 2, loudDelay: 14 },
};
