import type { WeaponConfig } from './combat';
import { WEAPONS, type AttachmentSlot, type WeaponClass, type WeaponDef, type WeaponId } from './weaponCatalog';
import { COMMON_SKINS, type SkinDef } from './weaponSkins';

export * from './weaponCatalog';
export * from './weaponSkins';

/**
 * Aufsätze, Visierbild und die Umrechnung einer Zusammenstellung (`WeaponBuild`) in Kampfwerte.
 * Waffen: `weaponCatalog.ts`, Tarnungen: `weaponSkins.ts`, Besitz und Käufe: `arsenal.ts`.
 */

export type AttachmentId =
  | 'reflex' | 'holo' | 'scope2' | 'scope3' | 'scope4' | 'scope6' | 'scope10'
  | 'suppressor' | 'compensator' | 'brake' | 'choke'
  | 'longbarrel' | 'shortbarrel' | 'heavybarrel'
  | 'extmag' | 'quickmag' | 'drum' | 'apmag'
  | 'vertgrip' | 'anglegrip' | 'lightgrip' | 'rubbergrip'
  | 'laser' | 'greenlaser' | 'counterweight'
  | 'heavystock' | 'foldstock' | 'skeletonstock'
  | 'serrated' | 'blackblade' | 'ringhandle' | 'cordhandle';

/** Faktoren auf die Grundwerte; fehlend = unverändert. `zoom` ersetzt den Wert, `takedown` gilt nur für Messer. */
export interface AttachmentMods {
  damage?: number;
  interval?: number;
  magazine?: number;
  reloadTime?: number;
  spread?: number;
  aimFactor?: number;
  range?: number;
  noiseRadius?: number;
  mobility?: number;
  zoom?: number;
  takedown?: number;
}

export interface AttachmentDef {
  id: AttachmentId;
  name: string;
  slot: AttachmentSlot;
  price: number;
  fits: readonly WeaponClass[];
  pro: string;
  con: string;
  mods: AttachmentMods;
}

const SMALL: WeaponClass[] = ['pistol', 'revolver', 'machinePistol'];
const LONG: WeaponClass[] = ['smg', 'rifle', 'lmg'];
const GUNS: WeaponClass[] = [...SMALL, ...LONG, 'shotgun', 'sniper'];
const without = (...no: WeaponClass[]): WeaponClass[] => GUNS.filter((c) => !no.includes(c));
const KNIVES: WeaponClass[] = ['melee'];

