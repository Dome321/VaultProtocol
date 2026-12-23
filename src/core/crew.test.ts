import { describe, expect, it } from 'vitest';
import { Companion, CREW_FOLLOW_DIST, CREW_RUN_SPEED, CREW_SPEED, type CrewBag, type CrewContext } from './crew';
import { distanceXZ, vec3 } from './math';

const DT = 1 / 60;
/** Freie Fläche: gerader Weg. */
const straight = (_a: { x: number; z: number }, b: { x: number; y: number; z: number }) => [{ ...b }];

function ctx(over: Partial<CrewContext<CrewBag>> = {}): CrewContext<CrewBag> {
  return { playerPos: vec3(0, 1, 0), bags: [], zones: [{ pos: vec3(0, 0, -20), radius: 1.5 }], ...over };
}

function run(c: Companion, seconds: number, cx: CrewContext<CrewBag>) {
  const out = [];
  for (let t = 0; t < seconds; t += DT) out.push(...c.update(DT, cx));
  return out;
}

describe('Komplize', () => {
  it('folgt dem Spieler und hält Abstand', () => {
    const c = new Companion('crew', 'Mara', vec3(0, 0, 0), straight);
    run(c, 6, ctx({ playerPos: vec3(8, 1, 0) }));
    const d = distanceXZ(c.pos, vec3(8, 0, 0));
    expect(d).toBeLessThanOrEqual(CREW_FOLLOW_DIST + 0.05);
    expect(d).toBeGreaterThan(1);
  });

  it('„Warten“ hält die Stelle, „Folgen“ löst sie', () => {
    const c = new Companion('crew', 'Mara', vec3(0, 0, 0), straight);
    c.command('hold', ctx());
    run(c, 3, ctx({ playerPos: vec3(8, 1, 0) }));
    expect(distanceXZ(c.pos, vec3(0, 0, 0))).toBeLessThan(0.2);
    c.command('follow', ctx());
    run(c, 6, ctx({ playerPos: vec3(8, 1, 0) }));
    expect(distanceXZ(c.pos, vec3(8, 0, 0))).toBeLessThan(2);
  });

  it('„Tragen“ nimmt die nächste Tasche, liefert sie am Fluchtpunkt ab und kommt zurück', () => {
    const c = new Companion('crew', 'Mara', vec3(0, 0, 0), straight);
    const bag = { id: 'b1', pos: vec3(1, 0.25, 1) };
    const cx = ctx({ bags: [bag] });
    expect(c.command('carry', cx)).toEqual([]);
    expect(c.state).toBe('fetch');
    const out = run(c, 25, cx);
    expect(out[0]).toEqual({ type: 'pickedUp', bag });
    expect(out.some((r) => r.type === 'delivered' && r.bag.id === 'b1')).toBe(true);
    expect(c.bag).toBeNull();
    expect(distanceXZ(bag.pos, vec3(0, 0, -20))).toBeLessThan(1.6);
    run(c, 15, ctx());
    expect(c.state).toBe('follow');
  });

  it('„Tragen“ ohne Tasche in Reichweite meldet noBag', () => {
    const c = new Companion('crew', 'Mara', vec3(0, 0, 0), straight);
    expect(c.command('carry', ctx({ bags: [{ id: 'weit', pos: vec3(30, 0, 30) }] }))).toEqual([{ type: 'noBag' }]);
  });

  it('„Ablenken“ erzeugt ein Geräusch am Standort und wartet dort', () => {
    const c = new Companion('crew', 'Mara', vec3(3, 0, 4), straight);
    expect(c.command('distract', ctx())).toEqual([{ type: 'noise', at: vec3(3, 0, 4) }]);
    expect(c.state).toBe('hold');
  });

  it('Entdeckung: Wache mit Sicht füllt den Balken, Dunkelheit/Rücken nicht', () => {
    const c = new Companion('crew', 'Mara', vec3(0, 0, 4), straight);
    const watching = [{ id: 'W', eye: vec3(0, 1.6, 0), facing: vec3(0, 0, 1), hasLineOfSight: () => true }];
    let by: string | null = null;
    for (let t = 0; t < 5 && !by; t += DT) by = c.updateExposure(DT, 1, watching);
    expect(by).toBe('W');
    const c2 = new Companion('crew', 'Mara', vec3(0, 0, 4), straight);
    const back = [{ id: 'W', eye: vec3(0, 1.6, 0), facing: vec3(0, 0, -1), hasLineOfSight: () => true }];
    for (let t = 0; t < 5; t += DT) expect(c2.updateExposure(DT, 1, back)).toBeNull();
    let raycasts = 0;
    const blocked = [{ id: 'W', eye: vec3(0, 1.6, 0), facing: vec3(0, 0, -1), hasLineOfSight: () => { raycasts++; return true; } }];
    c2.updateExposure(DT, 1, blocked);
    expect(raycasts).toBe(0); // außerhalb des Blickfelds kein Raycast
  });
});

