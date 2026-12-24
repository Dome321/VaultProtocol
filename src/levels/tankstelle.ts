import { glass, withOpenings } from '../core/facade';
import { vec3 } from '../core/math';
import type { Block, MissionDefinition } from '../core/mission';
import { item, sign, wallKit } from './kit';

/**
 * Schneller Überfall „Tankstelle Nordring“ (Meter, Straße im Süden = −z).
 *
 *   z=12 ┌─────Büro─────┬────Lager────┐
 *        │ Tresor       │             │
 *   z=8.5├──────── Tür ─┴──── offen ──┤
 *        │ Tabak   Theke   Regale  Kühl│
 *   z=0  └──Fenster──  offen ──Fenster┘
 *          Zapfsäulen   Zapfsäulen   Fluchtwagen
 *   z=-19 ───────────── Straße ───────
 */
const H = 3.2;
const { wall, edge, door } = wallKit(H);

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 6), size: vec3(18, 0.2, 12), kind: 'floor' },
  { id: 'roadFloorS', pos: vec3(0, -0.1, -9.5), size: vec3(32, 0.2, 19), kind: 'floor' },
  // Außenwände: der Eingang (x 0,6 … 2,6) steht offen
  ...withOpenings(wall(-9, 0, 0.6, 0), glass(-8.4, -0.1)),
  ...withOpenings(wall(2.6, 0, 9, 0), glass(3.2, 8.4)),
  wall(-9, 0, -9, 12),
  wall(9, 0, 9, 12),
  wall(-9, 12, 9, 12),
  // Büro (Tür x −2,5 … −1) und Lager (offen x 5 … 6,5)
  wall(-9, 8.5, -2.5, 8.5),
  wall(-1, 8.5, 5, 8.5),
  wall(6.5, 8.5, 9, 8.5),
  wall(0, 8.5, 0, 12),
  door('officeDoor', -1.75, 8.5, 'x'),
  // Laden
  item('theke', -5.2, 3.4, 4.4, 1.1, 0.9, { face: 's' }),
  item('tabakregal', -6, 8.1, 4, 2.2, 0.5),
  item('regal', 3.8, 4.7, 0.9, 1.6, 4.4),
  item('regal', 6, 4.7, 0.9, 1.6, 4.4),
  item('kuehlregal', 8.5, 4.6, 0.7, 2.2, 5.6),
  item('kaffeetheke', 5.6, 0.7, 3, 1, 0.7),
  item('automat', -1.4, 0.7, 0.8, 1.8, 0.8),
  // Büro und Lager
  item('schreibtisch', -7, 10.9, 2, 0.8, 1, { face: 's' }),
  item('tresor', -0.8, 11.4, 0.9, 1.2, 0.8),
  item('kisten', 2, 11, 2.4, 1.2, 1.2),
  item('kisten', 8, 10.4, 1.2, 1.4, 2.2),
  // Zapfinseln mit Dach
  ...[-4.6, 4.6].flatMap((x) => [item('zapfsaeule', x, -6.5, 0.9, 1.8, 0.7), item('zapfsaeule', x, -9.9, 0.9, 1.8, 0.7), item('stuetze', x, -8.2, 0.4, 4.4, 0.4)]),
  { id: 'canopy', pos: vec3(0, 4.7, -8.2), size: vec3(14.5, 0.6, 8.5), kind: 'floor', model: 'tankdach' },
  { id: 'getawayVan', pos: vec3(11.4, 1.1, -3.9), size: vec3(4.4, 2.2, 2.1), kind: 'prop' },
  sign('SHOP 24 H', 1.6, 3.75, -0.2, 3.2),
  // Vorplatz: Preismast an der Straße, Luft und Wasser, Eis und Gasflaschen vor dem Laden, Abfallkörbe an den Zapfinseln
  item('preismast', -13.4, -16.6, 2, 5.4, 0.5, { face: 's' }), item('luftwasser', -14.6, -3.2, 0.6, 1.5, 0.45, { face: 's' }),
  item('eistruhe', -7.6, -0.62, 1.5, 1.9, 0.8, { face: 's' }), item('gasflaschen', -5.6, -0.6, 1.7, 1.8, 0.7, { face: 's' }),
  ...[-4.6, 4.6].map((x) => item('putzstation', x, -7.5, 0.45, 1.15, 0.4, { face: 's' })),
  // Rand der Einfahrt
  edge('W', -16, -19, -16, 0), edge('E', 16, -19, 16, 0), edge('S', -16, -19, 16, -19), edge('NW', -16, 0, -9, 0), edge('NE', 9, 0, 16, 0),
];

