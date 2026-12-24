/**
 * Web-Fassung (CrazyGames): `VAULT_EDITION=web` beim Bauen. Alle Waffen betäuben nur, Unbeteiligte kann man nicht treffen, kein Koop.
 * Überall sonst (private und veröffentlichte Fassung, Server, Tests) ist der Schalter aus, der Zweig fällt beim Bauen weg.
 */
declare const __VAULT_WEB__: boolean | undefined;
declare const __VAULT_ADS__: boolean | undefined;

export const WEB: boolean = typeof __VAULT_WEB__ === 'boolean' && __VAULT_WEB__;
/** Kostenlose Demo für Steam: `VAULT_EDITION=demo`. Drei Überfälle, die übrigen sind gar nicht erst im Paket. */
declare const __VAULT_DEMO__: boolean | undefined;
export const DEMO: boolean = typeof __VAULT_DEMO__ === 'boolean' && __VAULT_DEMO__;
export const DEMO_HEISTS: readonly string[] = ['s01-tankstelle', 's03-juwelier', 'm01-lindenhof'];
/** Werbung zwischen zwei Einsätzen: verlangt CrazyGames erst für den vollen Start, vorher ist sie verboten. */
export const ADS: boolean = typeof __VAULT_ADS__ === 'boolean' && __VAULT_ADS__;
