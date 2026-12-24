import { open, withOpenings } from '../core/facade';
import type { Block, MissionDefinition } from '../core/mission';
import { vec3 } from '../core/math';

/**
 * Mission 4 „Sektor 4“ – Greybox: Hafen-Zolldepot bei Nacht. Großes offenes Gelände mit Containerreihen.
 * Neue Mechaniken: Suchscheinwerfer (Strom im Zollbüro), Patrouillen-Drohne (Störsender am Funkmast),
 * Container-Kran versetzt den Container vor dem Goldcontainer, Flucht per Boot am Steg.
 * Vertrag: docs/vertrag_m4.md (Abschnitt 6)
 *
 *   z=33            [Steg/Boot]
 *   z=25 ═══════════╡ ╞══════════════  Kaikante
 *        Kran  [Gold][Blocker]
 *   z=4  ▭▭  ▭▭ ▭▭     ▭▭ ▭▭ ▭▭        Containerreihen
 *   z=-6 ▭▭ ▭▭ ▭▭      ▭▭ ▭▭
 *        Funkmast             ┌Zollbüro┐
 *   z=-25 ═════════╡Tor╞══════└────────┘
 *       x=-30            x=0             x=30
 */

const H = 3;
const T = 0.4;

function wall(x1: number, z1: number, x2: number, z2: number, h = H): Block {
  return {
    pos: vec3((x1 + x2) / 2, h / 2, (z1 + z2) / 2),
    size: vec3(Math.max(Math.abs(x2 - x1), T), h, Math.max(Math.abs(z2 - z1), T)),
    kind: 'wall',
  };
}

/** Container (6 × 2,6 × 2,4), längs zur x-Achse. */
function container(x: number, z: number, id?: string): Block {
  return { id, pos: vec3(x, 1.3, z), size: vec3(6, 2.6, 2.4), kind: 'prop' };
}

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 0), size: vec3(64, 0.2, 58), kind: 'floor' },
  { pos: vec3(12, -0.1, 30), size: vec3(4, 0.2, 8), kind: 'floor' }, // Steg
  // Zaun (Süden mit Tor x −2 … 2), Westen, Osten
  wall(-30, -25, -2, -25),
  wall(2, -25, 30, -25),
  ...withOpenings(wall(-30, -25, -30, 25), open(-24.5, 24.5)),
  ...withOpenings(wall(30, -25, 30, 25), open(-24.5, 24.5)),
  // Kaikante mit Durchgang zum Steg (x 10 … 14)
  ...withOpenings(wall(-30, 25, 10, 25, 1), open(-29.5, 9.5)),
  ...withOpenings(wall(14, 25, 30, 25, 1), open(14.5, 29.5)),
  { ...wall(10, 25, 10, 33.5, 1), id: 'roadBoundaryPierW', look: 'open', opaque: false },
  { ...wall(14, 25, 14, 33.5, 1), id: 'roadBoundaryPierE', look: 'open', opaque: false },
  // Kartenrand (unsichtbare Barrieren): Startstreifen vor dem Zaun und Stegende
  { ...wall(-32, -28.8, 32, -28.8), look: 'open' },
  { ...wall(-31.8, -29, -31.8, -25), look: 'open' },
  { ...wall(31.8, -29, 31.8, -25), look: 'open' },
  { ...wall(-32, -25, -30, -25), look: 'open' },
  { ...wall(30, -25, 32, -25), look: 'open' },
  { ...wall(10, 33.7, 14, 33.7, 1), id: 'roadBoundaryPierN', look: 'open', opaque: false },
  // Zollbüro (x 16 … 28, z −22 … −12), Tür im Westen z −18 … −16,5
  wall(16, -22, 28, -22),
  wall(16, -12, 28, -12),
  wall(28, -22, 28, -12),
  wall(16, -22, 16, -18),
  wall(16, -16.5, 16, -12),
  { id: 'officeDoor', pos: vec3(16, H / 2, -17.25), size: vec3(0.15, H, 1.5), kind: 'door' },
  { pos: vec3(20, 0.4, -15), size: vec3(2, 0.8, 1), kind: 'prop' }, // Schreibtisch
  { pos: vec3(22, 0.4, -12.7), size: vec3(4, 0.8, 0.8), kind: 'prop' }, // Monitorpult
  { pos: vec3(27.4, 1, -20), size: vec3(0.8, 2, 1.6), kind: 'prop' }, // Schaltschrank
  // Containerreihen (Lücken = Gassen)
  container(-22, -6), container(-15, -6), container(-8, -6), container(6, -6), container(13, -6),
  container(-22, 4), container(-8, 4), container(6, 4), container(13, 4), container(20, 4),
  container(-4, 13), container(8, 13), container(15, 13),
  // Goldcontainer, davor ein quer gestellter Container (Kran versetzt ihn)
  { id: 'goldContainer', pos: vec3(-22, 1.3, 18), size: vec3(6, 2.6, 2.4), kind: 'prop' },
  { id: 'blocker', pos: vec3(-17, 1.3, 18), size: vec3(4, 2.6, 6), kind: 'prop' },
  { id: 'placedBox', pos: vec3(-2, 1.3, 21.5), size: vec3(6, 2.6, 2.4), kind: 'prop', spawnOn: 'effect' },
  // Kran-Führerstand am Kai, Funkmast-Sockel
  { pos: vec3(-10, 1, 23.6), size: vec3(2, 2, 2), kind: 'prop' },
  { pos: vec3(-28.5, 1, -22.5), size: vec3(1.2, 2, 1.2), kind: 'prop' },
  // Mast der Kai-Kamera
  { pos: vec3(9.8, 1.6, 24.95), size: vec3(0.22, 3.2, 0.22), kind: 'prop' },
];