export const TANKSTELLE_MISSION: MissionDefinition = {
  id: 's01-tankstelle',
  name: 'Tankstelle Nordring',
  playerStart: vec3(7.4, 1, -6.2),
  ambientLight: 0.35,
  emergencyLight: 0.2,
  lightZones: [
    { pos: vec3(-4.5, 1.5, 4.2), size: vec3(9, 4, 8.4), level: 1 },
    { pos: vec3(4.5, 1.5, 4.2), size: vec3(9, 4, 8.4), level: 1 },
    { pos: vec3(-4.5, 1.5, 10.2), size: vec3(9, 4, 3.4), level: 0.8 },
    { pos: vec3(4.5, 1.5, 10.2), size: vec3(9, 4, 3.4), level: 0.6 },
    { pos: vec3(0, 1.5, -8), size: vec3(15, 4, 9), level: 0.8 },
  ],
  objectives: [
    { id: 'kasse', label: 'Kasse leeren und Geld in den Wagen bringen' },
    { id: 'automat', label: 'Geldautomat aufbrechen', optional: true },
    { id: 'tresor', label: 'Tresor im Büro aufhebeln', optional: true },
    { id: 'band', label: 'Überwachungsband mitnehmen', optional: true },
  ],
  loadout: ['zipties'],
  blocks,
  interactables: [
    { id: 'kasse', label: 'Kasse leeren', pos: vec3(-4.4, 1.1, 3.5), radius: 2, holdTime: 4, effect: { loot: 12000, completes: 'kasse' } },
    { id: 'tabak', label: 'Zigarettenregal ausräumen', pos: vec3(-6, 1.3, 7.8), radius: 1.9, holdTime: 5, effect: { loot: 7000 } },
    { id: 'atm', label: 'Geldautomat aufhebeln', pos: vec3(-1.4, 1.1, 1.1), radius: 1.9, holdTime: 12, noiseRadius: 14, effect: { loot: 20000, completes: 'automat' } },
    { id: 'officeDoor', label: 'Bürotür eintreten', pos: vec3(-1.75, 1.2, 8.5), radius: 2, holdTime: 1, noiseRadius: 9, effect: { open: 'officeDoor' } },
    { id: 'tresor', label: 'Tresor aufhebeln', pos: vec3(-0.9, 0.9, 11), radius: 2, holdTime: 13, noiseRadius: 10, effect: { loot: 39000, completes: 'tresor' } },
    { id: 'tape', label: 'Überwachungsband ziehen', pos: vec3(-7, 1, 10.6), radius: 2, holdTime: 2.5, effect: { disableCameras: true, completes: 'band' } },
  ],
  // Verkaufsraum und Straße: als Kunde fällt man nicht auf
  socialZones: [{ pos: vec3(0, 0, -5.85), size: vec3(70, 4, 28.3), access: 'public' }],
  guards: [],
  cameras: [{ id: 'Kamera Laden', pos: vec3(-8.65, 2.75, 0.4), yaw: Math.PI / 4, pitch: 0.35, sweep: 0.6, sweepSpeed: 0.5 }],
  civilians: [
    { id: 'Kassierer', pos: vec3(-4.9, 0, 4.7), yaw: Math.PI },
    { id: 'Kundin', pos: vec3(4.9, 0, 3), waypoints: [vec3(4.9, 0, 3), vec3(4.9, 0, 6.6), vec3(7.3, 0, 7.4), vec3(7.3, 0, 2.2)] },
    { id: 'Fernfahrer', pos: vec3(5.6, 0, 1.6), yaw: Math.PI },
  ],
  alarmButtons: [vec3(-6.7, 0, 4.5)],
  police: { entries: [vec3(1.6, 0, 1.4)], arrival: 65, ways: [{ from: vec3(1.6, 0, -15.5) }] },
  extraction: { pos: vec3(8, 0, -3.9), radius: 2, loudDelay: 12 },
};
