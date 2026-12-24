import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import { isHeadshot, PISTOL, PlayerState, rayCylinder, resolveShot, withSilencer } from './combat';
import { HeistSession, type PlayerFrameInput } from './heist';
import { Rng, normalize, sub, vec3, type Vec3 } from './math';
import type { Block, MissionDefinition } from './mission';
import { NavGrid } from './navgrid';
import { PoliceDirector, recover, STAGGER } from './police';
import { plainBuild, type WeaponBuild } from './weapons';

const DT = 1 / 60;

/** Geometrische Sichtlinie gegen opake Blöcke (Slab-Test), wie der Rapier-Raycast im Spiel. */
function geometricLos(blocks: readonly Block[]) {
  const boxes = blocks.filter((b) => b.kind !== 'floor' && b.opaque !== false);
  return (a: Vec3, b: Vec3): boolean => {
    const d = sub(b, a);
    for (const box of boxes) {
      let t0 = 0;
      let t1 = 1;
      let blocked = true;
      for (const k of ['x', 'y', 'z'] as const) {
        const min = box.pos[k] - box.size[k] / 2;
        const max = box.pos[k] + box.size[k] / 2;
        if (Math.abs(d[k]) < 1e-9) {
          if (a[k] < min || a[k] > max) {
            blocked = false;
            break;
          }
          continue;
        }
        let ta = (min - a[k]) / d[k];
        let tb = (max - a[k]) / d[k];
        if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta);
        t1 = Math.min(t1, tb);
        if (t0 > t1) {
          blocked = false;
          break;
        }
      }
      if (blocked) return false;
    }
    return true;
  };
}

function input(pos: Vec3, lookAt: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(lookAt, pos)), stance: 'stand', moving: false, holdingInteract: false, ...extra };
}

function run(s: HeistSession, inp: PlayerFrameInput | ((t: number) => PlayerFrameInput), seconds: number) {
  for (let t = 0; t < seconds; t += DT) s.update(DT, typeof inp === 'function' ? inp(t) : inp);
}

/** Offene Halle 30×30 mit niedrigen Deckungskisten (für Kampf-/Deckungstests). */
function arena(extra: Partial<MissionDefinition> = {}): MissionDefinition {
  const blocks: Block[] = [{ pos: vec3(0, -0.1, 0), size: vec3(30, 0.2, 30), kind: 'floor' }];
  for (const [x, z] of [[-4, 4], [4, 4], [-4, -4], [4, -4], [0, 6], [0, -6], [6, 0], [-6, 0]]) {
    blocks.push({ pos: vec3(x, 0.55, z), size: vec3(1.6, 1.1, 0.6), kind: 'prop' });
  }
  return {
    id: 'arena', name: 'Arena', playerStart: vec3(0, 1, 0), objectives: [], blocks, interactables: [], guards: [],
    lightZones: [], ambientLight: 0.8, extraction: { pos: vec3(14, 0, 14), radius: 1 },
    police: { entries: [vec3(0, 0, 13), vec3(13, 0, 0)], arrival: 0 },
    ...extra,
  };
}

describe('Kampf-Grundlagen', () => {
  it('Strahl trifft Zylinder in der richtigen Höhe', () => {
    const t = { id: 'x', kind: 'police' as const, pos: vec3(0, 0, 5), radius: 0.4, height: 1.8 };
    expect(rayCylinder(vec3(0, 1.5, 0), vec3(0, 0, 1), t)).toBeCloseTo(4.6, 1);
    expect(rayCylinder(vec3(0, 2.5, 0), vec3(0, 0, 1), t)).toBeNull(); // drüber
    expect(rayCylinder(vec3(2, 1.5, 0), vec3(0, 0, 1), t)).toBeNull(); // daneben
  });

  it('Wand vor dem Ziel verhindert den Treffer', () => {
    const wall: Block[] = [{ pos: vec3(0, 1.5, 2.5), size: vec3(4, 3, 0.3), kind: 'wall' }];
    const t = { id: 'x', kind: 'police' as const, pos: vec3(0, 0, 5), radius: 0.4, height: 1.8 };
    const r = resolveShot(vec3(0, 1.5, 0), vec3(0, 0, 1), [t], geometricLos(wall), 40);
    expect(r.target).toBeNull();
    expect(r.to.z).toBeLessThan(2.5);
  });

  it('Magazin, Nachladen und Schalldämpfer', () => {
    const p = new PlayerState(PISTOL);
    for (let i = 0; i < 12; i++) {
      expect(p.tryFire()).toBe(true);
      p.tick(1);
    }
    expect(p.tryFire()).toBe(false);
    expect(p.startReload()).toBe(true);
    p.tick(2);
    expect(p.ammo).toBe(12);
    expect(p.reserve).toBe(36);
    expect(withSilencer(PISTOL).noiseRadius).toBeLessThan(PISTOL.noiseRadius);
  });
});

