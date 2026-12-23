import { glass, withOpenings } from '../core/facade';
import { vec3 } from '../core/math';
import type { Block, MissionDefinition } from '../core/mission';
import { item, sign, wallKit } from './kit';

/**
 * Schneller Überfall „Postamt Südring“ (Meter, Straße im Süden = −z).
 *
 *   z=18 ┌ Tresorraum ┬──── Paketlager ────┐
 *   z=10 ├─── Tür ────┴─────── Tür ────────┤
 *        │ ═ Schalter 1 ═  ═ Schalter 2 ═  │ Durchgang rechts
 *        │ Fächer    Bänke        Automat  │
 *   z=0  └─ Fenster ── offen ── Fenster ───┘
 */
const H = 3.6;
const { wall, edge, door } = wallKit(H);

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 9), size: vec3(22, 0.2, 18), kind: 'floor' },
  { id: 'roadFloorS', pos: vec3(0, -0.1, -7), size: vec3(34, 0.2, 14), kind: 'floor' },
  ...withOpenings(wall(-11, 0, -1.2, 0), glass(-10, -6.2), glass(-5.4, -2)),
  ...withOpenings(wall(1.2, 0, 11, 0), glass(2, 5.4), glass(6.2, 10)),
  wall(-11, 0, -11, 18),
  wall(11, 0, 11, 18),
  wall(-11, 18, 11, 18),
  wall(-11, 10, -7.5, 10),
  wall(-6, 10, 2.6, 10),
  wall(4.1, 10, 11, 10),
  wall(-3, 10, -3, 18),
  door('wertDoor', -6.75, 10, 'x'),
  door('paketDoor', 3.35, 10, 'x'),
  item('theke', -6.6, 6.6, 5.4, 1.1, 0.8, { face: 's' }),
  item('theke', 1.4, 6.6, 5.4, 1.1, 0.8, { face: 's' }),
  item('schliessfaecher', -10.4, 2.8, 0.8, 2, 3),
  item('automat', 10.3, 2.6, 0.8, 1.9, 0.9),
  item('schreibtisch', 6.4, 2.6, 1.8, 0.8, 0.8),
  item('paketregal', 9.9, 13.6, 0.9, 2.2, 4),
  item('paketregal', 6.4, 14.4, 0.9, 2.2, 4),
  item('kisten', 0.2, 16.6, 3, 1.5, 1.8),
  item('kisten', -1.6, 13, 1.6, 1, 1.8),
  item('tresor', -10.1, 17.2, 1.1, 1.6, 0.9),
  item('schreibtisch', -5.4, 16.8, 1.8, 0.8, 0.9),
  { id: 'getawayVan', pos: vec3(6.6, 1.1, -3.9), size: vec3(4.4, 2.2, 2.1), kind: 'prop' },
  sign('POSTAMT SÜDRING', 0, 4.15, -0.2, 6),
  edge('W', -17, -14, -17, 0), edge('E', 17, -14, 17, 0), edge('S', -17, -14, 17, -14), edge('NW', -17, 0, -11, 0), edge('NE', 11, 0, 17, 0),
];

export const POSTAMT_MISSION: MissionDefinition = {
  id: 's06-postamt',
  name: 'Postamt Südring',
  playerStart: vec3(1.4, 1, -6),
  ambientLight: 0.34,
  emergencyLight: 0.2,
  lightZones: [
    { pos: vec3(-5.5, 1.5, 5), size: vec3(11, 4, 10), level: 1 },
    { pos: vec3(5.5, 1.5, 5), size: vec3(11, 4, 10), level: 1 },
    { pos: vec3(-7, 1.5, 14), size: vec3(8, 4, 8), level: 0.75 },
    { pos: vec3(4, 1.5, 14), size: vec3(14, 4, 8), level: 0.65 },
  ],
  objectives: [
    { id: 'schalter', label: 'Schalterkasse in den Wagen bringen' },
    { id: 'pakete', label: 'Wertpakete aus dem Lager holen', optional: true },
    { id: 'tresor', label: 'Posttresor aufhebeln', optional: true },
  ],
  loadout: ['zipties'],
  blocks,
  interactables: [
    { id: 'kasse1', label: 'Schalter 1 leeren', pos: vec3(-6.6, 1.1, 6.6), radius: 2, holdTime: 3.5, effect: { loot: 9000, completes: 'schalter' } },
    { id: 'kasse2', label: 'Schalter 2 leeren', pos: vec3(1.4, 1.1, 6.6), radius: 2, holdTime: 3.5, effect: { loot: 9000, completes: 'schalter' } },
    { id: 'wertDoor', label: 'Tür zum Tresorraum eintreten', pos: vec3(-6.75, 1.2, 10), radius: 2, holdTime: 1.6, noiseRadius: 9, effect: { open: 'wertDoor' } },
    { id: 'paketDoor', label: 'Tür zum Paketlager eintreten', pos: vec3(3.35, 1.2, 10), radius: 2, holdTime: 1.4, noiseRadius: 9, effect: { open: 'paketDoor' } },
    { id: 'sendung', label: 'Wertpakete einpacken', pos: vec3(0.2, 1.2, 16.4), radius: 2.1, holdTime: 6, effect: { loot: 22000, bagKind: 'bonds', completes: 'pakete' } },
    { id: 'postsafe', label: 'Posttresor aufhebeln', pos: vec3(-9.8, 0.9, 16.9), radius: 2, holdTime: 15, noiseRadius: 10, effect: { loot: 42000, completes: 'tresor' } },
  ],
  // Verkaufsraum und Straße: als Kunde fällt man nicht auf
  socialZones: [{ pos: vec3(0, 0, -5.1), size: vec3(70, 4, 29.8), access: 'public' }],
  guards: [{ id: 'Wachdienst', pos: vec3(-8.6, 0, 4.6), waypoints: [vec3(-8.6, 0, 4.6), vec3(8.4, 0, 4.6), vec3(8.4, 0, 1.4), vec3(-4, 0, 1.6)] }],
  cameras: [{ id: 'Kamera Schalterhalle', pos: vec3(10.65, 3.1, 9.6), yaw: (-Math.PI * 3) / 4, pitch: 0.32, sweep: 0.7, sweepSpeed: 0.5 }],
  civilians: [
    { id: 'Schalterbeamtin', pos: vec3(-6.6, 0, 7.8), yaw: Math.PI },
    { id: 'Schalterbeamter', pos: vec3(1.4, 0, 7.8), yaw: Math.PI },
    { id: 'Rentner', pos: vec3(-3, 0, 4.6), yaw: 0 },
    { id: 'Paketbote', pos: vec3(3.4, 0, 14), yaw: Math.PI },
  ],
  alarmButtons: [vec3(-8.6, 0, 7.8)],
  police: { entries: [vec3(0, 0, 1.4)], arrival: 55, ways: [{ from: vec3(-4, 0, -10.8) }] },
  extraction: { pos: vec3(3.2, 0, -3.9), radius: 2, loudDelay: 14 },
};
