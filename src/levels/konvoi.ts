import { open, withOpenings } from '../core/facade';
import type { Block, MissionDefinition } from '../core/mission';
import { vec3 } from '../core/math';

/**
 * Mission 2 „Konvoi 7“ – Greybox: gerader Abschnitt eines Stadtautobahn-Tunnels bei Nacht.
 * Fahrspur bei x = 1,8 Richtung +z. Vertrag: docs/vertrag_m4.md
 *
 *  z=80  ════════════ Tunnelende (Polizei) ════════════
 *        │ Gehweg │  Fahrbahn  │ Gehweg │
 *  z=60  │ [Flucht]                     │
 *  z=15  │        ══ Nagelband ══       │   ← Konvoi hält davor
 *  z=-20 │[Störsender]                  │
 *  z=-45 │ (Start)                      │
 *  z=-80 ════════════ Tunneleinfahrt (Polizei) ═════════
 *       x=-8         x=0            x=8
 */

const H = 5; // Tunnelwand-Höhe
const T = 0.4;

function wall(x1: number, z1: number, x2: number, z2: number): Block {
  return {
    pos: vec3((x1 + x2) / 2, H / 2, (z1 + z2) / 2),
    size: vec3(Math.max(Math.abs(x2 - x1), T), H, Math.max(Math.abs(z2 - z1), T)),
    kind: 'wall',
  };
}

const LANE_X = 1.8;
const STRIP_Z = 15;
const ROUTE_START_Z = -110;

// Haltepositionen (Front = stripAt − 1, dahinter Fahrzeuglänge + Lücke)
const ESCORT_LEN = 4.6;
const TRUCK_LEN = 6.5;
const GAP = 3;
const escortFrontZ = STRIP_Z - 1;
const escortCenterZ = escortFrontZ - ESCORT_LEN / 2;
const truckFrontZ = escortFrontZ - ESCORT_LEN - GAP;
const truckCenterZ = truckFrontZ - TRUCK_LEN / 2;
const truckRearZ = truckFrontZ - TRUCK_LEN;

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 0), size: vec3(16, 0.2, 160), kind: 'floor' },
  { id: 'roadFloorBay', pos: vec3(-9.25, -0.1, 64), size: vec3(2.5, 0.2, 18), kind: 'floor' }, // Pannenbucht am Tunnelende (A60)
  wall(-8, -80, -8, 55),
  wall(-10.5, 55, -8, 55),
  wall(-10.5, 55, -10.5, 73),
  wall(-10.5, 73, -8, 73),
  wall(-8, 73, -8, 80),
  { id: 'roadVoidW1', pos: vec3(-9.35, 2.5, -12.5), size: vec3(2.3, 5, 135), kind: 'wall', look: 'open', opaque: false },
  { id: 'roadVoidW2', pos: vec3(-9.35, 2.5, 76.5), size: vec3(2.3, 5, 7), kind: 'wall', look: 'open', opaque: false },
  ...withOpenings(wall(8, -80, 8, 80), open(-72, -48), open(-26, -4), open(12, 34), open(46, 70)),
  ...withOpenings(wall(-8, -80, 8, -80), open(-7.8, 7.8)),
  ...withOpenings(wall(-8, 80, 8, 80), open(-7.8, 7.8)),
  // Notrufnischen / Technikschränke am linken Gehweg (Deckung)
  { pos: vec3(-7.2, 1.2, -30), size: vec3(1.2, 2.4, 2), kind: 'prop' },
  { pos: vec3(-7.2, 1.2, 0), size: vec3(1.2, 2.4, 2), kind: 'prop' },
  { pos: vec3(-7.2, 1.2, 30), size: vec3(1.2, 2.4, 2), kind: 'prop' },
  // Leitplanken-Elemente zwischen Gehweg und Fahrbahn (halbe Deckung)
  { pos: vec3(-4.6, 0.45, -12), size: vec3(0.5, 0.9, 6), kind: 'prop' },
  { pos: vec3(-4.6, 0.45, 24), size: vec3(0.5, 0.9, 6), kind: 'prop' },
  { pos: vec3(6.2, 0.45, 6), size: vec3(0.5, 0.9, 6), kind: 'prop' },
  // Gestoppte Fahrzeuge: Kollision erst beim Halt
  { id: 'escortBlock', pos: vec3(LANE_X, 0.8, escortCenterZ), size: vec3(2, 1.6, ESCORT_LEN), kind: 'prop', spawnOn: 'convoyStopped' },
  { id: 'truckBlock', pos: vec3(LANE_X, 1.3, truckCenterZ), size: vec3(2.5, 2.6, TRUCK_LEN), kind: 'prop', spawnOn: 'convoyStopped' },
  // Fluchtwagen in der Pannenbucht (freie Fahrbahn rechts, >= 2,5 m zur Tunnelwand bei x = -12)
  { id: 'getawayVan', pos: vec3(-6.2, 1.1, 63.2), size: vec3(2.1, 2.2, 4.4), kind: 'prop' },
];

