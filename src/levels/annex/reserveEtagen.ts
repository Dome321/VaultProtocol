import { placeAnnex, type Annex } from '../../core/annex';
import { glass, open, withOpenings } from '../../core/facade';
import { vec3 } from '../../core/math';
import type { StairDef } from '../../core/storeys';
import { item, stairwell, wallKit } from '../kit';

/**
 * Bundesreserve auf drei Ebenen, verbunden durch das Treppenhaus hinter der Flügeltür.
 * Obergeschoss: Archiv, Direktion und Schalterflur. Keller: Panzergang, Laserschleuse und Devisentresor.
 * Kette: Flügeltür → oben Schließplan im Archiv suchen → Direktionsschlüssel aus dem Panzerschrank → beide Schalter
 * im Flur binnen 9 s → im Keller Laserschleuse → Tresorelektronik hacken.
 *
 *   oben  z=16 ┌──────────────┬[ ](A)┐     unten  z=16 ┌──[ ]─┬──────┬──────────────┐
 *              │ Archiv       [      │                 │Panzer│ ║ ║ ║│              │
 *         z=8  ├──────────────┤ Flur │                 │ gang [ Laser▓ Devisentresor│
 *              │ Direktion    [      │                 │      │ ║ ║ ║│              │
 *         z=0  └──────────────┴──(B)─┘            z=0  └──────┴──────┴──────────────┘
 *            x=-8             4      10              x=2      10     15             24
 */
export const RESERVE_UP = 5;
export const RESERVE_DOWN = -4.2;
const { wall, door, floor } = wallKit(3.6);
const LASERS = ['Schleuse 1', 'Schleuse 2', 'Schleuse 3'];
const beam = (i: number, x: number) => ({ id: LASERS[i], a: vec3(x, 0.9, 16.15), b: vec3(x, 0.9, 31.85), onTime: 1.8, offTime: 1.7, phase: i * 0.7 });

export const RESERVE_TREPPE: Annex & { stairs: StairDef[]; width: number } = stairwell({ x: -8, z: 16, up: RESERVE_UP, down: RESERVE_DOWN, surface: 'marble', house: 4.5, access: 'staff', upGap: open(6.2, 7.8), downGap: { from: 5.2, to: 6.8, door: 'kellerDoor' } });

/** Ostwand des Treppenhauses. */
const EAST = -8 + RESERVE_TREPPE.width;

const OBEN: Annex = {
  blocks: [
    floor(-8, 16, 4, 24, 'carpet'), floor(-8, 24, 4, 32, 'carpet-plum'), floor(4, 16, 10, 32, 'marble'),
    ...withOpenings(wall(-8, 16, -8, 32), glass(18, 22), glass(25.5, 30.5)),
    ...withOpenings(wall(-8, 32, 10, 32), glass(-6, 2)),
    wall(10, 16, 10, 32),
    wall(4, 16, 4, 19.2), wall(4, 20.8, 4, 27.2), wall(4, 28.8, 4, 32), wall(-8, 24, 4, 24),
    door('archivDoor', 4, 20, 'z', 1.6), door('direktorDoor', 4, 28, 'z', 1.6),
    item('aktenregal', -6, 19.8, 0.7, 2.3, 4.6), item('aktenregal', -3.4, 19.8, 0.7, 2.3, 4.6), item('aktenregal', -0.8, 19.8, 0.7, 2.3, 4.6), item('schreibtisch', 2.4, 23.1, 2, 0.8, 1, { face: 's' }),
    item('schreibtisch', -3, 29.4, 2.8, 0.8, 1.3, { face: 'n' }), item('sofa', -7.4, 26.4, 0.9, 0.9, 2.4), item('tresor', 1.6, 24.7, 1.1, 1.5, 0.9), item('aktenregal', -3.4, 24.5, 4, 2.3, 0.5),
  ],
  interactables: [
    { id: 'archivDoor', label: 'Archiv knacken (Dietrich)', pos: vec3(4, 1.2, 20), radius: 2, holdTime: 0.4, effect: { open: 'archivDoor', lockpick: { pins: 3 } } },
    { id: 'schliessplan', label: 'Schließplan nehmen', pos: vec3(-4.7, 1.2, 17), radius: 2, holdTime: 1.5, altPositions: [vec3(-7.2, 1.2, 22.6), vec3(2.4, 1, 22.9)], show: 'bonds', effect: { give: 'schliessplan' } },
    { id: 'direktorDoor', label: 'Direktion knacken (Dietrich)', pos: vec3(4, 1.2, 28), radius: 2, holdTime: 0.4, effect: { open: 'direktorDoor', lockpick: { pins: 5 } } },
    { id: 'siegel', label: 'Direktionsschlüssel aus dem Panzerschrank holen', pos: vec3(1.6, 1, 25.2), radius: 2, holdTime: 6, requires: 'schliessplan', show: 'none', effect: { give: 'siegel' } },
    { id: 'schleusenWartung', label: 'Laserschleuse auf Wartung stellen', pos: vec3(-3, 1.1, 29.2), radius: 2.2, holdTime: 1, show: 'none', effect: { hack: { nodes: 5 }, disableLasers: LASERS } },
    { id: 'reserveKeyA', label: 'Schalter A drehen', pos: vec3(9.7, 1.3, 17.6), radius: 1.8, holdTime: 0.6, requires: 'siegel', show: 'keyA', effect: { dualKey: { group: 'tresor', window: 9 }, open: 'schleuse' } },
    { id: 'reserveKeyB', label: 'Schalter B drehen', pos: vec3(9.7, 1.3, 30.4), radius: 1.8, holdTime: 0.6, requires: 'siegel', show: 'keyB', effect: { dualKey: { group: 'tresor', window: 9 }, open: 'schleuse' } },
  ],
  guards: [{ id: 'Flurwache', pos: vec3(7, 0, 30), waypoints: [vec3(7, 0, 30), vec3(7, 0, 18)] }],
  cameras: [{ id: 'Kamera Flur', pos: vec3(9.6, 3.2, 31.6), yaw: -Math.PI * 0.85, pitch: 0.45, sweep: 0.4, sweepSpeed: 0.4 }],
  socialZones: [{ pos: vec3(7, 0, 24), size: vec3(6, 4, 16), access: 'staff' }],
  lightZones: [
    { pos: vec3(-2, 1.5, 20), size: vec3(12, 4, 8), level: 0.35 }, { pos: vec3(-2, 1.5, 28), size: vec3(12, 4, 8), level: 0.45 }, { pos: vec3(7, 1.5, 24), size: vec3(6, 4, 16), level: 0.6 },
  ],
};

