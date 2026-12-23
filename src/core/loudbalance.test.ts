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
import { STADTBANK_MISSION } from '../levels/stadtbank';
import { DEPOT_MISSION } from '../levels/depot';
import { HOTEL_MISSION } from '../levels/hotel';
import { HeistSession, type HeistEvent } from './heist';
import { boxLineOfSight } from './stealthbot';
import { distance, normalize, sub, vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;

/**
 * Leitplanke Lautphase: Alarm am Start, danach steht der Spieler (Türen offen) bei der entferntesten Beute und wehrt
 * sich nicht. Die Polizei muss ihn finden – nicht ewig am Alarmort warten – und ihm trotzdem Zeit lassen.
 */
function loudRun(m: MissionDefinition) {
  const los = boxLineOfSight(m.blocks.filter((b) => b.kind !== 'floor' && !b.spawnOn && b.kind !== 'door' && b.kind !== 'vaultDoor'));
  const s = new HeistSession(m, los, undefined, { seed: 1 });
  s.player.recover = 0; // unbewaffnet und regungslos: hier zählt nur, ob sie ihn finden
  for (const b of m.blocks) if (b.id && (b.kind === 'door' || b.kind === 'vaultDoor')) s.nav.open(b.id);
  const start = vec3(m.playerStart.x, 0, m.playerStart.z);
  const loot = m.interactables
    .filter((i) => i.effect.loot || i.effect.spawnLoot)
    .sort((a, b) => distance(b.pos, start) - distance(a.pos, start))[0];
  let spot = vec3(loot.pos.x, 0, loot.pos.z);
  search: for (let r = 0.25; r < 3 && !s.nav.isWalkable(spot); r += 0.25)
    for (let a = 0; a < 16; a++) {
      const q = vec3(loot.pos.x + Math.cos(a) * r, 0, loot.pos.z + Math.sin(a) * r);
      if (s.nav.isWalkable(q)) { spot = q; break search; }
    }
  const at = vec3(start.x, 1, start.z);
  s.update(DT, { pos: at, lookDir: vec3(0, 0, 1), stance: 'stand', moving: false, holdingInteract: false });
  (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Test');
  const pos = vec3(spot.x, 1, spot.z);
  const events: HeistEvent[] = [];
  let t = 0;
  for (; t < 340 && s.status !== 'failed'; t += DT)
    events.push(...s.update(DT, { pos, lookDir: normalize(sub(start, pos)), stance: 'stand', moving: false, holdingInteract: false }).events);
  return { t, events, s };
}

describe.each([GREYBOX_MISSION, KRONBERG_MISSION, SEKTOR4_MISSION, VANDENBERG_MISSION, COLDVAULT_MISSION, MIRAGE_MISSION, BELVEDERE_MISSION, MUENZAMT_MISSION, RESERVE_MISSION, STADTBANK_MISSION, DEPOT_MISSION, HOTEL_MISSION])('Lautphase $name', (m) => {
  it('Polizei findet den versteckten Spieler, aber nicht vor 40 s', () => {
    const { t, s } = loudRun(m);
    expect(s.status, `nach ${t.toFixed(0)} s`).toBe('failed');
    expect(t).toBeGreaterThan(40);
    expect(t).toBeLessThan(320);
  });
});

describe('Ortung durch die Zentrale', () => {
  it('erst ab dem Zugriff, und nur wenn niemand den Spieler sieht', () => {
    const { events } = loudRun(GREYBOX_MISSION);
    const stageAt = (n: number) => events.findIndex((e) => e.type === 'policeStage' && e.stage === n);
    const firstIntel = events.findIndex((e) => e.type === 'policeIntel');
    expect(firstIntel).toBeGreaterThan(-1);
    expect(firstIntel).toBeGreaterThan(stageAt(3));
  });
});
