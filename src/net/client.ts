import { desktop } from '../desktop';
import type { AdminInfo, ClientMessage, ServerMessage } from './lockstep';

const PLAYER_ID_KEY = 'vaultprotocol.playerId';

/** Dauerhafte, zufällige Kennung dieses Browsers (für die Sperrliste des Gastgebers). */
export function playerId(): string {
  try {
    let id = localStorage.getItem(PLAYER_ID_KEY);
    if (!id) {
      // crypto.randomUUID gibt es nur auf https/localhost, getRandomValues auch im Heimnetz
      id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(PLAYER_ID_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

/** So lange wird im Einsatz versucht, die Verbindung wiederherzustellen; danach geht es allein weiter. */
const RECONNECT_MS = 15_000;

export interface LobbyPlayer {
  index: number;
  name: string;
  ready: boolean;
}

/** WebSocket-Verbindung zum Koop-Server (`server/relay.ts`). */
export class KoopConnection {
  private ws: WebSocket;
  private readonly listeners = new Set<(m: ServerMessage) => void>();
  /** Platz in der Lobby (0 = Host). */
  lobbyIndex = -1;
  players: LobbyPlayer[] = [];
  closed = false;
  /** Gesetzt, wenn dieser PC der Gastgeber-PC ist (Admin-Menü). */
  admin: AdminInfo | null = null;
  /** Letzte Passwortfrage, solange sie offen ist. */
  locked: { wrong: boolean; wait: number } | null = null;
  /** Warum der Server uns getrennt hat. */
  removed: 'kick' | 'ban' | 'private' | null = null;

  /** Läuft eine Partie: liefert den nächsten Tick, damit nach einem Abbruch genau dort weitergemacht werden kann. */
  resumeFrom: (() => number) | null = null;
  /** Verbindung im Einsatz abgerissen bzw. wieder da (für den Hinweis im Bild). */
  onTrouble: ((state: 'lost' | 'back') => void) | null = null;
  private password: string | null = null;
  /** Abgerissen seit (ms), null = verbunden. */
  private lostAt: number | null = null;

  constructor(private readonly url: string) {
    this.ws = this.open();
  }

  private open(): WebSocket {
    const ws = new WebSocket(this.url);
    ws.addEventListener('message', (e) => this.handle(JSON.parse(String(e.data)) as ServerMessage));
    ws.addEventListener('close', () => this.lost());
    return ws;
  }

  private handle(m: ServerMessage): void {
    if (this.lostAt !== null) {
      // Mitten im Einsatz neu verbunden: nur der eigene Platz zählt, alles andere heißt „zu spät“
      if (m.t === 'locked' && this.password && !m.wrong) return this.send({ t: 'auth', password: this.password, playerId: playerId() });
      if (m.t === 'full') return; // Der Server hält den alten Platz noch für besetzt: gleich noch einmal
      if (m.t !== 'match') return this.giveUp();
      this.lostAt = null;
      this.onTrouble?.('back');
    }
    if (m.t === 'welcome') {
      this.lobbyIndex = m.index;
      this.locked = null;
    }
    if (m.t === 'locked') this.locked = { wrong: m.wrong, wait: m.wait };
    if (m.t === 'match') this.locked = null;
    if (m.t === 'removed') this.removed = m.reason;
    if (m.t === 'lobby') {
      this.players = m.players;
      this.lobbyIndex = m.you;
      this.admin = m.admin ?? null;
    }
    for (const l of this.listeners) l(m);
  }

  private lost(): void {
    if (this.closed) return;
    if (!this.resumeFrom || this.removed) return this.giveUp();
    if (this.lostAt === null) {
      this.lostAt = performance.now();
      this.onTrouble?.('lost');
    }
    if (performance.now() - this.lostAt > RECONNECT_MS) return this.giveUp();
    setTimeout(() => {
      if (this.closed || !this.resumeFrom) return;
      this.ws = this.open();
      this.ws.addEventListener('open', () => this.send({ t: 'hello', name: this.players[this.lobbyIndex]?.name ?? '', playerId: playerId(), from: this.resumeFrom?.() ?? 0 }), { once: true });
    }, 700);
  }

  private giveUp(): void {
    this.closed = true;
    this.ws.close();
    for (const l of this.listeners) l({ t: 'left', index: -1 });
  }

  /** Mit dem Spiel eines anderen verbunden (nicht mit dem eigenen Server)? */
  static get remote(): boolean {
    const params = new URLSearchParams(location.search);
    return params.has('server') || params.has('steam');
  }

  /** Standard-Adresse: derselbe Rechner, von dem das Spiel geladen wurde (oder `?server=host:port`). */
  static defaultUrl(): string {
    const params = new URLSearchParams(location.search);
    const server = params.get('server');
    // Eigenes Programm: Alles geht über den eingebauten Server, der reicht es ans Heimnetz oder an Steam weiter
    if (desktop) {
      const friend = params.get('steam');
      const way = friend ? `/steam/${friend}/${params.get('lobby') ?? 0}` : server ? `/lan/${server}` : '/ws';
      return `ws://localhost:${desktop.port}${way}`;
    }
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    return `${proto}://${server ?? location.host}/ws`;
  }

  get isHost(): boolean {
    return this.lobbyIndex === 0;
  }

  opened(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    return new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve(), { once: true });
      this.ws.addEventListener('error', () => reject(new Error(`Koop-Server nicht erreichbar (${this.ws.url})`)), { once: true });
    });
  }

  on(fn: (m: ServerMessage) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  send(m: ClientMessage): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  /** Wartet auf den Start der Partie. */
  /** `begin` läuft noch in derselben Nachricht, damit keine folgende verloren geht. */
  nextMatch<T>(begin: (m: Extract<ServerMessage, { t: 'match' }>) => T): Promise<T> {
    return new Promise((resolve) => {
      const off = this.on((m) => {
        if (m.t === 'match') {
          off();
          resolve(begin(m));
        }
      });
    });
  }
}
