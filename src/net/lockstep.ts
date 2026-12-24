import type { AdminMissionCommand } from '../core/admin';
import type { HeistSession, PlayerFrameInput } from '../core/heist';
import type { Vec3 } from '../core/math';
import type { HqId, HqLayout, VehicleId } from '../core/headquarters';
import type { KoopContribution } from '../core/koopcampaign';
import type { PlanBoard, PlanOp } from '../core/planboard';
import { exact, packRow, unpackRow } from './history';

/**
 * Koop-Lockstep (docs/koop_bauplan.md, K3): Jeder Client rechnet die ganze `HeistSession`.
 * Ein Tick läuft erst, wenn die Eingaben aller Spieler für diesen Tick da sind. Eigene Eingaben werden
 * `inputDelay` Ticks im Voraus geschickt, damit das LAN-Netz nicht bremst.
 * Rein logisch – keine Sockets, kein DOM; Transport liefert `client.ts` bzw. `server/relay.ts`.
 */

export const LOCKSTEP_DT = 1 / 60;
/** Standard-Eingabeverzögerung (3 Ticks = 50 ms). */
export const DEFAULT_INPUT_DELAY = 3;
/** Mehr als das macht Schüsse und Türen spürbar träge; langsamere Leitungen ruckeln dann lieber etwas. */
const MAX_INPUT_DELAY = 14;
/** Verzögerung passend zur langsamsten Leitung (hin und zurück in ms), mit Reserve für Schwankungen. */
export const inputDelayFor = (rtt: number): number =>
  rtt > 0 ? Math.min(MAX_INPUT_DELAY, Math.max(DEFAULT_INPUT_DELAY, Math.ceil((rtt + 25) / (1000 * LOCKSTEP_DT)))) : DEFAULT_INPUT_DELAY;
/** Alle so viele Ticks eine Prüfsumme melden. */
export const CHECKSUM_EVERY = 60;
/** So viele Ticks darf das Senden dem Rechnen höchstens vorauslaufen (danach wartet man auf die anderen). */
export const MAX_AHEAD = 20;
/**
 * Fehlt die Eingabe eines Spielers so lange nach der ersten Eingabe eines Ticks (ms), setzt der Server seine
 * letzte Eingabe im Stillstand ein – ein Nachzügler (Alt+Tab, Ruckler) friert so nicht die ganze Crew ein.
 */
export const FILL_AFTER_MS = 150;

/** So viele Ticks darf eine Eingabe höchstens in der Zukunft liegen (10 s), alles darüber ist Unsinn. */
export const MAX_FUTURE = 600;

/** Länger als 60 Minuten wird kein Verlauf aufgehoben (bis dahin höchstens rund 50 MB). */
export const MAX_HISTORY = 60 * 60 * 60;
const HISTORY_CHUNK = 1200;

const STANCES = ['stand', 'crouch', 'sprint'];
const CREW_COMMANDS = ['follow', 'hold', 'carry', 'distract', 'jamCamera'];
const FLAGS = ['dropBag', 'actionPressed', 'firing', 'reload', 'aiming', 'shout', 'throwItem', 'jammer'] as const;

const cleanVec = (v: unknown): Vec3 | null => {
  const { x, y, z } = (v ?? {}) as Partial<Vec3>;
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 10_000;
  return ok(x) && ok(y) && ok(z) ? { x, y, z } : null;
};

/** Eingabe eines fremden Rechners: nur bekannte Felder mit brauchbaren Werten. null = verwerfen, sonst rechnen alle mit Unsinn weiter. */
export function cleanInput(raw: unknown): PlayerFrameInput | null {
  if (typeof raw !== 'object' || !raw) return null;
  const x = raw as Partial<PlayerFrameInput>;
  const pos = cleanVec(x.pos);
  const lookDir = cleanVec(x.lookDir);
  if (!pos || !lookDir || !STANCES.includes(x.stance as string)) return null;
  const out: PlayerFrameInput = { pos, lookDir, stance: x.stance!, moving: x.moving === true, holdingInteract: x.holdingInteract === true };
  for (const f of FLAGS) if (x[f] !== undefined) out[f] = x[f] === true;
  const w = x.switchWeapon;
  if (w === 'next' || w === 'prev' || w === 'hand' || (Number.isInteger(w) && (w as number) >= 0 && (w as number) < 10)) out.switchWeapon = w;
  if (CREW_COMMANDS.includes(x.crewCommand as string)) out.crewCommand = x.crewCommand;
  const eye = cleanVec(x.eyePos);
  if (eye) out.eyePos = eye;
  return exact(out);
}