describe('Polizei-Eskalation', () => {
  /** Alarm per Laser auslösen, danach versteckt warten. */
  function alarmed(los: (a: Vec3, b: Vec3) => boolean = () => false, mission: MissionDefinition = GREYBOX_MISSION) {
    const s = new HeistSession(mission, los);
    s.update(DT, input(vec3(0, 1, 3.5), vec3(0, 1, 6)));
    expect(s.status).toBe('loud');
    return s;
  }
  const hide = input(vec3(-13, 0.55, -10), vec3(0, 1, 0), { stance: 'crouch' });

  it('Streife → Absperrung → Zugriff → Belagerung', () => {
    const s = alarmed();
    run(s, hide, 19);
    expect(s.police.stage).toBe(0);
    run(s, hide, 2);
    expect(s.police.stage).toBe(1);
    expect(s.police.units.filter((u) => u.role === 'patrol').length).toBe(2);
    run(s, hide, 39);
    expect(s.police.stage).toBe(2);
    expect(s.police.units.filter((u) => u.task === 'hold').length).toBe(2);
    run(s, hide, 39);
    expect(s.police.stage).toBe(3);
    run(s, hide, 40);
    expect(s.police.units.some((u) => u.role === 'shield')).toBe(true);
    run(s, hide, 98);
    expect(s.police.stage).toBe(4);
  });

  it('Geiseln verschieben den Zugriff, Freilassen bringt Zeit', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    const cleaner = s.civilians.find((c) => c.id === 'Reinigungskraft')!;
    // Anschreien aus nächster Nähe → duckt sich → fesseln
    const near = () => input(vec3(cleaner.pos.x - 1, 1, cleaner.pos.z), cleaner.pos);
    s.update(DT, { ...near(), shout: true });
    expect(cleaner.state).toBe('cowering');
    run(s, () => ({ ...near(), holdingInteract: true }), 1.4);
    expect(cleaner.state).toBe('tied');
    expect(s.hostages()).toBe(1);
    expect(s.zipties).toBe(3);

    s.update(DT, input(vec3(0, 1, 3.5), vec3(0, 1, 6))); // Laser → Alarm
    run(s, hide, 60);
    expect(s.police.stage).toBe(2);
    expect(s.police.assaultDelay).toBe(45);
    run(s, () => ({ ...near(), holdingInteract: true }), 1.2);
    expect(cleaner.state).toBe('released');
    expect(s.police.assaultDelay).toBe(85);
    run(s, hide, 50);
    expect(s.police.stage).toBe(2); // ohne Geiseln wäre bei 98 s Zugriff
  });

  it('Getöteter Zivilist: sofortiger Zugriff', () => {
    const s = alarmed(geometricLos(GREYBOX_MISSION.blocks), { ...GREYBOX_MISSION, guards: [] });
    run(s, hide, 21);
    expect(s.police.stage).toBe(1);
    // Spieler erschießt die Reinigungskraft aus nächster Nähe
    const c = s.civilians.find((x) => x.id === 'Reinigungskraft')!;
    const from = vec3(c.pos.x - 1.2, 1, c.pos.z);
    // Augenposition = Startpunkt der Blickrichtung (wie die Kamera im Spiel)
    s.update(DT, input(from, vec3(c.pos.x, 0.6, c.pos.z), { firing: true, eyePos: from }));
    expect(c.state).toBe('down');
    expect(s.civiliansKilled).toBe(1);
    s.update(DT, hide);
    expect(s.police.stage).toBe(3);
    expect(s.debrief().civiliansKilled).toBe(1);
  });

  it('Betäubungswaffen (Web-Fassung): Schuss, Schlag und Explosion lassen Unbeteiligte unversehrt', () => {
    const shoot = (sparing: boolean, weapon: WeaponBuild): HeistSession => {
      const s = new HeistSession({ ...GREYBOX_MISSION, guards: [] }, geometricLos(GREYBOX_MISSION.blocks), undefined, { sparing, weapons: [[weapon]] });
      const c = s.civilians.find((x) => x.id === 'Reinigungskraft')!;
      const from = vec3(c.pos.x - 1.2, 1, c.pos.z);
      s.update(DT, input(from, vec3(c.pos.x, 0.9, c.pos.z), { firing: true, eyePos: from }));
      return s;
    };
    const builds: WeaponBuild[] = [plainBuild('k9'), plainBuild('machete'), { ...plainBuild('hammer'), mutated: true }, { ...plainBuild('m82'), mutated: true }];
    for (const b of builds) {
      expect(shoot(false, b).civiliansKilled, b.id).toBeGreaterThan(0);
      const s = shoot(true, b);
      expect(s.civiliansKilled, b.id).toBe(0);
      expect(s.civilians.every((c) => c.state !== 'down'), b.id).toBe(true);
    }
  });
});

