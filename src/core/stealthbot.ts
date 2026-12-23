import { distanceXZ, normalize, sub, vec3, type Vec3 } from './math';
import type { HeistEvent, HeistSession, LineOfSightFn, PlayerFrameInput } from './heist';
import type { CrewCommand } from './crew';
import type { Block } from './mission';

/**
 * Testwerkzeug (nur für Tests): ein „Bot“ läuft geduckt eine Route aus Wegpunkten ab, wartet an Haltepunkten
 * und hält F an Interaktionen. Misst, ob er unentdeckt bleibt. Keine Wegfindung – die Route gibt der Test vor.
 */
export type BotStep =
  | { kind: 'move'; to: Vec3; stance?: PlayerFrameInput['stance'] }
  | { kind: 'wait'; seconds: number; look?: Vec3; stance?: PlayerFrameInput['stance'] }
  /** F halten (Blick auf `at`) bis `until` erfüllt ist oder `max` Sekunden vergangen sind. */
  | { kind: 'interact'; at: Vec3; max: number; until: (s: HeistSession) => boolean; stance?: PlayerFrameInput['stance'] }
  /** Minispiel (Dietrich/Hack) lösen. */
  | { kind: 'minigame'; at: Vec3; stance?: PlayerFrameInput['stance'] }
  /** Wache von hinten anschleichen und überwältigen (max Sekunden). */
  | { kind: 'takedown'; guardId: string; max?: number; stance?: PlayerFrameInput['stance'] }
  /** Pager einer überwältigten Wache beantworten (F halten, bis keiner mehr klingelt). */
  | { kind: 'answerPager'; max?: number; stance?: PlayerFrameInput['stance'] }
  /** Münze in Richtung `at` werfen. */
  | { kind: 'throw'; at: Vec3 }
  /** Befehl an die Komplizin. */
  | { kind: 'crew'; command: CrewCommand }
  /** Getragene Tasche bzw. geschulterten Körper ablegen. */
  | { kind: 'drop' }
  /** Bewusstlose Wache schultern (F halten, Blick auf den Körper). */
  | { kind: 'carry'; guardId: string; max?: number }
  /** Zivilisten anschreien (Q), Blick auf den Zivilisten. */
  | { kind: 'shout'; civilianId: string }
  /** Zum (eingeschüchterten) Zivilisten gehen und fesseln (F halten), höchstens `max` Sekunden. */
  | { kind: 'tie'; civilianId: string; max?: number }
  /** Warten (geduckt, Blick auf `look`), bis `until` erfüllt ist – höchstens `max` Sekunden. */
  | { kind: 'waitUntil'; until: (s: HeistSession) => boolean; max: number; look?: Vec3; stance?: PlayerFrameInput['stance'] };

export interface BotResult {
  session: HeistSession;
  events: HeistEvent[];
  /** Höchster Verdachtswert irgendeiner Wache (0..1). */
  maxSuspicion: number;
  /** Erste Stelle, an der eine Wache alarmiert wurde, sonst null. */
  spottedAt: Vec3 | null;
  time: number;
  /** Letzte Position des Bots. */
  pos: Vec3;
}

const DT = 1 / 60;
const SPEED = { crouch: 1.7, stand: 3.3, sprint: 5.6 } as const;

