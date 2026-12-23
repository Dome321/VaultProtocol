import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';
import { RESERVE_MISSION as M } from '../levels/reserve';
import { NavGrid } from './navgrid';
import { resolveVariants, variantPositions } from './variants';
import { applyDebrief, isCampaignComplete, newCampaign } from './campaign';

const DT = 1 / 60;

function at(pos: Vec3, look: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'stand', moving: false, holdingInteract: false, ...extra };
}

function run(s: HeistSession, input: PlayerFrameInput, seconds: number): HeistEvent[] {
  const out: HeistEvent[] = [];
  for (let t = 0; t < seconds; t += DT) out.push(...s.update(DT, input).events);
  return out;
}

function routes(): MissionDefinition {
  return {
    id: 'test-routes', name: 'Fluchtwege', playerStart: vec3(0, 1, 0), objectives: [],
    blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 40), kind: 'floor' }],
    interactables: [
      { id: 'hatch', label: 'Luke', pos: vec3(10, 1, 0), radius: 2, holdTime: 1, effect: { unlockRoute: 'roof' } },
      { id: 'loot', label: 'Beute', pos: vec3(0, 1, 3), radius: 2, holdTime: 1, effect: { loot: 5000, bagKind: 'cash' } },
    ],
    guards: [], lightZones: [], ambientLight: 0.1,
    extraction: { pos: vec3(0, 0, -15), radius: 1.5 },
    escapeRoutes: [{ id: 'roof', label: 'Dach', pos: vec3(10, 0, 3), radius: 1.5 }],
    finale: true,
  };
}

describe('Zusätzliche Fluchtwege', () => {
  it('erst nach dem Freischalten aktiv, sichert Beute, Abhauen ohne Fluchtwagen', () => {
    const s = new HeistSession(routes(), () => true);
    expect(s.activeRoutes()).toHaveLength(0);
    run(s, at(vec3(0, 1, 1.5), vec3(0, 1, 3), { holdingInteract: true }), 1.2);
    s.update(DT, at(vec3(0, 1, 1.5), vec3(0, 1, 3)));
    expect(s.carried).not.toBeNull();
    // Vor dem Freischalten sichert die Dachzone nichts
    s.update(DT, at(vec3(10, 1, 3), vec3(10, 1, 6)));
    expect(s.carried).not.toBeNull();
    const ev = run(s, at(vec3(10, 1, 1.5), vec3(10, 1, 0), { holdingInteract: true }), 1.2);
    expect(ev).toContainEqual({ type: 'routeUnlocked', id: 'roof', label: 'Dach' });
    s.update(DT, at(vec3(10, 1, 1.5), vec3(10, 1, 0)));
    s.update(DT, at(vec3(10, 1, 3), vec3(10, 1, 6)));
    expect(s.carried).toBeNull();
    expect(s.securedLoot).toBe(5000);
    const out = run(s, at(vec3(10, 1, 2.5), vec3(10, 1, 3), { holdingInteract: true }), 1.5);
    expect(s.status).toBe('escaped');
    expect(out).toContainEqual({ type: 'campaignComplete' });
    expect(s.debrief().escapeRoute).toBe('roof');
  });

  it('Finale abgeschlossen → Kampagne durchgespielt', () => {
    const c = newCampaign();
    expect(isCampaignComplete(c)).toBe(false);
    const s = new HeistSession(routes(), () => true);
    applyDebrief(c, { ...s.debrief(), missionId: 'm10-reserve', failed: false, failReason: null }, { ziptiesUsed: 0 });
    expect(isCampaignComplete(c)).toBe(true);
  });
});

describe('Level „Die Bundesreserve“ (Greybox)', () => {
  function standFor(nav: NavGrid, pos: Vec3): Vec3 | undefined {
    for (const r of [0.6, 0.9, 1.2, 1.5]) {
      for (let k = 0; k < 12; k++) {
        const p = vec3(pos.x + r * Math.cos((k * Math.PI) / 6), 0, pos.z + r * Math.sin((k * Math.PI) / 6));
        if (nav.isWalkable(p) && nav.findPath(M.playerStart, p)) return vec3(p.x, 1, p.z);
      }
    }
    return undefined;
  }

  it('alle Objekte, Fluchtwege und Wachrouten erreichbar (Türen offen)', () => {
    const nav = NavGrid.fromMission(M);
    for (const b of M.blocks) if (b.id && !b.spawnOn) nav.open(b.id);
    for (const it of M.interactables) {
      for (const p of variantPositions(M, it.id)) expect(standFor(nav, p), `${it.id} @ ${p.x},${p.z}`).toBeDefined();
    }
    for (const r of [M.extraction, ...M.escapeRoutes!]) expect(nav.findPath(M.playerStart, r.pos)).not.toBeNull();
    for (const g of M.guards) {
      for (const route of [g.waypoints, ...(g.altRoutes ?? [])]) {
        for (let i = 0; i < route.length; i++) expect(nav.findPath(route[i], route[(i + 1) % route.length]), `${g.id} ${i}`).not.toBeNull();
      }
    }
  });

  it('Durchlauf durch alle drei Tresorschichten, Flucht durch die Kanalisation (ohne Wachen)', () => {
    const m = resolveVariants(M, 1);
    const s = new HeistSession({ ...m, objectives: m.objectives.filter((o) => o.id !== 'devisen'), guards: [], cameras: [], civilians: [] }, () => true, undefined, { loadout: ['thermite'] });
    const solve = (from: Vec3, look: Vec3) => {
      let prev = false;
      for (let t = 0; t < 30 && s.minigame; t += DT) {
        const g = s.minigame;
        const press: boolean = Math.abs(g.indicator - (g.window[0] + g.window[1]) / 2) < 0.03 && !prev;
        prev = press;
        s.update(DT, at(from, look, { actionPressed: press }));
      }
    };
    const doUse = (id: string) => {
      const it = s.interactables.find((i) => i.id === id)!;
      const from = standFor(s.nav, it.pos)!;
      expect(from, id).toBeDefined();
      s.update(DT, at(from, it.pos));
      for (let t = 0; t < 10 && it.enabled && !s.minigame; t += DT) s.update(DT, at(from, it.pos, { holdingInteract: true }));
      solve(from, it.pos);
      s.update(DT, at(from, it.pos));
    };
    doUse('server');
    expect(s.inventory.has('vaultcode')).toBe(true);
    doUse('airflow');
    expect(s.inventory.has('airflow')).toBe(true);
    doUse('codeDoor');
    doUse('thermiteDoor');
    run(s, at(vec3(13, 1, 0), vec3(15.6, 1.2, 0)), 31);
    doUse('vaultGate');
    run(s, at(vec3(18, 1, 0), vec3(19.6, 1.2, 0)), 26);
    expect(s.nav.isWalkable(vec3(20, 0, 0))).toBe(true);
    doUse('gold2');
    expect(s.carried?.value).toBe(150000);
    doUse('sewer');
    expect(s.activeRoutes().map((r) => r.id)).toEqual(['sewer']);
    const exit = vec3(-21, 1, 6);
    s.update(DT, at(exit, vec3(-21, 1, 9)));
    expect(s.securedLoot).toBe(150000);
    run(s, at(vec3(-21, 1, 5), exit, { holdingInteract: true }), 1.5);
    expect(s.status).toBe('escaped');
    expect(s.debrief().escapeRoute).toBe('sewer');
  });
});
