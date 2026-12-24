import { describe, expect, it, vi } from 'vitest';
import { Portal, pullSave, SAVE_SLOT, type PortalSdk } from './portal';

class Store implements Storage {
  private readonly m = new Map<string, string>();
  constructor(init: Record<string, string> = {}) { for (const [k, v] of Object.entries(init)) this.m.set(k, v); }
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

function fakeSdk(cloud: Record<string, string> = {}) {
  const log: string[] = [];
  let settings: ((s: { muteAudio?: boolean }) => void) | undefined;
  const sdk: PortalSdk = {
    init: async () => undefined, environment: 'crazygames',
    game: {
      loadingStart: () => log.push('laden'), loadingStop: () => log.push('geladen'), gameplayStart: () => log.push('spiel'), gameplayStop: () => log.push('pause'),
      settings: { muteAudio: false }, addSettingsChangeListener: (fn) => { settings = fn; },
    },
    data: { getItem: (k) => cloud[k] ?? null, setItem: (k, v) => { cloud[k] = v; }, removeItem: (k) => { delete cloud[k]; } },
    ad: { requestAd: (_k, cb) => { cb.adStarted(); log.push('werbung'); cb.adFinished(); } },
  };
  return { sdk, log, cloud, mute: (on: boolean) => settings?.({ muteAudio: on }) };
}

describe('CrazyGames-Anbindung', () => {
  it('meldet Laden und Spielen je einmal, auch wenn die Schnittstelle erst später da ist', () => {
    const p = new Portal();
    const f = fakeSdk();
    p.load(true);
    p.attach(f.sdk, new Store());
    p.load(false);
    p.play(true);
    p.play(true);
    p.play(false);
    expect(f.log).toEqual(['laden', 'geladen', 'spiel', 'pause']);
  });

  it('speichert nur bei Änderungen und lässt Grafikstufe und fremde Einträge weg', () => {
    const store = new Store({ 'vaultprotocol.campaign': 'a', 'vp.quality': 'low', fremd: 'x' });
    const p = new Portal();
    const f = fakeSdk();
    p.attach(f.sdk, store);
    store.setItem('vaultprotocol.campaign', 'b');
    p.keep();
    expect(JSON.parse(f.cloud[SAVE_SLOT]).items).toEqual({ 'vaultprotocol.campaign': 'b' });
    delete f.cloud[SAVE_SLOT];
    p.keep();
    expect(f.cloud[SAVE_SLOT]).toBeUndefined();
  });

  it('holt beim nächsten Start nach, was beim Schließen liegen blieb, aber lädt kein leeres Spiel hoch', () => {
    const store = new Store({ 'vaultprotocol.campaign': 'a' });
    const first = new Portal();
    first.attach(fakeSdk().sdk, store);
    first.keep();
    const calm = fakeSdk();
    const second = new Portal();
    second.attach(calm.sdk, store);
    second.keep();
    expect(calm.cloud[SAVE_SLOT]).toBeUndefined();
    store.setItem('vaultprotocol.campaign', 'b');
    const late = fakeSdk();
    const third = new Portal();
    third.attach(late.sdk, store);
    third.keep();
    expect(late.cloud[SAVE_SLOT]).toContain('"b"');
    const empty = fakeSdk();
    const fresh = new Portal();
    fresh.attach(empty.sdk, new Store({ 'vaultprotocol.settings': '{}' }));
    fresh.keep();
    expect(empty.cloud[SAVE_SLOT]).toBeUndefined();
  });

  it('der neuere Stand gewinnt, kaputte Daten ändern nichts', () => {
    const store = new Store({ 'vaultprotocol.campaign': 'alt', 'vaultprotocol.savedAt': '100', 'vp.quality': 'low' });
    expect(pullSave('{kaputt', store)).toBe(false);
    expect(pullSave(JSON.stringify({ at: 50, items: { 'vaultprotocol.campaign': 'älter' } }), store)).toBe(false);
    expect(store.getItem('vaultprotocol.campaign')).toBe('alt');
    expect(pullSave(JSON.stringify({ at: 200, items: { 'vaultprotocol.campaign': 'neu', fremd: 'x' } }), store)).toBe(true);
    expect(store.getItem('vaultprotocol.campaign')).toBe('neu');
    expect(store.getItem('fremd')).toBeNull();
    expect(store.getItem('vp.quality')).toBe('low');
  });

  it('schaltet den Ton auf Wunsch der Seite und während der Werbung aus', async () => {
    const p = new Portal();
    const f = fakeSdk();
    const heard: boolean[] = [];
    p.onMute = (off) => heard.push(off);
    p.attach(f.sdk, new Store());
    f.mute(true);
    f.mute(false);
    await p.request(f.sdk);
    expect(heard).toEqual([true, false, true, false]);
  });

  it('bleibt nie an der Werbung hängen und zeigt ohne Freischaltung keine', async () => {
    vi.useFakeTimers();
    const p = new Portal();
    const f = fakeSdk();
    f.sdk.ad.requestAd = () => undefined;
    p.attach(f.sdk, new Store());
    const done = vi.fn();
    void p.request(f.sdk).then(done);
    await vi.advanceTimersByTimeAsync(7000);
    expect(done).toHaveBeenCalled();
    vi.useRealTimers();
    await p.ad();
    expect(f.log).not.toContain('werbung');
  });

  it('läuft weiter, wenn die Schnittstelle Fehler wirft', () => {
    const p = new Portal();
    const f = fakeSdk();
    f.sdk.data.getItem = () => { throw new Error('gesperrt'); };
    f.sdk.game.gameplayStart = () => { throw new Error('kaputt'); };
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    expect(() => { p.attach(f.sdk, new Store()); p.play(true); p.play(false); }).not.toThrow();
  });
});
