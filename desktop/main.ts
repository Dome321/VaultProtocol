/**
 * Eigenes Programm für Steam: Fenster, eingebauter Koop-Server und Steam in einem. Läuft ohne Internet und ohne Steam.
 * Das Spiel liegt unter vault://localhost/ – eine feste Herkunft, damit der Spielstand nie am Anschluss des Servers hängt.
 */
import { app, BrowserWindow, dialog, ipcMain, Menu, powerSaveBlocker, protocol, shell } from 'electron';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { WebSocket } from 'ws';
import { startHost, type GameHost } from '../server/host';
import { pickSave, savedAt } from '../src/web/savePick';
import { Tunnel, type Link, type TunnelHub } from '../src/net/tunnel';
import { connectSteam, startedOutsideSteam } from './steam';
import { fakeSteam } from './steamFake';
import type { SteamLayer } from './steamLayer';
import ids from './steam.json';

declare const __TESTING__: boolean;
declare const __DEMO__: boolean;

const HOME = 'vault://localhost/';
const DEMO_PROFILE = (__TESTING__ && process.env.VAULT_DEMO_HOME) || join(app.getPath('appData'), 'Vault Protocol Demo');
const PROFILE = (__TESTING__ && process.env.VAULT_HOME) || (__DEMO__ ? DEMO_PROFILE : join(app.getPath('appData'), 'Vault Protocol'));
mkdirSync(PROFILE, { recursive: true });
app.setPath('userData', PROFILE);
app.setAppUserModelId('VaultProtocol');

const appId = Number((__TESTING__ && process.env.VAULT_APP_ID) || (__DEMO__ ? ids.demoAppId : ids.appId));
const SAVE = join(PROFILE, 'spielstand.json');
/** Zeitstempel des Cloud-Stands, den dieser PC zuletzt gesehen hat. */
const SEEN = join(PROFILE, 'cloud.txt');
const WINDOW = join(PROFILE, 'fenster.json');
const readText = (file: string): string | null => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
};
/** Erst daneben schreiben, dann tauschen: Ein Absturz mittendrin lässt den alten Stand heil. */
const writeText = (file: string, text: string): void => {
  writeFileSync(`${file}.neu`, text);
  renameSync(`${file}.neu`, file);
};
const lobbyFrom = (argv: readonly string[]): string | null => {
  const i = argv.indexOf('+connect_lobby');
  return i >= 0 && /^\d{1,20}$/.test(argv[i + 1] ?? '') ? argv[i + 1] : null;
};

