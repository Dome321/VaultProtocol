import { glass, withOpenings, doorstep, entrance } from '../core/facade';
import type { Block, MissionDefinition } from '../core/mission';
import { vec3 } from '../core/math';

/**
 * Mission 8 „Galerie Belvedere“ – Greybox: Kunstmuseum bei Nacht mit Schließfachkeller.
 * Neue Mechaniken: Infrarot-Bewegungsmelder in den Sälen (stillstehen ok, geduckt schleichen langsam erfasst),
 * Alarmkontakt am Hauptgemälde – nur mit der Fälschung aus der Restaurierungswerkstatt lautlos,
 * zerbrechliche Beute (Abwerfen kostet 25 % Wert). Einstieg und Flucht übers Oberlicht der Werkstatt.
 * Vertrag: docs/vertrag_m5.md (Abschnitt 2)
 *
 *   z=12 ┌──────────┬─────────────────┬────────────────┐
 *        │Werkstatt │   Saal A (IR)   │  Saal B (IR)   │
 *        │(Oberlicht)  Hauptgemälde   ⊓  Statuen       │
 *   z=4  ├──────────┤                 │                │
 *        │          ├────[  ]─────────┴───[  ]─────────┤ z=0
 *        │ Schließ- │       Foyer / Wachpult  ┌────────┤ z=-4
 *        │ fachkeller                        │Sicherh.│
 *   z=-12└──────────┴───────────────────────┴────────┘
 *      x=-18      x=-8                x=6  x=12      x=18
 */

const H = 4;
const T = 0.3;

function wall(x1: number, z1: number, x2: number, z2: number): Block {
  return {
    pos: vec3((x1 + x2) / 2, H / 2, (z1 + z2) / 2),
    size: vec3(Math.max(Math.abs(x2 - x1), T), H, Math.max(Math.abs(z2 - z1), T)),
    kind: 'wall',
  };
}

function pedestal(x: number, z: number): Block {
  return { pos: vec3(x, 0.5, z), size: vec3(0.9, 1, 0.9), kind: 'prop' };
}

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 0), size: vec3(36, 0.2, 24), kind: 'floor' },
  // Offene Straßenanbindung Nordwest am Werkstatthof (A60)
  { id: 'roadFloorW', pos: vec3(-23.2, -0.1, 10.25), size: vec3(10.4, 0.2, 16.5), kind: 'floor' },
  { id: 'roadFloorN', pos: vec3(-16.25, -0.1, 15.25), size: vec3(3.5, 0.2, 6.5), kind: 'floor' },
  // Außenwände (Werkstatthof x < -14.5 / z > 4 offen zur Straße)
  ...withOpenings(wall(-18, -12, 18, -12), glass(-5, -1.2), entrance(-1.2, 0.8), glass(0.8, 11)),
  doorstep(wall(-18, -12, 18, -12), -1.2, 0.8, -0.45),
  wall(-14.5, 12, 18, 12),
  wall(-18, -12, -18, 4),
  ...withOpenings(wall(18, -12, 18, 12), glass(1, 10.5)),
  // Unsichtbare Straßenränder (>= 6 m um Fluchtwagen) + unzugängliche Außenbereiche West/Nord
  { ...wall(-28.4, 2.0, -18, 2.0), id: 'roadBoundarySW', look: 'open', opaque: false },
  { ...wall(-28.4, 2.0, -28.4, 18.5), id: 'roadBoundaryW', look: 'open', opaque: false },
  { ...wall(-28.4, 18.5, -14.5, 18.5), id: 'roadBoundaryN', look: 'open', opaque: false },
  { ...wall(-14.5, 12, -14.5, 18.5), id: 'roadBoundaryNE', look: 'open', opaque: false },
  { id: 'roadVoidSW', pos: vec3(-23.3, 2, -5.05), size: vec3(10.2, 4, 13.7), kind: 'wall', look: 'open', opaque: false },
  { id: 'roadVoidNE', pos: vec3(1.75, 2, 15.35), size: vec3(32.3, 4, 6.3), kind: 'wall', look: 'open', opaque: false },
  { id: 'getawayVan', pos: vec3(-19.2, 1.1, 9.5), size: vec3(4.4, 2.2, 2.1), kind: 'prop' },
  // Werkstatt (x −18 … −8, z 4 … 12), Tür zu Saal A z 5 … 6,5 (offen)
  wall(-18, 4, -8, 4),
  wall(-8, 4, -8, 5),
  wall(-8, 6.5, -8, 12),
  // Keller (x −18 … −8, z −12 … 4), Tür zum Foyer z −6 … −4,5
  wall(-8, -12, -8, -6),
  wall(-8, -4.5, -8, 4),
  { id: 'cellarDoor', pos: vec3(-8, H / 2, -5.25), size: vec3(0.15, H, 1.5), kind: 'door' },
  // Säle | Foyer (z = 0), Durchgänge x −2 … 1 und x 9 … 11
  wall(-8, 0, -2, 0),
  wall(1, 0, 9, 0),
  wall(11, 0, 18, 0),
  // Saal A | Saal B (x = 6), Bogen z 4 … 7
  wall(6, 0, 6, 4),
  wall(6, 7, 6, 12),
  // Sicherheitsraum (x 12 … 18, z −12 … −4), Tür z −9 … −7,5
  wall(12, -12, 12, -9),
  wall(12, -7.5, 12, -4),
  wall(12, -4, 18, -4),
  { id: 'secDoor', pos: vec3(12, H / 2, -8.25), size: vec3(0.15, H, 1.5), kind: 'door' },
  // Ausstellung: Sockel in Saal B, Bänke in Saal A
  pedestal(10, 9.5), pedestal(14, 9.5), pedestal(16, 3),
  { pos: vec3(-1, 0.25, 7), size: vec3(3, 0.5, 0.8), kind: 'prop' },
  // Werkstatt: Werkbank, Staffelei
  { pos: vec3(-13, 0.45, 11.2), size: vec3(3, 0.9, 1), kind: 'prop' },
  // Foyer: Wachpult; Sicherheitsraum: Pult, IR-Schaltschrank; Keller: Schließfächer
  { pos: vec3(2, 0.55, -8), size: vec3(2.4, 1.1, 1), kind: 'prop' },
  { pos: vec3(15, 0.4, -11.4), size: vec3(4, 0.8, 0.8), kind: 'prop' },
  { pos: vec3(17.6, 1, -7), size: vec3(0.6, 2, 1.4), kind: 'prop' },
  { pos: vec3(-15, 1, -11.4), size: vec3(5, 2, 0.8), kind: 'prop' },
];

