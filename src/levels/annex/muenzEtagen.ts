import { placeAnnex, type Annex } from '../../core/annex';
import { glass, open, withOpenings } from '../../core/facade';
import { vec3 } from '../../core/math';
import type { StairDef } from '../../core/storeys';
import { item, stairwell, wallKit } from '../kit';

/**
 * Münzamt auf drei Ebenen, verbunden durch das Treppenhaus hinter dem Plattenlager.
 * Obergeschoss: Brandls Sonderkommission, Stempelkammer und Münzkabinett. Keller: Schmelze und Barrenkammer.
 * Kette: Treppenhaus knacken → oben Akte und Schmelzkarte aus der Sonderkommission, Gussform aus der Stempelkammer
 * → unten Altgold aus der Barrenkammer → selbst Barren gießen (50 s), solange die Wache auf der anderen Seite ist.
 *
 *   oben  z=14 ┌─────────┬─────────┬ [ ]┐     unten  z=14 ┌──[ ]──────┬────────┐
 *              │ Stempel │ Münzen  [    │                 │  Schmelze │ Barren │
 *         z=6  ├──[ ]────┴─────────┤Flur│                 │           ▓        │
 *              │ Sonderkommission  [    │                 │  ▭ Ofen ▭ │        │
 *         z=-2 └───────────────────┴────┘            z=-2 └───────────┴────────┘
 *            x=-13       -5         4   10              x=-13         2       10
 */
export const MUENZ_UP = 5;
export const MUENZ_DOWN = -4.2;
const { wall, door, floor } = wallKit(3.6);

export const MUENZ_TREPPE: Annex & { stairs: StairDef[]; width: number } = stairwell({ x: -13, z: 14, up: MUENZ_UP, down: MUENZ_DOWN, surface: 'security', house: 4.5, upGap: open(6.2, 7.8), downGap: { from: -7, to: -5.4, door: 'schmelzeDoor' } });

