import { glass, withOpenings } from '../core/facade';
import { vec3 } from '../core/math';
import type { Block, MissionDefinition } from '../core/mission';
import { item, sign, wallKit } from './kit';

/**
 * Schneller Überfall „Markt am Ring“ (Meter, Parkplatz im Süden = −z).
 *
 *   z=22 ┌──────── Lager ────────┬─ Kassen- ─┐
 *   z=18 ├─ offen ───────────────┤   büro    │
 *        │ K  Regal Regal Regal Regal ─ Tür ─┤ z=15
 *        │ ü                                 │
 *        │ Obst   Kasse 1  Kasse 2  Kasse 3  │
 *   z=0  └── offen ────── Fenster ───────────┘
 */
const H = 3.6;
const { wall, edge, door } = wallKit(H);

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 11), size: vec3(28, 0.2, 22), kind: 'floor' },
  { id: 'roadFloorS', pos: vec3(0, -0.1, -8.5), size: vec3(36, 0.2, 17), kind: 'floor' },
  wall(-14, 0, -11, 0),
  ...withOpenings(wall(-8.6, 0, 14, 0), glass(-7.8, 13)),
  wall(-14, 0, -14, 22),
  wall(14, 0, 14, 22),
  wall(-14, 22, 14, 22),
  // Lager (offen x −12 … −10) und Kassenbüro
  wall(-14, 18, -12, 18),
  wall(-10, 18, 8.5, 18),
  wall(8.5, 15, 8.5, 22),
  wall(8.5, 15, 10.5, 15),
  wall(12, 15, 14, 15),
  door('officeDoor', 11.25, 15, 'x'),
  // Kassen, Regale, Kühlung, Obst
  ...[-3.5, 1, 5.5].map((x) => item('kassenband', x, 4.2, 1, 1.1, 3)),
  ...[-7, -3, 1, 5].map((x) => item('regal', x, 12, 1.1, 2, 7.6)),
  item('kuehlregal', -13.5, 11, 0.8, 2.2, 9),
  item('obststand', -11, 5, 2.4, 1, 1.4, { face: 's' }),
  item('obststand', -7.6, 5, 2.4, 1, 1.4, { face: 's' }),
  item('tabakregal', 13.6, 5, 0.6, 2.2, 4),
  item('automat', 12.6, 0.75, 0.8, 1.8, 0.8),
  // Lager und Büro
  item('kisten', -4, 21, 3, 1.6, 1.4),
  item('kisten', 3, 21, 3, 1.4, 1.4),
  item('kisten', -13, 20.6, 1.4, 1.6, 2.2),
  item('schreibtisch', 11.4, 20.6, 2.2, 0.8, 1, { face: 's' }),
  item('tresor', 13.3, 17.2, 0.9, 1.3, 0.9),
  { id: 'getawayVan', pos: vec3(0.4, 1.1, -4.4), size: vec3(4.4, 2.2, 2.1), kind: 'prop' },
  sign('MARKT AM RING', -9.8, 4.15, -0.2, 6),
  edge('W', -18, -17, -18, 0), edge('E', 18, -17, 18, 0), edge('S', -18, -17, 18, -17), edge('NW', -18, 0, -14, 0), edge('NE', 14, 0, 18, 0),
];

