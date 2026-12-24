import { levelOf } from './level';
import { CONTRACT_LEVEL, gateOpen } from './levelgate';
import { newSpecials, sanitizeSpecials, type SpecialsState } from './specials';
import { MODES, type HeistClass, type HeistMode } from './modes';
import { insertEntry, sanitizeBoards, type LeaderEntry } from './leaderboard';
import type { Debrief } from './heist';
import { CHALLENGES, evaluateChallenges } from './challenges';
import { DIFFICULTIES, isDifficulty, type Difficulty } from './difficulty';
import { equippedBuilds, newArsenal, sanitizeArsenal, type ArsenalState } from './arsenal';
import { fenceShare, repeatFactor } from './economy';
import { newCharacter, sanitizeCharacter, type CharacterState } from './character';
import { hqPerks, newHqState, sanitizeHqState, type HqState } from './headquarters';
import type { WeaponBuild } from './weapons';
import { DAILY_BONUS, dailyDoneToday, isDateKey, markDailyDone, type DailyState } from './daily';

/**
 * Kampagne: Kontostand, Ausrüstungs-Shop, Missions-Freischaltung, Fahndungsdruck (Heat), Speicherstand.
 * Reine Logik ohne DOM – das Hideout-UI (Antigravity) liest und ruft nur diese Funktionen.
 * Vertrag: docs/vertrag_m3.md
 *
 * Grundidee: Werkzeuge kosten Geld. Wer sie sich noch nicht leisten kann, spielt zuerst die
 * Einstiegsmission (Bohrer dort nur optional) und finanziert damit die Ausrüstung für größere Coups.
 */

export type ItemId = 'drill' | 'torch' | 'glasscutter' | 'zipties' | 'armor' | 'thermite' | 'cloner' | 'emp' | 'faltwagen' | 'jammer';

export interface ShopItem {
  id: ItemId;
  name: string;
  price: number;
  tag: string;
  desc: string;
  /** Verbrauchsgut: wird pro Einsatz verbraucht (Kauf erhöht den Vorrat um `packSize`). */
  consumable: boolean;
  packSize: number;
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  { id: 'drill', name: 'Thermobohrer', price: 14000, tag: 'Tresor & Schließfächer', consumable: false, packSize: 1,
    desc: 'Bohrt Schließfächer und Nebentresore auf. Laut (10 m) und kann verklemmen.' },
  { id: 'torch', name: 'Schneidbrenner', price: 9000, tag: 'Panzerung', consumable: false, packSize: 1,
    desc: 'Schneidet gepanzerte Türen auf (z. B. Geldtransporter). Laut (12 m), verklemmt aber nie.' },
  { id: 'glasscutter', name: 'Glasschneider', price: 7000, tag: 'Vitrinen', consumable: false, packSize: 1,
    desc: 'Öffnet Vitrinen leise statt sie einzuschlagen. Drucksensoren muss man trotzdem vorher abschalten.' },
  { id: 'zipties', name: 'Kabelbinder-Pack (+4)', price: 800, tag: 'Geiselkontrolle', consumable: true, packSize: 4,
    desc: 'Vier Kabelbinder zum Fesseln von Zivilisten. Verbrauchte Binder sind weg.' },
  { id: 'armor', name: 'Leichte Schutzweste', price: 18000, tag: 'Lautphase-Schutz', consumable: false, packSize: 1,
    desc: '150 statt 100 Lebenspunkte.' },
  { id: 'thermite', name: 'Thermit-Ladung', price: 6000, tag: 'Schwerer Durchbruch', consumable: true, packSize: 1,
    desc: 'Schmilzt massive Tresore, die kein Bohrer schafft. Einmalig pro Ladung.' },
  { id: 'cloner', name: 'Keycard-Kloner', price: 22000, tag: 'Elektronik / Stealth', consumable: false, packSize: 1,
    desc: 'Kopiert Zugangskarten aus kurzer Distanz, ohne Alarm.' },
  { id: 'jammer', name: 'Kamera-Störsender', price: 6500, tag: 'Kameras / Stealth', consumable: false, packSize: 1,
    desc: 'Taste H: Alle Kameras im Umkreis von 13 m sind 16 s ohne Bild, danach lädt er 24 s. Ab dem zweiten Mal sieht eine Wache nach.' },
  { id: 'faltwagen', name: 'Klappwagen', price: 4200, tag: 'Transport', consumable: false, packSize: 1,
    desc: 'Steht am Start bereit und trägt zwei Taschen. F: aufladen oder schieben, G: loslassen. Treppen schafft er nicht.' },
  { id: 'emp', name: 'EMP-Ladung', price: 3000, tag: 'Elektronik-Sabotage', consumable: true, packSize: 1,
    desc: 'Legt Kameras, Laser und Sensoren im Umkreis für eine Weile lahm. Einmalig pro Ladung.' },
];

