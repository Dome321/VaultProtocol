import { gateOpen } from './levelgate';
import {
  attachmentById, bySlot, fits, isMelee, MAX_GUNS, plainBuild, reticleOf, sanitizeReticle, skinOf, skinsFor, weaponById, WEAPONS,
  type AttachmentId, type AttachmentSlot, type Reticle, type WeaponBuild, type WeaponId,
} from './weapons';

/**
 * Waffenkammer: was der Spieler besitzt, angebaut und dabeihat (Teil des Spielstands).
 * Alle Käufe laufen über `Wallet`, damit sie ohne Kampagne testbar sind. Fehlschläge ändern nichts.
 */
export interface OwnedWeapon {
  /** Gekaufte Aufsätze (gelten nur für diese Waffe). */
  attachments: AttachmentId[];
  fitted: Partial<Record<AttachmentSlot, AttachmentId>>;
  skins: string[];
  skin: string | null;
  mutation: boolean;
  mutationOn: boolean;
  reticle?: Reticle;
}

export interface ArsenalState {
  weapons: Partial<Record<WeaponId, OwnedWeapon>>;
  /** Schusswaffen, die mit in den Einsatz gehen (1 bis `MAX_GUNS`). */
  carry: WeaponId[];
  /** Mitgenommenes Messer. */
  melee: WeaponId | null;
}

export interface Wallet {
  balance: number;
  /** Punkte des Spielers: manche Waffen gibt es erst ab einer Stufe. */
  xp?: number;
}

export type PurchaseResult = 'ok' | 'insufficientFunds' | 'alreadyOwned' | 'notOwned' | 'doesNotFit' | 'locked' | 'unknown';

const fresh = (): OwnedWeapon => ({ attachments: [], fitted: {}, skins: [], skin: null, mutation: false, mutationOn: false });

export const newArsenal = (): ArsenalState => ({ weapons: { k9: fresh() }, carry: ['k9'], melee: null });

function pay(w: Wallet, price: number): boolean {
  if (w.balance < price) return false;
  w.balance -= price;
  return true;
}

/** Gekaufte Waffen kommen gleich mit, solange noch Platz ist. */
export function buyWeapon(w: Wallet, a: ArsenalState, id: string): PurchaseResult {
  const def = weaponById(id);
  if (!def) return 'unknown';
  if (a.weapons[def.id]) return 'alreadyOwned';
  if (!gateOpen(w.xp, def.id)) return 'locked';
  if (!pay(w, def.price)) return 'insufficientFunds';
  a.weapons[def.id] = fresh();
  if (!isMelee(def.id) || !a.melee) takeAlong(a, def.id);
  return 'ok';
}

export const isCarried = (a: ArsenalState, id: WeaponId): boolean => a.melee === id || a.carry.includes(id);

/** Waffe einpacken; ein Messer ersetzt das bisherige. */
export function takeAlong(a: ArsenalState, id: string): 'ok' | 'full' | 'notOwned' {
  const def = weaponById(id);
  if (!def || !a.weapons[def.id]) return 'notOwned';
  if (isMelee(def.id)) a.melee = def.id;
  else if (!a.carry.includes(def.id)) {
    if (a.carry.length >= MAX_GUNS) return 'full';
    a.carry = [...a.carry, def.id].sort(bySlot);
  }
  return 'ok';
}

/** Waffe zu Hause lassen; die letzte Schusswaffe bleibt immer dabei. */
export function leaveHome(a: ArsenalState, id: string): boolean {
  if (a.melee === id) {
    a.melee = null;
    return true;
  }
  if (a.carry.length < 2 || !a.carry.includes(id as WeaponId)) return false;
  a.carry = a.carry.filter((x) => x !== id);
  return true;
}

const off = (price: number, discount: number) => Math.round(price * (1 - Math.min(0.9, Math.max(0, discount))));

/** `discount` 0..1: z. B. durch die Werkbank im Hauptquartier. */
export function buyAttachment(w: Wallet, a: ArsenalState, weapon: string, id: string, discount = 0): PurchaseResult {
  const def = weaponById(weapon);
  const att = attachmentById(id);
  if (!def || !att) return 'unknown';
  const own = a.weapons[def.id];
  if (!own) return 'notOwned';
  if (!fits(def, att)) return 'doesNotFit';
  if (own.attachments.includes(att.id)) return 'alreadyOwned';
  if (!pay(w, off(att.price, discount))) return 'insufficientFunds';
  own.attachments.push(att.id);
  own.fitted[att.slot] = att.id;
  return 'ok';
}