export const SUPERMARKT_MISSION: MissionDefinition = {
  id: 's02-supermarkt',
  name: 'Markt am Ring',
  playerStart: vec3(-5.4, 1, -6.6),
  ambientLight: 0.35,
  emergencyLight: 0.2,
  lightZones: [
    ...[-9.3, 0, 9.3].flatMap((x) => [4.5, 12.5].map((z) => ({ pos: vec3(x, 1.5, z), size: vec3(9.4, 4, 9), level: 1 }))),
    { pos: vec3(0, 1.5, 20), size: vec3(28, 4, 4), level: 0.6 },
    { pos: vec3(11.2, 1.5, 18.5), size: vec3(5.4, 4, 7), level: 0.9 },
  ],
  objectives: [
    { id: 'kassen', label: 'Geld aus einer Kasse in den Wagen bringen' },
    { id: 'tresor', label: 'Tresor im Kassenbüro aufhebeln', optional: true },
    { id: 'einnahmen', label: 'Tageseinnahmen vom Schreibtisch mitnehmen', optional: true },
    { id: 'automat', label: 'Geldautomat aufbrechen', optional: true },
  ],
  loadout: ['zipties'],
  blocks,
  interactables: [
    ...([[1, -3.5], [2, 1], [3, 5.5]] as const).map(([n, x]) => ({
      id: `kasse${n}`, label: `Kasse ${n} leeren`, pos: vec3(x, 1.1, 5.2), radius: 1.8, holdTime: 3.5, effect: { loot: 6000, completes: 'kassen' },
    })),
    { id: 'atm', label: 'Geldautomat aufhebeln', pos: vec3(12.6, 1.1, 1.15), radius: 1.9, holdTime: 12, noiseRadius: 14, effect: { loot: 20000, completes: 'automat' } },
    { id: 'officeDoor', label: 'Bürotür eintreten', pos: vec3(11.25, 1.2, 15), radius: 2, holdTime: 1.4, noiseRadius: 9, effect: { open: 'officeDoor' } },
    { id: 'takings', label: 'Tageseinnahmen einpacken', pos: vec3(11.4, 1, 20.2), radius: 2, holdTime: 2.5, effect: { loot: 18000, completes: 'einnahmen' } },
    { id: 'tresor', label: 'Tresor aufhebeln', pos: vec3(12.9, 0.9, 17.2), radius: 2, holdTime: 14, noiseRadius: 10, effect: { loot: 36000, completes: 'tresor' } },
  ],
  // Verkaufsraum und Straße: als Kunde fällt man nicht auf
  socialZones: [{ pos: vec3(0, 0, -2.6), size: vec3(70, 4, 34.8), access: 'public' }],
  guards: [
    { id: 'Ladendetektiv', pos: vec3(-9.5, 0, 9), waypoints: [vec3(-9.5, 0, 9), vec3(-9.5, 0, 16.6), vec3(7, 0, 16.6), vec3(7, 0, 7.4)] },
  ],
  cameras: [
    { id: 'Kamera Kassen', pos: vec3(13.65, 3, 0.4), yaw: -Math.PI / 4, pitch: 0.35, sweep: 0.6, sweepSpeed: 0.5 },
    { id: 'Kamera Gänge', pos: vec3(-13.6, 3, 17.6), yaw: (Math.PI * 3) / 4, pitch: 0.35, sweep: 0.6, sweepSpeed: 0.45 },
  ],
  civilians: [
    { id: 'Kassiererin', pos: vec3(-2.4, 0, 4.4), yaw: -Math.PI / 2 },
    { id: 'Kassierer', pos: vec3(2.1, 0, 4.4), yaw: -Math.PI / 2 },
    { id: 'Filialleiterin', pos: vec3(11.4, 0, 19.3), yaw: 0 },
    { id: 'Rentner', pos: vec3(-5, 0, 9), waypoints: [vec3(-5, 0, 8), vec3(-5, 0, 16.4), vec3(-1, 0, 16.4), vec3(-1, 0, 7.4)] },
    { id: 'Studentin', pos: vec3(3, 0, 10), waypoints: [vec3(3, 0, 7.4), vec3(3, 0, 16.4)] },
  ],
  alarmButtons: [vec3(-2.4, 0, 3), vec3(9.6, 0, 20)],
  police: { entries: [vec3(-9.8, 0, 1.4)], arrival: 70, ways: [{ from: vec3(-9.8, 0, -13.5) }] },
  extraction: { pos: vec3(-3, 0, -4.4), radius: 2, loudDelay: 12 },
};
