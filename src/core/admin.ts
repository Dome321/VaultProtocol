/**
 * Admin-Eingriffe in eine laufende Koop-Mission (Ausbau E4). Sie ändern nur die Mission und sind mit ihr vorbei:
 * nie Geld, Besitz oder Fortschritt. Ein Einsatz mit Eingriff wird deshalb nicht in den Spielstand gebucht.
 * Der Server hängt die Befehle an einen Tick, damit alle Rechner sie im selben Schritt ausführen.
 */
export type AdminMissionCommand =
  /** Heilen und wiederbeleben; `slot: null` = alle. */
  | { k: 'heal'; slot: number | null }
  | { k: 'ammo'; slot: number | null }
  | { k: 'god'; slot: number | null; on: boolean }
  /** Lauftempo: 1 normal bis 2 doppelt. */
  | { k: 'speed'; slot: number | null; factor: number }
  /** Wachen und Polizei einfrieren. */
  | { k: 'freeze'; on: boolean }
  | { k: 'cameras'; on: boolean }
  | { k: 'power'; on: boolean }
  | { k: 'alarm' }
  | { k: 'clearPolice' }
  | { k: 'openDoors' }
  | { k: 'objective'; id: string }
  | { k: 'getaway' }
  /** Je fünf Kabelbinder und Münzen dazu (nur für diesen Einsatz). */
  | { k: 'supplies' };

/** Prüft einen Befehl aus dem Netz. null = unbrauchbar. */
export function sanitizeAdminCommand(raw: unknown): AdminMissionCommand | null {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>;
  const slotOk = r.slot === null || (Number.isInteger(r.slot) && (r.slot as number) >= 0 && (r.slot as number) < 4);
  const slot = r.slot as number | null;
  switch (r.k) {
    case 'heal':
    case 'ammo':
      return slotOk ? { k: r.k, slot } : null;
    case 'god':
      return slotOk && typeof r.on === 'boolean' ? { k: 'god', slot, on: r.on } : null;
    case 'speed':
      return slotOk && typeof r.factor === 'number' && r.factor >= 1 && r.factor <= 2 ? { k: 'speed', slot, factor: r.factor } : null;
    case 'freeze':
    case 'cameras':
    case 'power':
      return typeof r.on === 'boolean' ? { k: r.k, on: r.on } : null;
    case 'objective':
      return typeof r.id === 'string' && r.id.length <= 60 ? { k: 'objective', id: r.id } : null;
    case 'alarm':
    case 'clearPolice':
    case 'openDoors':
    case 'getaway':
    case 'supplies':
      return { k: r.k };
    default:
      return null;
  }
}
