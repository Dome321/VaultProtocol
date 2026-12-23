/**
 * Koop-Server für das Heimnetz (docs/koop_bauplan.md, K4).
 * Liefert das gebaute Spiel (dist/) aus und verteilt über /ws die Eingaben (Lockstep).
 * Start: `npm run host` → Adresse aus der Konsole an die Mitspieler geben.
 */
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { isLoopback, isPrivateAddress, sortLanAddresses } from '../src/net/address';
import type { ClientMessage } from '../src/net/lockstep';
import { Discovery } from './discovery';
import { RelayHub, type PeerOrigin } from '../src/net/relayhub';

const PORT = Number(process.env.PORT ?? 8080);
const ROOT = resolve(import.meta.dirname, '..', 'dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
};

if (!existsSync(join(ROOT, 'index.html'))) {
  console.error('dist/ fehlt – bitte zuerst `npm run build` (oder `npm run host`, das baut automatisch).');
  process.exit(1);
}

/** Die Startseite nennt die Prüfsummen aller Spieldateien: gleiche Seite = gleiche Fassung. */
const BUILD = createHash('sha1').update(readFileSync(join(ROOT, 'index.html'))).digest('hex').slice(0, 12);

const lanAddresses = (): string[] =>
  sortLanAddresses(
    Object.entries(networkInterfaces()).flatMap(([name, list]) =>
      (list ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, address: a.address }))),
  );

const http = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/lan.json') {
    // Lobby zeigt dem Gastgeber die Adresse für Mitspieler (statt „localhost“)
    res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
    // Heimnetz-Adressen gehen nur den Gastgeber etwas an
    res.end(JSON.stringify((originOf(req).local ? lanAddresses() : []).map((ip) => `http://${ip}:${PORT}/?koop`)));
    return;
  }
  if (url.pathname === '/games.json') {
    // Offene Spiele im Heimnetz; geht nur Geräte aus diesem Netz etwas an
    const near = isPrivateAddress(originOf(req).address);
    res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ build: BUILD, games: near ? discovery.list() : [] }));
    return;
  }
  // Pfad bleibt innerhalb von dist/
  let path = '/';
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    // ungültige Kodierung (z. B. "/%") → Startseite statt Serverabsturz
  }
  const rel = normalize(path).replace(/^([/\\])+/, '');
  let file = resolve(ROOT, rel || 'index.html');
  if (!file.startsWith(ROOT + sep) || !existsSync(file) || statSync(file).isDirectory()) file = join(ROOT, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
  createReadStream(file).pipe(res);
});

const hub = new RelayHub();
// Passwort vorab setzen geht auch: PASSWORT=… vor dem Start; sonst im Admin-Menü der Lobby
hub.setPassword(process.env.PASSWORT ?? null);

const SERVER_ID = randomUUID();
const discovery = new Discovery(SERVER_ID, () => {
  const s = hub.summary();
  return s && { id: SERVER_ID, build: BUILD, port: PORT, ...s };
});

/** Sperrliste neben dem Server, damit sie einen Neustart übersteht. */
const BANS = resolve(import.meta.dirname, 'gesperrt.json');
try {
  if (existsSync(BANS)) hub.loadBans(JSON.parse(readFileSync(BANS, 'utf8')));
} catch {
  console.error('  gesperrt.json ist unlesbar und wird ignoriert.');
}
hub.onBans = (bans) => {
  try {
    writeFileSync(BANS, JSON.stringify(bans, null, 2));
  } catch {
    console.error('  Sperrliste konnte nicht gespeichert werden (Ordner schreibgeschützt?).');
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

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 256 * 1024, verifyClient: ({ req }: { req: IncomingMessage }) => sameOrigin(req) });
wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
  const id = hub.connect((m) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m)), originOf(req), () => ws.close());
  if (id === null) {
    ws.close();
    return;
  }
  ws.on('message', (data) => {
    try {
      hub.message(id, JSON.parse(String(data)) as ClientMessage);
    } catch {
      // kaputte Nachricht ignorieren
    }
  });
  ws.on('close', () => hub.close(id));
  ws.on('error', () => ws.terminate()); // defekter Netzwerkrahmen darf den Server nicht beenden
});

// Nachzügler (Alt+Tab, WLAN-Ruckler) dürfen die Crew nicht einfrieren
setInterval(() => hub.poll(), 15);

http.on('error', (e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE' ? `\n  Port ${PORT} ist belegt – läuft das Spiel schon in einem anderen Fenster?\n` : e);
  process.exit(1);
});

http.listen(PORT, '0.0.0.0', () => {
  const ips = lanAddresses();
  console.log('\n  VAULT PROTOCOL – Koop-Server läuft\n');
  console.log('  Nur EINER startet dieses Fenster. Alle anderen öffnen im Browser seine Adresse:\n');
  ips.forEach((ip, i) => console.log(`  ${i === 0 ? 'Für Mitspieler: ' : '  (sonst diese) '} http://${ip}:${PORT}/?koop`));
  console.log(`\n  Auf diesem PC:    http://localhost:${PORT}/`);
  console.log('\n  Beenden mit Strg+C.\n');
});