/** Letzte Eingabe als Stillstand: gleiche Position/Haltung, keine Aktionen. */
export function idleInput(last: PlayerFrameInput): PlayerFrameInput {
  return { pos: last.pos, lookDir: last.lookDir, stance: last.stance, eyePos: last.eyePos, moving: false, holdingInteract: false };
}

/** Einstellungen einer Koop-Partie, vom Host festgelegt und an alle verteilt. */
export interface MatchConfig {
  missionId: string;
  seed: number;
  players: number;
  difficulty?: string;
  /** Spielmodus aus dem Schnellstart. */
  mode?: string;
  crew?: string;
  inputDelay: number;
  /** Ausrüstung je Platz (Koop-Kampagne, C61). */
  contributions: KoopContribution[];
}

/** Hauptquartier des Gastgebers, wie es alle sehen. */
export interface SharedHq {
  id: HqId;
  layout: HqLayout;
  /** Fluchtwagen des Gastgebers. */
  vehicle?: VehicleId;
}

/** Client → Server */
export type ClientMessage =
  /** `from` = Tick, ab dem der Verlauf gebraucht wird (Wiedereinstieg ohne Neuladen). */
  | { t: 'hello'; name: string; playerId?: string; from?: number }
  /** Antwort auf `locked`. */
  | { t: 'auth'; password: string; playerId?: string }
  | { t: 'ready'; ready: boolean }
  /** Eigene Ausrüstung aus dem Spielstand. */
  | { t: 'loadout'; contribution: KoopContribution }
  /** Gastgeber: sein Hauptquartier, in dem die Crew vor dem Einsatz steht. */
  | { t: 'hq'; hq: SharedHq }
  /** Eigene Position beim Umsehen im Hauptquartier (nur Anzeige). */
  | { t: 'pose'; x: number; z: number; yaw: number }
  /** Änderung an der gemeinsamen Planungstafel. */
  | { t: 'plan'; op: PlanOp }
  /** Gastgeber: seine gespeicherte Tafel, solange auf dem Server noch keine liegt. */
  | { t: 'board'; board: PlanBoard }
  | { t: 'start'; missionId: string; difficulty?: string; crew?: string; mode?: string }
  | { t: 'input'; tick: number; input: PlayerFrameInput }
  | { t: 'checksum'; tick: number; sum: string }
  /** Verlauf nachgerechnet: ab jetzt kommen wieder eigene Eingaben. */
  | { t: 'back' }
  /** Host: Einsatz vorbei – Server zurück in die Lobby. */
  | { t: 'end' }
  /** Nur vom PC des Gastgebers wirksam (prüft der Server). */
  | { t: 'admin'; do: 'kick'; peer: number }
  | { t: 'admin'; do: 'ban'; peer: number; address: boolean }
  | { t: 'admin'; do: 'unban'; ban: number }
  | { t: 'admin'; do: 'password'; password: string | null }
  | { t: 'admin'; do: 'mission'; command: AdminMissionCommand };

/** Zusätzliche Angaben, die nur der Admin bekommt. */
export interface AdminInfo {
  /** Ist ein Passwort gesetzt? */
  password: boolean;
  peers: { id: number; name: string; address: string; slot: number | null; local: boolean }[];
  bans: { id: number; name: string; address: string | null }[];
}

/** Server → Client */
export type ServerMessage =
  | { t: 'welcome'; index: number }
  | { t: 'lobby'; players: { index: number; name: string; ready: boolean; contribution?: KoopContribution }[]; host: number; you: number; admin?: AdminInfo }
  /** Partie startet; `index` = eigener Platz in der Crew (0 … players−1). */
  | { t: 'match'; config: MatchConfig; index: number; /** Wiedereinstieg: der Verlauf folgt */ resume?: boolean }
  /** Vergangene Ticks ab `from`, je Zeile einer (siehe `history.ts`). */
  | { t: 'history'; from: number; rows: string[]; admin: [number, AdminMissionCommand[]][] }
  | { t: 'returned'; index: number }
  | { t: 'tick'; tick: number; inputs: (PlayerFrameInput | null)[]; admin?: AdminMissionCommand[] }
  | { t: 'hq'; hq: SharedHq }
  | { t: 'pose'; index: number; x: number; z: number; yaw: number }
  | { t: 'plan'; op: PlanOp; index: number; name: string }
  | { t: 'board'; board: PlanBoard }
  | { t: 'desync'; tick: number }
  | { t: 'left'; index: number }
  /** Kein Platz: Crew voll oder Einsatz läuft. */
  | { t: 'full'; reason: 'crew' | 'match' }
  /** Passwort nötig; `wait` = Sperre in Sekunden nach zu vielen Fehlversuchen. */
  | { t: 'locked'; wrong: boolean; wait: number }
  /** Vom Server getrennt: hinausgeworfen, gesperrt oder Server nur fürs eigene Netz offen. */
  | { t: 'removed'; reason: 'kick' | 'ban' | 'private' };

