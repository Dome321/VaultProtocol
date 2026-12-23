/** Tarnungen: 27 für alle Waffen, dazu fünf eigene je Waffe (`weaponCatalog.ts`). Reine Daten, gemalt wird in `render/weapons/skinTextures.ts`. */

export type SkinPattern =
  | 'plain' | 'stripes' | 'camo' | 'facets' | 'glow'
  | 'woodland' | 'digital' | 'tiger' | 'leaf' | 'splinter'
  | 'carbon' | 'damascus' | 'brushed' | 'wood' | 'rust'
  | 'hex' | 'scales' | 'snake' | 'marble' | 'topo'
  | 'fade' | 'splatter' | 'comic' | 'neon' | 'lava' | 'galaxy' | 'ice' | 'circuit' | 'koi';

export interface SkinDef {
  id: string;
  name: string;
  price: number;
  /** Grundfarbe, Kontrast, Akzent. */
  colors: readonly [number, number, number];
  pattern: SkinPattern;
}

const s = (id: string, name: string, pattern: SkinPattern, price: number, a: number, b: number, c: number): SkinDef => ({ id, name, pattern, price, colors: [a, b, c] });

/** Passen auf jede Waffe, auch auf Messer. Gekauft wird je Waffe. */
export const COMMON_SKINS: readonly SkinDef[] = [
  s('u-waldrand', 'Waldrand', 'woodland', 3000, 0x4d5a36, 0x2a2d1f, 0x8a7750),
  s('u-duene', 'Düne', 'woodland', 3000, 0xc2a572, 0x8a6b42, 0xe2d2a8),
  s('u-pixelstadt', 'Pixelstadt', 'digital', 5000, 0x8c949b, 0x3b4147, 0xd6dadd),
  s('u-pixelwald', 'Pixelwald', 'digital', 5000, 0x5d6b45, 0x272e1f, 0xa3a37c),
  s('u-dschungeltiger', 'Dschungeltiger', 'tiger', 7000, 0x6d7a42, 0x14170f, 0x9aa866),
  s('u-schneetiger', 'Schneetiger', 'tiger', 9000, 0xe6eaec, 0x23272c, 0xa8b4bd),
  s('u-eichenlaub', 'Eichenlaub', 'leaf', 8000, 0x6a5a35, 0x2e2a1a, 0xb0813a),
  s('u-scherben', 'Scherben', 'splinter', 8000, 0x3a5a78, 0x172636, 0xc7d6e2),
  s('u-wurzelholz', 'Wurzelholz', 'wood', 12000, 0x7b4a26, 0x3a1e0e, 0xb67a42),
  s('u-schrottplatz', 'Schrottplatz', 'rust', 12000, 0x6f7377, 0x8c4a22, 0x3b2115),
  s('u-kohlefaser', 'Kohlefaser', 'carbon', 16000, 0x33373c, 0x121416, 0x666d75),
  s('u-hoehenlinien', 'Höhenlinien', 'topo', 16000, 0x1f3a3a, 0xe0c27a, 0x2d5552),
  s('u-wabe', 'Wabe', 'hex', 18000, 0xe0a11e, 0x1d1a14, 0xffd76a),
  s('u-klapperschlange', 'Klapperschlange', 'snake', 24000, 0xb79a68, 0x3f2f1c, 0xe6d6ac),
  s('u-buerstenstahl', 'Bürstenstahl', 'brushed', 24000, 0xa9b0b7, 0x4b5157, 0xe7ebee),
  s('u-farbbombe', 'Farbbombe', 'splatter', 28000, 0xf1efe8, 0xe0267d, 0x18a7c9),
  s('u-sprechblase', 'Sprechblase', 'comic', 32000, 0xf6d21f, 0x141516, 0xe33b2e),
  s('u-damast', 'Damast', 'damascus', 45000, 0x9aa1a8, 0x3c4147, 0xd5dade),
  s('u-drachenhaut', 'Drachenhaut', 'scales', 55000, 0x1f6b4d, 0x0a2219, 0x7be0a6),
  s('u-sonnenverlauf', 'Sonnenverlauf', 'fade', 70000, 0xf7b733, 0xd6336c, 0x5a2ea6),
  s('u-carrara', 'Carrara', 'marble', 85000, 0xf0efeb, 0x8d9096, 0xd9a93a),
  s('u-koiteich', 'Koiteich', 'koi', 95000, 0x173a5a, 0xf05a28, 0xf7f3ea),
  s('u-gletscher', 'Gletscher', 'ice', 110000, 0xbfe6f5, 0x3f86ad, 0xffffff),
  s('u-platine', 'Platine', 'circuit', 130000, 0x0f3b2b, 0x07170f, 0x66ffb0),
  s('u-neonnacht', 'Neonnacht', 'neon', 160000, 0x15131f, 0xff2fa0, 0x27e1ff),
  s('u-magma', 'Magma', 'lava', 190000, 0x1a1210, 0xff6a1a, 0xffd04a),
  s('u-spiralnebel', 'Spiralnebel', 'galaxy', 240000, 0x120c2b, 0x7a3bd1, 0x5ed1ff),
];