export const BELVEDERE_MISSION: MissionDefinition = {
  id: 'm08-belvedere',
  name: 'Galerie Belvedere',
  playerStart: vec3(-16, 1, 7),
  objectives: [
    { id: 'art', label: 'Hauptgemälde „Mondgarten“ sichern' },
    { id: 'forgery', label: 'Fälschung aus der Werkstatt mitnehmen', optional: true },
    { id: 'statues', label: 'Statuetten aus Saal B sichern (zerbrechlich)', optional: true },
    { id: 'ir', label: 'Bewegungsmelder abschalten (Sicherheitsraum)', optional: true },
    { id: 'cellar', label: 'Schließfächer im Keller aufbohren', optional: true },
  ],
  blocks,
  interactables: [
    {
      id: 'forgery', label: 'Fälschung „Mondgarten“ einrollen', pos: vec3(-13.6, 1.1, 9.4), radius: 2, holdTime: 2,
      effect: { give: 'forgery', completes: 'forgery' },
    },
    {
      id: 'painting', label: 'Hauptgemälde abhängen', pos: vec3(-1, 1.7, 11.7), radius: 2.2, holdTime: 4,
      effect: { loot: 140000, bagKind: 'painting', completes: 'art', fragile: true, alarmContact: { sensors: 'rahmen', swap: 'forgery' } },
    },
    {
      id: 'statuette', label: 'Statuette einpacken (zerbrechlich)', pos: vec3(10, 1.3, 9.5), radius: 2, holdTime: 2,
      effect: { loot: 45000, bagKind: 'jewelry', completes: 'statues', fragile: true },
    },
    {
      id: 'vase', label: 'Vase einpacken (zerbrechlich)', pos: vec3(14, 1.3, 9.5), radius: 2, holdTime: 2,
      effect: { loot: 35000, bagKind: 'jewelry', completes: 'statues', fragile: true },
    },
    {
      id: 'keycard', label: 'Schlüsselkarte nehmen', pos: vec3(2, 1.15, -8), radius: 2, holdTime: 0.4,
      altPositions: [vec3(15, 0.9, -11)],
      effect: { give: 'keycard' },
    },
    {
      id: 'secDoor', label: 'Sicherheitsraum knacken (Dietrich)', pos: vec3(12, 1.2, -8.25), radius: 2.2, holdTime: 0.4,
      effect: { open: 'secDoor', lockpick: { pins: 4 } },
    },
    {
      id: 'irPanel', label: 'Bewegungsmelder abschalten', pos: vec3(17.2, 1.3, -7), radius: 2, holdTime: 3,
      effect: { disableSweepers: ['IR Saal A', 'IR Saal B'], completes: 'ir' },
    },
    {
      id: 'monitors', label: 'Kameras abschalten', pos: vec3(15, 1, -11), radius: 2, holdTime: 3,
      effect: { disableCameras: true },
    },
    {
      id: 'cellarDoor', label: 'Kellertür öffnen (Schlüsselkarte)', pos: vec3(-8, 1.2, -5.25), radius: 2, holdTime: 1, requires: 'keycard',
      effect: { open: 'cellarDoor' },
    },
    {
      id: 'boxes', label: 'Schließfächer aufbohren', pos: vec3(-15, 1, -10.8), radius: 2, holdTime: 1.5, requires: 'drill',
      effect: { drill: { duration: 35 }, completes: 'cellar', spawnLoot: [{ kind: 'jewelry', value: 30000 }, { kind: 'bonds', value: 25000 }] },
    },
  ],
  sensors: [{ id: 'rahmen', label: 'Alarmkontakte der Rahmen', powered: false }],
  sweepers: [
    { id: 'IR Saal A', kind: 'motion', path: [vec3(-1, 0, 6.5)], speed: 0, radius: 3.5, height: 3.8, fillTime: 1.5 },
    { id: 'IR Saal B', kind: 'motion', path: [vec3(12, 0, 5.5)], speed: 0, radius: 3, height: 3.8, fillTime: 1.5 },
  ],
  guards: [
    {
      id: 'Nachtwache Foyer', pos: vec3(-6, 0, -2),
      waypoints: [vec3(-6, 0, -2), vec3(10, 0, -2), vec3(10, 0, -10), vec3(-6, 0, -10)],
      altRoutes: [[vec3(10, 0, -10), vec3(-6, 0, -10), vec3(-6, 0, -2), vec3(10, 0, -2)]],
    },
    {
      id: 'Nachtwache Säle', pos: vec3(-0.5, 0, 1.5),
      waypoints: [vec3(-0.5, 0, 1.5), vec3(16, 0, 1.5), vec3(16, 0, 11), vec3(8, 0, 11), vec3(8, 0, 5.5), vec3(3, 0, 5.5), vec3(3, 0, 1.5)],
    },
  ],
  civilians: [
    { id: 'Kurator', pos: vec3(-4, 0, -6), waypoints: [vec3(-4, 0, -6), vec3(8, 0, -6), vec3(10, 0, 2), vec3(-4, 0, -2)] },
  ],
  alarmButtons: [vec3(2, 0, -7.4), vec3(15, 0, -10.8)],
  cameras: [
    { id: 'Kamera Foyer', pos: vec3(-7.6, 3.6, -11.6), yaw: Math.PI * 0.25, pitch: 0.4, sweep: 0.9, sweepSpeed: 0.35 },
    { id: 'Kamera Saal B', pos: vec3(17.6, 3.6, 11.6), yaw: -Math.PI * 0.75, pitch: 0.45, sweep: 0.8, sweepSpeed: 0.4 },
  ],
  lightZones: [
    { pos: vec3(-1, 1.5, 6), size: vec3(14, 4, 12), level: 0.35 }, // Saal A (Nachtbeleuchtung, Spot aufs Gemälde)
    { pos: vec3(-1, 1.5, 11), size: vec3(4, 4, 2), level: 0.9 },
    { pos: vec3(12, 1.5, 6), size: vec3(12, 4, 12), level: 0.4 }, // Saal B
    { pos: vec3(5, 1.5, -6), size: vec3(26, 4, 12), level: 0.55 }, // Foyer
    { pos: vec3(15, 1.5, -8), size: vec3(6, 4, 8), level: 0.5 }, // Sicherheitsraum
  ],
  ambientLight: 0.08,
  emergencyLight: 0.06,
  loadout: ['drill', 'zipties', 'silencer'],
  maxPagers: 2,
  police: { entries: [vec3(-0.2, 0, -10.8)], arrival: 30, ways: [{ from: vec3(-0.2, 0, -20.5), door: 'mainDoor' }] },
  extraction: { pos: vec3(-15.5, 0, 9.5), radius: 1.8, loudDelay: 35 },
};