export interface MissionEntry {
  id: string;
  num: number;
  name: string;
  /** Überfallklasse: schnell, mittel oder groß. */
  cls: HeistClass;
  /** Ungefähre Dauer in Minuten. */
  minutes: number;
  /** Spielbare Missionsdefinition vorhanden? (sonst „in Arbeit“) */
  playable: boolean;
  /** Freischaltung: vorherige Mission abgeschlossen … */
  requiresMission?: string;
  /** … und diese Ausrüstung besessen. */
  requiresItems?: ItemId[];
}

export const MISSIONS: readonly MissionEntry[] = [
  { id: 'm01-lindenhof', num: 1, name: 'Filiale Lindenhof', cls: 'mittel', minutes: 12, playable: true },
  { id: 'm02-konvoi', num: 2, name: 'Konvoi 7', cls: 'mittel', minutes: 15, playable: true, requiresMission: 'm01-lindenhof', requiresItems: ['torch'] },
  { id: 'm03-kronberg', num: 3, name: 'Haus Kronberg', cls: 'mittel', minutes: 18, playable: true, requiresMission: 'm02-konvoi', requiresItems: ['glasscutter'] },
  { id: 'm04-sektor4', num: 4, name: 'Hafen-Zolldepot Sektor 4', cls: 'mittel', minutes: 20, playable: true, requiresMission: 'm03-kronberg', requiresItems: ['drill'] },
  { id: 'm05-vandenberg', num: 5, name: 'Privatbank Vandenberg', cls: 'mittel', minutes: 25, playable: true, requiresMission: 'm04-sektor4', requiresItems: ['cloner'] },
  { id: 'm06-coldvault', num: 6, name: 'Datenbunker ColdVault', cls: 'gross', minutes: 25, playable: true, requiresMission: 'm05-vandenberg', requiresItems: ['drill'] },
  { id: 'm07-mirage', num: 7, name: 'Casino Grand Mirage', cls: 'gross', minutes: 45, playable: true, requiresMission: 'm06-coldvault', requiresItems: ['armor'] },
  { id: 'm08-belvedere', num: 8, name: 'Galerie Belvedere', cls: 'mittel', minutes: 25, playable: true, requiresMission: 'm07-mirage' },
  { id: 'm09-muenzamt', num: 9, name: 'Münzamt Nord', cls: 'gross', minutes: 50, playable: true, requiresMission: 'm08-belvedere', requiresItems: ['thermite'] },
  { id: 'm10-reserve', num: 10, name: 'Die Bundesreserve', cls: 'gross', minutes: 65, playable: true, requiresMission: 'm09-muenzamt', requiresItems: ['thermite'] },
];

/** Schnelle Überfälle: von Anfang an offen, ohne Ausrüstung spielbar, zählen nicht zum Kampagnen-Fortschritt. */
export const QUICK_HEISTS: readonly MissionEntry[] = [
  { id: 's01-tankstelle', num: 1, name: 'Tankstelle Nordring', cls: 'schnell', minutes: 4, playable: true },
  { id: 's02-supermarkt', num: 1, name: 'Markt am Ring', cls: 'schnell', minutes: 6, playable: true },
  { id: 's03-juwelier', num: 1, name: 'Juwelier Perlgasse', cls: 'schnell', minutes: 4, playable: true },
  { id: 's04-pfandhaus', num: 1, name: 'Pfandhaus Kranich', cls: 'schnell', minutes: 4, playable: true },
  { id: 's05-elektromarkt', num: 1, name: 'Elektromarkt Voltek', cls: 'schnell', minutes: 5, playable: true },
  { id: 's06-postamt', num: 1, name: 'Postamt Südring', cls: 'schnell', minutes: 6, playable: true },
];

