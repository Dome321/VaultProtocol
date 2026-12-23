import { describe, expect, it } from 'vitest';
import { HeistSession } from './heist';
import { vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';
import type { PlayerFrameInput } from './heist';
import { liveLineOfSight } from './stealthbot';
import { isSwingVault, leafId, openLeaf, withVaultLeaves } from './vaultLeaf';

const MAPS = [...new Map(Object.values(import.meta.glob<Record<string, unknown>>('../levels/**/*.ts', { eager: true }))
  .flatMap((m) => Object.values(m)).filter((x): x is MissionDefinition => !!x && typeof x === 'object' && 'blocks' in x && 'playerStart' in x).map((m) => [m.id, m])).values()];
const input = (pos: Vec3): PlayerFrameInput => ({ pos: vec3(pos.x, 1, pos.z), lookDir: vec3(0, 0, 1), stance: 'stand', moving: false, holdingInteract: false, actionPressed: false }) as unknown as PlayerFrameInput;

describe('Offene Tresortür bleibt ein festes Hindernis', () => {
  const vaults = MAPS.filter((m) => m.blocks.some(isSwingVault));
  it('gibt es auf allen Karten mit Tresorraum', () => expect(vaults.length).toBeGreaterThanOrEqual(9));

  for (const raw of vaults) for (const door of raw.blocks.filter(isSwingVault)) {
    it(`${raw.id} ${door.id}`, () => {
      const m = withVaultLeaves(raw);
      const box: { s?: HeistSession } = {};
      const los = liveLineOfSight(m.blocks, () => box.s);
      const s = (box.s = new HeistSession(m, los, undefined, { seed: 1 }));
      const leaf = openLeaf(door);
      // Quer durch das Blatt: vor dem Öffnen frei, danach dicht (Schüsse und Blicke)
      const thinX = leaf.size.x < leaf.size.z;
      const a = vec3(leaf.pos.x - (thinX ? 0.3 : 0), leaf.pos.y, leaf.pos.z - (thinX ? 0 : 0.3));
      const b = vec3(leaf.pos.x + (thinX ? 0.3 : 0), leaf.pos.y, leaf.pos.z + (thinX ? 0 : 0.3));
      expect(s.nav.blocks(leafId(door.id!))).toBe(false);
      expect(los(a, b)).toBe(true);
      s.guards.length = 0;
      s.cameras.length = 0;
      const it = m.interactables.find((i) => i.effect.open === door.id)!;
      const frame0 = { focus: { kind: 'none' }, holdRatio: 0, opened: [] as string[], spawned: [] as string[], events: [] };
      frame0.opened.push(door.id!);
      s.nav.open(door.id!);
      (s as unknown as { updateVaultLeaves(f: unknown): void }).updateVaultLeaves(frame0);
      expect(it).toBeTruthy();
      const spawned: string[] = [];
      for (let i = 0; i < 60 * 4; i++) spawned.push(...s.update(1 / 60, input(m.playerStart)).spawned);
      expect(spawned).toContain(leafId(door.id!));
      expect(s.nav.blocks(leafId(door.id!))).toBe(true);
      expect(los(a, b)).toBe(false);
      // Die Öffnung selbst bleibt begehbar
      const across = door.size.x < door.size.z ? vec3(1.2, 0, 0) : vec3(0, 0, 1.2);
      const y = door.pos.y - door.size.y / 2;
      const front = vec3(door.pos.x - across.x, y, door.pos.z - across.z);
      const back = vec3(door.pos.x + across.x, y, door.pos.z + across.z);
      const path = s.nav.findPath(front, back);
      expect(path).not.toBeNull();
      let len = 0;
      let at = front;
      for (const p of path!) { len += Math.hypot(p.x - at.x, p.z - at.z); at = p; }
      expect(len).toBeLessThan(6);
      expect(los(vec3(front.x, y + 1.2, front.z), vec3(back.x, y + 1.2, back.z))).toBe(true);
    });
  }
});
