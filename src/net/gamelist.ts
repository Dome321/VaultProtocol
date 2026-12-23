import { isPrivateAddress } from './address';

/** Spielsuche im Heimnetz: was ein Server über seine Crew verrät und wie andere Server es sammeln. Rein logisch. */
export const DISCOVERY_PORT = 47811;
/** Wer sich so lange (ms) nicht meldet, verschwindet aus der Liste. */
export const GAME_TTL = 7000;
const MAX_GAMES = 40;

export interface GameSummary {
  /** Zufällige Kennung des Servers (ein Server mit mehreren Adressen steht nur einmal in der Liste). */
  id: string;
  host: string;
  players: number;
  max: number;
  /** Id der geplanten oder laufenden Mission. */
  mission: string;
  running: boolean;
  locked: boolean;
  /** Fingerabdruck des Spielstands der Dateien: nur gleiche Fassungen können zusammen spielen. */
  build: string;
  port: number;
}

export interface FoundGame extends GameSummary {
  address: string;
}

export type DiscoveryPacket = { vp: 1; t: 'ask' } | { vp: 1; t: 'game'; game: GameSummary } | { vp: 1; t: 'gone'; id: string };

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, max) : '');
const whole = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/** Paket aus dem Netz prüfen. Alles Fremde ist verdächtig: null = verwerfen. */
export function parsePacket(raw: string): DiscoveryPacket | null {
  if (raw.length > 1200) return null;
  let p: Record<string, unknown>;
  try {
    p = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!p || p.vp !== 1) return null;
  if (p.t === 'ask') return { vp: 1, t: 'ask' };
  if (p.t === 'gone') return text(p.id, 40) ? { vp: 1, t: 'gone', id: text(p.id, 40) } : null;
  if (p.t !== 'game' || !p.game || typeof p.game !== 'object') return null;
  const g = p.game as Record<string, unknown>;
  const id = text(g.id, 40);
  const players = whole(g.players, 1, 16);
  const max = whole(g.max, 1, 16);
  const port = whole(g.port, 1, 65535);
  if (!id || players === null || max === null || port === null) return null;
  return { vp: 1, t: 'game', game: { id, host: text(g.host, 20) || 'Unbekannt', players, max, mission: text(g.mission, 40), running: g.running === true, locked: g.locked === true, build: text(g.build, 40), port } };
}

/** Sammelt die Meldungen der anderen Server. */
export class GameList {
  private readonly games = new Map<string, { game: FoundGame; seen: number }>();

  constructor(private readonly ownId: string) {}

  receive(p: DiscoveryPacket, address: string, now: number): void {
    if (p.t === 'gone') {
      if (this.games.get(p.id)?.game.address === address) this.games.delete(p.id);
      return;
    }
    if (p.t !== 'game' || p.game.id === this.ownId || !isPrivateAddress(address)) return;
    const old = this.games.get(p.game.id);
    // Mehrere Netzwerkkarten: bei der ersten Adresse bleiben, solange sie sich meldet
    if (old && old.game.address !== address && now - old.seen < GAME_TTL) return;
    if (!old && this.games.size >= MAX_GAMES) return;
    this.games.set(p.game.id, { game: { ...p.game, address }, seen: now });
  }

  /** Offene Spiele zuerst (beitretbar vor laufend vor voll), sonst nach Name. */
  list(now: number): FoundGame[] {
    for (const [id, g] of this.games) if (now - g.seen > GAME_TTL) this.games.delete(id);
    const rank = (g: FoundGame) => (g.players >= g.max ? 2 : g.running ? 1 : 0);
    return [...this.games.values()].map((g) => g.game).sort((a, b) => rank(a) - rank(b) || a.host.localeCompare(b.host, 'de'));
  }
}

/** Rundruf-Adresse eines Netzes, z. B. 192.168.1.23 / 255.255.255.0 → 192.168.1.255. */
export function broadcastAddress(address: string, netmask: string): string {
  const a = address.split('.').map(Number);
  const m = netmask.split('.').map(Number);
  return a.map((x, i) => (x & m[i]) | (~m[i] & 255)).join('.');
}
