import type { HeistSession } from './heist';
import { distanceXZ, vec3, type Vec3 } from './math';
import { NavGrid, type Footprint } from './navgrid';
import type { Block, MissionInteractable } from './mission';

/**
 * Wegweiser: sagt neuen Spielern den nächsten sinnvollen Schritt und den Weg dorthin. Liest nur, ändert nichts an der Partie
 * (jeder Rechner darf ihn im Koop für sich berechnen).
 */
export interface GuideStep {
  /** Objekt, das benutzt werden soll. */
  id?: string;
  text: string;
  /** Taste, die am Ziel hilft. */
  key?: string;
  /** Was dort zu tun ist („halten“, „drücken“). */
  how?: string;
  /** Zielpunkt der Markierung. */
  at?: Vec3;
  /** Weg dorthin (Wegpunkte am Boden), leer wenn man dort ist. */
  path: Vec3[];
}

const ITEM_VERB: Record<string, string> = { badge: 'Dienstausweis einer Wache besorgen', fingerprint: 'Fingerabdruck einer Wache besorgen' };

/** Rechenzeit für dieses Bild verbraucht. */
const LATER = Symbol('später');
/** Felder je Bild (etwa 1 ms). */
const SLICE = 1500;

export class Guide {
  /** Karte mit allen Türen offen: zeigt, welche verschlossene Tür als erste im Weg ist. */
  private readonly open: NavGrid;
  /** Alles, was man aufmachen kann, auch Rollgitter, die erst bei Alarm herunterfahren. */
  private readonly doors: Block[];
  /** Aufgeschwenkte Türblätter, um die der Weg herumführen soll (liefert die Darstellung). */
  leaves: () => readonly Footprint[] = () => [];

  constructor(private readonly s: HeistSession) {
    const m = s.mission;
    this.doors = m.blocks.filter((b) => b.id && b.kind !== 'floor' && (!b.spawnOn || b.spawnOn === 'alarm') && m.interactables.some((i) => i.effect.open === b.id));
    this.open = new NavGrid(m.blocks.filter((b) => !this.doors.includes(b) && !b.spawnOn), undefined, m.storeys, m.stairs);
  }

  next(from: Vec3): GuideStep | null {
    const s = this.s;
    if (s.status === 'escaped' || s.status === 'failed' || !s.player.alive) return null;
    const feet = vec3(from.x, s.nav.groundY(from), from.z);
    const car = s.mission.extraction.pos;
    if (s.minigame) return { text: 'Triff das farbige Feld', key: 'F', how: 'drücken', path: [] };
    if (s.pager && !s.pager.answered) {
      const g = s.guards.find((x) => x.id === s.pager!.guardId);
      if (g) return this.to(feet, g.pos, { text: 'Funkgerät der Wache beantworten', key: 'F', how: 'halten' });
    }
    if (s.carried) return this.to(feet, car, { text: 'Beute zum Fluchtwagen bringen' });
    const jammed = s.drills.find((d) => d.jammed);
    if (jammed) return this.to(feet, jammed.pos, { text: 'Bohrer klemmt, reparieren', key: 'F', how: 'halten' });
    const near = (a: Vec3, b: Vec3) => distanceXZ(a, feet) - distanceXZ(b, feet);
    if (!s.requiredDone()) {
      const bag = [...s.bags].filter((b) => distanceXZ(b.pos, car) > s.mission.extraction.radius).sort((a, b) => near(a.pos, b.pos))[0];
      if (bag) return this.to(feet, bag.pos, { text: 'Beute aufheben', key: 'F', how: 'halten' });
      const goal = s.mission.objectives.find((o) => !o.optional && !s.completed.has(o.id));
      const wanted = this.items().filter((i) => i.effect.completes === goal?.id || i.effect.spawnLoot?.some((l) => l.objective === goal?.id));
      const live = wanted.filter((i) => this.enabled(i.id)).sort((a, b) => near(this.posOf(a), this.posOf(b)));
      for (const w of live) {
        const step = this.resolve(feet, w, new Set());
        if (step) return step;
      }
      const wait = s.timelocks[0] ?? s.drills.find((d) => !d.done);
      if (wait) return { text: 'remaining' in wait ? `${wait.label ?? 'Zeitschloss'} läuft noch ${Math.ceil(wait.remaining)} s` : 'Bohrer arbeitet, bleib in der Nähe', path: [] };
      return goal ? { text: goal.label, path: [] } : null;
    }
    if (s.status === 'loud' && s.getawayRemaining === null) return this.to(feet, car, { text: 'Fluchtwagen starten', key: 'F', how: 'halten' });
    if (!s.getawayReady) return { text: `Durchhalten, Wagen startet in ${Math.ceil(s.getawayRemaining ?? 0)} s`, path: [] };
    return this.to(feet, car, { text: 'Abhauen', key: 'F', how: 'halten' });
  }

