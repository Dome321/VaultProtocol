import type { PurchaseResult, Wallet } from './arsenal';
import type { Block } from './mission';
import { weaponById } from './weapons';

/**
 * Hauptquartier (Ausbau E3): Gebäude kaufen, einrichten, bemalen; nützliche Möbel und Fluchtwagen geben Vorteile im Einsatz.
 * Raster: 1 Zelle = 0,5 m, x nach Osten, z nach Süden, (0,0) = Nordwestecke. `x`/`z` eines Möbels ist seine Nordwestzelle
 * nach der Drehung. Weltkoordinaten: Mitte des Raums = Ursprung.
 */
export const CELL = 0.5;
export const HQ_HEIGHT = 3.2;
/** Obergrenze je Gebäude (Leistung). */
export const MAX_ITEMS = 120;
/** Beim Verkauf von Möbeln gibt es so viel zurück. */
export const REFUND = 0.5;

/** Vorteile im Einsatz. Im Koop zählt je Feld der beste Wert der Crew (außer `fence`, das gilt nur für einen selbst). */
export interface HqPerks {
  /** Wartezeit des Fluchtwagens bei Alarm (Sekunden, vor dem Missions-Zuschlag). */
  getawayDelay: number;
  /** Planungstafel: Laufwege der Wachen stehen im Briefing. */
  planRoutes: boolean;
  /** Hackerplatz: so viele Sekunden sind alle Kameras zu Beginn aus. */
  cameraBlackout: number;
  /** Sanitätsschrank: zusätzliche Lebenspunkte. */
  bonusHealth: number;
  /** Polizei kommt so viele Sekunden später. */
  policeDelay: number;
  /** Werkbank: Rabatt auf Aufsätze (0..1). */
  attachmentDiscount: number;
  /** Bessere Kontakte: zusätzlicher Beuteanteil vom Hehler (0..1). */
  fence: number;
}

export type HqId = 'hinterhof' | 'druckerei' | 'ubahn' | 'sternwarte' | 'frachter';

export interface HqDef {
  id: HqId;
  name: string;
  desc: string;
  price: number;
  /** Innenmaß in Zellen. */
  w: number;
  d: number;
  /** Eingang: linke Zelle der 2 Zellen breiten Tür in der Südwand. */
  door: number;
  /** Besonderheit teurer Gebäude. */
  special?: { name: string; perks: Partial<HqPerks> };
}

export const HEADQUARTERS: readonly HqDef[] = [
  { id: 'hinterhof', name: 'Hinterhofgarage', desc: 'Eng, zugig, aber bezahlt.', price: 0, w: 20, d: 16, door: 9 },
  { id: 'druckerei', name: 'Alte Druckerei', desc: 'Hohe Fenster und Platz für eine richtige Werkstatt.', price: 90000, w: 28, d: 22, door: 13 },
  { id: 'ubahn', name: 'Stillgelegte U-Bahn-Station', desc: 'Langer Bahnsteig mit eigenem Tunnel.', price: 320000, w: 44, d: 18, door: 21,
    special: { name: 'Tunnelzufahrt', perks: { getawayDelay: -6 } } },
  { id: 'sternwarte', name: 'Sternwarte am Hang', desc: 'Runder Ausblick und sehr diskrete Kundschaft.', price: 650000, w: 34, d: 34, door: 16,
    special: { name: 'Diskrete Kundschaft', perks: { fence: 0.05 } } },
  { id: 'frachter', name: 'Frachter Aurelia', desc: 'Liegt nie zweimal am selben Kai.', price: 1200000, w: 56, d: 22, door: 27,
    special: { name: 'Funkstille', perks: { policeDelay: 10, cameraBlackout: 10 } } },
];

export type VehicleId = 'kastenwagen' | 'kombi' | 'limousine' | 'rallye';

export interface VehicleDef {
  id: VehicleId;
  name: string;
  desc: string;
  price: number;
  /** Wartezeit bei Alarm in Sekunden. */
  delay: number;
}

export const VEHICLES: readonly VehicleDef[] = [
  { id: 'kastenwagen', name: 'Kastenwagen', desc: 'Springt meistens an.', price: 0, delay: 50 },
  { id: 'kombi', name: 'Kurier-Kombi', desc: 'Unauffällig und flott genug.', price: 45000, delay: 40 },
  { id: 'limousine', name: 'Schwere Limousine', desc: 'Viel Motor unter altem Blech.', price: 160000, delay: 32 },
  { id: 'rallye', name: 'Rallyewagen', desc: 'Kommt quer um die Ecke.', price: 420000, delay: 25 },
];

