import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CELL, furnitureById, type VehicleId } from '../../core/headquarters';
import { WALL_ITEM_Y } from '../../core/hqbuild';
import { createCar } from './vehicles';

/**
 * Möbel und Fluchtwagen fürs Hauptquartier. Ursprung = Mitte der Grundfläche auf Bodenhöhe, Rückseite nach −z (Drehung 0),
 * Maße genau nach `FURNITURE` (w·0,5 × h × d·0,5 m). Hängendes sitzt um `WALL_ITEM_Y`, Rückseite an der hinteren Kante.
 * Jedes Modell ist eine Liste kantiger Teile und wird je Farbe zu einem Netz zusammengefasst.
 */

/** Teil: Mitte x, y, z, Maße b, h, t, Farbe; optional Drehung um z bzw. x. */
type Part = [x: number, y: number, z: number, w: number, h: number, d: number, color: string, rz?: number, rx?: number];

const WOOD = '#7a5230';
const DARKWOOD = '#4a3020';
const STEEL = '#8b9096';
const DARK = '#24272b';
const LEATHER = '#5b2f22';
const GREEN = '#1f6b45';
const PAPER = '#e9e1cd';
const YELLOW = '#e8b92a';
const RED = '#b03427';
const BLUE = '#2f5d8a';
/** Farben, die leuchten (Bildschirme, Lampen). */
const GLOW: Record<string, number> = { '#9fe8ff': 1.1, '#ffd9a0': 1.6, '#ff5a3c': 1.2, '#7dffa0': 1.1 };
const GLASS = '#a9c7d6';

/** Plätze an einem Ausstellungsstück: Mitte x, y (Hängendes ab `WALL_ITEM_Y`) und größte Breite. */
export function displaySpots(item: string): [x: number, y: number, width: number][] {
  if (item === 'waffenwand') return [0.47, 0.01, -0.45].flatMap((y): [number, number, number][] => [[-0.74, y, 1.36], [0.74, y, 1.36]]);
  if (item === 'messerbrett') return [[-0.45, 0, 0.46], [0, 0, 0.46], [0.45, 0, 0.46]];
  return [[0, item === 'wandhalter' ? 0.05 : item === 'podest' ? 0.85 : 1.15, 1.36]];
}

const legs = (w: number, d: number, h: number, c: string, t = 0.06): Part[] =>
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]): Part => [sx * (w / 2 - t), h / 2, sz * (d / 2 - t), t, h, t, c]);

const sofa = (w: number, c: string): Part[] => {
  const n = Math.round(w / 0.7);
  const inner = w - 0.4;
  return [
    [0, 0.2, 0, w - 0.06, 0.24, 0.86, c], [0, 0.55, -0.36, w - 0.06, 0.58, 0.2, c],
    [-w / 2 + 0.12, 0.38, 0.02, 0.2, 0.5, 0.88, c], [w / 2 - 0.12, 0.38, 0.02, 0.2, 0.5, 0.88, c],
    ...Array.from({ length: n }, (_, i): Part => [-inner / 2 + (inner / n) * (i + 0.5), 0.4, 0.08, inner / n - 0.03, 0.16, 0.66, '#6d3a2a']),
    ...Array.from({ length: n }, (_, i): Part => [-inner / 2 + (inner / n) * (i + 0.5), 0.62, -0.22, inner / n - 0.04, 0.34, 0.12, '#6d3a2a', 0, -0.15]),
    ...legs(w - 0.1, 0.8, 0.08, DARKWOOD),
  ];
};

const picture = (w: number, h: number, parts: Part[]): Part[] => [
  [0, 0, -0.225, w, h, 0.04, DARKWOOD], [0, 0, -0.2, w - 0.1, h - 0.1, 0.02, PAPER],
  ...parts.map(([x, y, , pw, ph, , c, rz], i): Part => [x, y, -0.187 + i * 0.0015, pw, ph, 0.004, c, rz]),
];

