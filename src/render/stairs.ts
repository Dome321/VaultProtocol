import * as THREE from 'three';
import type { StairDef } from '../core/storeys';
import type { Part } from './models/modelParts';
import { partsMesh } from './models/shopModels';

const STEP_RISE = 0.3;

/** Sichtbare Treppen: je Block-Stufe zwei flache Stufen mit Metallkante, dazu Handläufe an beiden Wänden. */
export function buildStairs(stairs: readonly StairDef[]): THREE.Group {
  const root = new THREE.Group();
  for (const s of stairs) {
    const alongX = s.dir.endsWith('x');
    const run = alongX ? s.x1 - s.x0 : s.z1 - s.z0;
    const width = alongX ? s.z1 - s.z0 : s.x1 - s.x0;
    const rise = s.y1 - s.y0;
    const n = Math.round((rise / STEP_RISE) * 2);
    const d = run / n;
    const h = rise / n;
    const parts: Part[] = [];
    for (let i = 0; i < n; i++) {
      const top = h * i + h;
      const z = d * (i + 0.5);
      if (i === n - 1) break; // letzte Stufe ist der Fußboden oben
      parts.push([0, top / 2, z, width - 0.01, top, d - 0.002, i % 2 ? '#b9b2a4' : '#c2bbac']);
      parts.push([0, top + 0.004, z - d / 2 + 0.03, width - 0.02, 0.014, 0.05, '#5b5f63']);
    }
    // Handläufe: runde Rohre wären hier unnötig teuer – kantiges Profil mit Haltern
    const a = -Math.atan2(rise, run);
    const len = Math.hypot(run, rise);
    for (const side of [-1, 1]) {
      const x = side * (width / 2 - 0.09);
      parts.push([x, rise / 2 + 0.98, run / 2, 0.05, 0.05, len, '#8b6b45', a]);
      for (let k = 0.5; k < run; k += 1.4) parts.push([side * (width / 2 - 0.04), (rise * k) / run + 0.94, k, 0.08, 0.03, 0.04, '#3a3f44']);
    }
    const m = partsMesh(parts);
    m.receiveShadow = true;
    m.rotation.y = { '+z': 0, '+x': Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2 }[s.dir];
    m.position.set(alongX ? (s.dir[0] === '+' ? s.x0 : s.x1) : (s.x0 + s.x1) / 2, s.y0, alongX ? (s.z0 + s.z1) / 2 : s.dir[0] === '+' ? s.z0 : s.z1);
    root.add(m);
  }
  return root;
}
