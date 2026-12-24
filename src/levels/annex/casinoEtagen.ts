import { placeAnnex, type Annex } from '../../core/annex';
import { glass, open, withOpenings } from '../../core/facade';
import { vec3 } from '../../core/math';
import type { StairDef } from '../../core/storeys';
import { item, stairwell, wallKit } from '../kit';

/**
 * Casino auf drei Ebenen, verbunden durch das Treppenhaus im Norden.
 * Obergeschoss: Salon Privé (öffentlich), Direktion und Technikraum. Keller: Chiplager, Laserstrecke und Haupttresor.
 * Kette: oben Direktion knacken → Tresorcode hacken → im Keller Laserstrecke (abpassen oder oben im Technikraum
 * abschalten) → zwei Schlüsselschalter → Zeitschloss am Haupttresor.
 *
 *   oben    z=14 ┌──────[ ]──────┐      unten   z=14 ┌──[ ]──┬──(A)─┬───┬───────┐
 *                │  Salon Privé  │                   │ Chip- [Laser │   │ Haupt-│
 *           z=6  ├──[ ]──┬─[ ]───┤                   │ lager │      [   ▓ tresor│
 *                │Direkt.│Technik│                   │       │      │   │       │
 *           z=-2 └───────┴───────┘              z=-2 └───────┴──(B)─┴───┴───────┘
 *              x=-20    -12     -6                 x=-13    -6     -1   2       8
 */
export const CASINO_UP = 4.2;
export const CASINO_DOWN = -4.2;
const { wall, door, floor } = wallKit(3.6);
const LASERS = ['Laser 1', 'Laser 2', 'Laser 3', 'Laser 4'];
const beam = (i: number, z: number) => ({ id: LASERS[i], a: vec3(-5.85, 0.9, z), b: vec3(-1.15, 0.9, z), onTime: 2.2, offTime: 1.8, phase: i * 0.9 });

export const CASINO_TREPPE: Annex & { stairs: StairDef[] } = stairwell({ x: -20, z: 14, up: CASINO_UP, down: CASINO_DOWN, surface: 'marble', house: 3.6, access: 'public', upGap: open(-13, -11), downGap: { from: -11, to: -9.4, door: 'kellerDoor' } });

