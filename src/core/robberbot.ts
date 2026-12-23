import { HeistSession, type PlayerFrameInput } from './heist';
import { distance, distanceXZ, normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';
import { liveLineOfSight } from './stealthbot';
import { heistById } from './campaign';
import { FREE_HANDS } from './heist';

/**
 * Testwerkzeug (nur für Tests): spielt eine Karte von der Anfahrt bis zur Flucht durch, so wie ein forscher Spieler: hineinlaufen, Leute
 * anschreien, schießen, wenn jemand schießt, alles einpacken, in Gängen zum Wagen tragen, abfahren.
 */
const DT = 1 / 60;
const SPEED = { stand: 3.3, sprint: 5.6, crouch: 1.7 } as const;

export interface Report { status: string; seconds: number; loot: number; alarmAt: number | null; hurt: number; missing: string[]; stuck: string | null; bodies: number }

export function rob(m: MissionDefinition, seed: number): Report {
  const cls = heistById(m.id)?.cls;
  const tools = cls === 'schnell' ? ['zipties', 'jammer'] : [...(m.loadout ?? []), 'zipties', 'jammer'];
  let s: HeistSession;
  const los = liveLineOfSight(m.blocks, () => s);
  s = new HeistSession(m, los, undefined, { seed, loadout: tools, zipties: 4 });
  const start = vec3(m.playerStart.x, 0, m.playerStart.z);
  let feet = { ...start };
  let look = vec3(0, 0, 1);
  let t = 0;
  let hurt = 0;
  let alarmAt: number | null = null;
  let stuck: string | null = null;
  let pressed = false;
  let trigger = false;
  const LIMIT = 900;
  const eye = () => vec3(feet.x, feet.y + 1.6, feet.z);

  const frame = (extra: Partial<PlayerFrameInput> = {}, at?: Vec3) => {
    if (at) look = normalize(sub(at, vec3(feet.x, feet.y + 1, feet.z)));
    let input: PlayerFrameInput = { pos: vec3(feet.x, feet.y + 1, feet.z), eyePos: eye(), lookDir: look, stance: 'stand', moving: false, holdingInteract: false, ...extra };
    // Gegenwehr: auf sichtbare Schützen feuern
    if (s.status === 'loud' && !extra.holdingInteract) {
      const foe = [...s.police.aliveUnits(), ...s.guards.filter((g) => g.conscious && g.state === 'alarmed')]
        .filter((u) => distanceXZ(u.pos, feet) < 22 && los(eye(), vec3(u.pos.x, u.pos.y + 1.3, u.pos.z)))
        .sort((a, b) => distanceXZ(a.pos, feet) - distanceXZ(b.pos, feet))[0];
      if (foe) input = { ...input, lookDir: normalize(sub(vec3(foe.pos.x, foe.pos.y + 1.25, foe.pos.z), eye())), firing: (trigger = !trigger), reload: s.player.ammo === 0 };
    }
    s.update(DT, input);
    t += DT;
    if (s.status === 'loud') alarmAt ??= t;
    hurt += s.player.maxHealth - s.player.health;
    s.player.health = s.player.maxHealth; // zählt den Schaden, statt zu sterben: es geht um die Durchführbarkeit
  };

  const people = () => s.civilians.find((c) => c.alive && !c.gone && (c.state === 'idle' || c.state === 'toAlarm') && distance(c.pos, feet) < 7 && los(eye(), c.eye()));

  const walk = (to: Vec3): boolean => {
    const path = s.nav.findPath(feet, to);
    if (!path) return false;
    for (const p of path) {
      while (distanceXZ(feet, p) > 0.06 && t < LIMIT && s.status !== 'failed') {
        const who = people();
        if (who && !s.carried) { frame({ shout: true }, vec3(who.pos.x, who.pos.y + 1, who.pos.z)); continue; }
        const stance = s.carried ? 'stand' : 'sprint';
        const d = distanceXZ(feet, p);
        const k = Math.min(1, (SPEED[stance] * s.speedMultiplier() * DT) / d);
        const next = vec3(feet.x + (p.x - feet.x) * k, feet.y, feet.z + (p.z - feet.z) * k);
        next.y = s.nav.groundY(next);
        feet = next;
        frame({ moving: true, stance }, vec3(p.x, feet.y + 1, p.z));
      }
    }
    return true;
  };

  /** Standplatz, von dem aus man das Objekt wirklich benutzen kann. */
  const spotFor = (p: Vec3, r: number): Vec3 | null => {
    const y = (m.storeys ?? [0]).filter((f) => f <= p.y + 0.1).sort((a, b) => b - a)[0];
    const spots = [0.7, 1, 1.3, 0.4].flatMap((d) => Array.from({ length: 12 }, (_, i) => vec3(p.x + Math.sin((i * Math.PI) / 6) * d, y, p.z + Math.cos((i * Math.PI) / 6) * d)));
    return spots.filter((q) => distance(vec3(q.x, y + 1, q.z), p) < r - 0.05 && s.nav.isWalkable(q))
      .sort((a, b) => distanceXZ(a, feet) - distanceXZ(b, feet)).slice(0, 3).find((q) => s.nav.findPath(feet, q)) ?? null;
  };

  const use = (id: string, p: Vec3, r: number, hold: number, done: () => boolean): boolean => {
    const at = spotFor(p, r);
    if (!at || !walk(at)) return false;
    for (let w = 0; w < hold * 1.6 + 3 && !done() && t < LIMIT; w += DT) {
      if (s.minigame) {
        const g = s.minigame;
        const press = Math.abs(g.indicator - (g.window[0] + g.window[1]) / 2) < 0.03 && !pressed;
        pressed = press;
        frame({ actionPressed: press }, p);
        w -= DT;
      } else frame({ holdingInteract: true }, p);
    }
    frame({}, p);
    stuck = done() ? null : id;
    return done();
  };

  const tried = new Map<string, number>();
  const has = (i: { requires?: string | string[] }) => [i.requires ?? []].flat().every((n) => s.inventory.has(n) || n === FREE_HANDS);
  while (t < LIMIT && s.status !== 'failed' && s.status !== 'escaped') {
    if (s.carried) {
      // Zum Wagen; dort wird sie von selbst eingeladen
      if (!walk(s.nav.isWalkable(m.extraction.pos) ? vec3(m.extraction.pos.x, 0, m.extraction.pos.z) : start)) { stuck = 'Weg zum Wagen'; break; }
      for (let w = 0; w < 1 && s.carried; w += DT) frame();
      if (s.carried) { stuck = 'Tasche wird nicht eingeladen'; break; }
      continue;
    }
    const bag = [...s.bags].sort((a, b) => distanceXZ(a.pos, feet) - distanceXZ(b.pos, feet)).find((b) => (tried.get(b.id) ?? 0) < 3 && spotFor(b.pos, 2));
    if (bag) {
      tried.set(bag.id, (tried.get(bag.id) ?? 0) + 1);
      use(bag.id, bag.pos, 2, 1, () => !!s.carried);
      continue;
    }
    const next = s.interactables
      .filter((i) => i.enabled && has(i) && (tried.get(i.id) ?? 0) < 3)
      .sort((a, b) => distanceXZ(a.pos, feet) - distanceXZ(b.pos, feet)).find((i) => spotFor(i.pos, i.radius));
    if (next) {
      tried.set(next.id, (tried.get(next.id) ?? 0) + 1);
      const before = s.bags.length;
      use(next.id, next.pos, next.radius, next.holdTime, () => !s.interactables.find((i) => i.id === next.id)?.enabled || !!s.carried || s.bags.length > before);
      continue;
    }
    // Bohrer, Zeitschloss: warten und in Deckung bleiben
    if (s.drills.length > 0 || s.timelocks.length > 0) {
      for (const d of s.drills) if (d.jammed) use(`drillfix:${d.id}`, d.pos, 2.4, 3, () => !d.jammed);
      for (let w = 0; w < 5 && s.drills.length + s.timelocks.length > 0; w += DT) frame();
      continue;
    }
    break;
  }
  const open = m.objectives.filter((o) => !s.completed.has(o.id)).map((o) => o.id);
  // Abfahrt: Wagen starten (nur nach Alarm nötig), abwarten, einsteigen
  const car = vec3(m.extraction.pos.x, 1, m.extraction.pos.z);
  for (let tries = 0; tries < 3 && s.status !== 'escaped' && s.status !== 'failed'; tries++) {
    use('Abfahrt', car, 2, 3, () => (s.status as string) === 'escaped' || (s.getawayRemaining ?? 0) > 0);
    while ((s.getawayRemaining ?? 0) > 0 && t < LIMIT) frame();
  }
  return { status: s.status, seconds: Math.round(t), loot: s.securedLoot, alarmAt: alarmAt === null ? null : Math.round(alarmAt), hurt: Math.round(hurt), missing: open, stuck, bodies: s.guards.filter((g) => !g.conscious).length };
}