export type FurnitureCategory = 'nuetzlich' | 'sitzen' | 'tische' | 'spiele' | 'ausstellung' | 'bilder' | 'deko' | 'bau';

export interface FurnitureDef {
  id: string;
  name: string;
  category: FurnitureCategory;
  price: number;
  /** Grundfläche in Zellen (ungedreht) und Höhe in Metern. */
  w: number;
  d: number;
  h: number;
  /** 'floor' steht am Boden, 'wall' hängt an der Wand (Rückseite muss eine Wand berühren), 'rug' liegt flach darunter. */
  mount?: 'floor' | 'wall' | 'rug';
  /** Begehbar (Türen, Teppiche). */
  walkable?: boolean;
  /** Benutzbar: davor muss man stehen können. */
  use?: 'plan' | 'hack' | 'workbench' | 'medical' | 'game' | 'display' | 'sit';
  perks?: Partial<HqPerks>;
  /** Höchstens so oft je Gebäude. */
  limit?: number;
  /** Ausstellungsplätze (`use: 'display'`, sonst einer). */
  places?: number;
}

export const FURNITURE: readonly FurnitureDef[] = [
  // Nützlich
  { id: 'planungstafel', name: 'Planungstafel', category: 'nuetzlich', price: 12000, w: 4, d: 1, h: 2, use: 'plan', limit: 1, perks: { planRoutes: true } },
  { id: 'hackerplatz', name: 'Hackerplatz', category: 'nuetzlich', price: 38000, w: 4, d: 2, h: 1.4, use: 'hack', limit: 1, perks: { cameraBlackout: 20 } },
  { id: 'werkbank', name: 'Werkbank', category: 'nuetzlich', price: 26000, w: 4, d: 2, h: 1.1, use: 'workbench', limit: 1, perks: { attachmentDiscount: 0.15 } },
  { id: 'sanischrank', name: 'Sanitätsschrank', category: 'nuetzlich', price: 18000, w: 2, d: 1, h: 1.9, use: 'medical', limit: 1, perks: { bonusHealth: 20 } },
  { id: 'funkanlage', name: 'Funkanlage', category: 'nuetzlich', price: 52000, w: 2, d: 2, h: 1.6, use: 'hack', limit: 1, perks: { policeDelay: 6 } },
  // Sitzen
  { id: 'couch', name: 'Ledercouch', category: 'sitzen', price: 1800, w: 4, d: 2, h: 0.85, use: 'sit' },
  { id: 'ecksofa', name: 'Breites Sofa', category: 'sitzen', price: 3200, w: 6, d: 2, h: 0.85, use: 'sit' },
  { id: 'sessel', name: 'Ohrensessel', category: 'sitzen', price: 900, w: 2, d: 2, h: 1.1, use: 'sit' },
  { id: 'hocker', name: 'Barhocker', category: 'sitzen', price: 250, w: 1, d: 1, h: 0.75, use: 'sit' },
  // Tische
  { id: 'couchtisch', name: 'Couchtisch', category: 'tische', price: 500, w: 2, d: 1, h: 0.45 },
  { id: 'esstisch', name: 'Langer Tisch', category: 'tische', price: 1400, w: 4, d: 2, h: 0.76 },
  { id: 'schreibtisch', name: 'Schreibtisch', category: 'tische', price: 1100, w: 3, d: 2, h: 0.76 },
  { id: 'theke', name: 'Bartheke', category: 'tische', price: 4200, w: 5, d: 1, h: 1.1 },
  // Spiele
  { id: 'billard', name: 'Billardtisch', category: 'spiele', price: 9500, w: 5, d: 3, h: 0.85, use: 'game' },
  { id: 'pingpong', name: 'Tischtennisplatte', category: 'spiele', price: 3800, w: 6, d: 3, h: 0.76, use: 'game' },
  { id: 'arcade', name: 'Spielautomat', category: 'spiele', price: 6500, w: 2, d: 2, h: 1.8, use: 'game' },
  { id: 'dart', name: 'Dartscheibe', category: 'spiele', price: 700, w: 1, d: 1, h: 0.5, mount: 'wall', use: 'game' },
  // Ausstellung
  { id: 'vitrine', name: 'Waffenvitrine', category: 'ausstellung', price: 8000, w: 3, d: 1, h: 1.6, use: 'display' },
  { id: 'podest', name: 'Drehpodest', category: 'ausstellung', price: 24000, w: 2, d: 2, h: 1.1, use: 'display' },
  { id: 'wandhalter', name: 'Wandhalter', category: 'ausstellung', price: 2500, w: 3, d: 1, h: 0.4, mount: 'wall', use: 'display' },
  { id: 'messerbrett', name: 'Messerbrett', category: 'ausstellung', price: 6000, w: 3, d: 1, h: 0.7, mount: 'wall', use: 'display', places: 3 },
  { id: 'waffenwand', name: 'Waffenwand', category: 'ausstellung', price: 32000, w: 6, d: 1, h: 1.5, mount: 'wall', use: 'display', places: 6 },
  // Bilder
  { id: 'bild-hafen', name: 'Bild „Hafen im Nebel“', category: 'bilder', price: 1200, w: 3, d: 1, h: 0.9, mount: 'wall' },
  { id: 'bild-wueste', name: 'Bild „Rote Wüste“', category: 'bilder', price: 1200, w: 3, d: 1, h: 0.9, mount: 'wall' },
  { id: 'bild-portrait', name: 'Bild „Die Tante“', category: 'bilder', price: 2200, w: 2, d: 1, h: 1.1, mount: 'wall' },
  { id: 'bild-abstrakt', name: 'Bild „Komposition 9“', category: 'bilder', price: 5400, w: 4, d: 1, h: 1.2, mount: 'wall' },
  { id: 'stadtplan', name: 'Stadtplan', category: 'bilder', price: 400, w: 3, d: 1, h: 1, mount: 'wall' },
  // Deko
  { id: 'teppich', name: 'Teppich', category: 'deko', price: 800, w: 6, d: 4, h: 0.02, mount: 'rug', walkable: true },
  { id: 'pflanze', name: 'Große Zimmerpflanze', category: 'deko', price: 300, w: 1, d: 1, h: 1.6 },
  { id: 'regal', name: 'Bücherregal', category: 'deko', price: 700, w: 3, d: 1, h: 2 },
  { id: 'stehlampe', name: 'Stehlampe', category: 'deko', price: 350, w: 1, d: 1, h: 1.7 },
  { id: 'kuehlschrank', name: 'Kühlschrank', category: 'deko', price: 900, w: 1, d: 1, h: 1.8 },
  { id: 'geldstapel', name: 'Palette mit Bargeld', category: 'deko', price: 75000, w: 2, d: 2, h: 0.9 },
  // Bau
  { id: 'wand', name: 'Wand', category: 'bau', price: 400, w: 4, d: 1, h: HQ_HEIGHT },
  { id: 'wand-kurz', name: 'Kurze Wand', category: 'bau', price: 150, w: 1, d: 1, h: HQ_HEIGHT },
  { id: 'glaswand', name: 'Glaswand', category: 'bau', price: 1600, w: 4, d: 1, h: HQ_HEIGHT },
  { id: 'tuer', name: 'Tür', category: 'bau', price: 600, w: 2, d: 1, h: HQ_HEIGHT, walkable: true },
];