const UNTEN: Annex = {
  objectives: [{ id: 'devisen', label: 'Devisentresor im Keller leeren' }],
  blocks: [
    floor(2, 16, 10, 32, 'concrete'), floor(10, 16, 15, 32, 'security'), floor(15, 16, 24, 32, 'marble'),
    wall(2, 16, 2, 32), wall(2, 32, 24, 32), wall(24, 16, 24, 32), wall(EAST, 16, 24, 16),
    wall(10, 16, 10, 23.2), wall(10, 24.8, 10, 32), door('schleuse', 10, 24, 'z', 1.6, 'security'),
    wall(15, 16, 15, 22.8), wall(15, 25.2, 15, 32),
    { id: 'devisenTresor', pos: vec3(15, 1.8, 24), size: vec3(0.5, 3.6, 2.4), kind: 'door', vault: true },
    item('kisten', 2.9, 22, 1.2, 1.4, 4), item('kisten', 2.9, 29, 1.2, 1.2, 3.4), item('aktenregal', 9.6, 29.4, 0.5, 2.2, 3.4),
    item('notenstapel', 18, 17.3, 3, 1.2, 1.4), item('notenstapel', 18, 30.7, 3, 1.2, 1.4), item('goldregal', 23.5, 24, 0.7, 2.1, 5), item('schliessfaecher', 23.6, 18.6, 0.5, 2.6, 4.4), item('schliessfaecher', 23.6, 29.4, 0.5, 2.6, 4.4),
  ],
  interactables: [
    { id: 'kellerDoor', label: 'Kellertür knacken (Dietrich)', pos: vec3(6, 1.2, 16), radius: 2, holdTime: 0.4, effect: { open: 'kellerDoor', lockpick: { pins: 5 } } },
    { id: 'devisenTresor', label: 'Tresorelektronik hacken', pos: vec3(14.7, 1.3, 25.6), radius: 1.9, holdTime: 1, show: 'terminal', effect: { hack: { nodes: 6 }, open: 'devisenTresor' } },
    { id: 'laserAus', label: 'Laserschleuse von innen abschalten', pos: vec3(15.4, 1.3, 26.4), radius: 1.8, holdTime: 1.5, show: 'terminal', effect: { disableLasers: LASERS } },
    { id: 'devisen1', label: 'Devisen einpacken', pos: vec3(18, 1.1, 17.9), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 75000, bagKind: 'cash', completes: 'devisen' } },
    { id: 'devisen2', label: 'Devisen einpacken', pos: vec3(18, 1.1, 30.1), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 75000, bagKind: 'cash', completes: 'devisen' } },
    { id: 'devisenGold', label: 'Goldbarren einpacken', pos: vec3(23.1, 1.1, 24), radius: 2, holdTime: 3, show: 'none', effect: { loot: 90000, bagKind: 'gold', completes: 'devisen' } },
  ],
  lasers: [beam(0, 11.5), { ...beam(1, 12.4), minDifficulty: 'hard' }, beam(2, 13.3)],
  guards: [
    { id: 'Panzergangwache', pos: vec3(6, 0, 30), waypoints: [vec3(6, 0, 30), vec3(6, 0, 18)] },
    { id: 'Devisenwache', pos: vec3(20.5, 0, 20), waypoints: [vec3(20.5, 0, 20), vec3(20.5, 0, 28)], minDifficulty: 'pro' },
  ],
  cameras: [{ id: 'Kamera Schleuse', pos: vec3(14.6, 3.2, 31.6), yaw: -Math.PI * 0.88, pitch: 0.5, sweep: 0.3, sweepSpeed: 0.5, minDifficulty: 'hard' }],
  sweepers: [{ id: 'Bewegungsmelder Devisentresor', kind: 'motion', path: [vec3(18, 0, 24)], speed: 0, radius: 2.2, height: 3.4, powered: true, minDifficulty: 'hard' }],
  lightZones: [
    { pos: vec3(6, 1.5, 24), size: vec3(8, 4, 16), level: 0.4 }, { pos: vec3(12.5, 1.5, 24), size: vec3(5, 4, 16), level: 0.5 }, { pos: vec3(19.5, 1.5, 24), size: vec3(9, 4, 16), level: 0.6 },
  ],
};

/** Gebaut wie ein Flügel nördlich von z = 16, dann gespiegelt über und unter die Halle gesetzt. */
export const NORD_DOOR: NonNullable<Annex['interactables']>[number] =
  { id: 'nordDoor', label: 'Flügeltür knacken (Dietrich)', pos: vec3(7, 1.2, 16), radius: 2, holdTime: 0.4, effect: { open: 'nordDoor', lockpick: { pins: 4 } } };
export const RESERVE_OBEN = placeAnnex(OBEN, { y: RESERVE_UP, mirrorZ: 32 });
export const RESERVE_KELLER = placeAnnex(UNTEN, { y: RESERVE_DOWN, mirrorZ: 32 });