describe('Trupp-Taktik', () => {
  const player = vec3(0, 1, 0);
  const crouchEye = (p: Vec3) => vec3(p.x, 1.0, p.z);

  it('Einheiten suchen Deckung, die der Spieler geduckt nicht einsehen kann', () => {
    const m = arena();
    const los = geometricLos(m.blocks);
    const s = new HeistSession(m, los);
    s.update(DT, input(player, vec3(0, 1, 5), { firing: true })); // Schuss allein löst keinen Alarm aus …
    (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Test'); // … daher direkt
    // Spieler duckt sich hinter keine Deckung – steht offen in der Mitte; Polizei rückt an
    run(s, input(player, vec3(0, 1, 5), { stance: 'crouch' }), 8);
    const covered = s.police.units.filter((u) => u.alive && u.cover && u.task !== 'hold');
    expect(covered.length).toBeGreaterThan(0);
    for (const u of covered) expect(los(vec3(0, 1.5, 0), crouchEye(u.cover!))).toBe(false);
  });

  it('Flankentrupp wählt eine andere Seite als der Frontaltrupp', () => {
    const m = arena({ police: { entries: [vec3(0, 0, 13), vec3(0, 0, 13)], arrival: 0 } });
    const los = geometricLos(m.blocks);
    const nav = NavGrid.fromMission(m);
    const d = new PoliceDirector(m.police!.entries, (a, b) => nav.findPath(a, b), {
      ...new PoliceDirector([], () => null).cfg, arrival: 0, perimeterAt: 999, assaultAt: 0, siegeAt: 999, waveInterval: 0, maxUnits: 12,
    });
    d.start(player);
    const rng = new Rng(7);
    for (let t = 0; t < 3; t += DT) {
      d.update({ dt: DT, playerPos: player, playerStance: 'crouch', playerMoving: false, los, nav, rng, hostages: 0, civiliansKilled: 0 });
    }
    const bearing = (p: Vec3) => Math.atan2(p.x - player.x, p.z - player.z);
    const front = d.units.filter((u) => u.task === 'assault' && u.cover && u.role !== 'shield');
    const flank = d.units.filter((u) => u.task === 'flank' && u.cover && u.role !== 'shield');
    expect(front.length).toBeGreaterThan(0);
    expect(flank.length).toBeGreaterThan(0);
    const diff = Math.abs(Math.atan2(Math.sin(bearing(flank[0].cover!) - bearing(front[0].pos)), Math.cos(bearing(flank[0].cover!) - bearing(front[0].pos))));
    expect(diff).toBeGreaterThan((60 * Math.PI) / 180);
  });

  it('Polizei beschießt den Spieler im Freien bis zur Festnahme', () => {
    const m = arena({ blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(30, 0.2, 30), kind: 'floor' }] });
    const s = new HeistSession(m, () => true);
    (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Test');
    let hits = 0;
    for (let t = 0; t < 120 && s.status !== 'failed'; t += DT) {
      const f = s.update(DT, input(player, vec3(0, 1, 5)));
      hits += f.events.filter((e) => e.type === 'playerHit').length;
    }
    expect(hits).toBeGreaterThan(5);
    expect(s.status).toBe('failed');
    expect(s.debrief().failReason).toBe('arrested');
    expect(s.debrief().rank).toBe('D');
    expect(s.debrief().failed).toBe(true);
  });

  it('Schild fängt frontale Schüsse ab, von der Seite geht es', () => {
    const nav = NavGrid.fromMission(arena());
    const d = new PoliceDirector([vec3(0, 0, 5)], (a, b) => nav.findPath(a, b));
    d.start(player);
    (d as unknown as { spawn(r: string, t: string, i: number): void }).spawn('shield', 'assault', 0);
    const u = d.units[0];
    u.mover.facing = vec3(0, 0, -1); // schaut zum Spieler
    expect(d.damageUnit(u.id, 50, vec3(u.pos.x, 1.5, u.pos.z - 5))).toBe('blocked');
    expect(d.damageUnit(u.id, 50, vec3(u.pos.x + 5, 1.5, u.pos.z))).toBe('hit');
  });

  it('Getroffene Einheiten taumeln kurz, lassen sich aber nicht festnageln', () => {
    const nav = NavGrid.fromMission(arena());
    const d = new PoliceDirector([vec3(0, 0, 5)], (a, b) => nav.findPath(a, b));
    d.start(player);
    (d as unknown as { spawn(r: string, t: string, i: number): void }).spawn('swat', 'assault', 0);
    const u = d.units[0];
    const from = vec3(u.pos.x, 1.5, u.pos.z - 5);
    d.damageUnit(u.id, 5, from);
    expect(u.stagger).toBeCloseTo(STAGGER);
    recover(u, STAGGER);
    d.damageUnit(u.id, 5, from);
    expect(u.stagger).toBe(0);
    recover(u, 1);
    d.damageUnit(u.id, 5, from, true);
    expect(u.stagger).toBeCloseTo(STAGGER * 2);
  });

  it('Kopftreffer: nur das oberste Stück des Körpers zählt', () => {
    const t = { id: 'a', kind: 'police' as const, pos: vec3(0, 0, 5), radius: 0.4, height: 1.85 };
    expect(isHeadshot(vec3(0, 1.7, 5), t)).toBe(true);
    expect(isHeadshot(vec3(0, 1.4, 5), t)).toBe(false);
  });

  it('Blendgranate holt versteckte Spieler heraus', () => {
    const m = arena();
    const nav = NavGrid.fromMission(m);
    const d = new PoliceDirector([vec3(0, 0, 10)], (a, b) => nav.findPath(a, b), {
      ...new PoliceDirector([], () => null).cfg, arrival: 0, perimeterAt: 999, assaultAt: 0, siegeAt: 999, waveInterval: 999,
    });
    d.start(player);
    // Einheiten sehen den Spieler nie (Augenhöhe 1.6), die Granate am Boden schon
    const los = (a: Vec3) => a.y < 1;
    const rng = new Rng(3);
    let flash = 0;
    for (let t = 0; t < 12; t += DT) {
      const ev = d.update({ dt: DT, playerPos: player, playerStance: 'crouch', playerMoving: false, los, nav, rng, hostages: 0, civiliansKilled: 0 });
      for (const e of ev) if (e.type === 'flashbang') flash = Math.max(flash, e.strength);
    }
    expect(flash).toBeGreaterThan(0);
  });
});