export const ATTACHMENTS: readonly AttachmentDef[] = [
  { id: 'reflex', name: 'Rotpunkt', slot: 'sight', price: 6000, fits: without('sniper'), pro: 'Gezielt genauer', con: 'Etwas langsamer', mods: { aimFactor: 0.75, mobility: 0.99, zoom: 1.2 } },
  { id: 'holo', name: 'Leuchtvisier', slot: 'sight', price: 10000, fits: without('sniper', 'machinePistol'), pro: 'Gezielt viel genauer', con: 'Langsamer', mods: { aimFactor: 0.6, mobility: 0.97, zoom: 1.4 } },
  { id: 'scope2', name: 'Kurzfernrohr 2×', slot: 'sight', price: 14000, fits: GUNS, pro: 'Doppelte Vergrößerung', con: 'Langsamer, aus der Hüfte ungenauer', mods: { aimFactor: 0.55, spread: 1.06, mobility: 0.97, zoom: 2 } },
  { id: 'scope3', name: 'Fernrohr 3×', slot: 'sight', price: 18000, fits: ['rifle', 'lmg', 'smg', 'sniper'], pro: 'Dreifache Vergrößerung', con: 'Aus der Hüfte ungenauer', mods: { aimFactor: 0.45, spread: 1.15, mobility: 0.96, zoom: 3 } },
  { id: 'scope4', name: 'Prismenvisier 4×', slot: 'sight', price: 26000, fits: ['rifle', 'lmg'], pro: 'Vierfache Vergrößerung', con: 'Aus der Hüfte ungenauer, langsamer', mods: { aimFactor: 0.42, spread: 1.2, mobility: 0.94, zoom: 4 } },
  { id: 'scope6', name: 'Fernrohr 6×', slot: 'sight', price: 32000, fits: ['sniper'], pro: 'Sechsfache Vergrößerung', con: 'Aus der Hüfte ungenauer, langsamer', mods: { aimFactor: 0.4, spread: 1.3, mobility: 0.93, zoom: 6 } },
  { id: 'scope10', name: 'Fernrohr 10×', slot: 'sight', price: 58000, fits: ['sniper'], pro: 'Zehnfache Vergrößerung', con: 'Kaum Überblick, deutlich langsamer', mods: { aimFactor: 0.3, spread: 1.5, mobility: 0.89, zoom: 10 } },

  { id: 'suppressor', name: 'Schalldämpfer', slot: 'muzzle', price: 14000, fits: GUNS, pro: 'Nur noch ein Fünftel so laut', con: 'Weniger Schaden und Reichweite', mods: { noiseRadius: 0.21, damage: 0.85, range: 0.9 } },
  { id: 'compensator', name: 'Kompensator', slot: 'muzzle', price: 11000, fits: without('shotgun', 'sniper'), pro: 'Weniger Streuung', con: 'Lauter', mods: { spread: 0.75, noiseRadius: 1.15 } },
  { id: 'brake', name: 'Mündungsbremse', slot: 'muzzle', price: 15000, fits: without('pistol', 'machinePistol'), pro: 'Schnellere Schussfolge', con: 'Viel lauter', mods: { interval: 0.92, noiseRadius: 1.25 } },
  { id: 'choke', name: 'Würgebohrung', slot: 'muzzle', price: 10000, fits: ['shotgun'], pro: 'Schrot bleibt enger zusammen', con: 'Etwas weniger Schaden', mods: { spread: 0.6, range: 1.2, damage: 0.93 } },

  { id: 'longbarrel', name: 'Langer Lauf', slot: 'barrel', price: 16000, fits: GUNS, pro: 'Mehr Schaden und Reichweite', con: 'Langsamer', mods: { damage: 1.1, range: 1.3, mobility: 0.95 } },
  { id: 'shortbarrel', name: 'Kurzer Lauf', slot: 'barrel', price: 9000, fits: without('pistol'), pro: 'Beweglicher', con: 'Weniger Reichweite, mehr Streuung', mods: { mobility: 1.06, range: 0.75, spread: 1.12 } },
  { id: 'heavybarrel', name: 'Matchlauf', slot: 'barrel', price: 21000, fits: without('shotgun'), pro: 'Deutlich weniger Streuung', con: 'Schwer', mods: { spread: 0.7, mobility: 0.93 } },

  { id: 'extmag', name: 'Großes Magazin', slot: 'magazine', price: 12000, fits: without('revolver'), pro: 'Halb so viel mehr Schuss', con: 'Längeres Nachladen', mods: { magazine: 1.5, reloadTime: 1.2 } },
  { id: 'quickmag', name: 'Schnelllader', slot: 'magazine', price: 10000, fits: GUNS, pro: 'Schnelleres Nachladen', con: 'Etwas langsamer', mods: { reloadTime: 0.68, mobility: 0.98 } },
  { id: 'drum', name: 'Trommel', slot: 'magazine', price: 28000, fits: ['pistol', 'smg', 'rifle', 'shotgun'], pro: 'Mehr als doppelt so viel Schuss', con: 'Langsam, langes Nachladen', mods: { magazine: 2.2, reloadTime: 1.5, mobility: 0.92 } },
  { id: 'apmag', name: 'Hartkern-Munition', slot: 'magazine', price: 34000, fits: GUNS, pro: 'Mehr Schaden', con: 'Mehr Streuung, lauter', mods: { damage: 1.18, spread: 1.15, noiseRadius: 1.1 } },

  { id: 'vertgrip', name: 'Vordergriff', slot: 'grip', price: 9000, fits: ['machinePistol', 'shotgun', ...LONG], pro: 'Weniger Streuung', con: 'Etwas langsamer', mods: { spread: 0.85, mobility: 0.98 } },
  { id: 'anglegrip', name: 'Schräggriff', slot: 'grip', price: 12000, fits: ['shotgun', 'sniper', ...LONG], pro: 'Gezielt genauer', con: 'Aus der Hüfte ungenauer', mods: { aimFactor: 0.8, spread: 1.06 } },
  { id: 'lightgrip', name: 'Leichtgriff', slot: 'grip', price: 8000, fits: GUNS, pro: 'Beweglicher', con: 'Mehr Streuung', mods: { mobility: 1.05, spread: 1.1 } },
  { id: 'rubbergrip', name: 'Gummigriff', slot: 'grip', price: 7000, fits: [...SMALL, 'sniper'], pro: 'Weniger Streuung', con: 'Etwas langsamer', mods: { spread: 0.88, mobility: 0.98 } },

  { id: 'laser', name: 'Roter Laser', slot: 'rail', price: 13000, fits: GUNS, pro: 'Aus der Hüfte viel genauer', con: 'Gezielt etwas ungenauer', mods: { spread: 0.7, aimFactor: 1.5 } },
  { id: 'greenlaser', name: 'Grüner Laser', slot: 'rail', price: 27000, fits: GUNS, pro: 'Aus der Hüfte extrem genau', con: 'Gezielt ungenauer', mods: { spread: 0.58, aimFactor: 1.8 } },
  { id: 'counterweight', name: 'Laufgewicht', slot: 'rail', price: 11000, fits: GUNS, pro: 'Weniger Streuung', con: 'Langsamer', mods: { spread: 0.86, mobility: 0.97 } },

  { id: 'heavystock', name: 'Schwere Schulterstütze', slot: 'stock', price: 12000, fits: ['shotgun', 'sniper', ...LONG], pro: 'Weniger Streuung', con: 'Langsamer', mods: { spread: 0.8, mobility: 0.95 } },
  { id: 'foldstock', name: 'Klappstütze', slot: 'stock', price: 9000, fits: ['machinePistol', 'shotgun', ...LONG], pro: 'Beweglicher', con: 'Mehr Streuung', mods: { mobility: 1.06, spread: 1.12 } },
  { id: 'skeletonstock', name: 'Skelettschaft', slot: 'stock', price: 17000, fits: ['machinePistol', 'shotgun', 'sniper', ...LONG], pro: 'Gezielt genauer, etwas leichter', con: 'Aus der Hüfte ungenauer', mods: { aimFactor: 0.82, mobility: 1.02, spread: 1.08 } },

  { id: 'serrated', name: 'Wellenschliff', slot: 'blade', price: 8000, fits: KNIVES, pro: 'Mehr Schaden', con: 'Langsamere Schläge', mods: { damage: 1.25, interval: 1.12 } },
  { id: 'blackblade', name: 'Geschwärzte Klinge', slot: 'blade', price: 15000, fits: KNIVES, pro: 'Wachen gehen schneller zu Boden', con: 'Weniger Schaden', mods: { takedown: 0.8, damage: 0.9 } },
  { id: 'ringhandle', name: 'Schlagring-Griff', slot: 'handle', price: 9000, fits: KNIVES, pro: 'Mehr Schaden', con: 'Etwas langsamer unterwegs', mods: { damage: 1.15, mobility: 0.97 } },
  { id: 'cordhandle', name: 'Schnurwicklung', slot: 'handle', price: 6000, fits: KNIVES, pro: 'Schnellere Schläge', con: 'Kürzere Reichweite', mods: { interval: 0.85, range: 0.92 } },
];