// ── Server-Seite: Eingaben sammeln und als Tick-Bündel verteilen ───────────────

export class TickCollector {
  private readonly pending = new Map<number, (PlayerFrameInput | null | undefined)[]>();
  private readonly sums = new Map<number, Map<number, string>>();
  /** Wann die erste Eingabe eines Ticks eintraf (ms). */
  private readonly firstSeen = new Map<number, number>();
  /** Letzte echte Eingabe je Spieler (für das Einspringen). */
  private readonly last: (PlayerFrameInput | null)[];
  /** Wie oft für einen Spieler eingesprungen wurde (Anzeige „Verbindung schwach“). */
  readonly filled: number[];
  /** Nächster auszuliefernder Tick. */
  next = 0;
  /** Getrennte Spieler: ihr Platz bleibt leer (`null`), damit die anderen weiterspielen. */
  readonly gone = new Set<number>();
  /** Alle ausgelieferten Ticks für den Wiedereinstieg; null = Einsatz zu lang, kein Wiedereinstieg mehr. */
  private log: string[] | null = [];
  private readonly logAdmin: [number, AdminMissionCommand[]][] = [];
  /** Admin-Befehle, die mit dem nächsten Tick hinausgehen. */
  private commands: AdminMissionCommand[] = [];

  constructor(readonly players: number) {
    this.last = new Array(players).fill(null);
    this.filled = new Array(players).fill(0);
  }

  /** Nimmt eine Eingabe an; liefert alle Ticks, die damit vollständig sind (in Reihenfolge). */
  add(index: number, tick: number, input: PlayerFrameInput, now = 0): ServerMessage[] {
    if (index < 0 || index >= this.players || !Number.isInteger(tick) || tick > this.next + MAX_FUTURE) return [];
    this.last[index] = input;
    if (tick < this.next) return []; // zu spät – der Server ist schon eingesprungen
    if (!this.firstSeen.has(tick)) this.firstSeen.set(tick, now);
    let row = this.pending.get(tick);
    if (!row) this.pending.set(tick, (row = new Array(this.players).fill(undefined)));
    row[index] = input;
    return this.flush();
  }

  /** Admin-Befehl: hängt am nächsten ausgelieferten Tick, damit ihn alle im selben Schritt ausführen. */
  inject(cmd: AdminMissionCommand): void {
    if (this.commands.length < 50) this.commands.push(cmd);
  }

  /** Spieler weg: seine offenen und künftigen Plätze werden leer ausgeliefert. */
  leave(index: number): ServerMessage[] {
    this.gone.add(index);
    return this.flush();
  }

  /** Spieler wieder da und auf dem Laufenden: ab jetzt zählt seine Eingabe. */
  back(index: number): void {
    this.gone.delete(index);
  }

  get canReturn(): boolean {
    return this.log !== null;
  }

  /** Verlauf ab `from` in Stücken. */
  history(from: number): ServerMessage[] {
    const out: ServerMessage[] = [];
    for (let at = from; at < this.next; at += HISTORY_CHUNK) {
      const end = Math.min(this.next, at + HISTORY_CHUNK);
      out.push({ t: 'history', from: at, rows: this.log!.slice(at, end), admin: this.logAdmin.filter(([t]) => t >= at && t < end) });
    }
    return out;
  }

