import { kennung } from '../i18n/lang';
import { distanceXZ, Rng, type Vec3 } from './math';
import type { CivilianSpawn } from './civilian';
import type { GuardSpawn, MissionDefinition, MissionInteractable } from './mission';
import { NavGrid } from './navgrid';

/**
 * Lebendige Karten: Jede Partie läuft ein wenig anders. Aus dem Seed entstehen andere Wachwege, eine andere
 * Verteilung derselben Beute und meist ein Zwischenfall. Das Ergebnis ist wieder eine gewöhnliche Missionsbeschreibung;
 * Spiel, Physik und alle Rechner im Koop bekommen dieselbe.
 */
export type IncidentKind = 'strom' | 'bote' | 'hausmeister' | 'dieb';

export interface Incident {
  kind: IncidentKind;
  /** Sekunden nach Beginn. */
  at: number;
  /** Dauer in Sekunden (Stromausfall, Tasche des Boten). */
  duration?: number;
  /** Wo die Tasche liegt. */
  pos?: Vec3;
  value?: number;
  /** Beute, die der andere Dieb zuerst erwischt, in dieser Reihenfolge versucht. */
  targets?: string[];
}

/** So weit weg vom Start beginnt eine verlegte Runde mindestens. */
const START_CLEAR = 9;
const NOTHING = 0.15;
const JANITOR = kennung('Hausmeister');

export function applyLiving(m: MissionDefinition, seed: number): MissionDefinition {
  if (m.tutorial || m.convoy) return m;
  const nav = NavGrid.fromMission(m);
  const guards = moveGuards(m, nav, new Rng((seed ^ 0x9a7d) >>> 0));
  const interactables = shareLoot(m.interactables, new Rng((seed ^ 0x100f) >>> 0));
  const civilians = m.civilians && moveCivilians(m.civilians, nav, m.playerStart, new Rng((seed ^ 0xc1b1) >>> 0));
  const next = { ...m, guards, interactables, ...(civilians ? { civilians } : {}) };
  return withIncident(next, nav, new Rng((seed ^ 0x1ac1d) >>> 0));
}

/** Sieht jemand an dieser Stelle vermutlich den Startpunkt? Dann darf er dort nicht früher auftauchen als gewohnt. */
const nearStart = (nav: NavGrid, start: Vec3, p: Vec3): boolean =>
  Math.abs(p.y - start.y) < 2 && (distanceXZ(p, start) < START_CLEAR || (distanceXZ(p, start) < 18 && nav.walkableLine(start, p)));

/** Blickt jemand auf dieser Runde irgendwo genau auf den Startpunkt? Glas und offene Türen halten keinen Blick auf. */
function watchesStart(m: MissionDefinition, route: readonly Vec3[]): boolean {
  const eye = { x: m.playerStart.x, y: m.playerStart.y + 0.4, z: m.playerStart.z };
  const walls = m.blocks.filter((b) => b.opaque !== false && !b.look && !b.spawnOn && !b.stair);
  const clear = (a: Vec3): boolean => !walls.some((b) => {
    let [t0, t1] = [0, 1];
    for (const k of ['x', 'y', 'z'] as const) {
      const d = eye[k] - a[k] || 1e-9;
      const [u, v] = [(b.pos[k] - b.size[k] / 2 - a[k]) / d, (b.pos[k] + b.size[k] / 2 - a[k]) / d];
      t0 = Math.max(t0, Math.min(u, v));
      t1 = Math.min(t1, Math.max(u, v));
    }
    return t0 <= t1;
  });
  return route.some((from, i) => {
    const to = route[(i + 1) % route.length];
    const len = distanceXZ(from, to);
    for (let t = 0; t <= len; t += 0.5) {
      const p = { x: from.x + ((to.x - from.x) * t) / (len || 1), y: from.y + 1.6, z: from.z + ((to.z - from.z) * t) / (len || 1) };
      const dist = distanceXZ(p, eye);
      const ahead = ((eye.x - p.x) * (to.x - from.x) + (eye.z - p.z) * (to.z - from.z)) / ((dist || 1) * (len || 1));
      if (dist < 24 && ahead > 0.3 && clear(p)) return true;
    }
    return false;
  });
}

const pickOf = <T>(rng: Rng, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rng.next() * list.length))];

