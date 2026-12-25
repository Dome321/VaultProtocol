import { en, usd } from '../i18n/lang';
import type { IncidentKind } from './living';
import type { AdminMissionCommand } from './admin';
import type { HqPerks } from './headquarters';
import { SecurityCamera, type CameraEvent } from './camera';
import { Civilian, type CivilianEvent } from './civilian';
import {
  AIM_SPEED, homeIn, PISTOL, PlayerState, resolveMelee, resolvePierce, resolveShot, HEAD_DAMAGE, isHeadshot, rayCylinder, spreadDir, targetCenter, withSilencer,
  type ShotTarget, type WeaponConfig,
} from './combat';
import { NO_GEAR, type Gear } from './character';
import { DEFAULT_AIM_FACTOR, EXTRA_GUN_SPEED, resolveWeapon, type MutationEffect, type WeaponBuild, type WeaponId } from './weapons';
import { Guard, type GuardEvent } from './guard';
import { isSwingVault, LEAF_OPEN, leafId } from './vaultLeaf';
import { ContractDesk } from './contracts';
import { findFocus, HoldInteraction, type FocusResult, type Interactable } from './interaction';
import { LOOT_KINDS, type LootKind } from './loot';
import { add, angleXZ, distance, distanceXZ, hashSeed, Rng, scale, sub, vec3, wrapAngle, type Vec3 } from './math';
import { lightLevelAt, type EscapeRoute, type MissionDefinition, type MissionInteractable } from './mission';
import type { HeistMode } from './modes';
import { NavGrid } from './navgrid';
import { NOISE_RADIUS, type NoiseEvent, type Stance } from './perception';
import { CART_DODGE, CART_KINDS, CART_RANGE, cartBefore, cartFits, FOLDING_CART, followPlayer, MISSION_CARTS, parkingSpot, type Cart, type CartSpawn } from './cart';
import { DEFAULT_POLICE, PoliceDirector, type Flashbang, type PoliceCall, type PoliceEvent } from './police';
import { laserActiveAt, laserTouches, type LaserState } from './security';
import { DEFAULT_HACK } from './tools';
import { DEFAULT_DRILL, DEFAULT_LOCKPICK, DEFAULT_TORCH, DEFAULT_THERMITE, DrillJob, LockpickGame } from './tools';
import { Convoy } from './convoy';
import { Sweeper } from './sweepers';
import { cameraConfigFor, DIFFICULTIES, guardConfigFor, type Difficulty } from './difficulty';
import type { GuardConfig } from './guard';
import type { GuardSpawn } from './mission';
import { Companion, type CrewCommand } from './crew';
import { CrewDriver } from './crewsession';
import { extraGuardSpawns, koopBalance, scalePolice } from './koopbalance';
import { Operative, operativeStart } from './operative';

/**
 * Laufende Mission: verbindet Wachen, Kameras, Interaktionen, Beutetaschen, Pager und Alarmstatus.
 * Kennt keine Grafik – der Renderer liefert Eingaben und eine Sichtlinien-Funktion.
 * Vertrag für Render/UI/Audio: docs/vertrag_m1.md
 */

/** Geschwindigkeit beim Schieben, leer und je Tasche weniger. */
const CART_SPEED = 0.9;
const CART_LOAD_SLOW = 0.035;
/** Alle so viele Meter ein Rollgeräusch; Hörweite je Gangart. */
const CART_NOISE_STEP = 0.9;
const CART_NOISE = { crouch: 1.5, stand: 5.5, sprint: 11 } as const;
/** Sekunden je Tasche beim Ausladen am Fluchtpunkt. */
const CART_UNLOAD = 0.35;

export type HeistStatus = 'stealth' | 'loud' | 'escaped' | 'failed';

export interface PlayerFrameInput {
  pos: Vec3;
  lookDir: Vec3;
  stance: Stance;
  moving: boolean;
  holdingInteract: boolean;
  /** Tasche ablegen/werfen – true nur im Frame des Tastendrucks. */
  dropBag?: boolean;
  /** F gerade gedrückt (Flanke) – Minispiel-Aktion. */
  actionPressed?: boolean;
  /** Linke Maustaste gehalten – schießen (M2b). */
  firing?: boolean;
  /** R gedrückt (Flanke) – nachladen (M2b). */
  reload?: boolean;
  /** Rechte Maustaste gehalten – zielen. */
  aiming?: boolean;
  /** Waffe wechseln: Platz (0 = Hauptwaffe), 'next'/'prev' oder 'hand' = wegstecken (Flanke). */
  switchWeapon?: number | 'next' | 'prev' | 'hand';
  /** Q gedrückt (Flanke) – Zivilisten einschüchtern (M2b). */
  shout?: boolean;
  /** T gedrückt (Flanke) – Münze zur Ablenkung werfen. */
  throwItem?: boolean;
  /** H gedrückt (Flanke) – Störsender gegen Kameras. */
  jammer?: boolean;
  /** Befehl an den Komplizen (Flanke, z. B. aus dem Befehlsrad). */
  crewCommand?: CrewCommand;
  /** Kameraposition (Standard: pos + 0.6 stehend / + 0.3 geduckt). */
  eyePos?: Vec3;
}

/** Punkt `h` Meter über den Füßen: Obergeschoss und Keller liegen nicht auf Höhe 0. */
const over = (p: Vec3, h: number): Vec3 => vec3(p.x, p.y + h, p.z);

/** So lange gilt man nach Drohungen oder Schüssen nicht mehr als Kunde. */
const MENACE_SECONDS = 20;
/** Mit leeren Händen läuft es sich etwas leichter. */
const EMPTY_HANDS_SPEED = 1.05;
/** Wachen mit Q zur Aufgabe zwingen. */
export const THREATEN = { range: 7, angle: (30 * Math.PI) / 180, seconds: 6 } as const;
/** Ausspähen: Reichweite, Blickwinkel und nötige Zeit. */
export const SCOUT = { range: 22, angle: (7 * Math.PI) / 180, seconds: 0.6 } as const;

/** Handstörsender: Umkreis in Metern, Wirkdauer und Ladezeit in Sekunden. */
export const JAMMER = { radius: 13, seconds: 16, recharge: 24 } as const;

/** Modus „Sturm“: so viele Sekunden nach dem Start geht der Alarm los. */
export const STORM_DELAY = 3;

export interface HeistOptions {
  /** Zufalls-Saat (Standard: aus der Missions-ID). */
  seed?: number;
  /** Start-Ausrüstung, überschreibt mission.loadout. */
  loadout?: string[];
  /** Platz „Hand“ im Inventar: man beginnt mit leeren Händen (außer im Sturm), und eine sichtbare Waffe fällt auf. */
  handSlot?: boolean;
  /** Funkaufträge während des Überfalls. */
  contracts?: boolean;
  /** Betäubungswaffen (Web-Fassung): Unbeteiligte sind kein Ziel, Schüsse und Schläge gehen an ihnen vorbei. */
  sparing?: boolean;
  /** Vorrat an Kabelbindern (aus der Kampagne). Standard: 4, wenn 'zipties' in der Ausrüstung. */
  zipties?: number;
  /** Abzug auf die Polizei-Anrückzeit (Fahndungsdruck, Sekunden). */
  policeArrivalPenalty?: number;
  /** Schwierigkeitsgrad (Standard: normal). */
  difficulty?: Difficulty;
  /** Spielmodus (Schnellstart), Standard: klassisch. */
  mode?: HeistMode;
  /** Zeitlimit in Sekunden für den Modus „zeit“. */
  timeLimit?: number;
  /** KI-Komplize mit diesem Namen begleitet den Einsatz (Meilenstein 5). */
  crew?: string;
  /** Waffen je Spieler (Platz → Hauptwaffe, Seitenwaffe). Fehlt: einfache Dienstpistole. */
  weapons?: WeaponBuild[][];
  /** Wirkung der Kleidung je Spieler. */
  gear?: Gear[];
  /** Vorteile aus Hauptquartier und Fluchtwagen. Fehlt: Missionswerte unverändert (Tests, ?test). */
  perks?: HqPerks;
  /** Koop: Anzahl Spieler (1–4, Standard 1). Eingaben dann als Array an `update` (docs/koop_bauplan.md). */
  players?: number;
}

/** Sichtlinien-Test (Raycast) – kommt aus dem Physik-/Render-Layer. */
export type LineOfSightFn = (from: Vec3, to: Vec3) => boolean;

export type HeistEvent =
  | { type: 'opened'; id: string }
  | { type: 'takedown'; guardId: string }
  | { type: 'pagerRing'; guardId: string }
  | { type: 'pagerAnswered'; guardId: string }
  | { type: 'pagerFailed'; guardId: string }
  | { type: 'bagPickup'; bagId: string }
  | { type: 'bagDrop'; bagId: string }
  | { type: 'bodyPickup'; guardId: string }
  | { type: 'bodyDrop'; guardId: string }
  | { type: 'contract'; state: 'offer' | 'done' | 'failed'; label: string; reward: number }
  | { type: 'bagSecured'; bagId: string; value: number }
  | { type: 'bodyFound'; by: string }
  | { type: 'spotted'; by: string }
  | { type: 'camerasDisabled' }
  | { type: 'incident'; kind: IncidentKind; state: 'start' | 'end'; text: string }
  | { type: 'powerCut' }
  | { type: 'laserTripped'; id: string }
  | { type: 'getawayCalled'; delay: number }
  | { type: 'getawayReady' }
  | { type: 'timelockStarted'; id: string; duration: number }
  | { type: 'timelockDone'; id: string }
  | { type: 'drillStarted'; id: string; tool?: 'drill' | 'torch' | 'thermite' }
  | { type: 'drillJammed'; id: string }
  | { type: 'drillFixed'; id: string }
  | { type: 'drillDone'; id: string; tool?: 'drill' | 'torch' | 'thermite' }
  | { type: 'noiseMasked'; active: boolean }
  | { type: 'routeUnlocked'; id: string; label: string }
  | { type: 'searchParty'; at: Vec3; guards: string[] }
  | { type: 'itemThrown'; at: Vec3; remaining: number }
  | { type: 'hint'; id: string; text: string }
  | { type: 'crewCommand'; command: CrewCommand }
  | { type: 'crewPickedUp'; bagId: string }
  | { type: 'crewDelivered'; bagId: string }
  | { type: 'crewNoBag' }
  | { type: 'crewSpotted'; by: string }
  | { type: 'crewHit'; by: string; health: number }
  | { type: 'crewDowned' }
  | { type: 'crewRevived' }
  | { type: 'crewJammed'; cameraId: string; seconds: number }
  /** Komplizin findet keinen Weg (zur Tasche oder zum Fluchtpunkt) und gibt auf. */
  | { type: 'crewUnreachable' }
  /** Polizei hat den Spieler über die Zentrale geortet und rückt vor. */
  | { type: 'policeIntel' }
  | { type: 'breach'; door: string; pos: Vec3 }
  | { type: 'crewJamFailed'; reason: 'used' | 'noCamera' }
  | { type: 'campaignComplete' }
  | { type: 'guardDistracted'; guardId: string; duration: number }
  | { type: 'bagDamaged'; bagId: string; value: number }
  | { type: 'forgerySwapped'; id: string }
  | { type: 'lockdown'; blocks: string[] }
  | { type: 'hackStarted'; id: string }
  | { type: 'hackTraced'; id: string }
  | { type: 'empDetonated'; pos: Vec3; radius: number }
  | { type: 'itemCloned'; guardId: string; item: string }
  | { type: 'itemTaken'; guardId: string; item: string }
  | { type: 'dualKeyTurned'; group: string; id: string; window: number }
  | { type: 'dualKeyExpired'; group: string }
  | { type: 'sweeperSpotted'; id: string }
  | { type: 'sweeperDisabled'; id: string }
  | { type: 'glassBroken'; id: string }
  | { type: 'glassCut'; id: string }
  | { type: 'sensorsDisabled'; id: string }
  | { type: 'sensorTripped'; id: string; sensor: string }
  | { type: 'shiftChange'; leaving: string[]; arriving: string[] }
  | { type: 'guardLeft'; id: string }
  | { type: 'convoyArriving' }
  | { type: 'stripDeployed' }
  | { type: 'vehicleStopped'; id: string }
  | { type: 'convoyStopped' }
  | { type: 'convoyEscaped' }
  | { type: 'jammerActive'; delay: number }
  | { type: 'guardSurrendered'; id: string; seconds: number }
  | { type: 'scouted'; id: string }
  /** Verwarnung: `by` ist noch unsicher und schickt jemanden oder kommt selbst. */
  | { type: 'challenged'; by: string; guard: string | null }
  /** Handstörsender: `cameras` leer = keine Kamera in Reichweite. `noticed`: Wache, die nachsehen geht. */
  | { type: 'camerasJammed'; at: Vec3; cameras: string[]; seconds: number; noticed: string | null }
  | { type: 'distressCall'; delayed: number }
  /** Verzögerter Notruf verstummt, weil die Besatzung rechtzeitig ausgeschaltet wurde. */
  | { type: 'distressSilenced' }
  | { type: 'lockpickPin'; pinsSet: number }
  | { type: 'lockpickFail' }
  | { type: 'lockpickDone'; id: string }
  | { type: 'shot'; by: string; from: Vec3; to: Vec3; hit: 'player' | 'police' | 'guard' | 'civilian' | 'shield' | null; targetId?: string; /** Kopftreffer */ head?: boolean; operative?: number; weapon?: WeaponId; mutation?: MutationEffect['kind'] }
  | { type: 'explosion'; at: Vec3; radius: number }
  /** Blitz springt von einem Ziel zum nächsten. */
  | { type: 'chainArc'; from: Vec3; to: Vec3 }
  | { type: 'weaponSwitched'; operative: number; index: number }
  | { type: 'melee'; operative: number; weapon?: WeaponId; from: Vec3; to: Vec3; hit: 'police' | 'guard' | 'civilian' | 'shield' | null; targetId?: string }
  | { type: 'playerHit'; damage: number; by: string }
  | { type: 'reload'; done: boolean }
  | { type: 'dryFire' }
  | { type: 'cartRoll'; id: string; pos: Vec3; load: number; loud: number }
  | { type: 'cartGrab'; id: string; by: number; on: boolean }
  | { type: 'cartLoad'; id: string; bagId: string }
  | { type: 'unitDown'; id: string }
  | { type: 'guardKilled'; id: string }
  | { type: 'civilianKilled'; id: string }
  | { type: 'flashbangThrown'; pos: Vec3 }
  | { type: 'flashbang'; pos: Vec3; strength: number }
  | { type: 'policeStage'; stage: number; name: string }
  | { type: 'policeCall'; call: PoliceCall; by: string; pos: Vec3 }
  | { type: 'civilianRestless'; id: string; pos: Vec3 }
  | { type: 'civilianCowering'; id: string }
  | { type: 'civilianAlarmRun'; id: string }
  | { type: 'silentAlarm'; by: string }
  | { type: 'hostageTaken'; id: string }
  | { type: 'hostageReleased'; id: string }
  | { type: 'playerDown' }
  | { type: 'alarm'; reason: string }
  | { type: 'escaped' }
  /** Koop: ein Spieler ist kampfunfähig (kann wiederbelebt werden). */
  | { type: 'operativeDown'; index: number }
  | { type: 'operativeRevived'; index: number; by: number }
  /** Koop: „Abhauen“ geht erst, wenn alle Einsatzfähigen am Fluchtpunkt sind. */
  | { type: 'waitingForCrew'; missing: number };

export interface HeistFrame {
  focus: FocusResult;
  holdRatio: number;
  /** In diesem Frame geöffnete Block-IDs (Renderer entfernt Tür/Kollision). */
  opened: string[];
  /** In diesem Frame erschienene Block-IDs (Block.spawnOn) – main.ts legt sie in die Physik. */
  spawned: string[];
  events: HeistEvent[];
}

export interface LogEntry {
  t: number;
  text: string;
}

export interface Debrief {
  missionId: string;
  timeSeconds: number;
  loot: number;
  maxLoot: number;
  ghost: boolean;
  timesSpotted: number;
  takedowns: number;
  pagersUsed: number;
  kills: number;
  civiliansKilled: number;
  hostages: number;
  policeStage: number;
  failed: boolean;
  /** Warum der Einsatz scheiterte: festgenommen oder Ziel entkommen (Konvoi). null = nicht gescheitert. */
  failReason: FailReason | null;
  /** Gewählter Fluchtweg: 'main' oder die ID aus `escapeRoutes`. null = nicht entkommen. */
  escapeRoute: string | null;
  /** Komplizin war bei der Flucht bewusstlos und wurde zurückgelassen. */
  crewLeftBehind?: boolean;
  /** Von der Komplizin gesicherter Beutewert. */
  crewLoot?: number;
  /** Von der Komplizin gestörte Kameras. */
  crewJams?: number;
  /** Schwierigkeitsgrad des Einsatzes (fehlt = normal). */
  difficulty?: Difficulty;
  objectivesDone: string[];
  rank: 'S' | 'A' | 'B' | 'C' | 'D';
  /** Koop: kampfunfähig zurückgelassene Spieler (nur bei Flucht). */
  operativesLeftBehind?: number;
}

export type BagKind = LootKind;
export type FailReason = 'arrested' | 'targetEscaped' | 'timeUp' | 'alarm';