describe('Zivilisten', () => {
  it('Wer den Spieler sieht, rennt zum Alarmknopf und löst stillen Alarm aus', () => {
    const s = new HeistSession({ ...GREYBOX_MISSION, guards: [], cameras: [] }, geometricLos(GREYBOX_MISSION.blocks));
    const op = s.civilians.find((c) => c.id === 'Operator')!;
    // Spieler sprintet hinter dem Operator – er hört es, dreht sich um und sieht ihn
    const p = input(vec3(12, 1, 8), op.pos, { stance: 'sprint', moving: true });
    let ran = false;
    for (let t = 0; t < 10 && s.status === 'stealth'; t += DT) {
      s.update(DT, p);
      ran ||= op.state === 'toAlarm';
    }
    expect(ran).toBe(true);
    expect(s.status).toBe('loud');
    expect(s.log.some((l) => l.text.includes('stillen Alarm'))).toBe(true);
  });

  it('Eingeschüchtert hält er still – aber nicht ewig', () => {
    const s = new HeistSession({ ...GREYBOX_MISSION, guards: [], cameras: [] }, () => false);
    const op = s.civilians.find((c) => c.id === 'Operator')!;
    const p = input(vec3(12, 1, 8), op.pos);
    s.update(DT, { ...p, shout: true });
    expect(op.state).toBe('cowering');
    run(s, input(vec3(-13, 1, -10), vec3(0, 1, 0)), 21);
    expect(op.state).toBe('cowering');
    run(s, input(vec3(-13, 1, -10), vec3(0, 1, 0)), 2);
    expect(op.state).toBe('toAlarm');
  });

  it('Schüsse in der Nähe lassen Zivilisten in Deckung gehen', () => {
    const s = new HeistSession({ ...GREYBOX_MISSION, guards: [] }, () => false);
    const cl = s.civilians.find((c) => c.id === 'Reinigungskraft')!;
    s.update(DT, input(vec3(cl.pos.x - 6, 1, cl.pos.z), vec3(cl.pos.x - 6, 3, cl.pos.z + 5), { firing: true }));
    expect(cl.state).toBe('cowering');
  });
});

