import { glass, withOpenings, doorstep, entrance } from '../core/facade';
import type { Block, MissionDefinition } from '../core/mission';
import { vec3 } from '../core/math';

/**
 * Greybox-Testbank für Meilenstein 0: kleine Bankfiliale bei Nacht.
 * Koordinaten in Metern, x = rechts, z = vorne, y = oben. Boden bei y = 0.
 *
 *   z=12 ┌──────────┬────────────┬──────────┐
 *        │ (massiv) │   TRESOR   │ Sicher-  │
 *        │          │            │ heitsraum│
 *   z=2  ├──────────┴──[Tür]─────┴──┬[Tür]──┤
 *        │        Schalterhalle     │ Büro  │
 *        │                        [Tür]     │
 *   z=-12└─[Aus]──────────────────────┴───────┘
 *        │ Hinterhof  [Fluchtwagen] │
 *   z=-20└──────────────────────────┘
 *       x=-15                 x=-4  x=5    x=15
 */

const H = 3; // Wandhöhe
const T = 0.3; // Wanddicke

/** Wand zwischen zwei Punkten in x- oder z-Richtung. */
function wall(x1: number, z1: number, x2: number, z2: number, id?: string): Block {
  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;
  const sx = Math.max(Math.abs(x2 - x1), T);
  const sz = Math.max(Math.abs(z2 - z1), T);
  return { id, pos: vec3(cx, H / 2, cz), size: vec3(sx, H, sz), kind: 'wall' };
}

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 0), size: vec3(30, 0.2, 24), kind: 'floor' },
  // Außenwände – Südwand mit Hinterausgang bei x = -14.2..-11.8
  wall(-15, 12, 15, 12),
  wall(-15, -12, -14.2, -12),
  ...withOpenings(wall(-11.8, -12, 15, -12), glass(-3.5, 2.4), entrance(2.4, 4.2), glass(4.2, 4.5), glass(5.5, 13)),
  doorstep(wall(-11.8, -12, 15, -12), 2.4, 4.2, -0.45),
  ...withOpenings(wall(-15, -12, -15, 12), glass(-10, -7.7), entrance(-7.7, -6.3, 'sideDoor'), glass(-6.3, -1)),
  doorstep(wall(-15, -12, -15, 12), -7.7, -6.3, -0.45),
  wall(15, -12, 15, 12),
  // Trennwand Halle/Tresor mit Türöffnung bei x = -1..1
  wall(-15, 2, -1, 2),
  wall(1, 2, 9, 2),
  wall(10.5, 2, 15, 2),
  // Tresorseiten
  wall(-6, 2, -6, 12),
  wall(6, 2, 6, 12),
  // Bürowand mit Türöffnung bei z = -6..-4.5
  wall(5, -12, 5, -6),
  wall(5, -4.5, 5, 2),
  // Türen
  { id: 'vaultDoor', pos: vec3(0, H / 2, 2), size: vec3(2, H, 0.5), kind: 'vaultDoor' },
  { id: 'officeDoor', pos: vec3(5, H / 2, -5.25), size: vec3(0.15, H, 1.5), kind: 'door' },
  { id: 'secDoor', pos: vec3(9.75, H / 2, 2), size: vec3(1.5, H, 0.15), kind: 'door' },
  // Deckung in der Halle
  { pos: vec3(-9, 0.55, 0), size: vec3(5, 1.1, 0.8), kind: 'prop' }, // Schaltertresen
  { pos: vec3(-7, H / 2, -6), size: vec3(0.8, H, 0.8), kind: 'prop' }, // Säule
  { pos: vec3(-1, H / 2, -6), size: vec3(0.8, H, 0.8), kind: 'prop' }, // Säule
  { pos: vec3(-12, 0.5, -5), size: vec3(1.5, 1, 3), kind: 'prop' }, // Wartebank
  { pos: vec3(-9, 0.5, -1.2), size: vec3(3.4, 1, 0.12), kind: 'prop', model: 'absperrband', face: 's', opaque: false },
  { pos: vec3(-8.6, 0.8, -11.5), size: vec3(0.6, 1.6, 0.6), kind: 'prop', model: 'auszugdrucker', face: 'n' },
  { pos: vec3(-5.4, 0.8, -11.6), size: vec3(0.8, 1.6, 0.4), kind: 'prop', model: 'prospekte', face: 'n' },
  // Büro
  { pos: vec3(10.5, 0.4, -6), size: vec3(2.2, 0.8, 1.1), kind: 'prop' }, // Schreibtisch
  { pos: vec3(14, 1, -11), size: vec3(1.2, 2, 1.2), kind: 'prop' }, // Aktenschrank
  // Sicherheitsraum
  { pos: vec3(12, 0.4, 10.6), size: vec3(4, 0.8, 1), kind: 'prop' }, // Monitorpult
  { pos: vec3(12, 1.6, 11.6), size: vec3(4, 1.6, 0.3), kind: 'prop' }, // Monitorwand
  // Offene Straßenanbindung im Süden (ehem. Hinterhof, A60): Bordstein bei z = -14,6, Straße bis z = -25
  { id: 'roadFloorS', pos: vec3(-8.5, -0.1, -18.5), size: vec3(23, 0.2, 13), kind: 'floor' },
  { ...wall(-20, -12, -15, -12), id: 'roadBoundaryNW', look: 'open', opaque: false },
  { ...wall(-20, -25, -20, -12), id: 'roadBoundaryW', look: 'open', opaque: false },
  { ...wall(-20, -25, 3, -25), id: 'roadBoundaryS', look: 'open', opaque: false },
  { ...wall(3, -25, 3, -12), id: 'roadBoundaryE', look: 'open', opaque: false },
  { id: 'getawayVan', pos: vec3(-8.2, 1.1, -16.8), size: vec3(4.4, 2.2, 2.1), kind: 'prop' }, // Fluchtwagen am Straßenrand
  // Tresor-Regale
  { pos: vec3(-4.5, 1, 7), size: vec3(1, 2, 6), kind: 'prop' },
  { pos: vec3(4.5, 1, 7), size: vec3(1, 2, 6), kind: 'prop' },
];

