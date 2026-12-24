/** Spielsuche: meldet die eigene Crew per UDP-Rundruf im Heimnetz und sammelt die der anderen. */
import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { broadcastAddress, DISCOVERY_PORT, GameList, parsePacket, type DiscoveryPacket, type FoundGame, type GameSummary } from '../src/net/gamelist';

export class Discovery {
  private readonly games: GameList;
  private readonly socket = createSocket({ type: 'udp4', reuseAddr: true });
  private ready = false;
  private announced = false;
  private lastAsk = 0;
  private readonly timer: ReturnType<typeof setInterval>;

  /** `summary` liefert null, solange niemand in der eigenen Lobby sitzt. */
  constructor(private readonly ownId: string, private readonly summary: () => GameSummary | null) {
    this.games = new GameList(ownId);
    this.socket.on('error', () => {
      this.ready = false; // Port belegt oder verboten: die Suche bleibt leer, das Spiel läuft trotzdem
    });
    this.socket.on('message', (data, from) => {
      const p = parsePacket(data.toString('utf8'));
      if (!p) return;
      const own = this.summary();
      // Direkte Antwort: kommt auch durch eine Firewall, die fremde Rundrufe blockt
      if (p.t === 'ask' && own) this.send({ vp: 1, t: 'game', game: own }, from.address, from.port);
      else this.games.receive(p, from.address, Date.now());
    });
    this.socket.bind(DISCOVERY_PORT, () => {
      this.socket.setBroadcast(true);
      this.ready = true;
    });
    this.timer = setInterval(() => this.announce(), 2000).unref();
  }

  /** Aktuelle Liste; fragt dabei höchstens jede Sekunde neu nach. */
  list(): FoundGame[] {
    if (Date.now() - this.lastAsk > 1000) {
      this.lastAsk = Date.now();
      this.shout({ vp: 1, t: 'ask' });
    }
    return this.games.list(Date.now());
  }

  close(): void {
    clearInterval(this.timer);
    this.ready = false;
    this.socket.close();
  }

  announce(): void {
    const game = this.summary();
    if (game) this.shout({ vp: 1, t: 'game', game });
    else if (this.announced) this.shout({ vp: 1, t: 'gone', id: this.ownId });
    this.announced = !!game;
  }

  private shout(p: DiscoveryPacket): void {
    const to = new Set(['255.255.255.255']);
    for (const list of Object.values(networkInterfaces())) {
      for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) to.add(broadcastAddress(a.address, a.netmask));
    }
    for (const address of to) this.send(p, address, DISCOVERY_PORT);
  }

  private send(p: DiscoveryPacket, address: string, port: number): void {
    if (this.ready) this.socket.send(JSON.stringify(p), port, address, () => undefined);
  }
}
