import { describe, expect, it } from 'vitest';
import { findFocus, HoldInteraction, type Interactable } from './interaction';
import { vec3 } from './math';

const door: Interactable = { id: 'door', label: 'Tür', pos: vec3(0, 1, 2), radius: 2.5, holdTime: 1, enabled: true };
const vault: Interactable = {
  id: 'vault', label: 'Tresor', pos: vec3(3, 1, 0), radius: 2.5, holdTime: 2, requires: 'keycard', enabled: true,
};
const q = { playerPos: vec3(0, 1, 0), lookDir: vec3(0, 0, 1), inventory: new Set<string>() };

describe('findFocus', () => {
  it('findet das Objekt im Blickkegel', () => {
    const f = findFocus([door, vault], q);
    expect(f.kind).toBe('ready');
    if (f.kind === 'ready') expect(f.target.id).toBe('door');
  });

  it('ignoriert Objekte außerhalb der Reichweite oder hinter dem Spieler', () => {
    expect(findFocus([door], { ...q, lookDir: vec3(0, 0, -1) }).kind).toBe('none');
    expect(findFocus([door], { ...q, playerPos: vec3(0, 1, -5) }).kind).toBe('none');
  });

  it('meldet fehlende Voraussetzung', () => {
    const f = findFocus([vault], { ...q, playerPos: vec3(1.5, 1, 0), lookDir: vec3(1, 0, 0) });
    expect(f).toMatchObject({ kind: 'locked', missing: 'keycard' });
  });

  it('ignoriert deaktivierte Objekte', () => {
    expect(findFocus([{ ...door, enabled: false }], q).kind).toBe('none');
  });
});

describe('HoldInteraction', () => {
  it('schließt nach Haltedauer ab und setzt beim Loslassen zurück', () => {
    const h = new HoldInteraction();
    const focus = { kind: 'ready' as const, target: door };
    expect(h.update(0.5, focus, true)).toBeNull();
    expect(h.ratio()).toBeCloseTo(0.5);
    h.update(0.1, focus, false);
    expect(h.ratio()).toBe(0);
    expect(h.update(0.6, focus, true)).toBeNull();
    expect(h.update(0.6, focus, true)).toBe('door');
  });

  it('löst bei Dauerhalten nicht mehrfach aus', () => {
    const h = new HoldInteraction();
    const instant = { kind: 'ready' as const, target: { ...door, holdTime: 0 } };
    expect(h.update(0.016, instant, true)).toBe('door');
    expect(h.update(0.016, instant, true)).toBeNull();
    h.update(0.016, instant, false);
    expect(h.update(0.016, instant, true)).toBe('door');
  });
});
