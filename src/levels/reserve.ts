import { withAnnex } from '../core/annex';
import { glass, withOpenings, doorstep, entrance } from '../core/facade';
import type { Block, MissionDefinition } from '../core/mission';
import { vec3 } from '../core/math';
import { NORD_DOOR, RESERVE_DOWN, RESERVE_KELLER, RESERVE_OBEN, RESERVE_TREPPE, RESERVE_UP } from './annex/reserveEtagen';

/**
 * Mission 10 „Die Bundesreserve“ – Finale, Greybox. Kombiniert die Mechaniken der Kampagne:
 * Einschleusen (Inspektoren-Uniform, Social Stealth), Hack am Server für den Tresorcode,
 * dreischichtiger Haupttresor (1. Code-Tür, 2. Thermit, 3. Zeitschloss nach Lüftungsspülung),
 * drei wählbare Fluchtwege (Lieferzone/Fluchtwagen, Kanalisation, Helikopter vom Dach).
 * Vertrag: docs/vertrag_m5.md (Abschnitt 4)
 *
 *   z=16 ┌───────────────┬──────────────┬─────┬────────────────┐
 *        │ Inspektions-  │  Serverraum  │     │ Dachtreppe  ◎H │
 *        │ büro  ◎Kanal  ├──────────────┤     [────────────────┤ z=6
 *   z=0  ├────[ ]────────┤   Verwaltungsgang  ▓1 Vorraum ▓2 │3│ Gold
 *        │ Besucherhalle [                    ├────────────────┤ z=-6
 *        │ (Start)  ◎Lief├──────────────┤     [ Zentrale       │
 *   z=-16└───────────────┴ Technikraum  ┴─────┴────────────────┘
 *      x=-24          x=-8            x=4   x=10  x=16 x=20  x=24
 */

const H = 4.5;
const T = 0.3;

function wall(x1: number, z1: number, x2: number, z2: number): Block {
  return {
    pos: vec3((x1 + x2) / 2, H / 2, (z1 + z2) / 2),
    size: vec3(Math.max(Math.abs(x2 - x1), T), H, Math.max(Math.abs(z2 - z1), T)),
    kind: 'wall',
  };
}

function door(id: string, x: number, z: number, alongZ: number, alongX = 0.15): Block {
  return { id, pos: vec3(x, H / 2, z), size: vec3(alongX, H, alongZ), kind: 'door' };
}

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 0), size: vec3(48, 0.2, 32), kind: 'floor' },
  // Offene Straßenanbindung Südwest an der Lieferzone (A60)
  { id: 'roadFloorS', pos: vec3(-24.5, -0.1, -21.5), size: vec3(15, 0.2, 11), kind: 'floor' },
  { id: 'roadFloorW', pos: vec3(-28, -0.1, -13.5), size: vec3(8, 0.2, 5), kind: 'floor' },
  // Außenwände (Südwestecke x < -17 / z < -11 offen zur Straße)
  ...withOpenings(wall(-17, -16, 24, -16), glass(-17, -14), entrance(-14, -12), glass(-12, -9)),
  doorstep(wall(-17, -16, 24, -16), -14, -12, -0.45),
  wall(-24, 16, 6.2, 16),
  wall(7.8, 16, 24, 16),
  door('nordDoor', 7, 16, 0.15, 1.6),
  ...withOpenings(wall(-24, -11, -24, 16), glass(-10.5, -1.5), glass(2, 14)),
  ...withOpenings(wall(24, -16, 24, 16), glass(7, 11), entrance(11, 12.4, 'sideDoor'), glass(12.4, 15)),
  doorstep(wall(24, -16, 24, 16), 11, 12.4, 0.45),
  // Unsichtbare Straßenränder (>= 6 m um Fluchtwagen)
  { ...wall(-32, -11, -24, -11), id: 'roadBoundaryNW', look: 'open', opaque: false },
  { ...wall(-32, -27, -32, -11), id: 'roadBoundaryW', look: 'open', opaque: false },
  { ...wall(-32, -27, -17, -27), id: 'roadBoundaryS', look: 'open', opaque: false },
  { ...wall(-17, -27, -17, -16), id: 'roadBoundarySE', look: 'open', opaque: false },
  { id: 'getawayVan', pos: vec3(-21.8, 1.1, -17.6), size: vec3(2.1, 2.2, 4.4), kind: 'prop' },
  // Besucherhalle | Inspektionsbüro (z = 0), Durchgang x −14 … −12,5
  wall(-24, 0, -14, 0),
  wall(-12.5, 0, -8, 0),
  // Westflügel | Verwaltung (x = −8), Personaleingang z −6 … −4,5
  wall(-8, -16, -8, -6),
  wall(-8, -4.5, -8, 16),
  // Serverraum (z = 6, x = 4), Tür x −2 … −0,5
  wall(-8, 6, -2, 6),
  wall(-0.5, 6, 4, 6),
  wall(4, 6, 4, 16),
  // Technikraum (z = −6, x = 4), Tür x −2 … −0,5
  wall(-8, -6, -2, -6),
  wall(-0.5, -6, 4, -6),
  wall(4, -16, 4, -6),
  // Tresortrakt (x = 10): Zentrale (Tür z −10 … −8,5), Code-Tür z −1 … 1, Dachtreppe z 10 … 11,5
  wall(10, -16, 10, -10),
  wall(10, -8.5, 10, -1),
  wall(10, 1, 10, 10),
  wall(10, 11.5, 10, 16),
  { ...door('codeDoor', 10, 0, 2), vault: true },
  door('roofDoor', 10, 10.75, 1.5),
  wall(10, -6, 24, -6),
  wall(10, 6, 24, 6),
  // Schicht 2: Stahlbetontür (x = 16)
  wall(16, -6, 16, -1.5),
  wall(16, 1.5, 16, 6),
  { ...door('thermiteDoor', 16, 0, 3, 0.5), vault: true },
  // Schicht 3: Tresorgitter (x = 20)
  door('vaultGate', 20, 0, 12, 0.2),
  // Einrichtung: Infotheke, Bänke, Schreibtisch, Server, Lüftungsanlage, Leitpult, Goldregal
  { pos: vec3(-16, 0.55, -10), size: vec3(4, 1.1, 1.2), kind: 'prop' },
  { pos: vec3(-20, 0.25, -4), size: vec3(3, 0.5, 0.8), kind: 'prop' },
  { pos: vec3(-18, 0.4, 13), size: vec3(3, 0.8, 1.2), kind: 'prop' },
  { pos: vec3(-4, 1, 15.2), size: vec3(6, 2, 1), kind: 'prop' },
  { pos: vec3(-4, 1.25, -15), size: vec3(5, 2.5, 1.6), kind: 'prop' },
  { pos: vec3(17, 0.5, -15.2), size: vec3(6, 1, 1), kind: 'prop' },
  { pos: vec3(23.3, 1, 0), size: vec3(0.8, 2, 10), kind: 'prop' },
];

