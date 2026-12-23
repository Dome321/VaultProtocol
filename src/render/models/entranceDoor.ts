import * as THREE from 'three';
import type { Block } from '../../core/mission';
import { getWindowGlassMaterial } from './outsideWorld';

export interface EntranceDoorVisual {
  /** Türflügel (beweglich); der Rahmen steckt in `frame`. */
  group: THREE.Group;
  frame: THREE.Group;
  /** Aufgebrochen: Flügel schlagen nach innen. */
  breach(): void;
  update(nowMs: number): void;
}

const LEAF_H = 2.35;

const metal = new THREE.MeshStandardMaterial({ color: 0x20262e, roughness: 0.38, metalness: 0.75 });
const steel = new THREE.MeshStandardMaterial({ color: 0x5b6672, roughness: 0.5, metalness: 0.55 });
const bar = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.25, metalness: 0.9 });

const signs = new Map<string, THREE.Texture>();
function sign(text: string, bg: string, fg: string): THREE.MeshBasicMaterial {
  let t = signs.get(text);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = fg;
    g.font = "bold 34px 'Barlow Condensed', sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 34);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    signs.set(text, t);
  }
  return new THREE.MeshBasicMaterial({ map: t });
}

/**
 * Eingang in einer Außenwand: `mainDoor` = zweiflügelige Glastür mit Oberlicht, sonst Stahltür mit Panikstange.
 * `out` zeigt nach draußen (+1/−1 auf der Querachse).
 */
export function createEntranceDoor(b: Block, out: number, wallMat: THREE.Material): EntranceDoorVisual {
  const main = b.id === 'mainDoor';
  const alongX = b.size.x >= b.size.z;
  const w = alongX ? b.size.x : b.size.z;
  const thick = alongX ? b.size.z : b.size.x;
  const h = b.size.y;
  const leafH = Math.min(LEAF_H, h - 0.3);
  const y0 = -h / 2;
  const group = new THREE.Group();
  const frame = new THREE.Group();
  // lokal: x = entlang der Wand, +z = nach draußen
  const turn = alongX ? (out > 0 ? 0 : Math.PI) : (out * Math.PI) / 2;
  for (const g of [group, frame]) {
    g.position.set(b.pos.x, b.pos.y, b.pos.z);
    g.rotation.y = turn;
  }
  const box = (to: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
    return m;
  };
  for (const s of [-1, 1]) box(frame, metal, s * (w / 2 - 0.035), y0 + leafH / 2, 0, 0.07, leafH, thick + 0.06);
  box(frame, metal, 0, y0 + leafH + 0.04, 0, w, 0.08, thick + 0.06);
  box(frame, metal, 0, y0 + 0.012, 0, w - 0.14, 0.024, thick + 0.04);
  const over = h - leafH - 0.08;
  if (main && over > 0.5) {
    const lintel = Math.min(0.35, over * 0.4);
    box(frame, wallMat, 0, h / 2 - lintel / 2, 0, w, lintel, thick);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, over - lintel), getWindowGlassMaterial());
    pane.position.set(0, y0 + leafH + 0.08 + (over - lintel) / 2, 0);
    frame.add(pane);
    for (const x of [-w / 2 + 0.03, 0, w / 2 - 0.03]) box(frame, metal, x, y0 + leafH + 0.08 + (over - lintel) / 2, 0, 0.05, over - lintel, 0.06);
  } else if (over > 0.02) box(frame, wallMat, 0, h / 2 - over / 2, 0, w, over, thick);
  // Vordach und Schilder
  if (main) {
    box(frame, metal, 0, y0 + leafH + 0.16, thick / 2 + 0.6, w + 0.7, 0.09, 1.2);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.25), sign('EINGANG', '#10151c', '#ffe3a1'));
    s.position.set(0, y0 + leafH + 0.35, thick / 2 + 1.0);
    frame.add(s);
  }
  const exit = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.155), sign('AUSGANG', '#0e5c33', '#ecfdf5'));
  exit.position.set(0, y0 + leafH + 0.2, -thick / 2 - 0.045);
  exit.rotation.y = Math.PI;
  frame.add(exit);

  const leaves: { pivot: THREE.Group; to: number }[] = [];
  const count = main || w > 1.7 ? 2 : 1;
  const lw = (w - 0.14) / count;
  for (let i = 0; i < count; i++) {
    const s = count === 1 ? -1 : i ? 1 : -1;
    const pivot = new THREE.Group();
    pivot.position.set(s * (w / 2 - 0.07), y0, 0);
    const c = -s * (lw / 2);
    if (main) {
      for (const [x, sx] of [[c - lw / 2 + 0.045, 0.07], [c + lw / 2 - 0.045, 0.07]]) box(pivot, metal, x, leafH / 2 + 0.02, 0, sx, leafH - 0.04, 0.05);
      box(pivot, metal, c, 0.16, 0, lw - 0.16, 0.26, 0.05);
      box(pivot, metal, c, leafH - 0.05, 0, lw - 0.16, 0.09, 0.05);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(lw - 0.16, leafH - 0.4), getWindowGlassMaterial());
      pane.position.set(c, leafH / 2 + 0.1, 0);
      pivot.add(pane);
      for (const z of [-0.07, 0.07]) box(pivot, bar, -s * (lw - 0.14), 1.08, z, 0.03, 0.7, 0.03);
    } else {
      box(pivot, steel, c, leafH / 2 + 0.02, 0, lw - 0.02, leafH - 0.04, 0.06);
      box(pivot, metal, c, 1.0, -0.06, lw - 0.2, 0.09, 0.05);
      box(pivot, bar, c, 1.0, -0.1, lw - 0.3, 0.05, 0.04);
      box(pivot, metal, c, 0.18, 0, lw - 0.06, 0.28, 0.07);
    }
    group.add(pivot);
    leaves.push({ pivot, to: s * (i ? 1.9 : 1.72) });
  }

  let start = -1;
  return {
    group,
    frame,
    breach() {
      if (start < 0) start = performance.now();
    },
    update(nowMs) {
      if (start < 0) return;
      const t = Math.min(1, (nowMs - start) / 420);
      // schlägt durch und federt nach
      const k = t < 1 ? 1.12 * (1 - (1 - t) ** 3) : 1 + 0.12 * Math.exp(-(nowMs - start - 420) / 130) * Math.cos((nowMs - start - 420) / 70);
      for (const l of leaves) l.pivot.rotation.y = -l.to * k;
    },
  };
}