/** Sonderaufträge: mittlere und große Überfälle neben der Kampagne, zählen nicht zu ihrem Fortschritt. */
export const CONTRACTS: readonly MissionEntry[] = [
  { id: 's07-stadtbank', num: 1, name: 'Stadtbank Altmarkt', cls: 'mittel', minutes: 12, playable: true, requiresMission: 'm01-lindenhof' },
  { id: 's08-depot', num: 2, name: 'Werttransport-Depot West', cls: 'mittel', minutes: 18, playable: true, requiresMission: 'm03-kronberg' },
  { id: 's09-hotel', num: 3, name: 'Grandhotel Aurelia', cls: 'gross', minutes: 45, playable: true, requiresMission: 'm06-coldvault' },
];

/** Alles Spielbare, schnelle Überfälle zuerst. */
export const ALL_HEISTS: readonly MissionEntry[] = [...QUICK_HEISTS, ...MISSIONS, ...CONTRACTS];
export const heistById = (id: string): MissionEntry | undefined => ALL_HEISTS.find((m) => m.id === id);

export interface MissionRecord {
  completed: boolean;
  bestRank: Debrief['rank'] | null;
  bestLoot: number;
  ghost: boolean;
  attempts: number;
  /** Schnellste erfolgreiche Flucht in Sekunden (null = noch nie geschafft). */
  bestTime: number | null;
}

/**
 * Version des Speicherstands. v4: neues Geldsystem und Waffenkammer – ältere Stände werden nicht übernommen
 * (Entscheidung des Nutzers: alle fangen neu an; `main.ts` hebt den alten Stand als Sicherung auf).
 */
export const SAVE_VERSION = 4;

/** Stammt dieser Spielstand aus der Zeit vor dem neuen Geldsystem? */
export function isLegacySave(json: string | null): boolean {
  if (!json) return false;
  try {
    const raw = JSON.parse(json) as { version?: unknown; balance?: unknown } | null;
    return !!raw && typeof raw === 'object' && typeof raw.balance === 'number' && !(typeof raw.version === 'number' && raw.version >= 4);
  } catch {
    return false;
  }
}

/** Laufende Kampagnen-Statistik (für den Abschluss-Bildschirm). */
export interface CampaignStats {
  /** Gespielte Einsätze (auch gescheiterte). */
  heists: number;
  /** Insgesamt erbeutet (ausgezahlte Beute ohne Bonus). */
  totalLoot: number;
  /** Lautlose Einsätze. */
  ghosts: number;
  /** Festnahmen. */
  arrests: number;
  /** Wie oft die Komplizin zurückgelassen wurde. */
  crewLost: number;
  /** Von der Komplizin gesicherte Beute (nur bei geglückter Flucht). */
  crewLoot: number;
  /** Von der Komplizin gestörte Kameras. */
  camerasJammed: number;
}

export interface CampaignState {
  version: number;
  balance: number;
  /** Dauerhafte Ausrüstung. */
  owned: ItemId[];
  /** Vorrat an Verbrauchsgütern. */
  stock: Partial<Record<ItemId, number>>;
  /** Fürs nächste Einsatz ausgewählte Ausrüstung. */
  equipped: ItemId[];
  missions: Record<string, MissionRecord>;
  /** Fahndungsdruck 0..5: laute Einsätze erhöhen ihn, lautlose senken ihn. */
  heat: number;
  stats: CampaignStats;
  /** Erledigte Herausforderungen (IDs aus `CHALLENGES`). */
  challenges: string[];
  /** Gewählter Schwierigkeitsgrad für die nächsten Einsätze. */
  difficulty: Difficulty;
  /** Tages-Varianten: heute schon abgeschlossene Missionen. */
  daily: DailyState;
  /** Komplizin wurde zurückgelassen und fehlt beim nächsten Einsatz mit Crew. */
  crewInjured: boolean;
  /** Lokale Bestenlisten je Mission (Top 5). */
  boards: Record<string, LeaderEntry[]>;
  /** Waffen, Aufsätze, Skins, Mutationen. */
  arsenal: ArsenalState;
  /** Hauptquartiere, Einrichtung, Fluchtwagen. */
  hq: HqState;
  /** Eigene Figur: gekaufte und angezogene Teile. */
  character: CharacterState;
  /** Zuletzt erfolgreich gespielte Mission und wie oft in Folge (Abschlag, siehe `repeatFactor`). */
  repeat: { missionId: string; count: number };
  /** Erfahrung (siehe `level.ts`). */
  xp: number;
  /** Erreichte Erfolge (IDs aus `achievements.ts`). */
  achievements: string[];
  /** Überfall des Tages und der Woche. */
  specials: SpecialsState;
}