export type Surface = 'wall' | 'floor' | 'roof';

export interface MaterialDef {
  id: string;
  name: string;
  surfaces: readonly Surface[];
  /** Preis je Fläche beim ersten Mal, danach frei wählbar. */
  price: number;
}

export const MATERIALS: readonly MaterialDef[] = [
  { id: 'beton', name: 'Sichtbeton', surfaces: ['wall', 'floor', 'roof'], price: 0 },
  { id: 'putz-weiss', name: 'Weißer Putz', surfaces: ['wall', 'roof'], price: 600 },
  { id: 'putz-gruen', name: 'Flaschengrüner Anstrich', surfaces: ['wall', 'roof'], price: 900 },
  { id: 'putz-rot', name: 'Ochsenblutroter Anstrich', surfaces: ['wall', 'roof'], price: 900 },
  { id: 'putz-blau', name: 'Taubenblauer Anstrich', surfaces: ['wall', 'roof'], price: 900 },
  { id: 'ziegel', name: 'Klinker', surfaces: ['wall'], price: 2400 },
  { id: 'holz', name: 'Holzdielen', surfaces: ['wall', 'floor', 'roof'], price: 3200 },
  { id: 'fliesen', name: 'Schachbrettfliesen', surfaces: ['wall', 'floor'], price: 2800 },
  { id: 'riffelblech', name: 'Riffelblech', surfaces: ['wall', 'floor', 'roof'], price: 4500 },
  { id: 'marmor', name: 'Marmor', surfaces: ['wall', 'floor'], price: 28000 },
];

export type Rotation = 0 | 1 | 2 | 3;

