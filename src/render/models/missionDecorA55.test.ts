import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { MissionDefinition } from '../../core/mission';

// Modelle brauchen Canvas/DOM – für die Platzierung reicht ein leeres Objekt mit Namen
vi.mock('./decorPack', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const { Object3D } = await import('three');
  return Object.fromEntries(Object.keys(real).map((k) => [k, () => Object.assign(new Object3D(), { name: k })]));
});
vi.mock('./paintings', async () => {
  const { Object3D } = await import('three');
  return { createArtPaintingModel: (motif: string, _f: string, w: number, h: number) => Object.assign(new Object3D(), { name: `Bild ${motif}`, userData: { w, h } }) };
});
const { buildA55MissionDecor, getA55DecorColliders } = await import('./missionDecorA55');

const mods = import.meta.glob<Record<string, unknown>>('../../levels/*.ts', { eager: true });
const missions = Object.values(mods).flatMap((m) => Object.values(m))
  .filter((x): x is MissionDefinition => !!x && typeof x === 'object' && 'blocks' in x && 'interactables' in x);

/** Alle Platzierungsfehler einer Mission als lesbare Liste. */
function problems(m: MissionDefinition): string[] {
  const group = new THREE.Group();
  buildA55MissionDecor(m.id, group, []);
  const blocks = m.blocks.filter((b) => !b.spawnOn && b.kind !== 'floor');
  const top = (b: (typeof blocks)[number]) => b.pos.y + b.size.y / 2;
  const at = (x: number, z: number, r = 0) => blocks.filter((b) => Math.abs(x - b.pos.x) < b.size.x / 2 + r && Math.abs(z - b.pos.z) < b.size.z / 2 + r);
  const out: string[] = [];
  for (const o of group.children) {
    const { x, y, z } = o.position;
    const where = `${o.name} (${x} | ${y} | ${z})`;
    if (o.name.startsWith('Bild')) {
      const w = o.userData.w as number;
      const alongX = Math.abs(Math.sin(o.rotation.y)) < 0.5;
      const backed = [-w / 2, 0, w / 2].every((d) => at(alongX ? x + d : x, alongX ? z : z + d, 0.3).some((b) => b.kind === 'wall' && !b.look && top(b) > 2.2));
      if (!backed) out.push(`${where}: keine durchgehende Wand dahinter`);
      const low = y - (o.userData.h as number) / 2;
      const nx = Math.sin(o.rotation.y), nz = Math.cos(o.rotation.y); // Blickrichtung des Bilds in den Raum
      const hidden = [-w / 2.2, 0, w / 2.2].some((d) => [0.15, 0.6, 1.1].some((f) =>
        at((alongX ? x + d : x) + nx * f, (alongX ? z : z + d) + nz * f).some((b) => b.kind === 'prop' && top(b) > low + 0.15)));
      if (hidden) out.push(`${where}: hängt hinter einem Möbel`);
      continue;
    }
    if (y > 0) {
      if (!at(x, z).some((b) => Math.abs(top(b) - y) < 0.12)) out.push(`${where}: schwebt`);
      continue;
    }
    if (at(x, z).length) out.push(`${where}: steckt in einem Block`);
    const gap = Math.min(...blocks.map((b) => Math.hypot(Math.max(0, Math.abs(x - b.pos.x) - b.size.x / 2), Math.max(0, Math.abs(z - b.pos.z) - b.size.z / 2))));
    if (gap > (o.name === 'createCoffeeTableModel' ? 2.5 : 1.2)) out.push(`${where}: steht frei im Raum`);
    for (const g of m.guards) {
      g.waypoints.forEach((a, i) => {
        const b = g.waypoints[(i + 1) % g.waypoints.length];
        const l2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1;
        const t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / l2));
        if (Math.hypot(x - a.x - t * (b.x - a.x), z - a.z - t * (b.z - a.z)) < 0.6) out.push(`${where}: auf der Route von ${g.id}`);
      });
    }
    for (const i of m.interactables) if (Math.hypot(x - i.pos.x, z - i.pos.z) < 0.7) out.push(`${where}: verdeckt ${i.id}`);
  }
  return [...new Set(out)];
}