const OBEN: Annex = {
  objectives: [{ id: 'akte', label: 'Ermittlungsakte aus dem Obergeschoss holen' }],
  blocks: [
    floor(-13, 22, 4, 30, 'carpet'), floor(-13, 14, -5, 22, 'concrete'), floor(-5, 14, 4, 22, 'carpet-plum'), floor(4, 14, 10, 30, 'marble'),
    ...withOpenings(wall(-13, 14, -13, 30), glass(24, 28)),
    ...withOpenings(wall(-13, 30, 10, 30), glass(-11, -6), glass(-3, 2)),
    wall(10, 14, 10, 30),
    wall(4, 14, 4, 17.2), wall(4, 18.8, 4, 25.2), wall(4, 26.8, 4, 30), wall(-13, 22, -9.8, 22), wall(-8.2, 22, 4, 22), wall(-5, 14, -5, 22),
    door('kabinettDoor', 4, 18, 'z', 1.6), door('sokoDoor', 4, 26, 'z', 1.6), door('stempelDoor', -9, 22, 'x', 1.6, 'security'),
    // Sonderkommission
    item('fallwand', -2.4, 22.35, 5, 2.3, 0.3), item('schreibtisch', -9, 27.2, 2.2, 0.8, 1.1, { face: 'n' }), item('schreibtisch', -4.6, 27.2, 2.2, 0.8, 1.1, { face: 'n' }), item('schreibtisch', 0, 27.2, 2.2, 0.8, 1.1, { face: 'n' }),
    item('tresor', 3.2, 29.3, 1, 1.5, 0.9), item('aktenregal', -12.6, 23.4, 0.5, 2.2, 2),
    // Stempelkammer
    item('schliessfaecher', -12.6, 17.6, 0.5, 2.6, 5), item('werkbank', -8, 14.7, 3, 0.9, 0.9), item('aktenregal', -5.45, 18.6, 0.5, 2.2, 3),
    // Münzkabinett
    item('vitrine', -2.8, 18, 1.8, 1.1, 0.9), item('vitrine', 0.8, 18, 1.8, 1.1, 0.9), item('sofa', -1, 21.3, 2.2, 0.8, 0.9), item('schliessfaecher', -1, 14.45, 5, 2.4, 0.5),
  ],
  interactables: [
    { id: 'sokoDoor', label: 'Sonderkommission knacken (Dietrich)', pos: vec3(4, 1.2, 26), radius: 2, holdTime: 0.4, effect: { open: 'sokoDoor', lockpick: { pins: 5 } } },
    { id: 'sokoAkte', label: 'Ermittlungsakte „Vandenberg“ nehmen', pos: vec3(-0.5, 1, 27.1), radius: 2, holdTime: 1.5, altPositions: [vec3(-5.1, 1, 27.1), vec3(-9.5, 1, 27.1)], show: 'bonds', effect: { give: 'akte', completes: 'akte' } },
    { id: 'schmelzkarte', label: 'Panzerschrank öffnen und Schmelzkarte nehmen', pos: vec3(3.1, 1, 28.8), radius: 2, holdTime: 6, noiseRadius: 5, show: 'none', effect: { give: 'schmelzkarte' } },
    { id: 'stempelDoor', label: 'Stempelkammer knacken (Dietrich)', pos: vec3(-9, 1.2, 22), radius: 2, holdTime: 0.4, effect: { open: 'stempelDoor', lockpick: { pins: 4 } } },
    { id: 'gussform', label: 'Gussform nehmen', pos: vec3(-8, 1.05, 15), radius: 2, holdTime: 1.5, show: 'none', effect: { give: 'gussform' } },
    { id: 'praegung', label: 'Prägestempel einpacken', pos: vec3(-12.2, 1.2, 17.6), radius: 2, holdTime: 3, show: 'none', effect: { loot: 40000, bagKind: 'bonds' } },
    { id: 'kabinettDoor', label: 'Münzkabinett knacken (Dietrich)', pos: vec3(4, 1.2, 18), radius: 2, holdTime: 0.4, effect: { open: 'kabinettDoor', lockpick: { pins: 4 } } },
    { id: 'muenzen1', label: 'Vitrine', pos: vec3(-2.8, 1.1, 18), radius: 1.9, holdTime: 1, effect: { glassCase: {}, loot: 35000, bagKind: 'jewelry' } },
    { id: 'muenzen2', label: 'Vitrine', pos: vec3(0.8, 1.1, 18), radius: 1.9, holdTime: 1, effect: { glassCase: {}, loot: 35000, bagKind: 'jewelry' } },
  ],
  guards: [
    { id: 'Ermittler', pos: vec3(7, 0, 28.5), waypoints: [vec3(7, 0, 28.5), vec3(7, 0, 16)] },
    { id: 'Aktenwache', pos: vec3(-11, 0, 24.6), waypoints: [vec3(-11, 0, 24.6), vec3(2, 0, 24.6)], minDifficulty: 'hard' },
  ],
  cameras: [{ id: 'Kamera Obergeschoss', pos: vec3(9.6, 3.2, 29.6), yaw: -Math.PI * 0.85, pitch: 0.45, sweep: 0.4, sweepSpeed: 0.4 }],
  sweepers: [{ id: 'Bewegungsmelder Münzkabinett', kind: 'motion', path: [vec3(-1, 0, 16.2)], speed: 0, radius: 1.6, height: 3.4, powered: true, minDifficulty: 'hard' }],
  lightZones: [
    { pos: vec3(-4.5, 1.5, 26), size: vec3(17, 4, 8), level: 0.45 }, { pos: vec3(-9, 1.5, 18), size: vec3(8, 4, 8), level: 0.3 }, { pos: vec3(-0.5, 1.5, 18), size: vec3(9, 4, 8), level: 0.35 }, { pos: vec3(7, 1.5, 22), size: vec3(6, 4, 16), level: 0.6 },
  ],
};

