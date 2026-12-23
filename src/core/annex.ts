import type { Difficulty } from './difficulty';
import { vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

/** Zusätzlicher Gebäudeflügel: Teile einer Mission, die an das Grundgebäude angehängt werden. */
export type Annex = Partial<Pick<MissionDefinition,
  'objectives' | 'blocks' | 'interactables' | 'guards' | 'cameras' | 'lasers' | 'sweepers' | 'civilians' | 'lightZones' | 'socialZones' | 'noiseMasks' | 'alarmButtons' | 'stairs'>>;

/** Hängt Flügel an; neue Pflichtziele stehen vor den optionalen. */
export function withAnnex(base: MissionDefinition, ...annexes: Annex[]): MissionDefinition {
  const out = { ...base } as unknown as Record<string, unknown[]>;
  for (const annex of annexes) for (const [key, extra] of Object.entries(annex)) if (Array.isArray(extra)) out[key] = [...(out[key] ?? []), ...extra];
  const m = out as unknown as MissionDefinition;
  m.objectives = [...m.objectives.filter((o) => !o.optional), ...m.objectives.filter((o) => o.optional)];
  return m;
}

const RANK: Record<Difficulty, number> = { normal: 0, hard: 1, pro: 2 };

/** Lässt alles weg, was es erst auf einer höheren Schwierigkeit gibt (`minDifficulty`). */
export function forDifficulty(m: MissionDefinition, difficulty: Difficulty): MissionDefinition {
  const keep = <T extends { minDifficulty?: Difficulty }>(list: T[]): T[] => list.filter((x) => RANK[x.minDifficulty ?? 'normal'] <= RANK[difficulty]);
  return {
    ...m,
    blocks: keep(m.blocks), interactables: keep(m.interactables), guards: keep(m.guards),
    cameras: m.cameras && keep(m.cameras), lasers: m.lasers && keep(m.lasers), sweepers: m.sweepers && keep(m.sweepers),
  };
}

/** Setzt einen Anbau auf ein anderes Stockwerk: Höhe `y`, Versatz `dx`/`dz`, wahlweise an der Ebene z = `mirrorZ` / 2 gespiegelt. */
export function placeAnnex(a: Annex, o: { y: number; dx?: number; dz?: number; mirrorZ?: number }): Annex {
  const flip = o.mirrorZ !== undefined;
  const p = (v: Vec3): Vec3 => vec3(v.x + (o.dx ?? 0), v.y + o.y, (flip ? o.mirrorZ! - v.z : v.z) + (o.dz ?? 0));
  const yaw = (w: number) => (flip ? Math.PI - w : w);
  const face = { n: 's', s: 'n', e: 'e', w: 'w' } as const;
  const out: Annex = {
    ...a,
    blocks: a.blocks?.map((b) => ({ ...b, pos: p(b.pos), ...(flip && b.face ? { face: face[b.face] } : {}) })),
    interactables: a.interactables?.map((i) => ({ ...i, pos: p(i.pos), ...(i.altPositions ? { altPositions: i.altPositions.map(p) } : {}) })),
    guards: a.guards?.map((g) => ({ ...g, pos: p(g.pos), waypoints: g.waypoints.map(p) })),
    cameras: a.cameras?.map((c) => ({ ...c, pos: p(c.pos), yaw: yaw(c.yaw) })),
    lasers: a.lasers?.map((l) => ({ ...l, a: p(l.a), b: p(l.b) })),
    sweepers: a.sweepers?.map((s) => ({ ...s, path: s.path.map(p) })),
    civilians: a.civilians?.map((c) => ({ ...c, pos: p(c.pos), ...(c.yaw === undefined ? {} : { yaw: yaw(c.yaw) }), ...(c.waypoints ? { waypoints: c.waypoints.map(p) } : {}) })),
    lightZones: a.lightZones?.map((z) => ({ ...z, pos: p(z.pos) })),
    socialZones: a.socialZones?.map((z) => ({ ...z, pos: p(z.pos) })),
    noiseMasks: a.noiseMasks?.map((z) => ({ ...z, pos: p(z.pos) })),
    alarmButtons: a.alarmButtons?.map(p),
  };
  for (const k of Object.keys(out) as (keyof Annex)[]) if (!out[k]) delete out[k];
  return out;
}
