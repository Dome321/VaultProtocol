import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import { KRONBERG_MISSION } from '../levels/kronberg';
import { SEKTOR4_MISSION } from '../levels/sektor4';
import { VANDENBERG_MISSION } from '../levels/vandenberg';
import { COLDVAULT_MISSION } from '../levels/coldvault';
import { MIRAGE_MISSION } from '../levels/mirage';
import { BELVEDERE_MISSION } from '../levels/belvedere';
import { MUENZAMT_MISSION } from '../levels/muenzamt';
import { RESERVE_MISSION } from '../levels/reserve';
import { PROBELAUF_MISSION } from '../levels/probelauf';
import { HeistSession } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';
import { resolveVariants } from './variants';
import { dailySeed } from './daily';

const DT = 1 / 60;

/** Einfache Sichtlinie gegen die Blöcke (Slab-Test), wie die Physik im Spiel – ohne Boden und spätere Blöcke. */
function blockLos(M: MissionDefinition): (a: Vec3, b: Vec3) => boolean {
  const boxes = M.blocks.filter((bl) => bl.kind !== 'floor' && !bl.spawnOn);
  return (a, b) => {
    for (const bl of boxes) {
      let t0 = 0.001;
      let t1 = 0.999;
      let hit = true;
      for (const k of ['x', 'y', 'z'] as const) {
        const lo = bl.pos[k] - bl.size[k] / 2;
        const hi = bl.pos[k] + bl.size[k] / 2;
        const d = b[k] - a[k];
        if (Math.abs(d) < 1e-9) {
          if (a[k] < lo || a[k] > hi) { hit = false; break; }
          continue;
        }
        let ta = (lo - a[k]) / d;
        let tb = (hi - a[k]) / d;
        if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta);
        t1 = Math.min(t1, tb);
        if (t0 > t1) { hit = false; break; }
      }
      if (hit) return false;
    }
    return true;
  };
}

/** Alle Stealth-Level: Am Startpunkt muss man sich in Ruhe orientieren können. */
describe.each([GREYBOX_MISSION, KRONBERG_MISSION, SEKTOR4_MISSION, VANDENBERG_MISSION, COLDVAULT_MISSION, MIRAGE_MISSION, BELVEDERE_MISSION, MUENZAMT_MISSION, RESERVE_MISSION, PROBELAUF_MISSION])('Startpunkt $name', (M) => {
  it('30 s geduckt am Start: unentdeckt (Seeds 0–3)', () => {
    for (const seed of [0, 1, 2, 3]) {
      const s = new HeistSession(resolveVariants(M, seed), blockLos(M));
      const pos = vec3(M.playerStart.x, 1, M.playerStart.z);
      const lookDir = normalize(sub(vec3(0, 1, 0), pos));
      // in Social-Stealth-Leveln steht man als Gast aufrecht, sonst geduckt
      const stance = M.socialZones?.length ? 'stand' : 'crouch';
      for (let t = 0; t < 30; t += DT) s.update(DT, { pos, lookDir, stance, moving: false, holdingInteract: false });
      expect(s.status, `Seed ${seed}: ${s.log.map((l) => l.text).join(' | ')}`).toBe('stealth');
    }
  });
});

/** Tages-Varianten verschieben die Patrouillen-Startpunkte – auch dann bleibt der Start sicher. */
describe.each([GREYBOX_MISSION, KRONBERG_MISSION, SEKTOR4_MISSION, VANDENBERG_MISSION, COLDVAULT_MISSION, MIRAGE_MISSION, BELVEDERE_MISSION, MUENZAMT_MISSION, RESERVE_MISSION])('Tages-Variante $name', (M) => {
  it('30 s geduckt am Start: unentdeckt (8 Tage)', () => {
    for (let day = 1; day <= 8; day++) {
      const seed = dailySeed(`2026-12-${String(day).padStart(2, '0')}`, M.id);
      const s = new HeistSession(resolveVariants(M, seed, { shufflePatrolStart: true }), blockLos(M));
      const pos = vec3(M.playerStart.x, 1, M.playerStart.z);
      const lookDir = normalize(sub(vec3(0, 1, 0), pos));
      const stance = M.socialZones?.length ? 'stand' : 'crouch';
      for (let t = 0; t < 30; t += DT) s.update(DT, { pos, lookDir, stance, moving: false, holdingInteract: false });
      expect(s.status, `Tag ${day}: ${s.log.map((l) => l.text).join(' | ')}`).toBe('stealth');
    }
  });
});

/** Jede Wache läuft ihre Route (jede Variante) ab, ohne irgendwo hängen zu bleiben. */
describe.each([GREYBOX_MISSION, KRONBERG_MISSION, SEKTOR4_MISSION, VANDENBERG_MISSION, COLDVAULT_MISSION, MIRAGE_MISSION, BELVEDERE_MISSION, MUENZAMT_MISSION, RESERVE_MISSION, PROBELAUF_MISSION])('Wachrouten $name', (M) => {
  it('alle Wegpunkte werden binnen 150 s erreicht (Seeds 0–3)', () => {
    for (const seed of [0, 1, 2, 3]) {
      const m = resolveVariants(M, seed);
      // Spieler unsichtbar weit weg, damit niemand abgelenkt wird; Wachwechsel/Kameras aus
      const s = new HeistSession({ ...m, cameras: [], shiftChange: undefined, sweepers: [] }, () => false);
      const far = vec3(500, 1, 500);
      const reached = new Map(s.guards.map((g) => [g.id, new Set<number>()]));
      for (let t = 0; t < 150; t += DT) {
        s.update(DT, { pos: far, lookDir: vec3(0, 0, 1), stance: 'crouch', moving: false, holdingInteract: false });
        for (const g of s.guards) {
          g.waypoints.forEach((w, i) => {
            if (Math.hypot(g.pos.x - w.x, g.pos.z - w.z) < 1) reached.get(g.id)!.add(i);
          });
        }
      }
      for (const g of s.guards) {
        const missing = g.waypoints.map((_, i) => i).filter((i) => !reached.get(g.id)!.has(i));
        expect(missing, `Seed ${seed}: ${g.id} erreicht Wegpunkte ${missing.join(', ')} nicht (steht bei ${g.pos.x.toFixed(1)}, ${g.pos.z.toFixed(1)})`).toEqual([]);
      }
    }
  });
});
