/** Bilder der Karten (Schnellstart, Ladebild). Aufgenommen mit `scripts/werbung/kartenbilder.js`. */
const PICTURES = import.meta.glob<string>('../assets/maps/*.avif', { eager: true, query: '?url', import: 'default' });

/** Adresse des Bildes oder leer, wenn es für die Karte keines gibt. */
export const mapPicture = (id: string): string => PICTURES[`../assets/maps/${id}.avif`] ?? '';