export const START_BALANCE = 1500;
export const MAX_HEAT = 5;

export function newCampaign(): CampaignState {
  return { version: SAVE_VERSION, balance: START_BALANCE, owned: [], stock: { zipties: 4 }, equipped: ['zipties'], missions: {}, heat: 0,
    stats: { heists: 0, totalLoot: 0, ghosts: 0, arrests: 0, crewLost: 0, crewLoot: 0, camerasJammed: 0 }, challenges: [], difficulty: 'normal', daily: { date: '', done: [] }, crewInjured: false, boards: {}, arsenal: newArsenal(), hq: newHqState(), character: newCharacter(), repeat: { missionId: '', count: 0 }, xp: 0, achievements: [], specials: newSpecials() };
}

export const itemById = (id: ItemId): ShopItem => SHOP_ITEMS.find((i) => i.id === id)!;

export function hasItem(s: CampaignState, id: ItemId): boolean {
  return itemById(id).consumable ? (s.stock[id] ?? 0) > 0 : s.owned.includes(id);
}

export type BuyResult = 'ok' | 'locked' | 'insufficientFunds' | 'alreadyOwned' | 'unknown';

export function buy(s: CampaignState, id: ItemId): BuyResult {
  const item = SHOP_ITEMS.find((i) => i.id === id);
  if (!item) return 'unknown';
  if (!item.consumable && s.owned.includes(id)) return 'alreadyOwned';
  if (!gateOpen(s.xp, id)) return 'locked';
  if (s.balance < item.price) return 'insufficientFunds';
  s.balance -= item.price;
  if (item.consumable) s.stock[id] = (s.stock[id] ?? 0) + item.packSize;
  else s.owned.push(id);
  if (!s.equipped.includes(id)) s.equipped.push(id);
  return 'ok';
}

/** Ausrüstung für den nächsten Einsatz an-/abwählen (nur Vorhandenes). */
export function toggleEquip(s: CampaignState, id: ItemId): boolean {
  if (s.equipped.includes(id)) {
    s.equipped = s.equipped.filter((x) => x !== id);
    return false;
  }
  if (!hasItem(s, id)) return false;
  s.equipped.push(id);
  return true;
}

/**
 * Vorgänger-Mission, die wirklich abgeschlossen sein muss: noch nicht spielbare Missionen werden übersprungen
 * (sonst blockiert z. B. die unfertige Mission 2 alle späteren). Sobald sie spielbar ist, greift die Kette wieder.
 */
export function requiredMission(missionId: string): MissionEntry | null {
  let m = heistById(missionId);
  // für Missionen „in Arbeit“ zählt der direkte Vorgänger (sonst stünde überall „Mission 5 abschließen“)
  if (m && !m.playable) return MISSIONS.find((x) => x.id === m!.requiresMission) ?? null;
  while (m?.requiresMission) {
    const prev = MISSIONS.find((x) => x.id === m!.requiresMission);
    if (!prev) return null;
    if (prev.playable) return prev;
    m = prev;
  }
  return null;
}

export function isMissionUnlocked(s: CampaignState, missionId: string): boolean {
  const m = heistById(missionId);
  if (!m) return false;
  if (levelOf(s.xp) >= (CONTRACT_LEVEL[missionId] ?? Infinity)) return true;
  const req = requiredMission(missionId);
  if (req && !s.missions[req.id]?.completed) return false;
  return (m.requiresItems ?? []).every((i) => hasItem(s, i));
}