describe('Komplize in der Kampagne', () => {
  it('begleitet ab Mission 5, nicht davor und nicht im Probelauf', async () => {
    const { crewFor, CREW_NAME } = await import('./campaign');
    expect(crewFor('m04-sektor4')).toBeNull();
    expect(crewFor('m05-vandenberg')).toBe(CREW_NAME);
    expect(crewFor('m10-reserve')).toBe(CREW_NAME);
    expect(crewFor('m00-probelauf')).toBeNull();
  });
});

describe('Komplizin: Treffer', () => {
  it('lässt die Tasche fallen, wenn sie zu Boden geht, und nimmt am Boden keine Befehle an', () => {
    const c = new Companion('crew', 'Mara', vec3(0, 0, 0), straight);
    const bag = { id: 'b', pos: vec3(0.5, 0.25, 0) };
    c.command('carry', ctx({ bags: [bag] }));
    expect(c.bag).toBe(bag);
    expect(c.hit(60)).toEqual({ downed: false, dropped: null });
    const r = c.hit(60);
    expect(r.downed).toBe(true);
    expect(r.dropped).toBe(bag);
    expect(c.bag).toBeNull();
    expect(c.command('follow', ctx())).toEqual([]);
    expect(c.state).toBe('down');
    c.revive();
    expect(c.health).toBe(50);
    expect(c.state).toBe('follow');
  });
});

describe('Komplizin holt auf', () => {
  const ctxAt = (x: number, safeToRun: boolean): CrewContext<CrewBag> => ({ playerPos: vec3(x, 0, 0), bags: [], zones: [], safeToRun });

  it('läuft aufrecht schneller, wenn weit zurück und sicher, geduckt sobald nah', () => {
    const c = new Companion('c', 'Mara', vec3(0, 0, 0), straight);
    c.update(DT, ctxAt(10, true));
    expect(c.upright).toBe(true);
    const x0 = c.pos.x;
    c.update(1, ctxAt(10, true));
    expect(c.pos.x - x0).toBeCloseTo(CREW_RUN_SPEED, 1);
    for (let i = 0; i < 300 && c.upright; i++) c.update(DT, ctxAt(10, true));
    expect(c.upright).toBe(false);
    expect(10 - c.pos.x).toBeLessThan(CREW_FOLLOW_DIST + 1.1);
  });

  it('bleibt geduckt, wenn Wachen in der Nähe sind', () => {
    const c = new Companion('c', 'Mara', vec3(0, 0, 0), straight);
    c.update(DT, ctxAt(10, false));
    expect(c.upright).toBe(false);
    const x0 = c.pos.x;
    c.update(1, ctxAt(10, false));
    expect(c.pos.x - x0).toBeCloseTo(CREW_SPEED, 1);
  });

  it('aufrecht wird sie leichter entdeckt', () => {
    const obs = [{ id: 'W', eye: vec3(0, 1.7, -10), facing: vec3(0, 0, 1), hasLineOfSight: () => true }];
    const low = new Companion('a', 'Mara', vec3(0, 0, 0), straight);
    const high = new Companion('b', 'Mara', vec3(0, 0, 0), straight);
    high.upright = true;
    low.updateExposure(0.5, 0.5, obs);
    high.updateExposure(0.5, 0.5, obs);
    expect(high.exposure).toBeGreaterThan(low.exposure);
  });
});

describe('Komplizin: Randfälle', () => {
  it('„Warten“ beim Tragen hält sie samt Tasche an, „Folgen“ setzt das Tragen fort', () => {
    const c = new Companion('crew', 'Mara', vec3(0, 0, 0), straight);
    const bag = { id: 'b1', pos: vec3(0.5, 0.25, 0) };
    const cx = ctx({ bags: [bag] });
    c.command('carry', cx);
    expect(c.bag).toBe(bag);
    run(c, 2, cx);
    c.command('hold', cx);
    const stopAt = { ...c.pos };
    run(c, 3, cx);
    expect(c.state).toBe('hold');
    expect(c.bag).toBe(bag);
    expect(distanceXZ(c.pos, stopAt)).toBeLessThan(0.2);
    c.command('follow', cx);
    expect(c.state).toBe('carry');
    const out = run(c, 25, cx);
    expect(out.some((r) => r.type === 'delivered')).toBe(true);
  });

  it('unerreichbare Tasche: gibt einmal auf und folgt wieder', () => {
    const blocked = () => null;
    const c = new Companion('crew', 'Mara', vec3(0, 0, 0), blocked);
    const cx = ctx({ bags: [{ id: 'b', pos: vec3(3, 0.25, 0) }] });
    c.command('carry', cx);
    expect(c.state).toBe('fetch');
    const out = run(c, 2, cx);
    expect(out.filter((r) => r.type === 'unreachable')).toHaveLength(1);
    expect(c.state).toBe('follow');
  });

  it('unerreichbarer Fluchtpunkt: bleibt mit Tasche stehen statt endlos zu melden', () => {
    const c = new Companion('crew', 'Mara', vec3(0, 0, 0), () => null);
    const bag = { id: 'b', pos: vec3(0.5, 0.25, 0) };
    const cx = ctx({ bags: [bag] });
    c.command('carry', cx);
    const out = run(c, 3, cx);
    expect(out.filter((r) => r.type === 'unreachable')).toHaveLength(1);
    expect(c.state).toBe('hold');
    expect(c.bag).toBe(bag);
  });
});