export interface PlacedItem {
  uid: number;
  item: string;
  x: number;
  z: number;
  /** Vierteldrehungen im Uhrzeigersinn; Rückseite zeigt bei 0 nach Norden, 1 Osten, 2 Süden, 3 Westen. */
  rot: Rotation;
  /** Ausgestellte Waffe (nur Möbel mit `use: 'display'`). */
  content?: string;
}

export interface HqLayout {
  items: PlacedItem[];
  paint: Record<Surface, string>;
  nextUid: number;
}

export interface HqState {
  owned: HqId[];
  active: HqId;
  layouts: Partial<Record<HqId, HqLayout>>;
  vehicles: VehicleId[];
  vehicle: VehicleId;
  /** Gekaufte Materialien, je Fläche: 'wall:ziegel'. */
  materials: string[];
}

export type PlaceResult = 'ok' | 'outside' | 'overlap' | 'needsWall' | 'blocksPath' | 'limit' | 'insufficientFunds' | 'unknown';

/** Deutsche Begründung, warum etwas nicht platziert werden kann (für den Baumodus). */
export const PLACE_TEXT: Record<PlaceResult, string> = {
  ok: 'Passt',
  outside: 'Steht außerhalb des Gebäudes',
  overlap: 'Hier steht schon etwas',
  needsWall: 'Muss an einer Wand hängen',
  blocksPath: 'Versperrt den Weg',
  limit: 'Davon passt nicht mehr hinein',
  insufficientFunds: 'Zu wenig Geld',
  unknown: 'Unbekannter Gegenstand',
};

export const hqById = (id: string): HqDef | undefined => HEADQUARTERS.find((h) => h.id === id);
export const vehicleById = (id: string): VehicleDef | undefined => VEHICLES.find((v) => v.id === id);
export const furnitureById = (id: string): FurnitureDef | undefined => FURNITURE.find((f) => f.id === id);

export const newLayout = (): HqLayout => ({ items: [], paint: { wall: 'beton', floor: 'beton', roof: 'beton' }, nextUid: 1 });

export const newHqState = (): HqState => ({
  owned: ['hinterhof'], active: 'hinterhof', layouts: { hinterhof: newLayout() }, vehicles: ['kastenwagen'], vehicle: 'kastenwagen', materials: [],
});

export const activeHq = (s: HqState): HqDef => hqById(s.active)!;
export const activeLayout = (s: HqState): HqLayout => (s.layouts[s.active] ??= newLayout());

/** Belegte Zellen als Rechteck (nach Drehung). */
export function footprint(def: FurnitureDef, x: number, z: number, rot: Rotation): { x: number; z: number; w: number; d: number } {
  return rot % 2 === 0 ? { x, z, w: def.w, d: def.d } : { x, z, w: def.d, d: def.w };
}

const layerOf = (d: FurnitureDef) => d.mount ?? 'floor';
const solid = (d: FurnitureDef) => layerOf(d) === 'floor' && !d.walkable;

/** Zellen, die man nicht betreten kann. */
function blockedGrid(hq: HqDef, items: readonly PlacedItem[]): Uint8Array {
  const g = new Uint8Array(hq.w * hq.d);
  for (const it of items) {
    const def = furnitureById(it.item);
    if (!def || !solid(def)) continue;
    const f = footprint(def, it.x, it.z, it.rot);
    for (let z = f.z; z < f.z + f.d; z++) for (let x = f.x; x < f.x + f.w; x++) g[z * hq.w + x] = 1;
  }
  return g;
}

/** Vom Eingang aus erreichbare Zellen; der Spieler braucht 2 × 2 freie Zellen (1 m). */
function reachable(hq: HqDef, blocked: Uint8Array): Uint8Array {
  const seen = new Uint8Array(hq.w * hq.d);
  const touched = new Uint8Array(hq.w * hq.d);
  const fits = (x: number, z: number) => x >= 0 && z >= 0 && x + 1 < hq.w && z + 1 < hq.d &&
    !blocked[z * hq.w + x] && !blocked[z * hq.w + x + 1] && !blocked[(z + 1) * hq.w + x] && !blocked[(z + 1) * hq.w + x + 1];
  const stack: [number, number][] = [[hq.door, hq.d - 2]];
  while (stack.length) {
    const [x, z] = stack.pop()!;
    if (!fits(x, z) || seen[z * hq.w + x]) continue;
    seen[z * hq.w + x] = 1;
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) touched[(z + dz) * hq.w + x + dx] = 1;
    stack.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]);
  }
  return touched;
}