export interface LootBag {
  id: string;
  kind: BagKind;
  value: number;
  /** Zerbrechlich: Abwerfen mindert den Wert. */
  fragile?: boolean;
  pos: Vec3;
  /** Ziel, das beim Sichern erledigt wird. */
  objective?: string;
}

export interface PagerCall {
  guardId: string;
  /** Verbleibende Zeit, um mit dem Antworten zu beginnen. */
  timeLeft: number;
  answered: boolean;
}

export interface HeistTuning {
  takedownRange: number;
  /** Mindestwinkel zwischen Blickrichtung der Wache und Richtung zum Spieler („von hinten“). */
  takedownMinAngle: number;
  takedownHold: number;
  pagerDelay: number;
  pagerWindow: number;
  pagerHold: number;
  bagPickupHold: number;
  extractHold: number;
}

export const DEFAULT_TUNING: HeistTuning = {
  takedownRange: 1.9,
  takedownMinAngle: (110 * Math.PI) / 180,
  takedownHold: 1,
  pagerDelay: 2.5,
  pagerWindow: 8,
  pagerHold: 3,
  bagPickupHold: 0.5,
  extractHold: 1,
};

/** @deprecated – LOOT_KINDS[kind].speed nutzen. */
export const BAG_SPEED: Record<BagKind, number> = Object.fromEntries(
  Object.entries(LOOT_KINDS).map(([k, v]) => [k, v.speed]),
) as Record<BagKind, number>;

/** Voraussetzung „nichts auf der Schulter“. */
export const FREE_HANDS = 'freeHands';
/** Körper tragen (C52): Reichweite, Haltezeit zum Schultern, Tempo-Faktor (kein Sprinten). */
export const BODY_CARRY_RANGE = 1.6;
export const BODY_PICKUP_HOLD = 1.2;
export const BODY_CARRY_SPEED = 0.55;
/** Vitrinen: Haltezeiten und Lärm beim Einschlagen. */
const GLASS_CUT_HOLD = 3;
/** Kartenkloner: Reichweite und Haltezeit hinter einer Wache. */
const CLONE_RANGE = 1.8;
/** Komplizin am Boden: Reichweite und Haltezeit zum Wiederbeleben. */
const CREW_REVIVE_RANGE = 1.8;
/** Koop: kampfunfähige Mitspieler wiederbeleben (C59). */
export const OPERATIVE_REVIVE_RANGE = 1.8;
export const OPERATIVE_REVIVE_HOLD = 3;
export const OPERATIVE_REVIVE_HEALTH = 50;
const CREW_REVIVE_HOLD = 3;
/** Ablenkungswürfe pro Einsatz und Wurfweite (m). */
const DEFAULT_THROWABLES = 3;
const THROW_RANGE = 12;
/** Funkintervall des Suchtrupps im Alarm (Sekunden). */
const SEARCH_RADIO_INTERVAL = 4;
/** Lärmzonen: Geräusche tragen nur noch so weit. */
const NOISE_MASK_FACTOR = 0.4;
const TOOL_NAMES = { drill: 'Bohrer', torch: 'Schneidbrenner', thermite: 'Thermit-Ladung' } as const;
/** Zerbrechliche Beute: Restwert nach einmal Abwerfen. */
const FRAGILE_DROP_FACTOR = 0.75;
const CLONE_HOLD = 2.5;
const GLASS_SMASH_HOLD = 0.6;
const GLASS_BREAK_NOISE = 15;

interface LiveInteractable extends MissionInteractable {
  enabled: boolean;
}

export class HeistSession {
  status: HeistStatus = 'stealth';
  elapsed = 0;
  readonly nav: NavGrid;
  readonly guards: Guard[];
  readonly cameras: SecurityCamera[];
  readonly interactables: LiveInteractable[];
  readonly inventory = new Set<string>();
  readonly completed = new Set<string>();
  readonly bags: LootBag[] = [];
  /** Crew-Mitglieder unter Spielerkontrolle (Einzelspieler: genau eines). */
  readonly operatives: Operative[];
  /** Welcher Spieler auf diesem Rechner sitzt – nur für Anzeige-Felder (HUD/Renderer), nie für Spiellogik. */
  viewIndex = 0;
  /** Spieler, dessen Eingabe gerade verarbeitet wird (innerhalb von `update`). */
  private cur: Operative | null = null;
  /** Spieler, auf den sich die Einzelspieler-Felder beziehen. */
  get op(): Operative {
    return this.cur ?? this.operatives[this.viewIndex] ?? this.operatives[0];
  }
  get carried(): LootBag | null {
    return this.op.carried;
  }
  set carried(v: LootBag | null) {
    this.op.carried = v;
  }
  /** Id der bewusstlosen Wache, die der Spieler gerade schultert (C52). */
  get carriedBody(): string | null {
    return this.op.carriedBody;
  }
  set carriedBody(v: string | null) {
    this.op.carriedBody = v;
  }
  get minigame(): LockpickGame | null {
    return this.op.minigame;
  }
  set minigame(v: LockpickGame | null) {
    this.op.minigame = v;
  }
  /** Spieler fällt gerade nicht auf (Social Stealth) – für das HUD. */
  get blendedIn(): boolean {
    return this.op.blendedIn;
  }
  set blendedIn(v: boolean) {
    this.op.blendedIn = v;
  }
  get player(): PlayerState {
    return this.op.state;
  }
  private get lastPlayerPos(): Vec3 {
    return this.op.pos;
  }
  private get hold(): HoldInteraction {
    return this.op.hold;
  }
  private get touchingLasers(): Set<string> {
    return this.op.touchingLasers;
  }
  readonly handSlot: boolean;
  readonly sparing: boolean;
  /** Funkaufträge (null = ausgeschaltet). */
  readonly contracts: ContractDesk | null;
  private bagsSecured = 0;
  /** Tresortüren, die gerade aufschwenken: Zeitpunkt, ab dem ihr Türblatt im Raum steht. */
  private readonly swinging = new Map<string, number>();
  securedLoot = 0;
  pager: PagerCall | null = null;
  pagersUsed = 0;
  readonly maxPagers: number;
  timesSpotted = 0;
  takedowns = 0;
  powerOn = true;
  readonly lasers: LaserState[];
  readonly drills: DrillJob[] = [];
  /** Fluchtwagen in der Lautphase: null = Motor noch aus, sonst Restsekunden bis zur Abfahrbereitschaft. */
  getawayRemaining: number | null = null;
  /** Vorteile aus Hauptquartier und Fluchtwagen (null = keine Kampagne). */
  readonly perks: HqPerks | null;
  /** Der Admin hat in diese Mission eingegriffen: sie zählt nicht für den Spielstand. */
  adminUsed = false;
  /** Wachen und Polizei eingefroren (Admin). */
  frozen = false;
  private readonly adminQueue: AdminMissionCommand[] = [];
  /** Fluchtwagen bereit (im Stealth immer, in der Lautphase erst nach dem Countdown). */
  get getawayReady(): boolean {
    return this.status !== 'loud' || this.getawayRemaining === 0;
  }
  readonly mode: HeistMode;
  /** Zeitlimit des Modus „zeit“ in Sekunden, sonst null. */
  readonly timeLimit: number | null;
  /** Grund des Scheiterns (siehe Debrief.failReason). */
  failReason: FailReason | null = null;
  /** Konvoi (Mission 2), sonst null. */
  readonly convoy: Convoy | null;
  /** Störsender aktiv: Verzögerung für Funk-Alarme in Sekunden (0 = kein Störsender). */
  jamDelay = 0;
  /** Countdown bis zum Notruf der Konvoi-Besatzung (null = nicht laufend). */
  distressIn: number | null = null;
  /** Wo das Nagelband liegt (Konvoi-Missionen). */
  private stripPos: Vec3 | null = null;
  /** Handstörsender: Sekunden, bis er wieder geladen ist, und wie oft er schon lief. */
  jammerCooldown = 0;
  jammerUses = 0;
  /** Durch den Störsender verzögerte Funk-Alarme. */
  /** Durch Störsender verzögerte Funk-Alarme. `crewCall`: Notruf der Besatzung – verstummt, wenn bis dahin alle ausgeschaltet sind. */
  readonly delayedAlarms: { reason: string; remaining: number; crewCall?: boolean }[] = [];
  /** Laufende Ablenkungen: Wache → Restzeit und ursprüngliche Route. */
  private readonly distractions = new Map<string, { remaining: number; route: Vec3[] }>();
  private lockdownDone = false;
  /** Verbrauchte EMP-Ladungen (für die Kampagne). */
  empUsed = 0;
  /** Verbrauchte Thermit-Ladungen (für die Kampagne). */
  thermiteUsed = 0;
  /** Gewählter Schwierigkeitsgrad. */
  readonly difficulty: Difficulty;
  private readonly guardCfg: GuardConfig;
  /** Freigeschaltete Zusatz-Fluchtwege. */
  readonly unlockedRoutes = new Set<string>();
  private escapeRoute = 'main';
  /** Steuerung der KI-Komplizin (nur mit `HeistOptions.crew`). */
  private readonly crewDriver: CrewDriver | null = null;
  /** KI-Komplize (nur mit `HeistOptions.crew`). */
  get crew(): Companion<LootBag> | null {
    return this.crewDriver?.companion ?? null;
  }
  /** Kamera-Störung der Komplizin schon verbraucht. */
  get crewJamUsed(): boolean {
    return this.crewDriver?.jamUsed ?? false;
  }
  /** Text des Hinweis-Bereichs, in dem der Spieler gerade steht (Tutorial). */
  currentHint: string | null = null;
  /** Bereits gezeigte Hinweise. */
  readonly shownHints = new Set<string>();
  /** Verbleibende Ablenkungswürfe. */
  throwables: number;
  /** Letzte bekannte Spielerposition (Lagebild der Wachen im Alarm). */
  lastKnownPlayerPos: Vec3 | null = null;
  private searchTimer = 0;
  private readonly drillTools = new Map<string, 'drill' | 'torch' | 'thermite'>();
  private noiseMaskWas = false;
  /** Durch EMP zerstörte Lichtschranken (bleiben aus). */
  private readonly friedLasers = new Set<string>();
  /** Laufende Zwei-Schlüssel-Gruppen: betätigte Objekte und verbleibende Zeit. */
  readonly dualKeys = new Map<string, { turned: Set<string>; remaining: number; window: number }>();
  /** Was Wachen bei sich tragen (Ausweis/Fingerabdruck), bereits abgenommene Gegenstände entfernt. */
  private readonly guardItems = new Map<string, { badge?: string; fingerprint?: string }>();
  /** Suchscheinwerfer und Drohnen. */
  readonly sweepers: Sweeper[];
  /** Scharfe Sensorgruppen. */
  readonly sensorsActive = new Set<string>();
  /** Wachen auf dem Weg zum Schichtende (verschwinden am Ausgang). */
  private readonly leavingGuards = new Set<string>();
  private shiftDone = false;
  /** Wachen, die erst bei einem Ereignis erscheinen. */
  private readonly pendingGuards: GuardSpawn[];
  private readonly crewIds = new Set<string>();
  /** Laufende Zeitschlösser (für HUD: verbleibende Sekunden). */
  readonly timelocks: { id: string; pos: Vec3; duration: number; remaining: number; label?: string }[] = [];
  readonly police: PoliceDirector;
  readonly civilians: Civilian[];
  kills = 0;
  civiliansKilled = 0;
  /** Transportwagen auf der Karte. */
  readonly carts: Cart[] = [];
  private cartTip = false;
  hostagesTaken = 0;
  zipties: number;
  private readonly ziptiesStart: number;
  readonly log: LogEntry[] = [];
  /** Letzter Polizeischuss (für Panik der Zivilisten im nächsten Frame). */
  private policeShotAt: Vec3 | null = null;
  private readonly rng: Rng;
  private pendingNoises: NoiseEvent[] = [];
  private wasLoud = false;
  private readonly pagerQueue: { guardId: string; delay: number }[] = [];
  private events: HeistEvent[] = [];

  constructor(
    readonly mission: MissionDefinition,
    private readonly lineOfSight: LineOfSightFn,
    readonly tuning: HeistTuning = DEFAULT_TUNING,
    options: HeistOptions = {},
  ) {
    this.rng = new Rng(options.seed ?? hashSeed(mission.id));
    for (const item of options.loadout ?? mission.loadout ?? []) this.inventory.add(item);
    this.lasers = (mission.lasers ?? []).map((l) => ({ id: l.id, a: { ...l.a }, b: { ...l.b }, active: true }));
    const players = Math.max(1, Math.min(4, Math.floor(options.players ?? 1)));
    this.operatives = Array.from({ length: players }, (_, i) => new Operative(
      i,
      new PlayerState(options.weapons?.[i]?.length ? options.weapons[i].map(resolveWeapon) : this.inventory.has('silencer') ? withSilencer(PISTOL) : PISTOL, 4, (this.inventory.has('armor') ? 150 : 100) + (options.perks?.bonusHealth ?? 0)),
      operativeStart(mission.playerStart, i),
    ));
    for (const o of this.operatives) {
      o.gear = options.gear?.[o.index] ?? o.gear;
      o.builds = options.weapons?.[o.index] ?? [];
    }
    this.zipties = this.inventory.has('zipties') ? (options.zipties ?? 4) : 0;
    this.ziptiesStart = this.zipties;
    this.nav = NavGrid.fromMission(mission);
    const pathFn = (a: Vec3, b: Vec3) => this.nav.findPath(a, b);
    this.convoy = mission.convoy ? new Convoy(mission.convoy) : null;
    for (const sg of mission.sensors ?? []) this.sensorsActive.add(sg.id);
    this.difficulty = options.difficulty ?? 'normal';
    this.mode = options.mode ?? 'klassisch';
    this.timeLimit = this.mode === 'zeit' ? (options.timeLimit ?? 600) : null;
    const diff = DIFFICULTIES[this.difficulty];
    // Koop-Balance: Crew-Größe macht die Mission schärfer (bei einem Spieler neutral)
    const balance = koopBalance(options.players ?? 1);
    const baseGuard = guardConfigFor(this.difficulty);
    this.guardCfg = balance.detection === 1 ? baseGuard
      : { ...baseGuard, vision: { ...baseGuard.vision, baseRate: baseGuard.vision.baseRate * balance.detection } };
    this.sweepers = (mission.sweepers ?? []).map((sw) => new Sweeper({ ...sw, fillTime: (sw.fillTime ?? 1.5) / diff.detection }));
    for (const g of mission.guards) {
      if (g.badge || g.fingerprint) this.guardItems.set(g.id, { badge: g.badge, fingerprint: g.fingerprint });
    }
    this.pendingGuards = mission.guards.filter((g) => g.spawnOn);
    this.guards = [...mission.guards.filter((g) => !g.spawnOn), ...extraGuardSpawns(mission.guards, balance.extraGuards)].map(
      (g) => new Guard(g.id, { ...g.pos }, g.waypoints.map((w) => ({ ...w })), this.guardCfg, pathFn),
    );
    const baseCam = cameraConfigFor(this.difficulty);
    const camCfg = balance.detection === 1 ? baseCam
      : { ...baseCam, vision: { ...baseCam.vision, baseRate: baseCam.vision.baseRate * balance.detection } };
    this.cameras = (mission.cameras ?? []).map((c) => new SecurityCamera(c, camCfg));
    // Hackerplatz: Kameras sind zu Beginn eine Weile gestört
    if (options.perks?.cameraBlackout) for (const c of this.cameras) c.jam(options.perks.cameraBlackout);
    this.perks = options.perks ?? null;
    this.handSlot = !!options.handSlot;
    this.sparing = !!options.sparing;
    // Eigener Zufall, damit die Aufträge nichts am übrigen Ablauf ändern
    this.contracts = options.contracts && !mission.tutorial ? new ContractDesk(new Rng(((options.seed ?? hashSeed(mission.id)) ^ 0x5ca1ab1e) >>> 0)) : null;
    for (const op of this.operatives) {
      op.state.recover = diff.recover;
      op.state.unarmed = this.handSlot && this.mode !== 'sturm';
    }
    this.placeCarts();
    this.civilians = (mission.civilians ?? []).map(
      (c) => new Civilian(c.id, { ...c.pos }, (c.waypoints ?? []).map((w) => ({ ...w })), c.yaw ?? 0, pathFn),
    );
    this.police = new PoliceDirector(
      (mission.police?.entries ?? [mission.extraction.pos]).map((e) => ({ ...e })),
      pathFn,
      scalePolice({
        ...DEFAULT_POLICE,
        perimeterAt: DEFAULT_POLICE.perimeterAt * diff.policePace,
        assaultAt: DEFAULT_POLICE.assaultAt * diff.policePace,
        siegeAt: DEFAULT_POLICE.siegeAt * diff.policePace,
        waveInterval: DEFAULT_POLICE.waveInterval * diff.policePace,
        siegeWaveInterval: DEFAULT_POLICE.siegeWaveInterval * diff.policePace,
        maxUnits: DEFAULT_POLICE.maxUnits - diff.policeFewer,
        siegeMaxUnits: DEFAULT_POLICE.siegeMaxUnits - diff.policeFewer,
        arrival: Math.max(5, (mission.police?.arrival ?? DEFAULT_POLICE.arrival) - (options.policeArrivalPenalty ?? 0) - diff.policeEarlier + (options.perks?.policeDelay ?? 0)),
      }, balance),
      (mission.police?.ways ?? []).map((w) => ({ ...w, doorPos: w.door ? mission.blocks.find((b) => b.id === w.door)?.pos : undefined })),
    );
    this.interactables = mission.interactables.map((i) => ({
      ...i,
      // Beute braucht freie Hände
      requires: i.requires ?? (i.effect.loot ? FREE_HANDS : undefined),
      enabled: !i.appearsOn,
    }));
    this.maxPagers = Math.max(0, (mission.maxPagers ?? 2) - diff.pagersLess) + balance.pagersBonus;
    this.throwables = mission.throwables ?? DEFAULT_THROWABLES;
    if (options.crew) {
      // Komplize startet neben dem Spieler (erste begehbare Stelle im Umkreis)
      const ps = mission.playerStart;
      const spot = [vec3(1, 0, 0), vec3(-1, 0, 0), vec3(0, 0, 1), vec3(0, 0, -1)]
        .map((o) => vec3(ps.x + o.x, this.nav.groundY(ps), ps.z + o.z))
        .find((p) => this.nav.isWalkable(p)) ?? vec3(ps.x, this.nav.groundY(ps), ps.z);
      const companion = new Companion<LootBag>('crew', options.crew, spot, pathFn);
      this.crewDriver = new CrewDriver(companion, {
        status: () => this.status,
        guards: this.guards,
        cameras: this.cameras,
        bags: this.bags,
        police: this.police,
        rng: this.rng,
        zones: () => [this.mission.extraction, ...this.activeRoutes()],
        lineOfSight: (a, b) => this.lineOfSight(a, b),
        lightAt: (p) => this.lightAt(p),
        emit: (e) => this.emit(e),
        log: (t) => this.addLog(t),
        secure: (b) => this.secure(b),
        spotted: (by, reason) => {
          this.emit({ type: 'spotted', by });
          this.timesSpotted++;
          this.raiseAlarm(reason);
        },
      });
    }
  }