protocol.registerSchemesAsPrivileged([{ scheme: 'vault', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('force_high_performance_gpu');

let steam: SteamLayer | null = null;
let leaving = false;
const RUN = randomUUID();

function openSteam(): void {
  if (__TESTING__ && process.env.VAULT_FAKE_STEAM) {
    steam = fakeSteam(process.env.VAULT_FAKE_STEAM, process.env.VAULT_FAKE_DIR ?? dirname(PROFILE));
    return;
  }
  if (!appId) return;
  try {
    if (!__TESTING__ && startedOutsideSteam(appId)) {
      leaving = true;
      return;
    }
    steam = connectSteam(appId, !(__TESTING__ && process.env.VAULT_APP_ID));
  } catch (e) {
    console.error('Ohne Steam weiter:', e);
  }
}

async function run(): Promise<void> {
  if (!app.requestSingleInstanceLock()) return app.quit();
  openSteam();
  if (leaving) return app.quit();
  const german = steam?.language ? steam.language === 'german' : null;
  if (german !== null) app.commandLine.appendSwitch('lang', german ? 'de' : 'en-US');
  await app.whenReady();
  Menu.setApplicationMenu(null);

  /** Leitungen des Spiels auf diesem PC zu einem Freund. */
  const lines = new Set<WebSocket>();
  let tunnel: Tunnel | null = null;
  /** Gastgeber oder Gast einer Steam-Lobby? */
  let role: 'host' | 'guest' | null = null;
  let guestUntil = 0;
  let inLobby = '';
  let host: GameHost;
  try {
    host = await startHost({
      root: join(__dirname, 'dist'), port: Number(process.env.VAULT_PORT ?? 8080), quiet: true, bans: join(PROFILE, 'gesperrt.json'),
      upgrade: (path, ws) => {
        const friend = /^\/steam\/(\d{1,20})\/(\d{1,20})$/.exec(path);
        const near = /^\/lan\/([\w.\-[\]:]{1,260})$/.exec(path);
        if (friend && steam && tunnel) void connectFriend(steam, tunnel, friend[1], friend[2], ws);
        else if (near) connectLan(near[1], ws);
        else return false;
        return true;
      },
    });
  } catch (e) {
    dialog.showErrorBox('Vault Protocol', String(e));
    return app.exit(1);
  }

  if (steam) {
    const s = steam;
    const line = new Tunnel(s, host.hub as unknown as TunnelHub, (id) => s.member(id));
    tunnel = line;
    setInterval(() => {
      s.poll((from, data) => line.receive(from, data));
      line.tick();
    }, 4);
    // Steam-Lobby folgt der Crew: auf, sobald hier jemand ein Spiel eröffnet, zu, wenn alle weg sind
    let room = true;
    let pause = 0;
    setInterval(() => {
      const n = host.hub.occupied;
      const now = Date.now();
      if (lines.size) guestUntil = Math.max(guestUntil, now + 20_000);
      if (role === 'guest' && now > guestUntil) {
        role = null;
        s.leaveLobby();
      }
      // Während des Beitritts sitzt die eigene Seite noch kurz in der eigenen Crew
      if (role === 'guest') return;
      if (n > 0 && role === null && now > pause) {
        role = 'host';
        room = true;
        s.openLobby(host.build).then(() => console.info('Steam-Lobby offen')).catch((e: unknown) => {
          console.error('Steam-Lobby:', e);
          pause = Date.now() + 5000;
          if (role === 'host') role = null;
        });
      } else if (n === 0 && role === 'host') {
        role = null;
        s.leaveLobby();
      }
      if (role === 'host' && room !== n < 4) s.setJoinable((room = n < 4));
    }, 400);
  }

  /** Lobby eines Freundes betreten. Wirft, wenn es sie nicht mehr gibt oder er eine andere Fassung spielt. */
  const enter = async (s: SteamLayer, lobby: string): Promise<string> => {
    role = 'guest';
    guestUntil = Date.now() + 30_000;
    try {
      const l = await s.joinLobby(lobby);
      if (l.build !== host.build && l.owner !== s.id) throw new Error('version');
      inLobby = lobby;
      return l.owner;
    } catch (e) {
      s.leaveLobby();
      role = null;
      inLobby = '';
      throw e;
    }
  };

  /** Leitung ins Heimnetz: Die Seite selbst darf nur mit dem eigenen Rechner sprechen. */
  const connectLan = (address: string, ws: WebSocket): void => {
    const far = new WebSocket(`ws://${address}/ws`, { handshakeTimeout: 5000, headers: { origin: 'http://localhost' } });
    const early: string[] = [];
    ws.on('message', (d) => (far.readyState === far.OPEN ? far.send(String(d)) : early.push(String(d))));
    far.on('open', () => early.splice(0).forEach((m) => far.send(m)));
    far.on('message', (d) => ws.readyState === ws.OPEN && ws.send(String(d)));
    far.on('close', () => ws.close());
    far.on('error', () => ws.close());
    ws.on('close', () => far.terminate());
    ws.on('error', () => ws.terminate());
  };

  const connectFriend = async (s: SteamLayer, t: Tunnel, id: string, lobby: string, ws: WebSocket): Promise<void> => {
    lines.add(ws);
    let heard = false;
    let tries = 0;
    let link: Link | null = null;
    const early: string[] = [];
    const call = (): void => {
      tries++;
      const l = t.call(id);
      link = l;
      for (const m of early) l.write(m);
      l.onText = (text) => {
        heard = true;
        if (ws.readyState === ws.OPEN) ws.send(text);
      };
      // Der Gastgeber sieht den Beitritt bei Steam manchmal erst einen Augenblick später
      l.onClose = () => (l !== link ? undefined : !heard && tries < 8 && ws.readyState === ws.OPEN ? setTimeout(call, 700) : ws.close());
      setTimeout(() => !heard && l === link && !l.closed && tries < 8 && l.end(), 2500);
    };
    ws.on('message', (d) => {
      const m = String(d);
      if (!heard) early.push(m);
      link?.write(m);
      link?.flush();
    });
    ws.on('close', () => {
      lines.delete(ws);
      tries = 99;
      link?.end();
    });
    ws.on('error', () => ws.terminate());
    // Nach einem Neustart oder Absturz sitzt man nicht mehr in der Lobby
    if (inLobby !== lobby || !s.member(id)) {
      try {
        await enter(s, lobby);
      } catch (e) {
        console.error('Lobby:', e);
        return ws.close();
      }
    }
    if (ws.readyState === ws.OPEN) call();
  };

  protocol.handle('vault', async (req) => {
    const path = decodeURIComponent(new URL(req.url).pathname);
    const json = (v: unknown): Response => new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    // Wer nach Spielen sucht oder eines eröffnet, will ins Heimnetz: erst jetzt den Anschluss öffnen
    if (path === '/games.json' || path === '/lan.json') {
      await host.openLan().catch((e: unknown) => console.error(e));
      return json(path === '/lan.json' ? host.lan() : host.games());
    }
    const f = host.read(path);
    if (!f) return new Response('', { status: 404 });
    return new Response(new Uint8Array(f.data), { headers: { 'content-type': f.type, 'cache-control': 'no-cache' } });
  });

  const kept = JSON.parse(readText(WINDOW) ?? '{}') as { fullscreen?: boolean };
  /** Prüfungen laufen außerhalb des Bildschirms, damit sie niemanden stören, der gerade am PC sitzt. */
  const aside = __TESTING__ && !!process.env.VAULT_ASIDE;
  const win = new BrowserWindow({
    ...(aside ? { x: -6000, y: 0, skipTaskbar: true, focusable: false } : {}),
    width: 1280, height: 720, minWidth: 800, minHeight: 450, show: false, backgroundColor: '#141516', title: 'Vault Protocol',
    fullscreen: !aside && (kept.fullscreen ?? true), autoHideMenuBar: true, icon: join(__dirname, 'spiel.ico'),
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false, devTools: __TESTING__ },
  });
  const web = win.webContents;
  const setFullscreen = (on: boolean): void => {
    win.setFullScreen(on);
    writeText(WINDOW, JSON.stringify({ fullscreen: on }));
  };
  const notice = (text: string): void => web.send('vault:notice', text);

  // Das Fenster zeigt nur das Spiel, nie eine fremde Seite
  web.setWindowOpenHandler(() => ({ action: 'deny' }));
  web.on('will-navigate', (e, url) => !url.startsWith(HOME) && e.preventDefault());
  const allowed = new Set(['pointerLock', 'fullscreen', 'clipboard-sanitized-write', 'keyboardLock']);
  web.session.setPermissionRequestHandler((_w, p, done) => done(allowed.has(p)));
  web.session.setPermissionCheckHandler((_w, p) => allowed.has(p));
  web.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown' || i.isAutoRepeat || !(i.code === 'F11' || (i.code === 'Enter' && i.alt))) return;
    e.preventDefault();
    setFullscreen(!win.isFullScreen());
  });
  // Chromium schreibt den Speicher der Seite sonst erst nach Minuten auf die Platte: Ein Absturz würde die letzte Beute kosten
  setInterval(() => !win.isDestroyed() && web.session.flushStorageData(), 5000);
  let crashes = 0;
  web.on('render-process-gone', (_e, d) => {
    console.error('Spiel abgestürzt:', d.reason);
    if (d.reason === 'clean-exit') return;
    if (++crashes > 2) {
      dialog.showErrorBox('Vault Protocol', app.getLocale().startsWith('de') ? 'Das Spiel ist mehrmals abgestürzt. Aktualisiere den Grafiktreiber und starte es neu.' : 'The game crashed several times. Update your graphics driver and start it again.');
      return app.exit(1);
    }
    void win.loadURL(HOME);
  });

  // ── Brücke ──
  let first = true;
  const own = (e: { senderFrame: { url: string } | null }): boolean => !!e.senderFrame?.url.startsWith(HOME);
  ipcMain.on('vault:start', (e) => {
    if (first) {
      // Nur beim Programmstart vergleichen: Danach ist der Stand auf diesem PC der jüngste
      first = false;
      const cloud = steam?.readCloud() ?? null;
      // Neu gekaufte Vollversion: weiterspielen, wo die Demo aufgehört hat
      const local = readText(SAVE) ?? (cloud === null && !__DEMO__ ? readText(join(DEMO_PROFILE, 'spielstand.json')) : null);
      const r = pickSave(local, cloud, Number(readText(SEEN) ?? 0), Date.now());
      if (r.lost) writeText(join(PROFILE, 'spielstand-verworfen.json'), r.lost);
      if (r.save) writeText(SAVE, r.save);
      if (cloud) writeText(SEEN, String(savedAt(cloud)));
    }
    e.returnValue = own(e) ? { save: readText(SAVE), steam: !!steam, name: steam?.name ?? '', run: RUN, port: host.port, store: __DEMO__ && ids.appId > 0 } : null;
  });
  ipcMain.on('vault:save', (e, json) => {
    e.returnValue = true;
    if (!own(e)) return;
    try {
      if (typeof json === 'string') writeText(SAVE, json);
      else if (existsSync(SAVE)) rmSync(SAVE);
    } catch (err) {
      console.error('Sichern:', err);
    }
    if (!steam) return;
    steam.writeCloud(typeof json === 'string' ? json : null);
    writeText(SEEN, String(savedAt(typeof json === 'string' ? json : null)));
  });
  ipcMain.on('vault:achieve', (e, list) => own(e) && Array.isArray(list) && steam?.unlock(list.filter((x): x is string => typeof x === 'string')));
  ipcMain.on('vault:friends', (e) => own(e) && steam && !(__TESTING__ && process.env.VAULT_ASIDE) && void shell.openExternal('steam://open/friends'));
  ipcMain.handle('vault:probe', async (e, address) => {
    if (!own(e) || typeof address !== 'string' || !/^[\w.\-[\]:]{1,260}$/.test(address)) return 'none';
    try {
      const r = (await (await fetch(`http://${address}/games.json`, { signal: AbortSignal.timeout(4000) })).json()) as { build?: string };
      return r.build === host.build ? 'same' : 'other';
    } catch {
      return 'none';
    }
  });
  ipcMain.on('vault:fullscreen', (e, on) => own(e) && setFullscreen(on === true));
  ipcMain.on('vault:store', (e) => own(e) && void shell.openExternal(`steam://store/${ids.appId}`));
  ipcMain.on('vault:quit', (e) => own(e) && close());

  let closing = false;
  const finish = (): void => {
    if (!win.isDestroyed()) win.destroy();
    tunnel?.close();
    steam?.leaveLobby();
    host.close();
    app.quit();
    // Steam hält Programme sonst manchmal offen
    setTimeout(() => app.exit(0), 1500);
  };
  /** Dem Spiel Zeit geben, den Stand zu sichern; antwortet es nicht, geht es trotzdem zu. */
  const close = (): void => {
    if (closing) return;
    closing = true;
    web.send('vault:closing');
    setTimeout(finish, 1200);
  };
  ipcMain.on('vault:closed', (e) => own(e) && closing && finish());
  win.on('close', (e) => {
    e.preventDefault();
    close();
  });
  app.on('window-all-closed', () => undefined);

  // ── Einladungen ──
  const join_ = async (lobby: string): Promise<void> => {
    if (!steam) return;
    const de = german ?? app.getLocale().startsWith('de');
    try {
      const owner = await enter(steam, lobby);
      if (owner !== steam.id) await win.loadURL(`${HOME}?koop&steam=${owner}&lobby=${lobby}`);
    } catch (e) {
      console.error('Beitreten:', e);
      if (e instanceof Error && e.message === 'version') notice(de ? 'Dein Freund hat eine andere Spielversion. Startet Steam neu, damit beide aktualisieren.' : 'Your friend has a different version of the game. Restart Steam so both of you update.');
      else notice(de ? 'Das Spiel deines Freundes ist nicht mehr offen.' : "Your friend's game is no longer open.");
    }
  };
  steam?.onJoin((lobby) => {
    win.focus();
    void join_(lobby);
  });
  app.on('second-instance', (_e, argv) => {
    if (win.isMinimized()) win.restore();
    win.focus();
    const lobby = lobbyFrom(argv);
    if (lobby) void join_(lobby);
  });

  powerSaveBlocker.start('prevent-display-sleep');
  win.once('ready-to-show', () => (aside ? win.showInactive() : win.show()));
  await win.loadURL(HOME + (__TESTING__ ? (process.env.VAULT_QUERY ?? '') : ''));
  const invited = lobbyFrom(process.argv);
  if (invited) void join_(invited);
}

void run().catch((e: unknown) => {
  dialog.showErrorBox('Vault Protocol', String(e));
  app.exit(1);
});
