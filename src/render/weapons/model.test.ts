import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { attachmentsFor, isMelee, plainBuild, skinsFor, WEAPONS, type WeaponBuild } from '../../core/weapons';
import { createWeaponModel } from './model';

const meshes = (g: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  g.traverse((o) => o instanceof THREE.Mesh && out.push(o));
  return out;
};
const sound = (b: WeaponBuild): void => {
  const rig = createWeaponModel(b);
  for (const m of meshes(rig.group)) {
    const pos = m.geometry.getAttribute('position');
    expect(pos.count, JSON.stringify(b)).toBeGreaterThan(0);
    expect(Array.from(pos.array).every(Number.isFinite), JSON.stringify(b)).toBe(true);
  }
  rig.dispose();
};

describe('Waffenmodelle', () => {
  it.each(WEAPONS.map((w) => [w.id, w] as const))('%s ist fein genug gebaut und hat an jeder Anbaustelle einen Punkt', (_, w) => {
    const rig = createWeaponModel(plainBuild(w.id));
    expect(rig.partCount).toBeGreaterThan(isMelee(w.id) ? 8 : 40);
    expect(meshes(rig.group).length).toBeLessThan(45);
    for (const slot of [...w.slots, 'skin'] as const) expect(rig.hotspots[slot], slot).toBeDefined();
    const s = new THREE.Box3().setFromObject(rig.group).getSize(new THREE.Vector3());
    const [min, max] = isMelee(w.id) ? [0.12, 0.6] : ['pistol', 'revolver', 'machinePistol'].includes(w.cls) ? [0.15, 0.5] : [0.4, 1.6];
    // Nichts am Modell darf größer sein als die Waffe selbst, sonst zeigt die Werkstatt nur einen Punkt
    expect(Math.max(s.x, s.y)).toBeLessThan(0.6);
    expect(s.z).toBeGreaterThan(min);
    expect(s.z).toBeLessThan(max);
    // Mündung zeigt nach −z
    expect(rig.muzzlePoint.z).toBeLessThan(rig.hand.z);
    rig.dispose();
  });

  it.each(WEAPONS.map((w) => [w.id, w] as const))('%s nimmt jeden zugelassenen Aufsatz an', (_, w) => {
    for (const a of attachmentsFor(w.id)) sound({ ...plainBuild(w.id), attachments: { [a.slot]: a.id } });
  });

  it('Tarnung und Mutation lassen sich mit allem kombinieren', () => {
    for (const w of WEAPONS) {
      for (const s of skinsFor(w.id).slice(-3)) sound({ ...plainBuild(w.id), skin: s.id, mutated: true });
    }
  });

  it('nur mit Optik gibt es eine Linse', () => {
    expect(createWeaponModel(plainBuild('m4a1')).optic).toBeNull();
    expect(createWeaponModel({ ...plainBuild('m4a1'), attachments: { sight: 'holo' } }).optic?.id).toBe('holo');
    expect(createWeaponModel(plainBuild('awm')).optic).not.toBeNull();
  });
});
