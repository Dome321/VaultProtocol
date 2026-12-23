import { withAnnex } from '../core/annex';
import { glass, withOpenings, doorstep, entrance } from '../core/facade';
import type { Block, MissionDefinition } from '../core/mission';
import { vec3 } from '../core/math';
import { CASINO_DOWN, CASINO_KELLER, CASINO_OBEN, CASINO_TREPPE, CASINO_UP } from './annex/casinoEtagen';

/**
 * Mission 7 „Casino Grand Mirage“ – Greybox: Spielsaal, Personalgang, Büro, Zählraum, Laderampe.
 * Neue Mechaniken: Social Stealth (im Saal als Gast unauffällig, im Personalgang nur mit Uniform),
 * Ablenkungen (VIP-Gast ruft die Personalwache, Telefon im Büro lockt die Zählraum-Wache weg),
 * Lockdown (Rollgitter vor dem Zählraum fällt beim Alarm – laut nur noch per Bohrer).
 * Vertrag: docs/vertrag_m5.md
 *
 *   z=14 ┌────────────────────────────┬────┬─────────────┐
 *        │ Bar (VIP)   Spielsaal       │ P  │  Zählraum   ├─[Rampe]  Flucht
 *        │   ▭    ▭    ▭               │ e  ├──[Gitter]───┤ z=4
 *        │   ▭    ▭    ▭               │ r  │  Büro       │
 *   z=-8 ├──────┐                      │ s  ├─────────────┤
 *        │ WC   │   Lobby (Start)  ▭    │ .  │ Sicherheit  │
 *   z=-14└──────┴──────────────────────┴────┴─────────────┘
 *      x=-20  x=-12                   x=8  x=12          x=20
 */

const H = 3.6;
const T = 0.3;

function wall(x1: number, z1: number, x2: number, z2: number): Block {
  return {
    pos: vec3((x1 + x2) / 2, H / 2, (z1 + z2) / 2),
    size: vec3(Math.max(Math.abs(x2 - x1), T), H, Math.max(Math.abs(z2 - z1), T)),
    kind: 'wall',
  };
}

function table(x: number, z: number): Block {
  return { pos: vec3(x, 0.45, z), size: vec3(2.4, 0.9, 1.4), kind: 'prop' };
}

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 28), kind: 'floor' },
  { id: 'roadFloorE', pos: vec3(27, -0.1, 11.5), size: vec3(14, 0.2, 25), kind: 'floor' }, // offene Straße Ost an Laderampe (A60)
  // Außenwände (Ost mit Rampentor z 10 … 11,5; ab x > 20 offen zur Straße)
  ...withOpenings(wall(-20, -14, 20, -14), glass(-11, -1.2), entrance(-1.2, 1.2), glass(1.2, 7)),
  doorstep(wall(-20, -14, 20, -14), -1.2, 1.2, -0.45),
  // Durchgang zum Treppenhaus x −13 … −11, Personaleingang im Osten
  wall(-20, 14, -13, 14),
  ...withOpenings(wall(-11, 14, 20, 14), glass(-10.4, -6.6), entrance(9.2, 10.8, 'sideDoor')),
  doorstep(wall(-20, 14, 20, 14), 9.2, 10.8, 0.45),
  ...withOpenings(wall(-20, -14, -20, 14), glass(-6, 12)),
  wall(20, -14, 20, 10),
  wall(20, 11.5, 20, 14),
  // Unsichtbare Straßenränder (>= 6 m um Fluchtwagen)
  { ...wall(20, -1, 34, -1), id: 'roadBoundarySE', look: 'open', opaque: false },
  { ...wall(34, -1, 34, 24), id: 'roadBoundaryE', look: 'open', opaque: false },
  { ...wall(20, 24, 34, 24), id: 'roadBoundaryN', look: 'open', opaque: false },
  { ...wall(20, 14, 20, 24), id: 'roadBoundaryNW', look: 'open', opaque: false },
  { id: 'getawayVan', pos: vec3(24.6, 1.1, 13.8), size: vec3(2.1, 2.2, 4.4), kind: 'prop' },
  { id: 'dockDoor', pos: vec3(20, H / 2, 10.75), size: vec3(0.15, H, 1.5), kind: 'door' },
  // Toiletten (Tür z −10,5 … −9 offen)
  wall(-20, -8, -12, -8),
  wall(-12, -14, -12, -10.5),
  // Personalgang x 8 … 12 (offener Durchgang vom Saal z −2 … −0,5)
  wall(8, -14, 8, -2),
  wall(8, -0.5, 8, 14),
  { id: 'shutterStaff', pos: vec3(8, H / 2, -1.25), size: vec3(0.3, H, 1.5), kind: 'prop', spawnOn: 'alarm' },
  // Ostflügel: Sicherheitsraum (Tür z −12 … −10,5), Büro (offen z −4 … −2,5), Zählraum (Tür z 7 … 8,5)
  wall(12, -14, 12, -12),
  wall(12, -10.5, 12, -4),
  wall(12, -2.5, 12, 7),
  wall(12, 8.5, 12, 14),
  wall(12, -8, 20, -8),
  wall(12, 4, 20, 4),
  { id: 'secDoor', pos: vec3(12, H / 2, -11.25), size: vec3(0.15, H, 1.5), kind: 'door' },
  { id: 'countDoor', pos: vec3(12, H / 2, 7.75), size: vec3(0.15, H, 1.5), kind: 'door', surface: 'security' },
  { id: 'shutterCount', pos: vec3(11.75, H / 2, 7.75), size: vec3(0.3, H, 1.7), kind: 'prop', spawnOn: 'alarm' },
  // Spielsaal: Tische, Bar, Kassentresen in der Lobby
  table(-14, -2), table(-8, -2), table(-2, -2), table(-14, 6), table(-8, 6), table(-2, 6),
  { pos: vec3(-17.5, 0.55, 11), size: vec3(4, 1.1, 1.2), kind: 'prop' },
  { pos: vec3(4, 0.55, -11), size: vec3(4, 1.1, 1), kind: 'prop' },
  // Büro, Sicherheitsraum, Zählraum
  { pos: vec3(16, 0.4, -2), size: vec3(2.4, 0.8, 1.2), kind: 'prop' },
  { pos: vec3(16, 0.4, -13.3), size: vec3(4, 0.8, 0.8), kind: 'prop' },
  { pos: vec3(12.6, 0.5, -9), size: vec3(0.8, 1, 1), kind: 'prop' }, // Ablage
  { pos: vec3(15, 0.5, 12.6), size: vec3(2, 1, 1.4), kind: 'prop' },
  { pos: vec3(18, 0.5, 12.6), size: vec3(2, 1, 1.4), kind: 'prop' },
  { pos: vec3(16.5, 0.45, 9), size: vec3(3, 0.9, 1.2), kind: 'prop' }, // Zähltisch
];

