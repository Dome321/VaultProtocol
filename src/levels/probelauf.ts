import { glass, open, withOpenings } from '../core/facade';
import type { Block, MissionDefinition } from '../core/mission';
import { vec3 } from '../core/math';

/**
 * Übungsmission „Probelauf“ – Greybox-Parcours in sechs Stationen, jede mit Hinweis-Bereich:
 * 1 Bewegung · 2 Licht/Schatten · 3 Takedown + Pager · 4 Dietrich · 5 Beute tragen · 6 Münzwurf · Flucht.
 * Wird nicht in der Kampagne verbucht (`tutorial: true`). Vertrag: docs/vertrag_m5.md (Abschnitt 8)
 *
 *   z=32 ┌───────────┐  Flucht ◎
 *   z=24 ├───[   ]───┤
 *        │  Münzwurf │  Wache blickt Richtung Spieler
 *   z=12 ├───[   ]───┤
 *        │  Beute    │
 *   z=0  ├───[▓▓▓]───┤  Dietrich-Tür
 *        │  Takedown │
 *   z=-10├[ ]────────┤
 *        │ dunkel│hell│  Wache im Licht
 *   z=-22├───[   ]───┤
 *        │  Start    │
 *   z=-32└───────────┘
 *      x=-5        x=5
 */

const H = 3.5;
const T = 0.3;

function wall(x1: number, z1: number, x2: number, z2: number): Block {
  return {
    pos: vec3((x1 + x2) / 2, H / 2, (z1 + z2) / 2),
    size: vec3(Math.max(Math.abs(x2 - x1), T), H, Math.max(Math.abs(z2 - z1), T)),
    kind: 'wall',
  };
}

const blocks: Block[] = [
  { pos: vec3(0, -0.1, 0), size: vec3(10, 0.2, 64), kind: 'floor' },
  { id: 'roadFloorN', pos: vec3(0, -0.1, 36.5), size: vec3(16, 0.2, 9), kind: 'floor' }, // offene Hofeinfahrt Nord (A60)
  ...withOpenings(wall(-5, -32, 5, -32), open(-4.5, 4.5)),
  // Offene Hofeinfahrt am Nordende (Torpfosten bei ±4, freie Ausfahrt auf die Straße)
  wall(-5, 32, -4, 32),
  wall(4, 32, 5, 32),
  { ...wall(-8, 32, -5, 32), id: 'roadBoundaryNW', look: 'open', opaque: false } as Block,
  { ...wall(5, 32, 8, 32), id: 'roadBoundaryNE', look: 'open', opaque: false } as Block,
  { ...wall(-8, 32, -8, 41), id: 'roadBoundaryW', look: 'open', opaque: false } as Block,
  { ...wall(8, 32, 8, 41), id: 'roadBoundaryE', look: 'open', opaque: false } as Block,
  { ...wall(-8, 41, 8, 41), id: 'roadBoundaryN', look: 'open', opaque: false } as Block,
  { id: 'getawayVan', pos: vec3(0, 1.1, 32.8), size: vec3(2.1, 2.2, 4.4), kind: 'prop' },
  ...withOpenings(wall(-5, -32, -5, 32), glass(-31, -23), open(13, 23)),
  ...withOpenings(wall(5, -32, 5, 32), glass(-31, -23), open(13, 23)),
  // Station 1 | 2 (z = −22), Durchgang Mitte
  wall(-5, -22, -1, -22),
  wall(1, -22, 5, -22),
  // Station 2: niedrige Kistenreihe trennt dunkle (links) und helle Seite (rechts)
  { pos: vec3(0, 0.5, -16), size: vec3(0.6, 1, 8), kind: 'prop' },
  // Station 2 | 3 (z = −10), Durchgang links
  wall(-3, -10, 5, -10),
  // Station 3 | 4 (z = 0): Dietrich-Tür in der Mitte
  wall(-5, 0, -1, 0),
  wall(1, 0, 5, 0),
  { id: 'lockDoor', pos: vec3(0, H / 2, 0), size: vec3(2, H, 0.15), kind: 'door' },
  // Station 4: Tisch mit Beute
  { pos: vec3(3.5, 0.45, 6), size: vec3(1.4, 0.9, 1), kind: 'prop' },
  // Station 4 | 5 (z = 12)
  wall(-5, 12, -1, 12),
  wall(1, 12, 5, 12),
  // Station 5: Pfeiler als Deckung
  { pos: vec3(-3, 1.5, 17), size: vec3(1, 3, 1), kind: 'prop' },
  { pos: vec3(3, 1.5, 17), size: vec3(1, 3, 1), kind: 'prop' },
  // Station 5 | Flucht (z = 24)
  wall(-5, 24, -1, 24),
  wall(1, 24, 5, 24),
];

