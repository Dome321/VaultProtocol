import * as THREE from 'three';
import type { LootKind } from '../../core/loot';
import { batchStaticGroup } from './staticBatch';

/**
 * Beutetaschen-Modelle für alle 5 Beutearten aus `src/core/loot.ts`:
 * - 'cash': taktische Duffelbag mit grünen Akzenten
 * - 'gold': wuchtige gepanzerte Schwerlast-Goldtasche
 * - 'bonds': dunkelgrüne Leder-Aktenmappe mit Messingverschlüssen (Wertpapiere)
 * - 'jewelry': bordeauxrote gepolsterte Schmuckkassette mit Silber-Verschluss
 * - 'painting': verpackter Kunst-Gemälderahmen mit goldenen Kantenschonern & Tragegurt
 */

const matCashFabric = new THREE.MeshStandardMaterial({ color: 0x22382c, roughness: 0.85, metalness: 0.05 });
const matCashAccent = new THREE.MeshStandardMaterial({ color: 0x3ecf6e, roughness: 0.6, emissive: 0x103a1e, emissiveIntensity: 0.35 });
const matGoldCase = new THREE.MeshStandardMaterial({ color: 0x2f333b, roughness: 0.55, metalness: 0.45 });
const matGoldBar = new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.25, metalness: 0.88, emissive: 0x423000, emissiveIntensity: 0.25 });
const matBondsCase = new THREE.MeshStandardMaterial({ color: 0x1b3d2f, roughness: 0.72, metalness: 0.08 });
const matJewelryCase = new THREE.MeshStandardMaterial({ color: 0x5c1728, roughness: 0.68, metalness: 0.12 });
const matPaintingWrap = new THREE.MeshStandardMaterial({ color: 0x303640, roughness: 0.85, metalness: 0.05 });
const matBrass = new THREE.MeshStandardMaterial({ color: 0xc9a246, roughness: 0.3, metalness: 0.88 });
const matStrap = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.8 });
const matMetal = new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.3, metalness: 0.85 });

export function createLootBagModel(kind: LootKind): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'cash') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.52, 12), matCashFabric);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.18;
    body.castShadow = true;
    body.receiveShadow = true;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.34), matStrap);
    base.position.y = 0.03;
    g.add(body, base);
    for (const x of [-0.14, 0.14]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.37, 0.39), matStrap);
      strap.position.set(x, 0.19, 0);
      g.add(strap);
    }
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.03), matMetal);
    zip.position.set(0, 0.365, 0);
    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.38), matCashAccent);
    tag.position.set(0, 0.24, 0);
    g.add(zip, tag);
  } else if (kind === 'gold') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.38, 0.42), matGoldCase);
    frame.position.y = 0.2;
    frame.castShadow = true;
    frame.receiveShadow = true;
    const goldStrip = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.28), matGoldBar);
    goldStrip.position.set(0, 0.38, 0);
    g.add(frame, goldStrip);
    for (const x of [-0.21, 0.21]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 0.45), matStrap);
      strap.position.set(x, 0.21, 0);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, 0.06), matMetal);
      clasp.position.set(x, 0.25, 0.22);
      g.add(strap, clasp);
    }
    for (const z of [-0.21, 0.21]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.03), matGoldBar);
      bar.position.set(0, 0.05, z);
      g.add(bar);
    }
  } else if (kind === 'bonds') {
    // Flacher smaragdgrüner Wertpapier-Aktenkoffer mit Messingbeschlägen
    const brief = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.36), matBondsCase);
    brief.position.y = 0.08;
    brief.castShadow = true;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), matStrap);
    handle.position.set(0, 0.18, 0.16);
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.016, 12), matBrass);
    seal.position.set(0, 0.166, 0);
    for (const x of [-0.15, 0.15]) {
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.025), matBrass);
      lock.position.set(x, 0.1, 0.188);
      g.add(lock);
    }
    g.add(brief, handle, seal);
  } else if (kind === 'jewelry') {
    // Bordeauxrote Schmuck-Transportkassette mit Silberkanten & Edelstein-Emblem
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.3), matJewelryCase);
    box.position.y = 0.11;
    box.castShadow = true;
    const lidRim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.03, 0.32), matMetal);
    lidRim.position.y = 0.18;
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.04, 0),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.12, emissive: 0x0ea5e9, emissiveIntensity: 0.45 }),
    );
    gem.position.set(0, 0.23, 0);
    g.add(box, lidRim, gem);
  } else {
    // Verpacktes Kunstgemälde (flacher Rahmen mit goldenen Ecken & Kreuzgurt)
    const canvasPkg = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.56), matPaintingWrap);
    canvasPkg.position.y = 0.045;
    canvasPkg.castShadow = true;
    for (const [cx, cz] of [
      [-0.36, -0.26],
      [0.36, -0.26],
      [-0.36, 0.26],
      [0.36, 0.26],
    ]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.105, 0.09), matBrass);
      corner.position.set(cx, 0.045, cz);
      g.add(corner);
    }
    const strapA = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.58), matStrap);
    strapA.position.y = 0.045;
    const strapB = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.11, 0.06), matStrap);
    strapB.position.y = 0.045;
    g.add(canvasPkg, strapA, strapB);
  }

  batchStaticGroup(g, {
    preserveLocalOrigin: true,
    mergeVertexColors: true,
    mergeMetalIntoMatte: true,
    forceCastShadow: true,
  });

  return g;
}

/**
 * Dezente First-Person-Darstellung der getragenen Beute (links unten, damit rechts Platz für die Pistole ist!).
 */
export class CarriedBagRig {
  readonly group = new THREE.Group();
  private readonly models: Record<LootKind, THREE.Group>;
  private bobTime = 0;

  constructor(camera: THREE.Camera) {
    const kinds: LootKind[] = ['cash', 'gold', 'bonds', 'jewelry', 'painting'];
    this.models = {} as Record<LootKind, THREE.Group>;
    for (const k of kinds) {
      const m = createLootBagModel(k);
      m.scale.setScalar(k === 'painting' ? 0.44 : 0.52);
      m.rotation.set(0.22, 0.45, -0.14);
      m.visible = false;
      this.group.add(m);
      this.models[k] = m;
    }

    // Unten links an der linken Schulter, damit rechts freie Sicht für die First-Person-Pistole bleibt!
    this.group.position.set(-0.42, -0.38, -0.58);
    this.group.visible = false;
    camera.add(this.group);
  }

  sync(kind: LootKind | null, moveDelta: number): void {
    if (!kind) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    for (const k of Object.keys(this.models) as LootKind[]) {
      this.models[k].visible = k === kind;
    }

    if (moveDelta > 0.001) {
      this.bobTime += moveDelta * (kind === 'gold' ? 5.5 : 4.2);
    }
    const amp = kind === 'gold' ? 0.018 : 0.01;
    this.group.position.x = -0.42 + Math.cos(this.bobTime * 0.5) * amp;
    this.group.position.y = -0.38 + Math.abs(Math.sin(this.bobTime)) * amp * 1.4;
    // Beutesack pendelt beim Gehen ±4° (0,07 rad)
    this.group.rotation.z = Math.sin(this.bobTime * 0.5) * 0.07;
  }
}
