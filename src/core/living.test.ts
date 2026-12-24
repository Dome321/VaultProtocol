import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { applyLiving } from './living';
import { distanceXZ, vec3 } from './math';
import type { MissionDefinition } from './mission';
import { NavGrid } from './navgrid';

const MAPS = [...new Map(Object.values(import.meta.glob<Record<string, unknown>>('../levels/*.ts', { eager: true }))
  .flatMap((m) => Object.values(m)).filter((v): v is MissionDefinition => !!v && typeof v === 'object' && 'playerStart' in v && 'guards' in v)
  .map((m) => [m.id, m])).values()].filter((m) => /^[ms]\d\d-/.test(m.id) && !m.tutorial && !m.convoy);

const lootSum = (m: MissionDefinition) => m.interactables.reduce((s, i) => s + (i.effect.loot ?? 0) + (i.effect.spawnLoot ?? []).reduce((a, l) => a + l.value, 0), 0);
const traits = (m: MissionDefinition) => [
  JSON.stringify([m.guards.map((g) => g.waypoints), m.civilians]),
  JSON.stringify(m.interactables.map((i) => [i.effect.loot, i.effect.spawnLoot?.map((l) => l.value)])),
  JSON.stringify(m.incident ?? null),
];

describe('Lebendige Karten', () => {
  it('kennt die Karten', () => expect(MAPS.length).toBeGreaterThanOrEqual(18));

  for (const m of MAPS) {
    it(`${m.id}: gleicher Seed gleich, sonst Wachen, Beute und Zwischenfall anders`, () => {
      expect(applyLiving(m, 7)).toEqual(applyLiving(m, 7));
      const seen = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => traits(applyLiving(m, s)));
      const kinds = [0, 1, 2].map((k) => new Set(seen.map((t) => t[k])).size);
      expect(kinds[0], 'Leute').toBeGreaterThan(1);
      expect(kinds[1], 'Beute').toBeGreaterThan(1);
      expect(kinds[2], 'Zwischenfall').toBeGreaterThan(2);
    });

    it(`${m.id}: Wege begehbar, Summe der Beute gleich, Start frei`, () => {
      const nav = NavGrid.fromMission(m);
      for (const seed of [11, 12, 13]) {
        const v = applyLiving(m, seed);
        expect(lootSum(v)).toBe(lootSum(m));
        v.guards.forEach((g, i) => {
          if (g.spawnOn) return;
          // Verbunden, soweit es die Runde vorher auch war
          const was = m.guards[i].waypoints;
          if (was.every((w) => nav.connected(was[0], w))) for (const w of g.waypoints) expect(nav.connected(g.pos, w), `${g.id}`).toBe(true);
          const near = Math.min(...was.map((w) => distanceXZ(w, m.playerStart)));
          expect(distanceXZ(g.pos, m.playerStart)).toBeGreaterThanOrEqual(Math.min(9, near) - 0.01);
        });
        const ids = [...v.guards, ...(v.civilians ?? [])].map((x) => x.id);
        expect(new Set(ids).size).toBe(ids.length);
        const c = v.incident;
        if (c?.pos) expect(nav.connected(m.playerStart, c.pos)).toBe(true);
      }
    });
  }
});

describe('Zwischenfälle in der Partie', () => {
  const base = MAPS.find((m) => m.id === 'm01-lindenhof')!;
  const play = (incident: MissionDefinition['incident'], seconds: number) => {
    const s = new HeistSession({ ...base, guards: [], cameras: base.cameras, civilians: [], incident }, () => false, undefined, { seed: 1 });
    const input: PlayerFrameInput = { pos: { ...base.playerStart }, lookDir: vec3(0, 0, 1), stance: 'stand', moving: false, holdingInteract: false };
    const events: HeistEvent[] = [];
    const run = (sec: number) => {
      for (let i = 0; i < sec * 60; i++) events.push(...s.update(1 / 60, input).events.filter((e) => e.type === 'incident'));
    };
    run(seconds);
    return { s, events, run };
  };

  it('Stromausfall: dunkel und Kameras blind, danach läuft alles wieder', () => {
    const { s, events, run } = play({ kind: 'strom', at: 2, duration: 5 }, 3);
    expect(s.powerOn).toBe(false);
    expect(s.cameras.every((c) => c.jammedFor > 0)).toBe(true);
    run(6);
    expect(s.powerOn).toBe(true);
    expect(s.cameras.every((c) => c.state !== 'off')).toBe(true);
    expect(events.map((e) => e.type === 'incident' && e.state)).toEqual(['start', 'end']);
  });

  it('Wer während des Ausfalls den Strom kappt, hat ihn für immer gekappt', () => {
    const { s, run } = play({ kind: 'strom', at: 1, duration: 4 }, 2);
    s.queueAdmin({ k: 'power', on: false });
    run(6);
    expect(s.powerOn).toBe(false);
  });

  it('Geldbote: Tasche liegt da und verschwindet wieder', () => {
    const pos = base.guards[0].waypoints[0];
    const { s, run } = play({ kind: 'bote', at: 1, duration: 4, pos, value: 1200 }, 2);
    expect(s.bags.map((b) => b.value)).toEqual([1200]);
    run(4);
    expect(s.bags).toHaveLength(0);
  });

  it('Zweiter Dieb: eine Beute fehlt, dafür liegt eine wertvollere Tasche da', () => {
    const loot = base.interactables.find((i) => i.effect.loot)!;
    const { s } = play({ kind: 'dieb', at: 1, pos: base.guards[0].waypoints[0], targets: [loot.id] }, 2);
    expect(s.interactables.find((i) => i.id === loot.id)!.enabled).toBe(false);
    expect(s.bags[0].value).toBeGreaterThan(loot.effect.loot!);
  });
});
