import { glass, withOpenings } from '../core/facade';
import { vec3 } from '../core/math';
import type { Block, MissionDefinition } from '../core/mission';
import { item, sign, wallKit } from './kit';

/**
 * Schneller Überfall „Juwelier Perlgasse“ (Meter, Gasse im Süden = −z).
 *
 *   z=14 ┌──── Werkstatt ─────┐
 *   z=10 ├─────────── Tür ────┤
 *        │      Ladentheke    │
 *        │ V    V      V    V │
 *        │ V                V │
 *   z=0  └─Fenster ─offen─ Fenster┘
 */
const H = 3.4;
const { wall, edge, door } = wallKit(H);
const CASES: [number, number, 'x' | 'z'][] = [[-7.6, 3.2, 'z'], [-7.6, 6.4, 'z'], [-3, 5, 'x'], [3, 5, 'x'], [7.6, 6.4, 'z'], [7.6, 3.2, 'z']];

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 7), size: vec3(18, 0.2, 14), kind: 'floor' },
  { id: 'roadFloorS', pos: vec3(0, -0.1, -7), size: vec3(30, 0.2, 14), kind: 'floor' },
  ...withOpenings(wall(-9, 0, -1.1, 0), glass(-8.3, -1.8)),
  ...withOpenings(wall(1.1, 0, 9, 0), glass(1.8, 8.3)),
  wall(-9, 0, -9, 14),
  wall(9, 0, 9, 14),
  wall(-9, 14, 9, 14),
  wall(-9, 10, 4, 10),
  wall(5.5, 10, 9, 10),
  door('backDoor', 4.75, 10, 'x'),
  ...CASES.map(([x, z, a]) => item('vitrine', x, z, a === 'x' ? 1.8 : 0.8, 1.05, a === 'x' ? 0.8 : 1.8)),
  item('theke', -1.5, 8.3, 5, 1.05, 0.8, { face: 's' }),
  item('werkbank', -6, 13.3, 3, 0.9, 0.9),
  item('tresor', 8.2, 13.2, 1, 1.5, 0.9),
  item('kisten', -0.5, 13.3, 2.4, 1.2, 1),
  { id: 'getawayVan', pos: vec3(9.4, 1.1, -3.9), size: vec3(4.4, 2.2, 2.1), kind: 'prop' },
  sign('JUWELIER PERLGASSE', 0, 3.95, -0.2, 6),
  edge('W', -15, -14, -15, 0), edge('E', 15, -14, 15, 0), edge('S', -15, -14, 15, -14), edge('NW', -15, 0, -9, 0), edge('NE', 9, 0, 15, 0),
];

export const JUWELIER_MISSION: MissionDefinition = {
  id: 's03-juwelier',
  name: 'Juwelier Perlgasse',
  playerStart: vec3(4.2, 1, -6),
  ambientLight: 0.35,
  emergencyLight: 0.2,
  lightZones: [
    { pos: vec3(-4.5, 1.5, 5), size: vec3(9, 4, 10), level: 1 },
    { pos: vec3(4.5, 1.5, 5), size: vec3(9, 4, 10), level: 1 },
    { pos: vec3(-4.5, 1.5, 12), size: vec3(9, 4, 4), level: 0.85 },
    { pos: vec3(4.5, 1.5, 12), size: vec3(9, 4, 4), level: 0.7 },
  ],
  objectives: [
    { id: 'schmuck', label: 'Schmuck aus einer Vitrine in den Wagen bringen' },
    { id: 'tresor', label: 'Tresor in der Werkstatt aufhebeln', optional: true },
    { id: 'uhren', label: 'Uhrenkoffer von der Werkbank mitnehmen', optional: true },
  ],
  loadout: ['zipties'],
  blocks,
  interactables: [
    ...CASES.map(([x, z], i) => ({
      id: `case${i + 1}`, label: 'Vitrine', pos: vec3(x, 1.1, z), radius: 1.9, holdTime: 1, effect: { glassCase: {}, loot: 6000, bagKind: 'jewelry' as const, completes: 'schmuck' },
    })),
    { id: 'backDoor', label: 'Werkstatttür eintreten', pos: vec3(4.75, 1.2, 10), radius: 2, holdTime: 1.4, noiseRadius: 9, effect: { open: 'backDoor' } },
    { id: 'uhren', label: 'Uhrenkoffer nehmen', pos: vec3(-6, 1.1, 12.9), radius: 1.9, holdTime: 1.5, effect: { loot: 16000, bagKind: 'jewelry', completes: 'uhren' } },
    { id: 'tresor', label: 'Tresor aufhebeln', pos: vec3(7.9, 0.9, 12.8), radius: 2, holdTime: 14, noiseRadius: 10, effect: { loot: 38000, bagKind: 'jewelry', completes: 'tresor' } },
  ],
  // Verkaufsraum und Straße: als Kunde fällt man nicht auf
  socialZones: [{ pos: vec3(0, 0, -5.1), size: vec3(70, 4, 29.8), access: 'public' }],
  guards: [{ id: 'Türsteher', pos: vec3(1.8, 0, 1.6), waypoints: [vec3(1.8, 0, 1.6), vec3(0, 0, 6.6), vec3(-5.4, 0, 6.8), vec3(-5.4, 0, 1.6)] }],
  cameras: [{ id: 'Kamera Laden', pos: vec3(8.65, 2.9, 9.6), yaw: (-Math.PI * 3) / 4, pitch: 0.35, sweep: 0.7, sweepSpeed: 0.5 }],
  civilians: [
    { id: 'Juwelierin', pos: vec3(-1.5, 0, 9.2), yaw: Math.PI },
    { id: 'Kunde', pos: vec3(3, 0, 3.8), yaw: 0 },
    { id: 'Goldschmied', pos: vec3(-6, 0, 12.3), yaw: 0 },
  ],
  alarmButtons: [vec3(0.4, 0, 9.2)],
  police: { entries: [vec3(0, 0, 1.4)], arrival: 60, ways: [{ from: vec3(0, 0, -10.8) }] },
  extraction: { pos: vec3(6, 0, -3.9), radius: 2, loudDelay: 12 },
};