/** Grenzt die erreichbare Fläche an das Möbel? */
function canUse(hq: HqDef, reach: Uint8Array, it: PlacedItem, def: FurnitureDef): boolean {
  const f = footprint(def, it.x, it.z, it.rot);
  for (let z = f.z - 1; z <= f.z + f.d; z++) {
    for (let x = f.x - 1; x <= f.x + f.w; x++) {
      if (x < 0 || z < 0 || x >= hq.w || z >= hq.d) continue;
      if (reach[z * hq.w + x]) return true;
    }
  }
  return false;
}

/** Hängt die Rückseite vollständig an Außenwand oder gebauter Wand? */
function againstWall(hq: HqDef, items: readonly PlacedItem[], f: { x: number; z: number; w: number; d: number }, rot: Rotation): boolean {
  const walls = new Set<number>();
  for (const it of items) {
    if (it.item !== 'wand' && it.item !== 'wand-kurz') continue;
    const w = footprint(furnitureById(it.item)!, it.x, it.z, it.rot);
    for (let z = w.z; z < w.z + w.d; z++) for (let x = w.x; x < w.x + w.w; x++) walls.add(z * hq.w + x);
  }
  const back: [number, number][] = [];
  if (rot % 2 === 0) for (let x = f.x; x < f.x + f.w; x++) back.push([x, rot === 0 ? f.z - 1 : f.z + f.d]);
  else for (let z = f.z; z < f.z + f.d; z++) back.push([rot === 1 ? f.x + f.w : f.x - 1, z]);
  // Der Eingang ist keine Wand
  return back.every(([x, z]) => (z === hq.d && (x === hq.door || x === hq.door + 1) ? false : x < 0 || z < 0 || x >= hq.w || z >= hq.d || walls.has(z * hq.w + x)));
}

/** Prüft eine Stelle (Vorschau im Baumodus). `ignore`: Kennung des Möbels, das gerade verschoben wird. */
export function canPlace(hq: HqDef, layout: HqLayout, itemId: string, x: number, z: number, rot: Rotation, ignore?: number): PlaceResult {
  const def = furnitureById(itemId);
  if (!def || !Number.isInteger(x) || !Number.isInteger(z)) return 'unknown';
  const others = layout.items.filter((i) => i.uid !== ignore);
  if (others.length >= MAX_ITEMS || (def.limit && others.filter((i) => i.item === itemId).length >= def.limit)) return 'limit';
  const f = footprint(def, x, z, rot);
  if (f.x < 0 || f.z < 0 || f.x + f.w > hq.w || f.z + f.d > hq.d) return 'outside';
  const layer = layerOf(def);
  for (const o of others) {
    const od = furnitureById(o.item);
    if (!od) continue;
    const ol = layerOf(od);
    // Teppiche liegen unter allem; Wandbilder stören niemanden außer Wände, Türen, hohe Möbel und andere Wandbilder
    if ((layer === 'rug') !== (ol === 'rug')) continue;
    if (layer !== ol && layer !== 'rug' && (layer === 'wall' ? od.h : def.h) < 1.3) continue;
    const of = footprint(od, o.x, o.z, o.rot);
    if (f.x < of.x + of.w && of.x < f.x + f.w && f.z < of.z + of.d && of.z < f.z + f.d) return 'overlap';
  }
  if (layer === 'wall' && !againstWall(hq, others, f, rot)) return 'needsWall';
  const next = [...others, { uid: ignore ?? -1, item: itemId, x, z, rot }];
  // Verschobene Wand: was daran hängt, darf nicht in der Luft bleiben
  if (ignore !== undefined && !wallItemsHold(hq, next)) return 'needsWall';
  const reach = reachable(hq, blockedGrid(hq, next));
  if (!reach[(hq.d - 1) * hq.w + hq.door]) return 'blocksPath';
  for (const it of next) {
    const d = furnitureById(it.item);
    if (d?.use && !canUse(hq, reach, it, d)) return 'blocksPath';
  }
  return 'ok';
}

function wallItemsHold(hq: HqDef, items: readonly PlacedItem[]): boolean {
  return items.every((it) => {
    const d = furnitureById(it.item);
    return !d || layerOf(d) !== 'wall' || againstWall(hq, items, footprint(d, it.x, it.z, it.rot), it.rot);
  });
}

/** Möbel kaufen und aufstellen. */
export function placeItem(w: Wallet, s: HqState, itemId: string, x: number, z: number, rot: Rotation): PlaceResult {
  const layout = activeLayout(s);
  const check = canPlace(activeHq(s), layout, itemId, x, z, rot);
  if (check !== 'ok') return check;
  const { price } = furnitureById(itemId)!;
  if (w.balance < price) return 'insufficientFunds';
  w.balance -= price;
  layout.items.push({ uid: layout.nextUid++, item: itemId, x, z, rot });
  return 'ok';
}

