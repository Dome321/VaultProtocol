import { describe, expect, it } from 'vitest';
import {
  applyDebrief, buildLoadout, buy, hasItem, isMissionUnlocked, MISSIONS, newCampaign, SHOP_ITEMS,
  type CampaignState, type ItemId,
} from './campaign';
import { fenceShare, koopShare, repeatFactor, scaleLoot } from './economy';
import { simulateCareer } from './economysim';
import type { Debrief } from './heist';
import type { MissionDefinition } from './mission';
import { GREYBOX_MISSION } from '../levels/greybox';
import { KONVOI_MISSION } from '../levels/konvoi';
import { KRONBERG_MISSION } from '../levels/kronberg';
import { SEKTOR4_MISSION } from '../levels/sektor4';
import { VANDENBERG_MISSION } from '../levels/vandenberg';
import { COLDVAULT_MISSION } from '../levels/coldvault';
import { MIRAGE_MISSION } from '../levels/mirage';
import { BELVEDERE_MISSION } from '../levels/belvedere';
import { MUENZAMT_MISSION } from '../levels/muenzamt';
import { RESERVE_MISSION } from '../levels/reserve';

const DEFS: MissionDefinition[] = [
  GREYBOX_MISSION, KONVOI_MISSION, KRONBERG_MISSION, SEKTOR4_MISSION, VANDENBERG_MISSION,
  COLDVAULT_MISSION, MIRAGE_MISSION, BELVEDERE_MISSION, MUENZAMT_MISSION, RESERVE_MISSION,
];
const SHOP = new Set<string>(SHOP_ITEMS.map((i) => i.id));

/** Werkzeuge, ohne die ein Pflichtziel nicht erreichbar ist (direkt oder weil die Pflicht-Beute dahinter liegt). */
function requiredTools(m: MissionDefinition): Set<ItemId> {
  const req = new Set(m.objectives.filter((o) => !o.optional).map((o) => o.id));
  const out = new Set<ItemId>();
  const opened = (door: string) => m.interactables.filter((i) => i.effect.open === door);
  for (const it of m.interactables) {
    if (typeof it.requires !== 'string' || !SHOP.has(it.requires)) continue;
    const completesRequired = !!it.effect.completes && req.has(it.effect.completes);
    // Öffnet eine Tür, hinter der Pflicht-Beute liegt? (Näherung: Tür-ID taucht bei keiner anderen Öffnung auf)
    const gatesRequired = !!it.effect.open && opened(it.effect.open).length === 1 &&
      m.interactables.some((x) => x.effect.loot && x.effect.completes && req.has(x.effect.completes) && x.id !== it.id) &&
      it.requires !== 'keycard';
    if (completesRequired || (gatesRequired && /vault|gold|thermite/i.test(it.id))) out.add(it.requires as ItemId);
  }
  return out;
}

function maxLoot(m: MissionDefinition): number {
  return m.interactables.reduce((a, i) => a + (i.effect.loot ?? 0) + (i.effect.spawnLoot ?? []).reduce((b, l) => b + l.value, 0), 0);
}

function debrief(id: string, loot: number, over: Partial<Debrief> = {}): Debrief {
  return {
    missionId: id, timeSeconds: 900, loot, maxLoot: loot, ghost: false, timesSpotted: 2, takedowns: 1, pagersUsed: 1,
    kills: 0, civiliansKilled: 0, hostages: 0, policeStage: 1, failed: false, failReason: null, escapeRoute: 'main',
    objectivesDone: [], rank: 'B', ...over,
  };
}

/** Kauft Pflicht-Ausrüstung der Mission, falls nötig. false = nicht bezahlbar. */
function equipFor(s: CampaignState, id: string): boolean {
  for (const item of MISSIONS.find((m) => m.id === id)!.requiresItems ?? []) {
    if (hasItem(s, item)) continue;
    if (buy(s, item) !== 'ok') return false;
  }
  return true;
}