  /**
   * Zeitgeber des Servers: Ticks, auf die schon `FILL_AFTER_MS` gewartet wird, mit der letzten Eingabe der
   * Nachzügler (im Stillstand) auffüllen und ausliefern.
   */
  poll(now: number, fillAfter = FILL_AFTER_MS): ServerMessage[] {
    const out: ServerMessage[] = [];
    for (;;) {
      const row = this.pending.get(this.next);
      const since = this.firstSeen.get(this.next);
      if (!row || since === undefined || now - since < fillAfter) break;
      row.forEach((x, i) => {
        if (x !== undefined || this.gone.has(i)) return;
        const last = this.last[i];
        row[i] = last ? idleInput(last) : null;
        this.filled[i]++;
      });
      out.push(...this.flush());
    }
    return out;
  }

  private flush(): ServerMessage[] {
    const out: ServerMessage[] = [];
    for (;;) {
      const row = this.pending.get(this.next);
      if (!row) break;
      const complete = row.every((x, i) => x !== undefined || this.gone.has(i));
      if (!complete) break;
      const inputs = row.map((x, i) => (this.gone.has(i) ? null : (x ?? null)));
      if (this.log && this.next >= MAX_HISTORY) this.log = null;
      this.log?.push(packRow(inputs));
      if (this.commands.length) this.logAdmin.push([this.next, this.commands]);
      out.push({ t: 'tick', tick: this.next, inputs, ...(this.commands.length ? { admin: this.commands } : {}) });
      this.commands = [];
      this.pending.delete(this.next);
      this.firstSeen.delete(this.next);
      this.next++;
    }
    return out;
  }

  /** Prüfsumme eines Spielers; liefert `desync`, sobald zwei Spieler für denselben Tick verschieden melden. */
  checksum(index: number, tick: number, sum: string): ServerMessage | null {
    if (!Number.isInteger(tick) || tick < 0 || tick > this.next + MAX_FUTURE) return null;
    let m = this.sums.get(tick);
    if (!m) this.sums.set(tick, (m = new Map()));
    m.set(index, sum);
    const values = new Set(m.values());
    const expected = this.players - this.gone.size;
    if (values.size > 1) {
      this.sums.delete(tick);
      return { t: 'desync', tick };
    }
    if (m.size >= expected) this.sums.delete(tick);
    return null;
  }
}

// ── Client-Seite ───────────────────────────────────────────────────────────

/** So wenige offene Ticks gelten nach dem Wiedereinstieg als „auf dem Laufenden“. */
const CAUGHT_UP = 6;

export class LockstepClient {
  /** Nächster lokal zu rechnender Tick. */
  tick = 0;
  /** Höchster Tick, für den die eigene Eingabe schon verschickt ist. */
  private sentUpTo = -1;
  /** Lokale Frames seit Start (Wanduhr), unabhängig davon, wie weit gerechnet werden konnte. */
  private frame = 0;
  private readonly bundles = new Map<number, { inputs: (PlayerFrameInput | null)[] | string; admin?: AdminMissionCommand[] }>();
  /** Rechnet nach einer Unterbrechung noch den Verlauf nach und schickt so lange nichts. */
  returning = false;
  desynced: number | null = null;
  /** Nach dem Verlauf kam schon ein laufender Tick an: der Verlauf ist vollständig. */
  private synced = true;
  /** Server weg: ab jetzt zählen nur noch die eigenen Eingaben, der Einsatz läuft allein weiter. */
  private alone = false;

  constructor(
    readonly index: number,
    readonly config: MatchConfig,
  ) {}

  /**
   * Eigene Eingabe eines lokalen Frames für den Tick `frame + inputDelay` verpacken. Am Anfang werden die Lücken
   * (Ticks 0 … inputDelay−1) mit derselben Eingabe gefüllt, damit niemand auf Ticks wartet, die nie kommen.
   * Hängt das Rechnen hinterher (Netz-Ruckler), läuft das Senden höchstens `MAX_AHEAD` Ticks voraus.
   */
  sendInput(input: PlayerFrameInput): ClientMessage[] {
    if (this.alone) {
      if (!this.bundles.has(this.tick)) this.bundles.set(this.tick, { inputs: Array.from({ length: this.config.players }, (_, i) => (i === this.index ? input : null)) });
      return [];
    }
    const out: ClientMessage[] = [];
    if (this.returning) {
      if (this.buffered() > CAUGHT_UP || !this.synced) return [];
      this.returning = false;
      this.sentUpTo = this.tick - 1;
      this.frame = this.tick;
      out.push({ t: 'back' });
    }
    // Nach einer Pause (verdeckter Tab) hat das Rechnen die lokale Uhr überholt → Uhr nachziehen
    this.frame = Math.max(this.frame, this.tick);
    const target = Math.min(this.frame + this.config.inputDelay, this.tick + this.config.inputDelay + MAX_AHEAD);
    this.frame++;
    while (this.sentUpTo < target) {
      this.sentUpTo++;
      out.push({ t: 'input', tick: this.sentUpTo, input });
    }
    return out;
  }

