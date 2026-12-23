import { describe, expect, it } from 'vitest';
import { HeistSession, OPERATIVE_REVIVE_HEALTH, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;

/** Kleine Testhalle: zwei Beutekisten, eine Wache, die nach +z läuft, hell erleuchtet. */
const HALLE: MissionDefinition = {
  id: 'koop-test',
  name: 'Koop-Testhalle',
  playerStart: vec3(0, 1, -12),
  objectives: [{ id: 'a', label: 'Kiste A' }, { id: 'b', label: 'Kiste B' }],
  blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(60, 0.2, 60), kind: 'floor' }],
  interactables: [
    { id: 'kisteA', label: 'Kiste A', pos: vec3(-5, 1, 0), radius: 2, holdTime: 1, effect: { loot: 10000, completes: 'a' } },
    { id: 'kisteB', label: 'Kiste B', pos: vec3(5, 1, 0), radius: 2, holdTime: 1, effect: { loot: 20000, completes: 'b' } },
  ],
  guards: [{ id: 'Wache', pos: vec3(0, 0, 10), waypoints: [vec3(0, 0, 10), vec3(0, 0, 25)] }],
  lightZones: [{ pos: vec3(0, 1.5, 0), size: vec3(60, 4, 60), level: 1 }],
  ambientLight: 1,
  extraction: { pos: vec3(0, 0, -15), radius: 2 },
};

function at(pos: Vec3, lookAt: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(lookAt, pos)), stance: 'crouch', moving: false, holdingInteract: false, ...extra };
}
function run(s: HeistSession, inputs: PlayerFrameInput | PlayerFrameInput[], seconds: number, events: HeistEvent[] = []) {
  for (let t = 0; t < seconds; t += DT) events.push(...s.update(DT, inputs).events);
  return events;
}
/** Wache sieht nur Spieler mit x > -10 (Spieler A steht hinter einer gedachten Wand). */
const los = (_a: Vec3, b: Vec3) => b.x > -10;

