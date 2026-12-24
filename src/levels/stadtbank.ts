import { entrance, glass, withOpenings } from '../core/facade';
import { vec3 } from '../core/math';
import type { Block, MissionDefinition } from '../core/mission';
import { item, sign, wallKit } from './kit';

/**
 * Mittlerer Überfall „Stadtbank Altmarkt“: kleine Filiale bei Nacht, alle Türen verschlossen (Straße im Süden = −z).
 *
 *   z=22 ┌ Tresorraum ┬ Technik ┬ Pausenraum ┐
 *   z=14 ├──[Tresor]──┴─ Tür ───┴─ offen ────┤
 *        │ Flur                              ├[Seitentür]─ Hof (Start, Fluchtwagen)
 *   z=10 ├──────────── Tür ─────────┬────────┤
 *        │ ═ Schalter ═   Halle     [ Leitung│
 *   z=0  └─ Fenster ── Haupteingang ┴ Fenster┘
 *      x=-14      x=-4       x=4  x=6       x=14        x=24
 */
const H = 3.4;
const { wall, floor, edge, door } = wallKit(H);

const blocks: Block[] = [
  floor(-14, 0, 6, 10, 'marble'), floor(6, 0, 14, 10, 'carpet'), floor(-14, 10, 14, 14, 'tiles'),
  floor(-14, 14, -4, 22, 'security'), floor(-4, 14, 4, 22, 'concrete'), floor(4, 14, 14, 22, 'tiles'),
  { id: 'roadFloorS', pos: vec3(2, -0.1, -7), size: vec3(44, 0.2, 14), kind: 'floor' },
  { id: 'roadFloorE', pos: vec3(19, -0.1, 8), size: vec3(10, 0.2, 16), kind: 'floor' },
  ...withOpenings(wall(-14, 0, 14, 0), glass(-13, -8.4), glass(-7.6, -3), entrance(-2, 0), glass(1, 5), glass(7.4, 12.6)),
  ...withOpenings(wall(-14, 0, -14, 22), glass(2, 7)),
  wall(-14, 22, 14, 22),
  wall(14, 0, 14, 11.2),
  wall(14, 12.7, 14, 22),
  door('sideDoor', 14, 11.95, 'z'),
  wall(-14, 10, 2, 10), wall(3.5, 10, 14, 10), door('flurDoor', 2.75, 10, 'x'),
  wall(6, 0, 6, 4), wall(6, 5.5, 6, 10), door('leitungDoor', 6, 4.75, 'z'),
  wall(-14, 14, -10, 14), wall(-8, 14, -1, 14), wall(0.5, 14, 8, 14), wall(9.6, 14, 14, 14),
  { id: 'vaultDoor', pos: vec3(-9, H / 2, 14), size: vec3(2, H, 0.5), kind: 'vaultDoor' },
  door('technikDoor', -0.25, 14, 'x'),
  wall(-4, 14, -4, 22), wall(4, 14, 4, 22),
  // Halle
  item('theke', -8.6, 7, 6.4, 1.1, 0.8, { face: 's' }), item('automat', -13.3, 1.4, 0.8, 1.9, 0.9), item('automat', -13.3, 8.8, 0.8, 1.9, 0.9),
  item('sofa', 5.3, 8, 0.9, 0.9, 2.4), item('schreibtisch', 1.6, 7.6, 1.8, 0.8, 0.9, { face: 's' }),
  item('pflanze', 5.2, 1, 0.9, 1.7, 0.9), item('pflanze', -13.3, 4.6, 0.9, 1.7, 0.9),
  item('absperrband', -8.6, 4.5, 4.2, 1, 0.12, { face: 's', opaque: false }), item('auszugdrucker', -13.35, 7.75, 0.6, 1.6, 0.6, { face: 'e' }), item('schreibpult', -4.6, 0.62, 1.2, 1.05, 0.55, { face: 'n' }),
  item('prospekte', -2.4, 9.6, 0.8, 1.6, 0.4, { face: 's' }), { pos: vec3(-8.6, 2.55, 9.8), size: vec3(2.6, 1.05, 0.08), kind: 'prop', model: 'kurstafel', face: 's' },
  // Leitung
  item('schreibtisch', 10.4, 5.6, 2.4, 0.8, 1.1, { face: 's' }), item('aktenregal', 10, 9.6, 5, 2.2, 0.5), item('tresor', 13.2, 8.9, 1, 1.4, 0.9),
  // Tresorraum
  item('schliessfaecher', -13.6, 18, 0.5, 2.4, 6), item('schliessfaecher', -9, 21.6, 6, 2.4, 0.5), item('notenstapel', -6.2, 18.4, 1.4, 1.1, 2.6),
  // Technik, Pausenraum
  item('serverschrank', -3.5, 18.6, 0.7, 2.2, 3), item('konsole', 1.2, 21.3, 2.6, 1.1, 0.9, { face: 's' }),
  item('kaffeetheke', 9, 21.4, 4, 1, 0.8), item('esstisch', 9.4, 17.8, 2, 0.8, 2), item('pflanze', 13.3, 15, 0.9, 1.7, 0.9),
  { id: 'getawayVan', pos: vec3(21.4, 1.1, 7), size: vec3(2.1, 2.2, 4.4), kind: 'prop' },
  sign('STADTBANK ALTMARKT', -1, 3.95, -0.2, 6.4),
  edge('W', -20, -14, -20, 0), edge('S', -20, -14, 24, -14), edge('E', 24, -14, 24, 16), edge('N', 14, 16, 24, 16), edge('NW', -20, 0, -14, 0),
];

