/**
 * Titelbild aus den Modellen des Spiels: vier Leute kommen mit der Beute aus dem offenen Tresor.
 * Wird nur von `bilder.js` im Browser geladen, gehört nicht zum Spiel.
 */
import * as THREE from 'three';
import { DEFAULT_FIT, type CharacterFit } from '../../src/core/character';
import type { LootKind } from '../../src/core/mission';
import type { WeaponId } from '../../src/core/weapons';
import { createCharacter } from '../../src/render/models/character';
import { createLootBagModel } from '../../src/render/models/lootBag';
import { createVaultDoorModel, createLootPileModel } from '../../src/render/models/props';
import { getMaterial } from '../../src/render/materials';
import { createWeaponModel } from '../../src/render/weapons/model';
import { studioEnvironment } from '../../src/render/weapons/forge';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

interface Person { fit: Partial<CharacterFit>; x: number; z: number; turn: number; step: number; gun?: string; bag?: LootKind; pose?: 'two' | 'up' | 'down' }

/** Vorn die Anführerin im gelben Streifen, die anderen versetzt dahinter: keiner verdeckt den anderen. */
const CREW: Person[] = [
  { fit: { mask: 'haube', outfit: 'weiss', accent: 'gelb' }, x: 0.12, z: 2.5, turn: 0.05, step: 0.34, gun: 'wespe', pose: 'down', bag: 'gold' },
  { fit: { mask: 'clown', outfit: 'zirkus', accent: 'gelb' }, x: -0.95, z: 1.7, turn: 0.22, step: -0.32, gun: 'hammer', pose: 'down', bag: 'cash' },
  { fit: { mask: 'schweisser', outfit: 'overall', accent: 'gelb' }, x: 1.12, z: 1.62, turn: -0.2, step: -0.3, gun: 'falke', pose: 'up', bag: 'cash' },
  { fit: { mask: 'gold', outfit: 'geschaeft', accent: 'gelb' }, x: -1.85, z: 1.05, turn: 0.34, step: 0.3, gun: 'bruno', pose: 'down', bag: 'jewelry' },
];

function reach(shoulder: THREE.Group, elbow: THREE.Group, target: THREE.Vector3): void {
  const [upper, fore] = [0.3, 0.32];
  const to = target.clone().sub(shoulder.position);
  const d = THREE.MathUtils.clamp(to.length(), 0.12, upper + fore - 0.005);
  const bend = Math.PI - Math.acos(THREE.MathUtils.clamp((upper * upper + fore * fore - d * d) / (2 * upper * fore), -1, 1));
  elbow.rotation.set(-bend, 0, 0);
  const from = new THREE.Vector3(0, -upper - fore * Math.cos(bend), fore * Math.sin(bend)).normalize();
  shoulder.quaternion.setFromUnitVectors(from, to.normalize());
}

function person(p: Person, armed: boolean): THREE.Group {
  const c = createCharacter({ ...DEFAULT_FIT, ...p.fit } as CharacterFit);
  const s = p.step;
  c.leftHip.rotation.x = s;
  c.rightHip.rotation.x = -s;
  c.leftKnee.rotation.x = Math.max(0.05, -s * 0.9);
  c.rightKnee.rotation.x = Math.max(0.05, s * 0.9);
  c.upperBody.rotation.x = 0.06;
  c.leftShoulder.rotation.x = -s * 0.9;
  c.rightShoulder.rotation.x = s * 0.9;
  c.leftElbow.rotation.x = c.rightElbow.rotation.x = -0.35;
  if (p.bag) {
    const bag = createLootBagModel(p.bag);
    bag.scale.setScalar(0.7);
    bag.position.set(0, 0.3, -0.23);
    bag.rotation.set(Math.PI * 0.45, Math.PI, 0);
    c.upperBody.add(bag);
  }
  if (armed && p.gun) {
    const w = createWeaponModel({ id: p.gun as WeaponId, attachments: {}, skin: null, mutated: false });
    const h = new THREE.Group();
    h.add(w.group);
    const two = p.pose === 'two';
    if (two) {
      h.position.set(-0.15, 0.3, 0.27);
      h.rotation.set(-0.25, Math.PI - 0.75, 0);
    } else if (p.pose === 'up') {
      h.position.set(-0.3, 0.33, 0.27);
      h.rotation.set(-1.15, Math.PI, 0);
    } else {
      h.position.set(-0.34, -0.03, 0.16);
      h.rotation.set(0.95, Math.PI, 0);
    }
    h.updateMatrix();
    c.upperBody.add(h);
    reach(c.leftShoulder, c.leftElbow, w.hand.clone().applyMatrix4(h.matrix));
    if (two && w.support) {
      const second = w.support.clone();
      second.y -= 0.02;
      reach(c.rightShoulder, c.rightElbow, second.applyMatrix4(h.matrix));
    }
  }
  c.root.position.set(p.x, 0, p.z);
  c.root.rotation.y = p.turn;
  c.root.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true; });
  return c.root;
}

export interface Shot { w: number; h: number; pos: [number, number, number]; look: [number, number, number]; fov: number; shift?: [number, number] }

