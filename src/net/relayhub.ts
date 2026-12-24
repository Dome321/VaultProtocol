import { sanitizeAdminCommand, type AdminMissionCommand } from '../core/admin';
import { sanitizeFit } from '../core/character';
import { hqById, sanitizeLayout, VEHICLES } from '../core/headquarters';
import type { KoopContribution } from '../core/koopcampaign';
import { sanitizePerks } from '../core/headquarters';
import { applyPlan, cleanBoard, cleanOp, type PlanBoard } from '../core/planboard';
import { sanitizeBuilds } from '../core/weapons';
import { isPrivateAddress } from './address';
import { cleanInput, inputDelayFor, TickCollector, type AdminInfo, type ClientMessage, type MatchConfig, type ServerMessage, type SharedHq } from './lockstep';

/** Höchstzahl Spieler einer Koop-Crew. */
export const MAX_PLAYERS = 4;
/** So viele falsche Passwörter je Adresse, danach Sperre für `LOCK_MS`. */
export const MAX_WRONG = 5;
export const LOCK_MS = 60_000;
/** Höchstens so viele Verbindungen dürfen gleichzeitig vor der Passwortfrage stehen. */
const MAX_WAITING = 8;

/** Woher eine Verbindung kommt – stellt der Server fest, nie der Client. */
export interface PeerOrigin {
  /** Netzwerkadresse (leer = unbekannt, z. B. in Tests). */
  address: string;
  /** Verbindung vom PC des Gastgebers selbst: Admin, kein Passwort nötig. */
  local: boolean;
  /** Über Steam eingeladen: Steam hat geprüft, wer das ist, ein Passwort braucht es nicht. */
  invited?: boolean;
  /** Geprüfte Kennung (Steam); zählt dann statt der Angabe des Clients. */
  playerId?: string;
  /** Laufzeit hin und zurück in ms, soweit bekannt. */
  rtt?: () => number;
}

export interface Ban {
  id: number;
  name: string;
  playerId: string | null;
  address: string | null;
}

interface Peer {
  id: number;
  name: string;
  ready: boolean;
  /** Platz in der laufenden Partie (oder null = Zuschauer/Lobby). */
  slot: number | null;
  /** Gemeldete Ausrüstung (fehlt, solange der Spieler keine geschickt hat). */
  contribution?: KoopContribution;
  origin: PeerOrigin;
  /** Dauerhafte Spielerkennung aus dem Browser (für Banns). */
  playerId: string | null;
  /** Ab diesem Tick braucht er beim Wiedereinstieg den Verlauf. */
  from: number;
  send: (m: ServerMessage) => void;
  /** Verbindung trennen. */
  drop: () => void;
}

/**
 * Lobby + Tick-Verteilung des Koop-Servers (K4), ohne Sockets – `server/relay.ts` verdrahtet ihn mit WebSockets.
 * Host ist der PC, auf dem der Server läuft; ist er nicht dabei, wer am längsten verbunden ist. Der Host startet die Partie.
 * Admin ist nur der PC des Gastgebers: er kann hinauswerfen, sperren, das Passwort setzen und die Mission verändern.
 */
export class RelayHub {
  private readonly peers: Peer[] = [];
  /** Verbunden, aber noch ohne Passwort. */
  private readonly waiting = new Map<number, Peer>();
  /** Einsatz läuft und ein Platz ist frei: warten, bis die Kennung zeigt, wem er gehört. */
  private readonly late = new Map<number, Peer>();
  /** Wer auf welchem Platz in die laufende Partie gestartet ist. */
  private seats: (string | null)[] = [];
  private readonly wrong = new Map<string, { count: number; until: number }>();
  private nextId = 1;
  private nextBan = 1;
  private collector: TickCollector | null = null;
  /** Hauptquartier des Gastgebers, für alle, die später dazukommen. */
  private hq: SharedHq | null = null;
  /** Gemeinsame Planungstafel; kommt vom Gastgeber und wächst dann mit jeder Änderung. */
  private board: PlanBoard | null = null;
  config: MatchConfig | null = null;
  bans: Ban[] = [];
  /** null = kein Passwort: dann kommen nur Geräte aus dem eigenen Netz hinein. */
  private password: string | null = null;
  /** Wird nach jeder Änderung der Sperrliste aufgerufen (der Server speichert sie). */
  onBans: ((bans: readonly Ban[]) => void) | null = null;

