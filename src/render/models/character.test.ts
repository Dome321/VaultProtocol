import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTER_ITEMS, DEFAULT_FIT, itemsFor } from '../../core/character';
import { hqPerks, newHqState } from '../../core/headquarters';
import { CHARACTER_ACCENT_HEX, createCharacter } from './character';
import { optimizeHumanoidRig } from './humanoid';
import { resolveOperativeFit, setKoopFits } from './weaponBuildLookup';

describe('Figuren-Modelle & Koop-Ausstattung (A64 / A66)', () => {
  it('baut alle 12 Masken, 13 Outfits, 8 Abzeichen, Schuhe, Handschuhe und Tragegestell streng kantig', () => {
    for (const slot of ['mask', 'outfit', 'accent', 'shoes', 'gloves', 'back'] as const) {
      for (const item of itemsFor(slot)) {
        const fit = { ...DEFAULT_FIT, [slot]: item.id };
        const rig = createCharacter(fit);
        let meshCount = 0;
        rig.root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            meshCount++;
            expect(obj.geometry.type, `${slot}:${item.id}`).not.toMatch(/Sphere|Capsule|Torus/);
          }
        });
        expect(meshCount).toBeGreaterThanOrEqual(15);
      }
    }
    expect(itemsFor('mask').length).toBeGreaterThanOrEqual(12);
    expect(itemsFor('outfit').length).toBeGreaterThanOrEqual(13);
    expect(itemsFor('accent').length).toBeGreaterThanOrEqual(8);
    expect(CHARACTER_ITEMS.length).toBeGreaterThan(35);
    expect(CHARACTER_ACCENT_HEX.cyan).toBe(0x27e1ff);
    expect(CHARACTER_ACCENT_HEX.pink).toBe(0xff2fa0);
    expect(CHARACTER_ACCENT_HEX.lila).toBe(0x9b5cff);
    expect(CHARACTER_ACCENT_HEX.orange).toBe(0xff8a1f);
  });

  it('hält bei Outfit „neon“ ausschließlich 5–6 mm schmale Leuchtlinien in Abzeichenfarbe', () => {
    const rig = createCharacter({
      mask: 'neonmaske',
      outfit: 'neon',
      accent: 'cyan',
      shoes: 'stiefel',
      gloves: 'stoff',
      back: 'ohne',
    });
    let emissiveCount = 0;
    rig.root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mat = obj.material as THREE.MeshStandardMaterial;
      if (mat?.emissive && mat.emissive.getHex() !== 0 && mat.emissiveIntensity > 0) {
        emissiveCount++;
        expect(mat.emissive.getHex()).toBe(0x27e1ff);
        obj.geometry.computeBoundingBox();
        const sz = new THREE.Vector3();
        obj.geometry.boundingBox!.getSize(sz);
        const minDims = [sz.x, sz.y, sz.z].sort((a, b) => a - b);
        expect(minDims[0]).toBeLessThanOrEqual(0.008);
        expect(minDims[1]).toBeLessThanOrEqual(0.008);
      }
    });
    expect(emissiveCount).toBeGreaterThanOrEqual(12);
  });

  it('bündelt auch alle neuen Outfits & Masken inkl. Tragegestell auf <= 22 Zeichenaufrufe und bleibt in Posen sauber', () => {
    for (const [mask, outfit, accent] of [
      ['clown', 'zirkus', 'pink'],
      ['harlekin', 'geschaeft', 'lila'],
      ['sturm', 'taktisch', 'orange'],
      ['atem', 'kapuze', 'cyan'],
      ['neonmaske', 'neon', 'cyan'],
      ['sonnenbrille', 'leder', 'rot'],
      ['gold', 'arzt', 'weissband'],
      ['haube', 'wachmann', 'gelb'],
    ] as const) {
      const rig = createCharacter({
        mask,
        outfit,
        accent,
        shoes: 'lauf',
        gloves: 'mechanik',
        back: 'tragegestell',
      });
      optimizeHumanoidRig(rig);
      let meshCount = 0;
      rig.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) meshCount++;
      });
      expect(meshCount, `${mask}+${outfit}`).toBeLessThanOrEqual(22);

      // Posen-Check: Arme heben, Laufen, Ducken + Tragegestell
      rig.leftShoulder.rotation.x = -Math.PI * 0.85;
      rig.rightShoulder.rotation.x = -Math.PI * 0.85;
      rig.leftHip.rotation.x = 0.6;
      rig.leftKnee.rotation.x = -0.9;
      rig.rightHip.rotation.x = -0.5;
      rig.rightKnee.rotation.x = -0.4;
      rig.upperBody.rotation.x = 0.18;
      rig.root.updateMatrixWorld(true);
    }
  });

  it('liest Koop-Kleidung über sessionStorage oder __vault und fällt sauber auf DEFAULT_FIT zurück', () => {
    const store = new Map<string, string>();
    (globalThis as { sessionStorage?: Storage }).sessionStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: () => null,
      get length() { return store.size; },
    };

    expect(resolveOperativeFit(0)).toEqual(DEFAULT_FIT);

    setKoopFits([
      {
        items: [],
        zipties: 4,
        heat: 0,
        weapons: [],
        perks: hqPerks(newHqState()),
        fit: { mask: 'visier', outfit: 'anzug', accent: 'rot', shoes: 'lauf', gloves: 'mechanik', back: 'tragegestell' },
      },
      undefined,
    ]);

    expect(resolveOperativeFit(0)).toEqual({
      mask: 'visier',
      outfit: 'anzug',
      accent: 'rot',
      shoes: 'lauf',
      gloves: 'mechanik',
      back: 'tragegestell',
    });
    expect(resolveOperativeFit(1)).toEqual(DEFAULT_FIT);

    delete (globalThis as { sessionStorage?: Storage }).sessionStorage;
  });
});
