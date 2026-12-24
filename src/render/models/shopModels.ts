import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Block, MissionDefinition } from '../../core/mission';
import { ANNEX_MODELS } from './annexModels';
import { HOTEL_MODELS } from './hotelModels';
import { SERVICE_MODELS } from './serviceModels';
import { STOCK_MODELS } from './stockModels';
import { dice, evenly, separateFaces, type Build, type Model, type Part } from './modelParts';

/**
 * Einrichtung für Läden, Büros und Tresorräume (`Block.model`). Jedes Stück ist ein Netz mit Eckfarben,
 * dazu höchstens je eines für Leuchtendes und Glas. Lokal: Vorderseite +z, Ursprung = Mitte der Grundfläche.
 */
const DARK = '#1d2023';
const STEEL = '#8a9096';
const LIGHT = '#d9dcd9';
const WOOD = '#8a6540';
const RED = '#c2382b';
const YELLOW = '#f0b92a';
const GOODS = ['#c4473a', '#e2b33a', '#3f7dab', '#4d9360', '#e6e1d4', '#8a4f93', '#d9793a', '#2f4f6e', '#b8c4c9', '#7c2f35'];

/** Eine Reihe Ware auf einem Brett. */
function goods(x0: number, x1: number, y: number, z: number, maxH: number, depth: number, r: () => number): Part[] {
  const out: Part[] = [];
  let x = x0;
  while (x < x1 - 0.06) {
    const w = 0.07 + r() * 0.13;
    const h = maxH * (0.45 + r() * 0.5);
    const c = GOODS[Math.floor(r() * GOODS.length)];
    const n = 1 + Math.floor(r() * 4);
    for (let i = 0; i < n && x < x1 - w; i++) {
      const there = r() > 0.07;
      if (there) out.push([x + w / 2, y + h / 2, z, w * 0.9, h, depth, c]);
      if (there && h > 0.14) out.push([x + w / 2, y + h * 0.55, z + depth / 2 + 0.002, w * 0.6, h * 0.3, 0.004, '#efeadd']);
      x += w;
    }
    x += 0.015;
  }
  return out;
}

const tag = (x: number, y: number, z: number, w: number): Part => [x, y, z, w, 0.035, 0.012, '#f4efdf'];

const counter = (top: string, front: string): Build => (w, h, d) => ({
  solid: [
    [0, h / 2 - 0.02, -0.02, w - 0.06, h - 0.1, d - 0.1, front], [0, h - 0.025, 0, w, 0.05, d, top], [0, 0.05, 0.01, w - 0.02, 0.1, d - 0.08, DARK],
    ...evenly(w, 0.9).map(([x, pw]): Part => [x, h * 0.5, d / 2 - 0.055, pw - 0.06, h * 0.62, 0.02, '#3a3f44']),
    // Kasse mit Bildschirm, Schublade und Kartenleser
    [w * 0.18, h + 0.05, -0.05, 0.42, 0.1, 0.42, DARK], [w * 0.18, h + 0.2, -0.12, 0.05, 0.22, 0.05, DARK], [w * 0.18, h + 0.34, -0.12, 0.36, 0.24, 0.035, DARK, 0.2], [w * 0.18 + 0.36, h + 0.07, 0.18, 0.09, 0.03, 0.16, DARK, 0.4],
    // Kleinkram: Kaugummi, Feuerzeuge, Zeitungen
    [-w * 0.2, h + 0.06, 0.18, 0.4, 0.12, 0.2, '#5a5f64'], ...Array.from({ length: 6 }, (_, i): Part => [-w * 0.2 - 0.16 + i * 0.065, h + 0.15, 0.18, 0.05, 0.08, 0.14, GOODS[i]]),
    [-w * 0.38, h + 0.03, 0.05, 0.3, 0.06, 0.4, '#8f8a7c'],
  ],
  glow: [[w * 0.18, h + 0.345, -0.1, 0.32, 0.2, 0.012, '#7fd0ff', 0.2]],
});