  /** Laufende Berechnung von `tick`: Standort bleibt fest, fertige Wege werden behalten. */
  private job: { feet: Vec3; routes: { grid: string; to: Vec3; path: Vec3[] | null }[]; search: ReturnType<NavGrid['pathSearch']>; pending: { grid: string; to: Vec3 } | null } | null = null;
  private sliced = false;
  private asked = 0;

  /** Wie `next`, aber über mehrere Bilder verteilt (je Aufruf nur ein Stück Wegsuche). undefined = noch nicht fertig. */
  tick(from: Vec3): GuideStep | null | undefined {
    this.job ??= { feet: { ...from }, routes: [], search: () => null, pending: null };
    this.asked = 0;
    this.sliced = true;
    try {
      const step = this.next(this.job.feet);
      this.job = null;
      return step;
    } catch (e) {
      if (e !== LATER) throw e;
      return undefined;
    } finally {
      this.sliced = false;
    }
  }

  private route(grid: 'nav' | 'open', from: Vec3, to: Vec3): Vec3[] | null {
    const map = grid === 'nav' ? this.s.nav : this.open;
    const job = this.job;
    if (!this.sliced || !job) {
      const run = map.pathSearch(from, to, this.leaves());
      let path = run(Infinity);
      while (path === undefined) path = run(Infinity);
      return path;
    }
    // Jeder Aufruf fragt dieselben Wege in derselben Reihenfolge ab. Ziele dürfen sich dabei etwas bewegen (Wachen);
    // ändert sich mehr, beginnt die Berechnung von vorn.
    const same = (r: { grid: string; to: Vec3 }) => r.grid === grid && distanceXZ(r.to, to) < 4 && Math.abs(r.to.y - to.y) < 1;
    const known = job.routes[this.asked++];
    if (known) {
      if (same(known)) return known.path;
      this.job = null;
      throw LATER;
    }
    if (job.pending && !same(job.pending)) {
      this.job = null;
      throw LATER;
    }
    if (!job.pending) {
      job.pending = { grid, to: { ...to } };
      job.search = map.pathSearch(from, to, this.leaves());
    }
    const path = job.search(SLICE);
    if (path !== undefined) {
      job.routes.push({ ...job.pending, path });
      job.pending = null;
    }
    throw LATER;
  }

  private items(): readonly MissionInteractable[] {
    return this.s.mission.interactables;
  }

  private enabled(id: string): boolean {
    return !!this.s.interactables.find((i) => i.id === id)?.enabled;
  }

  /** Fundorte wechseln je Partie: die Position der Partie zählt, nicht die der Karte. */
  private posOf(i: MissionInteractable): Vec3 {
    return this.s.interactables.find((x) => x.id === i.id)?.pos ?? i.pos;
  }

  /** Rückwärts vom Ziel: fehlt ein Gegenstand oder ist eine Tür zu, kommt zuerst dieser Schritt. */
  private resolve(feet: Vec3, it: MissionInteractable, seen: Set<string>): GuideStep | null {
    if (seen.has(it.id) || seen.size > 80) return null;
    seen.add(it.id);
    const s = this.s;
    const pos = this.posOf(it);
    const needs = [it.requires ?? []].flat();
    if (it.effect.drill) needs.push('drill');
    for (const n of needs) {
      if (n === 'freeHands' || s.inventory.has(n)) continue;
      const giver = this.items().filter((i) => i.effect.give === n && this.enabled(i.id)).sort((a, b) => distanceXZ(this.posOf(a), feet) - distanceXZ(this.posOf(b), feet));
      for (const g of giver) {
        const step = this.resolve(feet, g, seen);
        if (step) return step;
      }
      const guard = s.guards.find((g) => {
        const spawn = s.mission.guards.find((x) => x.id === g.id);
        return spawn?.badge === n || spawn?.fingerprint === n;
      });
      // Alarmierte Wachen lassen sich nicht mehr von hinten überwältigen
      if (guard && guard.state === 'alarmed' && guard.surrendered <= 0) {
        // Drohen klappt nur einmal und nur, solange der Funkspruch noch nicht raus ist
        if (guard.canIntimidate) return this.to(feet, guard.pos, { text: 'Wache mit der Waffe bedrohen, sie hat den Schlüssel dabei', key: 'Q', how: 'drücken' });
        return this.to(feet, guard.pos, { text: 'Wache ausschalten und durchsuchen, sie hat den Schlüssel dabei' });
      }
      if (guard) return this.to(feet, guard.pos, { text: guard.conscious ? 'Wache von hinten überwältigen, sie hat den Schlüssel dabei' : ITEM_VERB[n] ?? 'Wache durchsuchen', key: 'F', how: 'halten' });
      return null;
    }
    const door = this.blockedDoor(feet, pos, it.effect.open);
    if (door) return this.unlock(feet, door, seen);
    // Zweiter Schlüssel eines Doppelschlosses: gehend reicht die Zeit nicht
    const turning = it.effect.dualKey && s.dualKeys.has(it.effect.dualKey.group);
    return this.walk(feet, pos, { id: it.id, text: turning ? `Schnell rennen: ${it.label}` : it.label, key: 'F', how: it.holdTime > 0 ? 'halten' : 'drücken' });
  }