// ── Visierbild ───────────────────────────────────────────────────────────────

export const RETICLE_SHAPES = ['dot', 'plus', 'x', 'circle', 'circledot', 'chevron', 'tee', 'gapcross', 'mildot', 'corners'] as const;
export type ReticleShape = (typeof RETICLE_SHAPES)[number];
export const RETICLE_COLORS = [0xff3b30, 0x3dff6e, 0x35c8ff, 0xffd400, 0xff4fd8, 0xff8a1f, 0xffffff, 0x101214] as const;

/** Zielbild im Visier; kostet nichts und gilt je Waffe. `color` ist ein Index in `RETICLE_COLORS`. */
export interface Reticle {
  shape: ReticleShape;
  color: number;
  /** 1 klein, 2 mittel, 3 groß. */
  size: 1 | 2 | 3;
}

export const DEFAULT_RETICLE: Readonly<Reticle> = { shape: 'dot', color: 0, size: 2 };
const SNIPER_RETICLE: Readonly<Reticle> = { shape: 'mildot', color: 7, size: 2 };

export const reticleOf = (b: WeaponBuild): Reticle => b.reticle ?? (weaponById(b.id)?.cls === 'sniper' ? SNIPER_RETICLE : DEFAULT_RETICLE);

export function sanitizeReticle(raw: unknown): Reticle | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Reticle>;
  if (!RETICLE_SHAPES.includes(r.shape as ReticleShape) || !RETICLE_COLORS[r.color as number] || ![1, 2, 3].includes(r.size as number)) return null;
  return { shape: r.shape!, color: r.color!, size: r.size! };
}