/** Was fehlt zur Freischaltung (für das UI). */
export function unlockHint(s: CampaignState, missionId: string): string | null {
  const m = heistById(missionId);
  if (!m || isMissionUnlocked(s, missionId)) return null;
  const parts: string[] = [];
  const req = requiredMission(missionId);
  if (req && !s.missions[req.id]?.completed) parts.push(`Mission ${req.num} abschließen${CONTRACT_LEVEL[missionId] ? ` oder Stufe ${CONTRACT_LEVEL[missionId]}` : ''}`);
  for (const i of m.requiresItems ?? []) if (!hasItem(s, i)) parts.push(itemById(i).name);
  return `Benötigt: ${parts.join(' + ')}`;
}

/** Ausrüstung, die tatsächlich in den Einsatz geht (ausgewählt und vorhanden). */
export interface Loadout {
  items: string[];
  zipties: number;
  /** Eigene Waffen (Hauptwaffe zuerst). Fehlt bei der gemeinsamen Koop-Ausrüstung, dort hat jeder seine eigenen. */
  weapons?: WeaponBuild[];
}

/**
 * Ausrüstung für den Einsatz. Mit `missionId` wird die Pflicht-Ausrüstung der Mission (`requiresItems`)
 * immer mitgenommen, auch wenn sie nicht angewählt ist – sonst könnte man sich die Mission unlösbar machen.
 */
export function buildLoadout(s: CampaignState, missionId?: string): Loadout {
  const required = (missionId ? heistById(missionId) : undefined)?.requiresItems ?? [];
  const items = [...new Set([...s.equipped, ...required])].filter((i) => hasItem(s, i));
  return { items, zipties: items.includes('zipties') ? (s.stock.zipties ?? 0) : 0, weapons: equippedBuilds(s.arsenal) };
}

/** Polizei kommt bei hohem Fahndungsdruck schneller (Sekunden Abzug auf die Anrückzeit). */
export function heatArrivalPenalty(s: CampaignState): number {
  return s.heat * 2;
}

export interface Payout {
  /** Gesicherte Beute (eigener Anteil, mit Schwierigkeits-Faktor) vor den Abzügen. */
  loot: number;
  /** Was der Hehler behält. */
  fenceCut: number;
  /** Abschlag, weil dieselbe Mission mehrmals hintereinander gespielt wurde. */
  repeatCut: number;
  ghostBonus: number;
  civilianPenalty: number;
  /** Bonus für erstmals erfüllte Herausforderungen. */
  challengeBonus: number;
  /** Erstmals erfüllte Herausforderungen dieses Einsatzes. */
  newChallenges: { id: string; label: string; bonus: number }[];
  /** Bonus für den ersten Abschluss der Tages-Variante (0 sonst). */
  dailyBonus: number;
  /** Neue persönliche Bestwerte dieses Einsatzes (nicht beim allerersten Abschluss). */
  records: { time: boolean; loot: boolean };
  /** Erreichter Platz in der Bestenliste dieser Mission (1–5) oder null. */
  boardPlace: number | null;
  total: number;
  heatBefore: number;
  heatAfter: number;
}

export const GHOST_BONUS = 0.1;
export const CIVILIAN_PENALTY = 3000;

export interface MissionUsage {
  /** Spielmodus (Schnellstart): schwerere Modi zahlen mehr. */
  mode?: HeistMode;
  /** Verbrauchte Kabelbinder. */
  ziptiesUsed: number;
  /** Verbrauchte Thermit-Ladungen. */
  thermiteUsed?: number;
  empUsed?: number;
  /** Gespielt als Tages-Variante dieses Tages („JJJJ-MM-TT“). */
  dailyDate?: string;
  /** Spieltag für die Bestenliste („JJJJ-MM-TT“). */
  playedOn?: string;
  /** Koop: Anteil an der Beute (1/Spieler). Standard 1. */
  lootShare?: number;
}

/** Name des KI-Komplizen. */
export const CREW_NAME = 'Mara';
/** Ab dieser Mission (Kampagnen-Nummer) begleitet der Komplize. */
export const CREW_FROM_MISSION = 5;

/** Komplize für diese Mission (Name) oder null. Übung, frühe Missionen und verletzte Komplizin: ohne. */
export function crewFor(missionId: string, s?: CampaignState): string | null {
  const m = heistById(missionId);
  if (!m || m.num < CREW_FROM_MISSION) return null;
  return s?.crewInjured ? null : CREW_NAME;
}

