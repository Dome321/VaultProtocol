/** Verbindung zu Steam über steamworks.js (MIT). Läuft Steam nicht, bleibt das Spiel ganz normal spielbar.
 * Ohne die Steam-Einblendung im Bild: Die Schalter, die Electron dafür braucht, halbieren die Bildrate (gemessen 60 → 27 im Casino).
 * Einladen und Beitreten laufen deshalb über die Steam-Freundesliste. */
import { createRequire } from 'node:module';
import type { SteamLayer } from './steamLayer';

const require = createRequire(__filename);
export const CLOUD_FILE = 'spielstand.json';
/** Kennung eines Erfolgs bei Steam: nur Großbuchstaben und Unterstriche. */
export const steamName = (id: string): string => id.toUpperCase().replace(/[^A-Z0-9]/g, '_');

interface SteamId { steamId64: bigint }
interface Lobby {
  id: bigint;
  leave(): void;
  getMembers(): SteamId[];
  getOwner(): SteamId;
  setJoinable(on: boolean): boolean;
  getData(key: string): string | null;
  setData(key: string, value: string): boolean;
}
interface Client {
  localplayer: { getSteamId(): SteamId; getName(): string; setRichPresence(key: string, value?: string | null): void };
  apps: { currentGameLanguage(): string };
  achievement: { activate(id: string): boolean; isActivated(id: string): boolean };
  cloud: { isEnabledForAccount(): boolean; isEnabledForApp(): boolean; readFile(n: string): string; writeFile(n: string, c: string): boolean; fileExists(n: string): boolean; deleteFile(n: string): boolean };
  matchmaking: { createLobby(kind: number, max: number): Promise<Lobby>; joinLobby(id: bigint): Promise<Lobby> };
  networking: { sendP2PPacket(to: bigint, kind: number, data: Buffer): boolean; isP2PPacketAvailable(): number; readP2PPacket(size: number): { data: Buffer; steamId: SteamId }; acceptP2PSession(id: bigint): void };
  callback: { register(kind: number, fn: (v: never) => void): unknown };
}
interface Library {
  init(appId: number): Client;
  restartAppIfNecessary(appId: number): boolean;
}

const FRIENDS_ONLY = 1;
const RELIABLE = 2;
const P2P_REQUEST = 6;
const JOIN_REQUESTED = 8;

let lib: Library | null = null;
const library = (): Library => (lib ??= require('./steamworks/index.js') as Library);

/** Wurde das Spiel nicht aus Steam gestartet, startet Steam es neu (dann true: dieses Programm beenden). */
export const startedOutsideSteam = (appId: number): boolean => library().restartAppIfNecessary(appId);

/** `withCloud`: nur für Prüfungen mit einer fremden App-ID abgeschaltet. */
export function connectSteam(appId: number, withCloud = true): SteamLayer {
  const c = library().init(appId);
  const me = c.localplayer.getSteamId().steamId64;
  let lobby: Lobby | null = null;
  /** Wächst mit jedem Öffnen und Verlassen: eine verspätete Antwort gehört dann zu einer alten Lobby. */
  let turn = 0;
  const quiet = <T>(fn: () => T, or: T): T => {
    try {
      return fn();
    } catch (e) {
      console.error('Steam:', e);
      return or;
    }
  };
  const members = (): bigint[] => quiet(() => lobby?.getMembers().map((m) => m.steamId64) ?? [], []);
  const inLobby = (id: bigint): boolean => id !== me && members().includes(id);
  const leave = (): void => {
    turn++;
    const old = lobby;
    lobby = null;
    if (!old) return;
    quiet(() => old.leave(), undefined);
    quiet(() => c.localplayer.setRichPresence('connect', null), undefined);
  };
  c.callback.register(P2P_REQUEST, (v: { remote: bigint }) => {
    if (inLobby(v.remote)) c.networking.acceptP2PSession(v.remote);
  });
  const cloud = withCloud && quiet(() => c.cloud.isEnabledForAccount() && c.cloud.isEnabledForApp(), false);

  return {
    id: String(me),
    name: c.localplayer.getName(),
    language: quiet(() => c.apps.currentGameLanguage(), ''),
    unlock: (ids) => {
      for (const id of ids) quiet(() => c.achievement.isActivated(steamName(id)) || c.achievement.activate(steamName(id)), false);
    },
    readCloud: () => (cloud ? quiet(() => (c.cloud.fileExists(CLOUD_FILE) ? c.cloud.readFile(CLOUD_FILE) : null), null) : null),
    writeCloud: (text) => {
      if (cloud) quiet(() => (text === null ? c.cloud.fileExists(CLOUD_FILE) && c.cloud.deleteFile(CLOUD_FILE) : c.cloud.writeFile(CLOUD_FILE, text)), false);
    },
    openLobby: async (build) => {
      leave();
      const mine = turn;
      const l = await c.matchmaking.createLobby(FRIENDS_ONLY, 4);
      if (turn !== mine) return l.leave();
      lobby = l;
      l.setData('build', build);
      // Damit „Spiel beitreten“ auch geht, wenn der Freund das Spiel noch gar nicht offen hat
      c.localplayer.setRichPresence('connect', `+connect_lobby ${l.id}`);
    },
    setJoinable: (on) => void quiet(() => lobby?.setJoinable(on), false),
    joinLobby: async (id) => {
      leave();
      const mine = turn;
      const l = await c.matchmaking.joinLobby(BigInt(id));
      if (turn !== mine) {
        l.leave();
        throw new Error('überholt');
      }
      lobby = l;
      return { owner: String(l.getOwner().steamId64), build: l.getData('build') ?? '' };
    },
    leaveLobby: leave,
    member: (id) => inLobby(BigInt(id)),
    onJoin: (fn) => void c.callback.register(JOIN_REQUESTED, (v: { lobby_steam_id: bigint }) => fn(String(v.lobby_steam_id))),
    send: (to, data) => quiet(() => c.networking.sendP2PPacket(BigInt(to), RELIABLE, Buffer.from(data.buffer, data.byteOffset, data.byteLength)), false),
    poll: (fn) => quiet(() => {
      for (let n = 0, size = c.networking.isP2PPacketAvailable(); size > 0 && n < 500; n++, size = c.networking.isP2PPacketAvailable()) {
        const p = c.networking.readP2PPacket(size);
        fn(String(p.steamId.steamId64), p.data);
      }
    }, undefined),
  };
}