/** Verschieben und drehen kostet nichts. */
export function moveItem(s: HqState, uid: number, x: number, z: number, rot: Rotation): PlaceResult {
  const layout = activeLayout(s);
  const it = layout.items.find((i) => i.uid === uid);
  if (!it) return 'unknown';
  const check = canPlace(activeHq(s), layout, it.item, x, z, rot, uid);
  if (check === 'ok') Object.assign(it, { x, z, rot });
  return check;
}

/** Verkaufen (halber Preis). Eine Wand, an der noch etwas hängt, bleibt stehen. */
export function removeItem(w: Wallet, s: HqState, uid: number): PlaceResult {
  const layout = activeLayout(s);
  const it = layout.items.find((i) => i.uid === uid);
  if (!it) return 'unknown';
  const rest = layout.items.filter((i) => i.uid !== uid);
  if (!wallItemsHold(activeHq(s), rest)) return 'needsWall';
  layout.items = rest;
  w.balance += Math.round((furnitureById(it.item)?.price ?? 0) * REFUND);
  return 'ok';
}

/** Waffe ausstellen (null = leeren). Nur eigene Waffen. */
export function setDisplay(s: HqState, uid: number, weapon: string | null, ownedWeapons: readonly string[], place = 0): boolean {
  const it = activeLayout(s).items.find((i) => i.uid === uid);
  const def = it && furnitureById(it.item);
  if (!it || def?.use !== 'display' || place < 0 || place >= (def.places ?? 1)) return false;
  if (weapon !== null && !(ownedWeapons.includes(weapon) && weaponById(weapon))) return false;
  const all = displayed(it);
  all[place] = weapon ?? '';
  setContent(it, all);
  return true;
}

/** Ausgestellte Waffen je Platz ('' = leer). Im Spielstand steht das mit Kommas getrennt in `content`. */
export function displayed(it: Pick<PlacedItem, 'item' | 'content'>): string[] {
  const list = (it.content ?? '').split(',');
  return Array.from({ length: furnitureById(it.item)?.places ?? 1 }, (_, i) => (weaponById(list[i] ?? '') ? list[i] : ''));
}

function setContent(it: PlacedItem, all: readonly string[]): void {
  if (all.some(Boolean)) it.content = all.join(',');
  else delete it.content;
}

export function buyHq(w: Wallet, s: HqState, id: string): PurchaseResult {
  const def = hqById(id);
  if (!def) return 'unknown';
  if (s.owned.includes(def.id)) return 'alreadyOwned';
  if (w.balance < def.price) return 'insufficientFunds';
  w.balance -= def.price;
  s.owned.push(def.id);
  s.layouts[def.id] = newLayout();
  s.active = def.id;
  return 'ok';
}

export function selectHq(s: HqState, id: string): boolean {
  const def = hqById(id);
  if (!def || !s.owned.includes(def.id)) return false;
  s.active = def.id;
  return true;
}

export function buyVehicle(w: Wallet, s: HqState, id: string): PurchaseResult {
  const def = vehicleById(id);
  if (!def) return 'unknown';
  if (s.vehicles.includes(def.id)) return 'alreadyOwned';
  if (w.balance < def.price) return 'insufficientFunds';
  w.balance -= def.price;
  s.vehicles.push(def.id);
  s.vehicle = def.id;
  return 'ok';
}

export function selectVehicle(s: HqState, id: string): boolean {
  const def = vehicleById(id);
  if (!def || !s.vehicles.includes(def.id)) return false;
  s.vehicle = def.id;
  return true;
}

/** Fläche bemalen/belegen; ein Material kostet je Fläche nur beim ersten Mal. */
export function paint(w: Wallet, s: HqState, surface: Surface, materialId: string): PurchaseResult {
  const m = MATERIALS.find((x) => x.id === materialId);
  if (!m) return 'unknown';
  if (!m.surfaces.includes(surface)) return 'doesNotFit';
  const key = `${surface}:${m.id}`;
  if (m.price > 0 && !s.materials.includes(key)) {
    if (w.balance < m.price) return 'insufficientFunds';
    w.balance -= m.price;
    s.materials.push(key);
  }
  activeLayout(s).paint[surface] = m.id;
  return 'ok';
}

