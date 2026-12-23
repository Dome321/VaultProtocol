import type { AdminInfo, ClientMessage, MatchConfig, ServerMessage } from './lockstep';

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

export interface LobbyPlayer {
  index: number;
  name: string;
  ready: boolean;
}

/** WebSocket-Verbindung zum Koop-Server (`server/relay.ts`). */
export class KoopConnection {
  private readonly ws: WebSocket;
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

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.addEventListener('message', (e) => {
      const m = JSON.parse(String(e.data)) as ServerMessage;
      if (m.t === 'welcome') {
        this.lobbyIndex = m.index;
        this.locked = null;
      }
      if (m.t === 'locked') this.locked = { wrong: m.wrong, wait: m.wait };
      if (m.t === 'removed') this.removed = m.reason;
      if (m.t === 'lobby') {
        this.players = m.players;
        this.lobbyIndex = m.you;
        this.admin = m.admin ?? null;
      }
      for (const l of this.listeners) l(m);
    });
    this.ws.addEventListener('close', () => {
      this.closed = true;
      for (const l of this.listeners) l({ t: 'left', index: -1 });
    });
  }

  /** Standard-Adresse: derselbe Rechner, von dem das Spiel geladen wurde (oder `?server=host:port`). */
  static defaultUrl(): string {
    const server = new URLSearchParams(location.search).get('server');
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
  nextMatch(): Promise<{ config: MatchConfig; index: number }> {
    return new Promise((resolve) => {
      const off = this.on((m) => {
        if (m.t === 'match') {
          off();
          resolve({ config: m.config, index: m.index });
        }
      });
    });
  }
}