/** Eine zusammengestellte Waffe, wie sie in den Einsatz geht (auch über das Netz). */
export interface WeaponBuild {
  id: WeaponId;
  attachments: Partial<Record<AttachmentSlot, AttachmentId>>;
  skin: string | null;
  mutated: boolean;
  /** Eigenes Zielbild, sonst das übliche der Waffenart. */
  reticle?: Reticle;
}

export const weaponById = (id: string): WeaponDef | undefined => WEAPONS.find((w) => w.id === id);
export const attachmentById = (id: string): AttachmentDef | undefined => ATTACHMENTS.find((a) => a.id === id);
/** Eigene Tarnungen der Waffe zuerst, dann die allgemeinen. */
export const skinsFor = (id: WeaponId): SkinDef[] => [...weaponById(id)!.skins, ...COMMON_SKINS];
export const skinOf = (id: WeaponId, skin: string | null): SkinDef | undefined => (skin ? skinsFor(id).find((s) => s.id === skin) : undefined);
export const isMelee = (id: WeaponId): boolean => weaponById(id)?.slot === 'melee';

/** Passt der Aufsatz an diese Waffe? (Platz vorhanden und Waffenart erlaubt) */
export function fits(weapon: WeaponDef, a: AttachmentDef): boolean {
  return weapon.slots.includes(a.slot) && a.fits.includes(weapon.cls);
}

export const attachmentsFor = (id: WeaponId): AttachmentDef[] => {
  const w = weaponById(id)!;
  return ATTACHMENTS.filter((a) => fits(w, a));
};

export const plainBuild = (id: WeaponId): WeaponBuild => ({ id, attachments: {}, skin: null, mutated: false });

/** Zusammenstellung → Kampfwerte. Unpassende Aufsätze zählen nicht. */
export function resolveWeapon(b: WeaponBuild): WeaponConfig {
  const def = weaponById(b.id) ?? WEAPONS[0];
  const c: WeaponConfig = { ...def.base, id: def.id };
  let aim = c.aimFactor ?? DEFAULT_AIM_FACTOR;
  for (const slot of def.slots) {
    const a = attachmentById(b.attachments[slot] ?? '');
    if (!a || a.slot !== slot || !fits(def, a)) continue;
    const m = a.mods;
    c.damage *= m.damage ?? 1;
    c.interval *= m.interval ?? 1;
    c.magazine *= m.magazine ?? 1;
    c.reloadTime *= m.reloadTime ?? 1;
    c.spread *= m.spread ?? 1;
    aim *= m.aimFactor ?? 1;
    c.range *= m.range ?? 1;
    c.noiseRadius *= m.noiseRadius ?? 1;
    c.mobility = (c.mobility ?? 1) * (m.mobility ?? 1);
    if (m.zoom) c.zoom = m.zoom;
    if (c.melee && m.takedown) c.melee = { ...c.melee, takedown: c.melee.takedown * m.takedown };
  }
  c.damage = Math.round(c.damage);
  c.magazine = Math.max(1, Math.round(c.magazine));
  c.noiseRadius = Math.round(c.noiseRadius);
  c.aimFactor = aim;
  if (b.mutated) {
    const m = def.mutation.effect;
    c.mutation = m;
    if (m.kind === 'silent') c.noiseRadius = Math.min(c.noiseRadius, m.radius);
    if (m.kind === 'lunge') c.range *= m.factor;
  }
  return c;
}