const MODELS: Record<string, Build> = {
  ...ANNEX_MODELS,
  ...HOTEL_MODELS,
  ...STOCK_MODELS,
  ...SERVICE_MODELS,
  theke: counter('#33373b', '#a8aeb0'),
  kassenband: (w, h, d) => ({
    solid: [
      [0, h * 0.4, 0, w - 0.1, h * 0.8 - 0.1, d, '#b9bfc0'], [0, 0.05, 0, w - 0.06, 0.1, d - 0.06, DARK], [0, h * 0.8 - 0.03, 0, w, 0.06, d, STEEL], [0, h * 0.8 + 0.006, -d * 0.18, w - 0.3, 0.012, d * 0.58, '#17191b'],
      [w * 0.32, h * 0.8 + 0.1, d * 0.3, 0.3, 0.2, 0.42, DARK], [w * 0.3, h + 0.12, d * 0.3, 0.05, 0.3, 0.05, DARK], [w * 0.3, h + 0.3, d * 0.3, 0.035, 0.25, 0.34, DARK],
      [-w / 2 + 0.05, h * 0.9, 0, 0.03, h * 0.2, d * 0.9, STEEL], [-w * 0.42, 1.6, d * 0.42, 0.05, 1.7, 0.05, STEEL],
      ...Array.from({ length: 5 }, (_, i): Part => [-0.05 + (i % 2) * 0.12, h * 0.8 + 0.09, -d * 0.4 + i * 0.22, 0.12, 0.16 - (i % 3) * 0.03, 0.12, GOODS[(i * 3) % 10]]),
    ],
    glow: [[-w * 0.42, 2.5, d * 0.42, 0.34, 0.24, 0.1, '#ffe08a'], [w * 0.3 - 0.022, h + 0.3, d * 0.3, 0.008, 0.21, 0.3, '#7fd0ff']],
  }),
  regal: (w, h, d, seed) => {
    const r = dice(seed);
    const long = Math.max(w, d);
    const deep = Math.min(w, d);
    const twoSided = deep > 0.7;
    const levels = Math.round(h / 0.42);
    const solid: Part[] = [[0, h / 2, twoSided ? 0 : -deep / 2 + 0.02, long - 0.04, h, 0.035, '#c3c7c5'], [0, 0.07, 0, long, 0.14, deep, '#4a4f54']];
    for (const s of [-1, 1]) solid.push([s * (long / 2 - 0.02), h / 2, 0, 0.035, h, deep, '#9aa09f']);
    for (let l = 0; l < levels; l++) {
      const y = 0.15 + l * ((h - 0.15) / levels);
      for (const s of twoSided ? [-1, 1] : [1]) {
        const z = twoSided ? s * (deep / 4 + 0.01) : 0.02;
        const dz = twoSided ? deep / 2 - 0.05 : deep - 0.08;
        if (l) solid.push([0, y - 0.012, z, long - 0.06, 0.024, dz, '#d5d8d6']);
        const row = goods(-long / 2 + 0.06, long / 2 - 0.06, y, 0, (h - 0.15) / levels - 0.05, dz * 0.8, r);
        for (const p of row) solid.push([p[0], p[1], z + p[2] * s, p[3], p[4], p[5], p[6]]);
        for (let x = -long / 2 + 0.3; x < long / 2 - 0.2; x += 0.46) solid.push(tag(x, y - 0.015, z + s * (dz / 2 + 0.004), 0.12));
      }
    }
    if (twoSided) for (const s of [-1, 1]) solid.push([s * (long / 2 + 0.01), h * 0.86, 0, 0.012, h * 0.2, deep * 0.8, RED]);
    return { solid: w >= d ? solid : solid.map((p): Part => [p[2], p[1], p[0], p[5], p[4], p[3], p[6]]) };
  },
  tabakregal: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, h / 2, -d / 2 + 0.03, w, h, 0.05, '#3c2a20'], [0, 0.4, 0, w, 0.8, d, '#54392a'], [0, h - 0.1, 0.02, w, 0.2, d * 0.9, DARK]];
    for (let l = 0; l < 6; l++) {
      const y = 0.86 + l * ((h - 1.1) / 6);
      solid.push([0, y - 0.01, 0, w, 0.018, d * 0.7, '#6a4b37']);
      for (let x = -w / 2 + 0.05; x < w / 2 - 0.05; x += 0.068) solid.push([x, y + 0.06, 0.02, 0.058, 0.1, 0.12, GOODS[Math.floor(r() * 4) + (l % 3) * 2]]);
    }
    return { solid, glow: [[0, h - 0.21, 0.12, w - 0.2, 0.02, 0.04, '#fff1cf']] };
  },
  kuehlregal: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, h / 2, -d / 2 + 0.04, w, h, 0.08, '#e8ecec'], [0, 0.16, 0, w, 0.32, d, '#39434b'], [0, h - 0.12, 0, w, 0.24, d, '#2f5d8a'], [-w / 2 + 0.03, h / 2, 0, 0.06, h, d, '#dfe4e4'], [w / 2 - 0.03, h / 2, 0, 0.06, h, d, '#dfe4e4']];
    for (let l = 0; l < 4; l++) {
      const y = 0.322 + l * ((h - 0.62) / 4);
      if (l) solid.push([0, y - 0.01, 0, w - 0.12, 0.018, d * 0.78, '#cfd6d6']);
      for (let x = -w / 2 + 0.12; x < w / 2 - 0.1; x += 0.085) {
        const c = ['#3f7dab', '#4d9360', '#e6e1d4', '#c4473a', '#e2b33a', '#2b2320'][Math.floor((x + 9) * 2.2 + l) % 6];
        if (r() > 0.06) solid.push([x, y + 0.12, 0, 0.065, 0.24, 0.3, c], [x, y + 0.27, 0.05, 0.03, 0.07, 0.03, c], [x, y + 0.13, 0.152, 0.05, 0.09, 0.004, '#f4f1e6']);
      }
    }
    const doors = Math.max(1, Math.round(w / 0.9));
    for (let i = 0; i <= doors; i++) solid.push([-w / 2 + (i * w) / doors, h / 2 + 0.05, d / 2 - 0.02, 0.05, h - 0.55, 0.04, '#aab2b4']);
    for (let i = 0; i < doors; i++) solid.push([-w / 2 + ((i + 0.86) * w) / doors, h * 0.52, d / 2 + 0.02, 0.025, 0.5, 0.025, STEEL]);
    return { solid, glow: [[0, h - 0.27, 0.05, w - 0.16, 0.03, 0.06, '#dff4ff']], glass: [[0, h / 2 + 0.05, d / 2 - 0.02, w - 0.08, h - 0.55, 0.01, '#bfe3f2']] };
  },
  kaffeetheke: (w, h, d) => ({
    solid: [[0, h / 2, 0, w, h - 0.08, d - 0.04, '#5b4636'], [0, h - 0.02, 0, w + 0.02, 0.05, d, '#26292c'], [0, 0.05, 0, w - 0.04, 0.1, d - 0.02, DARK],
      [-w * 0.28, h + 0.32, -0.05, 0.6, 0.64, 0.46, '#33383d'], [-w * 0.28, h + 0.2, 0.2, 0.3, 0.26, 0.05, '#0d0e10'], [-w * 0.28, h + 0.03, 0.22, 0.36, 0.04, 0.14, STEEL],
      ...Array.from({ length: 5 }, (_, i): Part => [0.05 + (i % 3) * 0.1, h + 0.1 + Math.floor(i / 3) * 0.12, -0.1, 0.08, 0.14, 0.08, i % 2 ? '#efeadd' : '#b5613c']),
      [w * 0.33, h + 0.2, -0.05, 0.6, 0.36, 0.4, '#c9ced0'], ...Array.from({ length: 6 }, (_, i): Part => [w * 0.33 - 0.2 + (i % 3) * 0.2, h + 0.12 + Math.floor(i / 3) * 0.16, 0.02, 0.15, 0.07, 0.22, i % 2 ? '#c98d4a' : '#a86a32'])],
    glow: [[-w * 0.28, h + 0.5, 0.185, 0.4, 0.12, 0.01, '#ffcf7a']],
    glass: [[w * 0.33, h + 0.2, 0.17, 0.58, 0.34, 0.01, '#cfe6ee']],
  }),
  automat: (w, h, d) => ({
    solid: [[0, h / 2, 0, w, h, d, '#31404f'], [0, h - 0.12, d / 2 + 0.005, w - 0.04, 0.2, 0.02, YELLOW], [0, h * 0.63, d / 2 + 0.01, w - 0.14, 0.42, 0.03, DARK, -0.12], [0, h * 0.44, d / 2 + 0.06, w - 0.12, 0.05, 0.2, STEEL, 0.15],
      ...Array.from({ length: 12 }, (_, i): Part => [-0.1 + (i % 4) * 0.055, h * 0.45 + 0.02, d / 2 + 0.02 + Math.floor(i / 4) * 0.05, 0.04, 0.025, 0.035, i % 4 === 3 ? RED : LIGHT]),
      [0, h * 0.3, d / 2 + 0.006, w - 0.3, 0.09, 0.02, '#0a0b0c'], [0.24, h * 0.5, d / 2 + 0.03, 0.12, 0.03, 0.05, '#53d07a'], [0, 0.05, 0, w + 0.03, 0.1, d + 0.03, DARK], [-w / 2 - 0.004, h * 0.4, 0, 0.01, h * 0.7, d * 0.8, '#26323e']],
    glow: [[0, h * 0.63, d / 2 + 0.03, w - 0.22, 0.32, 0.01, '#6fc3ff', -0.12]],
    signs: [['GELDAUTOMAT', 0, h - 0.12, d / 2 + 0.018, w - 0.08, 0.15, '#16181a', '#f0b92a']],
  }),
  tresor: (w, h, d) => ({
    solid: [[0, h / 2, -0.02, w, h, d - 0.06, '#3d464d'], [0, h / 2, d / 2 - 0.05, w - 0.12, h - 0.12, 0.08, '#4d5860'], [0, h / 2, d / 2 - 0.008, w - 0.22, h - 0.22, 0.012, '#56626b'],
      ...[0.2, 0.5, 0.8].map((k): Part => [-w / 2 + 0.07, h * k, d / 2, 0.05, 0.14, 0.07, STEEL]),
      [0.12, h * 0.52, d / 2 + 0.05, 0.26, 0.024, 0.024, '#c9ced2'], [0.12, h * 0.52, d / 2 + 0.05, 0.024, 0.26, 0.024, '#c9ced2'], [0.12, h * 0.52, d / 2 + 0.03, 0.07, 0.07, 0.06, STEEL],
      [0.12, h * 0.75, d / 2 + 0.012, 0.16, 0.11, 0.03, DARK], [-0.2, h * 0.86, d / 2 + 0.002, 0.2, 0.05, 0.008, YELLOW], [0, 0.03, 0, w + 0.04, 0.06, d, DARK]],
    glow: [[0.12, h * 0.78, d / 2 + 0.03, 0.12, 0.03, 0.006, '#ff6a4a']],
  }),
  kisten: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, 0.07, 0, w, 0.03, d, WOOD], ...[-1, 0, 1].map((k): Part => [0, 0.03, k * (d / 2 - 0.06), w, 0.06, 0.1, '#6b4d30'])];
    const nx = Math.max(1, Math.round(w / 0.55));
    const nz = Math.max(1, Math.round(d / 0.55));
    for (let y = 0.09, l = 0; y < h - 0.12; l++) {
      const bh = Math.min(h - y, 0.3 + r() * 0.14);
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
        if (l > 1 && r() < 0.25) continue;
        const x = -w / 2 + ((i + 0.5) * w) / nx;
        const z = -d / 2 + ((k + 0.5) * d) / nz;
        const c = ['#b58a57', '#a87c4b', '#c09765', '#8f9aa0'][Math.floor(r() * 4)];
        solid.push([x, y + bh / 2, z, w / nx - 0.03, bh - 0.015, d / nz - 0.03, c, 0, (r() - 0.5) * 0.06], [x, y + bh - 0.006, z, 0.07, 0.006, d / nz - 0.05, '#e0cfa8'], [x + 0.08, y + bh * 0.5, z + d / nz / 2 - 0.012, 0.12, 0.09, 0.006, '#f0ead9']);
      }
      y += bh;
    }
    return { solid };
  },
  schreibtisch: (w, h, d) => ({
    solid: [[0, h - 0.02, 0, w, 0.04, d, '#7b5a3c'], [-w / 2 + 0.24, h / 2 - 0.02, 0, 0.42, h - 0.06, d - 0.1, '#5e432c'], ...[0.2, 0.45, 0.68].map((k): Part => [-w / 2 + 0.24, h * k, d / 2 - 0.045, 0.36, h * 0.2, 0.012, '#6f5036']), [w / 2 - 0.05, h / 2, 0, 0.05, h - 0.04, d - 0.1, '#5e432c'],
      [0.12, h + 0.22, -0.18, 0.62, 0.36, 0.035, DARK], [0.12, h + 0.04, -0.18, 0.2, 0.08, 0.12, DARK], [0.12, h + 0.015, 0.14, 0.44, 0.02, 0.15, '#2b2f33'], [0.44, h + 0.015, 0.14, 0.06, 0.02, 0.1, '#2b2f33'],
      [-0.5, h + 0.03, 0.1, 0.22, 0.05, 0.3, '#efeadd'], [-0.5, h + 0.07, 0.08, 0.21, 0.02, 0.29, '#cfc7b0', 0, 0.1], [0.72, h + 0.06, -0.15, 0.08, 0.1, 0.08, '#b5613c'],
      [0.1, 0.5, d / 2 + 0.32, 0.5, 0.08, 0.5, '#2a2e33'], [0.1, 0.82, d / 2 + 0.55, 0.48, 0.62, 0.07, '#2a2e33'], [0.1, 0.26, d / 2 + 0.32, 0.06, 0.44, 0.06, STEEL], [0.1, 0.05, d / 2 + 0.32, 0.5, 0.04, 0.08, STEEL], [0.1, 0.05, d / 2 + 0.32, 0.08, 0.04, 0.5, STEEL]],
    glow: [[0.12, h + 0.23, -0.16, 0.57, 0.31, 0.008, '#5aa9d6']],
  }),
  werkbank: (w, h, d) => ({
    solid: [[0, h - 0.03, 0, w, 0.06, d, '#8a6540'], ...[-1, 1].map((s): Part => [s * (w / 2 - 0.08), h / 2, 0, 0.09, h - 0.06, d - 0.1, '#5e432c']), [0, 0.25, -0.05, w - 0.2, 0.03, d - 0.2, '#6f5036'], [0, h + 0.5, -d / 2 + 0.03, w, 0.9, 0.03, '#6f5036'],
      ...Array.from({ length: 11 }, (_, i): Part => [-w / 2 + 0.25 + i * ((w - 0.5) / 10), h + 0.45 + (i % 3) * 0.12, -d / 2 + 0.06, 0.03, 0.2 + (i % 4) * 0.05, 0.02, i % 2 ? STEEL : RED]),
      [-0.1, h + 0.08, 0.05, 0.5, 0.16, 0.34, '#23272b'], [-0.1, h + 0.17, 0.05, 0.44, 0.012, 0.28, '#7c2430'], ...Array.from({ length: 6 }, (_, i): Part => [-0.26 + (i % 3) * 0.16, h + 0.185, -0.02 + Math.floor(i / 3) * 0.14, 0.06, 0.02, 0.06, i % 2 ? '#e8c34a' : '#d5dade']),
      [w * 0.33, h + 0.22, -0.1, 0.03, 0.44, 0.03, DARK], [w * 0.33 - 0.1, h + 0.44, 0.04, 0.24, 0.05, 0.12, DARK]],
    glow: [[w * 0.33 - 0.1, h + 0.412, 0.04, 0.2, 0.01, 0.09, '#fff1cf']],
  }),
  vitrine: (w, h, d, seed) => {
    const r = dice(seed);
    const long = w >= d;
    const [l, t] = long ? [w, d] : [d, w];
    const solid: Part[] = [[0, 0.36, 0, l - 0.06, 0.72, t - 0.06, '#2c2430'], [0, 0.04, 0, l - 0.1, 0.08, t - 0.1, '#0e0f11'], [0, 0.735, 0, l, 0.04, t, '#c8a55a'], [0, 0.765, 0, l - 0.06, 0.02, t - 0.06, '#5b1f38'], ...[-1, 1].flatMap((a) => [-1, 1].map((b): Part => [a * (l / 2 - 0.012), h * 0.5 + 0.38, b * (t / 2 - 0.012), 0.022, h - 0.76, 0.022, '#c8a55a'])), [0, h - 0.01, 0, l, 0.018, 0.022, '#c8a55a']];
    for (let i = 0; i < 9; i++) {
      const x = -l / 2 + 0.16 + (i % 5) * ((l - 0.32) / 4);
      const z = (i < 5 ? -1 : 1) * t * 0.2;
      const gem = ['#ffd76a', '#e9f3ff', '#ff6f7d', '#7fe0b8', '#8db4ff'][Math.floor(r() * 5)];
      if (i % 3 === 0) solid.push([x, 0.86, z, 0.1, 0.17, 0.07, '#17131a'], [x, 0.87, z + 0.04, 0.075, 0.09, 0.01, '#ffd76a'], [x, 0.83, z + 0.05, 0.022, 0.03, 0.012, gem]);
      else solid.push([x, 0.795, z, 0.11, 0.035, 0.09, '#17131a'], [x, 0.822, z, 0.045, 0.02, 0.045, '#ffd76a'], [x, 0.84, z, 0.022, 0.022, 0.022, gem]);
    }
    const m: Model = { solid, glow: [[0, h - 0.03, -t / 2 + 0.03, l - 0.1, 0.014, 0.02, '#fff4dc']], glass: [[0, h - 0.004, 0, l - 0.02, 0.008, t - 0.02, '#d5ecf5'], ...[-1, 1].map((s): Part => [0, h / 2 + 0.38, s * (t / 2 - 0.01), l - 0.03, h - 0.78, 0.006, '#d5ecf5'])] };
    if (long) return m;
    const turn = (p: Part): Part => [p[2], p[1], p[0], p[5], p[4], p[3], p[6]];
    return { solid: m.solid.map(turn), glow: m.glow!.map(turn), glass: m.glass!.map(turn) };
  },
  obststand: (w, h, d, seed) => {
    const r = dice(seed);
    const solid: Part[] = [[0, h * 0.3, 0, w, h * 0.6, d - 0.2, WOOD], [0, h * 0.62, 0, w, 0.04, d, '#6b4d30', 0.22]];
    const cols = ['#d94f3a', '#e89b2f', '#7fa83c', '#e7d14a', '#8a3b58', '#4d8a3e'];
    for (let c = 0; c < 4; c++) for (let k = 0; k < 2; k++) {
      const x = -w / 2 + ((c + 0.5) * w) / 4;
      const z = (k ? 1 : -1) * d * 0.23;
      const y = h * 0.66 - z * 0.22;
      const col = cols[(c + k * 3) % 6];
      solid.push([x, y + 0.03, z, w / 4 - 0.05, 0.1, d * 0.42, '#3f6a4a', 0.22]);
      for (let i = 0; i < 20; i++) solid.push([x + ((i % 5) - 2) * (w / 4 / 6), y + 0.1 + r() * 0.05 - (Math.floor(i / 5) - 1.5) * 0.024, z + (Math.floor(i / 5) - 1.5) * d * 0.09, 0.085, 0.08, 0.085, col, r() * 0.8, r() * 1.5]);
    }
    solid.push(...[-1, 1].map((s): Part => [s * (w / 2 - 0.04), 1.05, -d / 2 + 0.05, 0.05, 2.1, 0.05, '#6b4d30']), ...Array.from({ length: 8 }, (_, i): Part => [-w / 2 + ((i + 0.5) * w) / 8, 2.08, -0.1, w / 8, 0.03, d * 0.9, i % 2 ? '#4d9360' : '#efeadd', 0.18]));
    return { solid };
  },
  zapfsaeule: (w, h, d) => ({
    solid: [[0, 0.06, 0, w + 0.5, 0.12, d + 0.5, '#8d9290'], [0, h / 2 + 0.06, 0, w - 0.12, h - 0.12, d - 0.16, '#e4e7e6'], [0, h - 0.06, 0, w, 0.24, d, RED], [0, 0.3, 0, w - 0.06, 0.36, d - 0.1, '#3a3f44'],
      ...[-1, 1].flatMap((s): Part[] => [[0, h * 0.68, s * (d / 2 - 0.075), w - 0.24, 0.36, 0.02, DARK], ...[-0.24, 0, 0.24].flatMap((x, i): Part[] => [[x, h * 0.4, s * (d / 2 - 0.05), 0.09, 0.22, 0.06, ['#4d9360', '#33383d', '#e2b33a'][i]], [x, h * 0.36, s * (d / 2), 0.05, 0.12, 0.05, DARK], [x, h * 0.2, s * (d / 2 - 0.02), 0.022, 0.3, 0.022, '#0d0e10']])])],
    glow: [-1, 1].flatMap((s): Part[] => [[0, h * 0.72, s * (d / 2 - 0.062), w - 0.34, 0.11, 0.008, '#ffd98a'], [0, h * 0.6, s * (d / 2 - 0.062), w - 0.34, 0.08, 0.008, '#ffd98a']]),
    signs: [['NORDRING', 0, h - 0.06, d / 2 + 0.004, w - 0.1, 0.17, '#ffffff', '#c2382b'], ['NORDRING', 0, h - 0.06, -d / 2 - 0.004, w - 0.1, 0.17, '#ffffff', '#c2382b', Math.PI]],
  }),
  /** Leuchtkasten über dem Eingang, von außen lesbar. */
  schild: (w, h, d, _seed, text) => ({
    solid: [[0, 0, 0, w + 0.08, h + 0.08, d * 0.7, DARK], ...[-0.35, 0.35].map((k): Part => [k * w, 0, -d / 2, 0.06, 0.06, d, STEEL])].map((p) => [p[0], (p[1] as number) + h / 2, ...p.slice(2)] as unknown as Part),
    signs: [[text, 0, h / 2, d * 0.35 + 0.01, w, h, '#fff6e0', '#22252a']],
  }),
  stuetze: (w, h, d) => ({ solid: [[0, h / 2, 0, w, h, d, '#d9dcdb'], [0, 0.5, 0, w + 0.04, 1, d + 0.04, YELLOW], ...[0.2, 0.5, 0.8].map((y): Part => [0, y, 0, w + 0.05, 0.12, d + 0.05, DARK])] }),
  tankdach: (w, h, d) => ({
    solid: [[0, h / 2, 0, w, h, d, '#e4e7e6'], ...[-1, 1].flatMap((s): Part[] => [[0, h * 0.42, s * (d / 2 + 0.01), w + 0.04, h * 0.42, 0.03, RED], [s * (w / 2 + 0.01), h * 0.42, 0, 0.03, h * 0.42, d, RED]])],
    glow: [...[-1, 0, 1].flatMap((i) => [-1, 1].map((k): Part => [i * w * 0.32, -0.02, k * d * 0.25, 1.5, 0.03, 0.5, '#fff6e0'])), ...[-1, 1].map((s): Part => [0, h * 0.14, s * (d / 2 + 0.02), w, 0.05, 0.02, '#ffd06a'])],
    signs: [['TANKSTELLE NORDRING', 0, h * 0.43, d / 2 + 0.03, 6, h * 0.36, '#ffffff', '#c2382b'], ['TANKSTELLE NORDRING', 0, h * 0.43, -d / 2 - 0.03, 6, h * 0.36, '#ffffff', '#c2382b', Math.PI]],
  }),
};