function moveGuards(m: MissionDefinition, nav: NavGrid, rng: Rng): GuardSpawn[] {
  const stops = m.guards.filter((g) => !g.spawnOn).flatMap((g) => g.waypoints.map((w) => ({ id: g.id, w })));
  return m.guards.map((g) => {
    // Feste Zahl an Würfen je Wache, damit eine Karte bei gleichem Seed gleich bleibt
    const [turn, from, detour, where] = [rng.next(), rng.next(), rng.next(), rng.next()];
    if (g.spawnOn || g.waypoints.length < 2) return g;
    let route = g.waypoints.map((w) => ({ ...w }));
    // Wer am Start vorbeikommt, behält Richtung und Runde: Sonst blickt er plötzlich genau auf den wartenden Spieler
    const passing = route.some((w) => nearStart(nav, m.playerStart, w));
    if (turn < 0.5 && !passing) route.reverse();
    // Ein Abstecher in das Gebiet einer Kollegin, sofern dorthin ein Weg ohne verschlossene Tür führt
    const others = stops.filter((s) => s.id !== g.id && Math.abs(s.w.y - route[0].y) < 1 && !nearStart(nav, m.playerStart, s.w) && nav.connected(route[0], s.w) && route.every((r) => distanceXZ(r, s.w) > 2.5));
    if (detour < 0.45 && !passing && others.length) route.push({ ...others[Math.floor(where * others.length)].w });
    // Neue Runden dürfen den wartenden Spieler nicht im Blick haben, wenn es die alte nicht hatte
    if (watchesStart(m, route)) route = g.waypoints.map((w) => ({ ...w }));
    const clear = route.map((_, i) => i).filter((i) => distanceXZ(route[i], m.playerStart) >= START_CLEAR || Math.abs(route[i].y - m.playerStart.y) > 2);
    // Führt die Runde am Start vorbei, kommt diese Stelle zuletzt dran
    const seen = route.findIndex((w) => nearStart(nav, m.playerStart, w));
    const k = seen >= 0 ? (seen + 1) % route.length : clear.length ? clear[Math.floor(from * clear.length)] : route.findIndex((w) => distanceXZ(w, g.waypoints[0]) < 0.01);
    route = [...route.slice(k), ...route.slice(0, k)];
    return { ...g, pos: { ...route[0] }, waypoints: route };
  });
}

/** Wer läuft, beginnt woanders. Wer steht, dreht sich manchmal weg oder steht ein Stück daneben. */
function moveCivilians(list: CivilianSpawn[], nav: NavGrid, start: Vec3, rng: Rng): CivilianSpawn[] {
  return list.map((c) => {
    const [a, b, d] = [rng.next(), rng.next(), rng.next()];
    const w = c.waypoints ?? [];
    if (w.length > 1) {
      if (w.some((p) => nearStart(nav, start, p))) return c;
      const k = Math.floor(a * w.length);
      const route = [...w.slice(k), ...w.slice(0, k)].map((p) => ({ ...p }));
      return { ...c, pos: { ...route[0] }, waypoints: route };
    }
    if (nearStart(nav, start, c.pos)) return c;
    const pos = { ...c.pos, x: c.pos.x + (a - 0.5) * 2.4, z: c.pos.z + (b - 0.5) * 2.4 };
    // Nicht hinter die nächste Theke und nicht in Möbel hinein
    const free = nav.isWalkable(pos) && nav.isWalkable(c.pos) && nav.walkableLine(c.pos, pos);
    return { ...c, ...(free ? { pos } : {}), yaw: (c.yaw ?? 0) + (d - 0.5) * 1.2 };
  });
}

