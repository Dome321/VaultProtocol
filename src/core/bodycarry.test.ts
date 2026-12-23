import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import { BODY_CARRY_SPEED, HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { distanceXZ, normalize, sub, vec3, type Vec3 } from './math';

const DT = 1 / 60;
const behind = vec3(-11, 1, -3.3);
const guardAt = vec3(-11, 1.2, -2);

function standAt(pos: Vec3, lookAt: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(lookAt, pos)), stance: 'crouch', moving: false, holdingInteract: false, ...extra };
}
function tick(s: HeistSession, input: PlayerFrameInput, seconds: number, events: HeistEvent[] = []) {
  for (let t = 0; t < seconds; t += DT) events.push(...s.update(DT, input).events);
  return events;
}

/** Hallen-Wache überwältigen und den Pager beantworten → Bewusstloser liegt vor dem Spieler. */
function knockedOut() {
  const s = new HeistSession(GREYBOX_MISSION, () => false);
  tick(s, standAt(behind, guardAt, { holdingInteract: true }), 1.15);
  s.update(DT, standAt(behind, guardAt));
  tick(s, standAt(behind, guardAt), 2.6);
  const g = s.guards.find((x) => x.id === 'Wache Halle')!;
  const body = vec3(g.pos.x, 0.4, g.pos.z);
  const near = vec3(body.x, 1, body.z - 1.2);
  tick(s, standAt(near, body, { holdingInteract: true }), 3.2);
  s.update(DT, standAt(near, body));
  return { s, g, body, near };
}

describe('Bewusstlose tragen (C52)', () => {
  it('schultern: Körper folgt dem Spieler, langsamer, kein Sprint', () => {
    const { s, g, body, near } = knockedOut();
    expect(s.pager).toBeNull();
    const ev = tick(s, standAt(near, body, { holdingInteract: true }), 1.3);
    expect(s.carriedBody).toBe('Wache Halle');
    expect(ev).toContainEqual({ type: 'bodyPickup', guardId: 'Wache Halle' });
    expect(s.speedMultiplier()).toBe(BODY_CARRY_SPEED);
    expect(s.canSprint()).toBe(false);

    const elsewhere = vec3(-8, 1, -6);
    s.update(DT, standAt(elsewhere, vec3(-8, 1, -8)));
    expect(distanceXZ(g.pos, elsewhere)).toBeLessThan(0.01);
  });

  it('ablegen: Körper landet vor dem Spieler, Hände wieder frei', () => {
    const { s, g, body, near } = knockedOut();
    tick(s, standAt(near, body, { holdingInteract: true }), 1.3);
    s.update(DT, standAt(near, body));
    const spot = vec3(-8, 1, -6);
    const look = vec3(-8, 1, -9);
    const ev = tick(s, standAt(spot, look, { dropBag: true }), DT);
    expect(s.carriedBody).toBeNull();
    expect(ev).toContainEqual({ type: 'bodyDrop', guardId: 'Wache Halle' });
    // Sichtlinie im Test immer blockiert → Körper landet direkt vor den Füßen (nie in einer Wand)
    expect(distanceXZ(g.pos, spot)).toBeLessThan(0.05);
    expect(g.conscious).toBe(false);
    // danach wieder schulterbar
    const f = s.update(DT, standAt(vec3(-8, 1, -5.6), g.pos));
    expect(f.focus.kind !== 'none' && f.focus.target.id).toBe('carry:Wache Halle');
  });

  it('solange der Pager klingelt, lässt sich der Körper nicht schultern', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    tick(s, standAt(behind, guardAt, { holdingInteract: true }), 1.15);
    s.update(DT, standAt(behind, guardAt));
    tick(s, standAt(behind, guardAt), 2.6);
    expect(s.pager?.guardId).toBe('Wache Halle');
    const g = s.guards.find((x) => x.id === 'Wache Halle')!;
    const f = s.update(DT, standAt(vec3(g.pos.x, 1, g.pos.z - 1.2), vec3(g.pos.x, 0.4, g.pos.z)));
    expect(f.focus.kind !== 'none' && f.focus.target.id).not.toBe('carry:Wache Halle');
    expect(s.carriedBody).toBeNull();
  });

  it('mit Körper auf der Schulter: keine Taschen, kein Takedown', () => {
    const { s, body, near } = knockedOut();
    tick(s, standAt(near, body, { holdingInteract: true }), 1.3);
    s.update(DT, standAt(near, body));
    s.bags.push({ id: 'x', kind: 'cash', value: 1000, pos: vec3(-10, 0.25, -5) });
    const ev = tick(s, standAt(vec3(-10, 1, -4.2), vec3(-10, 0.25, -5), { holdingInteract: true }), 2);
    expect(ev.some((e) => e.type === 'bagPickup')).toBe(false);
    expect(s.carried).toBeNull();
  });
});