export const STADTBANK_MISSION: MissionDefinition = {
  id: 's07-stadtbank',
  name: 'Stadtbank Altmarkt',
  playerStart: vec3(18.6, 1, 1),
  ambientLight: 0.14,
  emergencyLight: 0.12,
  lightZones: [
    { pos: vec3(-4, 1.5, 5), size: vec3(20, 4, 10), level: 0.6 },
    { pos: vec3(10, 1.5, 5), size: vec3(8, 4, 10), level: 0.35 },
    { pos: vec3(0, 1.5, 12), size: vec3(28, 4, 4), level: 0.55 },
    { pos: vec3(-9, 1.5, 18), size: vec3(10, 4, 8), level: 0.5 },
    { pos: vec3(0, 1.5, 18), size: vec3(8, 4, 8), level: 0.3 },
    { pos: vec3(9, 1.5, 18), size: vec3(10, 4, 8), level: 0.7 },
  ],
  objectives: [
    { id: 'tresor', label: 'Bargeld aus dem Tresorraum sichern' },
    { id: 'cams', label: 'Kameras im Technikraum abschalten', optional: true },
    { id: 'faecher', label: 'Schließfächer aufhebeln', optional: true },
  ],
  loadout: ['zipties', 'silencer'],
  blocks,
  interactables: [
    { id: 'sideDoor', label: 'Seitentür knacken (Dietrich)', pos: vec3(14, 1.2, 11.95), radius: 2.2, holdTime: 0.4, effect: { open: 'sideDoor', lockpick: { pins: 2 } } },
    { id: 'flurDoor', label: 'Tür zur Halle knacken (Dietrich)', pos: vec3(2.75, 1.2, 10), radius: 2, holdTime: 0.4, effect: { open: 'flurDoor', lockpick: { pins: 2 } } },
    { id: 'leitungDoor', label: 'Büro der Leitung knacken (Dietrich)', pos: vec3(6, 1.2, 4.75), radius: 2, holdTime: 0.4, effect: { open: 'leitungDoor', lockpick: { pins: 3 } } },
    { id: 'technikDoor', label: 'Technikraum knacken (Dietrich)', pos: vec3(-0.25, 1.2, 14), radius: 2, holdTime: 0.4, effect: { open: 'technikDoor', lockpick: { pins: 3 } } },
    { id: 'monitors', label: 'Kameras abschalten', pos: vec3(1.2, 1.1, 20.8), radius: 2, holdTime: 3, show: 'none', effect: { disableCameras: true, completes: 'cams' } },
    { id: 'keycard', label: 'Schlüsselkarte nehmen', pos: vec3(10.4, 0.9, 5.4), radius: 2, holdTime: 0.4, altPositions: [vec3(-8.6, 1.2, 7), vec3(1.6, 0.9, 7.6)], effect: { give: 'keycard' } },
    { id: 'vaultDoor', label: 'Zeitschloss am Tresor starten', pos: vec3(-7.5, 1.2, 13.7), radius: 2, holdTime: 2, requires: 'keycard', effect: { timelock: { duration: 40 }, open: 'vaultDoor' } },
    { id: 'bargeld1', label: 'Geldbündel einpacken', pos: vec3(-6.2, 1.1, 17.8), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 45000, completes: 'tresor' } },
    { id: 'bargeld2', label: 'Geldbündel einpacken', pos: vec3(-6.2, 1.1, 19.2), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 45000, completes: 'tresor' } },
    { id: 'fach1', label: 'Schließfach aufhebeln', pos: vec3(-13.3, 1.3, 17), radius: 1.9, holdTime: 9, noiseRadius: 7, show: 'none', effect: { loot: 35000, bagKind: 'jewelry', completes: 'faecher' } },
    { id: 'fach2', label: 'Schließfach aufhebeln', pos: vec3(-10, 1.3, 21.3), radius: 1.9, holdTime: 9, noiseRadius: 7, show: 'none', effect: { loot: 35000, bagKind: 'bonds', completes: 'faecher' } },
    { id: 'buerosafe', label: 'Wandtresor aufhebeln', pos: vec3(12.9, 0.9, 8.6), radius: 2, holdTime: 11, noiseRadius: 7, show: 'none', effect: { loot: 30000 } },
  ],
  guards: [
    { id: 'Nachtwache Halle', pos: vec3(-12, 0, 3), waypoints: [vec3(-12, 0, 3), vec3(4, 0, 3), vec3(3.6, 0, 8.8), vec3(-4, 0, 5)], altRoutes: [[vec3(3.6, 0, 8.8), vec3(4, 0, 3), vec3(-12, 0, 3), vec3(-4, 0, 5)]] },
    { id: 'Nachtwache Flur', pos: vec3(-12, 0, 12), waypoints: [vec3(-12, 0, 12), vec3(8.8, 0, 12), vec3(8.8, 0, 15.2), vec3(8.8, 0, 12)] },
  ],
  cameras: [
    { id: 'Kamera Halle', pos: vec3(5.65, 2.9, 0.5), yaw: -Math.PI / 4, pitch: 0.35, sweep: 0.8, sweepSpeed: 0.45 },
    { id: 'Kamera Flur', pos: vec3(-13.65, 2.9, 10.5), yaw: Math.PI / 2 - 0.1, pitch: 0.28, sweep: 0.4, sweepSpeed: 0.4 },
  ],
  civilians: [{ id: 'Reinigungskraft', pos: vec3(6, 0, 16), waypoints: [vec3(6, 0, 16), vec3(6, 0, 20)] }],
  alarmButtons: [vec3(-8.6, 0, 8.2)],
  maxPagers: 2,
  police: { entries: [vec3(-1, 0, 1.4), vec3(12.6, 0, 11.95)], arrival: 32, ways: [{ from: vec3(-1, 0, -10.8), door: 'mainDoor' }, { from: vec3(20, 0, 12.6), door: 'sideDoor' }] },
  extraction: { pos: vec3(21.2, 0, 3.2), radius: 2, loudDelay: 25 },
};
