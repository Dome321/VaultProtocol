import { glass, withOpenings, doorstep, entrance } from '../core/facade';
import type { Block, MissionDefinition } from '../core/mission';
import { vec3 } from '../core/math';

/**
 * Mission 3 „Haus Kronberg“ – Greybox: Juwelier mit Auktionssaal bei Nacht.
 * Neue Mechaniken: Vitrinen mit Drucksensoren (Notstrom – nur per Bypass abschaltbar), Glasschneider,
 * Wachwechsel nach 150 s. Vertrag: docs/vertrag_m4.md (Abschnitt Mission 3)
 *
 *   z=12 ┌───────────┬──────────────┬──────────────┐
 *        │  LAGER/   │ Auktionssaal │    Büro      │
 *        │  TRESOR   │  (Laser)     │ (Karte,      │
 *   z=4  ├──[Tür]────┘              │  Monitore)   │
 *        │                         [ ]             │
 *        │     Schauraum (Vitrinen) ├──────────────┤ z=-4
 *        │                       [Tür] Technik     ├─[Hintertür]─ Hof (Start, Fluchtwagen)
 *   z=-12└──────────────────────────┴──────────────┘
 *       x=-16           x=-6        x=4           x=16      x=24
 */

const H = 3.2;
const T = 0.3;

function wall(x1: number, z1: number, x2: number, z2: number): Block {
  return {
    pos: vec3((x1 + x2) / 2, H / 2, (z1 + z2) / 2),
    size: vec3(Math.max(Math.abs(x2 - x1), T), H, Math.max(Math.abs(z2 - z1), T)),
    kind: 'wall',
  };
}

/** Vitrinen-Standorte im Schauraum (Sockel + Interaktion). */
const CASES = [vec3(-13, 0, -8), vec3(-9, 0, -8), vec3(-5, 0, -8), vec3(-13, 0, -2), vec3(-5, 0, -2)];

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 0), size: vec3(32, 0.2, 24), kind: 'floor' },
  { id: 'roadFloorE', pos: vec3(23, -0.1, -8), size: vec3(14, 0.2, 22), kind: 'floor' }, // offene Seitenstraße Ost (A60)
  // Außenwände
  ...withOpenings(wall(-16, -12, 16, -12), glass(-15, -10.4), entrance(-10.4, -8.6), glass(-8.6, -4)),
  doorstep(wall(-16, -12, 16, -12), -10.4, -8.6, -0.45),
  wall(-16, 12, 16, 12),
  ...withOpenings(wall(-16, -12, -16, 12), glass(-10, 2)),
  wall(16, -12, 16, -10), // Hintertür z = −10 … −8,5
  ...withOpenings(wall(16, -8.5, 16, 12), glass(-2, 5), entrance(5, 6.4, 'sideDoor'), glass(6.4, 8)),
  doorstep(wall(16, -8.5, 16, 12), 5, 6.4, 0.45),
  // Unsichtbare Straßenränder (>= 6 m rund um den Fluchtwagen) + unzugängliche Ecke Ost-Nord
  { ...wall(16, -19, 16, -12), id: 'roadBoundarySW', look: 'open', opaque: false } as Block,
  { ...wall(16, -19, 30, -19), id: 'roadBoundaryS', look: 'open', opaque: false } as Block,
  { ...wall(30, -19, 30, 3), id: 'roadBoundaryE', look: 'open', opaque: false } as Block,
  { ...wall(16, 3, 30, 3), id: 'roadBoundaryN', look: 'open', opaque: false } as Block,
  { id: 'roadVoidS', pos: vec3(-0.1, 1.6, -15.6), size: vec3(31.8, 3.2, 6.8), kind: 'wall', look: 'open', opaque: false },
  { id: 'roadVoidNE', pos: vec3(23.1, 1.6, 7.6), size: vec3(13.8, 3.2, 8.8), kind: 'wall', look: 'open', opaque: false },
  // Technik / Büro (x = 4): Techniktür z = −6 … −4,5, Bürodurchgang z = 2,5 … 4 (offen)
  wall(4, -12, 4, -6),
  wall(4, -4.5, 4, 2.5),
  wall(4, 4, 4, 12),
  wall(4, -4, 16, -4), // Technik | Büro
  // Lager/Tresor (x −16 … −6, z 4 … 12), Tresortür x = −11 … −9
  wall(-16, 4, -11, 4),
  wall(-9, 4, -6, 4),
  wall(-6, 4, -6, 12),
  // Türen
  { id: 'backDoor', pos: vec3(16, H / 2, -9.25), size: vec3(0.15, H, 1.5), kind: 'door' },
  { id: 'techDoor', pos: vec3(4, H / 2, -5.25), size: vec3(0.15, H, 1.5), kind: 'door' },
  { id: 'vaultDoor', pos: vec3(-10, H / 2, 4), size: vec3(2, H, 0.5), kind: 'vaultDoor' },
  // Vitrinen-Sockel
  ...CASES.map((c): Block => ({ pos: vec3(c.x, 0.5, c.z), size: vec3(1, 1, 1), kind: 'prop' })),
  // Verkaufstresen (Deckung) und Säulen
  { pos: vec3(-1, 0.55, -10.6), size: vec3(4, 1.1, 0.8), kind: 'prop' },
  { pos: vec3(-9, H / 2, -5), size: vec3(0.7, H, 0.7), kind: 'prop' },
  // Auktionssaal: Podest mit Ausstellungsstück
  { pos: vec3(-1, 0.4, 10.5), size: vec3(3, 0.8, 1.5), kind: 'prop' },
  // Büro: Schreibtisch, Monitorpult
  { pos: vec3(10, 0.4, 6), size: vec3(2, 0.8, 1), kind: 'prop' },
  { pos: vec3(13.5, 0.4, 11), size: vec3(4, 0.8, 1), kind: 'prop' },
  // Technik: Schaltschränke
  { pos: vec3(8, 1, -11.4), size: vec3(3, 2, 0.8), kind: 'prop' },
  // Lager: Regale, Tresor
  { pos: vec3(-15.3, 1, 8), size: vec3(1, 2, 6), kind: 'prop' },
  { pos: vec3(-8, 0.6, 11.3), size: vec3(1.4, 1.2, 1), kind: 'prop' },
  // Fluchtwagen längs am Bordstein Ost (Heckklappe bei z = -8.7 am Fluchtpunkt 21/-9.5)
  { id: 'getawayVan', pos: vec3(21.2, 1.1, -6.5), size: vec3(2.1, 2.2, 4.4), kind: 'prop' },
];

