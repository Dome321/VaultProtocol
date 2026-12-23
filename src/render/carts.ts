import * as THREE from 'three';
import { CART_HALF, CART_WIDTH, type Cart, type CartKind } from '../core/cart';
import { createLootBagModel } from './models/lootBag';
import type { Part } from './models/modelParts';
import { partsMesh } from './models/shopModels';
import type { Physics } from './physics';

const STEEL = '#aeb4b8';
const DARK = '#23262a';
const W = CART_WIDTH;
const L = CART_HALF * 2;

/** Vier Rollen: Gabel und kantiges Rad. */
const wheels = (x: number, z: number, r = 0.055): Part[] =>
  [[-x, -z], [x, -z], [-x, z], [x, z]].flatMap(([a, b]): Part[] => [[a, r, b, 0.035, r * 2, r * 2, DARK], [a, r, b, 0.034, r * 1.42, r * 1.42, '#6c7176', Math.PI / 4], [a, r * 2 + 0.02, b, 0.05, 0.05, 0.05, STEEL]]);

/** Vorn ist −z, der Griff sitzt hinten bei +z. */
const MODELS: Record<CartKind, () => Part[]> = {
  shopping: () => {
    const p: Part[] = [...wheels(W / 2 - 0.05, L / 2 - 0.07), [0, 0.17, 0, W - 0.06, 0.03, L - 0.08, STEEL], [-W / 2 + 0.05, 0.34, L / 2 - 0.1, 0.03, 0.34, 0.03, STEEL], [W / 2 - 0.05, 0.34, L / 2 - 0.1, 0.03, 0.34, 0.03, STEEL], [0, 0.5, 0, W - 0.04, 0.02, L - 0.04, STEEL]];
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) p.push([s * (W / 2 - 0.015), 0.7, -L / 2 + 0.04 + i * 0.095, 0.012, 0.38, 0.012, STEEL]);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) p.push([-W / 2 + 0.03 + i * 0.1, 0.7, s * (L / 2 - 0.015), 0.012, 0.38, 0.012, STEEL]);
    for (const y of [0.6, 0.9]) p.push([0, y, -L / 2 + 0.013, W, 0.022, 0.022, STEEL], [0, y, L / 2 - 0.013, W, 0.022, 0.022, STEEL], [-W / 2 + 0.012, y, 0, 0.022, 0.02, L, STEEL], [W / 2 - 0.012, y, 0, 0.022, 0.02, L, STEEL]);
    p.push([-W / 2 + 0.03, 0.97, L / 2 + 0.03, 0.025, 0.12, 0.025, STEEL], [W / 2 - 0.03, 0.97, L / 2 + 0.03, 0.025, 0.12, 0.025, STEEL], [0, 1.03, L / 2 + 0.05, W, 0.045, 0.045, '#2f8f4a']);
    return p;
  },
  handtruck: () => [
    [-W / 2 + 0.03, 0.11, L / 2 - 0.16, 0.05, 0.22, 0.22, DARK], [W / 2 - 0.03, 0.11, L / 2 - 0.16, 0.05, 0.22, 0.22, DARK], [0, 0.11, L / 2 - 0.16, W - 0.1, 0.03, 0.03, STEEL],
    [0, 0.04, -0.06, W - 0.12, 0.025, 0.5, STEEL], [-0.18, 0.62, L / 2 - 0.2, 0.035, 1.14, 0.035, '#c33a2c'], [0.18, 0.62, L / 2 - 0.2, 0.035, 1.14, 0.035, '#c33a2c'],
    ...[0.3, 0.6, 0.9].map((y): Part => [0, y, L / 2 - 0.205, 0.34, 0.035, 0.02, '#c33a2c']), [-0.18, 1.17, L / 2 - 0.12, 0.04, 0.04, 0.2, DARK], [0.18, 1.17, L / 2 - 0.12, 0.04, 0.04, 0.2, DARK],
  ],
  luggage: () => [
    ...wheels(W / 2 - 0.05, L / 2 - 0.07), [0, 0.17, 0, W, 0.05, L, '#7a1f2b'], [0, 0.17, 0, W + 0.014, 0.03, L + 0.014, '#c9a24a'],
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]): Part => [a * (W / 2 - 0.025), 0.9, b * (L / 2 - 0.025), 0.03, 1.42, 0.03, '#c9a24a']),
    [0, 1.62, L / 2 - 0.025, W, 0.03, 0.032, '#c9a24a'], [0, 1.62, -L / 2 + 0.025, W, 0.03, 0.032, '#c9a24a'], [-W / 2 + 0.025, 1.625, 0, 0.032, 0.03, L - 0.08, '#c9a24a'], [W / 2 - 0.025, 1.625, 0, 0.032, 0.03, L - 0.08, '#c9a24a'],
  ],
  roll: () => {
    const p: Part[] = [...wheels(W / 2 - 0.05, L / 2 - 0.07), [0, 0.165, 0, W, 0.05, L, '#3f474e']];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) p.push([s * (W / 2 - 0.013), 0.75, -L / 2 + 0.04 + (i * (L - 0.08)) / 3, 0.022, 1.12, 0.022, STEEL]);
      for (const y of [0.55, 0.9, 1.3]) p.push([s * (W / 2 - 0.013), y, 0, 0.016, 0.018, L - 0.03, STEEL]);
    }
    p.push([0, 1.05, L / 2 + 0.01, W, 0.035, 0.035, '#ffd400'], [0, 0.5, L / 2 - 0.013, W - 0.06, 0.018, 0.016, STEEL]);
    return p;
  },
  folding: () => [
    ...wheels(W / 2 - 0.07, L / 2 - 0.08, 0.045), [0, 0.13, 0, W - 0.06, 0.035, L - 0.04, '#2f5f8f'], [0, 0.151, 0, W - 0.14, 0.01, L - 0.14, DARK],
    [-W / 2 + 0.07, 0.56, L / 2 - 0.05, 0.025, 0.84, 0.025, STEEL], [W / 2 - 0.07, 0.56, L / 2 - 0.05, 0.025, 0.84, 0.025, STEEL], [0, 0.985, L / 2 - 0.05, W - 0.1, 0.035, 0.035, DARK],
  ],
};