  constructor(
    private readonly makeSeed: () => number = () => Math.floor(Math.random() * 2 ** 31),
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Kurzfassung für die Spielsuche. null = niemand vom Gastgeber-PC in der Lobby. */
  summary(): { host: string; players: number; max: number; mission: string; running: boolean; locked: boolean } | null {
    const host = this.peers[0];
    if (!host?.origin.local) return null;
    return {
      host: host.name, players: this.peers.length, max: MAX_PLAYERS, running: !!this.collector, locked: this.password !== null,
      mission: (this.collector ? this.config?.missionId : null) ?? this.board?.mission ?? '',
    };
  }

  setPassword(p: string | null): void {
    this.password = p?.trim() ? p.trim().slice(0, 60) : null;
  }

  /** Gespeicherte Sperrliste laden. */
  loadBans(raw: unknown): void {
    if (!Array.isArray(raw)) return;
    this.bans = raw.slice(0, 200).flatMap((b): Ban[] => {
      const x = (b ?? {}) as Partial<Ban>;
      const playerId = typeof x.playerId === 'string' ? x.playerId : null;
      const address = typeof x.address === 'string' ? x.address : null;
      return playerId || address ? [{ id: this.nextBan++, name: String(x.name ?? 'Unbekannt').slice(0, 20), playerId, address }] : [];
    });
  }

  /** Regelmäßig aufrufen (alle ~15 ms): springt für Nachzügler ein (siehe `TickCollector.poll`). */
  poll(): void {
    if (this.collector) this.broadcast(this.collector.poll(this.now()));
  }

  /** Neue Verbindung. Liefert die Peer-Id oder null, wenn sie sofort abgewiesen wurde. */
  connect(send: (m: ServerMessage) => void, origin: PeerOrigin = { address: '', local: false }, drop: () => void = () => undefined): number | null {
    if (!origin.local) {
      if (origin.address && this.bans.some((b) => b.address === origin.address)) {
        send({ t: 'removed', reason: 'ban' });
        return null;
      }
      // Ohne Passwort bleibt der Server im eigenen Netz, auch wenn der Port im Router offen ist
      if (!this.password && !origin.invited && origin.address && !isPrivateAddress(origin.address)) {
        send({ t: 'removed', reason: 'private' });
        return null;
      }
    }
    const peer: Peer = { id: this.nextId++, name: '', ready: false, slot: null, origin, playerId: null, from: 0, send, drop };
    if (origin.playerId && this.bans.some((b) => b.playerId === origin.playerId)) {
      send({ t: 'removed', reason: 'ban' });
      return null;
    }
    if (this.password && !origin.local && !origin.invited) {
      if (this.waiting.size >= MAX_WAITING) {
        send({ t: 'full', reason: 'crew' });
        return null;
      }
      this.waiting.set(peer.id, peer);
      send({ t: 'locked', wrong: false, wait: this.lockedFor(origin.address) });
      return peer.id;
    }
    return this.join(peer) ? peer.id : null;
  }

  /** Freier Platz in der laufenden Partie, der dieser Kennung gehört. -1 = keiner. */
  private seatOf(playerId: string | null): number {
    if (!playerId || !this.collector?.canReturn) return -1;
    return this.seats.findIndex((s, slot) => s === playerId && !this.peers.some((p) => p.slot === slot));
  }

  /** Zurück in die laufende Partie: gleicher Platz, dazu alles, was inzwischen geschah. */
  private rejoin(peer: Peer): boolean {
    const slot = this.seatOf(peer.playerId);
    if (slot < 0 || !this.collector || !this.config || peer.from > this.collector.next) return false;
    this.late.delete(peer.id);
    peer.slot = slot;
    this.peers.splice(peer.origin.local && !this.peers[0]?.origin.local ? 0 : this.peers.length, 0, peer);
    peer.send({ t: 'match', config: this.config, index: slot, resume: true });
    for (const m of this.collector.history(peer.from)) peer.send(m);
    this.broadcastLobby();
    return true;
  }

  private join(peer: Peer): boolean {
    if (this.collector) {
      if (this.rejoin(peer)) return true;
      const vacant = this.collector.canReturn && this.seats.some((s, slot) => s && !this.peers.some((p) => p.slot === slot));
      if (!peer.playerId && vacant && this.late.size < MAX_WAITING) {
        this.late.set(peer.id, peer);
        return true;
      }
    }
    if (this.peers.length >= MAX_PLAYERS || this.collector) {
      peer.send({ t: 'full', reason: this.collector ? 'match' : 'crew' });
      return false;
    }
    peer.name ||= `Spieler ${this.peers.length + 1}`;
    // Der Gastgeber-PC führt die Crew, auch wenn ein Mitspieler schneller war
    const index = peer.origin.local && !this.peers[0]?.origin.local ? 0 : this.peers.length;
    this.peers.splice(index, 0, peer);
    peer.send({ t: 'welcome', index });
    if (this.hq) peer.send({ t: 'hq', hq: this.hq });
    if (this.board) peer.send({ t: 'board', board: this.board });
    this.broadcastLobby();
    return true;
  }

  private lockedFor(address: string): number {
    const w = this.wrong.get(address);
    return w && w.count >= MAX_WRONG ? Math.max(0, Math.ceil((w.until - this.now()) / 1000)) : 0;
  }

  private authenticate(peer: Peer, password: unknown, playerId: unknown): void {
    const addr = peer.origin.address;
    const wait = this.lockedFor(addr);
    if (wait > 0) {
      peer.send({ t: 'locked', wrong: false, wait });
      return;
    }
    if (this.password !== null && password !== this.password) {
      const old = this.wrong.get(addr);
      // Nach abgelaufener Sperre oder langer Ruhe beginnt die Zählung neu
      const count = (old && old.until > this.now() ? old.count : 0) + 1;
      this.wrong.set(addr, { count, until: this.now() + LOCK_MS });
      if (this.wrong.size > 500) this.wrong.delete(this.wrong.keys().next().value!);
      peer.send({ t: 'locked', wrong: true, wait: this.lockedFor(addr) });
      return;
    }
    this.wrong.delete(addr);
    this.waiting.delete(peer.id);
    if (!this.identify(peer, playerId)) return;
    if (!this.join(peer)) peer.drop();
  }

  /** Spielerkennung merken. false = gesperrt und hinausgeworfen. */
  private identify(peer: Peer, playerId: unknown): boolean {
    if (peer.origin.playerId) peer.playerId = peer.origin.playerId;
    else if (typeof playerId === 'string' && playerId.length >= 8 && playerId.length <= 64) peer.playerId = playerId;
    if (peer.origin.local || !peer.playerId || !this.bans.some((b) => b.playerId === peer.playerId)) return true;
    peer.send({ t: 'removed', reason: 'ban' });
    this.close(peer.id);
    peer.drop();
    return false;
  }

  message(id: number, m: ClientMessage): void {
    const late = this.late.get(id);
    if (late) {
      if (m.t !== 'hello') return;
      late.name = String(m.name).trim().slice(0, 20);
      late.from = cleanTick(m.from);
      if (!this.identify(late, m.playerId)) return;
      this.late.delete(id);
      late.playerId ??= '-';
      if (!this.join(late)) late.drop();
      return;
    }
    const guest = this.waiting.get(id);
    if (guest) {
      if (m.t === 'auth') this.authenticate(guest, m.password, m.playerId);
      else if (m.t === 'hello') {
        guest.name = String(m.name).slice(0, 20);
        guest.from = cleanTick(m.from);
      }
      return; // ohne Passwort zählt sonst nichts
    }
    const peer = this.peers.find((p) => p.id === id);
    if (!peer) return;
    if (m.t === 'hello') {
      if (!this.identify(peer, m.playerId)) return;
      peer.name = String(m.name).trim().slice(0, 20) || peer.name;
      this.broadcastLobby();
    } else if (m.t === 'loadout') {
      peer.contribution = sanitizeContribution(m.contribution);
      this.broadcastLobby();
    } else if (m.t === 'ready') {
      peer.ready = !!m.ready;
      this.broadcastLobby();
    } else if (m.t === 'hq') {
      if (this.peers[0] !== peer) return;
      const def = hqById(String(m.hq?.id));
      if (!def) return;
      this.hq = { id: def.id, layout: sanitizeLayout(def, m.hq.layout), vehicle: VEHICLES.find((v) => v.id === m.hq.vehicle)?.id };
      this.broadcast([{ t: 'hq', hq: this.hq }]);
    } else if (m.t === 'board') {
      if (this.peers[0] !== peer || this.board) return;
      this.board = cleanBoard(m.board, 'm01-lindenhof');
      this.broadcast([{ t: 'board', board: this.board }]);
    } else if (m.t === 'plan') {
      const op = cleanOp(m.op);
      if (!op || !this.board) return;
      // Welche Mission gespielt wird, bestimmt der Gastgeber
      if (op.do === 'mission' && this.peers[0] !== peer) return;
      const index = this.peers.indexOf(peer);
      applyPlan(this.board, op, { index, name: peer.name });
      this.broadcast([{ t: 'plan', op, index, name: peer.name }]);
    } else if (m.t === 'pose') {
      // Reine Anzeige in der Lobby, im Einsatz zählen nur die Eingaben
      if (this.collector || ![m.x, m.z, m.yaw].every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1000)) return;
      const index = this.peers.indexOf(peer);
      for (const p of this.peers) if (p !== peer) p.send({ t: 'pose', index, x: m.x, z: m.z, yaw: m.yaw });
    } else if (m.t === 'start') {
      if (this.peers[0] !== peer || this.collector) return;
      this.startMatch(m);
    } else if (m.t === 'end') {
      if (this.peers[0] === peer && this.collector) this.endMatch();
    } else if (m.t === 'input') {
      if (!this.collector || peer.slot === null) return;
      const input = cleanInput(m.input);
      if (input) this.broadcast(this.collector.add(peer.slot, m.tick, input, this.now()));
    } else if (m.t === 'back') {
      if (!this.collector || peer.slot === null || !this.collector.gone.has(peer.slot)) return;
      this.collector.back(peer.slot);
      this.broadcast([{ t: 'returned', index: peer.slot }]);
    } else if (m.t === 'checksum') {
      if (!this.collector || peer.slot === null) return;
      const d = this.collector.checksum(peer.slot, m.tick, m.sum);
      if (d) this.broadcast([d]);
    } else if (m.t === 'admin') {
      if (peer.origin.local) this.admin(peer, m);
    }
  }