/** Heat-Aufschlag, wenn die Komplizin zurückgelassen wurde (sie wird festgenommen und verhört). */
export const CREW_LOST_HEAT = 1;

/** Kampagne durchgespielt: das Finale (letzte Mission) ist abgeschlossen. */
export function isCampaignComplete(s: CampaignState): boolean {
  return !!s.missions[MISSIONS[MISSIONS.length - 1].id]?.completed;
}

/**
 * Ergebnis eines Einsatzes verbuchen. Festnahme: keine Beute, Verbrauchsgüter trotzdem weg, Heat steigt stark.
 */

export function setDifficulty(s: CampaignState, d: Difficulty): void {
  s.difficulty = d;
}

function sanitizeDaily(raw: unknown): DailyState {
  const r = (raw ?? {}) as { date?: unknown; done?: unknown };
  if (!isDateKey(r.date)) return { date: '', done: [] };
  const done = Array.isArray(r.done) ? r.done.filter((m): m is string => typeof m === 'string' && !!heistById(m)) : [];
  return { date: r.date, done: [...new Set(done)] };
}

export function applyDebrief(s: CampaignState, d: Debrief, usage: MissionUsage): Payout {
  const heatBefore = s.heat;
  const escaped = !d.failed;
  // Schwierigkeitsgrad: höhere Stufe zahlt mehr Beute aus
  const share = Math.min(1, Math.max(0, usage.lootShare ?? 1));
  const loot = escaped ? Math.round(d.loot * DIFFICULTIES[d.difficulty ?? 'normal'].loot * (1 + MODES[usage.mode ?? 'klassisch'].bonus) * share) : 0;
  const num = heistById(d.missionId)?.num ?? 1;
  const fenced = Math.round(loot * (fenceShare(num) + hqPerks(s.hq).fence));
  const fenceCut = loot - fenced;
  const streak = s.repeat.missionId === d.missionId ? s.repeat.count : 0;
  const net = Math.round(fenced * repeatFactor(streak));
  const repeatCut = fenced - net;
  if (escaped) s.repeat = { missionId: d.missionId, count: streak + 1 };
  const ghostBonus = escaped && d.ghost ? Math.round(net * GHOST_BONUS) : 0;
  const civilianPenalty = d.civiliansKilled * CIVILIAN_PENALTY;
  const newChallenges = evaluateChallenges(d)
    .filter((c) => !s.challenges.includes(c.id))
    .map((c) => ({ id: c.id, label: c.label, bonus: c.bonus }));
  s.challenges.push(...newChallenges.map((c) => c.id));
  const challengeBonus = newChallenges.reduce((a, c) => a + c.bonus, 0);
  let dailyBonus = 0;
  if (escaped && usage.dailyDate && !dailyDoneToday(s.daily, usage.dailyDate, d.missionId)) {
    dailyBonus = Math.round(net * DAILY_BONUS);
    markDailyDone(s.daily, usage.dailyDate, d.missionId);
  }
  const total = Math.max(0, net + ghostBonus + challengeBonus + dailyBonus - civilianPenalty);
  s.balance += total;

  s.stock.zipties = Math.max(0, (s.stock.zipties ?? 0) - usage.ziptiesUsed);
  if (usage.thermiteUsed) s.stock.thermite = Math.max(0, (s.stock.thermite ?? 0) - usage.thermiteUsed);
  if (usage.empUsed) s.stock.emp = Math.max(0, (s.stock.emp ?? 0) - usage.empUsed);

  let heat = s.heat;
  // Konvoi entkommen: abgebrochen, bevor die Polizei etwas mitbekam → kein Fahndungsdruck
  if (d.failed && d.failReason === 'targetEscaped') heat += 0;
  else if (d.failReason === 'timeUp' || d.failReason === 'alarm') heat += 1;
  else if (d.failed) heat += 2;
  else if (d.ghost) heat -= 1;
  else heat += d.policeStage >= 3 ? 2 : 1;
  heat += d.civiliansKilled;
  s.heat = Math.max(0, Math.min(MAX_HEAT, heat));

  s.stats.heists++;
  s.stats.totalLoot += loot;
  if (escaped && d.ghost) s.stats.ghosts++;
  if (d.failReason === 'arrested') s.stats.arrests++;
  if (escaped) s.stats.crewLoot += nonNegInt(d.crewLoot);
  s.stats.camerasJammed += nonNegInt(d.crewJams);
  // Komplizin: hat sie diesen Crew-Einsatz verletzt ausgesessen, ist sie danach wieder dabei
  if (s.crewInjured && crewFor(d.missionId)) s.crewInjured = false;
  if (d.crewLeftBehind) {
    s.crewInjured = true;
    s.stats.crewLost++;
    s.heat = Math.min(MAX_HEAT, s.heat + CREW_LOST_HEAT);
  }

  const rec = s.missions[d.missionId] ?? { completed: false, bestRank: null, bestLoot: 0, ghost: false, attempts: 0, bestTime: null };
  rec.attempts++;
  const records = { time: false, loot: false };
  let boardPlace: number | null = null;
  if (escaped) {
    const board = (s.boards[d.missionId] ??= []);
    boardPlace = insertEntry(board, {
      rank: d.rank,
      loot,
      time: Math.max(0, Math.round(d.timeSeconds)),
      ghost: d.ghost,
      difficulty: d.difficulty ?? 'normal',
      date: isDateKey(usage.playedOn) ? usage.playedOn : '',
    });
    const time = Math.max(0, Math.round(d.timeSeconds));
    records.time = rec.completed && rec.bestTime !== null && time < rec.bestTime;
    records.loot = rec.completed && d.loot > rec.bestLoot;
    rec.bestTime = rec.bestTime === null ? time : Math.min(rec.bestTime, time);
    rec.completed = true;
    rec.bestLoot = Math.max(rec.bestLoot, d.loot);
    rec.ghost ||= d.ghost;
    if (!rec.bestRank || RANK_ORDER.indexOf(d.rank) < RANK_ORDER.indexOf(rec.bestRank)) rec.bestRank = d.rank;
  }
  s.missions[d.missionId] = rec;
  return { loot, fenceCut, repeatCut, ghostBonus, civilianPenalty, challengeBonus, newChallenges, dailyBonus, records, boardPlace, total, heatBefore, heatAfter: s.heat };
}

