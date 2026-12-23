import { glass, withOpenings, doorstep, entrance } from '../core/facade';
import type { Block, MissionDefinition } from '../core/mission';
import { vec3 } from '../core/math';

/**
 * Mission 6 „ColdVault“ – Greybox: unterirdischer Krypto- und Datenbunker.
 * Neue Mechaniken: Hacking-Terminals (Minispiel, 3 Fehler = Rückverfolgung/Alarm), Wärmesensor im Serverraum
 * (Notstrom, keine Sichtlinie nötig), EMP-Ladung gegen Kameras/Laser, Lasergitter im Hauptgang.
 * Vertrag: docs/vertrag_m4.md (Abschnitt 8)
 *
 *   z=12 ┌──────────┬────────────────────┬────┬────────────┐
 *        │ Eingangs-│  Serverraum (Wärme)│    │ Leitstand  │
 *        │ halle    │        ─┐ ┌─       │ Ost│ (Tresor-   │
 *   z=3  │          ├─────────┘ └────────┤ ── ┤  Terminal) │
 *   z=0  │ Start  ──┼─ Laser ─ Hauptgang ─┤ halle├────────────┤
 *   z=-3 │          ├────────[Tresor]────┤    │ Sicherheits│
 *        │ Strom    │   Wallet-Tresor     │    │ büro       │
 *   z=-12└──────────┴────────────────────┴────┴────────────┘
 *      x=-22      x=-10                x=10  x=14          x=22
 */

const H = 3.4;
const T = 0.4;

function wall(x1: number, z1: number, x2: number, z2: number): Block {
  return {
    pos: vec3((x1 + x2) / 2, H / 2, (z1 + z2) / 2),
    size: vec3(Math.max(Math.abs(x2 - x1), T), H, Math.max(Math.abs(z2 - z1), T)),
    kind: 'wall',
  };
}

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 0), size: vec3(44, 0.2, 24), kind: 'floor' },
  // Offene Straße Nordwest am Bunker-Ausgang (A60: x < -14 offen nach Nord, z > 8 offen nach West)
  { id: 'roadFloorW', pos: vec3(-27, -0.1, 15), size: vec3(10, 0.2, 14), kind: 'floor' },
  { id: 'roadFloorN', pos: vec3(-18, -0.1, 17), size: vec3(8, 0.2, 10), kind: 'floor' },
  // Außenwände
  wall(-22, -12, 22, -12),
  wall(-14, 12, 22, 12),
  ...withOpenings(wall(-22, -12, -22, 8), glass(-5, 0.6), entrance(0.6, 2.4), glass(2.4, 8)),
  doorstep(wall(-22, -12, -22, 8), 0.6, 2.4, -0.5),
  wall(22, -12, 22, 12),
  // Unsichtbare Straßenränder (>= 6 m um Fluchtwagen)
  { ...wall(-32, 8, -22, 8), id: 'roadBoundarySW', look: 'open', opaque: false },
  { ...wall(-32, 8, -32, 22), id: 'roadBoundaryW', look: 'open', opaque: false },
  { ...wall(-32, 22, -14, 22), id: 'roadBoundaryN', look: 'open', opaque: false },
  { ...wall(-14, 12, -14, 22), id: 'roadBoundaryNE', look: 'open', opaque: false },
  { id: 'getawayVan', pos: vec3(-20.2, 1.1, 13.0), size: vec3(2.1, 2.2, 4.4), kind: 'prop' },
  // Eingangshalle | Bunkerkern (Durchgang z −1,5 … 1,5)
  wall(-10, -12, -10, -1.5),
  wall(-10, 1.5, -10, 12),
  // Hauptgang z −3 … 3: Tresortür x −1 … 1 (Süden), Serverraum-Zugang x −1 … 1 (Norden, offen)
  wall(-10, -3, -1, -3),
  wall(1, -3, 10, -3),
  { id: 'vaultDoor', pos: vec3(0, H / 2, -3), size: vec3(2, H, 0.6), kind: 'vaultDoor', flip: true },
  wall(-10, 3, -1, 3),
  wall(1, 3, 10, 3),
  // Osthalle x 10 … 14 (offen zum Hauptgang z −3 … 3)
  wall(10, -12, 10, -3),
  wall(10, 3, 10, 12),
  // Sicherheitsbüro (Tür z −6 … −4,5) und Leitstand (Tür z 4,5 … 6)
  wall(14, -12, 14, -6),
  wall(14, -4.5, 14, 4.5),
  wall(14, 6, 14, 12),
  wall(14, 0, 22, 0),
  { id: 'secDoor', pos: vec3(14, H / 2, -5.25), size: vec3(0.15, H, 1.5), kind: 'door' },
  { id: 'ctrlDoor', pos: vec3(14, H / 2, 5.25), size: vec3(0.15, H, 1.5), kind: 'door' },
  // Serverschränke: nur der Mittelgang (x −2,5 … 2,5) führt zum Datenkern
  { pos: vec3(-6.25, 1.1, 7.5), size: vec3(7.5, 2.2, 1.2), kind: 'prop' },
  { pos: vec3(6.25, 1.1, 7.5), size: vec3(7.5, 2.2, 1.2), kind: 'prop' },
  { pos: vec3(0, 1, 11.3), size: vec3(2, 2, 1), kind: 'prop' }, // Datenkern
  // Tresor: Wallet-Regal, Goldreserve
  { pos: vec3(-6, 0.6, -10.8), size: vec3(4, 1.2, 1.2), kind: 'prop' },
  { pos: vec3(6, 0.5, -10.8), size: vec3(2.4, 1, 1.2), kind: 'prop' },
  // Möbel Ost
  { pos: vec3(18, 0.4, -9), size: vec3(2, 0.8, 1), kind: 'prop' }, // Schreibtisch Sicherheitsbüro
  { pos: vec3(18, 0.4, -1), size: vec3(4, 0.8, 0.8), kind: 'prop' }, // Monitorpult
  { pos: vec3(20, 0.5, 10.6), size: vec3(3, 1, 1), kind: 'prop' }, // Tresor-Terminal
  // Eingangshalle: Wachposten, Generator-Schaltkasten
  { pos: vec3(-14, 0.55, 6), size: vec3(3, 1.1, 1), kind: 'prop' },
  { pos: vec3(-21.4, 1, -10), size: vec3(0.8, 2, 1.6), kind: 'prop' },
  // Kistenstapel am Aufzugsschacht: Deckung für den Einstieg
  { pos: vec3(-18.5, 0.9, -7.5), size: vec3(3, 1.8, 1.2), kind: 'prop' },
  { pos: vec3(-16.4, 0.9, -9.5), size: vec3(1.2, 1.8, 3), kind: 'prop' },
];