  /** Nur für den PC des Gastgebers – geprüft an der Verbindung, nicht an einer Angabe des Clients. */
  private admin(by: Peer, m: Extract<ClientMessage, { t: 'admin' }>): void {
    if (m.do === 'mission') {
      const cmd: AdminMissionCommand | null = sanitizeAdminCommand(m.command);
      if (cmd && this.collector) this.collector.inject(cmd);
      return;
    }
    if (m.do === 'password') this.setPassword(typeof m.password === 'string' ? m.password : null);
    if (m.do === 'unban') {
      this.bans = this.bans.filter((b) => b.id !== m.ban);
      this.onBans?.(this.bans);
    }
    if (m.do === 'kick' || m.do === 'ban') {
      const target = this.peers.find((p) => p.id === m.peer);
      if (!target || target === by || target.origin.local) return;
      if (m.do === 'ban') {
        const address = m.address === true && target.origin.address ? target.origin.address : null;
        // Ohne Spielerkennung bleibt nur die Adresse, sonst wäre der Bann wirkungslos
        this.bans.push({ id: this.nextBan++, name: target.name, playerId: target.playerId, address: address ?? (target.playerId ? null : target.origin.address || null) });
        this.onBans?.(this.bans);
      }
      target.send({ t: 'removed', reason: m.do });
      this.close(target.id);
      target.drop();
    }
    this.broadcastLobby();
  }

