import { entrance, glass, withOpenings } from '../core/facade';
import { vec3 } from '../core/math';
import type { Block, MissionDefinition } from '../core/mission';
import { item, sign, wallKit } from './kit';

/**
 * Mittlerer Überfall „Werttransport-Depot West“: Garage der Geldtransporter, Zählraum und Tresor (Straße im Süden = −z).
 *
 *             z=26 ┌──── Zählraum ────┬ Leitstand ┬ Tresorraum ┐
 *                  │ ~~~ Laser ~~~    │           │            │
 *             z=17 ├───── Tür ────────┴── Tür ────┴─[Tresor]───┤
 *             z=14 ├─── Schleuse ───── Flur ───────────────────┤
 *   Hof ─[Hintertür]  Garage               [ Büro              │
 *  (Start, Wagen)  │  ▭ Transporter ▭      ├─── offen ─────────┤ z=8
 *             z=0  └───────────────────────┴ Empfang ─[Haupteingang]
 *      x=-26     x=-16                    x=2                 x=16
 */
const H = 4;
const { wall, floor, edge, door } = wallKit(H);

const blocks: Block[] = [
  floor(-16, 0, 2, 14, 'concrete'), floor(2, 0, 16, 8, 'tiles'), floor(2, 8, 16, 14, 'carpet'), floor(-16, 14, 16, 17, 'concrete'),
  floor(-16, 17, 0, 26, 'tiles'), floor(0, 17, 5, 26, 'carpet'), floor(5, 17, 16, 26, 'security'),
  { id: 'roadFloorS', pos: vec3(-2, -0.1, -7), size: vec3(48, 0.2, 14), kind: 'floor' },
  { id: 'roadFloorW', pos: vec3(-21, -0.1, 8), size: vec3(10, 0.2, 16), kind: 'floor' },
  ...withOpenings(wall(-16, 0, 16, 0), glass(3.4, 7), entrance(8, 10), glass(11, 14.6)),
  wall(-16, 0, -16, 11), wall(-16, 12.5, -16, 26), door('backDoor', -16, 11.75, 'z'),
  ...withOpenings(wall(16, 0, 16, 26), glass(2, 6), glass(9.4, 12.6)),
  wall(-16, 26, 16, 26),
  wall(2, 0, 2, 10), wall(2, 11.5, 2, 14), door('bueroDoor', 2, 10.75, 'z'),
  wall(2, 8, 11.6, 8), wall(13.4, 8, 16, 8),
  wall(-16, 14, -8, 14), wall(-6.4, 14, 16, 14), door('schleusenDoor', -7.2, 14, 'x', 1.6, 'security'),
  wall(-16, 17, -9, 17), wall(-7.4, 17, 1.8, 17), wall(3.3, 17, 9.5, 17), wall(11.5, 17, 16, 17),
  door('zaehlDoor', -8.2, 17, 'x', 1.6), door('leitDoor', 2.55, 17, 'x'),
  { id: 'vaultDoor', pos: vec3(10.5, H / 2, 17), size: vec3(2, H, 0.5), kind: 'vaultDoor' },
  wall(0, 17, 0, 26), wall(5, 17, 5, 26),
  // Garage
  item('rolltor', -12.4, -0.24, 3.6, 3.2, 0.14, { face: 's', text: '1' }), item('rolltor', -7.4, -0.24, 3.6, 3.2, 0.14, { face: 's', text: '2' }), item('rolltor', -12.4, 0.24, 3.6, 3.2, 0.14, { face: 'n' }), item('rolltor', -7.4, 0.24, 3.6, 3.2, 0.14, { face: 'n' }),
  item('transporter', -12.4, 4.6, 2.3, 2.6, 5.6, { face: 's' }), item('transporter', -7.4, 4.6, 2.3, 2.6, 5.6, { face: 's' }), item('werkbank', -1, 13.3, 3.4, 0.9, 0.9),
  item('kisten', 0.4, 2, 2, 1.4, 2.4), item('stuetze', -3.4, 7, 0.4, H, 0.4),
  // Empfang und Büro
  item('theke', 5.4, 5.4, 4, 1.1, 0.8, { face: 's' }), item('sofa', 15.2, 3.6, 0.9, 0.9, 2.4), item('pflanze', 2.8, 7.2, 0.9, 1.7, 0.9), item('pflanze', 15.3, 6, 0.9, 1.7, 0.9),
  item('schreibtisch', 7, 11, 2.4, 0.8, 1.1, { face: 'n' }), item('aktenregal', 11.4, 13.6, 5, 2.2, 0.5), item('schreibtisch', 14.8, 10.4, 1.1, 0.8, 2),
  // Zählraum, Leitstand, Tresorraum
  item('notenregal', -8, 25.5, 9, 2.2, 0.8), item('notenstapel', -13, 23, 2.6, 1.1, 1.3), item('notenstapel', -3.6, 23, 2.6, 1.1, 1.3), item('werkbank', -15.4, 19.6, 0.9, 0.9, 2),
  item('konsole', 2.5, 25.3, 3.4, 1.1, 0.9, { face: 's' }), item('serverschrank', 4.6, 21, 0.6, 2.2, 3),
  item('goldregal', 15.5, 21.6, 0.7, 2.1, 5), item('schliessfaecher', 10.4, 25.7, 7, 2.6, 0.5), item('notenstapel', 7, 22.6, 1.4, 1.1, 2.6),
  { id: 'getawayVan', pos: vec3(-23.4, 1.1, 7), size: vec3(2.1, 2.2, 4.4), kind: 'prop' },
  sign('WERTTRANSPORT DEPOT WEST', 9, 4.55, -0.2, 7),
  edge('W', -26, -14, -26, 16), edge('S', -26, -14, 22, -14), edge('E', 22, -14, 22, 0), edge('N', -26, 16, -16, 16), edge('NE', 16, 0, 22, 0),
];