describe('A55-Einrichtung: Platzierung', () => {
  it('kennt alle Missionen', () => expect(missions.length).toBeGreaterThanOrEqual(11));
  it.each(missions.map((m) => [m.id, m] as const))('%s: nichts schwebt, steckt in Blöcken oder im Laufweg', (_id, m) => {
    expect(problems(m)).toEqual([]);
  });

  it.each(missions.map((m) => [m.id, m] as const))('%s: Möbel-Kollider (>= 0,4 m) deterministisch, opaque=false & abseits aller Wachrouten', (_id, m) => {
    const a = getA55DecorColliders(m.id);
    const b = getA55DecorColliders(m.id);
    expect(a).toEqual(b);

    const distSegToAabb2D = (
      ax: number,
      az: number,
      bx: number,
      bz: number,
      cx: number,
      cz: number,
      hx: number,
      hz: number,
    ): number => {
      let minDist = Infinity;
      const steps = 20;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = ax + (bx - ax) * t;
        const pz = az + (bz - az) * t;
        const dx = Math.max(0, Math.abs(px - cx) - hx);
        const dz = Math.max(0, Math.abs(pz - cz) - hz);
        const d = Math.hypot(dx, dz);
        if (d < minDist) minDist = d;
      }
      return minDist;
    };

    for (const c of a) {
      expect(c.kind).toBe('prop');
      expect(c.opaque).toBe(false);
      expect(c.size.y).toBeGreaterThanOrEqual(0.4);
      const hx = c.size.x / 2;
      const hz = c.size.z / 2;

      // Nicht in Wachrouten (Mindestabstand >= 0,32 m zum Kolliderrand)
      for (const g of m.guards) {
        g.waypoints.forEach((p0, i) => {
          const p1 = g.waypoints[(i + 1) % g.waypoints.length];
          const d = distSegToAabb2D(p0.x, p0.z, p1.x, p1.z, c.pos.x, c.pos.z, hx, hz);
          expect(d, `${m.id} Kollider (${c.pos.x}, ${c.pos.z}) kreuzt ${g.id}`).toBeGreaterThanOrEqual(0.32);
        });
      }

      // Keine Interaktion blockieren
      for (const inter of m.interactables) {
        const dx = Math.max(0, Math.abs(inter.pos.x - c.pos.x) - hx);
        const dz = Math.max(0, Math.abs(inter.pos.z - c.pos.z) - hz);
        expect(Math.hypot(dx, dz), `${m.id} Kollider verdeckt ${inter.id}`).toBeGreaterThanOrEqual(0.25);
      }
    }
  });

  it('Rapier-Physik blockiert Bewegung durch M1-Sofa, lässt Sichtlinie aber offen', async () => {
    const { Physics } = await import('../physics');
    const RAPIER = (await import('@dimforge/rapier3d-compat')).default;
    const physics = await Physics.create();
    for (const col of getA55DecorColliders('m01-lindenhof')) {
      physics.addBlock(col);
    }
    physics.step();
    // Strahl direkt auf das M1-Sofa (14.05, 0.4, -8.8): muss Körper treffen, lineOfSight bleibt true
    const hit = physics.world.castRay(new RAPIER.Ray({ x: 12.2, y: 0.4, z: -8.8 }, { x: 1, y: 0, z: 0 }), 3, true);
    expect(hit).not.toBeNull();
    expect(hit!.timeOfImpact).toBeCloseTo(14.05 - 0.84 / 2 - 12.2, 2);
    expect(physics.lineOfSight({ x: 12.2, y: 0.4, z: -8.8 }, { x: 14.6, y: 0.4, z: -8.8 })).toBe(true);
  });
});
