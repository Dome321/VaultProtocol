import { gateOpen } from './levelgate';
/**
 * Eigene Figur: Aussehen (Maske, Kleidung, Abzeichen) und nützliche Ausrüstung (Schuhe, Handschuhe, Rucksack).
 * Reine Daten, die Modelle dazu stehen in `render/models/character.ts`.
 */

export type CharacterSlot = 'mask' | 'outfit' | 'accent' | 'shoes' | 'gloves' | 'back';
export const CHARACTER_SLOTS: readonly CharacterSlot[] = ['mask', 'outfit', 'accent', 'shoes', 'gloves', 'back'];

/** Wirkung im Einsatz; 1 = unverändert. */
export interface Gear {
  /** Reichweite der eigenen Schrittgeräusche. */
  stepNoise: number;
  speed: number;
  /** Dauer beim Gedrückthalten (Türen, Beute, Takedown). */
  hold: number;
  /** Wie stark Beute bremst. */
  carry: number;
}
export const NO_GEAR: Readonly<Gear> = { stepNoise: 1, speed: 1, hold: 1, carry: 1 };

export interface CharacterItem {
  id: string;
  slot: CharacterSlot;
  name: string;
  price: number;
  desc: string;
  gear?: Partial<Gear>;
}

export const CHARACTER_ITEMS: readonly CharacterItem[] = [
  { id: 'haube', slot: 'mask', name: 'Strickhaube', price: 0, desc: 'Kratzt, hält aber dicht.' },
  { id: 'tuch', slot: 'mask', name: 'Tuch und Schutzbrille', price: 3500, desc: 'Für staubige Tresorräume.' },
  { id: 'schweisser', slot: 'mask', name: 'Schweißerschild', price: 9000, desc: 'Schweres Blech mit dunklem Glas.' },
  { id: 'eimer', slot: 'mask', name: 'Blecheimer', price: 16000, desc: 'Zwei Löcher, ein Henkel, viel Selbstbewusstsein.' },
  { id: 'visier', slot: 'mask', name: 'Spiegelvisier', price: 45000, desc: 'Alle sehen nur sich selbst.' },
  { id: 'clown', slot: 'mask', name: 'Zirkusclown', price: 6000, desc: 'Weiße Schminke, rote Nase, grüne Haarbüschel. Keiner lacht.' },
  { id: 'harlekin', slot: 'mask', name: 'Trauriger Harlekin', price: 22000, desc: 'Schwarzweiß geteilt, eine Träne aus Gold.' },
  { id: 'sturm', slot: 'mask', name: 'Sturmhaube mit Brille', price: 12000, desc: 'Was auch die andere Seite trägt.' },
  { id: 'atem', slot: 'mask', name: 'Atemschutz', price: 14000, desc: 'Zwei Filter und ein ernster Blick.' },
  { id: 'neonmaske', slot: 'mask', name: 'Leuchtgesicht', price: 60000, desc: 'Schwarze Maske, in der dünne Leuchtlinien ein Gesicht zeichnen.' },
  { id: 'sonnenbrille', slot: 'mask', name: 'Sonnenbrille und Hut', price: 18000, desc: 'Unauffällig, wenn man 1948 lebt.' },
  { id: 'gold', slot: 'mask', name: 'Vergoldetes Gesicht', price: 350000, desc: 'Handarbeit aus dem ersten großen Barren.' },

  { id: 'arbeit', slot: 'outfit', name: 'Arbeitskleidung', price: 0, desc: 'Fällt in jeder Hintergasse durch.' },
  { id: 'overall', slot: 'outfit', name: 'Oranger Overall', price: 5000, desc: 'Sieht aus, als gehörtest du zur Baustelle.' },
  { id: 'oliv', slot: 'outfit', name: 'Feldjacke', price: 8000, desc: 'Viele Taschen für viele kleine Dinge.' },
  { id: 'anzug', slot: 'outfit', name: 'Nadelstreifen', price: 24000, desc: 'Die Krawatte hat die Farbe deines Abzeichens.' },
  { id: 'geschaeft', slot: 'outfit', name: 'Schwarzer Anzug', price: 15000, desc: 'Einreiher, weißes Hemd, schmale Krawatte.' },
  { id: 'taktisch', slot: 'outfit', name: 'Taktische Weste', price: 28000, desc: 'Plattenträger, Magazintaschen, Funkgerät.' },
  { id: 'kapuze', slot: 'outfit', name: 'Kapuzenpulli', price: 3000, desc: 'Jeans, Turnschuhe, Kapuze. Straße eben.' },
  { id: 'leder', slot: 'outfit', name: 'Lederjacke', price: 11000, desc: 'Schräger Reißverschluss, Nieten, Benzingeruch.' },
  { id: 'neon', slot: 'outfit', name: 'Neonnähte', price: 52000, desc: 'Schwarzer Anzug mit haarfeinen Leuchtstreifen in der Farbe deines Abzeichens.' },
  { id: 'zirkus', slot: 'outfit', name: 'Zirkusanzug', price: 19000, desc: 'Karos, Rüschen und viel zu große Knöpfe.' },
  { id: 'arzt', slot: 'outfit', name: 'Arztkittel', price: 9000, desc: 'Niemand hält jemanden mit Klemmbrett auf.' },
  { id: 'wachmann', slot: 'outfit', name: 'Wachuniform', price: 34000, desc: 'Sieht echt aus. Getäuscht wird trotzdem niemand.' },
  { id: 'weiss', slot: 'outfit', name: 'Weißer Abendanzug', price: 60000, desc: 'Nur für Leute, die keine Flecken machen.' },

  { id: 'gelb', slot: 'accent', name: 'Gelb', price: 0, desc: 'Streifen auf der Brust.' },
  { id: 'weissband', slot: 'accent', name: 'Weiß', price: 0, desc: 'Streifen auf der Brust.' },
  { id: 'rot', slot: 'accent', name: 'Rot', price: 0, desc: 'Streifen auf der Brust.' },
  { id: 'gruen', slot: 'accent', name: 'Grün', price: 0, desc: 'Streifen auf der Brust.' },
  { id: 'cyan', slot: 'accent', name: 'Eisblau', price: 1500, desc: 'Streifen auf der Brust.' },
  { id: 'pink', slot: 'accent', name: 'Neonpink', price: 1500, desc: 'Streifen auf der Brust.' },
  { id: 'lila', slot: 'accent', name: 'Violett', price: 1500, desc: 'Streifen auf der Brust.' },
  { id: 'orange', slot: 'accent', name: 'Orange', price: 1500, desc: 'Streifen auf der Brust.' },

  { id: 'stiefel', slot: 'shoes', name: 'Stiefel', price: 0, desc: 'Fest und laut.' },
  { id: 'gummi', slot: 'shoes', name: 'Gummisohlen', price: 38000, desc: 'Schritte sind 30 % weniger weit zu hören.', gear: { stepNoise: 0.7 } },
  { id: 'lauf', slot: 'shoes', name: 'Laufschuhe', price: 55000, desc: 'Du bist 7 % schneller, deine Schritte aber 15 % weiter zu hören.', gear: { speed: 1.07, stepNoise: 1.15 } },

  { id: 'stoff', slot: 'gloves', name: 'Stoffhandschuhe', price: 0, desc: 'Keine Abdrücke, kein Gefühl.' },
  { id: 'griff', slot: 'gloves', name: 'Griffhandschuhe', price: 42000, desc: 'Alles, wofür du F hältst, geht 15 % schneller.', gear: { hold: 0.85 } },
  { id: 'mechanik', slot: 'gloves', name: 'Mechanikhandschuhe', price: 140000, desc: 'Alles, wofür du F hältst, geht 25 % schneller.', gear: { hold: 0.75 } },

  { id: 'ohne', slot: 'back', name: 'Nichts', price: 0, desc: 'Freier Rücken.' },
  { id: 'tragegestell', slot: 'back', name: 'Tragegestell', price: 75000, desc: 'Beute bremst dich nur halb so stark.', gear: { carry: 0.5 } },
];