  /** Nächster Schritt, um diese Tür aufzubekommen. */
  private unlock(feet: Vec3, door: string, seen: Set<string>): GuideStep | null {
    const opener = this.items().filter((i) => i.effect.open === door && this.enabled(i.id)).sort((a, b) => distanceXZ(this.posOf(a), feet) - distanceXZ(this.posOf(b), feet));
    for (const o of opener) {
      const step = this.resolve(feet, o, seen);
      if (step) return step;
    }
    return null;
  }

  /** Erste noch geschlossene Tür auf dem Weg, null = Weg ist frei. */
  private blockedDoor(feet: Vec3, to: Vec3, own?: string): string | null {
    // Die Tür, die man gerade aufmachen will, steht nicht im Weg
    const shut = this.doors.filter((d) => d.id !== own && this.s.nav.blocks(d.id!));
    if (!shut.length || this.s.nav.connected(feet, this.floor(to))) return null;
    let at = feet;
    for (const p of this.route('open', feet, this.floor(to)) ?? []) {
      const n = Math.max(1, Math.ceil(distanceXZ(at, p) / 0.2));
      for (let i = 1; i <= n; i++) {
        const x = at.x + ((p.x - at.x) * i) / n;
        const z = at.z + ((p.z - at.z) * i) / n;
        const y = at.y + ((p.y - at.y) * i) / n + 1;
        const hit = shut.find((d) => Math.abs(x - d.pos.x) < d.size.x / 2 + 0.1 && Math.abs(z - d.pos.z) < d.size.z / 2 + 0.1 && Math.abs(y - d.pos.y) < d.size.y / 2 + 0.4);
        if (hit) return hit.id!;
      }
      at = p;
    }
    return null;
  }

  private floor(p: Vec3): Vec3 {
    const y = (this.s.mission.storeys ?? [0]).filter((f) => f <= p.y + 0.1).sort((a, b) => b - a)[0] ?? 0;
    return vec3(p.x, y, p.z);
  }

  /** Schritt an einem festen Ort; ist der Weg versperrt, kommt erst die Tür dran. */
  private to(feet: Vec3, at: Vec3, step: Omit<GuideStep, 'path' | 'at'>): GuideStep {
    const door = this.blockedDoor(feet, at);
    return (door && this.unlock(feet, door, new Set())) || this.walk(feet, at, step);
  }

  private walk(feet: Vec3, at: Vec3, step: Omit<GuideStep, 'path' | 'at'>): GuideStep {
    const path = distanceXZ(feet, at) < 1.6 && Math.abs(this.floor(at).y - feet.y) < 1.5 ? [] : this.route(this.s.nav.connected(feet, this.floor(at)) ? 'nav' : 'open', feet, this.floor(at)) ?? [];
    // Hinter Kisten und Theken endet der Weg am letzten freien Feld: noch den Schritt bis an die Kante, sonst reicht der Arm nicht
    const end = path.at(-1);
    const gap = end ? distanceXZ(end, at) : 0;
    if (end && gap > 1.6) path.push(vec3(end.x + ((at.x - end.x) / gap) * 0.4, end.y, end.z + ((at.z - end.z) / gap) * 0.4));
    return { ...step, at: { ...at }, path };
  }
}