export function runBot(session: HeistSession, start: Vec3, steps: BotStep[], maxTime = 600): BotResult {
  const events: HeistEvent[] = [];
  let pos = vec3(start.x, 1, start.z);
  let look = vec3(pos.x, 1, pos.z + 1);
  let maxSuspicion = 0;
  let spottedAt: Vec3 | null = null;
  let t = 0;
  const frame = (extra: Partial<PlayerFrameInput> & { stance?: PlayerFrameInput['stance'] } = {}) => {
    const stance = extra.stance ?? 'crouch';
    const p: PlayerFrameInput = {
      pos: vec3(pos.x, stance === 'crouch' ? 0.55 : 1, pos.z), lookDir: normalize(sub(look, pos)),
      moving: false, holdingInteract: false, ...extra, stance,
    };
    events.push(...session.update(DT, p).events);
    t += DT;
    for (const g of session.guards) {
      maxSuspicion = Math.max(maxSuspicion, g.detection);
      if (!spottedAt && g.state === 'alarmed') spottedAt = { ...pos };
    }
  };
  for (const step of steps) {
    if (t > maxTime || session.status === 'failed') break;
    if (step.kind === 'move') {
      const stance = step.stance ?? 'crouch';
      while (distanceXZ(pos, step.to) > 0.05 && t < maxTime) {
        const d = distanceXZ(pos, step.to);
        // Last bremst (Taschen, Körper) – wie die echte Spielersteuerung
        const k = Math.min(1, (SPEED[stance] * session.speedMultiplier() * DT) / d);
        look = vec3(step.to.x, 1, step.to.z);
        pos = vec3(pos.x + (step.to.x - pos.x) * k, 1, pos.z + (step.to.z - pos.z) * k);
        frame({ stance, moving: true });
      }
    } else if (step.kind === 'wait') {
      if (step.look) look = step.look;
      for (let w = 0; w < step.seconds; w += DT) frame({ stance: step.stance });
    } else if (step.kind === 'interact') {
      look = step.at;
      for (let w = 0; w < step.max && !step.until(session); w += DT) frame({ holdingInteract: true, stance: step.stance });
      frame({ stance: step.stance });
    } else if (step.kind === 'takedown') {
      const g = session.guards.find((x) => x.id === step.guardId);
      if (!g) continue;
      for (let w = 0; w < (step.max ?? 30) && g.conscious && t < maxTime; w += DT) {
        const behind = vec3(g.pos.x - g.facing.x * 0.9, 1, g.pos.z - g.facing.z * 0.9);
        look = vec3(g.pos.x, 1.2, g.pos.z);
        // Aufrecht gehen, solange man außer Hörweite der Schritte ist (2,5 m), die letzten Meter geduckt.
        // Dranbleiben, auch während F gehalten wird – die Wache läuft weiter.
        const dist = distanceXZ(pos, g.pos);
        // Mit `stance` (z. B. aufrecht in Verkleidung) durchgehend in dieser Haltung.
        const stance = step.stance ?? (dist > 2.7 ? 'stand' : 'crouch');
        const d = distanceXZ(pos, behind);
        const k = Math.min(1, (SPEED[stance] * DT) / Math.max(d, 1e-6));
        pos = vec3(pos.x + (behind.x - pos.x) * k, 1, pos.z + (behind.z - pos.z) * k);
        frame({ moving: d > 0.05, stance, holdingInteract: dist < 1.8 });
      }
      frame();
    } else if (step.kind === 'crew') {
      frame({ crewCommand: step.command });
    } else if (step.kind === 'shout') {
      const c = session.civilians.find((x) => x.id === step.civilianId);
      if (c) look = vec3(c.pos.x, 1, c.pos.z);
      frame({ shout: true });
    } else if (step.kind === 'tie') {
      const c = session.civilians.find((x) => x.id === step.civilianId);
      for (let w = 0; c && w < (step.max ?? 8) && c.state !== 'tied' && t < maxTime; w += DT) {
        look = vec3(c.pos.x, 0.8, c.pos.z);
        const d = distanceXZ(pos, c.pos);
        const k = d > 1.2 ? Math.min(1, (SPEED.crouch * DT) / d) : 0;
        pos = vec3(pos.x + (c.pos.x - pos.x) * k, 1, pos.z + (c.pos.z - pos.z) * k);
        frame({ moving: k > 0, holdingInteract: d <= 1.6 });
      }
      frame();
    } else if (step.kind === 'carry') {
      const g = session.guards.find((x) => x.id === step.guardId);
      if (!g) continue;
      look = vec3(g.pos.x, 0.3, g.pos.z);
      for (let w = 0; w < (step.max ?? 3) && session.carriedBody !== g.id && t < maxTime; w += DT) frame({ holdingInteract: true });
      frame();
    } else if (step.kind === 'drop') {
      frame({ dropBag: true });
    } else if (step.kind === 'waitUntil') {
      if (step.look) look = step.look;
      for (let w = 0; w < step.max && !step.until(session); w += DT) frame({ stance: step.stance });
    } else if (step.kind === 'throw') {
      look = step.at;
      frame({ throwItem: true });
    } else if (step.kind === 'answerPager') {
      // Pager klingelt kurz nach dem Takedown: warten, dann bei der Wache F halten, bis beantwortet
      for (let w = 0; w < 3 && !session.pager; w += DT) frame({ stance: step.stance });
      for (let w = 0; w < (step.max ?? 8) && session.pager && !session.pager.answered; w += DT) {
        const g = session.guards.find((x) => x.id === session.pager!.guardId)!;
        look = vec3(g.pos.x, 0.4, g.pos.z);
        frame({ holdingInteract: true, stance: step.stance });
      }
      frame({ stance: step.stance });
    } else {
      look = step.at;
      for (let w = 0; w < 1 && !session.minigame; w += DT) frame({ holdingInteract: true, stance: step.stance });
      let prev = false;
      for (let w = 0; w < 20 && session.minigame; w += DT) {
        const g = session.minigame;
        const press: boolean = Math.abs(g.indicator - (g.window[0] + g.window[1]) / 2) < 0.03 && !prev;
        prev = press;
        frame({ actionPressed: press, stance: step.stance });
      }
    }
  }
  return { session, events, maxSuspicion, spottedAt, time: t, pos };
}