  /** Wagen, den dieser Spieler gerade schiebt. */
  cartOf(index: number): Cart | null {
    return this.carts.find((c) => c.by === index) ?? null;
  }

  /** Für die Spielersteuerung: Käme der geschobene Wagen an diese Stelle mit? Ohne Wagen immer ja. */
  cartFollows(index: number, x: number, z: number): boolean {
    const c = this.cartOf(index);
    const op = this.operatives[index];
    if (!c || !op) return true;
    const others = this.carts.filter((o) => o !== c);
    return [0, CART_DODGE, -CART_DODGE].some((a) => {
      const pos = cartBefore(vec3(x, op.pos.y, z), c.yaw + a, this.nav);
      return Math.abs(pos.y - c.pos.y) <= 0.1 && cartFits(this.nav, pos, c.yaw + a, others);
    });
  }

  speedMultiplier(): number {
    const cart = this.cartOf(this.viewIndex);
    if (cart) return CART_SPEED - CART_LOAD_SLOW * cart.bags.length;
    const op = this.operatives[this.viewIndex];
    const gear = op?.gear ?? NO_GEAR;
    const boost = (op?.speedFactor ?? 1) * gear.speed;
    if (this.carriedBody) return BODY_CARRY_SPEED * boost;
    const ps = this.player;
    const extra = Math.max(0, ps.weapons.filter((w) => !w.config.melee).length - 2);
    const weapon = (ps.unarmed ? EMPTY_HANDS_SPEED : ps.weapon.mobility ?? 1) * (ps.aiming ? AIM_SPEED : 1) * EXTRA_GUN_SPEED ** extra;
    return boost * weapon * (this.carried ? 1 - (1 - LOOT_KINDS[this.carried.kind].speed) * gear.carry : 1);
  }

  canSprint(): boolean {
    return !this.carriedBody && (!this.carried || LOOT_KINDS[this.carried.kind].canSprint);
  }

  /** Verbrauchte Kabelbinder (für die Kampagne). */
  ziptiesUsed(): number {
    return this.ziptiesStart - this.zipties;
  }

  get flashbangs(): readonly Flashbang[] {
    return this.police.flashbangs;
  }

  /** Aktuell gefesselte Geiseln. */
  hostages(): number {
    return this.civilians.filter((c) => c.state === 'tied').length;
  }

  /** Helligkeit unter Berücksichtigung des Stroms. */
  lightAt(p: Vec3): number {
    const base = lightLevelAt(this.mission, p, this.powerOn);
    // im Kegel eines Suchscheinwerfers ist es taghell
    const lit = this.sweepers?.some((s) => s.spawn.kind === 'searchlight' && s.contains(p));
    return lit ? Math.max(base, 0.95) : base;
  }

  requiredDone(): boolean {
    return this.mission.objectives.filter((o) => !o.optional).every((o) => this.completed.has(o.id));
  }

  update(dt: number, input: PlayerFrameInput | readonly (PlayerFrameInput | null | undefined)[]): HeistFrame {
    const inputs: readonly (PlayerFrameInput | null | undefined)[] = Array.isArray(input) ? input : [input as PlayerFrameInput];
    this.events = [];
    const frame: HeistFrame = { focus: { kind: 'none' }, holdRatio: 0, opened: [], spawned: [], events: this.events };
    if (this.status === 'escaped' || this.status === 'failed') return frame;
    this.elapsed += dt;
    if (this.mode === 'sturm' && this.status === 'stealth' && this.elapsed > STORM_DELAY) this.raiseAlarm('Der Einsatz ist aufgeflogen');
    if (this.timeLimit !== null && this.elapsed >= this.timeLimit) {
      this.fail('timeUp', 'Die Zeit ist um, der Fahrer ist weg.');
      return frame;
    }
    try {
      return this.step(dt, inputs, frame);
    } finally {
      this.cur = null;
    }
  }

  /** Ein Logik-Schritt. Pro Spieler-Teile setzen `cur`, Welt-Teile laufen mit Spieler 0 als Bezug (deterministisch im Koop). */
  /** Admin-Eingriff vormerken; wirkt zu Beginn des nächsten Schritts. */
  queueAdmin(cmd: AdminMissionCommand): void {
    this.adminQueue.push(cmd);
  }

  private applyAdmin(c: AdminMissionCommand, frame: HeistFrame): void {
    this.adminUsed = true;
    const who = 'slot' in c ? this.operatives.filter((o) => c.slot === null || o.index === c.slot) : [];
    switch (c.k) {
      case 'heal':
        for (const o of who) {
          if (!o.alive) {
            o.wasAlive = true;
            this.emit({ type: 'operativeRevived', index: o.index, by: o.index });
          }
          o.state.health = o.state.maxHealth;
        }
        break;
      case 'ammo':
        for (const o of who) for (const w of o.state.weapons) {
          w.ammo = w.config.magazine;
          w.reserve = w.config.magazine * 4;
        }
        break;
      case 'god':
        for (const o of who) o.state.invincible = c.on;
        break;
      case 'speed':
        for (const o of who) o.speedFactor = c.factor;
        break;
      case 'freeze':
        this.frozen = c.on;
        break;
      case 'cameras':
        for (const cam of this.cameras) {
          if (c.on) cam.enable();
          else cam.disable();
        }
        if (!c.on) this.emit({ type: 'camerasDisabled' });
        break;
      case 'power':
        if (this.powerOn && !c.on) this.emit({ type: 'powerCut' });
        this.powerOn = c.on;
        this.outage = 0;
        break;
      case 'alarm':
        this.raiseAlarm('Der Admin hat Alarm ausgelöst');
        break;
      case 'clearPolice':
        for (const u of this.police.units) {
          u.health = 0;
        }
        break;
      case 'openDoors':
        for (const it of this.interactables) {
          const id = it.effect.open;
          if (!id || !this.nav.blocks(id)) continue;
          frame.opened.push(id);
          this.nav.open(id);
          this.emit({ type: 'opened', id });
        }
        break;
      case 'objective':
        if (this.mission.objectives.some((o) => o.id === c.id)) this.completeObjective(c.id);
        break;
      case 'getaway':
        if (this.status === 'loud' && this.getawayRemaining !== 0) {
          this.getawayRemaining = 0;
          this.emit({ type: 'getawayReady' });
        }
        break;
      case 'supplies':
        this.zipties += 5;
        this.throwables += 5;
        break;
    }
  }

  private step(dt: number, inputs: readonly (PlayerFrameInput | null | undefined)[], frame: HeistFrame): HeistFrame {
    for (const c of this.adminQueue.splice(0)) this.applyAdmin(c, frame);
    const active: { op: Operative; player: PlayerFrameInput; frame: HeistFrame }[] = [];
    for (const op of this.operatives) {
      const player = inputs[op.index];
      op.absentFor = player ? 0 : op.absentFor + dt;
      if (op.gone) this.dropEverything(op); // Mitspieler weg: Beute bleibt für die anderen erreichbar
      if (!player || !op.alive) continue;
      // Fokus/Haltefortschritt nur für den eigenen Spieler ins Frame, geöffnete Türen etc. für alle
      const f: HeistFrame = op.index === this.viewIndex
        ? frame
        : { focus: { kind: 'none' }, holdRatio: 0, opened: frame.opened, spawned: frame.spawned, events: this.events };
      active.push({ op, player, frame: f });
    }
    const each = (fn: (player: PlayerFrameInput, f: HeistFrame, op: Operative) => void) => {
      for (const a of active) {
        this.cur = a.op;
        fn(a.player, a.frame, a.op);
      }
      this.cur = this.operatives[0];
    };
    const lead = active.find((a) => a.op.index === 0) ?? active[0];
    // Wer schiebt, hat keine Hand frei: loslassen mit G oder Waffenwahl
    for (const a of active) {
      const cart = this.cartOf(a.op.index);
      if (!cart) continue;
      if (a.player.dropBag || a.player.switchWeapon !== undefined) this.releaseCart(cart);
      a.player = { ...a.player, firing: false, aiming: false, reload: false, throwItem: false, dropBag: false };
    }

    const noises: NoiseEvent[] = this.pendingNoises;
    this.pendingNoises = [];

    each((player, f, op) => {
      op.pos = { ...player.pos };
      op.yaw = Math.atan2(-player.lookDir.x, -player.lookDir.z);
      this.pushCart(dt, player, op);
      // Tasche bzw. Körper ablegen
      if (player.dropBag && this.carriedBody) this.dropBody(player);
      else if (player.dropBag && this.carried) this.dropBag(player);
      // Geschulterter Körper wandert mit (knapp hinter dem Spieler)
      this.carryBody(player);
      if ((this.status as HeistStatus) === 'escaped') return;
      if (this.minigame) {
        // Dietrich läuft: keine anderen Interaktionen (Halte-Status trotzdem pflegen, damit Loslassen zählt)
        this.hold.update(dt, { kind: 'none' }, player.holdingInteract);
        this.updateLockpick(dt, player, f, noises);
      } else {
        // Interaktion (statische + dynamische Objekte)
        const inv = new Set(this.inventory);
        if (!this.carried && !this.carriedBody) inv.add(FREE_HANDS);
        this.refreshGlassCases();
        f.focus = findFocus([...this.interactables, ...this.dynamicInteractables(player)], {
          playerPos: player.pos,
          lookDir: player.lookDir,
          inventory: inv,
        });
        const doneId = this.hold.update(dt / op.gear.hold, f.focus, player.holdingInteract);
        f.holdRatio = this.hold.ratio();
        if (doneId) this.complete(doneId, f, player);
      }
    });
    if ((this.status as HeistStatus) === 'escaped') return frame;
    noises.push(...this.pendingNoises);
    this.pendingNoises = [];

    // Beute sichern: getragene Tasche oder Taschen, die im Fluchtbereich liegen
    each((player) => this.secureBags(player));
    this.unloadCarts(dt);
    if ((this.status as HeistStatus) === 'escaped') return frame;

    // Pager
    this.updatePager(dt);
    this.jammerCooldown = Math.max(0, this.jammerCooldown - dt);

    // Schießen, Nachladen, Einschüchtern
    let gunshotAt: Vec3 | null = null;
    each((player, _f, op) => {
      const shot = this.updatePlayerCombat(dt, player, noises);
      gunshotAt ??= shot;
      if (player.throwItem) this.throwItem(player, noises);
      if (player.jammer) this.useJammer(player);
      if (op.index === this.viewIndex) this.updateHints(player);
      op.menace = player.shout || (player.firing && !op.state.unarmed) ? MENACE_SECONDS : Math.max(0, op.menace - dt);
      if (player.shout) this.threatenGuards(player);
      this.scout(dt, player);
      if (player.shout) noises.push({ pos: player.pos, radius: NOISE_RADIUS.shout, source: 'shout' });
      // Lichtschranken
      this.updateLasers(player);
    });
    if (lead) this.crewDriver?.update(dt, lead.player, noises);

    this.updateContracts(dt);
    this.updateIncident(dt);
    this.updateVaultLeaves(frame);

    // Bohrer
    this.updateDrills(dt, frame, noises);
    this.updateTimelocks(dt, frame);
    this.updateDualKeys(dt);
    this.updateDistractions(dt);
    this.updateLockdown(frame);
    this.updateConvoy(dt, frame);
    this.updateShiftChange();
    for (const sw of this.sweepers) {
      // Erfasst wird, wer im Kreis steht (sonst der Crew-Anführer)
      const target = active.find((a) => sw.contains(a.player.pos)) ?? lead;
      if (!target) continue;
      for (const ev of sw.update(dt, target.player, this.lineOfSight)) {
        this.emit(ev);
        if (ev.type === 'sweeperSpotted') {
          this.timesSpotted++;
          this.radioAlarm(`${ev.id} hat dich erfasst`);
        }
      }
    }
    this.updateRadio(dt);
    if ((this.status as HeistStatus) === 'failed') return frame;
    if (this.getawayRemaining !== null && this.getawayRemaining > 0) {
      this.getawayRemaining = Math.max(0, this.getawayRemaining - dt);
      if (this.getawayRemaining === 0) {
        this.emit({ type: 'getawayReady' });
        this.addLog('Fluchtwagen ist da – einsteigen!');
      }
    }

    // Geräusche
    for (const { op, player } of active) {
      if (player.moving && player.stance !== 'crouch') {
        const source = player.stance === 'sprint' ? 'sprint' : 'footstep';
        noises.push({ pos: player.pos, radius: NOISE_RADIUS[source] * op.gear.stepNoise, source });
      }
    }
    this.applyNoiseMasks(noises);
    const scuffling = new Set<string>();
    for (const { op, player } of active) {
      const holdingId = op.hold.targetId;
      if (holdingId?.startsWith('tie:')) {
        this.civilians.find((c) => c.id === holdingId.slice(4))?.grab();
        op.menace = MENACE_SECONDS;
      }
      if (!holdingId) continue;
      if (holdingId.startsWith('takedown:')) {
        scuffling.add(holdingId.slice('takedown:'.length));
        noises.push({ pos: player.pos, radius: NOISE_RADIUS.scuffle, source: 'scuffle' });
      } else {
        const it = this.interactables.find((i) => i.id === holdingId);
        if (it?.noiseRadius) noises.push({ pos: it.pos, radius: it.noiseRadius, source: 'tool' });
      }
    }

    // Social Stealth: im passenden Bereich unauffällig → Wachen, Kameras und Gäste „sehen“ den Spieler nicht als Gefahr
    each((player, _f, op) => {
      op.blendedIn = this.isBlendedIn(player);
    });
    if (!lead) return this.checkCrewDown(frame);
    const seenBy = (from: Vec3, a: { op: Operative; player: PlayerFrameInput }) => !a.op.blendedIn && this.lineOfSight(from, a.player.pos);
    /** Wen ein Beobachter wahrnimmt: den nächsten sichtbaren Spieler, sonst den nächsten überhaupt. */
    const targetFor = (from: Vec3) => {
      let best: { a: (typeof active)[number]; seen: boolean; d: number } | null = null;
      for (const a of active) {
        const seen = seenBy(from, a);
        const d = distanceXZ(from, a.player.pos);
        if (!best || (seen && !best.seen) || (seen === best.seen && d < best.d)) best = { a, seen, d };
      }
      return best!;
    };
    // Verdächtige Körper: bewusstlose/tote Wachen, gefesselte oder getötete Zivilisten
    const bodies = [
      ...this.guards.filter((g) => !g.conscious).map((g) => over(g.pos, 0.3)),
      ...this.civilians.filter((c) => !c.gone && (c.state === 'tied' || c.state === 'down')).map((c) => over(c.pos, 0.5)),
    ];
    // Bewusstlose im Dunkeln sieht man nur aus der Nähe: Sichtweite skaliert mit dem Licht am Körper
    const bodyVisibleFrom = (eye: Vec3, range: number) =>
      bodies.filter(
        (b) => distance(eye, b) <= range * (0.35 + 0.65 * this.lightAt(b)) && this.lineOfSight(eye, b),
      );
    for (const g of this.guards) {
      if (!g.conscious || this.frozen) continue;
      const eye = g.eyePos();
      const t = targetFor(eye);
      const events = g.update(dt, {
        playerPos: t.a.player.pos,
        playerStance: t.a.player.stance,
        lightLevel: this.lightAt(t.a.player.pos),
        hasLineOfSight: t.seen,
        provoked: this.isProvoking(t.a.op),
        // Die Wache, die gerade überwältigt wird, „hört“ das eigene Gerangel nicht
        noises: scuffling.has(g.id) ? noises.filter((n) => n.source !== 'scuffle') : noises,
        bodies: bodyVisibleFrom(eye, g.cfg.vision.range),
      });
      for (const e of events) this.onGuardEvent(e);
      if (g.sawPlayer) this.lastKnownPlayerPos = { ...t.a.player.pos };
    }
    this.crewDriver?.updateExposure(dt);
    this.crewDriver?.updateUnderFire(dt);
    this.updateSearchParty(dt);

    // Kameras
    for (const c of this.cameras) {
      if (c.state === 'off' && c.jammedFor <= 0) continue; // gestörte Kameras zählen ihre Störzeit herunter
      const t = targetFor(c.pos);
      const events = c.update(dt, {
        playerPos: t.a.player.pos,
        playerStance: t.a.player.stance,
        lightLevel: this.lightAt(t.a.player.pos),
        hasLineOfSight: t.seen,
        provoked: this.isProvoking(t.a.op),
        bodies: bodyVisibleFrom(c.pos, c.cfg.vision.range),
      });
      for (const e of events) this.onCameraEvent(e);
    }

    // Zivilisten
    const loud = this.status === 'loud';
    const exit = this.police.entries[0];
    for (const c of this.civilians) {
      const shotNear = gunshotAt && distance(c.pos, gunshotAt) <= this.player.weapon.noiseRadius ? gunshotAt : this.policeShotAt;
      // Wer brüllt, hat die Aufmerksamkeit; sonst der nächste sichtbare Spieler
      const shouter = active
        .filter((a) => a.player.shout)
        .sort((x, y) => distanceXZ(c.pos, x.player.pos) - distanceXZ(c.pos, y.player.pos))[0];
      const t = shouter ? { a: shouter, seen: false } : targetFor(c.eye());
      const player = t.a.player;
      const events = c.update(dt, {
        playerPos: player.pos, playerStance: player.stance, playerLookDir: player.lookDir, lightLevel: this.lightAt(player.pos),
        hasLineOfSight: player.shout ? this.lineOfSight(c.eye(), player.eyePos ?? player.pos) : seenBy(c.eye(), t.a), loud, shout: !!player.shout, gunshotAt: shotNear, noises,
        alarmButtons: this.mission.alarmButtons ?? [], exit,
      });
      for (const e of events) this.onCivilianEvent(e);
    }

    this.policeShotAt = null;

    // Polizei: jede Einheit zielt auf den nächsten sichtbaren Spieler; Treffer gehen an den Getroffenen
    if (this.police.active && !this.frozen) {
      const koop = this.operatives.length > 1;
      const events = this.police.update({
        dt, playerPos: lead.player.pos, playerStance: lead.player.stance, playerMoving: lead.player.moving,
        targets: koop ? active.map((a) => ({ pos: a.player.pos, stance: a.player.stance, moving: a.player.moving })) : undefined,
        los: this.lineOfSight, nav: this.nav, rng: this.rng, hostages: this.hostages(), civiliansKilled: this.civiliansKilled,
        bystanders: this.civilians.filter((c) => c.alive && !c.gone).map((c) => ({ pos: c.pos, tied: c.state === 'tied' })),
      });
      for (const e of events) {
        const target = 'target' in e && typeof e.target === 'number' ? active[e.target]?.op : lead.op;
        this.cur = target ?? lead.op;
        if (e.type === 'breach') {
          frame.opened.push(e.door);
          this.nav.open(e.door);
          this.addLog('Die Polizei bricht den Eingang auf!');
        }
        this.onPoliceEvent(e);
      }
      this.cur = this.operatives[0];
    }

    if (this.status === 'loud' && !this.frozen) this.keepDistance();
    return this.checkCrewDown(frame);
  }

