import { describe, expect, it } from 'vitest';
import { ALL_HEISTS, applyDebrief, buildLoadout, heistById, isCampaignComplete, isMissionUnlocked, MISSIONS, newCampaign, QUICK_HEISTS } from './campaign';
import { HeistSession, STORM_DELAY, type HeistOptions } from './heist';
import { distanceXZ, vec3 } from './math';
import type { MissionDefinition } from './mission';
import { isHeistMode } from './modes';
import { NavGrid } from './navgrid';
import type { PlayerFrameInput } from './heist';

const files = import.meta.glob<Record<string, unknown>>('../levels/*.ts', { eager: true });
const levels = Object.values(files).flatMap((m) => Object.values(m)).filter((v): v is MissionDefinition => !!v && typeof v === 'object' && 'blocks' in v && 'guards' in v);
const level = (id: string) => levels.find((m) => m.id === id)!;
const stand = (m: MissionDefinition): PlayerFrameInput => ({
  pos: vec3(m.playerStart.x, 0, m.playerStart.z), eyePos: vec3(m.playerStart.x, 1.6, m.playerStart.z), lookDir: vec3(0, 0, 1), stance: 'stand', moving: false, holdingInteract: false,
});

describe('Schnelle Überfälle', () => {
  for (const q of QUICK_HEISTS) {
    const m = level(q.id);
    it(`${q.name}: offen ab Beginn, ohne Werkzeug, Eingang nicht verschlossen`, () => {
      const c = newCampaign();
      expect(isMissionUnlocked(c, q.id)).toBe(true);
      expect(q.requiresItems).toBeUndefined();
      const nav = NavGrid.fromMission(m);
      const start = vec3(m.playerStart.x, 0, m.playerStart.z);
      for (const e of m.police!.entries) expect(nav.findPath(start, e), 'Eingang frei').not.toBeNull();
      // Alle Pflicht-Beute ist ohne geöffnete Tür erreichbar, der Rest nach dem Eintreten der Tür
      const required = m.objectives.filter((o) => !o.optional).map((o) => o.id);
      const reach = (p: { x: number; z: number }, r: number) => {
        const near = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => vec3(p.x + Math.sin((i * Math.PI) / 4) * (r - 0.4), 0, p.z + Math.cos((i * Math.PI) / 4) * (r - 0.4)));
        return near.some((n) => nav.isWalkable(n) && nav.findPath(start, n));
      };
      for (const it of m.interactables.filter((i) => i.effect.completes && required.includes(i.effect.completes))) expect(reach(it.pos, it.radius), it.id).toBe(true);
      for (const b of m.blocks) if (b.kind === 'door' && b.id) nav.open(b.id);
      for (const it of m.interactables) {
        expect(reach(it.pos, it.radius), it.id).toBe(true);
        expect(it.holdTime, 'nichts dauert lange').toBeLessThanOrEqual(15);
      }
      expect(distanceXZ(m.playerStart, m.extraction.pos)).toBeLessThan(8);
    });
  }

  it('zählen nicht zum Kampagnen-Fortschritt, bringen aber Geld', () => {
    const c = newCampaign();
    const before = c.balance;
    const s = new HeistSession(level('s01-tankstelle'), () => false);
    const d = { ...s.debrief(), failed: false, failReason: null, loot: 5000 };
    applyDebrief(c, d, { ziptiesUsed: 0 });
    expect(c.balance).toBeGreaterThan(before);
    expect(isCampaignComplete(c)).toBe(false);
    expect(MISSIONS.some((m) => m.cls === 'schnell')).toBe(false);
    expect(buildLoadout(c, 's01-tankstelle').weapons?.length).toBeGreaterThan(0);
  });

  it('jede Mission hat eine Klasse und ein Level', () => {
    for (const h of ALL_HEISTS) {
      expect(level(h.id), h.id).toBeTruthy();
      expect(heistById(h.id)).toBe(h);
    }
  });
});

describe('Spielmodi', () => {
  const m = level('s01-tankstelle');
  const run = (o: HeistOptions, seconds: number, tweak?: (s: HeistSession) => void) => {
    const s = new HeistSession(m, () => false, undefined, o);
    tweak?.(s);
    for (let i = 0; i < seconds * 60; i++) s.update(1 / 60, stand(m));
    return s;
  };

  it('Sturm: der Alarm geht von selbst los', () => {
    expect(run({ mode: 'sturm' }, STORM_DELAY - 1).status).toBe('stealth');
    expect(run({ mode: 'sturm' }, STORM_DELAY + 1).status).toBe('loud');
  });

  it('Zeitdruck: nach Ablauf gescheitert, ohne Festnahme', () => {
    const s = run({ mode: 'zeit', timeLimit: 5 }, 6);
    expect(s.status).toBe('failed');
    expect(s.debrief().failReason).toBe('timeUp');
    const c = newCampaign();
    applyDebrief(c, s.debrief(), { ziptiesUsed: 0 });
    expect(c.stats.arrests).toBe(0);
    expect(c.heat).toBe(1);
    expect(run({}, 6).timeLimit).toBeNull();
  });

  it('Lautlos: der erste Alarm beendet den Einsatz', () => {
    const s = run({ mode: 'lautlos' }, 1);
    expect(s.status).toBe('stealth');
    (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Test');
    expect(s.status).toBe('failed');
    expect(s.debrief().failReason).toBe('alarm');
  });

  it('erkennt nur echte Modi', () => {
    expect(isHeistMode('sturm')).toBe(true);
    expect(isHeistMode('toString')).toBe(false);
  });
});
