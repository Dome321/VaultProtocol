import { describe, expect, it } from 'vitest';
import { Guide } from './guide';
import { HeistSession } from './heist';
import { applyLiving } from './living';
import { resolveVariants } from './variants';
import { distanceXZ, vec3 } from './math';
import type { MissionDefinition } from './mission';

const MAPS = [...new Map(Object.values(import.meta.glob<Record<string, unknown>>('../levels/**/*.ts', { eager: true }))
  .flatMap((m) => Object.values(m)).filter((x): x is MissionDefinition => !!x && typeof x === 'object' && 'blocks' in x && 'playerStart' in x).map((m) => [m.id, m])).values()];

/** Folgt dem Wegweiser blind (ohne Wachen und Kameras) und führt jeden Schritt sofort aus. */
function follow(m: MissionDefinition) {
  const s = new HeistSession({ ...m, cameras: [], civilians: [], lasers: [], sweepers: [], socialZones: undefined }, () => false, undefined, { seed: 3, loadout: [...(m.loadout ?? []), 'zipties'] });
  const g = new Guide(s);
  const priv = s as unknown as { complete(id: string, f: unknown, p: unknown): void; doTakedown(id: string): void; takeGuardItem(id: string, k: string, c: boolean): void };
  let pos = vec3(m.playerStart.x, 0, m.playerStart.z);
  const seen: string[] = [];
  const input = () => ({ pos: vec3(pos.x, pos.y + 1, pos.z), lookDir: vec3(0, 0, 1), stance: 'stand' as const, moving: false, holdingInteract: false });
  const run = (n: number) => { for (let i = 0; i < n; i++) s.update(1 / 60, input()); };
  run(1);
  for (let i = 0; i < 90 && !s.requiredDone() && s.status !== 'failed'; i++) {
    const step = g.next(pos);
    if (!step) return { s, seen, stuck: 'kein Schritt' };
    seen.push(step.text);
    if (!step.at) { run(60 * 8); continue; }
    pos = step.path.at(-1) ?? pos;
    run(2);
    const guard = s.guards.find((x) => distanceXZ(x.pos, step.at!) < 0.6 && /[Ww]ache|Funk|Dienst|Finger/.test(step.text));
    const f = { focus: { kind: 'none' }, holdRatio: 0, opened: [], spawned: [], events: [] };
    if (guard) {
      if (guard.conscious) priv.doTakedown(guard.id);
      priv.takeGuardItem(guard.id, 'badge', false);
      priv.takeGuardItem(guard.id, 'fingerprint', false);
    } else {
      const bag = s.bags.find((b) => distanceXZ(b.pos, step.at!) < 0.1);
      if (bag) priv.complete(`bag:${bag.id}`, f, input());
      else if (step.id) priv.complete(step.id, f, input());
      else if (/klemmt/.test(step.text)) priv.complete(`drillfix:${s.drills.find((d) => d.jammed)!.id}`, f, input());
      if (s.minigame) {
        for (let k = 0; k < 3000 && s.minigame; k++) {
          const mg = s.minigame;
          const hit = Math.abs(mg.indicator - (mg.window[0] + mg.window[1]) / 2) < 0.04;
          s.update(1 / 60, { ...input(), actionPressed: hit });
          s.update(1 / 60, input());
        }
      }
    }
    run(6);
  }
  return { s, seen, stuck: s.requiredDone() ? null : 'nicht fertig' };
}

describe('Wegweiser führt auf jeder Karte bis zum Pflichtziel', () => {
  // Der Konvoi läuft nach Ereignissen ab, nicht nach Orten
  for (const m of MAPS.filter((x) => x.id !== 'm02-konvoi')) {
    it(m.id, () => {
      const r = follow(m);
      expect(r.stuck, r.seen.slice(-14).join(' → ')).toBeNull();
    });
  }
});

describe('Lebendige Karten bleiben lösbar', () => {
  for (const m of MAPS.filter((x) => /^[ms]\d\d-/.test(x.id) && !x.convoy && !x.tutorial)) {
    it(m.id, () => {
      for (const seed of [21, 22, 23, 24]) {
        const r = follow(applyLiving(resolveVariants(m, seed), seed));
        expect(r.stuck, `Seed ${seed}: ${r.seen.slice(-14).join(' → ')}`).toBeNull();
      }
    });
  }
});

describe('Wegweiser in Stücken', () => {
  it('liefert denselben Schritt wie am Stück berechnet', () => {
    for (const m of MAPS) {
      const s = new HeistSession(m, () => false, undefined, { seed: 3 });
      const g = new Guide(s);
      let step = g.tick(m.playerStart);
      for (let i = 0; i < 2000 && step === undefined; i++) step = g.tick(m.playerStart);
      expect(step, m.id).toEqual(g.next(m.playerStart));
    }
  });
});

describe('Rollgitter bei Alarm', () => {
  it('Casino: ein heruntergefahrenes Gitter wird als Hindernis angesagt, nicht durchlaufen', () => {
    const m = MAPS.find((x) => x.id === 'm07-mirage')!;
    const s = new HeistSession(m, () => false, undefined, { seed: 3 });
    const g = new Guide(s) as unknown as { blockedDoor(a: unknown, b: unknown): string | null };
    const [inside, outside] = [vec3(9.5, 0, -1.25), vec3(6.5, 0, -1.25)];
    expect(g.blockedDoor(inside, outside)).toBeNull();
    s.nav.spawn('shutterStaff');
    s.nav.spawn('shutterCount');
    if (!s.nav.connected(inside, outside)) expect(g.blockedDoor(inside, outside)).toMatch(/^shutter/);
    expect(s.nav.blocks('shutterStaff')).toBe(true);
  });
});

describe('Wegweiser endet in Reichweite', () => {
  it('Sektor 4: vor dem Goldcontainer steht man nah genug am Siegel', () => {
    const m = MAPS.find((x) => x.id === 'm04-sektor4')!;
    const s = new HeistSession(m, () => false, undefined, { seed: 3 });
    s.inventory.add('drill');
    const seal = s.interactables.find((i) => i.id === 'goldDoor')!;
    const step = new Guide(s).next(vec3(-15, 0, 21.5));
    expect(step?.text).toBe(seal.label);
    expect(distanceXZ(step!.path.at(-1)!, seal.pos)).toBeLessThan(seal.radius - 0.2);
  });
});

describe('Alarmierte Wache mit Schlüssel', () => {
  it('Vandenberg: Drohen wird nur angeboten, solange es noch wirkt', () => {
    const m = MAPS.find((x) => x.id === 'm05-vandenberg')!;
    const s = new HeistSession(m, () => false, undefined, { seed: 11 });
    const g = s.guards.find((x) => x.id === 'Prokurist')!;
    for (const it of s.interactables) if (it.effect.give) s.inventory.add(it.effect.give);
    s.inventory.delete(m.guards.find((x) => x.id === g.id)!.fingerprint!);
    const guide = new Guide(s) as unknown as { resolve(a: unknown, b: unknown, c: Set<string>): { text: string; key?: string } | null };
    const lock = s.interactables.find((i) => ([] as string[]).concat((i.requires ?? []) as string[]).includes(m.guards.find((x) => x.id === g.id)!.fingerprint!))!;
    const ask = () => guide.resolve(g.pos, lock, new Set());
    (g as unknown as { state: string }).state = 'alarmed';
    expect(ask()).toMatchObject({ key: 'Q' });
    expect(g.intimidate(0)).toBe(true);
    expect(ask()?.key).toBeUndefined();
    expect(ask()?.text).toContain('ausschalten');
  });
});