describe('Korrekturen aus dem Playtest (M2-Review)', () => {
  it('Gefesselte Geisel verdrängt im Stealth nicht das Monitorpult', () => {
    const s = new HeistSession({ ...GREYBOX_MISSION, guards: [] }, () => false);
    const op = s.civilians.find((c) => c.id === 'Operator')!;
    const near = input(vec3(op.pos.x, 1, op.pos.z - 1.2), op.pos);
    s.update(DT, { ...near, shout: true });
    run(s, { ...near, holdingInteract: true }, 1.4);
    expect(op.state).toBe('tied');
    run(s, near, 0.1); // loslassen
    const mon = s.mission.interactables.find((i) => i.id === 'monitors')!;
    run(s, { ...input(vec3(12, 1, 8.8), mon.pos), holdingInteract: true }, 3.3);
    expect(s.completed.has('cams')).toBe(true);
    expect(op.state).toBe('tied');
  });

  it('Wache entdeckt eine gefesselte Geisel und schlägt Alarm', () => {
    const cleanerStart = GREYBOX_MISSION.civilians![0].pos;
    const m: MissionDefinition = {
      ...GREYBOX_MISSION, cameras: [],
      guards: [{ id: 'G', pos: vec3(cleanerStart.x, 0, cleanerStart.z + 5), waypoints: [vec3(cleanerStart.x, 0, cleanerStart.z + 4.5)] }],
    };
    // Sicht frei, nur der Spieler (y = 1) bleibt unsichtbar
    const s = new HeistSession(m, (_a, b) => b.y !== 1);
    const cl = s.civilians.find((c) => c.id === 'Reinigungskraft')!;
    const near = () => input(vec3(cl.pos.x - 1, 1, cl.pos.z), cl.pos);
    s.update(DT, { ...near(), shout: true });
    run(s, () => ({ ...near(), holdingInteract: true }), 1.4);
    expect(cl.state).toBe('tied');
    run(s, input(vec3(-13, 1, -10), vec3(0, 1, 0)), 6);
    expect(s.status).toBe('loud');
    expect(s.log.some((l) => l.text.includes('Bewusstlosen'))).toBe(true);
  });

  it('Polizisten stehen nicht ineinander', () => {
    const m = arena({ police: { entries: [vec3(0, 0, 13)], arrival: 0 } });
    const s = new HeistSession(m, geometricLos(m.blocks), undefined, { difficulty: 'pro' });
    (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Test');
    s.player.health = 1e9;
    run(s, input(vec3(0, 0.55, 0), vec3(0, 1, 5), { stance: 'crouch' }), 100);
    const alive = s.police.units.filter((u) => u.alive);
    expect(alive.length).toBeGreaterThan(4);
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        expect(Math.hypot(alive[i].pos.x - alive[j].pos.x, alive[i].pos.z - alive[j].pos.z)).toBeGreaterThan(0.55);
      }
    }
  });
});