export const DEPOT_MISSION: MissionDefinition = {
  id: 's08-depot',
  name: 'Werttransport-Depot West',
  playerStart: vec3(-20.6, 1, 1),
  ambientLight: 0.14,
  emergencyLight: 0.12,
  lightZones: [
    { pos: vec3(-7, 1.5, 7), size: vec3(18, 4, 14), level: 0.5 },
    { pos: vec3(9, 1.5, 4), size: vec3(14, 4, 8), level: 0.7 },
    { pos: vec3(9, 1.5, 11), size: vec3(14, 4, 6), level: 0.4 },
    { pos: vec3(0, 1.5, 15.5), size: vec3(32, 4, 3), level: 0.6 },
    { pos: vec3(-8, 1.5, 21.5), size: vec3(16, 4, 9), level: 0.75 },
    { pos: vec3(2.5, 1.5, 21.5), size: vec3(5, 4, 9), level: 0.45 },
    { pos: vec3(10.5, 1.5, 21.5), size: vec3(11, 4, 9), level: 0.5 },
  ],
  objectives: [
    { id: 'zaehlgeld', label: 'Gezähltes Bargeld aus dem Zählraum sichern' },
    { id: 'gold', label: 'Tresorraum hacken und Gold sichern', optional: true },
    { id: 'cams', label: 'Kameras im Leitstand abschalten', optional: true },
  ],
  loadout: ['zipties', 'silencer', 'armor'],
  blocks,
  interactables: [
    { id: 'backDoor', label: 'Hintertür knacken (Dietrich)', pos: vec3(-16, 1.2, 11.75), radius: 2.2, holdTime: 0.4, effect: { open: 'backDoor', lockpick: { pins: 3 } } },
    { id: 'bueroDoor', label: 'Büro knacken (Dietrich)', pos: vec3(2, 1.2, 10.75), radius: 2, holdTime: 0.4, effect: { open: 'bueroDoor', lockpick: { pins: 3 } } },
    { id: 'keycard', label: 'Schlüsselkarte nehmen', pos: vec3(7, 0.9, 11), radius: 2, holdTime: 0.4, altPositions: [vec3(14.8, 0.9, 10.4), vec3(5.4, 1.2, 5.4)], effect: { give: 'keycard' } },
    { id: 'schleusenDoor', label: 'Schleuse öffnen (Schlüsselkarte)', pos: vec3(-7.2, 1.2, 14), radius: 2, holdTime: 1.5, requires: 'keycard', effect: { open: 'schleusenDoor' } },
    { id: 'zaehlDoor', label: 'Zählraum knacken (Dietrich)', pos: vec3(-8.2, 1.2, 17), radius: 2, holdTime: 0.4, effect: { open: 'zaehlDoor', lockpick: { pins: 4 } } },
    { id: 'leitDoor', label: 'Leitstand knacken (Dietrich)', pos: vec3(2.55, 1.2, 17), radius: 2, holdTime: 0.4, effect: { open: 'leitDoor', lockpick: { pins: 3 } } },
    { id: 'monitors', label: 'Kameras abschalten', pos: vec3(1.8, 1.1, 24.8), radius: 1.8, holdTime: 3, show: 'none', effect: { disableCameras: true, completes: 'cams' } },
    { id: 'lichtgitter', label: 'Lichtschranken im Zählraum abschalten', pos: vec3(3.4, 1.1, 24.8), radius: 1.8, holdTime: 3, show: 'none', effect: { disableLasers: ['Gitter tief', 'Gitter hoch'] } },
    { id: 'vaultTerminal', label: 'Tresorelektronik hacken', pos: vec3(8.6, 1.3, 16.7), radius: 1.9, holdTime: 1, show: 'terminal', effect: { hack: { nodes: 5 }, open: 'vaultDoor' } },
    { id: 'geld1', label: 'Geldbündel einpacken', pos: vec3(-13, 1.1, 22.5), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 50000, completes: 'zaehlgeld' } },
    { id: 'geld2', label: 'Geldbündel einpacken', pos: vec3(-3.6, 1.1, 22.5), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 50000, completes: 'zaehlgeld' } },
    { id: 'goldRack', label: 'Goldbarren einpacken', pos: vec3(15.1, 1.1, 21.6), radius: 2, holdTime: 3, show: 'none', effect: { loot: 70000, bagKind: 'gold', completes: 'gold' } },
    { id: 'wertpapiere', label: 'Wertpapiere einpacken', pos: vec3(7, 1.1, 22.6), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 30000, bagKind: 'bonds' } },
  ],
  lasers: [
    { id: 'Gitter tief', a: vec3(-15.85, 0.5, 20.9), b: vec3(-0.15, 0.5, 20.9), onTime: 2.4, offTime: 1.8 },
    { id: 'Gitter hoch', a: vec3(-15.85, 1.5, 20.9), b: vec3(-0.15, 1.5, 20.9), onTime: 2.4, offTime: 1.8 },
  ],
  guards: [
    { id: 'Garagenwache', pos: vec3(-14, 0, 9.6), waypoints: [vec3(-14, 0, 9.6), vec3(-2, 0, 10), vec3(-2, 0, 4), vec3(-9.9, 0, 4), vec3(-9.9, 0, 9.6)], altRoutes: [[vec3(-2, 0, 4), vec3(-2, 0, 10), vec3(-14, 0, 9.6), vec3(-9.9, 0, 9.6), vec3(-9.9, 0, 4)]] },
    { id: 'Empfangswache', pos: vec3(9, 0, 3), waypoints: [vec3(9, 0, 3), vec3(12.5, 0, 6), vec3(12.5, 0, 9.6), vec3(9.4, 0, 9.4), vec3(12.5, 0, 9.6), vec3(12.5, 0, 6)] },
    { id: 'Flurwache', pos: vec3(-14, 0, 15.5), waypoints: [vec3(-14, 0, 15.5), vec3(14, 0, 15.5)] },
  ],
  cameras: [
    { id: 'Kamera Garage', pos: vec3(1.65, 3.4, 13.6), yaw: (-Math.PI * 3) / 4, pitch: 0.4, sweep: 0.8, sweepSpeed: 0.4 },
    { id: 'Kamera Zählraum', pos: vec3(-0.35, 3.4, 17.5), yaw: -Math.PI / 4, pitch: 0.4, sweep: 0.6, sweepSpeed: 0.4 },
  ],
  civilians: [{ id: 'Techniker Garage', pos: vec3(-1, 0, 12.2), yaw: 0 }],
  alarmButtons: [vec3(5.4, 0, 6.6), vec3(2.5, 0, 24.4)],
  maxPagers: 2,
  police: { entries: [vec3(9, 0, 1.4), vec3(-14.6, 0, 11.75)], arrival: 32, ways: [{ from: vec3(9, 0, -10.8), door: 'mainDoor' }, { from: vec3(-21.6, 0, 13), door: 'backDoor' }] },
  extraction: { pos: vec3(-23.2, 0, 3.2), radius: 2, loudDelay: 28 },
};