export const hasModel = (id: string): boolean => Object.hasOwn(MODELS, id);

let solidMat: THREE.MeshStandardMaterial | null = null;
let glowMat: THREE.MeshBasicMaterial | null = null;
let glassMat: THREE.MeshStandardMaterial | null = null;

function mesh(parts: readonly Part[], mat: THREE.Material): THREE.Mesh {
  const c = new THREE.Color();
  const geo = mergeGeometries(separateFaces(parts).map(([x, y, z, w, h, d, color, rx = 0, ry = 0]) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    c.set(color);
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  }))!;
  return new THREE.Mesh(geo, mat);
}

const signTex = new Map<string, THREE.Texture>();
function signMaterial(text: string, w: number, h: number, fg: string, bg: string): THREE.MeshBasicMaterial {
  const key = `${text}|${fg}|${bg}`;
  let t = signTex.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    c.height = 96;
    c.width = Math.min(1024, Math.round((96 * w) / h));
    const g = c.getContext('2d')!;
    g.fillStyle = bg;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = fg;
    let size = 78;
    do g.font = `800 ${size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
    while (g.measureText(text).width > c.width * 0.94 && (size -= 4) > 12);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, c.height * 0.54);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    signTex.set(key, t);
  }
  return new THREE.MeshBasicMaterial({ map: t });
}

/** Richtung der Vorderseite: Vorgabe des Levels, sonst weg von der nächsten Wand. */
export function facingOf(b: Block, mission: MissionDefinition): number {
  if (b.face) return { n: 0, e: Math.PI / 2, s: Math.PI, w: -Math.PI / 2 }[b.face];
  const alongX = b.size.x > b.size.z * 1.3;
  const alongZ = b.size.z > b.size.x * 1.3;
  let best = Infinity;
  let yaw = 0;
  for (const w of mission.blocks) {
    if (w.kind !== 'wall' || w.id?.startsWith('road') || Math.abs(w.pos.y - b.pos.y) > 3) continue;
    const dx = b.pos.x - w.pos.x;
    const dz = b.pos.z - w.pos.z;
    const inX = Math.abs(dx) < w.size.x / 2;
    const inZ = Math.abs(dz) < w.size.z / 2;
    if (inX && !alongZ && Math.abs(dz) - w.size.z / 2 < best) {
      best = Math.abs(dz) - w.size.z / 2;
      yaw = dz > 0 ? 0 : Math.PI;
    }
    if (inZ && !alongX && Math.abs(dx) - w.size.x / 2 < best) {
      best = Math.abs(dx) - w.size.x / 2;
      yaw = dx > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  }
  return yaw;
}

/** Quaderliste als ein Netz im gemeinsamen Möbel-Material (Dächer, Treppen). */
export function partsMesh(parts: Part[]): THREE.Mesh {
  solidMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08 });
  return mesh(parts, solidMat);
}

/** Modell für einen Block mit `model`; Ursprung = Blockmitte (wie alle Requisiten der Szene). */
export function createBlockModel(b: Block, mission: MissionDefinition): THREE.Group | null {
  const make = b.model ? MODELS[b.model] : undefined;
  if (!make) return null;
  const free = (b.model === 'regal' && Math.min(b.size.x, b.size.z) > 0.7) || b.model === 'vitrine' || b.model === 'stuetze' || b.model === 'tankdach' || b.model === 'kassenband' || b.model === 'kisten';
  const yaw = free ? 0 : facingOf(b, mission);
  const turned = Math.abs(Math.sin(yaw)) > 0.5;
  const [w, d] = turned ? [b.size.z, b.size.x] : [b.size.x, b.size.z];
  const m = make(w, b.size.y, d, Math.abs(Math.round(b.pos.x * 31 + b.pos.z * 17)) + 1, b.text ?? '');
  solidMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08 });
  glowMat ??= new THREE.MeshBasicMaterial({ vertexColors: true });
  glassMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.2, roughness: 0.08, metalness: 0.2, depthWrite: false });
  const group = new THREE.Group();
  const inner = new THREE.Group();
  inner.position.y = -b.size.y / 2;
  inner.rotation.y = yaw;
  group.add(inner);
  const solid = mesh(m.solid, solidMat);
  solid.castShadow = solid.receiveShadow = true;
  inner.add(solid);
  if (m.glow) inner.add(mesh(m.glow, glowMat));
  if (m.glass) {
    const g = mesh(m.glass, glassMat);
    g.renderOrder = 3;
    inner.add(g);
  }
  for (const [text, x, y, z, sw, sh, fg, bg, ry = 0] of m.signs ?? []) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), signMaterial(text, sw, sh, fg, bg));
    s.position.set(x, y, z);
    s.rotation.y = ry;
    inner.add(s);
  }
  return group;
}