/** Streuung beim Zielen (Faktor), wenn die Waffe nichts anderes sagt. */
export const DEFAULT_AIM_FACTOR = 0.45;

/** Vergleichswerte 0..100 für Balken in der Werkstatt. Bei Messern zählt `precision` als Reichweite und `magazine` als Tempo beim Überwältigen. */
export function weaponRatings(c: WeaponConfig): { damage: number; precision: number; fireRate: number; magazine: number; mobility: number; quiet: number } {
  const pct = (v: number) => Math.round(Math.min(1, Math.max(0.02, v)) * 100);
  const best = c.spread * Math.min(1, c.aimFactor ?? DEFAULT_AIM_FACTOR);
  return {
    damage: pct(Math.sqrt((c.damage * (c.pellets ?? 1)) / 230)),
    precision: c.melee ? pct(c.range / 5) : pct(1 - Math.sqrt(best / 0.05)),
    fireRate: pct(Math.sqrt(0.06 / c.interval)),
    magazine: c.melee ? pct(1.5 - c.melee.takedown) : pct(Math.sqrt(c.magazine / 150)),
    mobility: pct(((c.mobility ?? 1) - 0.6) / 0.6),
    quiet: pct(1 - c.noiseRadius / 75),
  };
}

/** Daten von anderen Rechnern: nur Bekanntes übernehmen. */
export function sanitizeBuild(raw: unknown): WeaponBuild | null {
  const r = (raw ?? {}) as Partial<WeaponBuild>;
  const def = typeof r.id === 'string' ? weaponById(r.id) : undefined;
  if (!def) return null;
  const attachments: WeaponBuild['attachments'] = {};
  const given = (typeof r.attachments === 'object' && r.attachments ? r.attachments : {}) as Record<string, unknown>;
  for (const slot of def.slots) {
    const v = given[slot];
    const a = typeof v === 'string' ? attachmentById(v) : undefined;
    if (a && a.slot === slot && fits(def, a)) attachments[slot] = a.id;
  }
  const reticle = sanitizeReticle(r.reticle);
  return {
    id: def.id, attachments, skin: typeof r.skin === 'string' && skinOf(def.id, r.skin) ? r.skin : null, mutated: r.mutated === true,
    ...(reticle ? { reticle } : {}),
  };
}

/** So viele Schusswaffen darf man höchstens mitnehmen, dazu ein Messer. */
export const MAX_GUNS = 4;
/** Ab der dritten Schusswaffe bremst jede weitere. */
export const EXTRA_GUN_SPEED = 0.97;
const SLOT_ORDER = { primary: 0, sidearm: 1, melee: 2 } as const;
/** Reihenfolge im Einsatz: Hauptwaffen, Seitenwaffen, Messer. */
export const bySlot = (a: WeaponId, b: WeaponId): number => SLOT_ORDER[weaponById(a)!.slot] - SLOT_ORDER[weaponById(b)!.slot];

/** Höchstens vier verschiedene Schusswaffen und ein Messer; ohne Schusswaffe gibt es die K9. */
export function sanitizeBuilds(raw: unknown): WeaponBuild[] {
  const guns: WeaponBuild[] = [];
  let knife: WeaponBuild | null = null;
  for (const b of (Array.isArray(raw) ? raw.slice(0, 12) : []).map(sanitizeBuild)) {
    if (!b) continue;
    if (isMelee(b.id)) knife ??= b;
    else if (guns.length < MAX_GUNS && !guns.some((g) => g.id === b.id)) guns.push(b);
  }
  if (!guns.length) guns.push(plainBuild('k9'));
  return [...guns.sort((a, b) => bySlot(a.id, b.id)), ...(knife ? [knife] : [])];
}
