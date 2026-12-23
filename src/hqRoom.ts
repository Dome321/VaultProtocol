import * as THREE from 'three';
import { buildOf, type ArsenalState } from './core/arsenal';
import { weaponById, type WeaponId } from './core/weapons';
import { createWeaponModel } from './render/weapons/model';
import { CELL, HQ_HEIGHT, hqBlocks, type HqDef, type HqLayout } from './core/headquarters';
import type { HqScene } from './render/hqScene';
import type { Physics } from './render/physics';

/** Wände, Möbel und Decke eines Hauptquartiers in die Physik setzen; liefert die Ids zum Entfernen. */
export function addRoom(physics: Physics, hq: HqDef, layout: HqLayout): string[] {
  const blocks = hqBlocks(hq, layout);
  // Decke: sonst springt man vom Regal durchs Dach
  blocks.push({ id: 'hqRoof', kind: 'floor', pos: { x: 0, y: HQ_HEIGHT + 0.1, z: 0 }, size: { x: hq.w * CELL + 0.6, y: 0.2, z: hq.d * CELL + 0.6 } });
  for (const b of blocks) physics.addBlock(b);
  physics.step(); // Strahlen und Abfragen sehen neue Kollider erst nach einem Schritt
  return blocks.map((b) => b.id!);
}

/** Ausgestellte Waffen im Raum mit den Aufsätzen und Tarnungen aus dem eigenen Bestand zeigen. */
export function showWeapons(scene: HqScene, arsenal: ArsenalState): void {
  scene.weaponModel = (id) => {
    if (!weaponById(id)) return null;
    const holder = new THREE.Group();
    const rig = createWeaponModel(buildOf(arsenal, id as WeaponId));
    rig.laserBeam?.removeFromParent(); // sonst wird der 14 m lange Strahl mitgemessen und die Waffe schrumpft
    const gun = rig.group;
    gun.rotation.y = Math.PI / 2;
    holder.add(gun);
    return holder;
  };
}