describe('Koop: mehrere Spieler im Kern (C55)', () => {
  it('legt bis zu 4 Crew-Mitglieder nebeneinander am Start an; Einzelspieler bleibt Standard', () => {
    expect(new HeistSession(HALLE, los).operatives).toHaveLength(1);
    const s = new HeistSession(HALLE, los, undefined, { players: 4 });
    expect(s.operatives.map((o) => o.index)).toEqual([0, 1, 2, 3]);
    expect(new Set(s.operatives.map((o) => o.pos.x)).size).toBe(4);
    expect(new HeistSession(HALLE, los, undefined, { players: 9 }).operatives).toHaveLength(4);
  });

  it('jeder Spieler trägt seine eigene Tasche; die Einzelspieler-Felder zeigen auf den eigenen Spieler', () => {
    const s = new HeistSession(HALLE, () => false, undefined, { players: 2 });
    const a = at(vec3(-5, 1, -1.2), vec3(-5, 1, 0), { holdingInteract: true });
    const b = at(vec3(5, 1, -1.2), vec3(5, 1, 0), { holdingInteract: true });
    run(s, [a, b], 1.2);
    expect(s.operatives[0].carried?.id).toBe('kisteA');
    expect(s.operatives[1].carried?.id).toBe('kisteB');
    expect(s.carried?.id).toBe('kisteA');
    s.viewIndex = 1;
    expect(s.carried?.id).toBe('kisteB');
    // beide bringen ihre Beute zum Fluchtpunkt
    const exitA = at(vec3(-0.5, 1, -15), vec3(0, 1, -16));
    const exitB = at(vec3(0.5, 1, -15), vec3(0, 1, -16));
    run(s, [exitA, exitB], 0.5);
    expect(s.securedLoot).toBe(30000);
  });

  it('eine Wache bemerkt auch den zweiten Spieler, wenn der erste verborgen ist', () => {
    const hidden = at(vec3(-20, 1, 15), vec3(-20, 1, 16));
    const inFront = at(vec3(0, 1, 16), vec3(0, 1, 10), { stance: 'stand' });
    const solo = new HeistSession(HALLE, los);
    const soloEv = run(solo, hidden, 6);
    expect(soloEv.some((e) => e.type === 'spotted')).toBe(false);

    const koop = new HeistSession(HALLE, los, undefined, { players: 2 });
    const ev = run(koop, [hidden, inFront], 6);
    expect(ev.some((e) => e.type === 'spotted')).toBe(true);
  });

  it('der zweite Spieler kann eine Wache von hinten überwältigen', () => {
    const s = new HeistSession(HALLE, () => false, undefined, { players: 2 });
    const idle = at(vec3(-20, 1, -12), vec3(-20, 1, -11));
    const g = s.guards[0];
    // Wache läuft nach +z, Spieler 2 folgt ihr dicht dahinter
    const ev: HeistEvent[] = [];
    for (let t = 0; t < 4 && g.conscious; t += DT) {
      const behind = vec3(g.pos.x - g.facing.x * 0.9, 1, g.pos.z - g.facing.z * 0.9);
      ev.push(...s.update(DT, [idle, at(behind, vec3(g.pos.x, 1.2, g.pos.z), { holdingInteract: true })]).events);
    }
    expect(g.conscious).toBe(false);
    expect(ev).toContainEqual({ type: 'takedown', guardId: 'Wache' });
    expect(s.takedowns).toBe(1);
  });

  it('gescheitert erst, wenn die ganze Crew kampfunfähig ist', () => {
    const s = new HeistSession(HALLE, () => false, undefined, { players: 2 });
    const a = at(vec3(-1, 1, -12), vec3(-1, 1, -11));
    const b = at(vec3(1, 1, -12), vec3(1, 1, -11));
    s.operatives[0].state.health = 0;
    run(s, [a, b], 0.1);
    expect(s.status).toBe('stealth');
    s.operatives[1].state.health = 0;
    const ev = run(s, [a, b], 0.1);
    expect(s.status).toBe('failed');
    expect(ev).toContainEqual({ type: 'playerDown' });
  });

  it('gleiche Eingaben → gleicher Verlauf (Grundlage für Lockstep)', () => {
    const mk = () => new HeistSession(HALLE, los, undefined, { players: 2, seed: 7 });
    const s1 = mk();
    const s2 = mk();
    for (let i = 0; i < 600; i++) {
      const wobble = Math.sin(i / 30) * 3;
      const inputs = [at(vec3(-3 + wobble, 1, 5), vec3(0, 1, 10), { stance: 'stand', moving: true }), at(vec3(4, 1, -5 + wobble), vec3(0, 1, 0))];
      s1.update(DT, inputs);
      s2.update(DT, inputs);
    }
    const snap = (s: HeistSession) => JSON.stringify({ g: s.guards.map((g) => [g.pos, g.state]), st: s.status, sp: s.timesSpotted });
    expect(snap(s1)).toBe(snap(s2));
  });
});

