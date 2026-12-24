import { tr } from '../i18n/lang';
import type { WeaponConfig } from './combat';
import type { SkinDef, SkinPattern } from './weaponSkins';

/**
 * Waffenkatalog: Waffen, eigene Tarnungen und Mutationen als reine Daten.
 * Die ersten acht sind eigene Entwürfe, danach folgen bekannte Modelle und Messer. Aufsätze und Kampfwerte: `weapons.ts`.
 */

export type GunId =
  | 'k9' | 'bruno' | 'kolibri' | 'wespe' | 'hammer' | 'falke' | 'nadel' | 'ambos'
  | 'ppk' | 'glock17' | 'm92' | 'm1911' | 'p226' | 'deagle'
  | 'uzi' | 'mp5' | 'p90' | 'spas12' | 'ak47' | 'm4a1' | 'aug' | 'svd' | 'awm' | 'm82' | 'm249';
export type KnifeId = 'kampfmesser' | 'springer' | 'butterfly' | 'karambit' | 'machete';
export type WeaponId = GunId | KnifeId;
export type WeaponClass = 'pistol' | 'revolver' | 'machinePistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'lmg' | 'melee';
export type WeaponSlot = 'sidearm' | 'primary' | 'melee';
/** Anbauplätze; `blade` und `handle` gibt es nur an Messern. */
export type AttachmentSlot = 'sight' | 'muzzle' | 'barrel' | 'magazine' | 'grip' | 'rail' | 'stock' | 'blade' | 'handle';

/** Wirkung einer Mutation (genau eine je Waffe). */
export type MutationEffect =
  /** Ein Schuss Munition, mehrere Treffer. */
  | { kind: 'multishot'; shots: number }
  /** Treffer springt auf weitere Gegner über. */
  | { kind: 'chain'; jumps: number; range: number; factor: number }
  /** Treffer gibt Munition zurück. */
  | { kind: 'refund'; rounds: number }
  /** Kugeln ziehen zum nächsten Gegner im Kegel (Radiant). */
  | { kind: 'homing'; cone: number }
  /** Einschlag explodiert. */
  | { kind: 'explosive'; radius: number; damage: number }
  /** Geht durch alle Ziele und Schilde bis zur Wand. */
  | { kind: 'pierce' }
  /** Magazin füllt sich von selbst (Sekunden je Schuss). */
  | { kind: 'regen'; every: number }
  /** Schüsse sind fast lautlos. */
  | { kind: 'silent'; radius: number }
  /** Messer: Treffer und Überwältigungen heilen. */
  | { kind: 'leech'; health: number }
  /** Messer: überwältigte Wachen lösen keine Pager-Rückfrage aus. */
  | { kind: 'mute' }
  /** Messer: größere Reichweite (Faktor). */
  | { kind: 'lunge'; factor: number };

export interface MutationDef {
  name: string;
  desc: string;
  price: number;
  effect: MutationEffect;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  cls: WeaponClass;
  slot: WeaponSlot;
  price: number;
  desc: string;
  base: Omit<WeaponConfig, 'id' | 'mutation'>;
  slots: readonly AttachmentSlot[];
  mutation: MutationDef;
  skins: readonly SkinDef[];
}

const skins = (...list: [string, SkinPattern, number, number, number][]): SkinDef[] => {
  const prices = [4000, 9000, 22000, 60000, 140000];
  return list.map(([name, pattern, a, b, c], i) => ({
    id: name.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-'),
    name: tr(name), pattern, colors: [a, b, c] as const, price: prices[i],
  }));
};