  close(id: number): void {
    if (this.waiting.delete(id) || this.late.delete(id)) return;
    const i = this.peers.findIndex((p) => p.id === id);
    if (i < 0) return;
    const [peer] = this.peers.splice(i, 1);
    if (this.collector && peer.slot !== null) {
      this.broadcast([{ t: 'left', index: peer.slot }, ...this.collector.leave(peer.slot)]);
    }
    if (this.peers.length === 0) {
      // alle weg: Partie beendet, Lobby frei
      this.collector = null;
      this.config = null;
      this.hq = null;
      this.board = null;
      this.admitLate();
    }
    this.broadcastLobby();
  }

  /** Einsatz vorbei: Wer noch wartet, kommt in die Lobby. */
  private admitLate(): void {
    for (const [id, peer] of [...this.late]) {
      this.late.delete(id);
      if (!this.join(peer)) peer.drop();
    }
  }

  /** Partie beenden (z. B. Mission vorbei) – zurück in die Lobby. */
  endMatch(): void {
    this.collector = null;
    this.config = null;
    for (const p of this.peers) {
      p.slot = null;
      p.ready = false;
    }
    this.admitLate();
    this.broadcastLobby();
  }

  /** Sitzt jemand in der Lobby oder im Einsatz? */
  get occupied(): number {
    return this.peers.length;
  }