/** Was die Figur gerade trägt. */
export type CharacterFit = Record<CharacterSlot, string>;

export interface CharacterState {
  /** Gekaufte Teile (kostenlose stehen nicht drin). */
  owned: string[];
  fit: CharacterFit;
}

export const DEFAULT_FIT: Readonly<CharacterFit> = { mask: 'haube', outfit: 'arbeit', accent: 'gelb', shoes: 'stiefel', gloves: 'stoff', back: 'ohne' };

const byId = new Map(CHARACTER_ITEMS.map((i) => [i.id, i]));
export const characterItem = (id: string): CharacterItem | undefined => byId.get(id);
export const itemsFor = (slot: CharacterSlot): CharacterItem[] => CHARACTER_ITEMS.filter((i) => i.slot === slot);

export const newCharacter = (): CharacterState => ({ owned: [], fit: { ...DEFAULT_FIT } });

export const ownsPart = (c: CharacterState, id: string): boolean => c.owned.includes(id) || byId.get(id)?.price === 0;

/** Teil kaufen und gleich anziehen. */
export function buyPart(w: { balance: number; xp?: number }, c: CharacterState, id: string): 'ok' | 'locked' | 'insufficientFunds' | 'alreadyOwned' | 'unknown' {
  const item = byId.get(id);
  if (!item) return 'unknown';
  if (ownsPart(c, id)) return 'alreadyOwned';
  if (!gateOpen(w.xp, id)) return 'locked';
  if (w.balance < item.price) return 'insufficientFunds';
  w.balance -= item.price;
  c.owned.push(id);
  c.fit[item.slot] = id;
  return 'ok';
}

export function wearPart(c: CharacterState, id: string): boolean {
  const item = byId.get(id);
  if (!item || !ownsPart(c, id)) return false;
  c.fit[item.slot] = id;
  return true;
}

/** Wirkung der angezogenen Teile zusammengenommen. */
export function gearOf(fit: CharacterFit | undefined): Gear {
  const g: Gear = { ...NO_GEAR };
  if (!fit) return g;
  for (const slot of CHARACTER_SLOTS) {
    const add = byId.get(fit[slot])?.gear;
    if (add) for (const k of Object.keys(add) as (keyof Gear)[]) g[k] *= add[k]!;
  }
  return g;
}

/** Nur bekannte Teile am richtigen Platz (Daten von anderen Rechnern oder aus dem Spielstand). */
export function sanitizeFit(raw: unknown): CharacterFit {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<CharacterSlot, unknown>>;
  const fit: CharacterFit = { ...DEFAULT_FIT };
  for (const slot of CHARACTER_SLOTS) {
    const id = r[slot];
    if (typeof id === 'string' && byId.get(id)?.slot === slot) fit[slot] = id;
  }
  return fit;
}

export function sanitizeCharacter(raw: unknown): CharacterState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { owned?: unknown; fit?: unknown };
  const owned = Array.isArray(r.owned) ? [...new Set(r.owned.filter((i): i is string => typeof i === 'string' && (byId.get(i)?.price ?? 0) > 0))] : [];
  const c: CharacterState = { owned, fit: sanitizeFit(r.fit) };
  for (const slot of CHARACTER_SLOTS) if (!ownsPart(c, c.fit[slot])) c.fit[slot] = DEFAULT_FIT[slot];
  return c;
}
