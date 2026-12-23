import { deserialize } from '../../core/campaign';
import { DEFAULT_FIT, sanitizeFit, type CharacterFit } from '../../core/character';
import { VEHICLES, type VehicleId } from '../../core/headquarters';
import type { HeistSession } from '../../core/heist';
import type { KoopContribution } from '../../core/koopcampaign';
import { ATTACHMENTS, plainBuild, sanitizeBuilds, type WeaponBuild } from '../../core/weapons';

const CAMPAIGN_STORAGE_KEY = 'vaultprotocol.campaign';
const KOOP_FITS_KEY = 'vaultprotocol.koopFits';

/** Figuren der Mitspieler für den Neustart der Seite merken. */
export function setKoopFits(contributions: readonly (KoopContribution | undefined)[]): void {
  try {
    sessionStorage.setItem(KOOP_FITS_KEY, JSON.stringify(contributions.map((c) => (c?.fit ? sanitizeFit(c.fit) : null))));
  } catch {
    // privater Modus: ignoriert
  }
}

/** Optional `?fits=mask.outfit.accent.shoes.gloves.back,...` im Testmodus zum schnellen Prüfen mehrerer Koop-Figuren. */
function readTestFit(index: number): CharacterFit | null {
  try {
    if (typeof location === 'undefined') return null;
    const spec = new URLSearchParams(location.search).get('fits');
    if (!spec) return null;
    const parts = spec.split(',');
    const raw = parts[index];
    if (!raw) return null;
    const [mask, outfit, accent, shoes, gloves, back] = raw.split('.');
    return sanitizeFit({ mask, outfit, accent, shoes, gloves, back });
  } catch {
    return null;
  }
}

/** Ermittelt die Figur-Ausrüstung (`CharacterFit`) eines Koop-Mitspielers (`contributions[i].fit`, Fallback `DEFAULT_FIT`). */
export function resolveOperativeFit(operativeIndex: number): CharacterFit {
  try {
    const testFit = readTestFit(operativeIndex);
    if (testFit) return testFit;
    const vault = (globalThis as { __vault?: { contributions?: KoopContribution[] } }).__vault;
    const fromVault = vault?.contributions?.[operativeIndex]?.fit;
    if (fromVault) return sanitizeFit(fromVault);

    const raw = sessionStorage.getItem(KOOP_FITS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && parsed[operativeIndex] && typeof parsed[operativeIndex] === 'object') {
        return sanitizeFit(parsed[operativeIndex]);
      }
    }
  } catch {
    // Fallback unten
  }
  return { ...DEFAULT_FIT };
}

const KOOP_VEHICLE_KEY = 'vaultprotocol.koopVehicle';
/** Alle fahren mit dem Wagen des Gastgebers. */
export function setKoopVehicle(id: VehicleId | undefined): void {
  try {
    sessionStorage.setItem(KOOP_VEHICLE_KEY, id ?? 'kastenwagen');
  } catch {
    // privater Modus: Standardwagen
  }
}

const VALID_VEHICLES = new Set<string>(VEHICLES.map((v) => v.id));

/** Ermittelt das Flucht-Fahrzeug aus dem eigenen HQ bzw. dem Koop-Gastgeber (Standard: `kastenwagen`). */
export function resolveGetawayVehicleId(isKoop = false): VehicleId {
  try {
    if (typeof location !== 'undefined') {
      const param = new URLSearchParams(location.search).get('vehicle');
      if (param && VALID_VEHICLES.has(param)) return param as VehicleId;
    }
    if (isKoop) {
      const kv = sessionStorage.getItem(KOOP_VEHICLE_KEY);
      if (kv && VALID_VEHICLES.has(kv)) return kv as VehicleId;
      return 'kastenwagen';
    }
    const vault = (globalThis as { __vault?: { campaign?: { hq?: { vehicle?: string } } } }).__vault;
    const vv = vault?.campaign?.hq?.vehicle;
    if (vv && VALID_VEHICLES.has(vv)) return vv as VehicleId;

    const raw = localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (raw) {
      const hv = deserialize(raw).hq.vehicle;
      if (VALID_VEHICLES.has(hv)) return hv as VehicleId;
    }
  } catch {
    // Fallback
  }
  return 'kastenwagen';
}

/**
 * `?weapons=falke*@u-magma:scope3+suppressor~x.2.3,k9`: `*` = Mutation, `@` = Tarnung, `:` = Aufsätze, `~` = Zielbild (Form.Farbe.Größe).
 */
export function parseTestWeaponsParam(search = typeof location !== 'undefined' ? location.search : ''): WeaponBuild[] | null {
  const spec = new URLSearchParams(search).get('weapons');
  if (!spec) return null;
  return sanitizeBuilds(
    spec.split(',').map((part) => {
      const [front, sight] = part.split('~');
      const [head, parts = ''] = front.split(':');
      const [shape, color, size] = (sight ?? '').split('.');
      const [rawName, skinId] = head.split('@');
      const id = rawName.replace('*', '');
      const attachments = Object.fromEntries(
        parts.split(/[+ ]/).flatMap((p) => {
          const a = ATTACHMENTS.find((x) => x.id === p);
          return a ? [[a.slot, a.id]] : [];
        }),
      );
      return { id, attachments, skin: skinId || null, mutated: rawName.includes('*'), ...(sight ? { reticle: { shape, color: Number(color), size: Number(size) } } : {}) };
    }),
  );
}

/** Waffe in der Hand von Spieler `operativeIndex` samt Tarnung, Aufsätzen und Zielbild. */
export function resolveOperativeWeaponBuild(session: HeistSession, operativeIndex: number): WeaponBuild {
  const op = session.operatives[operativeIndex] ?? session.operatives[session.viewIndex];
  return op?.build ?? plainBuild(op?.state.weapon.id ?? 'k9');
}