describe('Koop: Wiederbeleben und gemeinsame Flucht (C59)', () => {
  const exitLook = vec3(0, 1, -16);
  /** Beide Kisten gesichert → Pflichtziele erledigt. */
  function lootDone() {
    const s = new HeistSession(HALLE, () => false, undefined, { players: 2 });
    run(s, [at(vec3(-5, 1, -1.2), vec3(-5, 1, 0), { holdingInteract: true }), at(vec3(5, 1, -1.2), vec3(5, 1, 0), { holdingInteract: true })], 1.2);
    run(s, [at(vec3(-0.5, 1, -15), exitLook), at(vec3(0.5, 1, -15), exitLook)], 0.3);
    expect(s.requiredDone()).toBe(true);
    return s;
  }

  it('kampfunfähiger Mitspieler lässt Tasche fallen und wird mit [F] wiederbelebt', () => {
    const s = new HeistSession(HALLE, () => false, undefined, { players: 2 });
    const b = at(vec3(5, 1, -1.2), vec3(5, 1, 0), { holdingInteract: true });
    const a = at(vec3(-5, 1, -5), vec3(-5, 1, -4));
    run(s, [a, b], 1.2);
    expect(s.operatives[1].carried?.id).toBe('kisteB');
    s.operatives[1].state.health = 0;
    const down = run(s, [a, b], 0.1);
    expect(down).toContainEqual({ type: 'operativeDown', index: 1 });
    expect(s.operatives[1].carried).toBeNull();
    expect(s.bags.some((x) => x.id === 'kisteB')).toBe(true);
    expect(s.status).toBe('stealth');
    // Spieler 1 kniet sich daneben und hält F
    const helper = at(vec3(5, 1, -2.4), vec3(5, 0.4, -1.2), { holdingInteract: true });
    const ev = run(s, [helper, b], 3.3);
    expect(ev).toContainEqual({ type: 'operativeRevived', index: 1, by: 0 });
    expect(s.operatives[1].state.health).toBe(OPERATIVE_REVIVE_HEALTH);
  });

  it('„Abhauen“ wartet, bis alle Einsatzfähigen am Fluchtpunkt sind', () => {
    const s = lootDone();
    const away = at(vec3(10, 1, 5), vec3(10, 1, 6));
    const ev = run(s, [at(vec3(0, 1, -15), exitLook, { holdingInteract: true }), away], 3);
    expect(ev.some((e) => e.type === 'waitingForCrew' && e.missing === 1)).toBe(true);
    expect(s.status).not.toBe('escaped');
    run(s, [at(vec3(0, 1, -15), exitLook), at(vec3(0.8, 1, -15), exitLook)], 0.1);
    run(s, [at(vec3(0, 1, -15), exitLook, { holdingInteract: true }), at(vec3(0.8, 1, -15), exitLook)], 3);
    expect(s.status).toBe('escaped');
    expect(s.debrief().operativesLeftBehind).toBe(0);
  });

  it('wer die Partie verlässt, blockiert die Flucht nicht und lässt seine Tasche fallen', () => {
    const s = new HeistSession(HALLE, () => false, undefined, { players: 2 });
    const a = at(vec3(-5, 1, -1.2), vec3(-5, 1, 0), { holdingInteract: true });
    const b = at(vec3(5, 1, -1.2), vec3(5, 1, 0), { holdingInteract: true });
    run(s, [a, b], 1.2);
    // Spieler 2 ist weg: der Server liefert nur noch leere Eingaben
    const alone = (i: PlayerFrameInput, seconds: number) => {
      for (let t = 0; t < seconds; t += DT) s.update(DT, [i, null]);
    };
    const exit = at(vec3(0, 1, -15), vec3(0, 1, -16));
    alone(exit, 1);
    expect(s.operatives[1].gone).toBe(false); // kurzer Aussetzer zählt nicht
    alone(exit, 3);
    expect(s.operatives[1].gone).toBe(true);
    expect(s.operatives[1].carried).toBeNull();
    expect(s.bags.map((x) => x.id)).toContain('kisteB');
    // Beute des anderen holen und fliehen
    alone(at(vec3(5, 1, -1.2), vec3(5, 0.25, -1.2), { holdingInteract: true }), 2);
    expect(s.carried?.id).toBe('kisteB');
    alone(exit, 0.5);
    alone({ ...exit, holdingInteract: true }, 4);
    expect(s.status).toBe('escaped');
  });

  it('gescheitert, wenn alle Verbliebenen kampfunfähig sind; Rückkehr hebt „weg“ auf', () => {
    const s = new HeistSession(HALLE, () => false, undefined, { players: 2 });
    const idle = at(vec3(-20, 1, -12), vec3(-20, 1, -11));
    for (let i = 0; i < 300; i++) s.update(DT, [idle, null]);
    expect(s.operatives[1].gone).toBe(true);
    s.update(DT, [idle, idle]);
    expect(s.operatives[1].gone).toBe(false);
    for (let i = 0; i < 300; i++) s.update(DT, [idle, null]);
    s.operatives[0].state.damage(1e6);
    s.update(DT, [idle, null]);
    expect(s.status).toBe('failed');
  });

  it('Kampfunfähige können zurückgelassen werden – das zählt das Debriefing', () => {
    const s = lootDone();
    s.operatives[1].state.health = 0;
    run(s, [at(vec3(0, 1, -15), exitLook), null as unknown as PlayerFrameInput], 0.1);
    run(s, [at(vec3(0, 1, -15), exitLook, { holdingInteract: true }), at(vec3(10, 1, 5), exitLook)], 3);
    expect(s.status).toBe('escaped');
    expect(s.debrief().operativesLeftBehind).toBe(1);
  });

  it('Einzelspieler: keine Koop-Ereignisse, Debriefing ohne Koop-Feld', () => {
    const s = new HeistSession(HALLE, () => false);
    s.operatives[0].state.health = 0;
    const ev = run(s, at(vec3(0, 1, -12), vec3(0, 1, -11)), 0.1);
    expect(ev.some((e) => e.type === 'operativeDown')).toBe(false);
    expect(s.status).toBe('failed');
    expect(s.debrief().operativesLeftBehind).toBeUndefined();
  });
});

