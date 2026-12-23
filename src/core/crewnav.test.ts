import { describe, expect, it } from 'vitest';
import { VANDENBERG_MISSION } from '../levels/vandenberg';
import { COLDVAULT_MISSION } from '../levels/coldvault';
import { MIRAGE_MISSION } from '../levels/mirage';
import { BELVEDERE_MISSION } from '../levels/belvedere';
import { MUENZAMT_MISSION } from '../levels/muenzamt';
import { RESERVE_MISSION } from '../levels/reserve';
import { HeistSession, type PlayerFrameInput } from './heist';
import { distance, normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;
const WALK = 3.3;

/** Nächste begehbare Stelle um `p` (Interaktionspunkte liegen oft in Möbeln). */
function walkableNear(s: HeistSession, p: Vec3): Vec3 | null {
  for (let r = 0; r <= 2.5; r += 0.25)
    for (let a = 0; a < 16; a++) {
      const q = vec3(p.x + Math.cos((a / 16) * Math.PI * 2) * r, 0, p.z + Math.sin((a / 16) * Math.PI * 2) * r);
      if (s.nav.isWalkable(q)) return q;
    }
  return null;
}

/**
 * Mara folgt dem Spieler in jedem Crew-Level vom Start zum entferntesten Interaktionspunkt und zurück zum
 * Fluchtpunkt (alle Türen offen, ohne Wachen/Kameras). Prüft, dass sie im echten Layout nirgends hängen bleibt.
 */
describe('Komplizin kommt durch alle Crew-Level', () => {
  const missions: MissionDefinition[] = [VANDENBERG_MISSION, COLDVAULT_MISSION, MIRAGE_MISSION, BELVEDERE_MISSION, MUENZAMT_MISSION, RESERVE_MISSION];
  for (const m of missions) {
    it(m.name, () => {
      const quiet: MissionDefinition = { ...m, guards: [], civilians: [], cameras: [], lasers: [], sweepers: [] };
      const s = new HeistSession(quiet, () => true, undefined, { crew: 'Mara', seed: 1 });
      for (const b of m.blocks) if (b.id) s.nav.open(b.id);
      const start = vec3(m.playerStart.x, 0, m.playerStart.z);
      const far = [...m.interactables].sort((a, b) => distance(b.pos, start) - distance(a.pos, start))[0];
      const goals = [walkableNear(s, far.pos), walkableNear(s, m.extraction.pos)];
      let pos = start;
      const frame = (moving: boolean, look: Vec3) => {
        const input: PlayerFrameInput = { pos: vec3(pos.x, 1, pos.z), lookDir: normalize(sub(look, pos)), stance: 'stand', moving, holdingInteract: false };
        s.update(DT, input);
      };
      for (const g of goals) {
        expect(g, `${m.id}: kein begehbares Ziel`).not.toBeNull();
        const path = s.nav.findPath(pos, g!);
        expect(path, `${m.id}: kein Weg zu (${g!.x},${g!.z})`).not.toBeNull();
        for (const wp of path!) {
          while (distance(pos, wp) > 0.05) {
            const d = sub(wp, pos);
            const len = Math.hypot(d.x, d.z);
            const stepLen = Math.min(len, WALK * DT);
            pos = vec3(pos.x + (d.x / len) * stepLen, 0, pos.z + (d.z / len) * stepLen);
            frame(true, wp);
          }
        }
        // warten, bis Mara aufgeholt hat (sie geht geduckt 1,7 m/s, der Spieler läuft 3,3 m/s)
        for (let t = 0; t < 40 && distance(vec3(s.crew!.pos.x, 0, s.crew!.pos.z), pos) > 2.5; t += DT) frame(false, g!);
        const end = distance(vec3(s.crew!.pos.x, 0, s.crew!.pos.z), pos);
        expect(end, `${m.id}: Mara bei (${s.crew!.pos.x.toFixed(1)},${s.crew!.pos.z.toFixed(1)}), Spieler (${pos.x.toFixed(1)},${pos.z.toFixed(1)}), state ${s.crew!.state}`).toBeLessThan(3);
      }
    });
  }
});
