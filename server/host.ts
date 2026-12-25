/**
 * Koop-Server (docs/koop_bauplan.md, K4): liefert das gebaute Spiel aus und verteilt über /ws die Eingaben (Lockstep).
 * Er läuft eigenständig (`relay.ts`, Paket und `npm run host`) und im eigenen Programm für Steam (`desktop/main.ts`).
 */
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { isLoopback, isPrivateAddress, sortLanAddresses } from '../src/net/address';
import type { ClientMessage } from '../src/net/lockstep';
import { Discovery } from './discovery';
import { FloodGate } from '../src/net/flood';
import type { FoundGame } from '../src/net/gamelist';
import { RelayHub, type PeerOrigin } from '../src/net/relayhub';

export interface HostOptions {
  /** Ordner mit dem gebauten Spiel. */
  root: string;
  port: number;
  /** Im eigenen Programm: zuerst nur für diesen PC, für das Heimnetz erst mit `openLan`. */
  quiet?: boolean;
  /** Datei für die Sperrliste. */
  bans: string;
  password?: string | null;
  /** Meldungen für den Gastgeber (Konsole). */
  warn?: (de: string, english: string) => void;
  /** Meldungen des Spiels an das Startprogramm (`src/ui/exe.ts`), nur von diesem PC. */
  signal?: (what: 'start' | 'quit', value: string) => void;
  /** Weitere Wege in die Lobby, z. B. der Tunnel über Steam. */
  upgrade?: (path: string, ws: WebSocket) => boolean;
}

export interface GameHost {
  hub: RelayHub;
  /** Kennung der Spielfassung; nur gleiche Fassungen rechnen gleich. */
  build: string;
  port: number;
  openLan(): Promise<void>;
  /** Adressen für Mitspieler im Heimnetz. */
  lan(): string[];
  games(): { build: string; games: FoundGame[] };
  /** Datei des Spiels lesen (für das eigene Programm, ohne Umweg über das Netz). */
  read(path: string): { data: Buffer; type: string } | null;
  close(): void;
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm',
  '.png': 'image/png', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
};