describe('Kampagnen-Ökonomie', () => {
  it('jede Mission verlangt ihre unverzichtbaren Werkzeuge beim Freischalten', () => {
    for (const m of DEFS) {
      const entry = MISSIONS.find((x) => x.id === m.id)!;
      for (const tool of requiredTools(m)) expect(entry.requiresItems ?? [], `${m.id} braucht ${tool}`).toContain(tool);
    }
  });

  it('Pflicht-Ausrüstung wird mitgenommen, auch wenn sie nicht angewählt ist', () => {
    const s = newCampaign();
    s.owned.push('drill');
    s.equipped = [];
    expect(buildLoadout(s).items).not.toContain('drill');
    expect(buildLoadout(s, 'm04-sektor4').items).toContain('drill');
  });

  it('Kampagne 1→10 mit magerer Beute (40 %, laut): je Mission höchstens 6 Wiederholungen bis zum nächsten Werkzeug', () => {
    const s = newCampaign();
    let prev: MissionDefinition | null = null;
    const play = (m: MissionDefinition) => {
      const thermite = (MISSIONS.find((x) => x.id === m.id)!.requiresItems ?? []).includes('thermite') ? 1 : 0;
      applyDebrief(s, debrief(m.id, Math.round(maxLoot(scaleLoot(m)) * 0.4), { policeStage: 2 }), { ziptiesUsed: 0, thermiteUsed: thermite });
    };
    for (const m of DEFS) {
      let extra = 0;
      while (!equipFor(s, m.id) && prev) {
        play(prev);
        extra++;
        expect(extra, `${m.id} bezahlbar`).toBeLessThanOrEqual(6);
      }
      expect(isMissionUnlocked(s, m.id), `${m.id} offen`).toBe(true);
      play(m);
      prev = m;
    }
    expect(s.missions['m10-reserve'].completed).toBe(true);
  });

  it('rund 40 Spielstunden bis zur ersten Mutation, erste gekaufte Waffe deutlich früher', () => {
    const { hours } = simulateCareer();
    expect(hours.mutation).toBeGreaterThan(36);
    expect(hours.mutation).toBeLessThan(44);
    expect(hours.wespe).toBeLessThan(10);
    expect(hours['m10-reserve']).toBeLessThan(12);
  });

  it('Beutewerte werden überall gleich verkleinert, das Original bleibt unverändert', () => {
    const before = JSON.stringify(GREYBOX_MISSION);
    for (const m of DEFS) {
      const ratio = maxLoot(scaleLoot(m)) / maxLoot(m);
      expect(ratio, m.id).toBeGreaterThan(0.11);
      expect(ratio, m.id).toBeLessThan(0.13);
    }
    expect(JSON.stringify(GREYBOX_MISSION)).toBe(before);
  });

  it('Hehler, Wiederholung und Koop-Anteil', () => {
    expect(fenceShare(1)).toBeCloseTo(0.4);
    expect(fenceShare(10)).toBeGreaterThan(fenceShare(1));
    expect([0, 1, 2, 3, 9].map(repeatFactor)).toEqual([1, 0.8, 0.65, 0.5, 0.5]);
    expect([1, 2, 3, 4].map(koopShare)).toEqual([1, 0.71, 0.58, 0.5]);
    const s = newCampaign();
    const a = applyDebrief(s, debrief('m01-lindenhof', 10000), { ziptiesUsed: 0 });
    expect(a).toMatchObject({ loot: 10000, fenceCut: 6000, repeatCut: 0, total: 4000 });
    applyDebrief(s, debrief('m01-lindenhof', 0, { failed: true, failReason: 'arrested' }), { ziptiesUsed: 0 });
    expect(applyDebrief(s, debrief('m01-lindenhof', 10000), { ziptiesUsed: 0 }).total).toBe(3200);
    applyDebrief(s, debrief('m02-konvoi', 10000), { ziptiesUsed: 0 });
    expect(applyDebrief(s, debrief('m01-lindenhof', 10000), { ziptiesUsed: 0 }).repeatCut).toBe(0);
  });
});