const RANK_ORDER: Debrief['rank'][] = ['S', 'A', 'B', 'C', 'D'];

/** Übersicht für den Hideout (Statistik-Seite). */
export interface CampaignSummary {
  missionsDone: number;
  missionsTotal: number;
  ghostMissions: number;
  /** Anzahl Missionen je bestem Rang. */
  ranks: Record<Debrief['rank'], number>;
  /** Summe der Bestzeiten aller abgeschlossenen Missionen (Sekunden). */
  bestTimeTotal: number;
  challengesDone: number;
  challengesTotal: number;
  stats: CampaignStats;
}

export function campaignSummary(s: CampaignState): CampaignSummary {
  const recs = MISSIONS.map((m) => s.missions[m.id]).filter((r): r is MissionRecord => !!r && r.completed);
  const ranks = { S: 0, A: 0, B: 0, C: 0, D: 0 } as Record<Debrief['rank'], number>;
  for (const r of recs) if (r.bestRank) ranks[r.bestRank]++;
  return {
    missionsDone: recs.length,
    missionsTotal: MISSIONS.length,
    ghostMissions: recs.filter((r) => r.ghost).length,
    ranks,
    bestTimeTotal: recs.reduce((a, r) => a + (r.bestTime ?? 0), 0),
    challengesDone: s.challenges.length,
    challengesTotal: CHALLENGES.length,
    stats: { ...s.stats },
  };
}

// ── Speicherstand ──────────────────────────────────────────────────────────

export function serialize(s: CampaignState): string {
  return JSON.stringify(s);
}

const CHALLENGE_IDS = new Set(CHALLENGES.map((c) => c.id));
const RANKS = new Set<Debrief['rank']>(['S', 'A', 'B', 'C', 'D']);

function sanitizeRepeat(raw: unknown): CampaignState['repeat'] {
  const r = (typeof raw === 'object' && raw ? raw : {}) as { missionId?: unknown; count?: unknown };
  return typeof r.missionId === 'string' && !!heistById(r.missionId) ? { missionId: r.missionId as string, count: nonNegInt(r.count) } : { missionId: '', count: 0 };
}