export const RESERVE_MISSION: MissionDefinition = withAnnex({
  id: 'm10-reserve',
  name: 'Die Bundesreserve',
  playerStart: vec3(-21, 1, -13),
  finale: true,
  objectives: [
    { id: 'code', label: 'Tresorcode vom Server stehlen' },
    { id: 'gold', label: 'Goldreserve sichern' },
    { id: 'uniform', label: 'Inspektoren-Uniform besorgen', optional: true },
    { id: 'bonds', label: 'Staatsanleihen aus dem Vorraum sichern', optional: true },
    { id: 'route', label: 'Alternativen Fluchtweg öffnen (Kanal oder Dach)', optional: true },
  ],
  blocks,
  storeys: [RESERVE_DOWN, 0, RESERVE_UP],
  interactables: [
    {
      id: 'uniform', label: 'Inspektoren-Uniform anziehen', pos: vec3(-18, 1, 12.6), radius: 2, holdTime: 2,
      effect: { give: 'uniform', completes: 'uniform' },
    },
    {
      id: 'server', label: 'Tresorcode aus dem Server ziehen', pos: vec3(-4, 1.3, 14.5), radius: 2, holdTime: 1,
      altPositions: [vec3(1.5, 1.3, 14.5)],
      effect: { hack: { nodes: 5 }, give: 'vaultcode', completes: 'code' },
    },
    {
      id: 'airflow', label: 'Tresorlüftung auf Spülung stellen', pos: vec3(-4, 1.3, -14.1), radius: 2, holdTime: 4,
      effect: { give: 'airflow' },
    },
    {
      id: 'monitors', label: 'Kameras abschalten', pos: vec3(17, 1.1, -14.6), radius: 2, holdTime: 3,
      effect: { disableCameras: true },
    },
    {
      id: 'codeDoor', label: 'Tresorcode eingeben', pos: vec3(9.6, 1.2, 1.4), radius: 2, holdTime: 2, requires: 'vaultcode',
      effect: { open: 'codeDoor' },
    },
    {
      id: 'thermiteDoor', label: 'Thermit-Ladung anbringen', pos: vec3(15.6, 1.2, 0), radius: 2.2, holdTime: 3, requires: 'thermite',
      effect: { thermite: { duration: 30 } , open: 'thermiteDoor' },
    },
    {
      id: 'vaultGate', label: 'Zeitschloss am Gitter starten (Lüftung gespült)', pos: vec3(19.6, 1.2, 0), radius: 2.2, holdTime: 3,
      requires: 'airflow', effect: { timelock: { duration: 25 }, open: 'vaultGate' },
    },
    { id: 'gold1', label: 'Goldbarren einpacken', pos: vec3(22.6, 1, -3.5), radius: 2, holdTime: 2, effect: { loot: 150000, bagKind: 'gold', completes: 'gold' } },
    { id: 'gold2', label: 'Goldbarren einpacken', pos: vec3(22.6, 1, 0), radius: 2, holdTime: 2, effect: { loot: 150000, bagKind: 'gold', completes: 'gold' } },
    { id: 'gold3', label: 'Goldbarren einpacken', pos: vec3(22.6, 1, 3.5), radius: 2, holdTime: 2, effect: { loot: 150000, bagKind: 'gold', completes: 'gold' } },
    { id: 'bonds', label: 'Staatsanleihen einpacken', pos: vec3(13, 1, -5.4), radius: 2, holdTime: 2, effect: { loot: 80000, bagKind: 'bonds', completes: 'bonds' } },
    {
      id: 'sewer', label: 'Kanaldeckel aufhebeln', pos: vec3(-21, 0.3, 6), radius: 2, holdTime: 8, noiseRadius: 6,
      effect: { unlockRoute: 'sewer', completes: 'route' },
    },
    {
      id: 'roofDoor', label: 'Dachtreppe knacken (Dietrich)', pos: vec3(10, 1.2, 10.75), radius: 2.2, holdTime: 0.4,
      effect: { open: 'roofDoor', lockpick: { pins: 5 } },
    },
    {
      id: 'roofHatch', label: 'Dachluke öffnen, Helikopter rufen', pos: vec3(22, 1.5, 14.6), radius: 2, holdTime: 4,
      effect: { unlockRoute: 'roof', completes: 'route' },
    },
  ],
  escapeRoutes: [
    { id: 'sewer', label: 'Kanalisation', pos: vec3(-21, 0, 6), radius: 1.5 },
    { id: 'roof', label: 'Helikopter vom Dach', pos: vec3(20, 0, 12), radius: 1.8 },
  ],
  socialZones: [
    { pos: vec3(-16, 0, -8), size: vec3(16, 4, 16), access: 'public' }, // Besucherhalle
    { pos: vec3(1, 0, 0), size: vec3(18, 4, 12), access: 'staff' }, // Verwaltungsgang
  ],
  guards: [
    {
      id: 'Hallenwache', pos: vec3(-10, 0, -2),
      waypoints: [vec3(-10, 0, -2), vec3(-10, 0, -14), vec3(-14, 0, -14), vec3(-14, 0, -2)],
    },
    {
      id: 'Gangwache', pos: vec3(-6, 0, -4),
      waypoints: [vec3(-6, 0, -4), vec3(8, 0, -4), vec3(8, 0, 4), vec3(-6, 0, 4)],
      altRoutes: [[vec3(8, 0, 4), vec3(-6, 0, 4), vec3(-6, 0, -4), vec3(8, 0, -4)]],
    },
    {
      id: 'Wache Zentrale', pos: vec3(12, 0, -14),
      waypoints: [vec3(12, 0, -14), vec3(22, 0, -12), vec3(22, 0, -8), vec3(12, 0, -8)],
    },
  ],
  civilians: [
    { id: 'Besucher', pos: vec3(-18, 0, -7), waypoints: [vec3(-20, 0, -7), vec3(-11, 0, -7)] },
    { id: 'Sachbearbeiterin', pos: vec3(0, 0, 2), waypoints: [vec3(-4, 0, 2), vec3(6, 0, 2)] },
  ],
  alarmButtons: [vec3(-16, 0, -9.3), vec3(17, 0, -14.6)],
  cameras: [
    { id: 'Kamera Gang', pos: vec3(9.6, 4, -5.6), yaw: -Math.PI * 0.25, pitch: 0.45, sweep: 0.8, sweepSpeed: 0.3 },
    { id: 'Kamera Vorraum', pos: vec3(15.6, 4, 5.6), yaw: -Math.PI * 0.75, pitch: 0.5, sweep: 0.6, sweepSpeed: 0.35 },
  ],
  lightZones: [
    { pos: vec3(-16, 1.5, -8), size: vec3(16, 4, 16), level: 0.75 },
    { pos: vec3(-16, 1.5, 8), size: vec3(16, 4, 16), level: 0.3 },
    { pos: vec3(1, 1.5, 0), size: vec3(18, 4, 12), level: 0.65 },
    { pos: vec3(-2, 1.5, 11), size: vec3(12, 4, 10), level: 0.35 },
    { pos: vec3(-2, 1.5, -11), size: vec3(12, 4, 10), level: 0.3 },
    { pos: vec3(17, 1.5, 0), size: vec3(14, 4, 12), level: 0.45 },
    { pos: vec3(17, 1.5, -11), size: vec3(14, 4, 10), level: 0.55 },
    { pos: vec3(17, 1.5, 11), size: vec3(14, 4, 10), level: 0.25 },
  ],
  ambientLight: 0.1,
  emergencyLight: 0.08,
  loadout: ['thermite', 'zipties', 'silencer', 'armor'],
  maxPagers: 3,
  police: { entries: [vec3(-13, 0, -14.8), vec3(22.7, 0, 11.7)], arrival: 25, ways: [{ from: vec3(-13, 0, -24.5), door: 'mainDoor' }, { from: vec3(32, 0, 11.7), door: 'sideDoor' }] },
  extraction: { pos: vec3(-21.5, 0, -14), radius: 1.8, loudDelay: 50 },
}, RESERVE_TREPPE, { interactables: [NORD_DOOR] }, RESERVE_OBEN, RESERVE_KELLER);