export const MIRAGE_MISSION: MissionDefinition = withAnnex({
  id: 'm07-mirage',
  name: 'Casino Grand Mirage',
  playerStart: vec3(-4, 1, -12.5),
  objectives: [
    { id: 'count', label: 'Geld aus dem Zählraum sichern' },
    { id: 'uniform', label: 'Personal-Uniform besorgen', optional: true },
    { id: 'cams', label: 'Kameras im Sicherheitsraum abschalten', optional: true },
  ],
  blocks,
  storeys: [CASINO_DOWN, 0, CASINO_UP],
  interactables: [
    {
      id: 'uniform', label: 'Uniform vom Reinigungswagen nehmen', pos: vec3(-17, 1, -12.5), radius: 2, holdTime: 1.5,
      effect: { give: 'uniform', completes: 'uniform' },
    },
    {
      id: 'vip', label: 'VIP-Gast anstiften: „Holen Sie mir das Personal!“', pos: vec3(-17, 1.3, 9.8), radius: 2, holdTime: 2,
      effect: { distract: { guard: 'Wache Personalgang', to: vec3(-15, 0, 9), duration: 30 } },
    },
    {
      id: 'keycard', label: 'Schlüsselkarte nehmen', pos: vec3(15.4, 0.9, -2), radius: 2, holdTime: 0.4,
      altPositions: [vec3(13, 1.05, -9)], // Ablage im Sicherheitsraum
      effect: { give: 'keycard' },
    },
    {
      id: 'phone', label: 'Zählraum anrufen: „Lieferung am Personaleingang“', pos: vec3(16.8, 0.9, -2), radius: 2, holdTime: 2,
      effect: { distract: { guard: 'Wache Zählraum', to: vec3(10, 0, -12.5), duration: 35, opens: 'countDoor' } },
    },
    {
      id: 'secDoor', label: 'Sicherheitsraum knacken (Dietrich)', pos: vec3(12, 1.2, -11.25), radius: 2.2, holdTime: 0.4,
      effect: { open: 'secDoor', lockpick: { pins: 4 } },
    },
    {
      id: 'monitors', label: 'Kameras abschalten', pos: vec3(16, 1, -12.8), radius: 2, holdTime: 3,
      effect: { disableCameras: true, completes: 'cams' },
    },
    {
      id: 'countDoor', label: 'Zählraum öffnen (Schlüsselkarte)', pos: vec3(12.2, 1.2, 7.75), radius: 2, holdTime: 1.5, requires: 'keycard',
      effect: { open: 'countDoor' },
    },
    {
      id: 'shutterDrill', label: 'Rollgitter aufbohren', pos: vec3(11.4, 1.2, 7.75), radius: 2.2, holdTime: 1.5, requires: 'drill',
      appearsOn: 'alarm',
      effect: { drill: { duration: 45 }, open: 'shutterCount' },
    },
    {
      // Sonst säße man nach einem Alarm im Saal oder im Treppenhaus fest: der Weg zum Fluchtwagen führt durch den Personalgang
      id: 'shutterHand', label: 'Rollgitter von Hand hochstemmen', pos: vec3(8, 1.1, -1.25), radius: 2.2, holdTime: 9, noiseRadius: 8, show: 'none',
      appearsOn: 'alarm',
      effect: { open: 'shutterStaff' },
    },
    {
      id: 'cash1', label: 'Geldbündel einpacken', pos: vec3(15, 1.1, 11.8), radius: 2, holdTime: 2.5,
      effect: { loot: 60000, bagKind: 'cash', completes: 'count' },
    },
    {
      id: 'cash2', label: 'Geldbündel einpacken', pos: vec3(18, 1.1, 11.8), radius: 2, holdTime: 2.5,
      effect: { loot: 60000, bagKind: 'cash', completes: 'count' },
    },
    {
      id: 'chips', label: 'Münzrollen einpacken (schwer)', pos: vec3(16.5, 1, 8.3), radius: 2, holdTime: 3,
      effect: { loot: 90000, bagKind: 'gold', completes: 'count' },
    },
    {
      id: 'dockDoor', label: 'Rampentor knacken (Dietrich)', pos: vec3(19.7, 1.2, 10.75), radius: 2.2, holdTime: 0.4,
      effect: { open: 'dockDoor', lockpick: { pins: 3 } },
    },
  ],
  guards: [
    {
      id: 'Saalchef', pos: vec3(-16, 0, 2),
      waypoints: [vec3(-16, 0, 2), vec3(5, 0, 2), vec3(5, 0, 10), vec3(-12, 0, 10)],
      altRoutes: [[vec3(5, 0, 10), vec3(-12, 0, 10), vec3(-16, 0, 2), vec3(5, 0, 2)]],
    },
    {
      id: 'Wache Personalgang', pos: vec3(10, 0, -12),
      waypoints: [vec3(10, 0, -12), vec3(10, 0, 12)],
    },
    {
      id: 'Wache Zählraum', pos: vec3(14, 0, 6),
      waypoints: [vec3(14, 0, 6), vec3(19, 0, 6), vec3(19, 0, 10.5), vec3(14, 0, 10.5)],
    },
  ],
  civilians: [
    { id: 'Croupier', pos: vec3(-8, 0, -3.2), yaw: 0 },
    { id: 'Gast', pos: vec3(-10, 0, 0), waypoints: [vec3(-10, 0, 0), vec3(0, 0, 0), vec3(0, 0, 4), vec3(-10, 0, 4)] },
    { id: 'Spielerin', pos: vec3(-4, 0, 8.5), waypoints: [vec3(-4, 0, 8.5), vec3(-16, 0, 8.5)] },
    { id: 'Kassierer', pos: vec3(4, 0, -11.9), yaw: 0 },
  ],
  alarmButtons: [vec3(4, 0, -11.3), vec3(16, 0, -2.8)],
  socialZones: [
    { pos: vec3(-6, 0, 0), size: vec3(28, 4, 28), access: 'public' }, // Lobby, Saal, Bar, Toiletten
    { pos: vec3(10, 0, 0), size: vec3(4, 4, 28), access: 'staff' }, // Personalgang
  ],
  cameras: [
    { id: 'Kamera Saal', pos: vec3(7.6, 3.2, 13.6), yaw: -Math.PI * 0.8, pitch: 0.4, sweep: 1.2, sweepSpeed: 0.3 },
    { id: 'Kamera Personalgang', pos: vec3(10, 3.2, -13.6), yaw: 0, pitch: 0.25, sweep: 0.3, sweepSpeed: 0.4 },
    { id: 'Kamera Zählraum', pos: vec3(19.6, 3.2, 4.4), yaw: -Math.PI * 0.25, pitch: 0.4, sweep: 0.8, sweepSpeed: 0.4 },
  ],
  lightZones: [
    { pos: vec3(-6, 1.5, 0), size: vec3(28, 4, 28), level: 0.95 }, // Casino hell erleuchtet
    { pos: vec3(10, 1.5, 0), size: vec3(4, 4, 28), level: 0.6 }, // Personalgang
    { pos: vec3(16, 1.5, -2), size: vec3(8, 4, 12), level: 0.4 }, // Büro
    { pos: vec3(16, 1.5, 9), size: vec3(8, 4, 10), level: 0.8 }, // Zählraum
  ],
  ambientLight: 0.2,
  emergencyLight: 0.15,
  loadout: ['armor', 'drill', 'zipties'],
  maxPagers: 2,
  police: { entries: [vec3(0, 0, -12.8), vec3(10, 0, 12.8), vec3(18.8, 0, 10.75)], arrival: 30, ways: [{ from: vec3(0, 0, -22.5), door: 'mainDoor' }, { from: vec3(10, 0, 22.5), door: 'sideDoor', drive: 'along' }, { from: vec3(29.5, 0, 10.5), door: 'dockDoor' }] },
  extraction: { pos: vec3(23.5, 0, 11), radius: 1.8, loudDelay: 35 },
}, CASINO_TREPPE, CASINO_OBEN, CASINO_KELLER);