const books = (y: number): Part[] => Array.from({ length: 13 }, (_, i): Part =>
  [-0.62 + i * 0.1, y + 0.13 + ((i * 7) % 4) * 0.012, 0, 0.055 + (i % 3) * 0.012, 0.25 + ((i * 7) % 4) * 0.024, 0.26, [RED, BLUE, PAPER, GREEN, YELLOW, DARK][(i * 5 + Math.round(y * 9)) % 6]]);

const MODELS: Record<string, () => Part[]> = {
  planungstafel: () => [
    [0, 1.15, -0.05, 1.96, 1.3, 0.05, DARKWOOD], [0, 1.15, -0.015, 1.84, 1.18, 0.02, '#b98d5a'],
    [-0.45, 1.3, 0.005, 0.7, 0.5, 0.012, PAPER], [0.4, 1.35, 0.005, 0.5, 0.36, 0.012, '#c9d6e2'], [0.55, 0.85, 0.005, 0.42, 0.3, 0.012, PAPER], [-0.3, 0.8, 0.005, 0.34, 0.24, 0.012, '#d8c27a'],
    [0, 1.2, 0.016, 0.9, 0.012, 0.006, RED, 0.2], [0.15, 1.0, 0.016, 0.8, 0.012, 0.006, RED, -0.5], [-0.45, 1.3, 0.016, 0.03, 0.03, 0.02, RED], [0.42, 1.38, 0.016, 0.03, 0.03, 0.02, RED],
    [-0.85, 0.5, -0.05, 0.07, 1, 0.07, STEEL], [0.85, 0.5, -0.05, 0.07, 1, 0.07, STEEL], [-0.85, 0.03, 0, 0.09, 0.06, 0.46, DARK], [0.85, 0.03, 0, 0.09, 0.06, 0.46, DARK], [0, 0.47, 0.03, 1.8, 0.03, 0.1, DARKWOOD], [0, 1.9, 0.08, 1.4, 0.05, 0.08, DARK],
  ],
  hackerplatz: () => [
    [0, 0.72, 0, 1.94, 0.05, 0.92, DARKWOOD], ...legs(1.9, 0.9, 0.7, DARK),
    [-0.55, 1.08, -0.2, 0.6, 0.38, 0.05, DARK, 0, 0], [0.1, 1.08, -0.25, 0.6, 0.38, 0.05, DARK], [0.72, 1.05, -0.18, 0.44, 0.34, 0.05, DARK],
    [-0.55, 1.08, -0.172, 0.55, 0.33, 0.004, '#7dffa0'], [0.1, 1.08, -0.222, 0.55, 0.33, 0.004, '#9fe8ff'], [0.72, 1.05, -0.152, 0.39, 0.29, 0.004, '#7dffa0'],
    ...[-0.55, 0.1, 0.72].map((x): Part => [x, 0.82, -0.24, 0.08, 0.16, 0.08, DARK]),
    [-0.1, 0.76, 0.18, 0.5, 0.03, 0.17, DARK], [0.35, 0.76, 0.2, 0.07, 0.03, 0.11, STEEL], [0.7, 0.33, -0.1, 0.26, 0.6, 0.55, DARK], [0.7, 0.5, 0.18, 0.2, 0.02, 0.01, '#7dffa0'], [-0.8, 0.8, 0.2, 0.1, 0.11, 0.1, RED], [0, 1.36, -0.3, 1.6, 0.05, 0.14, DARK],
  ],
  werkbank: () => [
    [0, 0.88, 0, 1.96, 0.08, 0.94, WOOD], ...legs(1.9, 0.9, 0.84, STEEL, 0.09), [0, 0.3, 0, 1.8, 0.04, 0.8, STEEL], [-0.55, 0.45, 0, 0.5, 0.26, 0.5, RED], [0.3, 0.42, 0, 0.6, 0.2, 0.4, WOOD],
    [0.78, 0.98, 0.3, 0.16, 0.12, 0.3, '#3d6b8f'], [0.78, 1.0, 0.42, 0.2, 0.1, 0.05, STEEL], [-0.6, 0.95, 0.05, 0.4, 0.05, 0.12, DARK], [-0.1, 0.94, 0.2, 0.3, 0.03, 0.04, STEEL, 0, 0], [0.2, 0.95, -0.25, 0.26, 0.05, 0.18, YELLOW],
    [0, 1.02, -0.44, 1.9, 0.16, 0.04, DARKWOOD], [-0.7, 1.03, -0.4, 0.05, 0.13, 0.03, RED], [-0.55, 1.03, -0.4, 0.05, 0.13, 0.03, STEEL], [-0.4, 1.03, -0.4, 0.05, 0.13, 0.03, YELLOW], [0.4, 1.03, -0.4, 0.3, 0.05, 0.03, STEEL],
  ],
  sanischrank: () => [
    [0, 0.95, 0, 0.96, 1.9, 0.44, '#d9dcdc'], [-0.24, 0.98, 0.225, 0.45, 1.74, 0.02, '#f0f1ef'], [0.24, 0.98, 0.225, 0.45, 1.74, 0.02, '#f0f1ef'], [-0.24, 1.35, 0.24, 0.24, 0.08, 0.01, RED], [-0.24, 1.35, 0.24, 0.08, 0.24, 0.012, RED],
    [-0.05, 0.95, 0.25, 0.025, 0.2, 0.03, STEEL], [0.05, 0.95, 0.25, 0.025, 0.2, 0.03, STEEL], [0, 0.05, 0.02, 0.98, 0.1, 0.45, DARK],
  ],
  funkanlage: () => [
    [0, 0.7, 0, 0.94, 1.4, 0.8, '#39443a'], ...[0.35, 0.65, 0.95, 1.22].map((y): Part => [0, y, 0.41, 0.84, 0.24, 0.02, DARK]), ...[-0.3, -0.15, 0, 0.15].map((x): Part => [x, 0.95, 0.43, 0.07, 0.07, 0.03, STEEL]),
    [0.28, 1.22, 0.425, 0.2, 0.14, 0.006, '#ffd9a0'], [-0.2, 1.22, 0.43, 0.3, 0.03, 0.02, STEEL], [-0.2, 0.65, 0.425, 0.4, 0.14, 0.006, '#7dffa0'], [0.3, 0.65, 0.43, 0.1, 0.1, 0.03, STEEL], [0.36, 1.5, -0.3, 0.02, 0.2, 0.02, STEEL], [-0.36, 1.5, -0.3, 0.02, 0.2, 0.02, STEEL], [0, 1.43, 0, 0.98, 0.06, 0.84, DARK],
  ],
  couch: () => sofa(2, LEATHER),
  ecksofa: () => sofa(3, LEATHER),
  sessel: () => [[0, 0.24, 0.05, 0.8, 0.3, 0.76, GREEN], [0, 0.7, -0.34, 0.8, 0.8, 0.18, GREEN], [-0.38, 0.85, -0.2, 0.12, 0.46, 0.2, GREEN], [0.38, 0.85, -0.2, 0.12, 0.46, 0.2, GREEN], [-0.36, 0.45, 0.05, 0.14, 0.26, 0.74, GREEN], [0.36, 0.45, 0.05, 0.14, 0.26, 0.74, GREEN], [0, 0.44, 0.1, 0.56, 0.14, 0.62, '#2a835a'], ...legs(0.76, 0.76, 0.1, DARKWOOD)],
  hocker: () => [[0, 0.71, 0, 0.36, 0.08, 0.36, LEATHER], ...legs(0.36, 0.36, 0.68, STEEL, 0.035), [0, 0.25, 0.14, 0.3, 0.03, 0.03, STEEL], [0, 0.25, -0.14, 0.3, 0.03, 0.03, STEEL]],
  couchtisch: () => [[0, 0.42, 0, 0.96, 0.05, 0.48, WOOD], ...legs(0.92, 0.44, 0.4, DARK, 0.05), [0, 0.15, 0, 0.84, 0.03, 0.38, WOOD], [-0.2, 0.455, 0, 0.24, 0.02, 0.17, PAPER, 0], [0.25, 0.48, 0.05, 0.08, 0.08, 0.08, RED]],
  esstisch: () => [[0, 0.73, 0, 1.96, 0.06, 0.94, WOOD], ...legs(1.8, 0.8, 0.7, DARKWOOD, 0.09), [0, 0.64, 0, 1.7, 0.1, 0.7, DARKWOOD], [-0.5, 0.77, 0.1, 0.42, 0.012, 0.3, PAPER], [0.4, 0.8, -0.1, 0.22, 0.08, 0.22, STEEL]],
  schreibtisch: () => [[0, 0.73, 0, 1.46, 0.05, 0.92, DARKWOOD], [-0.5, 0.36, 0, 0.4, 0.68, 0.8, WOOD], [0.68, 0.36, 0, 0.06, 0.7, 0.8, WOOD], ...[0.18, 0.38, 0.58].map((y): Part => [-0.5, y, 0.41, 0.34, 0.17, 0.02, DARKWOOD]), ...[0.18, 0.38, 0.58].map((y): Part => [-0.5, y, 0.425, 0.1, 0.02, 0.02, STEEL]), [0.1, 0.765, 0.05, 0.3, 0.02, 0.22, PAPER], [0.55, 0.85, -0.25, 0.05, 0.2, 0.05, STEEL], [0.45, 0.98, -0.2, 0.26, 0.07, 0.12, GREEN], [0.45, 0.94, -0.2, 0.2, 0.01, 0.08, '#ffd9a0']],
  theke: () => [[0, 1.06, 0.02, 2.48, 0.08, 0.46, WOOD], [0, 0.52, -0.02, 2.4, 1.02, 0.34, DARKWOOD], ...[-0.95, -0.32, 0.32, 0.95].map((x): Part => [x, 0.55, 0.16, 0.54, 0.76, 0.03, WOOD]), [0, 0.16, 0.22, 2.3, 0.04, 0.04, STEEL], ...[-0.9, -0.75, 0.6].map((x, i): Part => [x, 1.2, -0.1, 0.07, 0.22, 0.07, [GREEN, RED, BLUE][i]])],
  billard: () => [[0, 0.68, 0, 2.3, 0.18, 1.3, DARKWOOD], [0, 0.785, 0, 2.06, 0.02, 1.06, '#18764a'], [0, 0.81, 0.6, 2.4, 0.08, 0.13, WOOD], [0, 0.81, -0.6, 2.4, 0.08, 0.13, WOOD], [1.13, 0.81, 0, 0.13, 0.08, 1.1, WOOD], [-1.13, 0.81, 0, 0.13, 0.08, 1.1, WOOD], ...legs(2.2, 1.2, 0.6, DARKWOOD, 0.14), ...([[-0.55, 0, '#f2f2ea'], [0.4, 0, YELLOW], [0.47, 0.05, RED], [0.47, -0.05, BLUE], [0.54, 0.1, DARK], [0.54, 0, GREEN], [0.54, -0.1, RED]] as const).map(([x, z, c]): Part => [x, 0.825, z, 0.05, 0.05, 0.05, c]), [-0.3, 0.83, 0.3, 1.2, 0.022, 0.022, '#caa06a', 0, 0], ...[-1.04, 0, 1.04].flatMap((x): Part[] => [[x, 0.8, 0.5, 0.11, 0.03, 0.08, '#0c0d0e'], [x, 0.8, -0.5, 0.11, 0.03, 0.08, '#0c0d0e']])],
  pingpong: () => [[0, 0.74, 0, 2.72, 0.035, 1.46, '#245a86'], [0, 0.759, 0, 2.72, 0.003, 0.02, PAPER], [0, 0.759, 0.72, 2.72, 0.003, 0.02, PAPER], [0, 0.759, -0.72, 2.72, 0.003, 0.02, PAPER], [0, 0.83, 0, 0.012, 0.14, 1.5, PAPER], ...legs(2.3, 1.2, 0.72, DARK), [-1, 0.775, 0.3, 0.17, 0.02, 0.15, RED], [-1, 0.775, 0.42, 0.03, 0.025, 0.1, WOOD], [1, 0.775, -0.2, 0.17, 0.02, 0.15, DARK], [-0.8, 0.78, 0.15, 0.04, 0.04, 0.04, '#f2f2ea']],
  arcade: () => [[0, 0.5, -0.05, 0.7, 1, 0.76, '#5a2140'], [0, 1.4, -0.22, 0.7, 0.8, 0.44, '#5a2140'], [-0.37, 0.95, -0.05, 0.04, 1.7, 0.8, YELLOW], [0.37, 0.95, -0.05, 0.04, 1.7, 0.8, YELLOW], [0, 1.36, 0.02, 0.58, 0.44, 0.03, '#9fe8ff', 0, -0.22], [0, 1.03, 0.2, 0.66, 0.05, 0.34, DARK, 0, 0.12], [-0.18, 1.1, 0.22, 0.03, 0.1, 0.03, STEEL], [-0.18, 1.16, 0.22, 0.06, 0.06, 0.06, RED], ...[0.06, 0.16, 0.26].map((x, i): Part => [x, 1.06, 0.22, 0.055, 0.03, 0.055, [YELLOW, GREEN, BLUE][i]]), [0, 1.71, 0.03, 0.64, 0.16, 0.06, '#ff5a3c'], [0, 0.55, 0.34, 0.3, 0.3, 0.02, DARK], [0.05, 0.6, 0.355, 0.02, 0.06, 0.01, STEEL]],
  dart: () => [[0, 0, -0.22, 0.48, 0.48, 0.05, DARK], [0, 0, -0.19, 0.42, 0.42, 0.01, PAPER], [0, 0, -0.184, 0.34, 0.34, 0.006, RED], [0, 0, -0.18, 0.28, 0.28, 0.006, PAPER], [0, 0, -0.176, 0.16, 0.16, 0.006, GREEN], [0, 0, -0.172, 0.06, 0.06, 0.006, RED], [0.05, 0.08, -0.13, 0.012, 0.012, 0.1, STEEL], [0.05, 0.08, -0.08, 0.04, 0.04, 0.03, YELLOW]],
  vitrine: () => [[0, 0.4, 0, 1.46, 0.8, 0.46, DARKWOOD], [0, 0.4, 0.235, 1.3, 0.6, 0.01, WOOD], [0, 0.82, 0, 1.48, 0.05, 0.48, STEEL], [0, 1.57, 0, 1.48, 0.05, 0.48, STEEL], ...legs(1.5, 0.5, 1.56, STEEL, 0.03), [0, 0.86, 0, 1.36, 0.03, 0.36, '#3b1a2a'], [0, 1.54, 0.1, 1.2, 0.015, 0.03, '#ffd9a0'], [0, 1.2, 0.225, 1.42, 0.7, 0.006, GLASS], [0, 1.2, -0.225, 1.42, 0.7, 0.006, GLASS]],
  podest: () => [[0, 0.09, 0, 0.96, 0.18, 0.96, DARK], [0, 0.24, 0, 0.8, 0.14, 0.8, STEEL], [0, 0.33, 0, 0.7, 0.05, 0.7, '#ffd9a0'], [0, 0.38, 0, 0.6, 0.06, 0.6, DARK]],
  wandhalter: () => [[0, 0, -0.225, 1.44, 0.36, 0.04, DARKWOOD], [-0.4, -0.05, -0.15, 0.05, 0.05, 0.12, STEEL], [0.4, -0.05, -0.15, 0.05, 0.05, 0.12, STEEL], [-0.4, -0.01, -0.09, 0.05, 0.08, 0.02, STEEL], [0.4, -0.01, -0.09, 0.05, 0.08, 0.02, STEEL], [0, -0.13, -0.2, 0.4, 0.05, 0.02, YELLOW]],
  // Lochplatte mit gelber Kante, je Platz zwei Haken und ein Namensschild
  waffenwand: () => [[0, 0, -0.23, 2.98, 1.48, 0.03, '#5b6068'], [0, 0.73, -0.2, 2.98, 0.03, 0.09, YELLOW], [0, -0.73, -0.2, 2.98, 0.03, 0.09, YELLOW], [-1.475, 0, -0.205, 0.03, 1.48, 0.08, STEEL], [1.475, 0, -0.205, 0.03, 1.48, 0.08, STEEL], [0, 0, -0.205, 0.03, 1.42, 0.04, STEEL],
    ...Array.from({ length: 15 * 8 }, (_, i): Part => [-1.33 + (i % 15) * 0.19, -0.63 + Math.floor(i / 15) * 0.18, -0.2145, 0.022, 0.022, 0.001, '#0d0e10']),
    ...displaySpots('waffenwand').flatMap(([x, y]): Part[] => [...[-0.22, 0.22].flatMap((d): Part[] => [[x + d, y - 0.07, -0.17, 0.025, 0.025, 0.1, STEEL], [x + d, y - 0.05, -0.115, 0.025, 0.06, 0.015, STEEL]]), [x, y - 0.2, -0.205, 0.34, 0.05, 0.015, STEEL]]),
    [0, 0.7, -0.14, 2.7, 0.02, 0.03, '#ffd9a0']],
  messerbrett: () => [[0, 0, -0.225, 1.46, 0.68, 0.04, DARKWOOD], [0, 0.02, -0.2, 1.34, 0.54, 0.012, '#3b1a2a'], [0, 0.33, -0.19, 1.46, 0.03, 0.09, WOOD], [0, -0.33, -0.19, 1.46, 0.03, 0.09, WOOD],
    ...displaySpots('messerbrett').flatMap(([x]): Part[] => [[x - 0.05, 0.02, -0.18, 0.02, 0.03, 0.03, STEEL], [x + 0.05, 0.02, -0.18, 0.02, 0.03, 0.03, STEEL], [x, -0.285, -0.19, 0.2, 0.035, 0.008, YELLOW]])],
  'bild-hafen': () => picture(1.44, 0.88, [[0, 0.12, 0, 1.34, 0.54, 0, '#a9b7bd'], [0, -0.24, 0, 1.34, 0.3, 0, '#5e7580'], [-0.35, -0.02, 0, 0.05, 0.4, 0, DARK], [-0.2, 0.15, 0, 0.36, 0.04, 0, DARK, 0.25], [0.3, -0.12, 0, 0.5, 0.12, 0, '#7a3b2c'], [0.36, 0, 0, 0.16, 0.14, 0, PAPER], [0.45, 0.24, 0, 0.12, 0.12, 0, '#f3e2b0']]),
  'bild-wueste': () => picture(1.44, 0.88, [[0, 0.16, 0, 1.34, 0.46, 0, '#e2a35a'], [0, -0.2, 0, 1.34, 0.38, 0, '#a5402a'], [0.3, 0.02, 0, 0.5, 0.2, 0, '#7c2c20', 0.1], [-0.35, -0.02, 0, 0.34, 0.12, 0, '#7c2c20', -0.08], [-0.3, 0.24, 0, 0.16, 0.16, 0, '#fbe6b8', 0.785], [0.1, -0.24, 0, 0.9, 0.05, 0, '#c65b36', 0.06]]),
  'bild-portrait': () => picture(0.94, 1.08, [[0, 0, 0, 0.84, 0.98, 0, '#3d2b2f'], [0, -0.32, 0, 0.56, 0.36, 0, '#6b2433'], [0, 0.02, 0, 0.12, 0.2, 0, '#c99b7c'], [0, 0.17, 0, 0.27, 0.34, 0, '#d9ab8b'], [0, 0.34, 0, 0.36, 0.16, 0, '#d8d4cc'], [-0.16, 0.2, 0, 0.07, 0.28, 0, '#d8d4cc'], [0.16, 0.2, 0, 0.07, 0.28, 0, '#d8d4cc'], [-0.06, 0.2, 0, 0.09, 0.05, 0, DARK], [0.06, 0.2, 0, 0.09, 0.05, 0, DARK], [0, 0.07, 0, 0.09, 0.02, 0, RED], [0, -0.17, 0, 0.24, 0.03, 0, YELLOW]]),
  'bild-abstrakt': () => picture(1.94, 1.18, [[-0.5, 0.2, 0, 0.7, 0.5, 0, RED], [0.35, -0.2, 0, 0.9, 0.5, 0, BLUE], [0.6, 0.3, 0, 0.4, 0.3, 0, YELLOW], [-0.4, -0.3, 0, 0.5, 0.2, 0, DARK, 0.4], [0, 0, 0, 1.7, 0.03, 0, DARK, 0.5], [0.2, 0.1, 0, 0.03, 1, 0, DARK, 0.1]]),
  stadtplan: () => picture(1.44, 0.96, [[0, 0, 0, 1.34, 0.86, 0, '#dfe3d6'], [0.1, 0, 0, 0.14, 0.95, 0, '#8fb4cc', 0.5], [-0.3, 0.1, 0, 0.025, 0.7, 0, '#b8a27a'], [-0.05, 0.15, 0, 1.2, 0.025, 0, '#b8a27a'], [0, -0.2, 0, 1.2, 0.025, 0, '#b8a27a', 0.1], [0.4, 0, 0, 0.025, 0.8, 0, '#b8a27a'], [-0.42, -0.05, 0, 0.18, 0.14, 0, '#a9c49a'], [0.45, 0.27, 0, 0.05, 0.05, 0, RED], [-0.15, -0.1, 0, 0.05, 0.05, 0, RED]]),
  teppich: () => [[0, 0.006, 0, 2.96, 0.012, 1.96, '#6e2430'], [0, 0.013, 0, 2.7, 0.004, 1.7, '#c7a86a'], [0, 0.016, 0, 2.6, 0.004, 1.6, '#6e2430'], [0, 0.019, 0, 0.9, 0.003, 0.9, '#2b3d5c'], [-0.9, 0.019, 0, 0.4, 0.003, 0.4, '#c7a86a'], [0.9, 0.019, 0, 0.4, 0.003, 0.4, '#c7a86a']],
  pflanze: () => [[0, 0.18, 0, 0.32, 0.36, 0.32, '#b5613c'], [0, 0.36, 0, 0.28, 0.03, 0.28, '#3a2a1e'], [0, 0.75, 0, 0.05, 0.8, 0.05, DARKWOOD], ...Array.from({ length: 12 }, (_, i): Part => [Math.sin(i * 2.4) * 0.12, 0.75 + i * 0.065, Math.cos(i * 2.4) * 0.12, 0.26 - i * 0.008, 0.02, 0.1, i % 3 ? '#3f7d45' : '#5a9a50', Math.sin(i * 2.4) * -0.7, Math.cos(i * 2.4) * 0.7])],
  regal: () => [[-0.72, 1, 0, 0.05, 2, 0.4, DARKWOOD], [0.72, 1, 0, 0.05, 2, 0.4, DARKWOOD], [0, 1, -0.19, 1.44, 2, 0.02, WOOD], ...[0.05, 0.5, 0.95, 1.4, 1.97].map((y): Part => [0, y, 0, 1.4, 0.04, 0.38, DARKWOOD]), ...books(0.08), ...books(0.53), ...books(0.98), [-0.3, 1.56, 0, 0.3, 0.28, 0.26, '#b5613c'], [0.35, 1.52, 0, 0.4, 0.18, 0.26, STEEL]],
  stehlampe: () => [[0, 0.03, 0, 0.3, 0.06, 0.3, DARK], [0, 0.75, 0, 0.035, 1.4, 0.035, STEEL], [0, 1.53, 0, 0.36, 0.3, 0.36, '#ffd9a0'], [0, 1.69, 0, 0.38, 0.02, 0.38, DARK]],
  kuehlschrank: () => [[0, 0.9, 0, 0.48, 1.8, 0.46, '#c9d2cf'], [0, 1.35, 0.24, 0.46, 0.84, 0.03, '#dfe6e3'], [0, 0.48, 0.24, 0.46, 0.84, 0.03, '#dfe6e3'], [-0.17, 1.2, 0.27, 0.025, 0.3, 0.03, STEEL], [-0.17, 0.65, 0.27, 0.025, 0.3, 0.03, STEEL], [0.08, 1.4, 0.26, 0.12, 0.16, 0.004, YELLOW], [0.1, 1.2, 0.26, 0.1, 0.07, 0.004, RED]],
  geldstapel: () => [...[-0.4, 0, 0.4].map((z): Part => [0, 0.05, z, 0.96, 0.1, 0.12, WOOD]), [0, 0.12, 0, 0.98, 0.04, 0.96, WOOD], ...Array.from({ length: 27 }, (_, i): Part => [-0.32 + (i % 3) * 0.32, 0.25 + Math.floor(i / 9) * 0.22, -0.32 + (Math.floor(i / 3) % 3) * 0.32, 0.3, 0.2, 0.29, i % 4 ? '#6f8f63' : '#7f9f70']), ...Array.from({ length: 9 }, (_, i): Part => [-0.32 + (i % 3) * 0.32, 0.797, -0.32 + Math.floor(i / 3) * 0.32, 0.1, 0.006, 0.292, PAPER])],
};