export const GREYBOX_MISSION: MissionDefinition = {
  id: 'm01-lindenhof',
  name: 'Filiale Lindenhof',
  playerStart: vec3(-13, 1, -14.5), // im Hinterhof vor dem Hinterausgang
  ambientLight: 0.3,
  lightZones: [
    { pos: vec3(0, 1.5, -1), size: vec3(8, 4, 5), level: 1 }, // beleuchteter Bereich vor dem Tresor
    { pos: vec3(10.5, 1.5, -6), size: vec3(5, 4, 5), level: 0.9 }, // Schreibtischlampe
    { pos: vec3(0, 1.5, 7), size: vec3(12, 4, 10), level: 0.8 }, // Tresorraum
    { pos: vec3(10.5, 1.5, 9), size: vec3(8, 4, 6), level: 0.6 }, // Monitorschein im Sicherheitsraum
  ],
  objectives: [
    { id: 'keycard', label: 'Schlüsselkarte finden (Büro oder Schalter)' },
    { id: 'vault', label: 'Tresortür öffnen' },
    { id: 'loot', label: 'Beute zum Fluchtpunkt bringen' },
    { id: 'cams', label: 'Kameras im Sicherheitsraum abschalten', optional: true },
    { id: 'gold', label: 'Goldtasche sichern', optional: true },
    { id: 'boxes', label: 'Schließfächer aufbohren', optional: true },
    { id: 'art', label: 'Gemälde aus dem Büro sichern', optional: true },
  ],
  loadout: ['drill', 'zipties'],
  emergencyLight: 0.08,
  lasers: [
    // Tresor-Eingang: fester Strahl auf Hüfthöhe – geduckt passt man darunter durch
    { id: 'laserVault', a: vec3(-5.85, 1.2, 3.5), b: vec3(5.85, 1.2, 3.5) },
    // vor dem Gold: tiefer, blinkender Strahl – Timing abpassen oder Strom abschalten
    { id: 'laserGold', a: vec3(-3.95, 0.35, 9.5), b: vec3(3.95, 0.35, 9.5), onTime: 2, offTime: 1.5 },
  ],
  maxPagers: 2,
  blocks,
  interactables: [
    {
      id: 'officeDoor', label: 'Bürotür öffnen', pos: vec3(5, 1.2, -5.25), radius: 2.2, holdTime: 0.6, noiseRadius: 4,
      effect: { open: 'officeDoor' },
    },
    {
      id: 'secDoor', label: 'Schloss knacken (Dietrich)', pos: vec3(9.75, 1.2, 2), radius: 2.2, holdTime: 0.4,
      effect: { open: 'secDoor', lockpick: { pins: 3 } },
    },
    {
      // Sicherungskasten an der Bürowand (Hallenseite)
      id: 'powerBox', label: 'Strom abschalten', pos: vec3(4.75, 1.3, -9.5), radius: 2, holdTime: 2, noiseRadius: 3,
      effect: { cutPower: true },
    },
    {
      id: 'boxes', label: 'Bohrer an Schließfächern ansetzen', pos: vec3(3.9, 1.2, 5.2), radius: 2, holdTime: 1.5,
      requires: 'drill',
      effect: {
        drill: { duration: 30 },
        spawnLoot: [{ kind: 'bonds', value: 15000 }, { kind: 'jewelry', value: 20000 }],
        completes: 'boxes',
      },
    },
    {
      id: 'painting', label: 'Gemälde abhängen', pos: vec3(14.5, 1.5, -6), radius: 2, holdTime: 2.5,
      effect: { loot: 30000, bagKind: 'painting', completes: 'art' },
    },
    {
      id: 'monitors', label: 'Kameras abschalten', pos: vec3(12, 1.1, 10), radius: 2, holdTime: 3,
      effect: { disableCameras: true, completes: 'cams' },
    },
    {
      id: 'keycard', label: 'Schlüsselkarte nehmen', pos: vec3(10.5, 0.9, -6), radius: 2, holdTime: 0.4,
      // Variation: Schreibtisch, Aktenschrank oder Kassenschublade hinter dem Schaltertresen
      altPositions: [vec3(14, 1.2, -10.1), vec3(-10.5, 0.9, 0.7)],
      effect: { give: 'keycard', completes: 'keycard' },
    },
    {
      id: 'vaultDoor', label: 'Tresortür entriegeln', pos: vec3(0, 1.2, 1.7), radius: 2.4, holdTime: 4,
      requires: 'keycard', noiseRadius: 5, effect: { timelock: { duration: 45 }, open: 'vaultDoor', completes: 'vault' },
    },
    {
      id: 'cashA', label: 'Bargeld einpacken', pos: vec3(-3.8, 1, 6), radius: 2, holdTime: 2,
      effect: { loot: 25000, completes: 'loot' },
    },
    {
      id: 'cashB', label: 'Bargeld einpacken', pos: vec3(3.8, 1, 8), radius: 2, holdTime: 2,
      effect: { loot: 25000, completes: 'loot' },
    },
    {
      id: 'gold', label: 'Goldbarren einpacken', pos: vec3(0, 0.6, 11), radius: 2, holdTime: 3, noiseRadius: 3,
      effect: { loot: 60000, bagKind: 'gold', completes: 'gold' },
    },
  ],
  guards: [
    {
      id: 'Wache Halle',
      pos: vec3(-11, 0, -2),
      waypoints: [vec3(-11, 0, -2), vec3(3, 0, -2), vec3(3, 0, -9), vec3(-4, 0, -9)],
      altRoutes: [
        [vec3(3, 0, -9), vec3(3, 0, -2), vec3(-11, 0, -2), vec3(-4, 0, -2), vec3(-4, 0, -9)], // gegenläufig, schräg zur Wartebank (Blick nicht in den Hof)
        [vec3(-4, 0, -3), vec3(-6, 0, -9), vec3(-4, 0, -10), vec3(2, 0, -4)], // Diagonale durch die Halle
      ],
    },
    {
      id: 'Wache Büro',
      pos: vec3(8, 0, -2),
      waypoints: [vec3(8, 0, -2), vec3(13, 0, -2), vec3(13, 0, -9), vec3(8, 0, -9)],
      altRoutes: [[vec3(8, 0, -9), vec3(13, 0, -9), vec3(13, 0, -2), vec3(8, 0, -2)]], // gegenläufig
    },
  ],
  cameras: [
    // Ecke der Halle, schwenkt über Wartebereich und Hallenmitte. Startpunkt/Fluchtpunkt bleibt
    // außerhalb des Kegels (Schwenk 79°–131°, Kegelrand max. ~165°, Start liegt bei ~172°), damit man sich orientieren kann.
    { id: 'Kamera Halle', pos: vec3(-14.6, 2.7, 1.6), yaw: (105 * Math.PI) / 180, pitch: 0.35, sweep: 0.9, sweepSpeed: 0.5 },
    // an der Bürowand, überwacht die Tresortür
    { id: 'Kamera Tresor', pos: vec3(4.75, 2.7, 0.5), yaw: -Math.PI / 2 - 0.25, pitch: 0.4, sweep: 0.8, sweepSpeed: 0.6 },
  ],
  civilians: [
    // Reinigungskraft dreht ihre Runde im hinteren Teil der Halle
    { id: 'Reinigungskraft', pos: vec3(0, 0, -10.5), waypoints: [vec3(0, 0, -10.5), vec3(3.5, 0, -10.5), vec3(3.5, 0, -4), vec3(0, 0, -4)] },
    // Nachtschicht am Monitorpult, blickt auf die Monitorwand (+z)
    { id: 'Operator', pos: vec3(12, 0, 9.4), yaw: 0 },
  ],
  alarmButtons: [
    vec3(-9, 0, 1.1), // unter dem Schaltertresen
    vec3(13.5, 0, 9.6), // am Monitorpult
  ],
  police: {
    entries: [vec3(3.3, 0, -10.9), vec3(-13.9, 0, -7)], // Haupteingang, Seiteneingang
    ways: [{ from: vec3(3.3, 0, -20.5), door: 'mainDoor' }, { from: vec3(-23, 0, -7), door: 'sideDoor' }],
    arrival: 20,
  },
  extraction: { pos: vec3(-11.4, 0, -16.8), radius: 2 }, // hinter den Hecktüren des Fluchtwagens
};