/** Hilfs-Sichtlinie für Tests: Achsen-Quader-Wände (aus `mission.blocks`) blockieren, Rest ist frei. */
/**
 * Sichtlinie nach dem echten Zustand der Session: Blöcke ohne Id sperren immer, Türen erst ab dem Öffnen nicht mehr,
 * erscheinende Blöcke (spawnOn) erst ab dem Erscheinen. `session` wird erst beim Aufruf gelesen (nach dem Konstruktor).
 */
export function liveLineOfSight(blocks: readonly Block[], session: () => HeistSession | undefined): LineOfSightFn {
  // Mit mehreren Stockwerken verdecken auch die Geschossdecken
  const storeys = blocks.some((b) => b.stair);
  const solid = blocks.filter((b) => storeys || b.kind !== 'floor');
  const fixed = boxLineOfSight(solid.filter((b) => !b.id));
  const dynamic = solid.filter((b) => b.id).map((b) => ({ id: b.id!, los: boxLineOfSight([b]), spawns: !!b.spawnOn }));
  return (a, b) => {
    if (!fixed(a, b)) return false;
    const s = session();
    for (const d of dynamic) {
      const blocking = s ? s.nav.blocks(d.id) : !d.spawns;
      if (blocking && !d.los(a, b)) return false;
    }
    return true;
  };
}

export function boxLineOfSight(boxes: { pos: Vec3; size: Vec3 }[]): LineOfSightFn {
  return (a, b) => {
    for (const bx of boxes) {
      const min = sub(bx.pos, vec3(bx.size.x / 2, bx.size.y / 2, bx.size.z / 2));
      const max = vec3(bx.pos.x + bx.size.x / 2, bx.pos.y + bx.size.y / 2, bx.pos.z + bx.size.z / 2);
      let t0 = 0;
      let t1 = 1;
      let hit = true;
      for (const ax of ['x', 'y', 'z'] as const) {
        const d = b[ax] - a[ax];
        if (Math.abs(d) < 1e-9) {
          if (a[ax] < min[ax] || a[ax] > max[ax]) { hit = false; break; }
        } else {
          let ta = (min[ax] - a[ax]) / d;
          let tb = (max[ax] - a[ax]) / d;
          if (ta > tb) [ta, tb] = [tb, ta];
          t0 = Math.max(t0, ta);
          t1 = Math.min(t1, tb);
          if (t0 > t1) { hit = false; break; }
        }
      }
      if (hit && t0 > 1e-4 && t0 < 1 - 1e-4) return false;
    }
    return true;
  };
}