  receive(msg: ServerMessage): void {
    if (msg.t === 'tick') {
      this.bundles.set(msg.tick, { inputs: msg.inputs, admin: msg.admin });
      this.synced = true;
    } else if (msg.t === 'match' && msg.resume) {
      this.returning = true;
      this.synced = false;
    } else if (msg.t === 'history') {
      msg.rows.forEach((row, i) => msg.from + i >= this.tick && this.bundles.set(msg.from + i, { inputs: row }));
      for (const [tick, admin] of msg.admin) if (tick >= this.tick) this.bundles.get(tick)!.admin = admin;
    }
    else if (msg.t === 'desync') this.desynced ??= msg.tick;
    else if (msg.t === 'left' && msg.index < 0) this.alone = true;
  }

  /** Liegt das Bündel für den nächsten Tick vor? */
  canStep(): boolean {
    return this.bundles.has(this.tick);
  }

  /**
   * So viele Ticks sind in diesem Bild dran: im Normalfall genau einer, sonst liefe das Spiel schneller als die Uhr.
   * Nur echter Rückstand (Ruckler, verdeckter Tab, Wiedereinstieg) wird zügig aufgeholt.
   */
  stepsDue(): number {
    const behind = this.buffered(200) - (this.config.inputDelay + 2);
    if (behind <= 0) return 1;
    return behind > 120 ? 40 : behind > 20 ? 8 : 2;
  }

  /** Wie viele Ticks schon bereitliegen (zum Aufholen nach Rucklern). */
  buffered(most = 10_000): number {
    let n = 0;
    while (n < most && this.bundles.has(this.tick + n)) n++;
    return n;
  }

  /** Rechnet einen Tick. Liefert ggf. eine Prüfsummen-Nachricht. */
  step(session: HeistSession): { frame: ReturnType<HeistSession['update']>; send: ClientMessage | null } {
    const bundle = this.bundles.get(this.tick);
    if (!bundle) throw new Error(`Tick ${this.tick} fehlt`);
    this.bundles.delete(this.tick);
    for (const c of bundle.admin ?? []) session.queueAdmin(c);
    const frame = session.update(LOCKSTEP_DT, typeof bundle.inputs === 'string' ? unpackRow(bundle.inputs) : bundle.inputs);
    const done = this.tick;
    this.tick++;
    const send: ClientMessage | null = done % CHECKSUM_EVERY === 0 && !this.returning ? { t: 'checksum', tick: done, sum: stateChecksum(session) } : null;
    return { frame, send };
  }
}

// ── Prüfsumme ──────────────────────────────────────────────────────────────

/** Kompakte Prüfsumme über alles, was zwischen Clients gleich sein muss (FNV-1a über einen festen Text). */
export function stateChecksum(s: HeistSession): string {
  const r = (x: number) => x.toFixed(3);
  const parts: string[] = [
    s.status, `${s.adminUsed ? 1 : 0}${s.frozen ? 1 : 0}${s.powerOn ? 1 : 0}`, r(s.elapsed), String(s.securedLoot), String(s.timesSpotted), String(s.pagersUsed), String(s.takedowns),
    [...s.completed].sort().join(','), [...s.inventory].sort().join(','),
    ...s.guards.map((g) => `${g.id}:${r(g.pos.x)},${r(g.pos.z)}:${g.state}:${g.conscious ? 1 : 0}`),
    ...s.cameras.map((c) => `${c.state}`),
    ...s.civilians.map((c) => `${r(c.pos.x)},${r(c.pos.z)}:${c.state}`),
    ...s.carts.map((c) => `${r(c.pos.x)},${r(c.pos.z)},${r(c.yaw)}:${c.by ?? '-'}:${c.bags.map((b) => b.id).join('+')}`),
    ...s.operatives.map((o) => `${r(o.pos.x)},${r(o.pos.z)}:${o.state.health}:${o.state.active}/${o.state.ammo}:${o.carried?.id ?? '-'}:${o.carriedBody ?? '-'}`),
  ];
  let h = 0x811c9dc5;
  const text = parts.join('|');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