const OBEN: Annex = {
  blocks: [
    floor(-20, 14, -6, 22, 'carpet-casino'), floor(-20, 22, -12, 30, 'carpet-plum'), floor(-12, 22, -6, 30, 'security'),
    ...withOpenings(wall(-20, 14, -20, 30), glass(15.5, 20.5), glass(23.5, 28.5)),
    ...withOpenings(wall(-20, 30, -6, 30), glass(-18.5, -13.5)),
    wall(-6, 14, -6, 30),
    wall(-20, 22, -16.8, 22), wall(-15.2, 22, -9.8, 22), wall(-8.2, 22, -6, 22),
    door('direktionDoor', -16, 22, 'x', 1.6), door('technikDoor', -9, 22, 'x', 1.6, 'security'),
    wall(-12, 22, -12, 30),
    item('spieltisch', -16.4, 16.3, 2.8, 0.9, 1.5, { face: 's' }), item('spieltisch', -16.4, 19.1, 2.8, 0.9, 1.5, { face: 's' }), item('spieltisch', -9.4, 18.9, 2.8, 0.9, 1.5, { face: 's' }),
    item('barschrank', -12.6, 21.6, 3.2, 2.2, 0.5, { face: 's' }), item('sofa', -19.4, 18.3, 0.9, 0.9, 2.4),
    item('schreibtisch', -16.4, 27.4, 2.6, 0.8, 1.2, { face: 'n' }), item('aktenregal', -12.4, 26, 0.5, 2.2, 3.4), item('sofa', -19.4, 25, 0.9, 0.9, 2.4), item('tresor', -19.2, 29.4, 1, 1.4, 0.8, { face: 's' }),
    item('serverschrank', -11.5, 26.6, 0.7, 2.2, 3), item('konsole', -8.6, 29.3, 2.6, 1.1, 0.9, { face: 's' }),
  ],
  interactables: [
    { id: 'direktionDoor', label: 'Direktion knacken (Dietrich)', pos: vec3(-16, 1.2, 22), radius: 2, holdTime: 0.4, effect: { open: 'direktionDoor', lockpick: { pins: 4 } } },
    { id: 'direktionPc', label: 'Tresorcode aus dem Rechner ziehen', pos: vec3(-16.4, 1.1, 27.2), radius: 2.2, holdTime: 1, show: 'none', effect: { hack: { nodes: 5 }, give: 'tresorcode' } },
    { id: 'technikDoor', label: 'Technikraum öffnen (Schlüsselkarte)', pos: vec3(-9, 1.2, 22), radius: 2, holdTime: 1, requires: 'keycard', effect: { open: 'technikDoor' } },
    { id: 'laserWartung', label: 'Lichtschranken auf Wartung stellen', pos: vec3(-8.6, 1.2, 28.9), radius: 2, holdTime: 4, show: 'none', effect: { disableLasers: LASERS } },
  ],
  guards: [
    { id: 'Salonwache', pos: vec3(-13.6, 0, 20.4), waypoints: [vec3(-13.6, 0, 20.4), vec3(-13.6, 0, 15.4), vec3(-7.2, 0, 15.8), vec3(-7.2, 0, 20.8)] },
  ],
  cameras: [{ id: 'Kamera Salon', pos: vec3(-6.4, 3.2, 21.6), yaw: -Math.PI * 0.75, pitch: 0.4, sweep: 0.8, sweepSpeed: 0.35 }],
  civilians: [
    { id: 'Croupière', pos: vec3(-16.4, 0, 18.4), yaw: Math.PI },
    { id: 'Stammgast', pos: vec3(-9.4, 0, 17.3), waypoints: [vec3(-9.4, 0, 17.3), vec3(-14, 0, 17.3)] },
  ],
  lightZones: [
    { pos: vec3(-13, 1.5, 18), size: vec3(14, 4, 8), level: 0.85 },
    { pos: vec3(-16, 1.5, 26), size: vec3(8, 4, 8), level: 0.45 },
    { pos: vec3(-9, 1.5, 26), size: vec3(6, 4, 8), level: 0.35 },
  ],
  socialZones: [{ pos: vec3(-13, 0, 18), size: vec3(14, 4, 8.4), access: 'public' }],
};