export const NO_PERKS: HqPerks = {
  getawayDelay: VEHICLES[0].delay, planRoutes: false, cameraBlackout: 0, bonusHealth: 0, policeDelay: 0, attachmentDiscount: 0, fence: 0,
};

/** Vorteile aus Fluchtwagen, aktivem Gebäude und dessen Einrichtung. */
export function hqPerks(s: HqState): HqPerks {
  const p: HqPerks = { ...NO_PERKS, getawayDelay: vehicleById(s.vehicle)?.delay ?? NO_PERKS.getawayDelay };
  const add = (x: Partial<HqPerks> | undefined) => {
    if (!x) return;
    p.getawayDelay += x.getawayDelay ?? 0;
    p.planRoutes ||= x.planRoutes ?? false;
    p.cameraBlackout += x.cameraBlackout ?? 0;
    p.bonusHealth += x.bonusHealth ?? 0;
    p.policeDelay += x.policeDelay ?? 0;
    p.attachmentDiscount += x.attachmentDiscount ?? 0;
    p.fence += x.fence ?? 0;
  };
  add(activeHq(s).special?.perks);
  for (const it of activeLayout(s).items) add(furnitureById(it.item)?.perks);
  return p;
}

/** Bestmögliche Werte im ganzen Katalog – Obergrenze für Daten anderer Rechner. */
const BEST: HqPerks = (() => {
  const all = [...HEADQUARTERS.map((h) => h.special?.perks), ...FURNITURE.map((f) => f.perks)];
  const sum = (k: 'cameraBlackout' | 'bonusHealth' | 'policeDelay' | 'attachmentDiscount' | 'fence') => all.reduce((a, p) => a + (p?.[k] ?? 0), 0);
  return {
    getawayDelay: Math.min(...VEHICLES.map((v) => v.delay)) + Math.min(...HEADQUARTERS.map((h) => h.special?.perks.getawayDelay ?? 0)), planRoutes: true,
    cameraBlackout: sum('cameraBlackout'), bonusHealth: sum('bonusHealth'), policeDelay: sum('policeDelay'), attachmentDiscount: sum('attachmentDiscount'), fence: sum('fence'),
  };
})();

/** Vorteile aus fremden Daten: nur bekannte Felder, nie besser als im Spiel erreichbar. */
export function sanitizePerks(raw: unknown): HqPerks {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>;
  const num = (k: keyof HqPerks, lo: number, hi: number, std: number) => {
    const v = r[k];
    return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : std;
  };
  return {
    getawayDelay: num('getawayDelay', BEST.getawayDelay, NO_PERKS.getawayDelay, NO_PERKS.getawayDelay),
    planRoutes: r.planRoutes === true,
    cameraBlackout: num('cameraBlackout', 0, BEST.cameraBlackout, 0),
    bonusHealth: num('bonusHealth', 0, BEST.bonusHealth, 0),
    policeDelay: num('policeDelay', 0, BEST.policeDelay, 0),
    attachmentDiscount: num('attachmentDiscount', 0, BEST.attachmentDiscount, 0),
    fence: num('fence', 0, BEST.fence, 0),
  };
}

/** Koop: der beste Wert der Crew zählt. */
export function mergePerks(list: readonly (HqPerks | undefined)[]): HqPerks {
  const l = list.filter((p): p is HqPerks => !!p);
  if (!l.length) return { ...NO_PERKS };
  const max = (k: 'cameraBlackout' | 'bonusHealth' | 'policeDelay' | 'attachmentDiscount') => Math.max(...l.map((p) => p[k]));
  return {
    getawayDelay: Math.min(...l.map((p) => p.getawayDelay)), planRoutes: l.some((p) => p.planRoutes), cameraBlackout: max('cameraBlackout'),
    bonusHealth: max('bonusHealth'), policeDelay: max('policeDelay'), attachmentDiscount: max('attachmentDiscount'), fence: 0,
  };
}