const materials = new Map<string, THREE.MeshStandardMaterial>();
function material(c: string): THREE.MeshStandardMaterial {
  let m = materials.get(c);
  if (!m) {
    const metal = c === STEEL;
    m = new THREE.MeshStandardMaterial({ color: c, roughness: metal ? 0.35 : 0.72, metalness: metal ? 0.75 : 0.05, flatShading: true });
    if (GLOW[c]) Object.assign(m, { emissive: new THREE.Color(c), emissiveIntensity: GLOW[c] });
    if (c === GLASS) Object.assign(m, { transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false });
    materials.set(c, m);
  }
  return m;
}

function build(parts: Part[], y = 0, z = 0): THREE.Group {
  const byColor = new Map<string, THREE.BufferGeometry[]>();
  for (const [px, py, pz, w, h, d, c, rz = 0, rx = 0] of parts) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(px, py + y, pz + z);
    byColor.set(c, [...(byColor.get(c) ?? []), g]);
  }
  const group = new THREE.Group();
  for (const [c, list] of byColor) {
    const mesh = new THREE.Mesh(mergeGeometries(list)!, material(c));
    for (const g of list) g.dispose();
    mesh.castShadow = c !== GLASS && !GLOW[c];
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Möbelmodell. Wände und Türen (`bau`) baut die Szene selbst, weil sie die Wandfarbe tragen. */
export function createFurniture(id: string): THREE.Group {
  const def = furnitureById(id);
  if (!def) return new THREE.Group();
  const parts = MODELS[id]?.() ?? [[0, def.h / 2, 0, def.w * CELL, def.h, def.d * CELL, WOOD] as Part];
  return build(parts, def.mount === 'wall' ? WALL_ITEM_Y : 0);
}

/** Fluchtwagen, Front nach +z. */
export function createVehicle(id: VehicleId, opts?: { open?: boolean }): THREE.Group {
  return createCar(id, opts);
}
