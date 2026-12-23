import { glass, withOpenings } from '../core/facade';
import { vec3 } from '../core/math';
import type { Block, MissionDefinition } from '../core/mission';
import { item, sign, wallKit } from './kit';

/**
 * Schneller Überfall „Pfandhaus Kranich“ (Meter, Straße im Süden = −z).
 *
 *   z=16 ┌── Pfandlager ──┬ Büro ┐
 *        │ R   R   R      │ Tres │
 *   z=9  ├──── Tür ───────┴ Tür ─┤
 *        │ ═══ Pfandtheke ═══    │
 *        │ V   Regal   Regal   V │
 *   z=0  └─ offen ── Fenster ────┘
 */
const H = 3.4;
const { wall, edge, door } = wallKit(H);

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 8), size: vec3(18, 0.2, 16), kind: 'floor' },
  { id: 'roadFloorS', pos: vec3(0, -0.1, -7), size: vec3(30, 0.2, 14), kind: 'floor' },
  wall(-9, 0, -6.6, 0),
  ...withOpenings(wall(-4.4, 0, 9, 0), glass(-3.4, 1.8), glass(2.8, 8)),
  wall(-9, 0, -9, 16),
  wall(9, 0, 9, 16),
  wall(-9, 16, 9, 16),
  wall(-9, 9, -6.5, 9),
  wall(-5, 9, 6.2, 9),
  wall(7.7, 9, 9, 9),
  wall(4, 9, 4, 16),
  door('lagerDoor', -5.75, 9, 'x'),
  door('bueroDoor', 6.95, 9, 'x'),
  item('theke', -0.4, 6.6, 7, 1.05, 0.8, { face: 's' }),
  item('vitrine', -8.3, 3.6, 0.8, 1.05, 2),
  item('vitrine', 8.3, 3.6, 0.8, 1.05, 2),
  item('pfandregal', -1.4, 2.7, 3, 1.7, 0.7),
  item('pfandregal', 4, 2.7, 3, 1.7, 0.7),
  item('pfandregal', -6.6, 13.2, 0.8, 2.1, 3.4),
  item('pfandregal', -3.2, 13.2, 0.8, 2.1, 3.4),
  item('pfandregal', 0.2, 13.2, 0.8, 2.1, 3.4),
  item('kisten', 2.7, 14.9, 1.8, 1.3, 1.4),
  item('schreibtisch', 6.6, 12, 1.8, 0.8, 0.9),
  item('tresor', 8.2, 15.2, 1, 1.5, 0.9),
  { id: 'getawayVan', pos: vec3(6.4, 1.1, -3.9), size: vec3(4.4, 2.2, 2.1), kind: 'prop' },
  sign('PFANDHAUS KRANICH', 0.6, 3.95, -0.2, 6),
  edge('W', -15, -14, -15, 0), edge('E', 15, -14, 15, 0), edge('S', -15, -14, 15, -14), edge('NW', -15, 0, -9, 0), edge('NE', 9, 0, 15, 0),
];

export const PFANDHAUS_MISSION: MissionDefinition = {
  id: 's04-pfandhaus',
  name: 'Pfandhaus Kranich',
  playerStart: vec3(1.2, 1, -6),
  ambientLight: 0.32,
  emergencyLight: 0.2,
  lightZones: [
    { pos: vec3(-4.5, 1.5, 4.5), size: vec3(9, 4, 9), level: 0.95 },
    { pos: vec3(4.5, 1.5, 4.5), size: vec3(9, 4, 9), level: 0.95 },
    { pos: vec3(-2.5, 1.5, 12.5), size: vec3(13, 4, 7), level: 0.6 },
    { pos: vec3(6.5, 1.5, 12.5), size: vec3(5, 4, 7), level: 0.8 },
  ],
  objectives: [
    { id: 'pfand', label: 'Schmuck oder Bargeld in den Wagen bringen' },
    { id: 'uhren', label: 'Uhrensammlung aus dem Lager holen', optional: true },
    { id: 'tresor', label: 'Tresor im Büro aufhebeln', optional: true },
  ],
  loadout: ['zipties'],
  blocks,
  interactables: [
    { id: 'caseW', label: 'Vitrine', pos: vec3(-8.3, 1.1, 3.6), radius: 1.9, holdTime: 1, effect: { glassCase: {}, loot: 7000, bagKind: 'jewelry', completes: 'pfand' } },
    { id: 'caseE', label: 'Vitrine', pos: vec3(8.3, 1.1, 3.6), radius: 1.9, holdTime: 1, effect: { glassCase: {}, loot: 7000, bagKind: 'jewelry', completes: 'pfand' } },
    { id: 'kasse', label: 'Kasse leeren', pos: vec3(1.6, 1.1, 6.6), radius: 2, holdTime: 3.5, effect: { loot: 8000, completes: 'pfand' } },
    { id: 'lagerDoor', label: 'Lagertür eintreten', pos: vec3(-5.75, 1.2, 9), radius: 2, holdTime: 1.4, noiseRadius: 9, effect: { open: 'lagerDoor' } },
    { id: 'bueroDoor', label: 'Bürotür eintreten', pos: vec3(6.95, 1.2, 9), radius: 2, holdTime: 1.4, noiseRadius: 9, effect: { open: 'bueroDoor' } },
    { id: 'uhren', label: 'Uhrensammlung einpacken', pos: vec3(-3.2, 1.2, 13.2), radius: 1.9, holdTime: 4, effect: { loot: 21000, bagKind: 'jewelry', completes: 'uhren' } },
    { id: 'tresor', label: 'Tresor aufhebeln', pos: vec3(7.9, 0.9, 14.9), radius: 2, holdTime: 13, noiseRadius: 10, effect: { loot: 36000, completes: 'tresor' } },
  ],
  // Verkaufsraum und Straße: als Kunde fällt man nicht auf
  socialZones: [{ pos: vec3(0, 0, -5.6), size: vec3(70, 4, 28.8), access: 'public' }],
  guards: [{ id: 'Aufpasser', pos: vec3(-5.5, 0, 1.8), waypoints: [vec3(-5.5, 0, 1.8), vec3(-5.8, 0, 5), vec3(6.4, 0, 5), vec3(6.6, 0, 1.6)] }],
  cameras: [{ id: 'Kamera Laden', pos: vec3(8.65, 2.9, 8.6), yaw: (-Math.PI * 3) / 4, pitch: 0.35, sweep: 0.7, sweepSpeed: 0.5 }],
  civilians: [
    { id: 'Pfandleiher', pos: vec3(-0.6, 0, 7.8), yaw: Math.PI },
    { id: 'Kundin', pos: vec3(1.3, 0, 4.9), yaw: 0 },
  ],
  alarmButtons: [vec3(-2.6, 0, 7.8)],
  police: { entries: [vec3(-5.5, 0, 1.4)], arrival: 60, ways: [{ from: vec3(-6, 0, -10.8) }] },
  extraction: { pos: vec3(3, 0, -3.9), radius: 2, loudDelay: 12 },
};