/** Kollisionsblöcke des eingerichteten Raums in Weltkoordinaten (Raummitte = Ursprung). Möbel tragen die Kennung `item:<uid>`. */
export function hqBlocks(hq: HqDef, layout: HqLayout): Block[] {
  const W = hq.w * CELL;
  const D = hq.d * CELL;
  const T = 0.3;
  const wall = (id: string, x: number, z: number, w: number, d: number): Block => ({ id, kind: 'wall', pos: { x, y: HQ_HEIGHT / 2, z }, size: { x: w, y: HQ_HEIGHT, z: d } });
  const doorX = -W / 2 + hq.door * CELL;
  const left = doorX + W / 2;
  const right = W / 2 - (doorX + 2 * CELL);
  return [
    { id: 'hqFloor', kind: 'floor', pos: { x: 0, y: -0.1, z: 0 }, size: { x: W + 2 * T, y: 0.2, z: D + 2 * T } },
    wall('hqNorth', 0, -D / 2 - T / 2, W + 2 * T, T),
    wall('hqWest', -W / 2 - T / 2, 0, T, D),
    wall('hqEast', W / 2 + T / 2, 0, T, D),
    wall('hqSouthL', -W / 2 + left / 2, D / 2 + T / 2, left, T),
    wall('hqSouthR', W / 2 - right / 2, D / 2 + T / 2, right, T),
    { ...wall('hqDoor', doorX + CELL, D / 2 + T / 2, 2 * CELL, T), kind: 'door' as const },
    ...layout.items.flatMap((it): Block[] => {
      const def = furnitureById(it.item);
      if (!def || !solid(def)) return [];
      const f = footprint(def, it.x, it.z, it.rot);
      return [{
        id: `item:${it.uid}`, kind: def.category === 'bau' ? 'wall' : 'prop',
        pos: { x: -W / 2 + (f.x + f.w / 2) * CELL, y: def.h / 2, z: -D / 2 + (f.z + f.d / 2) * CELL },
        size: { x: f.w * CELL, y: def.h, z: f.d * CELL },
      }];
    }),
  ];
}

/** Startpunkt: direkt hinter dem Eingang. */
export const hqSpawn = (hq: HqDef) => ({ x: (hq.door + 1 - hq.w / 2) * CELL, y: 0, z: (hq.d / 2 - 1) * CELL });

/** Einrichtung aus Spielstand oder Netz: alles wird neu geprüft, Unpassendes fällt weg. Nie Absturz. */
export function sanitizeLayout(hq: HqDef, raw: unknown): HqLayout {
  const out = newLayout();
  const r = (typeof raw === 'object' && raw ? raw : {}) as { items?: unknown; paint?: unknown };
  const p = (typeof r.paint === 'object' && r.paint ? r.paint : {}) as Record<string, unknown>;
  for (const surface of ['wall', 'floor', 'roof'] as const) {
    const m = MATERIALS.find((x) => x.id === p[surface]);
    if (m?.surfaces.includes(surface)) out.paint[surface] = m.id;
  }
  const items = Array.isArray(r.items) ? r.items.slice(0, MAX_ITEMS * 2) : [];
  // Wände zuerst, damit Bilder an ihnen Halt finden
  const mounted = (i: unknown) => (furnitureById(String((i as PlacedItem | null)?.item))?.mount === 'wall' ? 1 : 0);
  for (const i of [...items].sort((a, b) => mounted(a) - mounted(b))) {
    const it = (typeof i === 'object' && i ? i : {}) as Partial<PlacedItem>;
    if (typeof it.item !== 'string' || typeof it.x !== 'number' || typeof it.z !== 'number' || ![0, 1, 2, 3].includes(it.rot as number)) continue;
    if (canPlace(hq, out, it.item, it.x, it.z, it.rot as Rotation) !== 'ok') continue;
    const placed: PlacedItem = { uid: out.nextUid++, item: it.item, x: it.x, z: it.z, rot: it.rot as Rotation };
    if (typeof it.content === 'string' && furnitureById(it.item)?.use === 'display') setContent(placed, displayed({ item: it.item, content: it.content }));
    out.items.push(placed);
  }
  return out;
}

export function sanitizeHqState(raw: unknown): HqState {
  const s = newHqState();
  const r = (typeof raw === 'object' && raw ? raw : {}) as Partial<Record<keyof HqState, unknown>>;
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  s.owned = HEADQUARTERS.filter((h) => h.price === 0 || list(r.owned).includes(h.id)).map((h) => h.id);
  if (s.owned.includes(r.active as HqId)) s.active = r.active as HqId;
  const layouts = (typeof r.layouts === 'object' && r.layouts ? r.layouts : {}) as Record<string, unknown>;
  s.layouts = Object.fromEntries(s.owned.map((id) => [id, sanitizeLayout(hqById(id)!, layouts[id])]));
  s.vehicles = VEHICLES.filter((v) => v.price === 0 || list(r.vehicles).includes(v.id)).map((v) => v.id);
  if (s.vehicles.includes(r.vehicle as VehicleId)) s.vehicle = r.vehicle as VehicleId;
  s.materials = MATERIALS.flatMap((m) => m.surfaces.map((x) => `${x}:${m.id}`)).filter((k) => list(r.materials).includes(k));
  return s;
}