  get inMatch(): boolean {
    return this.collector !== null;
  }

  private startMatch(m: Extract<ClientMessage, { t: 'start' }>): void {
    const config: MatchConfig = {
      missionId: String(m.missionId),
      seed: this.makeSeed(),
      players: this.peers.length,
      difficulty: m.difficulty,
      mode: typeof m.mode === 'string' ? m.mode : undefined,
      crew: m.crew,
      inputDelay: inputDelayFor(Math.max(0, ...this.peers.map((p) => p.origin.rtt?.() ?? 0))),
      contributions: this.peers.map((p) => p.contribution ?? { items: [], zipties: 0, heat: 0 }),
    };
    this.config = config;
    this.collector = new TickCollector(config.players);
    this.seats = this.peers.map((p) => p.playerId);
    this.peers.forEach((p, slot) => {
      p.slot = slot;
      p.send({ t: 'match', config, index: slot });
    });
  }

  private broadcast(msgs: ServerMessage[]): void {
    for (const m of msgs) for (const p of this.peers) p.send(m);
  }

  private broadcastLobby(): void {
    const players = this.peers.map((p, index) => ({ index, name: p.name, ready: p.ready, ...(p.contribution ? { contribution: p.contribution } : {}) }));
    // Adressen, Sperrliste und Passwort-Status sieht nur der Admin
    const admin: AdminInfo = {
      password: this.password !== null,
      peers: this.peers.map((p) => ({ id: p.id, name: p.name, address: p.origin.address, slot: p.slot, local: p.origin.local })),
      bans: this.bans.map((b) => ({ id: b.id, name: b.name, address: b.address })),
    };
    // `you`: Plätze rücken nach, wenn jemand geht – so weiß auch ein neuer Host, dass er dran ist
    this.peers.forEach((p, you) => p.send({ t: 'lobby', players, host: 0, you, ...(p.origin.local ? { admin } : {}) }));
  }
}

const cleanTick = (n: unknown): number => (Number.isInteger(n) && (n as number) > 0 ? (n as number) : 0);

/** Nur bekannte Felder mit vernünftigen Werten übernehmen (Daten kommen von anderen Rechnern). */
function sanitizeContribution(c: unknown): KoopContribution {
  const x = (c ?? {}) as Partial<KoopContribution>;
  const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
  const items = Array.isArray(x.items) ? x.items.filter((i): i is string => typeof i === 'string').slice(0, 20) : [];
  return {
    items, zipties: num(x.zipties, 99), thermite: num(x.thermite, 99), emp: num(x.emp, 99), heat: num(x.heat, 5),
    weapons: sanitizeBuilds(x.weapons), perks: sanitizePerks(x.perks), fit: sanitizeFit(x.fit),
  };
}