const nonNegInt = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

function sanitizeMissions(raw: unknown): Record<string, MissionRecord> {
  const out: Record<string, MissionRecord> = {};
  if (typeof raw !== 'object' || !raw) return out;
  const known = new Set(ALL_HEISTS.map((m) => m.id));
  for (const [id, r] of Object.entries(raw as Record<string, Partial<MissionRecord>>)) {
    if (!known.has(id) || typeof r !== 'object' || !r) continue;
    out[id] = {
      completed: r.completed === true,
      bestRank: r.bestRank && RANKS.has(r.bestRank) ? r.bestRank : null,
      bestLoot: nonNegInt(r.bestLoot),
      ghost: r.ghost === true,
      attempts: nonNegInt(r.attempts),
      bestTime: r.completed === true && typeof r.bestTime === 'number' && Number.isFinite(r.bestTime) && r.bestTime >= 0 ? Math.round(r.bestTime) : null,
    };
  }
  return out;
}

/**
 * Liest einen Speicherstand – nie Absturz. Stände vor v4 ergeben eine neue Kampagne, neuere werden so gut wie möglich gelesen;
 * unbekannte Gegenstände/Missionen fallen weg, Zahlen werden begrenzt. Nur unlesbare Daten ergeben eine neue Kampagne.
 */
export function deserialize(json: string | null): CampaignState {
  if (!json) return newCampaign();
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    if (typeof raw !== 'object' || !raw || Array.isArray(raw) || typeof raw.balance !== 'number') return newCampaign();
    if (isLegacySave(json)) return newCampaign();
    const known = new Set(SHOP_ITEMS.map((i) => i.id));
    const items = (a: unknown): ItemId[] => (Array.isArray(a) ? [...new Set(a.filter((x): x is ItemId => known.has(x)))] : []);
    const stock: Partial<Record<ItemId, number>> = {};
    for (const [k, val] of Object.entries((raw.stock ?? {}) as Record<string, unknown>)) {
      if (known.has(k as ItemId) && typeof val === 'number' && val >= 0) stock[k as ItemId] = Math.floor(val);
    }
    const st = (raw.stats ?? {}) as Partial<CampaignStats>;
    const s: CampaignState = {
      version: SAVE_VERSION,
      balance: nonNegInt(raw.balance),
      owned: items(raw.owned).filter((i) => !itemById(i).consumable),
      stock,
      equipped: [],
      missions: sanitizeMissions(raw.missions),
      heat: Math.max(0, Math.min(MAX_HEAT, Number(raw.heat) || 0)),
      stats: { heists: nonNegInt(st.heists), totalLoot: nonNegInt(st.totalLoot), ghosts: nonNegInt(st.ghosts), arrests: nonNegInt(st.arrests), crewLost: nonNegInt(st.crewLost), crewLoot: nonNegInt(st.crewLoot), camerasJammed: nonNegInt(st.camerasJammed) },
      crewInjured: raw.crewInjured === true,
      boards: sanitizeBoards(raw.boards),
      challenges: Array.isArray(raw.challenges)
        ? [...new Set(raw.challenges.filter((c): c is string => typeof c === 'string' && CHALLENGE_IDS.has(c)))]
        : [],
      difficulty: isDifficulty(raw.difficulty) ? raw.difficulty : 'normal',
      daily: sanitizeDaily(raw.daily),
      arsenal: sanitizeArsenal(raw.arsenal),
      hq: sanitizeHqState(raw.hq),
      character: sanitizeCharacter(raw.character),
      repeat: sanitizeRepeat(raw.repeat),
      xp: nonNegInt(raw.xp),
      achievements: Array.isArray(raw.achievements) ? [...new Set(raw.achievements.filter((x): x is string => typeof x === 'string' && /^[a-z0-9-]{3,30}$/.test(x)))].slice(0, 100) : [],
      specials: sanitizeSpecials(raw.specials),
    };
    s.equipped = items(raw.equipped).filter((i) => hasItem(s, i));
    return s;
  } catch {
    return newCampaign();
  }
}
