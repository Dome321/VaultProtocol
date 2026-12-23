import type { LootBag } from './heist';
import { distanceXZ, vec3, wrapAngle, type Vec3 } from './math';

export type CartKind = 'shopping' | 'handtruck' | 'luggage' | 'roll' | 'folding';

/** Name (Akkusativ, „… schieben“) und Platz für Taschen. */
export const CART_KINDS: Record<CartKind, { name: string; room: number }> = {
  shopping: { name: 'Einkaufswagen', room: 3 },
  handtruck: { name: 'Sackkarre', room: 2 },
  luggage: { name: 'Gepäckwagen', room: 4 },
  roll: { name: 'Rollwagen', room: 4 },
  folding: { name: 'Klappwagen', room: 2 },
};

export interface CartSpawn {
  kind: CartKind;
  /** Ungefähre Stelle; der Wagen sucht sich daneben den nächsten freien Platz. */
  x: number;
  y?: number;
  z: number;
  yaw?: number;
}

/** Welche Karten eigene Wagen haben. */
export const MISSION_CARTS: Record<string, readonly CartSpawn[]> = {
  's02-supermarkt': [{ kind: 'shopping', x: -4, z: 2 }, { kind: 'shopping', x: 5, z: 3 }],
  's05-elektromarkt': [{ kind: 'handtruck', x: 3, z: 15.5 }],
  's07-stadtbank': [{ kind: 'roll', x: -8, z: 14.5 }],
  's08-depot': [{ kind: 'roll', x: 2, z: 19 }, { kind: 'handtruck', x: -10, z: 19 }],
  's09-hotel': [{ kind: 'luggage', x: 8.9, z: 7.2 }],
  'm09-muenzamt': [{ kind: 'roll', x: 13, z: 8 }],
  'm10-reserve': [{ kind: 'roll', x: 18, z: 1 }],
};

/** Kaufbare Ausrüstung: steht am Startpunkt bereit. */
export const FOLDING_CART = 'faltwagen';

export interface Cart {
  id: string;
  kind: CartKind;
  pos: Vec3;
  yaw: number;
  bags: LootBag[];
  /** Index des Spielers, der ihn schiebt. */
  by: number | null;
  /** Gefahrene Strecke seit dem letzten Rollgeräusch. */
  rolled: number;
  /** Zeit bis zur nächsten Tasche beim Ausladen. */
  unload: number;
}

/** Abstand Spieler – Wagenmitte beim Schieben und halbe Länge des Wagens. */
export const CART_REACH = 0.95;
export const CART_HALF = 0.42;
export const CART_WIDTH = 0.56;
/** So nah muss man zum Anfassen oder Beladen stehen. */
export const CART_RANGE = 1.9;
const TURN = 3.4;
/** Prüfpunkte vor und hinter der Mitte: Das Wegenetz hält selbst schon 35 cm Abstand zu Wänden. */
const PROBE = 0.16;
/** Höchster Absatz, über den er rollt. Treppen sind steiler. */
const STEP = 0.1;

export interface CartGround {
  isWalkable(p: Vec3): boolean;
  groundY(p: Vec3): number;
}

const ahead = (p: Vec3, yaw: number, d: number): Vec3 => vec3(p.x - Math.sin(yaw) * d, p.y, p.z - Math.cos(yaw) * d);

/** Passt der Wagen hier hin: ganz auf begehbarem, ebenem Boden, also in keiner Wand, geschlossenen Tür oder Treppe? */
export function cartFits(nav: CartGround, pos: Vec3, yaw: number, others: readonly Cart[] = []): boolean {
  const y = nav.groundY(pos);
  for (const d of [-PROBE, 0, PROBE]) {
    const p = ahead(vec3(pos.x, y, pos.z), yaw, d);
    if (!nav.isWalkable(p) || Math.abs(nav.groundY(ahead(p, yaw, Math.sign(d) * (CART_HALF - PROBE))) - y) > STEP) return false;
  }
  return others.every((o) => distanceXZ(o.pos, pos) > 0.95 || Math.abs(o.pos.y - y) > 1.5);
}

/** So weit darf der Wagen je Schritt ausweichen, wenn er eine Ecke streift. */
export const CART_DODGE = TURN / 60;

/** Lage des Wagens vor einem Spieler. */
export function cartBefore(player: Vec3, yaw: number, nav: CartGround): Vec3 {
  const p = ahead(player, yaw, CART_REACH);
  return vec3(p.x, nav.groundY(p), p.z);
}

/** Einen Schritt mitführen. false = kommt nicht mit (klemmt). */
export function followPlayer(cart: Cart, player: Vec3, yaw: number, dt: number, nav: CartGround, others: readonly Cart[]): boolean {
  const turn = Math.max(-TURN * dt, Math.min(TURN * dt, wrapAngle(yaw - cart.yaw)));
  for (const a of [cart.yaw + turn, cart.yaw, cart.yaw + CART_DODGE, cart.yaw - CART_DODGE]) {
    const pos = cartBefore(player, a, nav);
    if (Math.abs(pos.y - cart.pos.y) > STEP || !cartFits(nav, pos, a, others)) continue;
    cart.rolled += distanceXZ(pos, cart.pos);
    cart.pos = pos;
    cart.yaw = wrapAngle(a);
    return true;
  }
  return false;
}

/** Nächster freier Stellplatz um eine Stelle, rundum mit Platz zum Vorbeigehen. */
export function parkingSpot(nav: CartGround, at: Vec3, yaw: number, others: readonly Cart[]): Vec3 | null {
  for (let r = 0; r <= 6; r += 0.4) {
    const n = r === 0 ? 1 : 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = vec3(at.x + Math.sin(a) * r, at.y, at.z + Math.cos(a) * r);
      p.y = nav.groundY(p);
      if (Math.abs(p.y - at.y) > 1 || !cartFits(nav, p, yaw, others)) continue;
      const free = [0, 1, 2, 3, 4, 5, 6, 7].every((k) => nav.isWalkable(ahead(p, (k * Math.PI) / 4, 0.75)));
      if (free) return p;
    }
  }
  return null;
}