/** Ladefläche: Höhe und Stapelplätze (quer liegend, nichts ragt durch die Seiten). */
const DECK: Record<CartKind, { y: number; at: readonly (readonly [number, number])[] }> = {
  shopping: { y: 0.512, at: [[0.19, 0], [-0.19, 0], [0, 1]] },
  handtruck: { y: 0.054, at: [[-0.05, 0], [-0.05, 1]] },
  luggage: { y: 0.196, at: [[0.2, 0], [-0.2, 0], [0.2, 1], [-0.2, 1]] },
  roll: { y: 0.192, at: [[0.2, 0], [-0.2, 0], [0.2, 1], [-0.2, 1]] },
  folding: { y: 0.157, at: [[0.17, 0], [-0.19, 0]] },
};
/** Eine Tasche füllt höchstens diesen Platz: quer, hoch, längs. */
const SLOT = { w: W - 0.07, h: 0.32, d: 0.35 };

/** Tasche in den Stapelplatz einpassen: dreht die lange Seite quer und verkleinert nur, wenn sie nicht passt. */
function packed(kind: Parameters<typeof createLootBagModel>[0]): { holder: THREE.Group; h: number } {
  const bag = createLootBagModel(kind);
  const holder = new THREE.Group();
  holder.add(bag);
  const box = new THREE.Box3().setFromObject(bag);
  let s = box.getSize(new THREE.Vector3());
  if (s.y > s.x || s.y > s.z * 1.6) {
    // Hochkantes (Gemälde) flach legen
    bag.rotation.x = -Math.PI / 2;
    box.setFromObject(bag);
    s = box.getSize(new THREE.Vector3());
  }
  if (s.z > s.x) {
    bag.rotation.y = Math.PI / 2;
    box.setFromObject(bag);
    s = box.getSize(new THREE.Vector3());
  }
  const k = Math.min(1, SLOT.w / s.x, SLOT.h / s.y, SLOT.d / s.z);
  const c = box.getCenter(new THREE.Vector3());
  bag.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  holder.scale.setScalar(k);
  return { holder, h: s.y * k };
}

interface View {
  root: THREE.Group;
  load: THREE.Group;
  key: string;
}

/** Zeichnet die Transportwagen samt Ladung und stellt sie der eigenen Figur in den Weg. */
export class CartVisuals {
  private readonly views = new Map<string, View>();

  constructor(private readonly scene: THREE.Scene, private readonly physics: Physics | null) {}

  sync(carts: readonly Cart[], viewIndex: number, me: { x: number; z: number }, dt: number): void {
    for (const c of carts) {
      let v = this.views.get(c.id);
      if (!v) {
        const root = new THREE.Group();
        const load = new THREE.Group();
        root.add(partsMesh(MODELS[c.kind]()), load);
        root.position.set(c.pos.x, c.pos.y, c.pos.z);
        root.rotation.y = c.yaw;
        this.scene.add(root);
        v = { root, load, key: '' };
        this.views.set(c.id, v);
      }
      // Logik läuft mit 60 Schritten, das Bild vielleicht schneller: weich nachführen
      const k = 1 - Math.exp(-dt * (c.by === null ? 14 : 26));
      v.root.position.x += (c.pos.x - v.root.position.x) * k;
      v.root.position.y += (c.pos.y - v.root.position.y) * k;
      v.root.position.z += (c.pos.z - v.root.position.z) * k;
      v.root.rotation.y += Math.atan2(Math.sin(c.yaw - v.root.rotation.y), Math.cos(c.yaw - v.root.rotation.y)) * k;
      const key = c.bags.map((b) => b.id).join('|');
      if (key !== v.key) {
        v.key = key;
        v.load.clear();
        const { y, at } = DECK[c.kind];
        const top: number[] = [];
        c.bags.forEach((b, i) => {
          const [z, layer] = at[i];
          const p = packed(b.kind);
          const base = layer ? Math.max(...top) : y;
          p.holder.position.set(0, base, z);
          top.push(base + p.h);
          v!.load.add(p.holder);
        });
      }
      const close = Math.hypot(me.x - c.pos.x, me.z - c.pos.z) < 0.55;
      this.physics?.setObstacle(c.id, c.by === viewIndex || close ? null : { pos: c.pos, yaw: c.yaw, size: { x: CART_WIDTH, y: 1, z: CART_HALF * 2 } });
    }
  }
}
