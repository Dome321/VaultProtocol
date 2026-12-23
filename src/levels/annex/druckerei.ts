import type { Annex } from '../../core/annex';
import { glass, withOpenings } from '../../core/facade';
import { vec3 } from '../../core/math';
import { item, wallKit } from '../kit';

/**
 * Münzamt, Ostflügel: die Gelddruckerei. Statt nur zu stehlen, druckt man selbst.
 * Kette: Druckplatte (Gravuratelier) + Sicherheitspapier (Papierlager) einlegen, Seriennummern im Leitstand
 * freischalten → Druckauftrag starten (läuft 60 s) → frische Banknoten abholen.
 *
 *   z=14 ┌─────────────┬────────────────┐
 *        │ Atelier (Pl)│ Papierlager    │
 *   z=2  ├───[ ]───────┴──(Pult)──[ ]───┤
 *        │  ▭▭▭ Druckmaschine 2 ▭▭▭     │
 *        [                              │
 *        │  ▭▭▭ Druckmaschine 1 ▭▭▭     │
 *   z=-14└──────────────────────────────┘
 *      x=20           28               38
 */
const { wall, door, floor } = wallKit(4.5);

export const DRUCKEREI: Annex = {
  objectives: [{ id: 'druck', label: 'Eigene Banknoten drucken und mitnehmen' }],
  blocks: [
    floor(20, -14, 38, 2, 'security'), floor(20, 2, 28, 14, 'carpet'), floor(28, 2, 38, 14, 'concrete'),
    ...withOpenings(wall(20, -14, 38, -14), glass(23, 35)),
    ...withOpenings(wall(38, -14, 38, 14), glass(-11, -7.6)),
    wall(20, 14, 38, 14),
    wall(20, 2, 23.2, 2), wall(24.8, 2, 32.2, 2), wall(33.8, 2, 38, 2),
    door('atelierDoor', 24, 2, 'x', 1.6), door('papierDoor', 33, 2, 'x', 1.6, 'security'),
    wall(28, 2, 28, 14),
    item('druckmaschine', 27.5, -11, 7, 2.2, 1.9, { face: 'n' }), item('druckmaschine', 27.5, -4.2, 7, 2.2, 1.9, { face: 's' }),
    item('schneidemaschine', 35, -11.4, 2, 1.4, 1.5, { face: 'n' }), item('notenregal', 37.4, -5, 0.8, 2.2, 4), item('konsole', 29, 1.35, 2.6, 1.1, 0.9, { face: 's' }),
    item('werkbank', 22, 13.3, 3, 0.9, 0.9), item('tresor', 26.8, 13.3, 1, 1.5, 0.9), item('schreibtisch', 21, 6.5, 1.2, 0.8, 2.4), item('aktenregal', 27.6, 7.5, 0.5, 2.2, 4),
    item('papierrollen', 37.1, 8, 1.3, 2.4, 9), item('papierrollen', 28.9, 9.4, 1.3, 2.4, 6), item('kisten', 33, 13, 3, 1.3, 1.1),
  ],
  interactables: [
    { id: 'druckDoor', label: 'Druckerei öffnen (Schlüsselkarte)', pos: vec3(20, 1.2, -8.25), radius: 2.2, holdTime: 1, requires: 'keycard', effect: { open: 'druckDoor' } },
    { id: 'atelierDoor', label: 'Gravuratelier knacken (Dietrich)', pos: vec3(24, 1.2, 2), radius: 2, holdTime: 0.4, effect: { open: 'atelierDoor', lockpick: { pins: 5 } } },
    { id: 'gravurplatte', label: 'Panzerschrank öffnen und Druckplatte nehmen', pos: vec3(26.8, 1, 12.8), radius: 2, holdTime: 8, noiseRadius: 5, show: 'none', effect: { give: 'druckplatte' } },
    { id: 'papierDoor', label: 'Papierlager öffnen (Schlüsselkarte)', pos: vec3(33, 1.2, 2), radius: 2, holdTime: 1, requires: 'keycard', effect: { open: 'papierDoor' } },
    { id: 'sicherheitspapier', label: 'Sicherheitspapier nehmen', pos: vec3(36.4, 1.2, 7), radius: 2, holdTime: 3, show: 'none', altPositions: [vec3(29.6, 1.2, 10)], effect: { give: 'papier' } },
    { id: 'seriennummern', label: 'Seriennummern freischalten', pos: vec3(16, 1.1, -12.6), radius: 2, holdTime: 1, show: 'terminal', effect: { hack: { nodes: 4 }, give: 'seriennummern' } },
    { id: 'plateEin', label: 'Druckplatte einlegen', pos: vec3(25.2, 1.2, -5.25), radius: 2, holdTime: 3, requires: 'druckplatte', show: 'none', effect: { give: 'platteDrin' } },
    { id: 'papierEin', label: 'Papier einlegen', pos: vec3(30, 1.2, -5.25), radius: 2, holdTime: 3, requires: 'papier', show: 'none', effect: { give: 'papierDrin' } },
    {
      id: 'druckstart', label: 'Druckauftrag starten', pos: vec3(29, 1.2, 0.95), radius: 2, holdTime: 2, requires: ['platteDrin', 'papierDrin', 'seriennummern'], show: 'none',
      effect: { timelock: { duration: 60, label: 'Druckauftrag' }, spawnLoot: [{ kind: 'cash', value: 70000, objective: 'druck' }, { kind: 'cash', value: 70000, objective: 'druck' }] },
    },
    { id: 'fehldrucke', label: 'Fehldrucke für Sammler einpacken', pos: vec3(36.9, 1.2, -5), radius: 2, holdTime: 2.5, show: 'none', effect: { loot: 40000, bagKind: 'bonds' } },
  ],
  guards: [
    { id: 'Druckaufsicht', pos: vec3(22.2, 0, -7.6), waypoints: [vec3(22.2, 0, -7.6), vec3(33, 0, -7.6), vec3(33, 0, -1), vec3(22.2, 0, -1)] },
    { id: 'Lagerwache', pos: vec3(31, 0, 4), waypoints: [vec3(31, 0, 4), vec3(35.2, 0, 4), vec3(35.2, 0, 11.4), vec3(31, 0, 11.4)], minDifficulty: 'hard' },
  ],
  cameras: [
    { id: 'Kamera Druckerei', pos: vec3(37.6, 4, -13.6), yaw: -Math.PI * 0.25, pitch: 0.45, sweep: 0.8, sweepSpeed: 0.3 },
    { id: 'Kamera Atelier', pos: vec3(20.4, 4, 13.6), yaw: Math.PI * 0.75, pitch: 0.5, sweep: 0.6, sweepSpeed: 0.4, minDifficulty: 'hard' },
  ],
  sweepers: [{ id: 'Bewegungsmelder Atelier', kind: 'motion', path: [vec3(24.4, 0, 8.6)], speed: 0, radius: 2.4, height: 4, powered: true, minDifficulty: 'pro' }],
  civilians: [{ id: 'Drucker', pos: vec3(24, 0, -9), waypoints: [vec3(24, 0, -9), vec3(32, 0, -9)] }, { id: 'Schneiderin', pos: vec3(35, 0, -10), yaw: Math.PI }],
  noiseMasks: [{ pos: vec3(29, 0, -6), size: vec3(18, 4, 16), sensors: 'pressen' }],
  socialZones: [{ pos: vec3(29, 0, -6), size: vec3(18, 4, 16), access: 'staff' }],
  alarmButtons: [vec3(37.4, 0, -8.4)],
  lightZones: [
    { pos: vec3(24.5, 1.5, -6), size: vec3(9, 4, 16), level: 0.75 }, { pos: vec3(33.5, 1.5, -6), size: vec3(9, 4, 16), level: 0.7 },
    { pos: vec3(24, 1.5, 8), size: vec3(8, 4, 12), level: 0.4 }, { pos: vec3(33, 1.5, 8), size: vec3(10, 4, 12), level: 0.35 },
  ],
};