/** Aufsatz anbauen; ist er schon dran, wird er abgenommen. */
export function toggleAttachment(a: ArsenalState, weapon: string, id: string): boolean {
  const own = a.weapons[weapon as WeaponId];
  const att = attachmentById(id);
  if (!own || !att || !own.attachments.includes(att.id)) return false;
  if (own.fitted[att.slot] === att.id) delete own.fitted[att.slot];
  else own.fitted[att.slot] = att.id;
  return true;
}

export function buySkin(w: Wallet, a: ArsenalState, weapon: string, skin: string): PurchaseResult {
  const def = weaponById(weapon);
  const s = def && skinOf(def.id, skin);
  if (!def || !s) return 'unknown';
  const own = a.weapons[def.id];
  if (!own) return 'notOwned';
  if (own.skins.includes(s.id)) return 'alreadyOwned';
  if (!pay(w, s.price)) return 'insufficientFunds';
  own.skins.push(s.id);
  own.skin = s.id;
  return 'ok';
}

/** Tarnung wählen (null = Werkszustand). */
export function selectSkin(a: ArsenalState, weapon: string, skin: string | null): boolean {
  const own = a.weapons[weapon as WeaponId];
  if (!own || (skin !== null && !own.skins.includes(skin))) return false;
  own.skin = skin;
  return true;
}

export function buyMutation(w: Wallet, a: ArsenalState, weapon: string): PurchaseResult {
  const def = weaponById(weapon);
  if (!def) return 'unknown';
  const own = a.weapons[def.id];
  if (!own) return 'notOwned';
  if (own.mutation) return 'alreadyOwned';
  if (!pay(w, def.mutation.price)) return 'insufficientFunds';
  own.mutation = true;
  own.mutationOn = true;
  return 'ok';
}

export function toggleMutation(a: ArsenalState, weapon: string): boolean {
  const own = a.weapons[weapon as WeaponId];
  if (!own?.mutation) return false;
  own.mutationOn = !own.mutationOn;
  return true;
}

export function buildOf(a: ArsenalState, id: WeaponId): WeaponBuild {
  const own = a.weapons[id];
  if (!own) return plainBuild(id);
  return { id, attachments: { ...own.fitted }, skin: own.skin, mutated: own.mutation && own.mutationOn, ...(own.reticle ? { reticle: { ...own.reticle } } : {}) };
}

/** Waffen für den Einsatz: Hauptwaffen, Seitenwaffen, Messer. */
export function equippedBuilds(a: ArsenalState): WeaponBuild[] {
  return [...a.carry, ...(a.melee ? [a.melee] : [])].map((id) => buildOf(a, id));
}

// ── Warenkorb ────────────────────────────────────────────────────────────────

/** Etwas, das für die gewünschte Zusammenstellung noch fehlt. */
export interface CartItem {
  weapon: WeaponId;
  kind: 'weapon' | 'attachment' | 'skin' | 'mutation';
  /** Aufsatz oder Tarnung, sonst die Waffe selbst. */
  id: string;
  name: string;
  price: number;
}

/**
 * Der Warenkorb ist die Differenz zwischen Wunsch und Besitz: Der Spieler baut in der Werkstatt frei zusammen,
 * bezahlt wird am Ende alles, was er davon noch nicht hat.
 */
export function cartFor(a: ArsenalState, wishes: readonly WeaponBuild[], discount = 0): CartItem[] {
  const out: CartItem[] = [];
  for (const b of wishes) {
    const def = weaponById(b.id);
    if (!def) continue;
    const own = a.weapons[b.id];
    if (!own) out.push({ weapon: b.id, kind: 'weapon', id: b.id, name: def.name, price: def.price });
    for (const slot of def.slots) {
      const att = attachmentById(b.attachments[slot] ?? '');
      if (att && att.slot === slot && fits(def, att) && !own?.attachments.includes(att.id)) {
        out.push({ weapon: b.id, kind: 'attachment', id: att.id, name: att.name, price: off(att.price, discount) });
      }
    }
    const skin = skinOf(b.id, b.skin);
    if (skin && !own?.skins.includes(skin.id)) out.push({ weapon: b.id, kind: 'skin', id: skin.id, name: skin.name, price: skin.price });
    if (b.mutated && !own?.mutation) out.push({ weapon: b.id, kind: 'mutation', id: b.id, name: def.mutation.name, price: def.mutation.price });
  }
  return out;
}

