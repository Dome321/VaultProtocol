import { describe, expect, it } from 'vitest';
import { activeLayout, FURNITURE, hqById, newHqState } from './headquarters';
import { aimItem, aimRoom, BuildMode, itemBox, WALL_ITEM_Y } from './hqbuild';
import type { Vec3 } from './math';

const HQ = hqById('hinterhof')!; // 10 × 8 m
const EYE: Vec3 = { x: 0, y: 1.6, z: 3 };
const FAR: Vec3 = { x: 0, y: 0, z: 3 };
const to = (p: Vec3, eye = EYE): Vec3 => {
  const d = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z };
  const l = Math.hypot(d.x, d.y, d.z);
  return { x: d.x / l, y: d.y / l, z: d.z / l };
};
const setup = (balance = 100000) => {
  const state = newHqState();
  const wallet = { balance };
  return { state, wallet, b: new BuildMode(state, wallet), items: () => activeLayout(state).items };
};

describe('Baumodus im Hauptquartier', () => {
  it('Blickpunkt auf Boden und Wand', () => {
    expect(aimRoom(HQ, EYE, to({ x: 1, y: 0, z: 1 })).point).toMatchObject({ x: expect.closeTo(1), y: expect.closeTo(0), z: expect.closeTo(1) });
    expect(aimRoom(HQ, EYE, { x: 0, y: 0, z: -1 }).point.z).toBeCloseTo(-4);
  });

  it('stellt Möbel dorthin, wo man hinschaut, zieht Geld ab und behält das Möbel in der Hand', () => {
    const { b, wallet, items } = setup();
    b.take('couch');
    b.update(EYE, to({ x: 0, y: 0, z: 0 }), FAR);
    expect(b.ghost?.result).toBe('ok');
    expect(b.confirm()).toBe('ok');
    expect(wallet.balance).toBe(98200);
    const box = itemBox(HQ, items()[0])!;
    expect(Math.abs(box.pos.x)).toBeLessThanOrEqual(0.25);
    expect(b.item).toBe('couch');
    b.update(EYE, to({ x: 0, y: 0, z: 0 }), FAR);
    expect(b.ghost?.result).toBe('overlap');
    expect(b.confirm()).toBe('overlap');
    expect(items().length).toBe(1);
  });

  it('rückt an die Wand statt nach draußen und stellt niemanden zu', () => {
    const { b } = setup();
    b.take('regal');
    b.update(EYE, to({ x: -5, y: 0.5, z: 0 }), FAR);
    expect(b.ghost).toMatchObject({ x: 0, result: 'ok' });
    b.update(EYE, to({ x: 0, y: 0, z: 1 }), { x: 0, y: 0, z: 1 });
    expect(b.ghost?.result).toBe('person');
  });

  it('Bilder springen an die angeschaute Wand und drehen sich passend', () => {
    const { b, items } = setup();
    b.take('bild-hafen');
    b.update(EYE, to({ x: 0, y: WALL_ITEM_Y, z: -4 }), FAR);
    expect(b.ghost).toMatchObject({ z: 0, rot: 0, result: 'ok' });
    b.update(EYE, to({ x: -5, y: WALL_ITEM_Y, z: 0 }), FAR);
    expect(b.ghost).toMatchObject({ x: 0, rot: 3, result: 'ok' });
    b.update(EYE, to({ x: 5, y: WALL_ITEM_Y, z: 0 }), FAR);
    expect(b.ghost).toMatchObject({ x: 19, rot: 1, result: 'ok' });
    expect(b.confirm()).toBe('ok');
    expect(items()[0].rot).toBe(1);
    // mitten im Raum gibt es keine Wand
    b.update({ x: 0, y: 1.6, z: 0 }, to({ x: 0.1, y: 0, z: -0.1 }, { x: 0, y: 1.6, z: 0 }), FAR);
    expect(b.ghost?.result).toBe('needsWall');
  });

  it('verschieben, drehen, verkaufen', () => {
    const { b, wallet, items } = setup();
    b.take('esstisch');
    b.update(EYE, to({ x: 0, y: 0, z: 0 }), FAR);
    b.confirm();
    b.cancel();
    b.update(EYE, to(itemBox(HQ, items()[0])!.pos), FAR);
    expect(b.target).toBe(items()[0].uid);
    expect(b.pickUp()).toBe(true);
    b.rotate();
    b.update(EYE, to({ x: -2, y: 0, z: -1 }), FAR);
    expect(b.confirm()).toBe('ok');
    expect(b.item).toBeNull();
    expect(items()[0].rot).toBe(1);
    expect(items().length).toBe(1);
    expect(wallet.balance).toBe(98600);
    b.update(EYE, to(itemBox(HQ, items()[0])!.pos), FAR);
    expect(b.sell()).toBe('ok');
    expect(items().length).toBe(0);
    expect(wallet.balance).toBe(99300);
  });

  it('zu wenig Geld zeigt schon die Vorschau, verschieben geht trotzdem', () => {
    const { b, wallet, items } = setup(250);
    b.take('hocker');
    b.update(EYE, to({ x: 0, y: 0, z: 0 }), FAR);
    b.confirm();
    expect(wallet.balance).toBe(0);
    b.update(EYE, to({ x: 2, y: 0, z: 0 }), FAR);
    expect(b.ghost?.result).toBe('insufficientFunds');
    b.cancel();
    b.update(EYE, to(itemBox(HQ, items()[0])!.pos), FAR);
    b.pickUp();
    b.update(EYE, to({ x: 2, y: 0, z: 0 }), FAR);
    expect(b.ghost?.result).toBe('ok');
  });

  it('jedes Möbel aus dem Katalog lässt sich irgendwo aufstellen', () => {
    for (const f of FURNITURE) {
      const { b } = setup(1e7);
      b.take(f.id);
      b.update(EYE, to(f.mount === 'wall' ? { x: 0, y: WALL_ITEM_Y, z: -4 } : { x: 0, y: 0, z: -1 }), FAR);
      expect(b.confirm(), f.id).toBe('ok');
    }
    expect(aimItem(HQ, [], EYE, { x: 0, y: 0, z: -1 })).toBeNull();
  });
});
