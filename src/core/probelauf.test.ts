import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import { NavGrid } from './navgrid';
import { PROBELAUF_MISSION as M } from '../levels/probelauf';

const DT = 1 / 60;

function at(pos: Vec3, look: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'stand', moving: false, holdingInteract: false, ...extra };
}

describe('Tutorial-Hinweise', () => {
  it('jeder Hinweis erscheint einmal beim Betreten, currentHint solange man drinsteht', () => {
    const s = new HeistSession({ ...M, guards: [] }, () => false);
    const ev = s.update(DT, at(vec3(0, 1, -29), vec3(0, 1, -20))).events;
    expect(ev).toContainEqual({ type: 'hint', id: 'move', text: M.hints![0].text });
    expect(s.currentHint).toBe(M.hints![0].text);
    const again = s.update(DT, at(vec3(0, 1, -29), vec3(0, 1, -20))).events;
    expect(again.some((e) => e.type === 'hint')).toBe(false);
    s.update(DT, at(vec3(0, 1, -24), vec3(0, 1, -20)));
    expect(s.currentHint).toBeNull();
  });
});

describe('Level „Probelauf“', () => {
  it('ist als Übung markiert, alle Hinweise und Objekte liegen erreichbar auf dem Parcours', () => {
    expect(M.tutorial).toBe(true);
    const nav = NavGrid.fromMission(M);
    nav.open('lockDoor');
    for (const h of M.hints!) expect(nav.findPath(M.playerStart, h.pos), h.id).not.toBeNull();
    expect(nav.findPath(M.playerStart, M.extraction.pos)).not.toBeNull();
    for (const g of M.guards) for (const w of g.waypoints) expect(nav.isWalkable(w), g.id).toBe(true);
  });

  it('Durchlauf ohne Wachen: Tür knacken, Beute, Flucht – alle Hinweise gesehen', () => {
    const s = new HeistSession({ ...M, guards: [] }, () => true);
    const events: HeistEvent[] = [];
    const step = (p: PlayerFrameInput) => events.push(...s.update(DT, p).events);
    for (const h of M.hints!) step(at(vec3(h.pos.x, 1, h.pos.z), vec3(h.pos.x, 1, h.pos.z + 3)));
    // Dietrich
    const door = vec3(0, 1.2, -0.4);
    const from = vec3(0, 1, -1.6);
    for (let t = 0; t < 1 && !s.minigame; t += DT) step(at(from, door, { holdingInteract: true }));
    let prev = false;
    for (let t = 0; t < 20 && s.minigame; t += DT) {
      const g = s.minigame;
      const press: boolean = Math.abs(g.indicator - (g.window[0] + g.window[1]) / 2) < 0.03 && !prev;
      prev = press;
      step(at(from, door, { actionPressed: press }));
    }
    expect(events.some((e) => e.type === 'opened' && e.id === 'lockDoor')).toBe(true);
    // Beute
    step(at(vec3(2.2, 1, 6), vec3(3.5, 1.05, 6)));
    for (let t = 0; t < 2; t += DT) step(at(vec3(2.2, 1, 6), vec3(3.5, 1.05, 6), { holdingInteract: true }));
    step(at(vec3(2.2, 1, 6), vec3(3.5, 1.05, 6)));
    expect(s.carried?.value).toBe(5000);
    // Flucht
    step(at(vec3(0, 1, 29), vec3(0, 1, 31)));
    step(at(vec3(0, 1, 28.5), vec3(0, 1, 29)));
    for (let t = 0; t < 2 && s.status !== 'escaped'; t += DT) step(at(vec3(0, 1, 28.5), vec3(0, 1, 29), { holdingInteract: true }));
    expect(s.status).toBe('escaped');
    expect(new Set(events.filter((e) => e.type === 'hint').map((e) => (e as { id: string }).id)).size).toBe(M.hints!.length);
  });
});