export const cartTotal = (items: readonly CartItem[]): number => items.reduce((sum, i) => sum + i.price, 0);

/** Alles aus dem Warenkorb kaufen und genau so anbauen. Reicht das Geld nicht für alles, passiert nichts. */
export function checkout(w: Wallet, a: ArsenalState, wishes: readonly WeaponBuild[], discount = 0): PurchaseResult {
  const items = cartFor(a, wishes, discount);
  if (items.some((i) => i.kind === 'weapon' && !gateOpen(w.xp, i.id))) return 'locked';
  if (w.balance < cartTotal(items)) return 'insufficientFunds';
  for (const i of items) {
    if (i.kind === 'weapon') buyWeapon(w, a, i.id);
    else if (i.kind === 'attachment') buyAttachment(w, a, i.weapon, i.id, discount);
    else if (i.kind === 'skin') buySkin(w, a, i.weapon, i.id);
    else buyMutation(w, a, i.weapon);
  }
  for (const b of wishes) applyOwned(a, b);
  return 'ok';
}

/** Von der Zusammenstellung alles übernehmen, was der Spieler schon besitzt (kostet nichts). */
export function applyOwned(a: ArsenalState, b: WeaponBuild): void {
  const own = a.weapons[b.id];
  const def = weaponById(b.id);
  if (!own || !def) return;
  for (const slot of def.slots) {
    const id = b.attachments[slot];
    if (!id) delete own.fitted[slot];
    else if (own.attachments.includes(id)) own.fitted[slot] = id;
  }
  if (b.skin === null || own.skins.includes(b.skin)) own.skin = b.skin;
  if (own.mutation) own.mutationOn = b.mutated;
  if (b.reticle) own.reticle = { ...reticleOf(b) };
}

/** Spielstand lesen: nur Bekanntes, die K9 gehört immer dazu. */
export function sanitizeArsenal(raw: unknown): ArsenalState {
  const out = newArsenal();
  const r = (typeof raw === 'object' && raw ? raw : {}) as { weapons?: unknown; carry?: unknown; melee?: unknown; primary?: unknown; sidearm?: unknown };
  const given = (typeof r.weapons === 'object' && r.weapons ? r.weapons : {}) as Record<string, unknown>;
  for (const def of WEAPONS) {
    const g = given[def.id] as Partial<OwnedWeapon> | undefined;
    if (!g || typeof g !== 'object') continue;
    const own = fresh();
    const list = Array.isArray(g.attachments) ? g.attachments : [];
    for (const id of new Set(list)) {
      const att = typeof id === 'string' ? attachmentById(id) : undefined;
      if (att && fits(def, att)) own.attachments.push(att.id);
    }
    for (const id of Object.values((typeof g.fitted === 'object' && g.fitted) || {})) {
      const att = typeof id === 'string' ? attachmentById(id) : undefined;
      if (att && own.attachments.includes(att.id)) own.fitted[att.slot] = att.id;
    }
    own.skins = skinsFor(def.id).map((s) => s.id).filter((id) => Array.isArray(g.skins) && g.skins.includes(id));
    own.skin = typeof g.skin === 'string' && own.skins.includes(g.skin) ? g.skin : null;
    own.mutation = g.mutation === true;
    own.mutationOn = own.mutation && g.mutationOn !== false;
    const reticle = sanitizeReticle(g.reticle);
    if (reticle) own.reticle = reticle;
    out.weapons[def.id] = own;
  }
  const has = (id: unknown): id is WeaponId => typeof id === 'string' && !!weaponById(id) && !!out.weapons[id as WeaponId];
  // Spielstände bis Dezember 2026 kannten nur je eine Haupt- und Seitenwaffe
  const wanted = Array.isArray(r.carry) ? r.carry : [r.primary, r.sidearm];
  const guns = [...new Set(wanted.filter(has).filter((id) => !isMelee(id)))].slice(0, MAX_GUNS).sort(bySlot);
  out.carry = guns.length ? guns : ['k9'];
  out.melee = has(r.melee) && isMelee(r.melee) ? r.melee : null;
  return out;
}