/** Startet den Server. Der Rückgabewert führt zur Lobby (`hub`) für alles, was nicht über das Netz kommt. */
export async function startHost(opts: HostOptions): Promise<GameHost> {
  const ROOT = resolve(opts.root);
  let PORT = opts.port;
  const warn = opts.warn ?? ((de: string) => console.error(de));
  const unpacked = new Map<string, Buffer>();
  /** Im weitergegebenen Paket liegt das Spiel nur mit Brotli gepackt da (`….js.br`). */
  function unpack(file: string): Buffer | null {
    const known = unpacked.get(file);
    if (known) return known;
    if (existsSync(file) || !existsSync(`${file}.br`)) return null;
    const data = brotliDecompressSync(readFileSync(`${file}.br`));
    unpacked.set(file, data);
    return data;
  }

  /** Die Startseite nennt die Prüfsummen aller Spieldateien: gleiche Seite = gleiche Fassung. */
  const BUILD = createHash('sha1').update(readFileSync(join(ROOT, 'index.html'))).digest('hex').slice(0, 12);

  const lanAddresses = (): string[] =>
    sortLanAddresses(
      Object.entries(networkInterfaces()).flatMap(([name, list]) =>
        (list ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, address: a.address }))),
    );

  const answer = (req: IncomingMessage, res: ServerResponse): void => {
    // Unbrauchbare Adressen (z. B. "//") dürfen den Server nicht beenden
    let pathname = '/';
    try {
      pathname = new URL(req.url ?? '/', 'http://x').pathname;
    } catch {
      // → Startseite
    }
    if (pathname === '/lan.json') {
      // Lobby zeigt dem Gastgeber die Adresse für Mitspieler (statt „localhost“)
      res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
      // Heimnetz-Adressen gehen nur den Gastgeber etwas an
      res.end(JSON.stringify((originOf(req).local ? lanAddresses() : []).map((ip) => `http://${ip}:${PORT}/?koop`)));
      return;
    }
    if (pathname === '/games.json') {
      // Offene Spiele im Heimnetz; geht nur Geräte aus diesem Netz etwas an
      const near = isPrivateAddress(originOf(req).address);
      res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ build: BUILD, games: near ? discovery?.list() ?? [] : [] }));
      return;
    }
    if (req.method === 'POST' && (pathname === '/start' || pathname === '/quit')) {
      // Nur die eigene Seite darf das: Eine fremde Webseite im selben Browser nennt eine andere Herkunft
      const own = originOf(req).local && req.headers.origin === `http://${req.headers.host}`;
      if (own) opts.signal?.(pathname === '/quit' ? 'quit' : 'start', (req.url ?? '').split('?')[1] ?? '');
      res.writeHead(own ? 204 : 403).end();
      return;
    }
    // Eigenes Programm: Das Spiel kommt dort aus dem Paket. Nach außen gibt es nur Spielsuche und Lobby
    if (opts.quiet) {
      res.writeHead(404).end();
      return;
    }
    // Pfad bleibt innerhalb von dist/
    let path = '/';
    try {
      path = decodeURIComponent(pathname);
    } catch {
      // ungültige Kodierung (z. B. "/%") → Startseite statt Serverabsturz
    }
    const rel = normalize(path).replace(/^([/\\])+/, '');
    let file = resolve(ROOT, rel || 'index.html');
    const packed = file.startsWith(ROOT + sep) ? unpack(file) : null;
    if (packed) {
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(packed);
      return;
    }
    if (!file.startsWith(ROOT + sep) || !existsSync(file) || statSync(file).isDirectory()) {
      // Fehlende Spieldatei ehrlich melden: eine Startseite an ihrer Stelle ergibt nur rätselhafte Folgefehler
      if (extname(file) && extname(file) !== '.html') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Datei nicht gefunden');
        return;
      }
      file = join(ROOT, 'index.html');
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    createReadStream(file).on('error', () => res.destroy()).pipe(res);
  };

  const hub = new RelayHub();
  hub.setPassword(opts.password ?? null);

  const SERVER_ID = randomUUID();
  let discovery: Discovery | null = null;

  /** Sperrliste neben dem Server, damit sie einen Neustart übersteht. */
  const BANS = opts.bans;
  try {
    if (existsSync(BANS)) hub.loadBans(JSON.parse(readFileSync(BANS, 'utf8')));
  } catch {
    warn('  gesperrt.json ist unlesbar und wird ignoriert.', '  gesperrt.json (ban list) is unreadable and will be ignored.');
  }
  hub.onBans = (bans) => {
    try {
      writeFileSync(BANS, JSON.stringify(bans, null, 2));
    } catch {
      warn('  Sperrliste konnte nicht gespeichert werden (Ordner schreibgeschützt?).', '  The ban list could not be saved (is the folder read-only?).');
    }
  };

  /** Eigene Adressen dieses PCs (auch wer sich selbst über die LAN-Adresse öffnet, ist der Gastgeber). */
  const ownAddresses = (): string[] => Object.values(networkInterfaces()).flatMap((list) => (list ?? []).map((a) => a.address));

  /**
   * Herkunft einer Verbindung. Admin wird nur, wer von diesem PC kommt UND die Seite unter einer Adresse dieses PCs geöffnet hat.
   * Das zweite verhindert, dass eine fremde Webseite im Browser des Gastgebers oder ein Tunnel-Dienst Admin-Rechte bekommt.
   */
  function originOf(req: IncomingMessage): PeerOrigin {
    const address = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
    const own = ownAddresses();
    let host = '';
    try {
      host = new URL(`http://${req.headers.host ?? ''}`).hostname;
    } catch {
      // unbrauchbarer Host-Kopf → nicht lokal
    }
    const forwarded = ['x-forwarded-for', 'x-real-ip', 'forwarded', 'cf-connecting-ip'].some((h) => h in req.headers);
    const local = !forwarded && (isLoopback(address) || address === '::1' || own.includes(address)) && (isLoopback(host) || own.includes(host.replace(/^\[|\]$/g, '')));
    return { address, local };
  }

  /**
   * Nur Seiten, die von diesem Server kommen, dürfen sich verbinden (sonst könnte jede Webseite mitspielen).
   * Ausnahme: das Spiel auf dem PC eines Mitspielers (dort läuft es unter „localhost“). Fremde Webseiten haben nie diese Herkunft.
   */
  function sameOrigin(req: IncomingMessage): boolean {
    if (!req.headers.origin) return true; // kein Browser
    try {
      const origin = new URL(req.headers.origin);
      return origin.host === req.headers.host || isLoopback(origin.hostname);
    } catch {
      return false;
    }
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    let path = '';
    try {
      path = new URL(req.url ?? '/', 'http://x').pathname;
    } catch {
      // unbrauchbare Adresse → abweisen
    }
    if (path !== '/ws') {
      // Nur das Spiel auf diesem PC darf die Leitung eines Freundes benutzen
      if (!originOf(req).local || !opts.upgrade?.(path, ws)) ws.close();
      return;
    }
    const id = hub.connect((m) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m)), originOf(req), () => ws.close());
    if (id === null) {
      ws.close();
      return;
    }
    const flood = new FloodGate();
    ws.on('message', (data) => {
      if (!flood.pass(Date.now())) {
        ws.terminate();
        return;
      }
      try {
        hub.message(id, JSON.parse(String(data)) as ClientMessage);
      } catch {
        // kaputte Nachricht ignorieren
      }
    });
    // Abgerissenes WLAN meldet sich nicht ab: ohne Lebenszeichen gilt die Verbindung nach 6 s als weg, dann ist der Platz frei
    let alive = Date.now();
    ws.on('pong', () => (alive = Date.now()));
    const beat = setInterval(() => (Date.now() - alive > 6000 ? ws.terminate() : ws.ping()), 2000);
    ws.on('close', () => {
      clearInterval(beat);
      hub.close(id);
    });
    ws.on('error', () => ws.terminate()); // defekter Netzwerkrahmen darf den Server nicht beenden
  });

  // Nachzügler (Alt+Tab, WLAN-Ruckler) dürfen die Crew nicht einfrieren
  const beat = setInterval(() => hub.poll(), 15);

  const servers: Server[] = [];
  const serve = (address: string, port: number): Promise<number> => new Promise((ok, no) => {
    const http = createServer(answer);
    http.on('upgrade', (req, socket, head) => {
      if (!sameOrigin(req)) return void socket.destroy();
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    });
    http.once('error', no);
    http.listen(port, address, () => {
      http.off('error', no);
      http.on('error', (e) => console.error(e));
      servers.push(http);
      ok((http.address() as AddressInfo).port);
    });
  });
  let opening: Promise<void> | null = null;
  /** Für das Heimnetz öffnen. Erst dann fragt die Windows-Firewall, wer allein spielt, sieht die Frage nie. */
  const openLan = (): Promise<void> => (opening ??= (async () => {
    PORT = await serve('0.0.0.0', opts.port).catch((e: NodeJS.ErrnoException) => {
      if (!opts.quiet || e.code !== 'EADDRINUSE') throw e;
      return serve('0.0.0.0', 0);
    });
    discovery = new Discovery(SERVER_ID, () => {
      const s = hub.summary();
      return s && { id: SERVER_ID, build: BUILD, port: PORT, ...s };
    });
  })());
  const close = (): void => {
    clearInterval(beat);
    discovery?.close();
    for (const c of wss.clients) c.terminate();
    for (const s of servers) {
      s.closeAllConnections();
      s.close();
    }
  };
  let localPort = 0;
  try {
    if (opts.quiet) localPort = await serve('127.0.0.1', 0);
    else await openLan();
  } catch (e) {
    close();
    throw e;
  }

  return {
    hub, build: BUILD, port: localPort || PORT, openLan,
    lan: () => lanAddresses().map((ip) => `http://${ip}:${PORT}/?koop`),
    games: () => ({ build: BUILD, games: discovery?.list() ?? [] }),
    read: (path) => {
      const file = resolve(ROOT, normalize(path).replace(/^([/\\])+/, '') || 'index.html');
      if (!file.startsWith(ROOT + sep)) return null;
      const data = unpack(file) ?? (existsSync(file) && statSync(file).isFile() ? readFileSync(file) : null);
      return data && { data, type: TYPES[extname(file)] ?? 'application/octet-stream' };
    },
    close,
  };
}
