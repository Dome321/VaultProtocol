/**
 * Brücke zum eigenen Programm (Steam-Fassung). Fehlt sie, läuft das Spiel in einem gewöhnlichen Browser.
 * Bewusst keine eigene Bau-Fassung: Dasselbe Spiel rechnet in beiden gleich, also können beide zusammen spielen.
 */
export interface DesktopBridge {
  /** Mit Steam verbunden? */
  steam: boolean;
  /** Name bei Steam. */
  name: string;
  /** Kennung dieses Programmstarts: So lange lebt auch der eingebaute Server mit seiner Partie. */
  run: string;
  /** Anschluss des eingebauten Koop-Servers. */
  port: number;
  /** Kennungen aller erreichten Erfolge melden. */
  achieve(ids: readonly string[]): void;
  /** Spielstand sichern (Datei auf diesem PC und Steam-Cloud); null löscht. */
  save(json: string | null): void;
  /** Steam-Freundesliste öffnen; dort lädt man zum Spiel ein. */
  friends(): void;
  /** Läuft beim Gastgeber unter dieser Adresse dieselbe Fassung? */
  probe(address: string): Promise<'same' | 'other' | 'none'>;
  /** Shop-Seite der Vollversion bei Steam; null = noch keine. */
  store: (() => void) | null;
  setFullscreen(on: boolean): void;
  quit(): void;
  /** Meldungen, z. B. wenn das Beitreten nicht klappt. */
  onNotice(fn: (text: string) => void): void;
  /** Vor dem Schließen: letzte Gelegenheit zu sichern. */
  onClosing(fn: () => void): void;
}

/** Füllt das Fenster gerade den ganzen Bildschirm? (F11 und Alt+Enter schalten am Menü vorbei um.) */
export const isFullscreen = (): boolean => innerWidth >= screen.width && innerHeight >= screen.height;

export const desktop: DesktopBridge | null = (globalThis as { vaultDesktop?: DesktopBridge }).vaultDesktop ?? null;
