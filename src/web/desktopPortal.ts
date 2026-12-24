import type { DesktopBridge } from '../desktop';
import { portal, type PortalSdk } from './portal';

const NAME_KEY = 'vaultprotocol.koopName';

/** Spiel an das eigene Programm anschließen: Spielstand sichern, Meldungen zeigen, Namen von Steam übernehmen. */
export function attachDesktop(bridge: DesktopBridge, notice: (text: string) => void): void {
  const none = () => undefined;
  const sdk: PortalSdk = {
    init: () => Promise.resolve(), environment: 'desktop',
    game: { loadingStart: none, loadingStop: none, gameplayStart: none, gameplayStop: none },
    // Geholt hat den neueren Stand schon das Programm, bevor das Spiel geladen wurde (`desktop/preload.ts`)
    data: { getItem: () => null, setItem: (_k, json) => bridge.save(json), removeItem: () => bridge.save(null) },
    ad: { requestAd: (_k, cb) => cb.adError(null) },
  };
  if (bridge.name && !localStorage.getItem(NAME_KEY)) localStorage.setItem(NAME_KEY, bridge.name.slice(0, 20));
  portal.attach(sdk, localStorage);
  portal.keep();
  bridge.onNotice(notice);
  bridge.onClosing(() => portal.keep());
  // Ein Absturz soll höchstens eine halbe Minute kosten
  setInterval(() => portal.keep(), 30_000);
}