export const PROBELAUF_MISSION: MissionDefinition = {
  id: 'm00-probelauf',
  name: 'Probelauf',
  tutorial: true,
  playerStart: vec3(0, 1, -29),
  objectives: [
    { id: 'door', label: 'Tür mit dem Dietrich öffnen' },
    { id: 'loot', label: 'Übungsbeute zum Fluchtpunkt bringen' },
  ],
  blocks,
  interactables: [
    {
      id: 'lockDoor', label: 'Tür knacken (Dietrich)', pos: vec3(0, 1.2, -0.4), radius: 2.2, holdTime: 0.4,
      effect: { open: 'lockDoor', lockpick: { pins: 2 }, completes: 'door' },
    },
    {
      id: 'loot', label: 'Übungsbeute einpacken', pos: vec3(3.5, 1.05, 6), radius: 2, holdTime: 1.5,
      effect: { loot: 5000, bagKind: 'cash', completes: 'loot' },
    },
  ],
  hints: [
    { id: 'move', pos: vec3(0, 0, -29), radius: 3,
      text: 'WASD bewegen · C ducken · Shift sprinten. Geduckt bist du leise und schwerer zu sehen.' },
    { id: 'light', pos: vec3(0, 0, -20.5), radius: 2.5,
      text: 'Die Wache steht im Licht. Bleib links im Schatten – die Lichtanzeige unten links zeigt, wie sichtbar du bist.' },
    { id: 'takedown', pos: vec3(-3.8, 0, -8.5), radius: 2.2,
      text: 'Schleich dich geduckt von hinten an die Wache und halte F (Takedown). Klingelt ihr Pager: F halten und antworten.' },
    { id: 'lockpick', pos: vec3(0, 0, -2), radius: 2,
      text: 'Verschlossene Tür: F halten, dann F drücken, sobald der Zeiger im grünen Feld steht.' },
    { id: 'loot', pos: vec3(0, 0, 3), radius: 2.5,
      text: 'Beute einpacken (F halten). Mit Tasche bist du langsamer und auffällig – G legt sie ab.' },
    { id: 'throw', pos: vec3(0, 0, 13.5), radius: 2,
      text: 'Die Wache blickt in deine Richtung. Geduckt nach links, dann eine Münze (T) nach rechts hinten werfen – sie dreht sich weg und geht nachsehen.' },
    { id: 'extract', pos: vec3(0, 0, 25.5), radius: 2,
      text: 'Fluchtpunkt: Beute in den Kreis bringen, dann F halten – Abhauen.' },
  ],
  guards: [
    {
      id: 'Wache im Licht', pos: vec3(3, 0, -12),
      waypoints: [vec3(3, 0, -12), vec3(3, 0, -19)],
    },
    {
      id: 'Übungswache', pos: vec3(-2, 0, -5),
      waypoints: [vec3(-2, 0, -5), vec3(3, 0, -5)],
    },
    {
      id: 'Torwache', pos: vec3(0, 0, 19),
      waypoints: [vec3(0, 0, 19), vec3(0, 0, 18.9)],
    },
  ],
  lightZones: [
    { pos: vec3(0, 1.5, -27), size: vec3(10, 3, 10), level: 0.5 },
    { pos: vec3(2.5, 1.5, -16), size: vec3(5, 3, 12), level: 0.9 },
    { pos: vec3(-2.5, 1.5, -16), size: vec3(5, 3, 12), level: 0.08 },
    { pos: vec3(0, 1.5, -5), size: vec3(10, 3, 10), level: 0.3 },
    { pos: vec3(0, 1.5, 6), size: vec3(10, 3, 12), level: 0.5 },
    { pos: vec3(0, 1.5, 18), size: vec3(10, 3, 12), level: 0.35 },
    { pos: vec3(0, 1.5, 28), size: vec3(10, 3, 8), level: 0.6 },
  ],
  ambientLight: 0.1,
  loadout: ['zipties'],
  throwables: 5,
  maxPagers: 3,
  police: { entries: [vec3(0, 0, 29)], arrival: 90, ways: [{ from: vec3(3, 0, 38) }] },
  extraction: { pos: vec3(0, 0, 29), radius: 1.8, loudDelay: 20 },
};