const UNTEN: Annex = {
  objectives: [{ id: 'haupttresor', label: 'Haupttresor im Keller leeren' }],
  blocks: [
    floor(-13, 14, -6, 30, 'concrete'), floor(-6, 14, 2, 30, 'security'), floor(2, 14, 8, 30, 'marble'),
    wall(-13, 14, -13, 30), wall(-13, 30, 8, 30), wall(8, 14, 8, 30), wall(2, 14, 8, 14),
    wall(-6, 14, -6, 17.2), wall(-6, 18.8, -6, 30), door('vorraumDoor', -6, 18, 'z', 1.6, 'security'),
    wall(-1, 14, -1, 21.2), wall(-1, 22.8, -1, 30), door('tresorGitter', -1, 22, 'z', 1.6, 'security'),
    wall(2, 14, 2, 21), wall(2, 23, 2, 30),
    { id: 'hauptTresor', pos: vec3(2, 1.8, 22), size: vec3(0.5, 3.6, 2), kind: 'door', vault: true },
    // Chiplager
    item('kisten', -12.1, 21, 1.2, 1.5, 3.4), item('kisten', -12.1, 26.6, 1.2, 1.3, 3), item('aktenregal', -6.45, 23.6, 0.5, 2.2, 3.6), item('schreibtisch', -9, 29, 2, 0.8, 1, { face: 's' }),
    item('schliessfaecher', 7.6, 18, 0.5, 2.6, 6), item('schliessfaecher', 7.6, 26, 0.5, 2.6, 6), item('notenstapel', 4.6, 15.6, 2, 1.1, 1.3), item('notenstapel', 4.6, 28.4, 2, 1.1, 1.3), item('goldregal', 7.6, 22, 0.6, 2, 1.8),
  ],
  interactables: [
    { id: 'kellerDoor', label: 'Kellertür knacken (Dietrich)', pos: vec3(-10.2, 1.2, 14), radius: 2, holdTime: 0.4, effect: { open: 'kellerDoor', lockpick: { pins: 4 } } },
    { id: 'chiplager', label: 'Chips mit hohem Wert einstecken', pos: vec3(-9, 1, 28.6), radius: 2, holdTime: 3, show: 'none', effect: { loot: 18000, bagKind: 'cash' } },
    { id: 'vorraumDoor', label: 'Tresorcode eingeben', pos: vec3(-6, 1.2, 18), radius: 2, holdTime: 2, requires: 'tresorcode', effect: { open: 'vorraumDoor' } },
    { id: 'casinoKeyA', label: 'Schlüsselschalter A drehen', pos: vec3(-3.5, 1.3, 14.3), radius: 1.8, holdTime: 0.6, show: 'keyA', effect: { dualKey: { group: 'tresor', window: 14 }, open: 'tresorGitter' } },
    { id: 'casinoKeyB', label: 'Schlüsselschalter B drehen', pos: vec3(-3.5, 1.3, 29.7), radius: 1.8, holdTime: 0.6, show: 'keyB', effect: { dualKey: { group: 'tresor', window: 14 }, open: 'tresorGitter' } },
    { id: 'laserInnen', label: 'Lichtschranken von innen abschalten', pos: vec3(-0.7, 1.3, 19.6), radius: 1.8, holdTime: 1.5, show: 'terminal', effect: { disableLasers: LASERS } },
    { id: 'hauptTresor', label: 'Zeitschloss am Haupttresor starten', pos: vec3(1.7, 1.2, 22), radius: 2, holdTime: 2, requires: 'tresorcode', effect: { timelock: { duration: 40, label: 'Haupttresor' }, open: 'hauptTresor' } },
    { id: 'tresorBar1', label: 'Geldbündel einpacken', pos: vec3(4.6, 1, 16.1), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 55000, bagKind: 'cash', completes: 'haupttresor' } },
    { id: 'tresorBar2', label: 'Geldbündel einpacken', pos: vec3(4.6, 1, 27.9), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 55000, bagKind: 'cash', completes: 'haupttresor' } },
    { id: 'tresorGold', label: 'Goldbarren einpacken', pos: vec3(7.3, 1, 22), radius: 2, holdTime: 3, show: 'none', effect: { loot: 60000, bagKind: 'gold', completes: 'haupttresor' } },
  ],
  lasers: [beam(0, 16.4), beam(1, 20.2), beam(2, 25.2), { ...beam(3, 27.4), minDifficulty: 'hard' }],
  guards: [
    { id: 'Kellerwache', pos: vec3(-9, 0, 26.4), waypoints: [vec3(-9, 0, 26.4), vec3(-9, 0, 16)] },
    { id: 'Tresorwache', pos: vec3(5, 0, 19), waypoints: [vec3(5, 0, 19), vec3(5, 0, 25.6)], minDifficulty: 'pro' },
  ],
  cameras: [{ id: 'Kamera Laserstrecke', pos: vec3(-1.4, 3.2, 29.6), yaw: -Math.PI * 0.85, pitch: 0.4, sweep: 0.4, sweepSpeed: 0.5, minDifficulty: 'hard' }],
  sweepers: [{ id: 'Bewegungsmelder Haupttresor', kind: 'motion', path: [vec3(4.6, 0, 22)], speed: 0, radius: 2, height: 3.4, powered: true, minDifficulty: 'pro' }],
  lightZones: [
    { pos: vec3(-9.5, 1.5, 22), size: vec3(7, 4, 16), level: 0.4 },
    { pos: vec3(-3.5, 1.5, 22), size: vec3(5, 4, 16), level: 0.5 },
    { pos: vec3(3.5, 1.5, 22), size: vec3(9, 4, 16), level: 0.6 },
  ],
};

/** Gebaut wie ein Flügel nördlich von z = 14, dann gespiegelt über und unter den Spielsaal gesetzt. */
export const CASINO_OBEN = placeAnnex(OBEN, { y: CASINO_UP, mirrorZ: 28 });
export const CASINO_KELLER = placeAnnex(UNTEN, { y: CASINO_DOWN, mirrorZ: 28 });
