import type { PacketWire } from '../src/net/tunnel';

export interface LobbyInfo {
  /** Steam-Kennung des Gastgebers. */
  owner: string;
  /** Spielfassung des Gastgebers. */
  build: string;
}

/** Was das Spiel von Steam braucht. Umgesetzt in `steam.ts`, für Tests nachgebaut in `steamFake.ts`. */
export interface SteamLayer extends PacketWire {
  readonly id: string;
  readonly name: string;
  /** Sprache, die der Spieler bei Steam für das Spiel gewählt hat („german“, „english“ …). */
  readonly language: string;
  unlock(ids: readonly string[]): void;
  readCloud(): string | null;
  writeCloud(text: string | null): void;
  /** Eigene Lobby für Freunde öffnen. */
  openLobby(build: string): Promise<void>;
  setJoinable(on: boolean): void;
  joinLobby(id: string): Promise<LobbyInfo>;
  leaveLobby(): void;
  /** Sitzt dieser Freund in der Lobby? */
  member(id: string): boolean;
  onJoin(fn: (lobby: string) => void): void;
  /** Angekommene Pakete abholen. */
  poll(fn: (from: string, data: Uint8Array) => void): void;
}