  /** Im Alarm rücken Wachen vor: Sie bleiben auf Armlänge weg vom Spieler und stehen nicht ineinander. */
  private keepDistance(): void {
    const awake = this.guards.filter((g) => g.conscious);
    const push = (g: Guard, from: Vec3, gap: number) => {
      const dx = g.pos.x - from.x;
      const dz = g.pos.z - from.z;
      const d = Math.hypot(dx, dz);
      if (d >= gap) return;
      const step = Math.min(0.05, gap - d);
      const to = d > 0.01 ? vec3(g.pos.x + (dx / d) * step, g.pos.y, g.pos.z + (dz / d) * step) : vec3(g.pos.x + step, g.pos.y, g.pos.z);
      if (this.nav.isWalkable(to)) g.pos = to;
    };
    for (const g of awake) {
      for (const o of this.operatives) if (o.alive && !o.gone) push(g, o.pos, 1.3);
      for (const other of awake) if (other !== g) push(g, other.pos, 0.8);
    }
  }

  /** Tasche und Körper eines ausgefallenen Mitspielers fallen zu Boden. */
  private dropEverything(o: Operative): void {
    if (o.carried) {
      this.bags.push({ ...o.carried, pos: vec3(o.pos.x, this.nav.groundY(o.pos) + 0.25, o.pos.z) });
      this.emit({ type: 'bagDrop', bagId: o.carried.id });
      o.carried = null;
    }
    if (o.carriedBody) {
      this.emit({ type: 'bodyDrop', guardId: o.carriedBody });
      o.carriedBody = null;
    }
    o.minigame = null;
  }

  /** Gescheitert, wenn kein Spieler mehr kampffähig ist. */
  private checkCrewDown(frame: HeistFrame): HeistFrame {
    if (this.operatives.length > 1) {
      for (const o of this.operatives) {
        if (o.wasAlive && !o.alive) {
          this.emit({ type: 'operativeDown', index: o.index });
          this.dropEverything(o);
          this.addLog(`Spieler ${o.index + 1} ist kampfunfähig – wiederbeleben ([F] halten)!`);
        }
        o.wasAlive = o.alive;
      }
    }
    if (this.operatives.every((o) => !o.alive || o.gone) && (this.status as HeistStatus) !== 'failed') {
      this.status = 'failed';
      this.failReason = 'arrested';
      this.emit({ type: 'playerDown' });
      this.addLog(this.operatives.length > 1 ? 'Die ganze Crew ist kampfunfähig – festgenommen.' : 'Du bist kampfunfähig – festgenommen.');
    }
    return frame;
  }

  maxLoot(): number {
    return this.mission.interactables.reduce(
      (s, i) => s + (i.effect.loot ?? 0) + (i.effect.spawnLoot ?? []).reduce((a, l) => a + l.value, 0),
      0,
    );
  }

  debrief(): Debrief {
    const ghost = this.timesSpotted === 0 && !this.wasLoud;
    const max = this.maxLoot();
    const ratio = max > 0 ? this.securedLoot / max : 1;
    const failed = this.status === 'failed';
    let score = ratio * 60 + (ghost ? 30 : 0) + (this.status === 'escaped' ? 10 : 0);
    if (this.timesSpotted > 0) score -= 10;
    score -= this.civiliansKilled * 25;
    const rank = failed ? 'D' : score >= 95 ? 'S' : score >= 80 ? 'A' : score >= 60 ? 'B' : score >= 40 ? 'C' : 'D';
    return {
      missionId: this.mission.id,
      timeSeconds: Math.round(this.elapsed),
      loot: this.securedLoot,
      maxLoot: max,
      ghost,
      timesSpotted: this.timesSpotted,
      takedowns: this.takedowns,
      pagersUsed: this.pagersUsed,
      kills: this.kills,
      civiliansKilled: this.civiliansKilled,
      hostages: this.hostagesTaken,
      policeStage: this.police.maxStage,
      failed,
      failReason: failed ? (this.failReason ?? 'arrested') : null,
      escapeRoute: this.status === 'escaped' ? this.escapeRoute : null,
      crewLeftBehind: !!this.crew?.down,
      operativesLeftBehind: this.status === 'escaped' && this.operatives.length > 1 ? this.operatives.filter((o) => !o.alive && !o.gone).length : undefined,
      crewLoot: this.crewDriver?.loot ?? 0,
      crewJams: this.crewJamUsed ? 1 : 0,
      difficulty: this.difficulty,
      objectivesDone: [...this.completed],
      rank,
    };
  }

  // ── Dynamische Interaktionen ─────────────────────────────────────────────

  private dynamicInteractables(player: PlayerFrameInput): Interactable[] {
    const t = this.tuning;
    const out: Interactable[] = [];
    this.cartInteractables(player, out);
    for (const g of this.guards) {
      if (this.carriedBody) break; // mit einem Körper auf der Schulter überwältigt man niemanden
      if (!g.conscious || (g.state === 'alarmed' && g.surrendered <= 0)) continue;
      if (distanceXZ(g.pos, player.pos) > t.takedownRange) continue;
      // geduckt hinter einer Wache mit Ausweis und Kartenkloner: Klonen statt Überwältigen
      if (this.canClone(g, player)) continue;
      if (g.surrendered <= 0 && angleXZ(g.facing, sub(player.pos, g.pos)) < t.takedownMinAngle) continue;
      out.push({
        id: `takedown:${g.id}`, label: 'Wache überwältigen', pos: over(g.pos, 1.2),
        radius: t.takedownRange + 0.3, holdTime: t.takedownHold * (this.player.weapon.melee?.takedown ?? 1), enabled: true,
      });
    }
    if (this.crew?.down && distanceXZ(this.crew.pos, player.pos) <= CREW_REVIVE_RANGE) {
      out.push({
        id: 'revive:crew', label: `${this.crew.name} wiederbeleben`, pos: over(this.crew.pos, 0.4),
        radius: CREW_REVIVE_RANGE + 0.3, holdTime: CREW_REVIVE_HOLD, enabled: true,
      });
    }
    for (const o of this.operatives) {
      if (o === this.op || o.alive || o.gone || distanceXZ(o.pos, player.pos) > OPERATIVE_REVIVE_RANGE) continue;
      out.push({
        id: `revive:op${o.index}`, label: `Spieler ${o.index + 1} wiederbeleben`, pos: vec3(o.pos.x, this.nav.groundY(o.pos) + 0.4, o.pos.z),
        radius: OPERATIVE_REVIVE_RANGE + 0.3, holdTime: OPERATIVE_REVIVE_HOLD, enabled: true,
      });
    }
    if (this.pager && !this.pager.answered) {
      const g = this.guards.find((x) => x.id === this.pager!.guardId);
      if (g) {
        const suspicious = this.pagersUsed >= this.maxPagers;
        out.push({
          id: `pager:${g.id}`, label: suspicious ? 'Pager beantworten (Zentrale ist misstrauisch!)' : 'Pager beantworten',
          pos: over(g.pos, 0.4), radius: 2.2, holdTime: t.pagerHold, enabled: true,
        });
      }
    }
    for (const g of this.guards) {
      const items = this.guardItems.get(g.id);
      if (!items || distanceXZ(g.pos, player.pos) > 2) continue;
      const at = over(g.pos, g.conscious ? 0.9 : 0.4);
      if (g.conscious) {
        // Kartenkloner: von hinten, unbemerkt, nah genug – Ausweis kopieren
        if (this.canClone(g, player)) {
          out.push({ id: `clone:${g.id}`, label: 'Ausweis klonen (Kartenkloner)', pos: at, radius: CLONE_RANGE + 0.3, holdTime: CLONE_HOLD, enabled: true });
        }
      } else {
        if (items.badge) out.push({ id: `badge:${g.id}`, label: 'Ausweis abnehmen', pos: at, radius: 2, holdTime: 1, enabled: true });
        if (items.fingerprint) out.push({ id: `print:${g.id}`, label: 'Fingerabdruck abnehmen', pos: at, radius: 2, holdTime: 2, enabled: true });
      }
    }
    // Bewusstlose schultern (C52): nur mit freien Händen, nicht während ein Pager klingelt
    for (const g of this.guards) {
      if (g.conscious || g.id === this.carriedBody || this.pager?.guardId === g.id) continue;
      if (distanceXZ(g.pos, player.pos) > BODY_CARRY_RANGE) continue;
      out.push({
        id: `carry:${g.id}`, label: `${g.id} schultern`, pos: over(g.pos, 0.35),
        radius: BODY_CARRY_RANGE + 0.3, holdTime: BODY_PICKUP_HOLD, requires: FREE_HANDS, enabled: true,
      });
    }
    for (const b of this.bags) {
      const info = LOOT_KINDS[b.kind];
      out.push({
        id: `bag:${b.id}`, label: `${info.label} aufheben${info.canSprint ? '' : ' (schwer)'}`,
        pos: b.pos, radius: 2, holdTime: t.bagPickupHold, requires: FREE_HANDS, enabled: true,
      });
    }
    // Wache mit erhobenen Händen: fesseln statt niederschlagen, und niemand piept sie danach an
    for (const g of this.guards) {
      if (g.surrendered <= 0 || !g.conscious || distanceXZ(g.pos, player.pos) > 2.2 || Math.abs(g.pos.y + 1 - player.pos.y) > 1.6) continue;
      out.push({ id: `cuff:${g.id}`, label: `${g.id} fesseln`, pos: over(g.pos, 1), radius: 2.4, holdTime: 0.8, enabled: true });
    }
    for (const c of this.civilians) {
      if (distanceXZ(c.pos, player.pos) > 2.2) continue;
      if (c.canBeTied && this.zipties > 0) {
        out.push({
          id: `tie:${c.id}`, label: `${c.id} fesseln (Kabelbinder: ${this.zipties})`, pos: over(c.pos, 1),
          radius: 2.2, holdTime: 1.2, enabled: true,
        });
      } else if (c.state === 'tied' && this.police.active) {
        // Freilassen nur, wenn es etwas bringt (Verhandlung) – sonst verdrängt es nahe Objekte
        out.push({
          id: `release:${c.id}`, label: `${c.id} freilassen (verschafft Zeit)`, pos: over(c.pos, 0.8),
          radius: 2.2, holdTime: 1, enabled: true,
        });
      }
    }
    for (const d of this.drills) {
      if (!d.jammed) continue;
      out.push({
        id: `drillfix:${d.id}`, label: 'Bohrer reparieren', pos: d.pos, radius: 2.6, holdTime: 2, enabled: true,
      });
    }
    const ex = this.mission.extraction;
    if (this.status === 'loud' && this.getawayRemaining === null) {
      out.push({
        id: 'callGetaway', label: 'Fluchtwagen starten', pos: vec3(ex.pos.x, 1, ex.pos.z),
        radius: ex.radius + 0.6, holdTime: 1, enabled: true,
      });
    }
    if (this.requiredDone() && this.getawayReady) {
      out.push({
        id: 'extract', label: 'Abhauen', pos: vec3(ex.pos.x, 1, ex.pos.z),
        radius: ex.radius + 0.6, holdTime: t.extractHold, enabled: true,
      });
    }
    if (this.requiredDone()) {
      for (const r of this.activeRoutes()) {
        out.push({
          id: `extract:${r.id}`, label: `Abhauen: ${r.label}`, pos: vec3(r.pos.x, 1, r.pos.z),
          radius: r.radius + 0.6, holdTime: t.extractHold, enabled: true,
        });
      }
    }
    return out;
  }

  private complete(id: string, frame: HeistFrame, player: PlayerFrameInput): void {
    if (id.startsWith('takedown:')) return this.doTakedown(id.slice(9));
    if (id.startsWith('pager:')) return this.answerPager();
    if (id.startsWith('carry:')) return this.pickupBody(id.slice(6));
    if (id === 'revive:crew') {
      this.crew?.revive();
      this.emit({ type: 'crewRevived' });
      this.addLog(`${this.crew?.name} ist wieder auf den Beinen`);
      return;
    }
    if (id.startsWith('revive:op')) return this.reviveOperative(Number(id.slice(9)));
    if (id.startsWith('bag:')) return this.pickupBag(id.slice(4));
    if (id.startsWith('cart:')) return this.useCart(id, player);
    if (id.startsWith('drillfix:')) return this.fixDrill(id.slice(9));
    if (id.startsWith('cuff:')) return this.cuffGuard(id.slice(5));
    if (id.startsWith('tie:')) return this.tieCivilian(id.slice(4));
    if (id.startsWith('release:')) return this.releaseHostage(id.slice(8));
    if (id.startsWith('clone:')) return this.takeGuardItem(id.slice(6), 'badge', true);
    if (id.startsWith('badge:')) return this.takeGuardItem(id.slice(6), 'badge', false);
    if (id.startsWith('print:')) return this.takeGuardItem(id.slice(6), 'fingerprint', false);
    if (id === 'callGetaway') {
      const base = this.mission.extraction.loudDelay ?? 30;
      // Eigener Fluchtwagen: seine Wartezeit, dazu der Zu-/Abschlag der Mission gegenüber dem Normalwert 30 s
      const delay = this.perks ? Math.max(10, Math.round(this.perks.getawayDelay + base - 30)) : base;
      this.getawayRemaining = delay;
      this.emit({ type: 'getawayCalled', delay });
      this.addLog(`Fluchtwagen in ${delay} s startklar`);
      return;
    }
    if (id === 'extract' || id.startsWith('extract:')) {
      // Koop: alle Einsatzfähigen müssen am Fluchtpunkt sein; Kampfunfähige bleiben sonst zurück
      const zone = id === 'extract' ? this.mission.extraction : this.activeRoutes().find((r) => r.id === id.slice(8));
      if (zone && this.operatives.length > 1) {
        const missing = this.operatives.filter((o) => o.alive && !o.gone && distanceXZ(o.pos, zone.pos) > zone.radius + 0.6).length;
        if (missing > 0) {
          this.emit({ type: 'waitingForCrew', missing });
          this.addLog(`Warte auf die Crew – ${missing} ${missing === 1 ? 'Mitspieler fehlt' : 'Mitspieler fehlen'} am Fluchtpunkt.`);
          return;
        }
      }
      this.escapeRoute = id === 'extract' ? 'main' : id.slice(8);
      this.secureBags(player, true);
      if (this.mission.finale) this.emit({ type: 'campaignComplete' });
      this.status = 'escaped';
      this.emit({ type: 'escaped' });
      this.addLog('Flucht erfolgreich.');
      return;
    }
    this.applyEffect(id, frame, 'start');
  }