const SHORT: AttachmentSlot[] = ['sight', 'muzzle', 'barrel', 'magazine', 'grip', 'rail'];
const LONG: AttachmentSlot[] = [...SHORT, 'stock'];
const KNIFE: AttachmentSlot[] = ['blade', 'handle'];

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'k9', name: 'Wächter 9', cls: 'pistol', slot: 'sidearm', price: 0,
    desc: 'Zuverlässige Dienstpistole. Leicht und genau, aber wenig Schaden.',
    base: { damage: 30, interval: 0.17, magazine: 12, reloadTime: 1.5, spread: 0.012, range: 40, noiseRadius: 38, semi: true, mobility: 1 },
    slots: SHORT,
    mutation: { name: 'Prisma', price: 500000, desc: 'Jeder Schuss teilt sich in fünf Kugeln, verbraucht aber nur eine.', effect: { kind: 'multishot', shots: 5 } },
    skins: skins(['Werkstattgrau', 'plain', 0x6a7078, 0x2c3036, 0xd8d8d0], ['Ziegelrot', 'stripes', 0x9c3b2e, 0x2a1c1a, 0xf0d9b0], ['Splitter', 'camo', 0x55604a, 0x2b3226, 0xa8a582], ['Eisblock', 'facets', 0xa9d3e6, 0x3a5b70, 0xffffff], ['Goldbarren', 'glow', 0xe0ac2f, 0x5a3c08, 0xfff0b0]),
  },
  {
    id: 'bruno', name: 'Bruno', cls: 'revolver', slot: 'sidearm', price: 28000,
    desc: 'Schwerer Revolver. Ein Treffer sitzt, dafür nur sechs Schuss und langes Nachladen.',
    base: { damage: 78, interval: 0.55, magazine: 6, reloadTime: 2.6, spread: 0.009, range: 50, noiseRadius: 48, semi: true, mobility: 0.98 },
    slots: SHORT,
    mutation: { name: 'Donnerkeil', price: 560000, desc: 'Treffer springen als Blitz auf bis zu drei weitere Gegner über.', effect: { kind: 'chain', jumps: 3, range: 7, factor: 0.7 } },
    skins: skins(['Nussholz', 'plain', 0x7a5232, 0x2a2420, 0xc8a070], ['Rostlaube', 'camo', 0xa1572c, 0x4a2c1c, 0xd9a066], ['Nadelstreifen', 'stripes', 0x23262e, 0x101216, 0xd9d4c4], ['Rubin', 'facets', 0xa31836, 0x3a0a16, 0xff9db0], ['Gewitter', 'glow', 0x2f3b6b, 0x11152a, 0x9fd0ff]),
  },
  {
    id: 'kolibri', name: 'Kolibri', cls: 'machinePistol', slot: 'sidearm', price: 46000,
    desc: 'Winzige Reihenfeuerpistole. Irre schnell, ungenau und nach zwei Sekunden leer.',
    base: { damage: 18, interval: 0.07, magazine: 20, reloadTime: 1.7, spread: 0.034, range: 25, noiseRadius: 36, mobility: 1.02 },
    slots: LONG,
    mutation: { name: 'Echo', price: 620000, desc: 'Jeder Treffer legt die Kugel zurück ins Magazin.', effect: { kind: 'refund', rounds: 1 } },
    skins: skins(['Asphalt', 'plain', 0x474a4e, 0x1f2124, 0xb8bbc0], ['Limette', 'stripes', 0x8fbf2f, 0x26330e, 0xf2f7da], ['Dschungel', 'camo', 0x3f6b46, 0x1c3322, 0xc7b26a], ['Pfau', 'facets', 0x12807f, 0x0b2f4a, 0x6fe0c8], ['Koralle', 'glow', 0xff6f61, 0x5a1f2a, 0xffd9c7]),
  },
  {
    id: 'wespe', name: 'Wespe', cls: 'smg', slot: 'primary', price: 62000,
    desc: 'Kompakte Maschinenpistole für enge Gänge. Schwach auf Entfernung.',
    base: { damage: 23, interval: 0.085, magazine: 30, reloadTime: 1.9, spread: 0.022, range: 32, noiseRadius: 38, mobility: 0.97 },
    slots: LONG,
    mutation: { name: 'Schwarm', price: 700000, desc: 'Kugeln ziehen von selbst zum nächsten Gegner vor dir.', effect: { kind: 'homing', cone: 0.16 } },
    skins: skins(['Schiefer', 'plain', 0x50565e, 0x23272c, 0xc9ced4], ['Warnstreifen', 'stripes', 0xf2c200, 0x17181a, 0xffffff], ['Küste', 'camo', 0x6d8fa0, 0x2e4451, 0xe4d9b5], ['Bernstein', 'facets', 0xd98a1f, 0x5b2f08, 0xffe0a0], ['Giftnest', 'glow', 0x3b1f4a, 0x160b1e, 0xb7ff4a]),
  },
  {
    id: 'hammer', name: 'Hammer', cls: 'shotgun', slot: 'primary', price: 54000,
    desc: 'Pumpflinte. Räumt aus der Nähe alles ab, ab 15 Metern fast nutzlos.',
    base: { damage: 15, interval: 0.85, magazine: 6, reloadTime: 3, spread: 0.075, range: 16, noiseRadius: 46, pellets: 8, semi: true, mobility: 0.93 },
    slots: LONG,
    mutation: { name: 'Vulkan', price: 750000, desc: 'Die Ladung explodiert beim Einschlag.', effect: { kind: 'explosive', radius: 3, damage: 90 } },
    skins: skins(['Scheunenholz', 'plain', 0x86603c, 0x2b2622, 0xc9ab7c], ['Feuerwehr', 'stripes', 0xb3201f, 0x2b0d0d, 0xf4efe6], ['Sumpf', 'camo', 0x5a5b35, 0x2a2c18, 0x94875a], ['Obsidian', 'facets', 0x26222f, 0x0d0b12, 0x8c7fb0], ['Lava', 'glow', 0x3a1510, 0x120605, 0xff7a1f]),
  },
  {
    id: 'falke', name: 'Falke', cls: 'rifle', slot: 'primary', price: 120000,
    desc: 'Sturmgewehr für alles. Nichts kann es am besten, nichts schlecht. Laut und schwer.',
    base: { damage: 34, interval: 0.11, magazine: 30, reloadTime: 2.3, spread: 0.014, range: 60, noiseRadius: 48, mobility: 0.9 },
    slots: LONG,
    mutation: { name: 'Nova', price: 900000, desc: 'Schießt einen Laser, dessen Einschlag explodiert.', effect: { kind: 'explosive', radius: 2.2, damage: 45 } },
    skins: skins(['Feldgrün', 'plain', 0x59614a, 0x262a20, 0xb6b08c], ['Rennsport', 'stripes', 0x1f5fae, 0x10233d, 0xffffff], ['Winterstadt', 'camo', 0xc9ced2, 0x5c666e, 0x8f9aa3], ['Smaragd', 'facets', 0x147a52, 0x06301f, 0x9af0c4], ['Supernova', 'glow', 0x1a1030, 0x07040f, 0xff5fd2]),
  },
  {
    id: 'nadel', name: 'Nadel', cls: 'sniper', slot: 'primary', price: 180000,
    desc: 'Präzisionsgewehr. Aus der Hüfte unbrauchbar, gezielt tödlich über jede Entfernung.',
    base: { damage: 140, interval: 1.3, magazine: 5, reloadTime: 3.1, spread: 0.06, aimFactor: 0.01, zoom: 2, range: 120, noiseRadius: 54, semi: true, mobility: 0.84 },
    slots: LONG,
    mutation: { name: 'Durchschlag', price: 1100000, desc: 'Der Schuss geht durch alle Gegner und Schilde.', effect: { kind: 'pierce' } },
    skins: skins(['Steinbruch', 'plain', 0x7d7a72, 0x33312d, 0xcac5b8], ['Skipiste', 'stripes', 0xe9eef2, 0x3b5f8a, 0xe23a3a], ['Herbstlaub', 'camo', 0xa8672a, 0x4b2c14, 0xd6b25a], ['Saphir', 'facets', 0x1f4fa3, 0x0a1b3f, 0xa8ccff], ['Polarlicht', 'glow', 0x0f2f3a, 0x061318, 0x5dffc0]),
  },
  {
    id: 'ambos', name: 'Ambos', cls: 'lmg', slot: 'primary', price: 240000,
    desc: 'Leichtes Maschinengewehr. 80 Schuss Dauerfeuer, dafür langsam und ewiges Nachladen.',
    base: { damage: 29, interval: 0.09, magazine: 80, reloadTime: 5.2, spread: 0.028, range: 55, noiseRadius: 50, mobility: 0.74 },
    slots: LONG,
    mutation: { name: 'Perpetuum', price: 1300000, desc: 'Das Magazin füllt sich von selbst wieder auf.', effect: { kind: 'regen', every: 0.16 } },
    skins: skins(['Gusseisen', 'plain', 0x43474c, 0x1b1d20, 0x9aa0a6], ['Baustelle', 'stripes', 0xe8751a, 0x1e1e1e, 0xf6f3ea], ['Wüste', 'camo', 0xc2a26a, 0x7a5f36, 0xe6d3a3], ['Amethyst', 'facets', 0x6c3fa0, 0x25123d, 0xd9b8ff], ['Hochofen', 'glow', 0x2a2422, 0x0e0b0a, 0xffb02e]),
  },
  // ── Bekannte Pistolen ───────────────────────────────────────────────────
  {
    id: 'ppk', name: 'Diskret 7', cls: 'pistol', slot: 'sidearm', price: 11000,
    desc: 'Flache Taschenpistole. Leise und leicht, aber nur sieben schwache Schuss.',
    base: { damage: 25, interval: 0.18, magazine: 7, reloadTime: 1.25, spread: 0.013, range: 32, noiseRadius: 28, semi: true, mobility: 1.06 },
    slots: SHORT,
    mutation: { name: 'Flüsterton', price: 500000, desc: 'Schüsse hört nur noch, wer direkt daneben steht.', effect: { kind: 'silent', radius: 2 } },
    skins: skins(['Smoking', 'plain', 0x17181b, 0x0b0c0e, 0xe8e6df], ['Zigarre', 'wood', 0x5a3219, 0x2a140a, 0xa06a3a], ['Roulette', 'stripes', 0x8f1622, 0x111214, 0xf0ece2], ['Diplomat', 'facets', 0x2a3340, 0x10151c, 0xc9b06a], ['Mitternacht', 'glow', 0x10182c, 0x070b16, 0x7fb4ff]),
  },
  {
    id: 'glock17', name: 'Kante 17', cls: 'pistol', slot: 'sidearm', price: 14000,
    desc: 'Leichter Kunststoffrahmen, 17 Schuss, geht nie kaputt. Der Abzug ist etwas unruhig.',
    base: { damage: 28, interval: 0.15, magazine: 17, reloadTime: 1.45, spread: 0.0145, range: 38, noiseRadius: 38, semi: true, mobility: 1.02 },
    slots: SHORT,
    mutation: { name: 'Dreiklang', price: 520000, desc: 'Ein Schuss, drei Kugeln.', effect: { kind: 'multishot', shots: 3 } },
    skins: skins(['Betongrau', 'plain', 0x7a7d80, 0x2f3235, 0xd0d2d4], ['Tarnnetz', 'digital', 0x5b6350, 0x23271f, 0xa6a88c], ['Absperrband', 'stripes', 0xf2c200, 0x141516, 0xffffff], ['Türkis', 'facets', 0x1b8f93, 0x0a3a3d, 0xb6f3ef], ['Reaktor', 'glow', 0x14281a, 0x07120b, 0x7dff5a]),
  },
  {
    id: 'm92', name: 'Rondine', cls: 'pistol', slot: 'sidearm', price: 17000,
    desc: 'Offener Schlitten und langer Lauf. Ruhig und genau, etwas groß.',
    base: { damage: 31, interval: 0.16, magazine: 15, reloadTime: 1.55, spread: 0.0115, range: 43, noiseRadius: 39, semi: true, mobility: 0.99 },
    slots: SHORT,
    mutation: { name: 'Bumerang', price: 540000, desc: 'Jeder Treffer legt zwei Kugeln zurück ins Magazin.', effect: { kind: 'refund', rounds: 2 } },
    skins: skins(['Brüniert', 'plain', 0x22262b, 0x121417, 0x9aa1a8], ['Olivenhain', 'camo', 0x6b7040, 0x33361f, 0xb9b27a], ['Rosso', 'stripes', 0xa81f24, 0x1a1a1c, 0xf5f1e8], ['Edelstahl', 'brushed', 0xb4bac0, 0x565c62, 0xeef1f3], ['Engelsfeuer', 'glow', 0x2a1a10, 0x120a06, 0xffc46b]),
  },
  {
    id: 'm1911', name: 'Major 45', cls: 'pistol', slot: 'sidearm', price: 21000,
    desc: 'Schweres Kaliber aus massivem Stahl. Kräftig, aber nur acht Schuss.',
    base: { damage: 47, interval: 0.2, magazine: 8, reloadTime: 1.5, spread: 0.0115, range: 42, noiseRadius: 43, semi: true, mobility: 0.99 },
    slots: SHORT,
    mutation: { name: 'Blitzableiter', price: 560000, desc: 'Treffer springen auf zwei weitere Gegner über.', effect: { kind: 'chain', jumps: 2, range: 8, factor: 0.8 } },
    skins: skins(['Nussgriff', 'plain', 0x3a3e43, 0x6b3f22, 0xc9ccd0], ['Veteran', 'rust', 0x6d6f70, 0x7a4526, 0x35241a], ['Elfenbein', 'marble', 0xeae4d4, 0xb39f7a, 0xc9a24a], ['Gravur', 'damascus', 0xa7adb3, 0x40454a, 0xe2e6e9], ['Donnerwetter', 'glow', 0x1c2238, 0x0a0e1b, 0x8fc6ff]),
  },
  {
    id: 'p226', name: 'Präfekt', cls: 'pistol', slot: 'sidearm', price: 25000,
    desc: 'Dienstpistole der Profis. Schießt sich genau und kontrolliert, kostet dafür mehr.',
    base: { damage: 34, interval: 0.165, magazine: 15, reloadTime: 1.55, spread: 0.0095, range: 46, noiseRadius: 40, semi: true, mobility: 0.99 },
    slots: SHORT,
    mutation: { name: 'Magnetkern', price: 580000, desc: 'Kugeln ziehen leicht zum nächsten Gegner.', effect: { kind: 'homing', cone: 0.11 } },
    skins: skins(['Dienstschwarz', 'plain', 0x2a2d31, 0x17191c, 0xb0b5ba], ['Küstenwache', 'stripes', 0x1d4e7a, 0x101d2b, 0xf4f6f8], ['Geröll', 'digital', 0x847b6c, 0x3c372f, 0xc8bfae], ['Titan', 'brushed', 0x8f979f, 0x3e444a, 0xd9dee2], ['Polarnacht', 'glow', 0x121d2e, 0x080d16, 0x6fe3ff]),
  },
  {
    id: 'deagle', name: 'Koloss 50', cls: 'pistol', slot: 'sidearm', price: 58000,
    desc: 'Riesige Magnum-Pistole. Wirft jeden um, tritt aber wie ein Pferd.',
    base: { damage: 90, interval: 0.36, magazine: 7, reloadTime: 2, spread: 0.017, range: 55, noiseRadius: 54, semi: true, mobility: 0.94 },
    slots: SHORT,
    mutation: { name: 'Kanonenkugel', price: 680000, desc: 'Der Einschlag explodiert.', effect: { kind: 'explosive', radius: 2.4, damage: 70 } },
    skins: skins(['Wüstenstaub', 'plain', 0xb59a6c, 0x4c3f2a, 0xe0cfa3], ['Tigerauge', 'tiger', 0xd0862a, 0x1c1109, 0xf0b862], ['Chrom', 'brushed', 0xcdd3d8, 0x6c737a, 0xffffff], ['Pharao', 'scales', 0x1c4d8f, 0x0b1f3d, 0xf0c04a], ['Goldrausch', 'glow', 0xe2b02c, 0x553a08, 0xfff2b8]),
  },
  // ── Bekannte Maschinenpistolen und Flinten ──────────────────────────────
  {
    id: 'uzi', name: 'Zikade', cls: 'smg', slot: 'primary', price: 42000,
    desc: 'Blechkasten mit Klappschaft. Billig, robust und wild streuend.',
    base: { damage: 21, interval: 0.1, magazine: 32, reloadTime: 1.95, spread: 0.026, range: 30, noiseRadius: 38, mobility: 0.98 },
    slots: LONG,
    mutation: { name: 'Endlosband', price: 660000, desc: 'Das Magazin füllt sich von selbst.', effect: { kind: 'regen', every: 0.14 } },
    skins: skins(['Parkettgrau', 'plain', 0x4b4f53, 0x212427, 0xb4b8bc], ['Achtziger', 'stripes', 0xff4f8b, 0x1c1740, 0x35e0e8], ['Negev', 'camo', 0xbc9f6c, 0x6d5735, 0xe1d0a2], ['Kupfer', 'brushed', 0xb8713f, 0x5a3118, 0xf0b98a], ['Videothek', 'glow', 0x241036, 0x0f0619, 0xff5fe0]),
  },
  {
    id: 'mp5', name: 'Natter 5', cls: 'smg', slot: 'primary', price: 88000,
    desc: 'Die Maschinenpistole der Spezialkräfte. Schnell und erstaunlich genau.',
    base: { damage: 24, interval: 0.075, magazine: 30, reloadTime: 2.1, spread: 0.0155, range: 39, noiseRadius: 38, mobility: 0.96 },
    slots: LONG,
    mutation: { name: 'Geisterstunde', price: 760000, desc: 'Schüsse sind fast lautlos, auch ohne Schalldämpfer.', effect: { kind: 'silent', radius: 3 } },
    skins: skins(['Einsatzschwarz', 'plain', 0x2b2f33, 0x17191b, 0x9da3a8], ['Rauhreif', 'splinter', 0xd7dee3, 0x5b6d7c, 0x93a8b8], ['Schlangengrube', 'snake', 0x6d8a4a, 0x26331a, 0xc8d69a], ['Karbon rot', 'carbon', 0x3a1518, 0x14080a, 0xc9323a], ['Sirene', 'glow', 0x101a38, 0x070c1c, 0x4f8cff]),
  },
  {
    id: 'p90', name: 'Libelle 50', cls: 'smg', slot: 'primary', price: 135000,
    desc: 'Bullpup mit 50 Schuss quer auf dem Rücken. Sehr schnell, einzeln wenig Wirkung.',
    base: { damage: 20, interval: 0.067, magazine: 50, reloadTime: 2.6, spread: 0.0195, range: 42, noiseRadius: 38, mobility: 0.97 },
    slots: LONG,
    mutation: { name: 'Hornissennest', price: 880000, desc: 'Kugeln jagen dem nächsten Gegner hinterher.', effect: { kind: 'homing', cone: 0.2 } },
    skins: skins(['Laborweiß', 'plain', 0xd6d9dc, 0x4c5157, 0x8f979e], ['Hornisse', 'stripes', 0xf0b400, 0x17140c, 0xfff1c0], ['Korallenriff', 'splatter', 0x1d8fa3, 0xff7a59, 0xf7e6c8], ['Opal', 'fade', 0x6fd6e0, 0xb48cf0, 0xf7a8c8], ['Plasma', 'glow', 0x1a1038, 0x0a0619, 0xa56bff]),
  },
  {
    id: 'spas12', name: 'Riegel 12', cls: 'shotgun', slot: 'primary', price: 98000,
    desc: 'Halbautomatische Kampfflinte. Schießt so schnell du abdrückst, ist aber schwer.',
    base: { damage: 14, interval: 0.42, magazine: 8, reloadTime: 3.7, spread: 0.082, range: 17, noiseRadius: 48, pellets: 9, semi: true, mobility: 0.89 },
    slots: LONG,
    mutation: { name: 'Drachenatem', price: 820000, desc: 'Jede Kugel springt als Funke auf den nächsten Gegner.', effect: { kind: 'chain', jumps: 1, range: 5, factor: 0.9 } },
    skins: skins(['Parkerisiert', 'plain', 0x3a3e40, 0x1c1e20, 0x8d9396], ['Bauhelm', 'stripes', 0xf07a13, 0x18181a, 0xffffff], ['Mangrove', 'leaf', 0x4c5a34, 0x222a17, 0x90854a], ['Blauglut', 'fade', 0x2743a8, 0x6a2a9e, 0xe07a3a], ['Schmiede', 'lava', 0x1c1412, 0xff5a12, 0xffc24a]),
  },
  // ── Bekannte Gewehre ────────────────────────────────────────────────────
  {
    id: 'ak47', name: 'Karat 47', cls: 'rifle', slot: 'primary', price: 105000,
    desc: 'Holz, Stahl und viel Wucht. Trifft hart, verzieht dafür kräftig.',
    base: { damage: 42, interval: 0.1, magazine: 30, reloadTime: 2.5, spread: 0.021, range: 58, noiseRadius: 52, mobility: 0.89 },
    slots: LONG,
    mutation: { name: 'Sturmflut', price: 950000, desc: 'Ein Schuss, vier Kugeln.', effect: { kind: 'multishot', shots: 4 } },
    skins: skins(['Buchenholz', 'plain', 0x2e3236, 0x8a4f26, 0xb9bdc1], ['Steppe', 'camo', 0xa88b58, 0x5c4826, 0xd8c493], ['Roter Lack', 'brushed', 0xb0181e, 0x3c0709, 0xffb0a0], ['Hinterhof', 'splatter', 0x2a2c2e, 0xf2c200, 0x2fb0d0], ['Feuervogel', 'glow', 0x3a0f0a, 0x190604, 0xff8a2a]),
  },
  {
    id: 'm4a1', name: 'Kompass 4', cls: 'rifle', slot: 'primary', price: 150000,
    desc: 'Leichtes, sehr vielseitiges Sturmgewehr. Schnell und genau, je Treffer etwas schwächer.',
    base: { damage: 32, interval: 0.08, magazine: 30, reloadTime: 2.1, spread: 0.0125, range: 62, noiseRadius: 48, mobility: 0.92 },
    slots: LONG,
    mutation: { name: 'Kernfusion', price: 1000000, desc: 'Das Magazin füllt sich blitzschnell von selbst.', effect: { kind: 'regen', every: 0.1 } },
    skins: skins(['Zinkgrau', 'plain', 0x3b4045, 0x1b1e21, 0xa6acb2], ['Lehmboden', 'digital', 0xa88f68, 0x57462e, 0xd8c8a4], ['Kirschblüte', 'koi', 0xf4e6ea, 0xe56a94, 0x7c2742], ['Sechseck', 'hex', 0x22303c, 0x0b1218, 0x53c0e8], ['Ultraviolett', 'glow', 0x1a0f33, 0x0b0617, 0xc07bff]),
  },
  {
    id: 'aug', name: 'Alpin 77', cls: 'rifle', slot: 'primary', price: 165000,
    desc: 'Bullpup mit langem Lauf auf kurzer Länge. Hält sehr gut die Linie, lädt aber langsam nach.',
    base: { damage: 33, interval: 0.088, magazine: 30, reloadTime: 2.7, spread: 0.0108, range: 70, noiseRadius: 48, mobility: 0.91, zoom: 1.5 },
    slots: LONG,
    mutation: { name: 'Spektrum', price: 1000000, desc: 'Treffer springen auf drei weitere Gegner über.', effect: { kind: 'chain', jumps: 3, range: 6, factor: 0.65 } },
    skins: skins(['Alpengrün', 'plain', 0x5f6b45, 0x24272a, 0xb7bf9a], ['Gipfelschnee', 'splinter', 0xe8edf0, 0x6a7a86, 0xb3c2cc], ['Almhütte', 'wood', 0x8a5a30, 0x40240f, 0xc08a52], ['Smaragdader', 'marble', 0x0f5a3c, 0x062b1c, 0xe0c060], ['Nordwand', 'ice', 0x9fd4ec, 0x2f6f96, 0xffffff]),
  },
  {
    id: 'svd', name: 'Tundra 63', cls: 'sniper', slot: 'primary', price: 195000,
    desc: 'Halbautomatisches Scharfschützengewehr. Schnelle Folgeschüsse, aber kein sicherer Einzeltreffer.',
    base: { damage: 92, interval: 0.42, magazine: 10, reloadTime: 2.9, spread: 0.048, aimFactor: 0.02, zoom: 3, range: 110, noiseRadius: 54, semi: true, mobility: 0.86 },
    slots: LONG,
    mutation: { name: 'Echolot', price: 1050000, desc: 'Jeder Treffer legt drei Kugeln zurück ins Magazin.', effect: { kind: 'refund', rounds: 3 } },
    skins: skins(['Schichtholz', 'plain', 0x2c3034, 0x9a5a2c, 0xb4b9be], ['Taiga', 'woodland', 0x3f4f3a, 0x1c2419, 0x8b8a5f], ['Altsilber', 'brushed', 0x9aa0a5, 0x44494e, 0xe0e4e7], ['Wolfsfell', 'tiger', 0x8d9196, 0x2a2d31, 0xd9dcdf], ['Nordlicht', 'glow', 0x0e2a30, 0x061317, 0x4dffc3]),
  },
  {
    id: 'awm', name: 'Horizont 8', cls: 'sniper', slot: 'primary', price: 270000,
    desc: 'Repetiergewehr für extreme Entfernung. Ein Treffer genügt, jeder Fehlschuss kostet Zeit.',
    base: { damage: 165, interval: 1.4, magazine: 5, reloadTime: 3.3, spread: 0.064, aimFactor: 0.006, zoom: 4, range: 140, noiseRadius: 57, semi: true, mobility: 0.82 },
    slots: LONG,
    mutation: { name: 'Kometenschlag', price: 1250000, desc: 'Der Einschlag reißt einen Krater.', effect: { kind: 'explosive', radius: 3.6, damage: 150 } },
    skins: skins(['Moosgrün', 'plain', 0x4f5a3c, 0x23262a, 0xa5ab8a], ['Frostschutz', 'digital', 0xdfe5e8, 0x6b7780, 0xa9b6be], ['Drachenlinie', 'scales', 0x8c1f2a, 0x2c0a0e, 0xf0b04a], ['Lapislazuli', 'marble', 0x1c3f93, 0x0a1a42, 0xe8c25a], ['Komet', 'galaxy', 0x0e0a24, 0x2f6bd6, 0xffd27a]),
  },
  {
    id: 'm82', name: 'Bastion 82', cls: 'sniper', slot: 'primary', price: 390000,
    desc: 'Großkaliber gegen Material. Verheerend, riesig, und die ganze Stadt hört es.',
    base: { damage: 220, interval: 0.95, magazine: 10, reloadTime: 4.3, spread: 0.085, aimFactor: 0.011, zoom: 4, range: 150, noiseRadius: 66, semi: true, mobility: 0.68 },
    slots: LONG,
    mutation: { name: 'Druckwelle', price: 1500000, desc: 'Jeder Einschlag räumt einen ganzen Raum.', effect: { kind: 'explosive', radius: 5, damage: 200 } },
    skins: skins(['Khaki', 'plain', 0xa38f66, 0x4a4030, 0xd8c9a0], ['Flugfeld', 'stripes', 0x6b7278, 0x23272b, 0xf2c200], ['Savanne', 'tiger', 0xc79a4a, 0x2b1c0c, 0xe8c984], ['Panzerstahl', 'damascus', 0x7d858c, 0x2c3136, 0xb9c1c8], ['Sonnensturm', 'lava', 0x20120c, 0xff7a10, 0xffe07a]),
  },
  {
    id: 'm249', name: 'Walze 100', cls: 'lmg', slot: 'primary', price: 320000,
    desc: 'Gurtgespeistes Maschinengewehr mit 100 Schuss. Hält ganze Straßen auf, bewegt sich wie ein Schrank.',
    base: { damage: 31, interval: 0.078, magazine: 100, reloadTime: 6, spread: 0.03, range: 58, noiseRadius: 53, mobility: 0.71 },
    slots: LONG,
    mutation: { name: 'Meteorschauer', price: 1400000, desc: 'Jeder Einschlag explodiert.', effect: { kind: 'explosive', radius: 1.5, damage: 18 } },
    skins: skins(['Kasernengrün', 'plain', 0x4a5140, 0x202320, 0xa3a88f], ['Rollfeld', 'stripes', 0xd8dbde, 0x2b2f33, 0xe5341d], ['Dornbusch', 'leaf', 0x8a7a4a, 0x3a3018, 0xc7a860], ['Bronze', 'brushed', 0x9a6b3a, 0x3f2a14, 0xe0b27a], ['Kernschmelze', 'glow', 0x221a08, 0x0f0b03, 0xffd21f]),
  },
  // ── Messer ──────────────────────────────────────────────────────────────
  {
    id: 'kampfmesser', name: 'Kampfmesser', cls: 'melee', slot: 'melee', price: 6000,
    desc: 'Feststehende Klinge mit Blutrinne und Ledergriff. Überwältigt Wachen etwas schneller.',
    base: { damage: 70, interval: 0.5, magazine: 1, reloadTime: 0, spread: 0, range: 2, noiseRadius: 3, semi: true, mobility: 1.08, melee: { arc: 0.6, takedown: 0.85 } },
    slots: KNIFE,
    mutation: { name: 'Langer Arm', price: 420000, desc: 'Die Klinge trifft doppelt so weit.', effect: { kind: 'lunge', factor: 2 } },
    skins: skins(['Feldleder', 'plain', 0x2a2d30, 0x5a3820, 0xb9bec3], ['Wüstenrand', 'camo', 0xb59a66, 0x5f4c2c, 0xe0d0a0], ['Rostiger Nagel', 'rust', 0x777b7e, 0x8a4a22, 0x3a2216], ['Rosendamast', 'damascus', 0xa6adb4, 0x3b4046, 0xe4e8eb], ['Mondlicht', 'glow', 0x18202e, 0x0a0e16, 0xbfe0ff]),
  },
  {
    id: 'springer', name: 'Springmesser', cls: 'melee', slot: 'melee', price: 9000,
    desc: 'Knopf drücken, Klinge draußen. Sehr schnell, aber mit wenig Wucht.',
    base: { damage: 48, interval: 0.3, magazine: 1, reloadTime: 0, spread: 0, range: 1.8, noiseRadius: 2, semi: true, mobility: 1.12, melee: { arc: 0.55, takedown: 0.75 } },
    slots: KNIFE,
    mutation: { name: 'Funkstille', price: 460000, desc: 'Überwältigte Wachen lösen keine Pager-Rückfrage aus.', effect: { kind: 'mute' } },
    skins: skins(['Perlmutt', 'marble', 0xe8e4ea, 0xa9a0b5, 0xd8c08a], ['Rockabilly', 'stripes', 0x111214, 0xc4202a, 0xf2efe8], ['Ebenholz', 'wood', 0x2c1a12, 0x120a06, 0x5a3a26], ['Regenbogenstahl', 'fade', 0x3ac0e0, 0x8a3fd0, 0xf0b030], ['Neonschild', 'neon', 0x14121c, 0xff3a5a, 0x3affd0]),
  },
  {
    id: 'butterfly', name: 'Butterfly', cls: 'melee', slot: 'melee', price: 18000,
    desc: 'Balisong mit zwei schwingenden Griffhälften. Wirbelt beim Ziehen und Betrachten durch die Finger.',
    base: { damage: 55, interval: 0.34, magazine: 1, reloadTime: 0, spread: 0, range: 1.9, noiseRadius: 3, semi: true, mobility: 1.12, melee: { arc: 0.6, takedown: 0.7 } },
    slots: KNIFE,
    mutation: { name: 'Flügelschlag', price: 480000, desc: 'Treffer springen auf drei weitere Gegner in der Nähe über.', effect: { kind: 'chain', jumps: 3, range: 5, factor: 0.8 } },
    skins: skins(['Blankstahl', 'brushed', 0xb8bec4, 0x5a6067, 0xeef1f3], ['Nachtfalter', 'splinter', 0x2a2438, 0x110e18, 0x8d7bb0], ['Monarch', 'comic', 0xf08a1c, 0x141516, 0xfff2d8], ['Morpho', 'scales', 0x1a5fd0, 0x0a1f4a, 0x7fe0ff], ['Glühwürmchen', 'glow', 0x1a2410, 0x0b1006, 0xd8ff4a]),
  },
  {
    id: 'karambit', name: 'Karambit', cls: 'melee', slot: 'melee', price: 26000,
    desc: 'Gebogene Klinge mit Fingerring. Weiter Schnitt, der mehrere Gegner erwischt.',
    base: { damage: 62, interval: 0.4, magazine: 1, reloadTime: 0, spread: 0, range: 1.8, noiseRadius: 3, semi: true, mobility: 1.1, melee: { arc: 0.95, takedown: 0.75, sweep: true } },
    slots: KNIFE,
    mutation: { name: 'Adrenalin', price: 520000, desc: 'Jeder Treffer und jede Überwältigung heilt 25 Lebenspunkte.', effect: { kind: 'leech', health: 25 } },
    skins: skins(['Tigerkralle', 'tiger', 0xe08a24, 0x17100a, 0xf6c070], ['Lavendel', 'fade', 0xc9a8f0, 0x7a5bd0, 0xf5d6ff], ['Dschungelboden', 'leaf', 0x4a5a30, 0x202816, 0x9a8a48], ['Blutmond', 'facets', 0xa0142a, 0x35060e, 0xff9aa8], ['Giftzahn', 'glow', 0x14281a, 0x08120b, 0x6bff7a]),
  },
  {
    id: 'machete', name: 'Machete', cls: 'melee', slot: 'melee', price: 14000,
    desc: 'Langes, schweres Blatt. Langsam, trifft aber weit und hart.',
    base: { damage: 95, interval: 0.7, magazine: 1, reloadTime: 0, spread: 0, range: 2.5, noiseRadius: 5, semi: true, mobility: 1.03, melee: { arc: 0.8, takedown: 0.95, sweep: true } },
    slots: KNIFE,
    mutation: { name: 'Klingensturm', price: 440000, desc: 'Schneidet auch durch Schilde.', effect: { kind: 'pierce' } },
    skins: skins(['Gartenhütte', 'plain', 0x8d9398, 0x2c1d14, 0xc9ced2], ['Zuckerrohr', 'stripes', 0x7a9a3a, 0x2c3a14, 0xf0ecc0], ['Dschungelrost', 'rust', 0x7f8486, 0x93501f, 0x3a2416], ['Haifisch', 'scales', 0x6d8290, 0x26323a, 0xd6e2ea], ['Höllentor', 'lava', 0x180e0c, 0xff4a12, 0xffb03a]),
  },
];
