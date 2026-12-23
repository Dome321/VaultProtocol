import type { Block } from './mission';
import type { Vec3 } from './math';

/** Wo ein Alarmtaster wirklich sitzt. `alarmButtons` nennt nur den Platz, an dem die Person zum Drücken steht. */
export interface AlarmMount {
  pos: Vec3;
  /** Blickrichtung des Tasters um y (0 = +z). */
  yaw: number;
  kind: 'wall' | 'desk' | 'post';
}

const WALL_HEIGHT = 1.2;
const WALL_REACH = 3;
const DESK_REACH = 2;

export function mountAlarmButton(at: Vec3, blocks: readonly Block[]): AlarmMount {
  let best: { d: number; m: AlarmMount } | null = null;
  const offer = (d: number, m: AlarmMount) => {
    if (!best || d < best.d) best = { d, m };
  };
  for (const b of blocks) {
    // Der Platz liegt in einem Möbel: Taster obenauf bzw. an die nächste Seite, nie eine Säule mitten hinein
    const [hx, hz] = [b.size.x / 2, b.size.z / 2];
    const [dx, dz] = [at.x - b.pos.x, at.z - b.pos.z];
    const roof = b.pos.y + b.size.y / 2 - at.y;
    if (b.kind === 'prop' && !b.spawnOn && Math.abs(dx) < hx && Math.abs(dz) < hz && b.pos.y - b.size.y / 2 - at.y < 0.3 && roof > 0.65) {
      if (roof < 1.35) return { pos: { x: at.x, y: at.y + roof, z: at.z }, yaw: dz >= 0 ? 0 : Math.PI, kind: 'desk' };
      return hx - Math.abs(dx) < hz - Math.abs(dz)
        ? { pos: { x: b.pos.x + Math.sign(dx || 1) * hx, y: at.y + WALL_HEIGHT, z: at.z }, yaw: (Math.sign(dx || 1) * Math.PI) / 2, kind: 'wall' }
        : { pos: { x: at.x, y: at.y + WALL_HEIGHT, z: b.pos.z + Math.sign(dz || 1) * hz }, yaw: dz >= 0 ? 0 : Math.PI, kind: 'wall' };
    }
    if (b.look === 'glass' || b.look === 'open') continue;
    const lo = b.pos.y - b.size.y / 2 - at.y;
    const top = b.pos.y + b.size.y / 2 - at.y;
    const wall = b.kind === 'wall' && lo < WALL_HEIGHT - 0.2 && top > WALL_HEIGHT + 0.2;
    // Hüft- bis brusthohes Möbel: Taster auf der Platte an der Kante zur Person
    const desk = b.kind === 'prop' && lo < 0.3 && top > 0.65 && top < 1.35 && Math.min(b.size.x, b.size.z) > 0.4;
    if (!wall && !desk) continue;
    const x0 = b.pos.x - b.size.x / 2, x1 = b.pos.x + b.size.x / 2, z0 = b.pos.z - b.size.z / 2, z1 = b.pos.z + b.size.z / 2;
    const inX = at.x > x0 + 0.12 && at.x < x1 - 0.12, inZ = at.z > z0 + 0.12 && at.z < z1 - 0.12;
    const reach = wall ? WALL_REACH : DESK_REACH;
    const y = at.y + (wall ? WALL_HEIGHT : top);
    // Wand: außen auf die Fläche; Möbel: 12 cm nach innen auf die Platte
    const off = wall ? 0 : -0.12;
    const sides: [boolean, number, AlarmMount][] = [
      [inX, z0 - at.z, { pos: { x: at.x, y, z: z0 - off }, yaw: Math.PI, kind: wall ? 'wall' : 'desk' }],
      [inX, at.z - z1, { pos: { x: at.x, y, z: z1 + off }, yaw: 0, kind: wall ? 'wall' : 'desk' }],
      [inZ, x0 - at.x, { pos: { x: x0 - off, y, z: at.z }, yaw: -Math.PI / 2, kind: wall ? 'wall' : 'desk' }],
      [inZ, at.x - x1, { pos: { x: x1 + off, y, z: at.z }, yaw: Math.PI / 2, kind: wall ? 'wall' : 'desk' }],
    ];
    // Möbel gewinnen bei ähnlichem Abstand: ein Überfallknopf sitzt am Arbeitsplatz
    for (const [ok, d, m] of sides) if (ok && d > -0.05 && d <= reach) offer(d + (wall ? 0.35 : 0), m);
  }
  // Nichts in der Nähe: Standsäule neben dem Platz, an dem die Person steht
  return best ? (best as { m: AlarmMount }).m : { pos: { ...at, x: at.x + 0.55 }, yaw: -Math.PI / 2, kind: 'post' };
}