  /**
   * Wirkung eines Missionsobjekts. 'start' = Spieler hat die Interaktion abgeschlossen; Bohrer und
   * Dietrich schieben die eigentliche Wirkung auf ('final', wenn Bohrer fertig / Schloss offen).
   */
  private applyEffect(id: string, frame: HeistFrame, stage: 'start' | 'final'): void {
    const it = this.interactables.find((i) => i.id === id);
    if (!it) return;
    const e = it.effect;
    if (stage === 'start' && e.lockpick) {
      this.minigame = new LockpickGame(it.id, { ...DEFAULT_LOCKPICK, pins: e.lockpick.pins }, this.rng);
      this.addLog('Dietrich angesetzt – F im grünen Bereich drücken.');
      return;
    }
    if (stage === 'start' && e.hack) {
      const game = new LockpickGame(it.id, { ...DEFAULT_HACK, pins: e.hack.nodes }, this.rng);
      game.kind = 'hack';
      game.maxMisses = e.hack.maxMisses ?? 3;
      this.minigame = game;
      this.emit({ type: 'hackStarted', id: it.id });
      this.addLog(`Terminal angezapft – ${e.hack.nodes} Knoten knacken, höchstens ${game.maxMisses - 1} Fehler.`);
      return;
    }
    if (stage === 'start' && e.timelock) {
      it.enabled = false;
      this.timelocks.push({ id: it.id, pos: { ...it.pos }, duration: e.timelock.duration, remaining: e.timelock.duration, label: e.timelock.label });
      this.emit({ type: 'timelockStarted', id: it.id, duration: e.timelock.duration });
      this.addLog(e.timelock.label ? `${e.timelock.label} läuft: ${e.timelock.duration} s.` : `Zeitschloss aktiviert – öffnet in ${e.timelock.duration} s.`);
      return;
    }
    if (stage === 'start' && e.dualKey) {
      const k = e.dualKey;
      const state = this.dualKeys.get(k.group) ?? { turned: new Set<string>(), remaining: k.window, window: k.window };
      this.dualKeys.set(k.group, state);
      state.turned.add(it.id);
      it.enabled = false;
      const members = this.interactables.filter((i) => i.effect.dualKey?.group === k.group);
      if (members.some((m) => !state.turned.has(m.id))) {
        this.emit({ type: 'dualKeyTurned', group: k.group, id: it.id, window: state.remaining });
        this.addLog(`Schlüssel gedreht – ${Math.ceil(state.remaining)} s für den zweiten!`);
        return;
      }
      this.dualKeys.delete(k.group);
    }
    if (stage === 'start' && (e.drill || e.torch || e.thermite)) {
      it.enabled = false;
      const tool: 'drill' | 'torch' | 'thermite' = e.thermite ? 'thermite' : e.torch ? 'torch' : 'drill';
      const duration = (e.thermite ?? e.torch ?? e.drill)!.duration;
      const cfg = tool === 'thermite' ? DEFAULT_THERMITE : tool === 'torch' ? DEFAULT_TORCH : DEFAULT_DRILL;
      if (tool === 'thermite') {
        this.inventory.delete('thermite');
        this.thermiteUsed++;
      }
      this.drillTools.set(it.id, tool);
      this.drills.push(new DrillJob(it.id, { ...it.pos }, { ...cfg, duration }, this.rng));
      this.emit({ type: 'drillStarted', id: it.id, tool });
      this.addLog(`${TOOL_NAMES[tool]} angesetzt (${duration} s).`);
      return;
    }
    if (e.deployStrip && this.convoy) {
      for (const ev of this.convoy.deployStrip()) this.emit(ev);
      if (this.convoy.stripDeployed) this.stripPos = { ...it.pos };
      this.addLog(this.convoy.stripDeployed ? 'Nagelband liegt – Konvoi wird hier halten.' : 'Zu spät – der Konvoi ist schon zu nah.');
    }
    if (e.jammer && this.jamDelay === 0) {
      this.jamDelay = e.jammer.delay;
      this.emit({ type: 'jammerActive', delay: e.jammer.delay });
      // Störsender kappt die Funkverbindung der Drohnen – sie landen
      for (const sw of this.sweepers) if (sw.spawn.kind === 'drone') for (const ev of sw.disable()) this.emit(ev);
      this.addLog(`Störsender aktiv – Funkrufe kommen ${e.jammer.delay} s später durch.`);
    }
    if (e.glassCase) {
      const quiet = this.inventory.has('glasscutter');
      if (quiet) this.emit({ type: 'glassCut', id: it.id });
      else {
        this.emit({ type: 'glassBroken', id: it.id });
        this.pendingNoises.push({ pos: { ...it.pos }, radius: GLASS_BREAK_NOISE, source: 'tool' });
        this.addLog('Glas zerschlagen – das war laut!');
      }
      const sg = e.glassCase.sensors;
      if (sg && this.sensorsActive.has(sg)) {
        this.emit({ type: 'sensorTripped', id: it.id, sensor: sg });
        this.raiseAlarm('Drucksensor in der Vitrine ausgelöst');
      }
    }
    if (e.unlockRoute && !this.unlockedRoutes.has(e.unlockRoute)) {
      const r = this.mission.escapeRoutes?.find((x) => x.id === e.unlockRoute);
      if (r) {
        this.unlockedRoutes.add(r.id);
        this.emit({ type: 'routeUnlocked', id: r.id, label: r.label });
        this.addLog(`Fluchtweg frei: ${r.label}.`);
      }
    }
    if (e.alarmContact) {
      const ac = e.alarmContact;
      if (ac.swap && this.inventory.has(ac.swap)) {
        this.inventory.delete(ac.swap);
        this.emit({ type: 'forgerySwapped', id: it.id });
        this.addLog('Fälschung aufgehängt – der Kontakt bleibt geschlossen.');
      } else if (this.sensorsActive.has(ac.sensors)) {
        this.emit({ type: 'sensorTripped', id: it.id, sensor: ac.sensors });
        this.raiseAlarm('Alarmkontakt am Rahmen ausgelöst');
      }
    }
    if (e.distract) {
      const d = e.distract;
      const g = this.guards.find((x) => x.id === d.guard);
      if (g?.conscious && g.state === 'patrol' && !this.distractions.has(g.id)) {
        this.distractions.set(g.id, { remaining: d.duration, route: g.waypoints.map((w) => ({ ...w })) });
        if (d.opens && this.nav.blocks(d.opens)) {
          frame.opened.push(d.opens);
          this.nav.open(d.opens);
          this.emit({ type: 'opened', id: d.opens });
        }
        g.reroute([d.to]);
        this.emit({ type: 'guardDistracted', guardId: g.id, duration: d.duration });
        this.addLog(`${g.id} ist für ${d.duration} s abgelenkt.`);
      }
    }
    if (e.disableLasers) {
      for (const id of e.disableLasers) this.friedLasers.add(id);
      this.addLog('Lichtschranken abgeschaltet.');
    }
    if (e.disableSweepers) {
      for (const sw of this.sweepers) if (e.disableSweepers.includes(sw.spawn.id)) for (const ev of sw.disable()) this.emit(ev);
    }
    if (e.emp && this.inventory.has('emp')) {
      this.inventory.delete('emp');
      this.empUsed++;
      const r = e.emp.radius;
      for (const c of this.cameras) if (distance(c.spawn.pos, it.pos) <= r) c.disable();
      for (const sw of this.sweepers) if (distanceXZ(sw.pos, it.pos) <= r || distanceXZ(sw.source, it.pos) <= r) for (const ev of sw.disable()) this.emit(ev);
      for (const l of this.lasers) if (distance(l.a, it.pos) <= r || distance(l.b, it.pos) <= r) this.friedLasers.add(l.id);
      for (const sg of this.mission.sensors ?? []) if (this.sensorsActive.delete(sg.id)) this.emit({ type: 'sensorsDisabled', id: sg.id });
      this.emit({ type: 'empDetonated', pos: { ...it.pos }, radius: r });
      this.addLog('EMP gezündet – Elektronik im Umkreis ist tot.');
    }
    if (e.spawn) {
      for (const id of e.spawn) {
        this.nav.spawn(id);
        frame.spawned.push(id);
      }
    }
    if (e.disableSensors && this.sensorsActive.delete(e.disableSensors)) {
      this.emit({ type: 'sensorsDisabled', id: e.disableSensors });
      this.addLog(`${this.sensorLabel(e.disableSensors)} abgeschaltet.`);
    }
    if (e.cutPower && (this.powerOn || this.outage > 0)) {
      this.powerOn = false;
      this.outage = 0;
      for (const sg of this.mission.sensors ?? []) {
        if (sg.powered !== false && this.sensorsActive.delete(sg.id)) this.emit({ type: 'sensorsDisabled', id: sg.id });
      }
      for (const sw of this.sweepers) {
        const powered = sw.spawn.powered ?? sw.spawn.kind === 'searchlight';
        if (powered) for (const ev of sw.disable()) this.emit(ev);
      }
      for (const c of this.cameras) c.disable();
      for (const l of this.lasers) l.active = false;
      this.pendingNoises.push({ pos: { ...it.pos }, radius: NOISE_RADIUS.power, source: 'power' });
      this.emit({ type: 'powerCut' });
      this.addLog('Strom abgeschaltet – Kameras und Laser aus, Wachen werden nachsehen.');
    }
    if (e.spawnLoot) this.spawnLoot(it.id, it.pos, e.spawnLoot);
    if (e.give) {
      this.inventory.add(e.give);
      this.addLog(`Erhalten: ${it.label.replace(en ? /^Take (the )?/ : / nehmen$/, '')}`);
    }
    if (e.loot) {
      const kind = e.bagKind ?? 'cash';
      this.carried = { id: it.id, kind, value: e.loot, pos: { ...it.pos }, objective: e.completes, fragile: e.fragile };
      this.emit({ type: 'bagPickup', bagId: it.id });
      this.addLog(`${LOOT_KINDS[kind].label} gepackt (${usd(e.loot)}) – zum Fluchtpunkt bringen`);
    }
    if (e.open) {
      frame.opened.push(e.open);
      this.nav.open(e.open);
      this.emit({ type: 'opened', id: e.open });
      this.addLog(`${it.label} – erledigt`);
    }
    if (e.disableCameras) {
      for (const c of this.cameras) c.disable();
      this.emit({ type: 'camerasDisabled' });
      this.addLog('Kameras abgeschaltet.');
    }
    if (e.completes && !e.loot) this.completeObjective(e.completes);
    if (e.consume !== false) it.enabled = false;
  }

  private completeObjective(id: string): void {
    if (this.completed.has(id)) return;
    this.completed.add(id);
    const obj = this.mission.objectives.find((o) => o.id === id);
    if (obj) this.addLog(`Ziel erledigt: ${obj.label}`);
  }

  // ── Werkzeuge & Sicherheit ───────────────────────────────────────────────

  private updateLockpick(dt: number, player: PlayerFrameInput, frame: HeistFrame, noises: NoiseEvent[]): void {
    const game = this.minigame!;
    const it = this.interactables.find((i) => i.id === game.targetId)!;
    // Weggehen bricht ab
    if (distance(player.pos, it.pos) > it.radius + 0.5) {
      this.minigame = null;
      this.addLog('Dietrich abgebrochen.');
      return;
    }
    game.update(dt);
    if (!player.actionPressed) return;
    if (game.press()) {
      this.emit({ type: 'lockpickPin', pinsSet: game.pinsSet });
      if (game.done) {
        this.minigame = null;
        this.emit({ type: 'lockpickDone', id: it.id });
        this.applyEffect(it.id, frame, 'final');
      }
    } else {
      this.emit({ type: 'lockpickFail' });
      if (game.kind === 'hack') {
        if (game.misses >= game.maxMisses) {
          this.minigame = null;
          this.emit({ type: 'hackTraced', id: it.id });
          this.radioAlarm('Einbruch ins Netzwerk zurückverfolgt');
        }
      } else noises.push({ pos: { ...it.pos }, radius: 2, source: 'tool' });
    }
  }

  private updateDrills(dt: number, frame: HeistFrame, noises: NoiseEvent[]): void {
    for (const d of this.drills) {
      if (d.running) noises.push({ pos: d.pos, radius: d.cfg.noiseRadius, source: 'tool' });
      const r = d.update(dt);
      if (r === 'jammed') {
        this.emit({ type: 'drillJammed', id: d.id });
        this.addLog('Bohrer verklemmt – reparieren!');
      } else if (r === 'done') {
        const tool = this.drillTools.get(d.id) ?? 'drill';
        this.emit({ type: 'drillDone', id: d.id, tool });
        this.addLog(tool === 'thermite' ? 'Thermit durchgebrannt – der Weg ist frei.' : `${TOOL_NAMES[tool]} fertig.`);
        this.applyEffect(d.id, frame, 'final');
      }
    }
  }

  // ── Vitrinen, Sensoren & Wachwechsel (Mission 3) ─────────────────────────

  private sensorLabel(id: string): string {
    return this.mission.sensors?.find((s) => s.id === id)?.label ?? id;
  }

  /** Vitrinen: mit Glasschneider langsam und leise, sonst schnell und laut. */
  private refreshGlassCases(): void {
    const cutter = this.inventory.has('glasscutter');
    for (const it of this.interactables) {
      if (!it.effect.glassCase) continue;
      it.holdTime = cutter ? GLASS_CUT_HOLD : GLASS_SMASH_HOLD;
      it.noiseRadius = cutter ? 1 : 4;
      it.label = cutter ? 'Vitrine aufschneiden (Glasschneider)' : 'Vitrine einschlagen (laut)';
    }
  }

  private updateShiftChange(): void {
    const sc = this.mission.shiftChange;
    if (sc && !this.shiftDone && this.elapsed >= sc.at) {
      this.shiftDone = true;
      const pathFn = (a: Vec3, b: Vec3) => this.nav.findPath(a, b);
      for (const id of sc.leaving) {
        const g = this.guards.find((x) => x.id === id);
        if (!g) continue;
        if (g.conscious) {
          g.reroute([sc.exit]);
          this.leavingGuards.add(id);
        } else if (this.status === 'stealth') {
          // Ablösung findet den Kollegen nicht → Zentrale fragt per Pager nach
          this.queuePager(id);
        }
      }
      for (const a of sc.arriving) {
        this.guards.push(new Guard(a.id, { ...sc.exit }, a.waypoints.map((w) => ({ ...w })), this.guardCfg, pathFn));
      }
      this.emit({ type: 'shiftChange', leaving: [...sc.leaving], arriving: sc.arriving.map((a) => a.id) });
      this.addLog('Wachwechsel – die Nachtschicht übernimmt.');
    }
    if (!sc) return;
    for (const id of [...this.leavingGuards]) {
      const i = this.guards.findIndex((g) => g.id === id);
      const g = this.guards[i];
      if (!g || !g.conscious || g.state !== 'patrol') {
        // abgelenkt oder ausgeschaltet: bleibt im Spiel
        if (!g || !g.conscious) this.leavingGuards.delete(id);
        continue;
      }
      if (distanceXZ(g.pos, sc.exit) < 1) {
        this.guards.splice(i, 1);
        this.leavingGuards.delete(id);
        this.emit({ type: 'guardLeft', id });
      }
    }
  }

  // ── Konvoi, Funk & Störsender (M4) ───────────────────────────────────────

  private updateConvoy(dt: number, frame: HeistFrame): void {
    if (!this.convoy) return;
    for (const ev of this.convoy.update(dt)) {
      this.emit(ev);
      if (ev.type === 'convoyArriving') this.addLog('Der Konvoi fährt in den Tunnel ein!');
      if (ev.type === 'convoyStopped') this.onConvoyStopped(frame);
      if (ev.type === 'convoyEscaped') {
        this.status = 'failed';
        this.failReason = 'targetEscaped';
        this.addLog('Der Konvoi ist entkommen – Einsatz gescheitert.');
      }
    }
  }

  private onConvoyStopped(frame: HeistFrame): void {
    this.addLog('Konvoi gestoppt – die Besatzung steigt aus!');
    for (const it of this.interactables) {
      if (this.mission.interactables.find((m) => m.id === it.id)?.appearsOn === 'convoyStopped') it.enabled = true;
    }
    for (const b of this.mission.blocks) {
      if (b.spawnOn !== 'convoyStopped' || !b.id) continue;
      this.nav.spawn(b.id);
      frame.spawned.push(b.id);
    }
    const pathFn = (a: Vec3, b: Vec3) => this.nav.findPath(a, b);
    for (const g of this.pendingGuards.filter((x) => x.spawnOn === 'convoyStopped')) {
      const guard = new Guard(g.id, { ...g.pos }, g.waypoints.map((w) => ({ ...w })), this.guardCfg, pathFn);
      // Besatzung ist sofort misstrauisch und sieht sich nach dem Grund für den Halt um: dem Nagelband
      // (nicht der Spielerposition – die kennt sie nicht)
      guard.state = 'suspicious';
      guard.detection = 0.3;
      guard.focusPoint = { ...(this.stripPos ?? this.lastPlayerPos) };
      this.guards.push(guard);
      this.crewIds.add(g.id);
    }
    if (this.mission.distressCall) this.distressIn = this.mission.distressCall.after;
  }