export function build(canvas: HTMLCanvasElement, armed: boolean): { shoot: (s: Shot) => string } {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0d0f);
  scene.fog = new THREE.Fog(0x0c0d0f, 9, 22);
  scene.environment = studioEnvironment();
  scene.environmentIntensity = 0.32;

  const wall = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.78, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.6, metalness: 0.5 });
  const floor = new THREE.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.55, metalness: 0.3 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xffd400, roughness: 0.7 });
  const black = new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.7 });
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = b.receiveShadow = true;
    scene.add(b);
    return b;
  };
  add(40, 0.2, 40, 0, -0.1, 0, floor);
  const W = 3.4, H = 3.5;
  add(16, 7, 0.5, -W / 2 - 8, 3.5, -1, wall);
  add(16, 7, 0.5, W / 2 + 8, 3.5, -1, wall);
  add(W, 3.5, 0.5, 0, H + 1.75, -1, wall);
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) add(0.22, 7, 0.16, side * (2.9 + i * 1.9), 3.5, -0.7, dark);
  add(34, 0.3, 0.3, 0, 4.25, -0.68, dark);
  // Warnstreifen an der Schwelle
  for (let i = -22; i < 22; i++) add(0.24, 0.012, 0.4, i * 0.24, 0.006, -0.35, i % 2 ? yellow : black);

  const door = createVaultDoorModel({ x: W, y: H, z: 0.5 });
  door.group.position.set(0, H / 2, -1);
  scene.add(door.group);
  door.leaf.rotation.y = 1.95;

  // Tresorraum: Regale voller Gold und Geld
  add(9, 5, 0.3, 0, 2.5, -8.2, getMaterial('vault-steel', 3, 2));
  for (const side of [-1, 1]) add(0.3, 5, 7, side * 3.4, 2.5, -4.7, getMaterial('vault-steel', 3, 2));
  add(9, 0.2, 7.4, 0, 4.4, -4.7, dark);
  for (const side of [-1, 1]) for (let z = 0; z < 4; z++) for (let y = 0; y < 4; y++) {
    const pile = createLootPileModel((y + z + (side > 0 ? 1 : 0)) % 2 ? 'gold' : 'cash');
    pile.position.set(side * 2.5, 0.12 + y * 0.85, -2.6 - z * 1.35);
    pile.rotation.y = side * -Math.PI / 2;
    scene.add(pile);
    add(1.1, 0.06, 1.25, side * 2.55, 0.02 + y * 0.85, -2.6 - z * 1.35, dark);
  }
  for (const x of [-0.8, 0.75]) {
    const pile = createLootPileModel('gold');
    pile.position.set(x, 0, -4.6 - x);
    pile.scale.setScalar(1.5);
    scene.add(pile);
  }

  for (const p of CREW) scene.add(person(p, armed));

  // Fliegende Scheine: feste Plätze, damit jedes Bild gleich aussieht
  const bill = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.075), new THREE.MeshStandardMaterial({ color: 0x86b98d, roughness: 0.8, side: THREE.DoubleSide }), 90);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < bill.count; i++) {
    e.set(rnd() * 6, rnd() * 6, rnd() * 6);
    const lying = i % 3 === 0;
    if (lying) e.set(-Math.PI / 2, 0, rnd() * 6);
    m.compose(new THREE.Vector3((rnd() - 0.5) * 7.5, lying ? 0.012 + i * 0.0002 : 0.3 + rnd() * 3.4, -0.6 + rnd() * 2.6), q.setFromEuler(e), new THREE.Vector3(1, 1, 1));
    bill.setMatrixAt(i, m);
  }
  scene.add(bill);

  const spot = (color: number, power: number, from: [number, number, number], to: [number, number, number], angle: number, shadow = false) => {
    const l = new THREE.SpotLight(color, power, 40, angle, 0.7, 1.6);
    l.position.set(...from);
    l.target.position.set(...to);
    if (shadow) {
      l.castShadow = true;
      l.shadow.mapSize.set(2048, 2048);
      l.shadow.bias = -0.0004;
      l.shadow.normalBias = 0.02;
    }
    scene.add(l, l.target);
  };
  spot(0xffb84a, 150, [0, 3.7, -6.5], [0, 0.6, 2.5], 0.75, true); // Gold im Rücken
  spot(0xffb030, 90, [0, 4, -3], [0, 0.5, -5], 1.1);
  spot(0xe6ecff, 66, [-3.2, 3.6, 7.5], [0, 1.1, 1.6], 0.5, true); // Führungslicht vorn
  spot(0xffe2b8, 30, [4.2, 2.6, 6.5], [0.4, 1.1, 1.6], 0.5);
  spot(0xff3a22, 40, [-7, 3.4, 1.5], [-2, 2, -1], 0.7);
  spot(0x3f7dff, 34, [7, 3.6, 1.5], [2.5, 2, -1], 0.7);
  for (const side of [-1, 1]) spot(0xffc766, 60, [side * 3.4, 2.6, -0.2], [side * 0.6, 1.3, 2], 0.6); // Kanten der Figuren gegen die Wand absetzen
  scene.add(new THREE.HemisphereLight(0x9fb0c8, 0x2a2520, 0.5));

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  return {
    shoot(s) {
      renderer.setPixelRatio(1);
      renderer.setSize(s.w, s.h, false);
      camera.aspect = s.w / s.h;
      camera.fov = s.fov;
      camera.position.set(...s.pos);
      camera.lookAt(...s.look);
      camera.updateProjectionMatrix();
      if (s.shift) camera.setViewOffset(s.w, s.h, -s.shift[0] * s.w, -s.shift[1] * s.h, s.w, s.h);
      else camera.clearViewOffset();
      const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(s.w, s.h, { type: THREE.HalfFloatType, samples: 8 }));
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(s.w, s.h), 0.16, 0.5, 1.0));
      composer.addPass(new OutputPass());
      composer.render();
      const url = canvas.toDataURL('image/png');
      composer.dispose();
      return url;
    },
  };
}
