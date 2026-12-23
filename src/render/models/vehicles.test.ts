import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createHqGetawayVehicleVisual } from './courtyard';
import type { CargoHold } from './vehicles';

describe('Beute im Fluchtwagen', () => {
  for (const id of ['kastenwagen', 'kombi', 'limousine', 'rallye'] as const) {
    it(`${id}: Taschen stehen auf dem Boden im Laderaum und stecken nicht ineinander`, () => {
      const v = createHqGetawayVehicleVisual(id, 0);
      const boxes: THREE.Box3[] = [];
      let hold: CargoHold | undefined;
      v.group.traverse((o) => { hold ??= o.userData.hold as CargoHold; });
      v.setSecuredCount(9);
      v.group.updateMatrixWorld(true);
      for (const c of v.group.children) if (c.userData.noBatch && c instanceof THREE.Group) boxes.push(new THREE.Box3().setFromObject(c, true));
      expect(boxes.length).toBeGreaterThanOrEqual(2);
      for (const b of boxes) {
        expect(b.min.y).toBeGreaterThanOrEqual(hold!.floor - 0.005);
        expect(b.min.y).toBeLessThan(hold!.floor + 0.05);
        expect(b.max.y).toBeLessThan(hold!.top + 0.2);
        expect(b.min.z).toBeGreaterThan(hold!.z0);
        expect(b.max.z).toBeLessThan(hold!.z1);
        expect(Math.max(-b.min.x, b.max.x)).toBeLessThan(hold!.halfTop);
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(boxes[i].intersectsBox(boxes[j])).toBe(false);
    });
  }
});