  /** Funk-Alarm: mit Störsender verzögert, sonst sofort. */
  private radioAlarm(reason: string, crewCall = false): void {
    if (this.status !== 'stealth') return;
    if (this.jamDelay > 0) {
      if (this.delayedAlarms.length === 0) this.addLog(`Funk gestört – Alarm kommt in ${this.jamDelay} s durch!`);
      this.delayedAlarms.push({ reason, remaining: this.jamDelay, crewCall });
      return;
    }
    this.raiseAlarm(reason);
  }

  private crewAwake(): boolean {
    return this.guards.some((g) => this.crewIds.has(g.id) && g.conscious);
  }

  private updateRadio(dt: number): void {
    if (this.distressIn !== null) {
      this.distressIn = Math.max(0, this.distressIn - dt);
      if (this.distressIn === 0) {
        this.distressIn = null;
        if (this.crewAwake() && this.status === 'stealth') {
          this.emit({ type: 'distressCall', delayed: this.jamDelay });
          this.radioAlarm('Notruf der Transporter-Besatzung', true);
        }
      }
    }
    for (let i = this.delayedAlarms.length - 1; i >= 0; i--) {
      const a = this.delayedAlarms[i];
      a.remaining -= dt;
      if (a.remaining <= 0) {
        this.delayedAlarms.splice(i, 1);
        // Vertrag M4 §2.5: Der Notruf geht nur durch, wenn noch jemand von der Besatzung bei Bewusstsein ist
        if (a.crewCall && !this.crewAwake()) {
          this.emit({ type: 'distressSilenced' });
          this.addLog('Notruf verstummt – die Besatzung ist ausgeschaltet.');
          continue;
        }
        this.raiseAlarm(a.reason);
      }
    }
  }

  private updateDualKeys(dt: number): void {
    for (const [group, st] of this.dualKeys) {
      // Wer den anderen Schlüssel schon dreht, war rechtzeitig da: solange steht die Uhr
      if (this.operatives.some((o) => o.hold.targetId && !st.turned.has(o.hold.targetId) && this.interactables.some((i) => i.id === o.hold.targetId && i.effect.dualKey?.group === group))) continue;
      st.remaining -= dt;
      if (st.remaining > 0) continue;
      this.dualKeys.delete(group);
      for (const it of this.interactables) if (st.turned.has(it.id)) it.enabled = true;
      this.emit({ type: 'dualKeyExpired', group });
      this.addLog('Zu langsam – die Schlüssel springen zurück.');
    }
  }

  /** Beute auf der Schulter oder Schüsse: da fragt keiner mehr nach. */
  private isProvoking(op: Operative): boolean {
    return !!op.carried || op.carriedBody !== null || op.menace > 0 || this.status === 'loud';
  }

  /** Q mit Blick auf eine Wache, die gerade zum Funkgerät greift: Hände hoch! */
  private threatenGuards(player: PlayerFrameInput): void {
    for (const g of this.guards) {
      if (!g.conscious || distanceXZ(g.pos, player.pos) > THREATEN.range || angleXZ(player.lookDir, sub(g.pos, player.pos)) > THREATEN.angle) continue;
      if (!this.lineOfSight(g.eyePos(), player.pos) || !g.intimidate(THREATEN.seconds)) continue;
      this.emit({ type: 'guardSurrendered', id: g.id, seconds: THREATEN.seconds });
      this.addLog(`${g.id} nimmt die Hände hoch. ${THREATEN.seconds} s Zeit, dann geht der Funkspruch raus.`);
    }
  }

  /** Ausgespähte Wachen und Kameras bleiben durch Wände markiert. */
  readonly scouted = new Set<string>();
  private scoutTarget: string | null = null;
  private scoutTime = 0;

  /** Kurz im Blick behalten genügt, um eine Wache oder Kamera zu markieren. */
  private scout(dt: number, player: PlayerFrameInput): void {
    if (this.status !== 'stealth') return;
    const eye = player.eyePos ?? over(player.pos, 0.6);
    let best: { id: string; a: number } | null = null;
    const look = (id: string, p: Vec3) => {
      if (this.scouted.has(id) || distance(p, eye) > SCOUT.range) return;
      const a = angleXZ(player.lookDir, sub(p, eye));
      if (a < SCOUT.angle && (!best || a < best.a) && this.lineOfSight(eye, p)) best = { id, a };
    };
    for (const g of this.guards) if (g.conscious) look(g.id, g.eyePos());
    for (const c of this.cameras) if (c.state !== 'off') look(c.id, c.pos);
    const id = (best as { id: string } | null)?.id ?? null;
    this.scoutTime = id !== null && id === this.scoutTarget ? this.scoutTime + dt : 0;
    this.scoutTarget = id;
    if (id === null || this.scoutTime < SCOUT.seconds) return;
    this.scouted.add(id);
    this.emit({ type: 'scouted', id });
  }

  private isBlendedIn(player: PlayerFrameInput): boolean {
    const zones = this.mission.socialZones;
    if (!zones || this.status !== 'stealth' || this.carried || this.cartOf(this.op.index)?.bags.length || this.op.menace > 0 || player.stance !== 'stand') return false;
    // Eine Waffe in der Hand sieht jeder
    if (this.handSlot && !this.player.unarmed) return false;
    if (this.minigame && !this.inventory.has('uniform')) return false;
    // Wer in die Kasse greift oder ein Schloss aufhebelt, ist kein Kunde mehr
    const busy = this.op.hold.targetId;
    const it = busy ? this.interactables.find((i) => i.id === busy) : undefined;
    if (it && (it.effect.loot || it.effect.glassCase || it.noiseRadius)) return false;
    const p = player.pos;
    return zones.some((z) =>
      Math.abs(p.y - z.pos.y) < 3 && Math.abs(p.x - z.pos.x) <= z.size.x / 2 && Math.abs(p.z - z.pos.z) <= z.size.z / 2
      && (z.access === 'public' || this.inventory.has('uniform')));
  }

  private updateDistractions(dt: number): void {
    for (const [id, d] of this.distractions) {
      d.remaining -= dt;
      const g = this.guards.find((x) => x.id === id);
      if (!g || !g.conscious) {
        this.distractions.delete(id);
        continue;
      }
      if (d.remaining > 0) continue;
      this.distractions.delete(id);
      if (g.state === 'patrol') g.reroute(d.route);
    }
  }

  /** Lockdown: Rollgitter (Blöcke mit `spawnOn: 'alarm'`) fallen, sobald der Alarm losgeht. */
  private updateLockdown(frame: HeistFrame): void {
    if (this.lockdownDone || this.status === 'stealth') return;
    this.lockdownDone = true;
    for (const it of this.interactables) {
      if (this.mission.interactables.find((m) => m.id === it.id)?.appearsOn === 'alarm') it.enabled = true;
    }
    const ids = this.mission.blocks.filter((b) => b.spawnOn === 'alarm' && b.id).map((b) => b.id!);
    if (ids.length === 0) return;
    for (const id of ids) {
      this.nav.spawn(id);
      frame.spawned.push(id);
    }
    this.emit({ type: 'lockdown', blocks: ids });
    this.addLog('Lockdown – Rollgitter fallen!');
  }

  /** Geduckt, von hinten, nah genug, Wache ahnungslos, Kloner dabei, Ausweis noch nicht kopiert. */
  private canClone(g: Guard, player: PlayerFrameInput): boolean {
    return !!this.guardItems.get(g.id)?.badge && this.inventory.has('cloner') && player.stance === 'crouch'
      && g.conscious && g.state !== 'alarmed' && g.detection < 0.5
      && distanceXZ(g.pos, player.pos) <= CLONE_RANGE && angleXZ(g.facing, sub(player.pos, g.pos)) >= this.tuning.takedownMinAngle;
  }

  /** Ausweis/Fingerabdruck einer Wache an sich nehmen (geklont = Wache behält ihn und merkt nichts). */
  private takeGuardItem(guardId: string, kind: 'badge' | 'fingerprint', cloned: boolean): void {
    const items = this.guardItems.get(guardId);
    const item = items?.[kind];
    if (!items || !item) return;
    this.inventory.add(item);
    // geklont oder abgenommen: bei dieser Wache gibt es nichts mehr zu holen
    delete items[kind];
    this.emit({ type: cloned ? 'itemCloned' : 'itemTaken', guardId, item });
    this.addLog(cloned ? `Ausweis von ${guardId} kopiert.` : `${kind === 'badge' ? 'Ausweis' : 'Fingerabdruck'} von ${guardId} genommen.`);
  }

  private updateTimelocks(dt: number, frame: HeistFrame): void {
    for (let i = this.timelocks.length - 1; i >= 0; i--) {
      const t = this.timelocks[i];
      t.remaining = Math.max(0, t.remaining - dt);
      if (t.remaining > 0) continue;
      this.timelocks.splice(i, 1);
      this.emit({ type: 'timelockDone', id: t.id });
      this.applyEffect(t.id, frame, 'final');
    }
  }

  private fixDrill(id: string): void {
    const d = this.drills.find((x) => x.id === id);
    if (!d?.jammed) return;
    d.fix();
    this.emit({ type: 'drillFixed', id });
  }

  private updateLasers(player: PlayerFrameInput): void {
    const spawns = this.mission.lasers ?? [];
    for (let i = 0; i < this.lasers.length; i++) {
      const l = this.lasers[i];
      l.active = !this.friedLasers.has(l.id) && laserActiveAt(spawns[i], this.elapsed, this.powerOn);
      const touching = laserTouches(l, player.pos, player.stance);
      if (touching && !this.touchingLasers.has(l.id)) {
        this.touchingLasers.add(l.id);
        this.emit({ type: 'laserTripped', id: l.id });
        this.raiseAlarm('Lichtschranke ausgelöst');
      } else if (!touching) {
        this.touchingLasers.delete(l.id);
      }
    }
  }

  /** Legt Beute als Taschen rund um das Objekt auf begehbaren Boden. */
  private spawnLoot(sourceId: string, at: Vec3, items: { kind: LootKind; value: number; objective?: string }[]): void {
    const spots: Vec3[] = [];
    const y = this.nav.groundY(at) + 0.25;
    for (let r = 0.8; r <= 2 && spots.length < items.length; r += 0.4) {
      for (let k = 0; k < 8 && spots.length < items.length; k++) {
        const a = (k / 8) * Math.PI * 2;
        const p = vec3(at.x + Math.sin(a) * r, y, at.z + Math.cos(a) * r);
        if (this.nav.isWalkable(p) && spots.every((s) => distanceXZ(s, p) > 0.5)) spots.push(p);
      }
    }
    items.forEach((l, i) => {
      const pos = spots[i] ?? vec3(at.x, y, at.z);
      this.bags.push({ id: `${sourceId}:${i}`, kind: l.kind, value: l.value, pos, objective: l.objective });
    });
    this.addLog(`Beute freigelegt: ${items.map((l) => LOOT_KINDS[l.kind].label).join(', ')}`);
  }

  // ── Lärmzonen (Mission 9) ──────────────────────────────────────────────

  /** Spieler steht in einer aktiven Lärmzone (laufende Maschinen). */
  noiseMaskedAt(p: Vec3): boolean {
    return (this.mission.noiseMasks ?? []).some(
      (z) => this.sensorsActive.has(z.sensors) && Math.abs(p.x - z.pos.x) <= z.size.x / 2 && Math.abs(p.z - z.pos.z) <= z.size.z / 2,
    );
  }

  private applyNoiseMasks(noises: NoiseEvent[]): void {
    if (!this.mission.noiseMasks?.length) return;
    for (let i = 0; i < noises.length; i++) {
      const n = noises[i];
      if ((n.source === 'tool' || n.source === 'footstep' || n.source === 'sprint') && this.noiseMaskedAt(n.pos)) {
        noises[i] = { ...n, radius: n.radius * NOISE_MASK_FACTOR };
      }
    }
    const active = this.mission.noiseMasks.some((z) => this.sensorsActive.has(z.sensors));
    if (active !== this.noiseMaskWas) {
      this.noiseMaskWas = active;
      this.emit({ type: 'noiseMasked', active });
    }
  }

  // ── Transportwagen ───────────────────────────────────────────────────────

  private placeCarts(): void {
    const add = (s: CartSpawn) => {
      const yaw = s.yaw ?? 0;
      const pos = parkingSpot(this.nav, vec3(s.x, s.y ?? 0, s.z), yaw, this.carts);
      if (pos) this.carts.push({ id: `wagen${this.carts.length + 1}`, kind: s.kind, pos, yaw, bags: [], by: null, rolled: 0, unload: 0 });
    };
    for (const s of this.mission.carts ?? MISSION_CARTS[this.mission.id] ?? []) add(s);
    const st = this.mission.playerStart;
    if (this.inventory.has(FOLDING_CART)) add({ kind: 'folding', x: st.x + 1.4, y: this.nav.groundY(st), z: st.z });
  }

  private cartInteractables(player: PlayerFrameInput, out: Interactable[]): void {
    if (this.carriedBody || this.cartOf(this.op.index)) return;
    for (const c of this.carts) {
      if (c.by !== null || distanceXZ(c.pos, player.pos) > CART_RANGE + 0.3 || Math.abs(c.pos.y - this.nav.groundY(player.pos)) > 1) continue;
      const { name, room } = CART_KINDS[c.kind];
      if (!this.cartTip) {
        this.cartTip = true;
        this.addLog('Wagen: Mit F schieben oder Beute aufladen, mit G loslassen. Schnelles Schieben hört man weit.');
      }
      const full = c.bags.length >= room;
      if (this.carried) out.push({ id: `cart:load:${c.id}`, label: full ? `${name} ist voll` : `Beute aufladen (${c.bags.length} von ${room})`, pos: over(c.pos, 0.7), radius: CART_RANGE, holdTime: 0.3, enabled: !full });
      else out.push({ id: `cart:grab:${c.id}`, label: `${name} schieben (${c.bags.length} von ${room})`, pos: over(c.pos, 0.8), radius: CART_RANGE, holdTime: 0.15, enabled: true });
    }
  }

  private useCart(id: string, player: PlayerFrameInput): void {
    const [, what, cid] = id.split(':');
    const c = this.carts.find((x) => x.id === cid);
    if (!c || c.by !== null) return;
    if (what === 'load') {
      if (!this.carried || c.bags.length >= CART_KINDS[c.kind].room) return;
      const bag = this.carried;
      this.carried = null;
      c.bags.push(bag);
      this.emit({ type: 'cartLoad', id: c.id, bagId: bag.id });
      return;
    }
    // Hinter den Wagen treten; reicht der Platz in Blickrichtung nicht, eine freie Richtung suchen
    const others = this.carts.filter((o) => o !== c);
    for (let k = 0; k <= 6; k++) for (const s of k ? [1, -1] : [1]) {
      const yaw = wrapAngle(this.op.yaw + (s * k * Math.PI) / 6);
      const pos = cartBefore(player.pos, yaw, this.nav);
      if (Math.abs(pos.y - c.pos.y) > 0.1 || !cartFits(this.nav, pos, yaw, others) || !this.nav.isWalkable(vec3((pos.x + player.pos.x) / 2, pos.y, (pos.z + player.pos.z) / 2))) continue;
      Object.assign(c, { pos, yaw, by: this.op.index });
      this.emit({ type: 'cartGrab', id: c.id, by: this.op.index, on: true });
      return;
    }
    this.addLog('Hier ist kein Platz, um den Wagen zu greifen.');
  }

  private releaseCart(c: Cart): void {
    if (c.by === null) return;
    this.emit({ type: 'cartGrab', id: c.id, by: c.by, on: false });
    c.by = null;
  }

  private pushCart(dt: number, player: PlayerFrameInput, op: Operative): void {
    const c = this.cartOf(op.index);
    if (!c) return;
    const ok = followPlayer(c, player.pos, op.yaw, dt, this.nav, this.carts.filter((o) => o !== c));
    if (!ok && distanceXZ(c.pos, player.pos) > 1.7) {
      this.releaseCart(c);
      this.addLog('Der Wagen klemmt, du hast losgelassen.');
      return;
    }
    if (c.rolled < CART_NOISE_STEP) return;
    c.rolled = 0;
    const radius = CART_NOISE[player.stance === 'crouch' || player.stance === 'sprint' ? player.stance : 'stand'];
    this.pendingNoises.push({ pos: { ...c.pos }, radius, source: 'tool' });
    this.emit({ type: 'cartRoll', id: c.id, pos: { ...c.pos }, load: c.bags.length, loud: radius / CART_NOISE.sprint });
  }

