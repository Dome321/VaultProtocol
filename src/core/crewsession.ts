import type { SecurityCamera } from './camera';
import { Companion, CREW_DISTRACT_RADIUS, type CrewZone } from './crew';
import type { Guard } from './guard';
import type { HeistEvent, HeistStatus, LootBag, PlayerFrameInput } from './heist';
import { distance, distanceXZ, vec3, type Rng, type Vec3 } from './math';
import type { NoiseEvent } from './perception';
import type { PoliceDirector } from './police';

/** Komplizin unter Beschuss: Reichweite der Polizei, Schaden pro Treffer. */
const CREW_FIRE_RANGE = 20;
const CREW_HIT_DAMAGE = 15;
/** Kamera-Störung: Reichweite (m) und Dauer (s). */
export const CREW_JAM_RANGE = 15;
export const CREW_JAM_SECONDS = 20;
/** Mara läuft nur aufrecht, wenn keine wache Wache näher als das ist (m). */
const CREW_RUN_SAFE_DIST = 18;

/** Was die Komplizin von der Heist-Session braucht. */
export interface CrewHost {
  status(): HeistStatus;
  readonly guards: Guard[];
  readonly cameras: SecurityCamera[];
  readonly bags: LootBag[];
  readonly police: PoliceDirector;
  readonly rng: Rng;
  zones(): CrewZone[];
  lineOfSight(a: Vec3, b: Vec3): boolean;
  lightAt(p: Vec3): number;
  emit(e: HeistEvent): void;
  log(text: string): void;
  secure(bag: LootBag): void;
  /** Komplizin wurde entdeckt: Zähler erhöhen und Alarm auslösen. */
  spotted(by: string, reason: string): void;
}

/** Steuert die KI-Komplizin innerhalb einer Heist-Session (Befehle, Sichtbarkeit, Beschuss, Kamera-Störung). */
export class CrewDriver {
  /** Einmal pro Einsatz: Kamera stören. */
  jamUsed = false;
  /** Von der Komplizin gesicherter Beutewert. */
  loot = 0;
  private fireTimer = 0;

  constructor(readonly companion: Companion<LootBag>, private readonly host: CrewHost) {}

  /** Befehle ausführen, bewegen, Taschen aufnehmen/abliefern, Ablenkungsgeräusch. */
  update(dt: number, player: PlayerFrameInput, noises: NoiseEvent[]): void {
    const crew = this.companion;
    const h = this.host;
    // Aufrecht aufholen nur in der Lautphase oder wenn keine wache Wache in der Nähe ist
    const safeToRun = h.status() === 'loud' || !h.guards.some((g) => g.conscious && distanceXZ(g.pos, crew.pos) < CREW_RUN_SAFE_DIST);
    const ctx = { playerPos: player.pos, bags: h.bags, zones: h.zones(), safeToRun };
    const results = player.crewCommand ? crew.command(player.crewCommand, ctx) : [];
    if (player.crewCommand) h.emit({ type: 'crewCommand', command: player.crewCommand });
    results.push(...crew.update(dt, ctx));
    for (const r of results) {
      if (r.type === 'pickedUp') {
        h.bags.splice(h.bags.indexOf(r.bag), 1);
        h.emit({ type: 'crewPickedUp', bagId: r.bag.id });
      } else if (r.type === 'delivered') {
        h.secure(r.bag);
        this.loot += r.bag.value;
        h.emit({ type: 'crewDelivered', bagId: r.bag.id });
      } else if (r.type === 'noBag') {
        h.emit({ type: 'crewNoBag' });
      } else if (r.type === 'noise') {
        noises.push({ pos: r.at, radius: CREW_DISTRACT_RADIUS, source: 'throw' });
      } else if (r.type === 'jam') {
        this.jam();
      } else if (r.type === 'unreachable') {
        h.emit({ type: 'crewUnreachable' });
      }
    }
  }

  /** Stört die nächste aktive Kamera in Sichtweite (einmal pro Einsatz). */
  private jam(): void {
    const crew = this.companion;
    const h = this.host;
    if (this.jamUsed) return h.emit({ type: 'crewJamFailed', reason: 'used' });
    const eye = vec3(crew.pos.x, crew.pos.y + 1, crew.pos.z);
    const cam = h.cameras
      .filter((c) => c.state === 'active' && distance(eye, c.pos) <= CREW_JAM_RANGE)
      .sort((a, b) => distance(eye, a.pos) - distance(eye, b.pos))
      .find((c) => h.lineOfSight(eye, c.pos));
    if (!cam) return h.emit({ type: 'crewJamFailed', reason: 'noCamera' });
    cam.jam(CREW_JAM_SECONDS);
    this.jamUsed = true;
    h.emit({ type: 'crewJammed', cameraId: cam.id, seconds: CREW_JAM_SECONDS });
    h.log(`${crew.name} stört ${cam.id} für ${CREW_JAM_SECONDS} s`);
  }

  /** Wachen können die Komplizin entdecken (nur beim Schleichen). */
  updateExposure(dt: number): void {
    const crew = this.companion;
    const h = this.host;
    if (h.status() !== 'stealth') return;
    const target = vec3(crew.pos.x, crew.pos.y + (crew.upright ? 1.1 : 0.55), crew.pos.z);
    const by = crew.updateExposure(
      dt,
      h.lightAt(target),
      h.guards
        .filter((g) => g.conscious && g.state !== 'alarmed')
        .map((g) => ({ id: g.id, eye: g.eyePos(), facing: g.facing, hasLineOfSight: () => h.lineOfSight(g.eyePos(), target), vision: g.cfg.vision })),
    );
    if (by) {
      h.emit({ type: 'crewSpotted', by });
      h.spotted(by, `${crew.name} wurde von ${by} entdeckt`);
    }
  }

  /**
   * Lautphase: Polizisten mit Sichtlinie schießen auch auf die Komplizin (einmal pro Sekunde,
   * in Bewegung häufiger getroffen). Bei 0 Gesundheit geht sie zu Boden – F halten bei ihr belebt sie wieder.
   */
  updateUnderFire(dt: number): void {
    const crew = this.companion;
    const h = this.host;
    if (crew.down || h.status() !== 'loud') return;
    this.fireTimer -= dt;
    if (this.fireTimer > 0) return;
    this.fireTimer = 1;
    const target = vec3(crew.pos.x, crew.pos.y + 0.8, crew.pos.z);
    for (const u of h.police.aliveUnits()) {
      if (distanceXZ(u.pos, crew.pos) > CREW_FIRE_RANGE) continue;
      if (!h.lineOfSight(vec3(u.pos.x, u.pos.y + 1.6, u.pos.z), target)) continue;
      if (h.rng.next() >= (crew.moving ? 0.25 : 0.12)) continue;
      const r = crew.hit(CREW_HIT_DAMAGE);
      h.emit({ type: 'crewHit', by: u.id, health: crew.health });
      if (r.dropped) h.bags.push(r.dropped);
      if (r.downed) {
        h.emit({ type: 'crewDowned' });
        h.log(`${crew.name} ist getroffen und am Boden – F halten bei ihr`);
        break;
      }
    }
  }
}