export const COLDVAULT_MISSION: MissionDefinition = {
  id: 'm06-coldvault',
  name: 'ColdVault',
  playerStart: vec3(-19.5, 1, -10.5),
  objectives: [
    { id: 'data', label: 'Datenkern im Serverraum kopieren' },
    { id: 'vault', label: 'Wallet-Tresor per Terminal öffnen (oder aufbohren)' },
    { id: 'wallets', label: 'Hardware-Wallets sichern' },
    { id: 'gold', label: 'Goldreserve mitnehmen', optional: true },
    { id: 'cams', label: 'Kameras im Sicherheitsbüro abschalten', optional: true },
  ],
  blocks,
  interactables: [
    {
      id: 'powerBox', label: 'Generator abschalten', pos: vec3(-20.9, 1.3, -10), radius: 2, holdTime: 2, noiseRadius: 3,
      effect: { cutPower: true },
    },
    {
      id: 'empSpot', label: 'EMP-Ladung am Gangverteiler zünden', pos: vec3(-8.5, 1.4, 2.7), radius: 2, holdTime: 1.5, requires: 'emp',
      effect: { emp: { radius: 6 } },
    },
    {
      id: 'secDoor', label: 'Bürotür knacken (Dietrich)', pos: vec3(14, 1.2, -5.25), radius: 2.2, holdTime: 0.4,
      effect: { open: 'secDoor', lockpick: { pins: 3 } },
    },
    {
      id: 'keycard', label: 'Schlüsselkarte nehmen', pos: vec3(18, 0.9, -9), radius: 2, holdTime: 0.4,
      altPositions: [vec3(18, 0.9, -1.6)],
      effect: { give: 'keycard' },
    },
    {
      id: 'monitors', label: 'Kameras abschalten', pos: vec3(18, 1, -1.6), radius: 2, holdTime: 3,
      effect: { disableCameras: true, completes: 'cams' },
    },
    {
      id: 'ctrlDoor', label: 'Leitstand öffnen (Schlüsselkarte)', pos: vec3(14, 1.2, 5.25), radius: 2, holdTime: 1, requires: 'keycard',
      effect: { open: 'ctrlDoor' },
    },
    {
      id: 'serverTerminal', label: 'Klimasteuerung hacken', pos: vec3(-4, 1.3, 2.6), radius: 2, holdTime: 1,
      altPositions: [vec3(4, 1.3, 2.6)],
      effect: { hack: { nodes: 4 }, disableSweepers: ['Wärmesensor Serverraum'] },
    },
    {
      id: 'dataCore', label: 'Datenkern kopieren', pos: vec3(0, 1.2, 10.6), radius: 2, holdTime: 4,
      effect: { loot: 50000, bagKind: 'bonds', completes: 'data' },
    },
    {
      id: 'vaultTerminal', label: 'Tresorsteuerung hacken', pos: vec3(20, 1.2, 10), radius: 2, holdTime: 1,
      effect: { hack: { nodes: 5 }, open: 'vaultDoor', completes: 'vault' },
    },
    {
      id: 'vaultDrill', label: 'Tresortür aufbohren (laut)', pos: vec3(0, 1.2, -2.6), radius: 2.2, holdTime: 1.5, requires: 'drill',
      effect: { drill: { duration: 60 }, open: 'vaultDoor', completes: 'vault' },
    },
    {
      id: 'wallets', label: 'Hardware-Wallets einpacken', pos: vec3(-6, 1.3, -10.2), radius: 2, holdTime: 3,
      effect: { loot: 90000, bagKind: 'bonds', completes: 'wallets' },
    },
    {
      id: 'gold', label: 'Goldreserve einpacken', pos: vec3(6, 1.1, -10.2), radius: 2, holdTime: 3,
      effect: { loot: 80000, bagKind: 'gold', completes: 'gold' },
    },
  ],
  guards: [
    {
      id: 'Wache Eingang', pos: vec3(-15, 0, 9),
      waypoints: [vec3(-15, 0, 9), vec3(-12, 0, 9), vec3(-12, 0, -3), vec3(-15, 0, 3)],
      altRoutes: [[vec3(-12, 0, -3), vec3(-15, 0, 3), vec3(-15, 0, 9), vec3(-12, 0, 9)]],
    },
    {
      id: 'Techniker', pos: vec3(-6, 0, 0),
      waypoints: [vec3(-6, 0, 0), vec3(12, 0, 0), vec3(12, 0, 10), vec3(12, 0, 0)],
      altRoutes: [[vec3(12, 0, -10), vec3(12, 0, 0), vec3(-6, 0, 0), vec3(12, 0, 0)]],
    },
    {
      id: 'Wache Ost', pos: vec3(12, 0, -10),
      waypoints: [vec3(12, 0, -10), vec3(12, 0, 10)],
    },
  ],
  sweepers: [
    { id: 'Wärmesensor Serverraum', kind: 'heat', path: [vec3(0, 0, 7.5)], speed: 0, radius: 3.5, height: 3.2, fillTime: 1 },
  ],
  cameras: [
    { id: 'Kamera Hauptgang', pos: vec3(9.6, 3, 2.6), yaw: -Math.PI / 2 - 0.2, pitch: 0.3, sweep: 0.6, sweepSpeed: 0.5 },
    { id: 'Kamera Tresor', pos: vec3(9.6, 3, -11.6), yaw: -Math.PI * 0.25, pitch: 0.4, sweep: 0.8, sweepSpeed: 0.4 },
  ],
  lasers: [
    // Lasergitter im Hauptgang: zwei feste Strahlen – unten nicht drüber, oben nicht drunter
    { id: 'laserGangTief', a: vec3(-6, 0.4, -2.75), b: vec3(-6, 0.4, 2.75) },
    { id: 'laserGangHoch', a: vec3(-6, 1.3, -2.75), b: vec3(-6, 1.3, 2.75) },
  ],
  lightZones: [
    { pos: vec3(-14, 1.5, 5), size: vec3(8, 4, 10), level: 0.55 }, // Wachposten in der Eingangshalle
    { pos: vec3(0, 1.5, 0), size: vec3(20, 4, 6), level: 0.7 }, // Hauptgang
    { pos: vec3(0, 1.5, 7.5), size: vec3(20, 4, 9), level: 0.35 }, // Serverraum (LED-Schein)
    { pos: vec3(0, 1.5, -7.5), size: vec3(20, 4, 9), level: 0.6 }, // Tresor
    { pos: vec3(18, 1.5, -6), size: vec3(8, 4, 12), level: 0.5 }, // Sicherheitsbüro
    { pos: vec3(18, 1.5, 6), size: vec3(8, 4, 12), level: 0.4 }, // Leitstand
  ],
  ambientLight: 0.08,
  emergencyLight: 0.1,
  loadout: ['emp', 'drill', 'zipties'],
  maxPagers: 2,
  police: { entries: [vec3(-20.6, 0, 1.5)], arrival: 35, ways: [{ from: vec3(-30.5, 0, 1.5), door: 'mainDoor' }] },
  extraction: { pos: vec3(-19.5, 0, 9.5), radius: 1.8, loudDelay: 40 },
};
