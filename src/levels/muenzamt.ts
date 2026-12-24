import { withAnnex } from '../core/annex';
import { glass, withOpenings, doorstep, entrance } from '../core/facade';
import type { Block, MissionDefinition } from '../core/mission';
import { vec3 } from '../core/math';
import { DRUCKEREI } from './annex/druckerei';
import { MUENZ_DOWN, MUENZ_KELLER, MUENZ_OBEN, MUENZ_TREPPE, MUENZ_UP, TREPPEN_DOOR } from './annex/muenzEtagen';

/**
 * Mission 9 „Münzamt Nord“ – Greybox: Zentralbank-Prägestätte in der Nachtschicht.
 * Neue Mechaniken: Thermit-Ladung für die Stahlbeton-Tresortür (Verbrauchsgut), Lärmzone der laufenden
 * Prägepressen (dämpft Werkzeug- und Schrittgeräusche), Einschleusen als Arbeiter (Kittel aus der Umkleide).
 * Flucht über den U-Bahn-Wartungsschacht im Plattenlager (Schlüsselkarte).
 * Vertrag: docs/vertrag_m5.md (Abschnitt 3)
 *
 *   z=14 ┌─────────────────────────────────────┬──────────┐
 *        │ Plattenlager  (Schacht ◎)           │          │
 *   z=6  ├──────────────[K]────────────────────┤  Tresor  │
 *        │Umkleide│   Prägehalle (Pressen,     ▓ (Thermit)│
 *        │  (Start)   Lärmzone, Arbeiter)      ├──────────┤ z=-4
 *        │        │                            [ Leitstand│
 *   z=-14└────────┴────────────────────────────┴──────────┘
 *      x=-20    x=-12                        x=8        x=20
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

function press(x: number, z: number): Block {
  return { pos: vec3(x, 1.25, z), size: vec3(2.2, 2.5, 1.8), kind: 'prop' };
}

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 28), kind: 'floor' },
  // Offene Straßenanbindung Nordwest am Plattenlager (A60: x < -13 offen nach Nord, z > 6 offen nach West)
  { id: 'roadFloorW', pos: vec3(-26, -0.1, 13.5), size: vec3(12, 0.2, 17), kind: 'floor' },
  { id: 'roadFloorN', pos: vec3(-16.5, -0.1, 18), size: vec3(7, 0.2, 8), kind: 'floor' },
  // Außenwände
  ...withOpenings(wall(-20, -14, 20, -14), glass(-10, -3), entrance(-3, -1), glass(-1, 6)),
  doorstep(wall(-20, -14, 20, -14), -3, -1, -0.45),
  wall(-13, 14, -8.8, 14), wall(-7.2, 14, 20, 14),
  { id: 'treppenDoor', pos: vec3(-8, H / 2, 14), size: vec3(1.6, H, 0.15), kind: 'door', surface: 'security' },
  ...withOpenings(wall(-20, -14, -20, 6), glass(-4, 5)),
  wall(20, -14, 20, -9),
  wall(20, -7.5, 20, 14),
  { id: 'druckDoor', pos: vec3(20, H / 2, -8.25), size: vec3(0.15, H, 1.5), kind: 'door', surface: 'security' },
  // Unsichtbare Straßenränder (>= 6 m um Fluchtwagen)
  { ...wall(-32, 5, -20, 5), id: 'roadBoundarySW', look: 'open', opaque: false },
  { ...wall(-32, 5, -32, 22), id: 'roadBoundaryW', look: 'open', opaque: false },
  { ...wall(-32, 22, -13, 22), id: 'roadBoundaryN', look: 'open', opaque: false },
  { ...wall(-13, 14, -13, 22), id: 'roadBoundaryNE', look: 'open', opaque: false },
  { id: 'getawayVan', pos: vec3(-21.2, 1.1, 10.0), size: vec3(4.4, 2.2, 2.1), kind: 'prop' },
  // Umkleide | Halle (x = −12), Durchgang z −8 … −6,5
  wall(-12, -14, -12, -8),
  wall(-12, -6.5, -12, 6),
  // Plattenlager (z = 6), Tür x −6 … −4
  wall(-20, 6, -6, 6),
  wall(-4, 6, 8, 6),
  { id: 'plateDoor', pos: vec3(-5, H / 2, 6), size: vec3(2, H, 0.15), kind: 'door', surface: 'security' },
  // Halle | Leitstand / Tresor (x = 8)
  wall(8, -14, 8, -9),
  wall(8, -7.5, 8, 1),
  wall(8, 4, 8, 14),
  { id: 'ctrlDoor', pos: vec3(8, H / 2, -8.25), size: vec3(0.15, H, 1.5), kind: 'door', surface: 'security' },
  { id: 'vaultDoor', pos: vec3(8, H / 2, 2.5), size: vec3(0.5, H, 3), kind: 'door', vault: true },
  // Leitstand | Tresor (z = −4)
  wall(8, -4, 20, -4),
  // Prägepressen in der Halle (Deckung)
  press(-8, -10), press(-3, -10), press(-8, -1), press(-3, -1),
  // Förderband zwischen den Pressen
  { pos: vec3(-5.5, 0.45, -5.5), size: vec3(9, 0.9, 1), kind: 'prop' },
  // Umkleide: Spindreihe, Pausentisch
  { pos: vec3(-19.4, 1, -9), size: vec3(0.8, 2, 6), kind: 'prop' },
  { pos: vec3(-16, 0.4, 2), size: vec3(2.4, 0.8, 1.2), kind: 'prop' },
  // Leitstand: Pult; Plattenlager: Regale; Tresor: Paletten
  { pos: vec3(14, 0.5, -13.2), size: vec3(6, 1, 1), kind: 'prop' },
  { pos: vec3(-15, 1, 13.4), size: vec3(6, 2, 0.8), kind: 'prop' },
  { pos: vec3(4, 1, 13.4), size: vec3(6, 2, 0.8), kind: 'prop' },
  { pos: vec3(16, 0.4, 11), size: vec3(4, 0.8, 1.6), kind: 'prop' },
];

export const MUENZAMT_MISSION: MissionDefinition = withAnnex({
  id: 'm09-muenzamt',
  name: 'Münzamt Nord',
  playerStart: vec3(-17, 1, -11),
  objectives: [
    { id: 'vault', label: 'Tresortür mit Thermit durchbrennen' },
    { id: 'gold', label: 'Goldbarren sichern' },
    { id: 'uniform', label: 'Arbeitskittel aus der Umkleide anziehen', optional: true },
    { id: 'plates', label: 'Druckplatten aus dem Plattenlager mitnehmen', optional: true },
    { id: 'notes', label: 'Ungeschnittene Banknoten sichern', optional: true },
  ],
  storeys: [MUENZ_DOWN, 0, MUENZ_UP],
  blocks,
  interactables: [
    {
      id: 'uniform', label: 'Arbeitskittel anziehen', pos: vec3(-18.8, 1.1, -11.5), radius: 2, holdTime: 2,
      effect: { give: 'uniform', completes: 'uniform' },
    },
    {
      id: 'keycard', label: 'Schlüsselkarte nehmen', pos: vec3(-16, 0.85, 2), radius: 2, holdTime: 0.4,
      altPositions: [vec3(14, 1.05, -12.6)],
      effect: { give: 'keycard' },
    },
    {
      id: 'ctrlDoor', label: 'Leitstand knacken (Dietrich)', pos: vec3(8, 1.2, -8.25), radius: 2.2, holdTime: 0.4,
      effect: { open: 'ctrlDoor', lockpick: { pins: 4 } },
    },
    {
      id: 'monitors', label: 'Kameras abschalten', pos: vec3(12, 1.1, -12.6), radius: 2, holdTime: 3,
      effect: { disableCameras: true },
    },
    {
      id: 'vaultDoor', label: 'Thermit-Ladung anbringen', pos: vec3(7.6, 1.2, 2.5), radius: 2.2, holdTime: 3, requires: 'thermite',
      effect: { thermite: { duration: 30 }, open: 'vaultDoor', completes: 'vault' },
    },
    {
      id: 'gold1', label: 'Goldbarren einpacken', pos: vec3(15, 1, 11), radius: 2, holdTime: 2,
      effect: { loot: 90000, bagKind: 'gold', completes: 'gold' },
    },
    {
      id: 'gold2', label: 'Goldbarren einpacken', pos: vec3(17, 1, 11), radius: 2, holdTime: 2,
      effect: { loot: 90000, bagKind: 'gold', completes: 'gold' },
    },
    {
      id: 'notes', label: 'Banknotenbögen einpacken', pos: vec3(18.5, 1, 0), radius: 2, holdTime: 2,
      effect: { loot: 60000, bagKind: 'cash', completes: 'notes' },
    },
    {
      id: 'plateDoor', label: 'Plattenlager öffnen (Schlüsselkarte)', pos: vec3(-5, 1.2, 5.6), radius: 2, holdTime: 1, requires: 'keycard',
      effect: { open: 'plateDoor' },
    },
    {
      id: 'plates', label: 'Druckplatten einpacken', pos: vec3(4, 1.1, 12.8), radius: 2, holdTime: 2.5,
      effect: { loot: 60000, bagKind: 'bonds', completes: 'plates' },
    },
  ],
  sensors: [{ id: 'pressen', label: 'Prägepressen', powered: true }],
  noiseMasks: [{ pos: vec3(-2, 0, -4), size: vec3(20.5, 4, 20), sensors: 'pressen' }],
  socialZones: [
    { pos: vec3(-16, 0, -4), size: vec3(8, 4, 20), access: 'public' }, // Umkleide
    { pos: vec3(-2, 0, -4), size: vec3(20, 4, 20), access: 'staff' }, // Prägehalle
  ],
  guards: [
    {
      id: 'Hallenaufsicht', pos: vec3(0, 0, -12),
      waypoints: [vec3(0, 0, -12), vec3(0, 0, 4), vec3(-10, 0, 4), vec3(-10, 0, -12)],
      altRoutes: [[vec3(-10, 0, 4), vec3(-10, 0, -12), vec3(0, 0, -12), vec3(0, 0, 4)]],
    },
    {
      id: 'Wache Leitstand', pos: vec3(10, 0, -6),
      waypoints: [vec3(10, 0, -6), vec3(18, 0, -6), vec3(18, 0, -11), vec3(10, 0, -11)],
    },
  ],
  civilians: [
    { id: 'Arbeiter 1', pos: vec3(-5.5, 0, -7), waypoints: [vec3(-10, 0, -7), vec3(-1, 0, -7)] },
    { id: 'Arbeiter 2', pos: vec3(-5.5, 0, -3.5), waypoints: [vec3(-1, 0, -3.5), vec3(-10, 0, -3.5)] },
  ],
  alarmButtons: [vec3(14, 0, -12.5), vec3(-11.5, 0, 3)],
  cameras: [
    { id: 'Kamera Halle', pos: vec3(7.6, 4, -13.6), yaw: -Math.PI * 0.25, pitch: 0.45, sweep: 0.8, sweepSpeed: 0.3 },
    { id: 'Kamera Plattenlager', pos: vec3(7.6, 4, 13.6), yaw: -Math.PI * 0.75, pitch: 0.5, sweep: 0.7, sweepSpeed: 0.35 },
  ],
  lightZones: [
    { pos: vec3(-2, 1.5, -4), size: vec3(20, 4, 20), level: 0.7 }, // Halle (Nachtschicht, hell)
    { pos: vec3(-16, 1.5, -4), size: vec3(8, 4, 20), level: 0.5 }, // Umkleide
    { pos: vec3(14, 1.5, -9), size: vec3(12, 4, 10), level: 0.5 }, // Leitstand
    { pos: vec3(14, 1.5, 5), size: vec3(12, 4, 18), level: 0.35 }, // Tresor
    { pos: vec3(-6, 1.5, 10), size: vec3(28, 4, 8), level: 0.25 }, // Plattenlager
  ],
  ambientLight: 0.1,
  emergencyLight: 0.08,
  loadout: ['thermite', 'zipties', 'silencer', 'armor'],
  maxPagers: 2,
  police: { entries: [vec3(-2, 0, -12.8)], arrival: 25, ways: [{ from: vec3(-2, 0, -22.5), door: 'mainDoor' }] },
  extraction: { pos: vec3(-17.5, 0, 10), radius: 1.8, loudDelay: 40 },
}, DRUCKEREI, MUENZ_TREPPE, { interactables: [TREPPEN_DOOR] }, MUENZ_OBEN, MUENZ_KELLER);
