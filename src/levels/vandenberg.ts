import { glass, withOpenings, doorstep, entrance } from '../core/facade';
import type { Block, MissionDefinition } from '../core/mission';
import { vec3 } from '../core/math';

/**
 * Mission 5 „Privatbank Vandenberg“ – Greybox: Direktionsetage einer Privatbank im Hochhaus.
 * Neue Mechaniken: Ausweis klonen (Kartenkloner, geduckt hinter einer Wache) oder bewusstlos abnehmen,
 * Fingerabdruck des Prokuristen für die Biometrie-Schleuse, Tresor nach Zwei-Schlüssel-Regel
 * (zwei Terminals binnen 4,8 s – nur im Sprint). Vertrag: docs/vertrag_m4.md (Abschnitt 7)
 *
 *   z=14 ┌──────────┬───────┬────┬───────┬──────────┐
 *        │ Büro     │  A  [TRESOR]  B   │ Sicher-  │
 *        │ Prokurist│   Vorraum  ─┘     │ heits-   │
 *   z=0  ├──[Tür]───┴──[Biometrie]──────┴─[Tür]────┤
 *        │                 Flur                     │
 *   z=-4 ├──────[  offen  ]───────────┬──[Tür]─────┤
 *        │ Großraumbüro               │ Lager      │
 *   z=-14└ Treppe (Start) ────────────┴─ Lastenaufzug (Flucht)
 *       x=-18                         x=6         x=18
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

function desk(x: number, z: number): Block {
  return { pos: vec3(x, 0.4, z), size: vec3(1.6, 0.8, 0.8), kind: 'prop' };
}

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 0), size: vec3(36, 0.2, 28), kind: 'floor' },
  // Offene Straßenanbindung / Zufahrt vor dem Lastenaufzug Südost (A60: x > 6 offen nach Süd, z < -9 offen nach Ost)
  { id: 'roadFloorS', pos: vec3(19, -0.1, -19.5), size: vec3(26, 0.2, 11), kind: 'floor' },
  { id: 'roadFloorE', pos: vec3(25, -0.1, -9), size: vec3(14, 0.2, 10), kind: 'floor' },
  // Außenwände
  ...withOpenings(wall(-18, -14, 6, -14), glass(-17, -7), entrance(-7, -5), glass(-5, 5)),
  doorstep(wall(-18, -14, 6, -14), -7, -5, -0.45),
  wall(-18, 14, 18, 14),
  ...withOpenings(wall(-18, -14, -18, 14), glass(-13, -5), glass(1, 4), entrance(4, 5.4, 'sideDoor'), glass(5.4, 13)),
  doorstep(wall(-18, -14, -18, 14), 4, 5.4, -0.45),
  wall(18, -9, 18, 14),
  // Unsichtbare Straßenränder (>= 6 m um Fluchtwagen)
  { ...wall(6, -25, 6, -14), id: 'roadBoundaryW', look: 'open', opaque: false },
  { ...wall(6, -25, 32, -25), id: 'roadBoundaryS', look: 'open', opaque: false },
  { ...wall(32, -25, 32, -4), id: 'roadBoundaryE', look: 'open', opaque: false },
  { ...wall(18, -4, 32, -4), id: 'roadBoundaryNE', look: 'open', opaque: false },
  { id: 'getawayVan', pos: vec3(16.0, 1.1, -15.4), size: vec3(2.1, 2.2, 4.4), kind: 'prop' },
  // z = −4: Großraumbüro offen (x −6 … −2), Lagertür x 10 … 11,5; Trennwand Lager x = 6
  wall(-18, -4, -6, -4),
  wall(-2, -4, 10, -4),
  wall(11.5, -4, 18, -4),
  wall(6, -14, 6, -4),
  { id: 'storeDoor', pos: vec3(10.75, H / 2, -4), size: vec3(1.5, H, 0.15), kind: 'door' },
  // z = 0: Bürodurchgang (offen, der Prokurist pendelt) x −12 … −10,5, Biometrie x −1 … 1, Sicherheitstür x 12 … 13,5
  wall(-18, 0, -12, 0),
  wall(-10.5, 0, -1, 0),
  wall(1, 0, 12, 0),
  wall(13.5, 0, 18, 0),
  { id: 'bioDoor', pos: vec3(0, H / 2, 0), size: vec3(2, H, 0.2), kind: 'door' },
  { id: 'secDoor', pos: vec3(12.75, H / 2, 0), size: vec3(1.5, H, 0.15), kind: 'door' },
  // Nordräume
  wall(-8, 0, -8, 14),
  wall(8, 0, 8, 14),
  // Tresorraum x −4 … 4, z 8 … 14, Tresortür bei x 0
  wall(-4, 8, -4, 14),
  wall(4, 8, 4, 14),
  wall(-4, 8, -1, 8),
  wall(1, 8, 4, 8),
  { id: 'vaultDoor', pos: vec3(0, H / 2, 8), size: vec3(2, H, 0.5), kind: 'vaultDoor' },
  // Möbel
  desk(-14, -10), desk(-10, -10), desk(-14, -7), desk(-10, -7), desk(-4, -10), desk(0, -10),
  { pos: vec3(-14, 0.4, 9), size: vec3(2.4, 0.8, 1.2), kind: 'prop' }, // Schreibtisch Prokurist
  { pos: vec3(14, 0.4, 12.6), size: vec3(4, 0.8, 1), kind: 'prop' }, // Monitorpult
  { pos: vec3(-3.4, 1, 11), size: vec3(0.8, 2, 4), kind: 'prop' }, // Schließfächer
  { pos: vec3(12, 1, -13.4), size: vec3(4, 2, 0.8), kind: 'prop' }, // Lagerregal
];

export const VANDENBERG_MISSION: MissionDefinition = {
  id: 'm05-vandenberg',
  name: 'Privatbank Vandenberg',
  playerStart: vec3(-16, 1, -12.5),
  objectives: [
    { id: 'vault', label: 'Tresor mit beiden Schlüsseln öffnen' },
    { id: 'gold', label: 'Goldreserve sichern' },
    { id: 'cams', label: 'Kameras in der Sicherheitszentrale abschalten', optional: true },
    { id: 'boxes', label: 'Schließfächer aufbohren', optional: true },
  ],
  blocks,
  interactables: [
    {
      id: 'storeDoor', label: 'Lagertür knacken (Dietrich)', pos: vec3(10.75, 1.2, -4), radius: 2.2, holdTime: 0.4,
      effect: { open: 'storeDoor', lockpick: { pins: 3 } },
    },
    {
      id: 'secDoor', label: 'Sicherheitszentrale (Ausweis)', pos: vec3(12.75, 1.2, 0), radius: 2, holdTime: 1, requires: 'badge',
      effect: { open: 'secDoor' },
    },
    {
      id: 'bioDoor', label: 'Biometrie-Scanner (Fingerabdruck)', pos: vec3(1.4, 1.3, -0.3), radius: 2, holdTime: 1.5, requires: 'fingerprint',
      effect: { open: 'bioDoor' },
    },
    {
      id: 'keyA', label: 'Tresorschlüssel A drehen (Ausweis)', pos: vec3(-7.6, 1.2, 4), radius: 2, holdTime: 1, requires: 'badge',
      effect: { dualKey: { group: 'tresor', window: 4.8 }, open: 'vaultDoor', completes: 'vault' },
    },
    {
      id: 'keyB', label: 'Tresorschlüssel B drehen (Ausweis)', pos: vec3(7.6, 1.2, 4), radius: 2, holdTime: 1, requires: 'badge',
      effect: { dualKey: { group: 'tresor', window: 4.8 }, open: 'vaultDoor', completes: 'vault' },
    },
    {
      id: 'monitors', label: 'Kameras abschalten', pos: vec3(14, 1, 12), radius: 2, holdTime: 3,
      effect: { disableCameras: true, completes: 'cams' },
    },
    {
      id: 'gold', label: 'Goldreserve einpacken', pos: vec3(2.5, 1, 12.5), radius: 2, holdTime: 3,
      effect: { loot: 120000, bagKind: 'gold', completes: 'gold' },
    },
    {
      id: 'cash', label: 'Bargeld einpacken', pos: vec3(2.5, 1, 9.5), radius: 2, holdTime: 2,
      effect: { loot: 40000, bagKind: 'cash' },
    },
    {
      id: 'boxes', label: 'Schließfächer aufbohren', pos: vec3(-2.8, 1, 11), radius: 2, holdTime: 1.5, requires: 'drill',
      effect: { drill: { duration: 30 }, completes: 'boxes', spawnLoot: [{ kind: 'jewelry', value: 40000 }, { kind: 'bonds', value: 30000 }] },
    },
  ],
  guards: [
    {
      id: 'Prokurist', pos: vec3(-13, 0, 6),
      waypoints: [vec3(-13, 0, 6), vec3(-11, 0, -2), vec3(-4, 0, -2), vec3(-11, 0, -2)],
      badge: 'badge', fingerprint: 'fingerprint',
    },
    {
      id: 'Wache Flur', pos: vec3(14, 0, -2),
      waypoints: [vec3(14, 0, -2), vec3(-14, 0, -2)],
      altRoutes: [[vec3(-14, 0, -2), vec3(14, 0, -2)]],
      badge: 'badge',
    },
    {
      id: 'Wache Vorraum', pos: vec3(-5, 0, 5),
      waypoints: [vec3(-5, 0, 5), vec3(5, 0, 5), vec3(5, 0, 2), vec3(-5, 0, 2)],
    },
  ],
  civilians: [
    { id: 'Operator', pos: vec3(14, 0, 11.4), yaw: 0 },
    { id: 'Reinigungskraft', pos: vec3(-12, 0, -12), waypoints: [vec3(-12, 0, -12), vec3(2, 0, -12), vec3(2, 0, -6), vec3(-12, 0, -6)] },
  ],
  alarmButtons: [vec3(15.5, 0, 12.4), vec3(-15, 0, 9.8)],
  cameras: [
    { id: 'Kamera Flur', pos: vec3(17.6, 2.8, -2), yaw: -Math.PI / 2, pitch: 0.25, sweep: 0.6, sweepSpeed: 0.5 },
    { id: 'Kamera Vorraum', pos: vec3(0, 2.8, 7.6), yaw: Math.PI, pitch: 0.4, sweep: 1.6, sweepSpeed: 0.4 },
  ],
  lightZones: [
    { pos: vec3(0, 1.5, -2), size: vec3(36, 4, 4), level: 0.7 }, // Flur
    { pos: vec3(0, 1.5, 4), size: vec3(16, 4, 8), level: 0.8 }, // Vorraum
    { pos: vec3(0, 1.5, 11), size: vec3(8, 4, 6), level: 0.9 }, // Tresor
    { pos: vec3(13, 1.5, 7), size: vec3(10, 4, 14), level: 0.5 }, // Sicherheitszentrale
    { pos: vec3(-13, 1.5, 7), size: vec3(10, 4, 14), level: 0.35 }, // Büro Prokurist
  ],
  ambientLight: 0.1,
  emergencyLight: 0.08,
  loadout: ['cloner', 'drill', 'zipties'],
  // Drei Wachen, jede sperrt einen Pflichtschritt (Ausweis/Abdruck, Flur zur Zentrale, Tresorschlüssel) – C53
  maxPagers: 3,
  police: { entries: [vec3(-6, 0, -12.8), vec3(-16.8, 0, 4.7)], arrival: 25, ways: [{ from: vec3(-6, 0, -22.5), door: 'mainDoor' }, { from: vec3(-26.5, 0, 4.7), door: 'sideDoor' }] },
  extraction: { pos: vec3(16, 0, -11.5), radius: 1.8, loudDelay: 30 },
};