  /** Im Fluchtbereich wird der Wagen Tasche für Tasche ausgeladen, egal wer ihn hingestellt hat. */
  private unloadCarts(dt: number): void {
    for (const c of this.carts) {
      if (c.by !== null && !this.operatives.some((o) => o.index === c.by && o.alive && !o.gone)) this.releaseCart(c);
      const inside = c.bags.length > 0 && [this.mission.extraction, ...this.activeRoutes()].some((z) => distanceXZ(c.pos, z.pos) <= z.radius + 0.5);
      if (!inside) {
        c.unload = CART_UNLOAD;
        continue;
      }
      c.unload -= dt;
      if (c.unload > 0) continue;
      c.unload = CART_UNLOAD;
      this.secure(c.bags.pop()!);
    }
    // Abgestellt ist er ein Hindernis: Wachen und Polizei gehen außen herum
    for (const c of this.carts) for (const m of [...this.guards.filter((g) => g.conscious), ...this.police.aliveUnits().map((u) => u.mover)]) {
      const dx = m.pos.x - c.pos.x;
      const dz = m.pos.z - c.pos.z;
      const d = Math.hypot(dx, dz);
      if (d >= 0.75 || d < 1e-3 || Math.abs(m.pos.y - c.pos.y) > 1.2) continue;
      const k = Math.min(0.05, 0.75 - d) / d;
      // Etwas seitlich mitschieben, damit niemand frontal davor hängen bleibt
      const to = vec3(m.pos.x + dx * k - dz * k * 0.6, m.pos.y, m.pos.z + dz * k + dx * k * 0.6);
      if (this.nav.isWalkable(to)) m.pos = to;
    }
  }

  // ── Taschen ──────────────────────────────────────────────────────────────

  private dropBag(player: PlayerFrameInput): void {
    const bag = this.carried!;
    const ahead = vec3(player.pos.x + player.lookDir.x * 1.2, 0, player.pos.z + player.lookDir.z * 1.2);
    ahead.y = this.nav.groundY(vec3(ahead.x, player.pos.y, ahead.z)) + 0.25;
    // Nicht in Wände werfen: bei blockierter Linie direkt vor die Füße
    bag.pos = this.lineOfSight(player.pos, ahead) && this.nav.isWalkable(ahead) ? ahead : vec3(player.pos.x, this.nav.groundY(player.pos) + 0.25, player.pos.z);
    this.bags.push(bag);
    this.carried = null;
    this.emit({ type: 'bagDrop', bagId: bag.id });
    if (bag.fragile) {
      bag.value = Math.round(bag.value * FRAGILE_DROP_FACTOR);
      this.emit({ type: 'bagDamaged', bagId: bag.id, value: bag.value });
      this.addLog(`Vorsicht, zerbrechlich! Wert sinkt auf ${usd(bag.value)}.`);
    }
  }

  // ── Körper tragen (C52) ──────────────────────────────────────────────────

  private pickupBody(guardId: string): void {
    const g = this.guards.find((x) => x.id === guardId);
    if (!g || g.conscious || this.carried || this.carriedBody) return;
    this.carriedBody = guardId;
    this.emit({ type: 'bodyPickup', guardId });
  }

  private carryBody(player: PlayerFrameInput): void {
    const g = this.carriedBody ? this.guards.find((x) => x.id === this.carriedBody) : undefined;
    if (!g) return;
    g.pos = vec3(player.pos.x, this.nav.groundY(player.pos), player.pos.z);
  }

  private dropBody(player: PlayerFrameInput): void {
    const g = this.guards.find((x) => x.id === this.carriedBody);
    this.carriedBody = null;
    if (!g) return;
    const aheadEye = vec3(player.pos.x + player.lookDir.x * 0.9, player.pos.y, player.pos.z + player.lookDir.z * 0.9);
    const useAhead = this.lineOfSight(player.pos, aheadEye) && this.nav.isWalkable(aheadEye);
    const at = useAhead ? aheadEye : player.pos;
    g.pos = vec3(at.x, this.nav.groundY(at), at.z);
    this.emit({ type: 'bodyDrop', guardId: g.id });
  }

  private pickupBag(id: string): void {
    const i = this.bags.findIndex((b) => b.id === id);
    if (i < 0 || this.carried) return;
    this.carried = this.bags.splice(i, 1)[0];
    this.emit({ type: 'bagPickup', bagId: id });
  }

  /**
   * Münze werfen: fliegt in Blickrichtung bis zu THROW_RANGE m (stoppt vor Wänden) und macht am Aufschlagort ein
   * Geräusch – Wachen in Hörweite schauen nach. Verrät den Spieler nicht.
   */
  private throwItem(player: PlayerFrameInput, noises: NoiseEvent[]): void {
    if (this.throwables <= 0) return;
    const eye = player.eyePos ?? vec3(player.pos.x, player.pos.y + 0.6, player.pos.z);
    const len = Math.hypot(player.lookDir.x, player.lookDir.z);
    if (len < 1e-3) return;
    const dx = player.lookDir.x / len;
    const dz = player.lookDir.z / len;
    // Etwas weiter, wenn man nach oben zielt (Bogenwurf), kürzer nach unten
    const range = Math.max(2, Math.min(THROW_RANGE, THROW_RANGE * (0.75 + player.lookDir.y)));
    const ground = this.nav.groundY(player.pos);
    let land = vec3(player.pos.x, ground + 0.1, player.pos.z);
    for (let d = 0.5; d <= range; d += 0.5) {
      const p = vec3(player.pos.x + dx * d, ground + 0.1, player.pos.z + dz * d);
      if (!this.lineOfSight(eye, vec3(p.x, ground + 0.5, p.z)) || !this.nav.isWalkable(p)) break;
      land = p;
    }
    this.throwables--;
    noises.push({ pos: land, radius: NOISE_RADIUS.throw, source: 'throw' });
    this.emit({ type: 'itemThrown', at: { ...land }, remaining: this.throwables });
  }

  get hasJammer(): boolean {
    return this.inventory.has('jammer');
  }

  /** Aktive Kameras in Reichweite des Störsenders (auch durch Wände, aber nicht durch Decken). */
  camerasInJammerRange(p: Vec3): SecurityCamera[] {
    return this.cameras.filter((c) => c.jammable && distance(c.pos, p) <= JAMMER.radius && Math.abs(c.pos.y - p.y) < 3.4);
  }

  /**
   * Handstörsender: legt alle Kameras im Umkreis für kurze Zeit lahm und muss danach laden.
   * Ein kurzer Bildausfall fällt niemandem auf. Beim zweiten Mal, oder wenn der Operator gerade prüft, schickt die Zentrale die nächste Wache zur Kamera.
   */
  private useJammer(player: PlayerFrameInput): void {
    if (!this.hasJammer || this.jammerCooldown > 0) return;
    const hit = this.camerasInJammerRange(player.pos);
    let noticed: string | null = null;
    if (hit.length) {
      const caught = hit.some((c) => c.state === 'alarmed'); // Operator hatte schon etwas auf dem Schirm
      for (const c of hit) c.jam(JAMMER.seconds);
      this.jammerCooldown = JAMMER.seconds + JAMMER.recharge;
      this.jammerUses++;
      this.addLog(`Störsender: ${hit.length} ${hit.length === 1 ? 'Kamera' : 'Kameras'} für ${JAMMER.seconds} s ohne Bild.`);
      if ((this.jammerUses > 1 || caught) && this.status === 'stealth') {
        const cam = [...hit].sort((a, b) => distance(a.pos, player.pos) - distance(b.pos, player.pos))[0];
        const at = vec3(cam.pos.x, this.nav.groundY(cam.pos), cam.pos.z);
        const g = this.guards
          .filter((x) => x.conscious && x.state === 'patrol' && !this.distractions.has(x.id) && distanceXZ(x.pos, at) < 40)
          .sort((a, b) => distanceXZ(a.pos, at) - distanceXZ(b.pos, at))[0];
        if (g) {
          for (const e of g.alert(at)) this.onGuardEvent(e);
          noticed = g.id;
          this.addLog(`Zentrale: „Kein Bild mehr von ${cam.id}.“ ${g.id} sieht nach.`);
        }
      }
    }
    this.emit({ type: 'camerasJammed', at: { ...player.pos }, cameras: hit.map((c) => c.id), seconds: JAMMER.seconds, noticed });
  }

  /** Tutorial-Hinweise: einmaliges Event beim Betreten, `currentHint` solange man drinsteht. */
  private updateHints(player: PlayerFrameInput): void {
    const hints = this.mission.hints;
    if (!hints) return;
    const inside = hints.find((h) => distanceXZ(player.pos, h.pos) <= h.radius);
    this.currentHint = inside?.text ?? null;
    if (inside && !this.shownHints.has(inside.id)) {
      this.shownHints.add(inside.id);
      this.emit({ type: 'hint', id: inside.id, text: inside.text });
    }
  }

  /** Freigeschaltete Zusatz-Fluchtwege. */
  activeRoutes(): EscapeRoute[] {
    return (this.mission.escapeRoutes ?? []).filter((r) => this.unlockedRoutes.has(r.id));
  }

  private secureBags(player: PlayerFrameInput, force = false): void {
    const zones = [this.mission.extraction, ...this.activeRoutes()];
    const inZone = (p: Vec3, extra = 0) => zones.some((z) => distanceXZ(p, z.pos) <= z.radius + extra);
    if (this.carried && (inZone(player.pos) || (force && inZone(player.pos, 0.6)))) {
      this.secure(this.carried);
      this.carried = null;
    }
    for (let i = this.bags.length - 1; i >= 0; i--) {
      if (inZone(this.bags[i].pos)) this.secure(this.bags.splice(i, 1)[0]);
    }
  }

  /** Koop: Mitspieler mit halber Gesundheit zurück ins Spiel holen. */
  private reviveOperative(index: number): void {
    const o = this.operatives[index];
    if (!o || o.alive) return;
    o.state.health = OPERATIVE_REVIVE_HEALTH;
    o.wasAlive = true;
    this.emit({ type: 'operativeRevived', index, by: this.op.index });
    this.addLog(`Spieler ${index + 1} ist wieder auf den Beinen.`);
  }

  /** Aufgeschwenkte Tresortüren werden zum festen Hindernis, sobald niemand mehr im Schwenkbereich steht. */
  private updateVaultLeaves(frame: HeistFrame): void {
    for (const id of frame.opened) {
      const door = this.mission.blocks.find((b) => b.id === id);
      if (door && isSwingVault(door) && this.mission.blocks.some((b) => b.id === leafId(id))) this.swinging.set(leafId(id), this.elapsed + LEAF_OPEN);
    }
    for (const [id, at] of this.swinging) {
      if (this.elapsed < at) continue;
      const b = this.mission.blocks.find((x) => x.id === id)!;
      const inside = (p: Vec3) => Math.abs(p.x - b.pos.x) < b.size.x / 2 + 0.4 && Math.abs(p.z - b.pos.z) < b.size.z / 2 + 0.4 && Math.abs(p.y - b.pos.y) < b.size.y / 2 + 0.5;
      if (this.operatives.some((o) => inside(o.pos))) continue;
      this.swinging.delete(id);
      this.nav.spawn(id);
      frame.spawned.push(id);
    }
  }

  /** Restdauer eines vorübergehenden Stromausfalls. */
  private outage = 0;
  private incidentDone = false;
  /** Tasche des Geldboten: verschwindet wieder, solange sie niemand anfasst. */
  private courier: { bag: LootBag; until: number } | null = null;

  private updateIncident(dt: number): void {
    const say = (state: 'start' | 'end', text: string): void => {
      this.emit({ type: 'incident', kind: i!.kind, state, text });
    };
    const i = this.mission.incident;
    if (!i) return;
    if (this.outage > 0) {
      this.outage -= dt;
      if (this.outage <= 0) {
        this.outage = 0;
        this.powerOn = true;
        say('end', 'Der Strom ist wieder da');
      }
    }
    if (this.courier && this.elapsed >= this.courier.until) {
      const at = this.bags.indexOf(this.courier.bag);
      if (at >= 0) {
        this.bags.splice(at, 1);
        say('end', 'Der Geldbote hat seine Tasche geholt');
      }
      this.courier = null;
    }
    if (this.incidentDone || this.elapsed < i.at) return;
    this.incidentDone = true;
    const drop = (value: number, objective?: string): LootBag => {
      const bag: LootBag = { id: `incident:${i.kind}`, kind: 'cash', value, pos: { x: i.pos!.x, y: this.nav.groundY(i.pos!) + 0.25, z: i.pos!.z }, objective };
      this.bags.push(bag);
      return bag;
    };
    if (i.kind === 'strom') {
      if (!this.powerOn) return;
      this.powerOn = false;
      this.outage = i.duration!;
      for (const c of this.cameras) if (c.state !== 'off') c.jam(i.duration!);
      this.emit({ type: 'powerCut' });
      say('start', 'Stromausfall, Kameras und Laser sind kurz blind');
    } else if (i.kind === 'bote') {
      this.courier = { bag: drop(i.value!), until: this.elapsed + i.duration! };
      say('start', 'Der Geldbote ist zu früh dran, seine Tasche steht unbewacht da');
    } else if (i.kind === 'dieb') {
      const loot = i.targets!.map((id) => this.interactables.find((x) => x.id === id)!).find((x) => x.enabled);
      if (!loot) return;
      loot.enabled = false;
      drop(Math.round((loot.effect.loot! * 1.6) / 100) * 100, loot.effect.completes);
      say('start', 'Ein anderer Dieb war schneller und hat auf der Flucht seine Tasche verloren');
    } else say('start', 'Der Hausmeister ist noch im Haus und macht seine Runde');
  }

  private updateContracts(dt: number): void {
    const desk = this.contracts;
    if (!desk) return;
    const before = desk.active;
    const state = desk.update(dt, {
      loud: this.status === 'loud', requiredDone: this.requiredDone(), secured: this.bagsSecured, maxLoot: this.maxLoot(),
      left: this.interactables.filter((i) => i.enabled && (i.effect.loot || i.effect.spawnLoot)).length + this.bags.length,
      tied: this.hostagesTaken, free: this.zipties >= 2 ? this.civilians.filter((c) => c.canBeTied).length : 0,
    });
    if (!state) return;
    const c = (state === 'offer' ? desk.active : before)!;
    if (state === 'done') this.securedLoot += c.reward;
    this.emit({ type: 'contract', state, label: c.label, reward: c.reward });
  }

  private secure(bag: LootBag): void {
    this.securedLoot += bag.value;
    this.bagsSecured++;
    this.emit({ type: 'bagSecured', bagId: bag.id, value: bag.value });
    this.addLog(`Beute gesichert: +${usd(bag.value)}`);
    if (bag.objective) this.completeObjective(bag.objective);
  }

  // ── Takedown & Pager ─────────────────────────────────────────────────────

  /** Gefesselte Wache: gilt als ausgeschaltet, aber ohne Pager-Rückfrage der Zentrale. */
  private cuffGuard(guardId: string): void {
    const g = this.guards.find((x) => x.id === guardId);
    if (!g?.knockOut()) return;
    this.takedowns++;
    this.emit({ type: 'takedown', guardId });
    this.addLog(`${guardId} gefesselt. Die Zentrale merkt nichts.`);
  }

  private doTakedown(guardId: string): void {
    const g = this.guards.find((x) => x.id === guardId);
    if (!g?.knockOut()) return;
    this.takedowns++;
    this.emit({ type: 'takedown', guardId });
    this.addLog(`${guardId} überwältigt.`);
    const m = this.player.weapon.mutation;
    if (m?.kind === 'leech') this.player.heal(m.health);
    if (m?.kind !== 'mute') this.queuePager(guardId);
  }

  private queuePager(guardId: string): void {
    // Störsender: die Zentrale erreicht niemanden, also auch keine Pager-Rückfrage
    if (this.jamDelay > 0) return;
    this.pagerQueue.push({ guardId, delay: this.tuning.pagerDelay });
  }

  private updatePager(dt: number): void {
    for (const q of this.pagerQueue) q.delay -= dt;
    if (!this.pager) {
      const i = this.pagerQueue.findIndex((q) => q.delay <= 0);
      if (i >= 0) {
        const q = this.pagerQueue.splice(i, 1)[0];
        this.pager = { guardId: q.guardId, timeLeft: this.tuning.pagerWindow, answered: false };
        this.emit({ type: 'pagerRing', guardId: q.guardId });
        this.addLog(`Pager von ${q.guardId} piept – antworten!`);
      }
      return;
    }
    // Während des Antwortens läuft die Zeit nicht ab
    if (this.hold.targetId === `pager:${this.pager.guardId}`) return;
    this.pager.timeLeft -= dt;
    if (this.pager.timeLeft <= 0) {
      this.emit({ type: 'pagerFailed', guardId: this.pager.guardId });
      this.pager = null;
      this.raiseAlarm('Pager nicht beantwortet');
    }
  }

  private answerPager(): void {
    if (!this.pager) return;
    const guardId = this.pager.guardId;
    this.pager = null;
    if (this.pagersUsed >= this.maxPagers) {
      this.emit({ type: 'pagerFailed', guardId });
      this.raiseAlarm('Zentrale glaubt die Pager-Antwort nicht');
      return;
    }
    this.pagersUsed++;
    this.emit({ type: 'pagerAnswered', guardId });
    this.addLog(`Pager beantwortet (${this.pagersUsed}/${this.maxPagers}).`);
  }

  // ── Kampf ────────────────────────────────────────────────────────────────