/** Verteilt dieselbe Gesamtsumme neu: Mal liegt das meiste im Tresor, mal in der Kasse. */
function shareLoot(list: MissionInteractable[], rng: Rng): MissionInteractable[] {
  const values = list.flatMap((i) => [...(i.effect.loot ? [i.effect.loot] : []), ...(i.effect.spawnLoot ?? []).map((l) => l.value)]);
  if (values.length < 2) return list;
  const lucky = Math.floor(rng.next() * values.length);
  const weighted = values.map((v, i) => v * rng.range(0.7, 1.3) * (i === lucky ? 1.5 : 1));
  const total = values.reduce((a, v) => a + v, 0);
  const scale = total / weighted.reduce((a, v) => a + v, 0);
  const out = weighted.map((v) => Math.max(100, Math.round((v * scale) / 100) * 100));
  // Rundungsrest auf das größte Stück, damit die Summe stimmt
  out[out.indexOf(Math.max(...out))] += total - out.reduce((a, v) => a + v, 0);
  let n = 0;
  return list.map((i) => {
    if (!i.effect.loot && !i.effect.spawnLoot?.length) return i;
    const loot = i.effect.loot ? out[n++] : undefined;
    const spawnLoot = i.effect.spawnLoot?.map((l) => ({ ...l, value: out[n++] }));
    return { ...i, effect: { ...i.effect, ...(loot !== undefined ? { loot } : {}), ...(spawnLoot ? { spawnLoot } : {}) } };
  });
}

function withIncident(m: MissionDefinition, nav: NavGrid, rng: Rng): MissionDefinition {
  const at = Math.round(rng.range(35, 110));
  if (rng.next() < NOTHING) return m;
  const total = m.interactables.reduce((a, i) => a + (i.effect.loot ?? 0), 0);
  // Stellen, die man vom Start aus ohne Schlüssel erreicht und an denen Platz für eine Tasche ist
  const spots = [...m.guards.filter((g) => !g.spawnOn).flatMap((g) => g.waypoints), ...(m.civilians ?? []).flatMap((c) => [c.pos, ...(c.waypoints ?? [])])]
    .filter((p) => distanceXZ(p, m.playerStart) > 6 && nav.isWalkable(p) && nav.connected(m.playerStart, p));
  // Der andere Dieb nimmt nur, wovon es mehr gibt: das Pflichtziel bleibt immer erreichbar
  const loot = m.interactables.filter((i) => i.effect.loot && !i.appearsOn);
  const extra = loot.filter((i) => !i.effect.completes || loot.filter((x) => x.effect.completes === i.effect.completes).length > 1);
  const round = janitorRound(m, nav, rng);
  const kinds: IncidentKind[] = [
    ...(m.cameras?.length || m.lasers?.length || m.lightZones.length ? ['strom' as const] : []),
    ...(spots.length && total ? ['bote' as const] : []),
    ...(round.length >= 2 ? ['hausmeister' as const] : []),
    ...(spots.length && extra.length >= 2 ? ['dieb' as const] : []),
  ];
  if (!kinds.length) return m;
  const kind = pickOf(rng, kinds);
  if (kind === 'strom') return { ...m, incident: { kind, at, duration: Math.round(rng.range(18, 30)) } };
  if (kind === 'hausmeister') {
    const janitor: CivilianSpawn = { id: JANITOR, pos: { ...round[0] }, waypoints: round };
    return { ...m, civilians: [...(m.civilians ?? []), janitor], incident: { kind, at: 8 } };
  }
  const pos = { ...pickOf(rng, spots) };
  if (kind === 'bote') return { ...m, incident: { kind, at, duration: 80, pos, value: Math.max(500, Math.round((total * 0.12) / 100) * 100) } };
  const targets = [...extra].map((i) => ({ i, k: rng.next() })).sort((a, b) => a.k - b.k).map((x) => x.i.id);
  return { ...m, incident: { kind, at, pos, targets } };
}

/** Runde des Hausmeisters: Stellen aus den Wachrunden, die untereinander erreichbar sind und nicht am Start liegen. */
function janitorRound(m: MissionDefinition, nav: NavGrid, rng: Rng): Vec3[] {
  const all = m.guards.filter((g) => !g.spawnOn).flatMap((g) => g.waypoints).filter((w) => distanceXZ(w, m.playerStart) > START_CLEAR);
  if (!all.length) return [];
  const first = pickOf(rng, all);
  const near = all.filter((w) => distanceXZ(w, first) > 3 && Math.abs(w.y - first.y) < 1 && nav.connected(first, w));
  const out = [first];
  for (let i = 0; i < 3 && near.length; i++) {
    const w = near.splice(Math.floor(rng.next() * near.length), 1)[0];
    if (out.every((o) => distanceXZ(o, w) > 2)) out.push(w);
  }
  return out.map((w) => ({ ...w }));
}