export const SEKTOR4_MISSION: MissionDefinition = {
  id: 'm04-sektor4',
  name: 'Sektor 4',
  playerStart: vec3(0, 1, -27),
  objectives: [
    { id: 'gold', label: 'Gold aus dem Zollcontainer sichern' },
    { id: 'crane', label: 'Container mit dem Kran versetzen' },
    { id: 'lights', label: 'Flutlicht abschalten (Zollbüro)', optional: true },
    { id: 'drones', label: 'Drohne mit dem Störsender herunterholen', optional: true },
    { id: 'contraband', label: 'Schmuggelware mitnehmen', optional: true },
  ],
  blocks,
  interactables: [
    {
      id: 'officeDoor', label: 'Bürotür knacken (Dietrich)', pos: vec3(16, 1.2, -17.25), radius: 2.2, holdTime: 0.4,
      effect: { open: 'officeDoor', lockpick: { pins: 3 } },
    },
    {
      id: 'powerBox', label: 'Flutlicht-Hauptschalter umlegen', pos: vec3(26.9, 1.3, -20), radius: 2, holdTime: 1.5, noiseRadius: 2,
      effect: { cutPower: true, completes: 'lights' },
    },
    {
      id: 'monitors', label: 'Kameras abschalten', pos: vec3(22, 1, -13.2), radius: 2, holdTime: 3,
      effect: { disableCameras: true },
    },
    {
      id: 'jammer', label: 'Störsender am Funkmast anbringen', pos: vec3(-27.8, 1.4, -21.8), radius: 2, holdTime: 3,
      effect: { jammer: { delay: 60 }, completes: 'drones' },
    },
    {
      id: 'crane', label: 'Kran steuern: Container versetzen', pos: vec3(-10, 1.5, 22.5), radius: 2.2, holdTime: 6, noiseRadius: 8,
      effect: { open: 'blocker', spawn: ['placedBox'], completes: 'crane' },
    },
    {
      id: 'goldDoor', label: 'Containersiegel aufbohren', pos: vec3(-18.8, 1.3, 18), radius: 2.5, holdTime: 1.5, requires: 'drill',
      effect: {
        drill: { duration: 30 },
        spawnLoot: [
          { kind: 'gold', value: 85000, objective: 'gold' },
          { kind: 'gold', value: 85000, objective: 'gold' },
        ],
      },
    },
    {
      id: 'contraband1', label: 'Schmuggelware nehmen', pos: vec3(13, 1, 1.5), radius: 2, holdTime: 2,
      altPositions: [vec3(-22, 1, -3.5)],
      effect: { loot: 20000, bagKind: 'cash', completes: 'contraband' },
    },
    {
      id: 'contraband2', label: 'Schmuggelware nehmen', pos: vec3(-15, 1, 1.5), radius: 2, holdTime: 2,
      altPositions: [vec3(8, 1, 10.5)],
      effect: { loot: 25000, bagKind: 'bonds', completes: 'contraband' },
    },
  ],
  guards: [
    {
      id: 'Wache Kai', pos: vec3(-12, 0, 20),
      waypoints: [vec3(-12, 0, 20), vec3(20, 0, 20), vec3(20, 0, 9), vec3(-12, 0, 9)],
      altRoutes: [[vec3(20, 0, 9), vec3(-12, 0, 9), vec3(-12, 0, 20), vec3(20, 0, 20)]],
    },
    {
      id: 'Wache Depot', pos: vec3(-25, 0, -15),
      waypoints: [vec3(-25, 0, -15), vec3(-11, 0, -15), vec3(-11, 0, -1), vec3(-25, 0, -1)],
      altRoutes: [[vec3(-11, 0, -1), vec3(-25, 0, -1), vec3(-25, 0, -15), vec3(-11, 0, -15)]],
    },
    {
      id: 'Wache Büro', pos: vec3(14, 0, -18),
      waypoints: [vec3(14, 0, -18), vec3(14, 0, -9), vec3(26, 0, -9), vec3(14, 0, -9)],
    },
  ],
  sweepers: [
    { id: 'Flutlicht West', kind: 'searchlight', mast: vec3(-29, 12, 24), path: [vec3(-25, 0, -2), vec3(-25, 0, 22), vec3(-12, 0, 22)], speed: 2.5, radius: 3.5, height: 12 },
    { id: 'Flutlicht Ost', kind: 'searchlight', mast: vec3(29, 12, 24), path: [vec3(2, 0, 9), vec3(25, 0, 9), vec3(25, 0, -9)], speed: 2.5, radius: 3.5, height: 12 },
    { id: 'Drohne', kind: 'drone', path: [vec3(-20, 0, -15), vec3(20, 0, -15), vec3(20, 0, 9), vec3(-20, 0, 9)], speed: 3, radius: 3, height: 9 },
  ],
  cameras: [
    { id: 'Kamera Tor', pos: vec3(3, 3, -24.6), yaw: 0.2, pitch: 0.3, sweep: 1, sweepSpeed: 0.4 },
    { id: 'Kamera Kai', pos: vec3(9.8, 3, 24.6), yaw: Math.PI, pitch: 0.3, sweep: 1.2, sweepSpeed: 0.35 },
  ],
  lightZones: [
    { pos: vec3(22, 1.5, -17), size: vec3(12, 4, 10), level: 0.6 }, // Zollbüro
    { pos: vec3(0, 1.5, -23), size: vec3(8, 4, 4), level: 0.5 }, // Torlampe
    { pos: vec3(12, 1.5, 28), size: vec3(6, 4, 10), level: 0.35 }, // Steg
  ],
  ambientLight: 0.12,
  emergencyLight: 0.05,
  loadout: ['drill', 'zipties'],
  maxPagers: 2,
  police: { entries: [vec3(-0.8, 0, -23.5), vec3(0.8, 0, -23.5)], arrival: 30, ways: [{ from: vec3(-3, 0, -35) }, { from: vec3(4, 0, -36) }] },
  extraction: { pos: vec3(12, 0, 31), radius: 2, loudDelay: 35 },
};
