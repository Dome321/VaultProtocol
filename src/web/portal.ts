/**
 * Spielstand und Zustand für die Plattform, auf der das Spiel läuft: CrazyGames (Web) oder das eigene Programm (Steam, `src/desktop.ts`).
 * Verbindung zu CrazyGames (SDK v3, https://docs.crazygames.com/sdk/intro/).
 * Alles hier ist verzichtbar: Ohne SDK, mit Werbeblocker oder ohne Netz läuft das Spiel genauso, der Spielstand bleibt dann im Browser.
 */
import { hashSeed } from '../core/math';
import { ADS } from '../edition';

export interface PortalSdk {
  init(): Promise<void>;
  environment: string;
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    settings?: { muteAudio?: boolean };
    addSettingsChangeListener?(fn: (s: { muteAudio?: boolean }) => void): void;
  };
  data: { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
  user?: { systemInfo?: { locale?: string } };
  ad: { requestAd(kind: 'midgame' | 'rewarded', cb: { adStarted(): void; adFinished(): void; adError(e: unknown): void }): void };
}

export const SAVE_SLOT = 'save';
const STAMP = 'vaultprotocol.savedAt';
/** Was mitwandert: Spielstand, Einstellungen, Pläne. Nicht die Grafikstufe, die gehört zum Gerät, und nicht die laufende Partie. */
const SYNCED = /^vaultprotocol\.(?!(savedAt|savedSum|koopLast)$)/;

/** Prüfsumme des zuletzt gesicherten Stands: Daran fällt beim nächsten Start auf, was beim Schließen liegen blieb. */
const SUM = 'vaultprotocol.savedSum';
const sumOf = (json: string): string => `${json.length}-${hashSeed(json)}`;

interface Snapshot { at: number; items: Record<string, string> }

function own(store: Storage): Record<string, string> {
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((k) => SYNCED.test(k)).sort();
  return Object.fromEntries(keys.map((k) => [k, store.getItem(k)!]));
}

function parse(json: string | null): Snapshot | null {
  try {
    const s = JSON.parse(json ?? 'null') as Snapshot | null;
    return s && typeof s.at === 'number' && s.items && typeof s.items === 'object' ? s : null;
  } catch {
    return null;
  }
}

/** Neuerer Stand gewinnt. Liefert true, wenn der Stand aus dem Konto übernommen wurde. */
export function pullSave(json: string | null, store: Storage): boolean {
  const cloud = parse(json);
  if (!cloud || cloud.at <= Number(store.getItem(STAMP) ?? 0)) return false;
  for (const k of Object.keys(own(store))) store.removeItem(k);
  for (const [k, v] of Object.entries(cloud.items)) if (SYNCED.test(k) && typeof v === 'string') store.setItem(k, v);
  store.setItem(STAMP, String(cloud.at));
  store.setItem(SUM, sumOf(JSON.stringify(own(store))));
  return true;
}

export class Portal {
  private sdk: PortalSdk | null = null;
  private store: Storage | null = null;
  private playing = false;
  private loading = false;
  private sent = '';
  private muteSetting = false;
  private inAd = false;
  /** Ton aus, weil die Seite es verlangt oder Werbung läuft. */
  onMute: (off: boolean) => void = () => undefined;

  get ready(): boolean {
    return this.sdk !== null;
  }
  get locale(): string | undefined {
    return this.sdk?.user?.systemInfo?.locale;
  }
  get muted(): boolean {
    return this.muteSetting || this.inAd;
  }

  attach(sdk: PortalSdk, store: Storage): void {
    this.sdk = sdk;
    this.store = store;
    this.safe(() => pullSave(sdk.data.getItem(SAVE_SLOT), store));
    const now = JSON.stringify(own(store));
    // Ein leeres Spiel (neues Gerät) ist nichts, was in die Cloud gehört
    this.sent = !store.getItem('vaultprotocol.campaign') || store.getItem(SUM) === sumOf(now) ? now : '';
    this.safe(() => {
      this.muteSetting = !!sdk.game.settings?.muteAudio;
      sdk.game.addSettingsChangeListener?.((s) => {
        this.muteSetting = !!s.muteAudio;
        this.onMute(this.muted);
      });
    });
    if (this.loading) this.safe(() => sdk.game.loadingStart());
  }

  load(on: boolean): void {
    if (on === this.loading) return;
    this.loading = on;
    this.safe(() => (on ? this.sdk?.game.loadingStart() : this.sdk?.game.loadingStop()));
  }

  /** Spielt gerade jemand (kein Menü, keine Pause, keine Abrechnung)? */
  play(on: boolean): void {
    if (on === this.playing) return;
    this.playing = on;
    this.safe(() => (on ? this.sdk?.game.gameplayStart() : this.sdk?.game.gameplayStop()));
    if (!on) this.keep();
  }

  /** Spielstand ins Konto des Spielers legen, falls sich etwas geändert hat. */
  keep(): void {
    this.safe(() => {
      const store = this.store;
      if (!store || !this.sdk) return;
      const items = own(store);
      const json = JSON.stringify(items);
      if (json === this.sent) return;
      this.sent = json;
      const at = Date.now();
      store.setItem(STAMP, String(at));
      store.setItem(SUM, sumOf(json));
      this.sdk.data.setItem(SAVE_SLOT, JSON.stringify({ at, items } satisfies Snapshot));
    });
  }

  forget(): void {
    this.safe(() => this.sdk?.data.removeItem(SAVE_SLOT));
  }

  /** Werbung zwischen zwei Einsätzen; ohne Freischaltung oder bei jedem Fehler geht es sofort weiter. */
  ad(): Promise<void> {
    const sdk = this.sdk;
    if (!ADS || !sdk) return Promise.resolve();
    return this.request(sdk);
  }

  request(sdk: PortalSdk): Promise<void> {
    return new Promise((done) => {
      let started = false;
      const end = () => {
        this.inAd = false;
        this.onMute(this.muted);
        done();
      };
      // Meldet sich niemand, soll das Spiel nicht hängen
      setTimeout(() => !started && end(), 6000);
      try {
        sdk.ad.requestAd('midgame', {
          adStarted: () => {
            started = this.inAd = true;
            this.onMute(true);
          },
          adFinished: end,
          adError: end,
        });
      } catch {
        end();
      }
    });
  }

  private safe(fn: () => unknown): void {
    try {
      fn();
    } catch (e) {
      console.info('Plattform:', e);
    }
  }
}

export const portal = new Portal();