export const KONVOI_MISSION: MissionDefinition = {
  id: 'm02-konvoi',
  name: 'Konvoi 7',
  playerStart: vec3(-6.5, 1, -45),
  objectives: [
    { id: 'strip', label: 'Nagelband auslegen, bevor der Konvoi kommt' },
    { id: 'cut', label: 'Hecktür des Transporters aufschneiden' },
    { id: 'loot', label: 'Beute zum Fluchtwagen bringen' },
    { id: 'jammer', label: 'Störsender anbringen (Notruf verzögern)', optional: true },
    { id: 'lights', label: 'Tunnelbeleuchtung abschalten', optional: true },
    { id: 'gold', label: 'Goldbehälter sichern', optional: true },
  ],
  blocks,
  interactables: [
    {
      id: 'strip', label: 'Nagelband auslegen', pos: vec3(0, 0.3, STRIP_Z), radius: 3, holdTime: 1.5, noiseRadius: 2,
      effect: { deployStrip: true, completes: 'strip' },
    },
    {
      id: 'jammer', label: 'Störsender anbringen', pos: vec3(-7.7, 1.4, -20), radius: 2, holdTime: 2.5,
      effect: { jammer: { delay: 60 }, completes: 'jammer' },
    },
    // Schaltschrank in der Technik-Nische: Tunnellampen aus, nur Notbeleuchtung (C51 – Körper im Dunkeln schwer zu sehen)
    {
      id: 'lightsBox', label: 'Tunnelbeleuchtung abschalten', pos: vec3(-6.5, 1.3, -30), radius: 2, holdTime: 3,
      effect: { cutPower: true, completes: 'lights' },
    },
    {
      id: 'rearDoor', label: 'Hecktür aufschneiden', pos: vec3(LANE_X, 1.3, truckRearZ - 0.4), radius: 2.4, holdTime: 1.5,
      requires: 'torch', noiseRadius: 6, appearsOn: 'convoyStopped', // erst am stehenden Transporter
      effect: {
        torch: { duration: 25 }, completes: 'cut',
        spawnLoot: [
          { kind: 'cash', value: 30000, objective: 'loot' },
          { kind: 'cash', value: 30000, objective: 'loot' },
          { kind: 'bonds', value: 25000, objective: 'loot' },
          { kind: 'gold', value: 60000, objective: 'gold' },
        ],
      },
    },
  ],
  guards: [
    { id: 'Fahrer', pos: vec3(3.6, 0, truckCenterZ + 2), waypoints: [vec3(3.6, 0, truckCenterZ + 2), vec3(3.6, 0, truckRearZ - 1)], spawnOn: 'convoyStopped' },
    { id: 'Beifahrer', pos: vec3(-0.2, 0, truckCenterZ + 2), waypoints: [vec3(-0.2, 0, truckCenterZ + 2), vec3(-0.2, 0, truckRearZ - 2)], spawnOn: 'convoyStopped' },
    { id: 'Begleiter 1', pos: vec3(3.6, 0, escortCenterZ), waypoints: [vec3(3.6, 0, escortCenterZ), vec3(3.6, 0, STRIP_Z + 2)], spawnOn: 'convoyStopped' },
    { id: 'Begleiter 2', pos: vec3(-0.2, 0, escortCenterZ), waypoints: [vec3(-0.2, 0, escortCenterZ), vec3(-3, 0, STRIP_Z + 2)], spawnOn: 'convoyStopped' },
  ],
  lightZones: [
    { pos: vec3(0, 2, 0), size: vec3(9, 4, 160), level: 0.6 }, // Fahrbahn unter den Tunnellampen
    { pos: vec3(-6.3, 2, 0), size: vec3(3.4, 4, 160), level: 0.25 }, // linker Gehweg im Halbschatten
    { pos: vec3(-6.3, 2, -45), size: vec3(3.4, 4, 6), level: 0.1, powered: false }, // dunkle Nische am Start
  ],
  ambientLight: 0.2,
  emergencyLight: 0.12, // Notbeleuchtung nach dem Abschalten der Tunnellampen
  loadout: ['torch', 'zipties'],
  maxPagers: 2,
  police: { entries: [vec3(0, 0, -72), vec3(0, 0, 72)], arrival: 25, ways: [{ from: vec3(0, 0, -86), drive: 'along' }, { from: vec3(0, 0, 86), drive: 'along' }] },
  extraction: { pos: vec3(-5.5, 0, 59.5), radius: 2, loudDelay: 25 },
  convoy: {
    route: [vec3(LANE_X, 0, ROUTE_START_Z), vec3(LANE_X, 0, 110)],
    vehicles: [
      { id: 'Begleitwagen', kind: 'escort', speed: 14, length: ESCORT_LEN, blockId: 'escortBlock' },
      { id: 'Transporter', kind: 'truck', speed: 14, length: TRUCK_LEN, blockId: 'truckBlock' },
    ],
    stripAt: STRIP_Z - ROUTE_START_Z,
    gap: GAP,
    startDelay: 40,
  },
  distressCall: { after: 10 },
};