  /** Schießen und Nachladen des Spielers. Gibt die Schussposition zurück (für Zivilisten-Panik). */
  private updatePlayerCombat(dt: number, player: PlayerFrameInput, noises: NoiseEvent[]): Vec3 | null {
    const ps = this.player;
    if (ps.tick(dt)) this.emit({ type: 'reload', done: true });
    ps.aiming = !!player.aiming && ps.alive && !ps.unarmed && !ps.weapon.melee;
    if (player.switchWeapon !== undefined) {
      const n = ps.weapons.length;
      const to = player.switchWeapon;
      let index = -1;
      if (typeof to === 'number') index = to;
      else if (to !== 'hand') {
        // Mausrad: mit Hand-Platz läuft es Hand → Waffe 1 → … → Hand
        const first = this.handSlot ? -1 : 0;
        const span = n - first;
        const at = (ps.unarmed ? -1 : ps.active) - first;
        index = ((at + (to === 'next' ? 1 : span - 1)) % span) + first;
      }
      if (index < 0 ? this.handSlot && ps.holster() : ps.switchTo(index)) this.emit({ type: 'weaponSwitched', operative: this.curIndex(), index });
    }
    if (ps.unarmed) {
      // Mit leeren Händen zieht Schießen, Drohen oder Nachladen die zuletzt benutzte Waffe
      if ((player.firing || player.shout || player.reload) && ps.switchTo(ps.active)) this.emit({ type: 'weaponSwitched', operative: this.curIndex(), index: ps.active });
      ps.triggerHeld = !!player.firing;
      return null;
    }
    if (player.reload && !ps.weapon.melee && ps.startReload()) this.emit({ type: 'reload', done: false });
    const pulled = !!player.firing && !(ps.weapon.semi && ps.triggerHeld);
    ps.triggerHeld = !!player.firing;
    if (!pulled) return null;
    if (ps.ammo <= 0 && ps.reloading === 0) {
      // leer: automatisch nachladen, sonst Klicken
      if (ps.startReload()) this.emit({ type: 'reload', done: false });
      else if (ps.cooldown === 0) {
        ps.cooldown = ps.weapon.interval;
        this.emit({ type: 'dryFire' });
      }
      return null;
    }
    if (!ps.tryFire()) {
      // zu früh abgedrückt: Halbautomatik schießt, sobald sie bereit ist
      if (ps.cooldown > 0) ps.triggerHeld = false;
      return null;
    }

    const w = ps.weapon;
    const eye = player.eyePos ?? vec3(player.pos.x, player.pos.y + (player.stance === 'crouch' ? 0.45 : 0.62), player.pos.z);
    if (w.melee) return this.strike(eye, player, w, noises);
    const aim = ps.aiming ? (w.aimFactor ?? DEFAULT_AIM_FACTOR) : 1;
    const spread = w.spread * aim * (ps.flashed > 0 ? 8 : 1) * (player.moving ? 2 : 1);
    const shots = (w.pellets ?? 1) * (w.mutation?.kind === 'multishot' ? w.mutation.shots : 1);
    let landed = false;
    for (let i = 0; i < shots; i++) {
      // Mutation „Prisma“: die Zusatzkugeln fächern leicht auf, die erste bleibt genau
      const fan = w.mutation?.kind === 'multishot' && i >= (w.pellets ?? 1) ? Math.max(spread, 0.03) : spread;
      if (this.fireRay(eye, spreadDir(player.lookDir, fan, this.rng), w)) landed = true;
    }
    if (landed && w.mutation?.kind === 'refund') ps.ammo = Math.min(w.magazine, ps.ammo + w.mutation.rounds);
    noises.push({ pos: { ...player.pos }, radius: w.noiseRadius, source: 'gunshot' });
    return { ...player.pos };
  }

  /** Messerstich: trifft den Nächsten in Armlänge (oder alle im Bogen). Leise, aber Umstehende hören den Aufprall. */
  private strike(eye: Vec3, player: PlayerFrameInput, w: WeaponConfig, noises: NoiseEvent[]): Vec3 | null {
    const m = w.mutation;
    const reached = resolveMelee(eye, player.lookDir, this.shotTargets(), this.lineOfSight, w.range, w.melee!.arc);
    const targets = w.melee!.sweep ? reached : reached.slice(0, 1);
    let hit: ReturnType<HeistSession['hitTarget']> | null = null;
    for (const t of targets) {
      // „Klingensturm“ geht durch Schilde: der Treffer zählt wie von hinten
      const from = m?.kind === 'pierce' && t.kind === 'police' ? vec3(2 * t.pos.x - eye.x, eye.y, 2 * t.pos.z - eye.z) : eye;
      const r = this.hitTarget(t, w.damage, from);
      hit ??= r;
      if (m?.kind === 'leech' && t.kind !== 'civilian') this.player.heal(m.health);
      if (m?.kind === 'chain' && t.kind !== 'civilian') this.chain(t, eye, w.damage, m);
    }
    const to = targets[0] ? targetCenter(targets[0]) : add(eye, scale(player.lookDir, w.range));
    this.emit({ type: 'melee', operative: this.curIndex(), weapon: w.id, from: eye, to, hit, targetId: targets[0]?.id });
    noises.push({ pos: { ...player.pos }, radius: w.noiseRadius, source: targets.length ? 'scuffle' : 'footstep' });
    return targets.length ? { ...player.pos } : null;
  }

  private curIndex(): number {
    return this.cur?.index ?? 0;
  }

  /** Eine Kugel samt Mutation. Liefert true, wenn ein Gegner getroffen wurde. */
  private fireRay(eye: Vec3, wanted: Vec3, w: WeaponConfig): boolean {
    const m = w.mutation;
    const all = this.shotTargets();
    const enemies = all.filter((t) => t.kind !== 'civilian');
    const dir = m?.kind === 'homing' ? homeIn(eye, wanted, enemies, this.lineOfSight, w.range, m.cone) : wanted;
    const shotInfo = { type: 'shot' as const, by: 'player', from: eye, operative: this.curIndex(), weapon: w.id, mutation: m?.kind };
    if (m?.kind === 'pierce') {
      const res = resolvePierce(eye, dir, all, this.lineOfSight, w.range);
      let hit: ReturnType<HeistSession['hitTarget']> | null = null;
      for (const t of res.targets) {
        // Schilde halten nicht: der Treffer zählt wie von hinten
        const from = t.kind === 'police' ? vec3(2 * t.pos.x - eye.x, eye.y, 2 * t.pos.z - eye.z) : eye;
        const at = eye.y + dir.y * (rayCylinder(eye, dir, t) ?? 0);
        const r = this.hitTarget(t, w.damage, from, isHeadshot({ ...eye, y: at }, t));
        hit ??= r;
      }
      this.emit({ ...shotInfo, to: res.to, hit, targetId: res.targets[0]?.id });
      return res.targets.some((t) => t.kind !== 'civilian');
    }
    const res = resolveShot(eye, dir, all, this.lineOfSight, w.range);
    const t = res.target;
    const head = !!t && isHeadshot(res.to, t);
    const hit = t ? this.hitTarget(t, w.damage, eye, head) : null;
    this.emit({ ...shotInfo, to: res.to, hit, targetId: t?.id, head: head && hit !== 'shield' });
    if (m?.kind === 'explosive') this.explode(res.to, eye, m.radius, m.damage, t?.id);
    if (m?.kind === 'chain' && t && t.kind !== 'civilian') this.chain(t, eye, w.damage, m);
    return !!t && t.kind !== 'civilian';
  }

  /** Schaden an einem Ziel verbuchen. */
  private hitTarget(t: ShotTarget, damage: number, from: Vec3, head = false): 'police' | 'guard' | 'civilian' | 'shield' {
    if (t.kind === 'police') {
      const r = this.police.damageUnit(t.id, head ? damage * HEAD_DAMAGE : damage, from, head);
      if (r === 'down') {
        this.kills++;
        this.emit({ type: 'unitDown', id: t.id });
      }
      return r === 'blocked' ? 'shield' : 'police';
    }
    if (t.kind === 'guard') {
      this.guards.find((g) => g.id === t.id)?.kill();
      this.kills++;
      this.emit({ type: 'guardKilled', id: t.id });
      this.addLog(`${t.id} ausgeschaltet.`);
      return 'guard';
    }
    this.civilians.find((c) => c.id === t.id)?.kill();
    this.civiliansKilled++;
    this.emit({ type: 'civilianKilled', id: t.id });
    this.addLog(`${t.id} getötet – die Polizei verhandelt nicht mehr!`);
    return 'civilian';
  }

  /** Explosion am Einschlag: Schaden fällt zum Rand auf ein Drittel, Wände schützen, Zivilisten auch in Gefahr. */
  private explode(at: Vec3, shooter: Vec3, radius: number, damage: number, direct?: string): void {
    // etwas vor die Wand ziehen, sonst verdeckt sie alles
    const back = sub(shooter, at);
    const len = Math.max(0.001, Math.hypot(back.x, back.y, back.z));
    const center = vec3(at.x + (back.x / len) * 0.15, at.y + (back.y / len) * 0.15, at.z + (back.z / len) * 0.15);
    this.emit({ type: 'explosion', at: center, radius });
    for (const t of this.shotTargets()) {
      if (t.id === direct) continue;
      const c = targetCenter(t);
      const d = distance(center, c);
      if (d > radius || !this.lineOfSight(center, c)) continue;
      // Zivilisten sterben nur nahe am Einschlag
      if (t.kind === 'civilian' && d > radius * 0.5) continue;
      this.hitTarget(t, Math.round(damage * (1 - (d / radius) * 0.67)), center);
    }
  }

  /** Blitz springt vom getroffenen Ziel zum jeweils nächsten Gegner (nie auf Zivilisten). */
  private chain(first: ShotTarget, shooter: Vec3, damage: number, m: Extract<MutationEffect, { kind: 'chain' }>): void {
    const done = new Set([first.id]);
    let from = targetCenter(first);
    let dmg = damage;
    for (let i = 0; i < m.jumps; i++) {
      dmg *= m.factor;
      const next = this.shotTargets()
        .filter((t) => t.kind !== 'civilian' && !done.has(t.id))
        .map((t) => ({ t, d: distance(from, targetCenter(t)) }))
        .filter((x) => x.d <= m.range && this.lineOfSight(from, targetCenter(x.t)))
        .sort((a, b) => a.d - b.d)[0];
      if (!next) return;
      const to = targetCenter(next.t);
      this.emit({ type: 'chainArc', from, to });
      this.hitTarget(next.t, Math.round(dmg), i === 0 ? shooter : from);
      done.add(next.t.id);
      from = to;
    }
  }

  private shotTargets(): ShotTarget[] {
    const out: ShotTarget[] = [];
    for (const u of this.police.units) if (u.alive) out.push({ id: u.id, kind: 'police', pos: u.pos, radius: 0.4, height: 1.85 });
    for (const g of this.guards) if (g.conscious) out.push({ id: g.id, kind: 'guard', pos: g.pos, radius: 0.4, height: 1.85 });
    for (const c of this.sparing ? [] : this.civilians) {
      if (!c.alive || c.gone) continue;
      // Geduckte/gefesselte Zivilisten sind kleiner
      const low = c.state === 'cowering' || c.state === 'tied';
      out.push({ id: c.id, kind: 'civilian', pos: c.pos, radius: 0.4, height: low ? 1.0 : 1.75 });
    }
    return out;
  }

  private onPoliceEvent(e: PoliceEvent): void {
    if (e.type === 'playerHit') {
      this.player.damage(Math.round(e.damage * DIFFICULTIES[this.difficulty].damageTaken));
      this.emit(e);
    } else if (e.type === 'flashbang') {
      if (e.strength > 0) this.player.flashed = Math.max(this.player.flashed, 1 + 3.5 * e.strength);
      this.emit(e);
    } else if (e.type === 'shot') {
      this.policeShotAt = { ...e.from };
      this.emit(e);
    } else if (e.type === 'policeStage') {
      this.emit(e);
      this.addLog(`Polizei: Stufe ${e.stage} – ${e.name}`);
      if (e.stage === 2 && this.police.assaultDelay > 0) {
        this.addLog(`Verhandlung: Zugriff um ${Math.round(this.police.assaultDelay)} s verschoben (Geiseln).`);
      }
    } else if (e.type === 'intel') {
      this.emit({ type: 'policeIntel' });
      this.addLog('Funk: Die Zentrale gibt deine Position durch – die Polizei rückt vor.');
    } else {
      this.emit(e);
    }
  }

  // ── Zivilisten & Geiseln ─────────────────────────────────────────────────

  private onCivilianEvent(e: CivilianEvent): void {
    this.emit(e);
    if (e.type === 'civilianAlarmRun') this.addLog(`${e.id} rennt zum Alarmknopf!`);
    if (e.type === 'civilianRestless') this.addLog(`${e.id} richtet sich auf. Zeig dich oder brüll noch mal, sonst läuft jemand weg.`);
    else if (e.type === 'silentAlarm') this.raiseAlarm(`${e.by} hat den stillen Alarm ausgelöst`);
  }

  private tieCivilian(id: string): void {
    const c = this.civilians.find((x) => x.id === id);
    if (!c?.canBeTied || this.zipties <= 0) return;
    c.tie();
    this.zipties--;
    this.hostagesTaken++;
    this.emit({ type: 'hostageTaken', id });
    this.addLog(`${id} gefesselt (Geisel).`);
  }

  private releaseHostage(id: string): void {
    const c = this.civilians.find((x) => x.id === id);
    if (c?.state !== 'tied') return;
    c.release();
    if (this.police.active) this.police.hostageReleased();
    this.emit({ type: 'hostageReleased', id });
    this.addLog(this.police.active ? `${id} freigelassen – Zeit gewonnen.` : `${id} freigelassen.`);
  }

  // ── Alarm ────────────────────────────────────────────────────────────────

  private onGuardEvent(e: GuardEvent): void {
    if (e.type === 'spotted') {
      this.timesSpotted++;
      this.emit({ type: 'spotted', by: e.guardId });
      this.addLog(`${e.guardId} hat dich entdeckt!`);
    } else if (e.type === 'bodyFound') {
      this.emit({ type: 'bodyFound', by: e.guardId });
      this.addLog(`${e.guardId} hat einen Bewusstlosen gefunden!`);
    } else if (e.type === 'challenged') {
      this.emit({ type: 'challenged', by: e.guardId, guard: e.guardId });
      this.addLog(`${e.guardId}: „He, Sie da!“ Geh aus dem Blick, beim nächsten Mal gibt es Alarm.`);
    } else if (e.type === 'alarmRaised') {
      this.radioAlarm(`${e.guardId} hat Verstärkung gerufen`);
    }
  }

  private onCameraEvent(e: CameraEvent): void {
    if (e.type === 'spotted') {
      this.timesSpotted++;
      this.emit({ type: 'spotted', by: e.cameraId });
      this.addLog(`${e.cameraId} hat dich erfasst – Operator prüft…`);
    } else if (e.type === 'bodyFound') {
      this.emit({ type: 'bodyFound', by: e.cameraId });
      this.addLog(`${e.cameraId} zeigt einen Bewusstlosen – Operator prüft…`);
    } else if (e.type === 'operatorCheck') {
      const at = vec3(e.at.x, this.nav.groundY(e.at), e.at.z);
      const g = this.guards.filter((x) => x.conscious && x.state === 'patrol' && !this.distractions.has(x.id))
        .sort((a, b) => distanceXZ(a.pos, at) - distanceXZ(b.pos, at))[0];
      if (g) for (const ev of g.alert(at)) this.onGuardEvent(ev);
      this.emit({ type: 'challenged', by: e.cameraId, guard: g?.id ?? null });
      this.addLog(g ? `Operator ist unsicher: ${g.id} sieht bei ${e.cameraId} nach.` : `Operator behält ${e.cameraId} im Auge.`);
    } else if (e.type === 'alarmRaised') {
      this.radioAlarm(`Operator hat ${e.cameraId} gesehen`);
    }
  }

  private fail(reason: FailReason, text: string): void {
    this.status = 'failed';
    this.failReason = reason;
    this.addLog(text);
  }

  private raiseAlarm(reason: string): void {
    if (this.status !== 'stealth') return;
    if (this.mode === 'lautlos') {
      this.wasLoud = true;
      this.emit({ type: 'alarm', reason });
      this.fail('alarm', `Alarm: ${reason}. Im Modus „Lautlos“ ist der Einsatz damit vorbei.`);
      return;
    }
    this.status = 'loud';
    this.wasLoud = true;
    this.emit({ type: 'alarm', reason });
    this.addLog(`Alarm: ${reason}`);
    this.police.start(this.lastPlayerPos);
    this.lastKnownPlayerPos ??= { ...this.lastPlayerPos };
    this.searchTimer = 0;
  }

  /**
   * Suchtrupp im Alarm: alle paar Sekunden gibt die Zentrale die letzte bekannte Spielerposition durch –
   * patrouillierende Wachen laufen hin, alarmierte rücken vor (statt stehen zu bleiben).
   */
  private updateSearchParty(dt: number): void {
    if (this.status !== 'loud' || !this.lastKnownPlayerPos) return;
    this.searchTimer -= dt;
    if (this.searchTimer > 0) return;
    this.searchTimer = SEARCH_RADIO_INTERVAL;
    const at = this.lastKnownPlayerPos;
    const sent: string[] = [];
    for (const g of this.guards) {
      if (!g.conscious || this.distractions.has(g.id)) continue;
      const before = g.state;
      for (const e of g.alert(at)) this.onGuardEvent(e);
      if (before !== 'alarmed' && g.state === 'investigate') sent.push(g.id);
    }
    if (sent.length) this.emit({ type: 'searchParty', at: { ...at }, guards: sent });
  }

  private emit(e: HeistEvent): void {
    this.events.push(e);
  }

  private addLog(text: string): void {
    this.log.push({ t: this.elapsed, text });
  }
}