export const KRONBERG_MISSION: MissionDefinition = {
  id: 'm03-kronberg',
  name: 'Haus Kronberg',
  playerStart: vec3(18, 1, -12.5),
  objectives: [
    { id: 'jewels', label: 'Schmuck aus den Vitrinen sichern' },
    { id: 'lot', label: 'Auktionsstück „Blaue Stunde“ sichern' },
    { id: 'sensors', label: 'Drucksensoren überbrücken (Technikraum)', optional: true },
    { id: 'cams', label: 'Kameras im Büro abschalten', optional: true },
    { id: 'safe', label: 'Lagertresor aufbohren', optional: true },
  ],
  blocks,
  interactables: [
    {
      id: 'backDoor', label: 'Hintertür knacken (Dietrich)', pos: vec3(16, 1.2, -9.25), radius: 2.2, holdTime: 0.4,
      effect: { open: 'backDoor', lockpick: { pins: 2 } },
    },
    {
      id: 'techDoor', label: 'Techniktür öffnen', pos: vec3(4, 1.2, -5.25), radius: 2, holdTime: 1,
      effect: { open: 'techDoor' },
    },
    {
      id: 'powerBox', label: 'Hauptschalter umlegen', pos: vec3(15.75, 1.3, -6.5), radius: 2, holdTime: 1.5, noiseRadius: 2,
      effect: { cutPower: true },
    },
    {
      id: 'bypass', label: 'Drucksensoren überbrücken', pos: vec3(8, 1.3, -10.9), radius: 2, holdTime: 4, requires: 'keycard',
      effect: { disableSensors: 'vitrinen', completes: 'sensors' },
    },
    {
      id: 'keycard', label: 'Schlüsselkarte nehmen', pos: vec3(10, 0.9, 6), radius: 2, holdTime: 0.4,
      altPositions: [vec3(13.5, 0.9, 10.4), vec3(-1, 1.2, -10.1)],
      effect: { give: 'keycard' },
    },
    {
      id: 'monitors', label: 'Kameras abschalten', pos: vec3(13.5, 1, 10.4), radius: 2, holdTime: 3,
      effect: { disableCameras: true, completes: 'cams' },
    },
    ...CASES.map((c, i) => ({
      id: `case${i + 1}`, label: 'Vitrine', pos: vec3(c.x, 1.15, c.z), radius: 1.9, holdTime: 1,
      effect: { glassCase: { sensors: 'vitrinen' }, loot: 15000, bagKind: 'jewelry' as const, completes: 'jewels' },
    })),
    {
      id: 'lot', label: 'Auktionsstück abnehmen', pos: vec3(-1, 1.4, 10.3), radius: 2, holdTime: 3,
      effect: { loot: 70000, bagKind: 'painting', completes: 'lot' },
    },
    {
      id: 'vaultDoor', label: 'Lagertür entriegeln', pos: vec3(-10, 1.2, 3.7), radius: 2.4, holdTime: 3, requires: 'keycard', noiseRadius: 4,
      effect: { open: 'vaultDoor' },
    },
    {
      id: 'safe', label: 'Lagertresor aufbohren', pos: vec3(-8, 1, 10.6), radius: 2, holdTime: 1.5, requires: 'drill',
      effect: { drill: { duration: 30 }, completes: 'safe', spawnLoot: [{ kind: 'gold', value: 50000 }, { kind: 'bonds', value: 20000 }] },
    },
  ],
  sensors: [{ id: 'vitrinen', label: 'Drucksensoren der Vitrinen', powered: false }],
  guards: [
    {
      id: 'Tagwache Schauraum', pos: vec3(-14, 0, -10),
      waypoints: [vec3(-14, 0, -10), vec3(2, 0, -10), vec3(2, 0, 0), vec3(-14, 0, 0)],
      altRoutes: [
        [vec3(2, 0, 0), vec3(-14, 0, 0), vec3(-14, 0, -10), vec3(2, 0, -10)], // gegenläufig
        [vec3(-11, 0, -5), vec3(-3, 0, -5), vec3(2, 0, -10), vec3(-14, 0, -10)], // zwischen den Vitrinen
      ],
    },
    {
      id: 'Tagwache Büro', pos: vec3(6, 0, -2),
      waypoints: [vec3(6, 0, -2), vec3(14, 0, -2), vec3(14, 0, 9), vec3(6, 0, 9)],
      altRoutes: [[vec3(14, 0, 9), vec3(6, 0, 9), vec3(6, 0, -2), vec3(14, 0, -2)]],
    },
  ],
  shiftChange: {
    at: 150,
    exit: vec3(-15, 0, -11),
    leaving: ['Tagwache Schauraum', 'Tagwache Büro'],
    arriving: [
      { id: 'Nachtwache Saal', pos: vec3(-15, 0, -11), waypoints: [vec3(2, 0, 0), vec3(2, 0, 9), vec3(-4, 0, 9), vec3(-4, 0, 0), vec3(-14, 0, 0)] },
      { id: 'Nachtwache Rundgang', pos: vec3(-15, 0, -11), waypoints: [vec3(-14, 0, -10), vec3(2, 0, -10), vec3(10, 0, 2), vec3(10, 0, 9), vec3(2, 0, 2)] },
    ],
  },
  cameras: [
    { id: 'Kamera Schauraum', pos: vec3(3.6, 2.8, -11.6), yaw: -Math.PI * 0.25, pitch: 0.35, sweep: 0.8, sweepSpeed: 0.45 },
    { id: 'Kamera Saal', pos: vec3(-5.6, 2.8, 11.6), yaw: Math.PI * 0.8, pitch: 0.4, sweep: 0.7, sweepSpeed: 0.5 },
  ],
  lasers: [
    // Saal-Eingang: blinkendes Gitter auf zwei Höhen
    { id: 'laserSaalTief', a: vec3(-5.85, 0.4, 5), b: vec3(3.85, 0.4, 5), onTime: 2.5, offTime: 1.5 },
    { id: 'laserSaalHoch', a: vec3(-5.85, 1.5, 5), b: vec3(3.85, 1.5, 5), onTime: 2.5, offTime: 1.5 },
  ],
  lightZones: [
    { pos: vec3(-6, 1.5, -5), size: vec3(16, 4, 10), level: 0.75 }, // Schauraum (Vitrinenbeleuchtung)
    { pos: vec3(-1, 1.5, 8), size: vec3(10, 4, 8), level: 0.9 }, // Auktionssaal (Spot auf dem Exponat)
    { pos: vec3(10, 1.5, 4), size: vec3(12, 4, 16), level: 0.4 }, // Büro
    { pos: vec3(10, 1.5, -8), size: vec3(12, 4, 8), level: 0.15 }, // Technik
    { pos: vec3(-11, 1.5, 8), size: vec3(10, 4, 8), level: 0.3 }, // Lager
  ],
  ambientLight: 0.1,
  emergencyLight: 0.08,
  loadout: ['glasscutter', 'drill', 'zipties'],
  maxPagers: 2,
  police: { entries: [vec3(-9.5, 0, -10.8), vec3(14.8, 0, 5.7)], arrival: 25, ways: [{ from: vec3(-9.5, 0, -20.5), door: 'mainDoor' }, { from: vec3(24, 0, 5.7), door: 'sideDoor' }] },
  extraction: { pos: vec3(21, 0, -9.5), radius: 2, loudDelay: 30 },
};