const UNTEN: Annex = {
  objectives: [{ id: 'guss', label: 'In der Schmelze eigene Barren gießen', optional: true }],
  blocks: [
    floor(-13, 14, 2, 30, 'concrete'), floor(2, 14, 10, 30, 'security'),
    wall(-13, 14, -13, 30), wall(-13, 30, 10, 30), wall(10, 14, 10, 30), wall(2, 14, 2, 20.8), wall(2, 23.2, 2, 30),
    { id: 'barrenDoor', pos: vec3(2, 1.8, 22), size: vec3(0.5, 3.6, 2.4), kind: 'door', vault: true },
    item('schmelzofen', -8, 28.6, 4.6, 2.7, 2.2), item('giessbett', -2.4, 27.4, 3.4, 0.9, 1.5), item('kisten', -12.2, 22, 1.2, 1.3, 4), item('werkbank', -0.6, 14.7, 3, 0.9, 0.9), item('stuetze', -5, 21, 0.5, 3.4, 0.5),
    item('goldregal', 9.5, 22, 0.7, 2.1, 5), item('kisten', 6, 29.2, 4, 1.2, 1.1), item('schliessfaecher', 6, 14.45, 6, 2.6, 0.5),
  ],
  interactables: [
    { id: 'schmelzeDoor', label: 'Schmelze öffnen (Schmelzkarte)', pos: vec3(-6.2, 1.2, 14), radius: 2, holdTime: 1, requires: 'schmelzkarte', effect: { open: 'schmelzeDoor' } },
    { id: 'barrenDoor', label: 'Barrenkammer hacken', pos: vec3(1.7, 1.3, 23.8), radius: 1.9, holdTime: 1, show: 'terminal', effect: { hack: { nodes: 5 }, open: 'barrenDoor' } },
    { id: 'altgold', label: 'Altgold zum Schmelzen nehmen', pos: vec3(6, 1.3, 28.6), radius: 2, holdTime: 3, show: 'none', effect: { give: 'altgold' } },
    { id: 'feingold', label: 'Feingold einpacken', pos: vec3(9.1, 1.1, 22), radius: 2, holdTime: 3, show: 'none', effect: { loot: 50000, bagKind: 'gold' } },
    { id: 'formEin', label: 'Gussform einsetzen', pos: vec3(-2.4, 1, 26.8), radius: 2, holdTime: 2, requires: 'gussform', show: 'none', effect: { give: 'formDrin' } },
    {
      id: 'guss', label: 'Altgold einfüllen und gießen', pos: vec3(-6.6, 1.2, 27.2), radius: 2, holdTime: 3, requires: ['formDrin', 'altgold'], show: 'none',
      effect: { timelock: { duration: 50, label: 'Guss' }, spawnLoot: [{ kind: 'gold', value: 60000, objective: 'guss' }, { kind: 'gold', value: 60000, objective: 'guss' }] },
    },
  ],
  guards: [
    { id: 'Schmelzwache', pos: vec3(-10.4, 0, 18), waypoints: [vec3(-10.4, 0, 18), vec3(-10.4, 0, 25.6), vec3(0, 0, 25), vec3(0, 0, 18)] },
    { id: 'Barrenwache', pos: vec3(5, 0, 18), waypoints: [vec3(5, 0, 18), vec3(5, 0, 26)], minDifficulty: 'pro' },
  ],
  cameras: [{ id: 'Kamera Schmelze', pos: vec3(1.6, 3.2, 14.4), yaw: -Math.PI * 0.2, pitch: 0.5, sweep: 0.5, sweepSpeed: 0.4, minDifficulty: 'hard' }],
  civilians: [{ id: 'Schmelzer', pos: vec3(-4.6, 0, 24.4), waypoints: [vec3(-4.6, 0, 24.4), vec3(-11, 0, 26.4)] }],
  // Das Gebläse des Ofens übertönt Schritte und Werkzeug
  noiseMasks: [{ pos: vec3(-5.5, 0, 22), size: vec3(15, 4, 16), sensors: 'pressen' }],
  lightZones: [
    { pos: vec3(-5.5, 1.5, 18), size: vec3(15, 4, 8), level: 0.35 }, { pos: vec3(-5.5, 1.5, 26), size: vec3(15, 4, 8), level: 0.65 }, { pos: vec3(6, 1.5, 22), size: vec3(8, 4, 16), level: 0.45 },
  ],
};

export const TREPPEN_DOOR: NonNullable<Annex['interactables']>[number] =
  { id: 'treppenDoor', label: 'Treppenhaus knacken (Dietrich)', pos: vec3(-8, 1.2, 14), radius: 2, holdTime: 0.4, effect: { open: 'treppenDoor', lockpick: { pins: 4 } } };
export const MUENZ_OBEN = placeAnnex(OBEN, { y: MUENZ_UP, mirrorZ: 28 });
export const MUENZ_KELLER = placeAnnex(UNTEN, { y: MUENZ_DOWN, mirrorZ: 28 });
