import { DEMO, WEB } from './edition';
import { desktop } from './desktop';
import { attachDesktop } from './web/desktopPortal';
import { forgetMatch, rememberMatch } from './net/resume';
import { portal } from './web/portal';
import * as THREE from 'three';
import { forDifficulty } from './core/annex';
import { isDifficulty, type Difficulty } from './core/difficulty';
import { ALL_HEISTS, MISSIONS, unlockHint, applyDebrief, buildLoadout, crewFor, deserialize, heatArrivalPenalty, heistById, isLegacySave, isMissionUnlocked, serialize, type CampaignState, type Payout } from './core/campaign';
import { scaleLoot } from './core/economy';
import { hqPerks, mergePerks } from './core/headquarters';
import { HeistSession, type Debrief, type HeistEvent } from './core/heist';
import { buildOf } from './core/arsenal';
import { plainBuild, weaponById, type WeaponId } from './core/weapons';
import { Guide } from './core/guide';
import { gainXp, lentShare, xpLines, type LevelGain, type XpLine } from './core/level';
import { ACHIEVEMENT_XP, collectAchievements, type Achievement } from './core/achievements';
import { STORY, StoryRadio } from './core/story';
import { warmVoices } from './audio/calls';
import { bookSpecial, SPECIAL_LABEL, specialFor, type Special, type SpecialKind, type SpecialResult } from './core/specials';
import { hashSeed } from './core/math';
import { isHeistMode, TIME_LIMIT, type HeistMode } from './core/modes';
import { resolveVariants } from './core/variants';
import { applyLiving } from './core/living';
import type { MissionDefinition } from './core/mission';
import { getKoopPlayerName } from './render/models/operative';
import { padContext, startGamepad } from './input/gamepad';
import { whenPlaying } from './input/keys';
import { releasePointer } from './input/pointer';
import { beginFirstRun, endFirstRun, FIRST_MISSION, firstRunActive, firstRunCard } from './ui/firstRun';
import { parseTestWeaponsParam } from './render/models/weaponBuildLookup';
import { GREYBOX_MISSION } from './levels/greybox';
import { KONVOI_MISSION } from './levels/konvoi';
import { KRONBERG_MISSION } from './levels/kronberg';
import { SEKTOR4_MISSION } from './levels/sektor4';
import { VANDENBERG_MISSION } from './levels/vandenberg';
import { COLDVAULT_MISSION } from './levels/coldvault';
import { MIRAGE_MISSION } from './levels/mirage';
import { BELVEDERE_MISSION } from './levels/belvedere';
import { MUENZAMT_MISSION } from './levels/muenzamt';
import { RESERVE_MISSION } from './levels/reserve';
import { TANKSTELLE_MISSION } from './levels/tankstelle';
import { SUPERMARKT_MISSION } from './levels/supermarkt';
import { JUWELIER_MISSION } from './levels/juwelier';
import { PFANDHAUS_MISSION } from './levels/pfandhaus';
import { ELEKTROMARKT_MISSION } from './levels/elektromarkt';
import { POSTAMT_MISSION } from './levels/postamt';
import { STADTBANK_MISSION } from './levels/stadtbank';
import { DEPOT_MISSION } from './levels/depot';
import { HOTEL_MISSION } from './levels/hotel';
import { PROBELAUF_MISSION } from './levels/probelauf';
import { dailySeed, dateKey, isDateKey } from './core/daily';
import { loadSettings, sanitizeSettings, serializeSettings, SETTINGS_KEY, type Settings } from './core/settings';
import { Physics } from './render/physics';
import { GuidePath } from './render/guidePath';
import { Coach } from './ui/coach';
import { askForHelp, helpAsked } from './ui/helpAsk';
import { getUserSettings, onUserSettingsChange, updateUserSettings } from './ui/settings';
import { clickToPlay } from './ui/clickToPlay';
import { PlayerController } from './render/player';
import { pixelRatio } from './render/quality';
import { GreyboxScene } from './render/scene';
import { loader, nextPaint } from './ui/loader';
import { watchUiSounds } from './audio/uiSounds';
import { heistAudio } from './audio/sound';
import { showArmory } from './ui/armory';
import { gearOf } from './core/character';
import { runHq } from './hq';
import { MissionMenu } from './missionMenu';
import { TITLE_ENTERED_KEY } from './ui/session';
import { Hud } from './ui/hud';
import { operativeStart } from './core/operative';
import { isSwingVault, LEAF_CLEAR, withVaultLeaves } from './core/vaultLeaf';
import { liveLineOfSight } from './core/stealthbot';
import { KoopConnection, playerId } from './net/client';
import { PLAYER_NAME_KEY } from './ui/mainMenu';
import { adminPanelOpen, openAdminPanel } from './ui/adminPanel';
import { PlanStore } from './planStore';
import { PlanMarkers } from './render/planMarkers';
import { openPlanBoard, planBoardOpen } from './ui/planboard';
import { PlanHud } from './ui/planHud';
import { unreachable, watchKoopGate } from './ui/koopGate';
import { showKoopHq } from './koopHq';
import { contributionFrom, koopArrivalPenalty, koopLoadout, withBasics, koopSettlement } from './core/koopcampaign';
import { LockstepClient, type MatchConfig, type ServerMessage } from './net/lockstep';
import { getA55DecorColliders } from './render/models/missionDecorA55';

/** Laufende Koop-Partie (docs/koop_bauplan.md, K5). */
interface KoopMatch {
  conn: KoopConnection;
  config: MatchConfig;
  index: number;
  plans: PlanStore;
  lockstep: LockstepClient;
}

const SAVE_KEY = 'vaultprotocol.campaign';
/** Sicherung des Spielstands aus der Zeit vor dem neuen Geldsystem (wird nie überschrieben). */
const OLD_SAVE_KEY = 'vaultprotocol.campaign.alt';
/** Laufende Mission im Tab: „Mission neu starten“ (Seiten-Neuladen) springt direkt wieder hinein. */
const ACTIVE_MISSION_KEY = 'vaultprotocol.activeMission';
/** Tages-Variante: Datum („JJJJ-MM-TT“), an dem der laufende Einsatz als Tages-Variante gestartet wurde. */
const DAILY_KEY = 'vaultprotocol.daily';
/** Start aus dem Schnellstart (Modus, Leihausrüstung) für den laufenden Einsatz. */
const QUICK_KEY = 'vaultprotocol.quickStart';
/** Spielbare Missionsdefinitionen nach Kampagnen-ID. */
const MISSION_DEFS: Record<string, MissionDefinition> = Object.fromEntries(Object.entries(DEMO ? {
  // Die übrigen Karten fallen beim Bauen der Demo ganz heraus (dieselbe Auswahl wie `DEMO_HEISTS`)
  [GREYBOX_MISSION.id]: GREYBOX_MISSION,
  [PROBELAUF_MISSION.id]: PROBELAUF_MISSION,
  [TANKSTELLE_MISSION.id]: TANKSTELLE_MISSION,
  [JUWELIER_MISSION.id]: JUWELIER_MISSION,
} : {
  [GREYBOX_MISSION.id]: GREYBOX_MISSION,
  [KONVOI_MISSION.id]: KONVOI_MISSION,
  [KRONBERG_MISSION.id]: KRONBERG_MISSION,
  [SEKTOR4_MISSION.id]: SEKTOR4_MISSION,
  [VANDENBERG_MISSION.id]: VANDENBERG_MISSION,
  [COLDVAULT_MISSION.id]: COLDVAULT_MISSION,
  [MIRAGE_MISSION.id]: MIRAGE_MISSION,
  [BELVEDERE_MISSION.id]: BELVEDERE_MISSION,
  [MUENZAMT_MISSION.id]: MUENZAMT_MISSION,
  [RESERVE_MISSION.id]: RESERVE_MISSION,
  [PROBELAUF_MISSION.id]: PROBELAUF_MISSION,
  [TANKSTELLE_MISSION.id]: TANKSTELLE_MISSION,
  [SUPERMARKT_MISSION.id]: SUPERMARKT_MISSION,
  [JUWELIER_MISSION.id]: JUWELIER_MISSION,
  [PFANDHAUS_MISSION.id]: PFANDHAUS_MISSION,
  [ELEKTROMARKT_MISSION.id]: ELEKTROMARKT_MISSION,
  [POSTAMT_MISSION.id]: POSTAMT_MISSION,
  [STADTBANK_MISSION.id]: STADTBANK_MISSION,
  [DEPOT_MISSION.id]: DEPOT_MISSION,
  [HOTEL_MISSION.id]: HOTEL_MISSION,
}).map(([id, m]) => [id, scaleLoot(m)])); // Beutewerte des Geldsystems gelten überall (Anzeige, Koop, Abrechnung)

/**
 * Ablauf: Hauptquartier → Einsatz → Abrechnung → (Seite neu laden) → Hauptquartier.
 * Ein frischer Seitenaufbau pro Einsatz hält Szene, Physik und Session sauber getrennt.
 */
function boot(): void {
  if (desktop) attachDesktop(desktop, koopNotice);
  backupLegacySave();
  watchUiSounds();
  const params = new URLSearchParams(location.search);
  const testMode = params.has('test');
  const active = sessionStorage.getItem(ACTIVE_MISSION_KEY);
  if (WEB) {
    portal.onMute = (off) => heistAudio.hush(off);
    heistAudio.hush(portal.muted);
  }
  if (params.has('koop') && !WEB) {
    void startKoop().catch(fail);
  } else if (testMode && !params.has('hq')) {
    // ?test&mission=m02-konvoi startet eine andere Mission direkt
    const wanted = params.get('mission');
    void start(wanted && MISSION_DEFS[wanted] ? wanted : GREYBOX_MISSION.id, true).catch(fail);
  } else if (!testMode && !active && beginFirstRun()) {
    sessionStorage.setItem(ACTIVE_MISSION_KEY, FIRST_MISSION);
    void start(FIRST_MISSION, false).catch(fail);
  } else if (active && MISSION_DEFS[active]) {
    void start(active, false).catch(fail);
  } else {
    // Hauptmenü im eigenen Hauptquartier; ein Einsatz startet über Neuladen (frische Szene)
    const campaign = deserialize(localStorage.getItem(SAVE_KEY));
    void runHq({
      campaign, missions: MISSION_DEFS, test: testMode, armory: showArmory,
      save: () => localStorage.setItem(SAVE_KEY, serialize(campaign)),
      onStart: (missionId, daily, quick) => {
        if (!MISSION_DEFS[missionId]) return;
        sessionStorage.setItem(ACTIVE_MISSION_KEY, missionId);
        sessionStorage.setItem(TITLE_ENTERED_KEY, '1');
        if (daily) sessionStorage.setItem(DAILY_KEY, dateKey(new Date()));
        else sessionStorage.removeItem(DAILY_KEY);
        if (quick) sessionStorage.setItem(QUICK_KEY, JSON.stringify(quick));
        else sessionStorage.removeItem(QUICK_KEY);
        void loader.leave(MISSION_DEFS[missionId].name, () => location.reload());
      },
    }).catch(fail);
  }
}

/** Alter Spielstand: einmalig sichern, danach beginnt die Kampagne neu. */
function backupLegacySave(): void {
  const json = localStorage.getItem(SAVE_KEY);
  if (!json || !isLegacySave(json)) return;
  if (!localStorage.getItem(OLD_SAVE_KEY)) localStorage.setItem(OLD_SAVE_KEY, json);
  localStorage.removeItem(SAVE_KEY);
}

function fail(err: unknown): void {
  console.error(err);
  document.getElementById('loader')?.classList.add('gone');
  document.body.insertAdjacentHTML('beforeend', `<pre style="position:relative;z-index:1100;color:#ff7a66;padding:20px">${String(err)}</pre>`);
}

interface QuickStart {
  mode?: string;
  lent?: boolean;
  /** Im Schnellstart gewählte Waffen. */
  guns?: WeaponId[];
  /** Überfall des Tages oder der Woche: alles Übrige ergibt sich daraus. */
  special?: { kind: SpecialKind; key: string };
}

function readQuickStart(): QuickStart | null {
  try {
    return JSON.parse(sessionStorage.getItem(QUICK_KEY) ?? 'null') as QuickStart | null;
  } catch {
    return null;
  }
}

/** Koop: verbinden → Lobby → Partie (Mission, Seed, Plätze kommen vom Server). */
async function startKoop(): Promise<void> {
  const conn = new KoopConnection(KoopConnection.defaultUrl());
  watchKoopGate(conn);
  try {
    await conn.opened();
  } catch (e) {
    if (!KoopConnection.remote) throw e;
    return unreachable();
  }
  // Mit Kennung melden: Läuft der eigene Einsatz noch, geht es ohne Umweg über die Lobby zurück auf den alten Platz
  conn.send({ t: 'hello', name: localStorage.getItem(PLAYER_NAME_KEY)?.trim() ?? '', playerId: playerId() });
  // Vor dem Laden der Szene anmelden: Start und Verlauf können sofort kommen. Ab dann schreibt der Lockstep alles mit,
  // auch wenn auf schnelleren Rechnern der Einsatz schon läuft, während hier noch geladen wird.
  const match = conn.nextMatch((m) => {
    const lockstep = new LockstepClient(m.index, m.config);
    conn.on((x) => lockstep.receive(x));
    conn.resumeFrom = () => lockstep.tick;
    return { config: m.config, index: m.index, lockstep };
  });
  // Eigene Ausrüstung aus dem Spielstand in die Crew einbringen (Koop-Kampagne, C61) – mit Passwort erst nach dem Einlass
  const sendLoadout = () => conn.send({ t: 'loadout', contribution: contributionFrom(deserialize(localStorage.getItem(SAVE_KEY))) });
  if (conn.lobbyIndex >= 0) sendLoadout();
  conn.on((m) => m.t === 'welcome' && sendLoadout());
  // „Server eröffnen“ im Hauptmenü: gleich nach dem Passwort fragen
  if (new URLSearchParams(location.search).get('mode') === 'server') {
    const offAsk = conn.on((m) => {
      if (m.t !== 'lobby' || !conn.admin) return;
      offAsk();
      if (!conn.admin.password) openAdminPanel(conn, null);
    });
  }
  const plans = new PlanStore(conn, 'm01-lindenhof');
  // Kurz abwarten, ob der Server einen noch laufenden Einsatz kennt: dann ohne Hauptquartier direkt hinein
  const early: ServerMessage[] = [];
  const offEarly = conn.on((m) => early.push(m));
  const running = await Promise.race([match, new Promise<null>((r) => setTimeout(() => r(null), KoopConnection.remote ? 1200 : 350))]);
  const close = running ? null : await showKoopHq(conn, MISSION_DEFS, SAVE_KEY, plans, early);
  offEarly();
  const { config, index, lockstep } = await match;
  close?.();
  if (!MISSION_DEFS[config.missionId]) throw new Error(`Unbekannte Mission ${config.missionId}`);
  await start(config.missionId, false, { conn, config, index, plans, lockstep });
}

async function start(missionId: string, testMode: boolean, koop?: KoopMatch): Promise<void> {
  const first = !testMode && !koop && missionId === FIRST_MISSION && firstRunActive();
  if (!first && !testMode) endFirstRun();
  loader.begin(MISSION_DEFS[missionId].name);
  await loader.fonts(); // Schilder im Spiel benutzen dieselbe Schrift
  loader.progress(0.08);
  await nextPaint();
  // Variation: im Spiel pro Einsatz neu. ?seed=… erzwingt einen Seed (auch im ?test-Modus).
  const seedParam = new URLSearchParams(location.search).get('seed');
  // ?difficulty=hard|pro im Testmodus
  const difficultyParam = new URLSearchParams(location.search).get('difficulty');
  // Tages-Variante: aus dem Hauptmenü (sessionStorage) oder im Testmodus per ?daily
  const dailyDate = testMode
    ? (new URLSearchParams(location.search).has('daily') ? dateKey(new Date()) : undefined)
    : (sessionStorage.getItem(DAILY_KEY) ?? undefined);
  const quick = koop || testMode ? null : readQuickStart();
  const wish = quick?.special;
  const found = wish && (wish.kind === 'tag' || wish.kind === 'woche') && isDateKey(wish.key) ? specialFor(wish.kind, wish.key) : null;
  const special: Special | null = found?.missionId === missionId ? found : null;
  const wantedMode = koop ? koop.config.mode : testMode ? new URLSearchParams(location.search).get('mode') : (special?.mode ?? quick?.mode);
  const mode: HeistMode = isHeistMode(wantedMode) ? wantedMode : 'klassisch';
  const modeOptions = { handSlot: true, sparing: WEB, contracts: true, mode, timeLimit: TIME_LIMIT[heistById(missionId)?.cls ?? 'mittel'] };
  /** Leihausrüstung: noch nicht freigeschaltet, der Einsatz zählt nicht. */
  const lent = !!quick?.lent || !!special;
  const seed = koop ? koop.config.seed
    : special ? special.seed
    : seedParam !== null ? Number(seedParam) >>> 0
    : dailyDate ? dailySeed(dailyDate, missionId)
    : testMode ? hashSeed(missionId) : (Math.random() * 2 ** 32) >>> 0;
  // ?test ohne ?seed/?daily: festes Grundlayout (Browser-Skripte verlassen sich auf die Standard-Fundorte)
  const savedDifficulty = (): string => deserialize(localStorage.getItem(SAVE_KEY)).difficulty;
  const wantedDifficulty = koop ? (koop.config.difficulty ?? null) : testMode ? difficultyParam : (special?.difficulty ?? savedDifficulty());
  const difficulty: Difficulty = isDifficulty(wantedDifficulty) ? wantedDifficulty : 'normal';
  const definition = forDifficulty(MISSION_DEFS[missionId], difficulty);
  // Der geführte erste Überfall läuft immer gleich ab
  const plain = first || (testMode && seedParam === null && !dailyDate);
  const mission = withVaultLeaves(plain ? definition : applyLiving(resolveVariants(definition, seed), seed));
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  // Geglättet wird in der Nachbearbeitung (BloomPipeline): Auf der Leinwand selbst kostet es nur Leistung
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  // Die Prüfung jedes Shaders hält das Bild an; sie hilft nur beim Entwickeln
  renderer.debug.checkShaderErrors = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 200);
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const physics = await Physics.create();
  // Erscheinende Blöcke (z. B. gestoppte Konvoi-Fahrzeuge) kommen erst über frame.spawned in die Physik
  physics.setStoreys(mission);
  for (const b of mission.blocks) if (!b.spawnOn) physics.addBlock(b);
  for (const b of getA55DecorColliders(mission.id)) physics.addBlock(b); // Möbel sind fest, aber durchsichtig für Wachen

  loader.progress(0.18);
  await nextPaint();
  const world = new GreyboxScene(mission);
  world.physics = physics;
  loader.progress(0.42);
  await nextPaint();
  const player = new PlayerController(physics, koop ? operativeStart(mission.playerStart, koop.index) : mission.playerStart, camera, canvas);
  // Einstellungen anwenden; das Menü (UI) schickt Änderungen als Event 'vault:settings' (detail: Settings)
  let settings = loadSettings(localStorage.getItem(SETTINGS_KEY));
  const applySettings = (next: Settings): void => {
    settings = sanitizeSettings(next);
    player.sensitivity = settings.mouseSensitivity;
    player.invertY = settings.invertY;
    player.shake = settings.shake;
    world.recoilScale = 0.3 + 0.7 * settings.shake;
    padContext.sensitivity = settings.padSensitivity / settings.mouseSensitivity;
    player.baseFov = settings.fov;
    camera.fov = settings.fov;
    camera.updateProjectionMatrix();
  };
  applySettings(settings);
  window.addEventListener('vault:settings', (e) => {
    applySettings((e as CustomEvent<Settings>).detail);
    localStorage.setItem(SETTINGS_KEY, serializeSettings(settings));
  });
  startGamepad();
  whenPlaying(() => player.locked);
  /** Steht man gerade vor etwas Benutzbarem (für den Controller: X benutzt, sonst lädt es nach)? */
  let usable = false;
  padContext.canUse = () => usable;
  player.yaw = Math.PI; // Blick nach Norden auf den Hinterausgang
  player.forceActive = testMode;

  // Kampagne: Ausrüstung und Fahndungsdruck aus dem Speicherstand. Im ?test-Modus volle Testausrüstung
  // aus der Missionsdefinition und kein Speichern (Browser-Automation soll den Spielstand nicht verändern).
  const campaign = deserialize(localStorage.getItem(SAVE_KEY));
  const own = buildLoadout(campaign, mission.id);
  const picked = quick?.guns?.filter((g) => weaponById(g));
  if (picked?.length) own.weapons = picked.map((g) => (campaign.arsenal.weapons[g] ? buildOf(campaign.arsenal, g) : plainBuild(g)));
  const loadout = withBasics(lent
    ? { ...own, items: [...new Set([...own.items, ...(mission.loadout ?? []), ...(heistById(mission.id)?.requiresItems ?? []), 'jammer'])] }
    : { ...own, items: heistById(mission.id)?.cls === 'schnell' ? [...new Set([...own.items, 'jammer'])] : own.items });
  // Koop: alle Rechner müssen exakt gleich rechnen → Sichtlinien aus den Missionsblöcken statt aus der Physik
  // Koop-Ausrüstung: alle Beiträge zusammen (fehlen sie, die Test-Ausrüstung der Mission)
  const crewGear = koop && koop.config.contributions?.length ? koopLoadout(koop.config.contributions, mission.id) : null;
  // Für alle gleich: weder eigene Waffen noch Vorteile aus Kleidung, Hauptquartier oder Fahndungsdruck
  if (special) Object.assign(loadout, { items: [...new Set([...(mission.loadout ?? []), ...(heistById(mission.id)?.requiresItems ?? []), 'jammer', 'zipties'])], zipties: 4, weapons: special.guns.map(plainBuild) });
  const testBuilds = testMode ? parseTestWeaponsParam() : null;
  const session: HeistSession = koop
    ? new HeistSession(mission, liveLineOfSight(mission.blocks, () => session), undefined, {
      seed, ...modeOptions, players: koop.config.players, crew: koop.config.crew,
      difficulty: isDifficulty(koop.config.difficulty ?? null) ? (koop.config.difficulty as 'normal') : 'normal',
      ...(crewGear ? { loadout: crewGear.items, zipties: crewGear.zipties, weapons: koop.config.contributions?.map((c) => c.weapons ?? []), gear: koop.config.contributions?.map((c) => gearOf(c.fit)), perks: mergePerks((koop.config.contributions ?? []).map((c) => c.perks)), policeArrivalPenalty: koopArrivalPenalty(koop.config.contributions) } : {}),
    })
    : new HeistSession(
    mission,
    (a, b) => physics.lineOfSight(a, b),
    undefined,
    testMode
      ? { seed, ...modeOptions, difficulty: isDifficulty(difficultyParam) ? difficultyParam : 'normal', crew: new URLSearchParams(location.search).has('crew') ? 'Mara' : undefined, weapons: testBuilds ? [testBuilds] : undefined }
      : special
      ? { seed, ...modeOptions, loadout: loadout.items, zipties: loadout.zipties, weapons: [loadout.weapons ?? []], difficulty: special.difficulty, crew: crewFor(mission.id) ?? undefined }
      : { seed, ...modeOptions, loadout: loadout.items, zipties: loadout.zipties, weapons: [loadout.weapons ?? []], gear: [gearOf(campaign.character.fit)], perks: hqPerks(campaign.hq), policeArrivalPenalty: heatArrivalPenalty(campaign), difficulty: campaign.difficulty, crew: crewFor(mission.id, campaign) ?? undefined },
  );
  if (koop) session.viewIndex = koop.index;
  const lockstep = koop?.lockstep ?? null;
  if (koop && lockstep) {
    koop.conn.onTrouble = (state) => koopNotice(state === 'lost' ? 'Verbindung weg. Neuer Versuch läuft …' : 'Wieder verbunden.', state === 'lost');
    koop.conn.on((m) => {
      if (m.t === 'returned' && m.index !== koop.index) koopNotice(`${getKoopPlayerName(m.index)} ist wieder dabei.`);
      if (m.t === 'desync') koopNotice(`Desync bei Tick ${m.tick} – die Rechner laufen auseinander. Bitte neu starten.`);
      if (m.t === 'left' && (m.index >= 0 || !ended())) koopNotice(m.index < 0 ? 'Verbindung verloren. Du spielst allein weiter.' : `${getKoopPlayerName(m.index)} hat die Partie verlassen.`);
    });
  }
  let payout: Payout | null = null;
  let gain: LevelGain | null = null;
  let koopSettled = false;
  let fresh: Achievement[] = [];
  let specialResult: SpecialResult | null = null;
  /** Punkte, Stufen und Erfolge buchen (für jede Art Einsatz gleich). */
  const reward = (state: CampaignState, result: Debrief, extra: XpLine[] = []): void => {
    const facts = { s: state, d: result, players: session.operatives.length, contracts: session.contracts?.done ?? 0 };
    fresh = collectAchievements(facts);
    const lines = [...xpLines(result, facts.contracts), ...extra];
    if (fresh.length) lines.push({ label: fresh.length === 1 ? 'Erfolg' : `${fresh.length} Erfolge`, xp: fresh.length * ACHIEVEMENT_XP });
    gain = gainXp(state, lines);
    // Erfolge, die erst die neue Stufe auslöst
    const late = collectAchievements({ s: state });
    state.xp += late.length * ACHIEVEMENT_XP;
    fresh.push(...late);
    desktop?.achieve(state.achievements);
    setTimeout(() => portal.keep()); // sobald der Aufrufer gespeichert hat
  };
  /** Spielstand, den das Debriefing anzeigt (im Koop der frisch gebuchte). */
  let shownCampaign = campaign;
  /** Einsatz-Ende genau einmal in der Kampagne verbuchen. */
  const settle = (): void => {
    if (payout || gain || koopSettled || !ended()) return;
    if (koop) {
      // Koop: jeder bucht seinen Anteil in den eigenen Spielstand; der Host gibt den Server für die nächste Runde frei
      koopSettled = true;
      if (koop.conn.isHost) koop.conn.send({ t: 'end' });
      // Mit Admin-Eingriffen zählt der Einsatz nicht: weder Geld noch Verbrauch, Rekorde oder Fahndungsdruck
      if (session.adminUsed) koopNotice('Der Admin hat eingegriffen – dieser Einsatz zählt nicht für deinen Spielstand.');
      if (session.adminUsed || mission.tutorial || !koop.config.contributions?.length) return;
      const me = session.operatives[koop.index];
      const { debrief, usage } = koopSettlement(
        session.debrief(),
        { contributions: koop.config.contributions, ziptiesUsed: session.ziptiesUsed(), thermiteUsed: session.thermiteUsed, empUsed: session.empUsed },
        koop.index,
        session.status === 'escaped' && !!me && !me.alive,
      );
      const mine = deserialize(localStorage.getItem(SAVE_KEY));
      payout = applyDebrief(mine, debrief, { ...usage, mode, playedOn: dateKey(new Date()) });
      reward(mine, debrief);
      localStorage.setItem(SAVE_KEY, serialize(mine));
      // Debriefing im HUD liest Kampagne/Auszahlung über __vault
      shownCampaign = mine;
      return;
    }
    if (mission.tutorial) return; // Übung: keine Buchung in der Kampagne
    const result = session.debrief();
    if (lent) {
      // Leihausrüstung: kleiner Anteil, keine Rekorde, kein Fahndungsdruck
      const extra: XpLine[] = [];
      if (special) {
        specialResult = bookSpecial(campaign.specials, special, result);
        campaign.balance += specialResult.cash;
        if (specialResult.xp) extra.push({ label: SPECIAL_LABEL[special.kind], xp: specialResult.xp });
      }
      campaign.balance += lentShare(result.loot);
      reward(campaign, result, extra);
      if (!testMode) localStorage.setItem(SAVE_KEY, serialize(campaign));
      return;
    }
    payout = applyDebrief(campaign, result, { ziptiesUsed: session.ziptiesUsed(), empUsed: session.empUsed, thermiteUsed: session.thermiteUsed, dailyDate, mode, playedOn: dateKey(new Date()) });
    reward(campaign, result);
    if (!testMode) localStorage.setItem(SAVE_KEY, serialize(campaign));
  };
  const ended = (): boolean => session.status === 'escaped' || session.status === 'failed';
  if (koop) {
    // Für „Zurück ins Spiel“ nach einem Absturz. Als Gastgeber nur, solange derselbe Server noch läuft
    const run = koop.index === 0 ? desktop?.run : '';
    if (run !== undefined) {
      const note = () => (ended() ? forgetMatch(localStorage) : rememberMatch(localStorage, location.search, missionId, Date.now(), run));
      note();
      const beat = setInterval(() => {
        note();
        if (ended()) clearInterval(beat);
      }, 5000);
    }
  }

  world.bindSession(session, camera);
  world.onFoley = (k, id) => heistAudio.weaponFoley(k, id);
  const hud = new Hud(document.getElementById('hud')!, () => player.requestLock());
  // Geschichte: nur in der Kampagne und nur, solange der Einsatz noch nicht geschafft ist
  const tale = STORY[mission.id];
  if (tale && !lent && (testMode ? new URLSearchParams(location.search).has('story') : !campaign.missions[mission.id]?.completed)) {
    hud.story = { radio: new StoryRadio(tale), outro: tale.outro };
    warmVoices();
  }
  /** Zwischen zwei Einsätzen darf CrazyGames Werbung zeigen, sonst nirgends. */
  const between = (): Promise<void> => (WEB && ended() ? portal.ad() : Promise.resolve());
  const leave = () => {
    endFirstRun();
    sessionStorage.removeItem(ACTIVE_MISSION_KEY);
    sessionStorage.removeItem(DAILY_KEY);
    sessionStorage.removeItem(QUICK_KEY);
    void between().then(() => loader.leave('Vault\nProtocol', () => {
      if (koop) location.href = location.pathname;
      else location.reload();
    }));
  };
  hud.setOnReturnToHideout(leave);
  if (!koop) {
    // Nächster Vorschlag: Karriere → nächste freie Mission, Schnellstart → nächste Karte derselben Art
    const all = ALL_HEISTS.filter((m) => MISSION_DEFS[m.id] && m.id !== mission.id);
    const cls = heistById(mission.id)?.cls;
    const at = ALL_HEISTS.findIndex((m) => m.id === mission.id);
    const following = [...all.filter((m) => ALL_HEISTS.indexOf(m) > at), ...all.filter((m) => ALL_HEISTS.indexOf(m) < at)];
    const open = (m: { id: string }): boolean => isMissionUnlocked(campaign, m.id) && !campaign.missions[m.id]?.completed;
    hud.nextMission = () => {
      if (special) return null;
      const story = MISSIONS.find((m) => MISSION_DEFS[m.id] && !campaign.missions[m.id]?.completed);
      // Fehlt für die nächste Mission nur Werkzeug, geht es erst ins Hauptquartier zum Einkaufen
      if (!quick && story && mission.id.startsWith('m') && !open(story)) return { name: story.name, hint: unlockHint(campaign, story.id) ?? '' };
      const next = quick ? following.find((m) => m.cls === cls) : mission.id.startsWith('m') && story ? story : following.find(open);
      return next ? { name: next.name, start: () => {
      sessionStorage.setItem(ACTIVE_MISSION_KEY, next.id);
      sessionStorage.removeItem(DAILY_KEY);
      if (quick) sessionStorage.setItem(QUICK_KEY, JSON.stringify({ mode, lent: !isMissionUnlocked(campaign, next.id), guns: quick.guns }));
      void between().then(() => loader.leave(next.name, () => location.reload()));
      } } : null;
    };
  }
  clickToPlay(player);
  if (!testMode && !koop && !first && !helpAsked()) void askForHelp().then(() => player.requestLock());
  player.weaponCount = session.operatives[session.viewIndex].state.weapons.length;
  hud.gadget = () => player.gadget;
  world.gadget = () => player.gadget;
  const openAdmin = () => koop && openAdminPanel(koop.conn, session, () => player.requestLock());
  // Planungstafel im Einsatz: Karte mit N, Schilder am echten Ort, ändern über das Menü
  const plans = koop?.plans ?? new PlanStore(null, mission.id);
  const planRoutes = koop ? mergePerks((koop.config.contributions ?? []).map((c) => c.perks)).planRoutes : hqPerks(campaign.hq).planRoutes;
  const planHud = new PlanHud(plans, mission, { guards: planRoutes, cameras: true, targets: true });
  const planMarkers = new PlanMarkers();
  world.scene.add(planMarkers.group);
  const syncMarkers = () => planMarkers.set(plans.board.mission === mission.id ? plans.plan.marks : []);
  plans.on(syncMarkers);
  syncMarkers();
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyN' && !e.repeat && player.locked && !ended() && !(e.target instanceof HTMLInputElement)) planHud.toggle();
  });
  const missionMenu = new MissionMenu({
    plan: () => openPlanBoard({ store: plans, missions: { ...MISSION_DEFS, [mission.id]: mission }, choices: [], routes: planRoutes, onClose: () => undefined }),
    mission, koop: !!koop, leave, campaign: koop ? deserialize(localStorage.getItem(SAVE_KEY)) : campaign,
    resume: () => player.requestLock(),
    admin: () => (koop?.conn.admin ? () => void openAdmin() : null),
    blocked: () => adminPanelOpen() || planBoardOpen(),
  });
  /** Start und Pause: eigenes Menü statt der alten Briefing-Karte. */
  const showMenu = (visible: boolean) => {
    hud.showStart(false);
    missionMenu.setVisible(visible);
    world.setMenuOpen(visible);
  };
  if (first) {
    // Kein Menü beim allerersten Mal: ein Klick, und es geht los
    missionMenu.markStarted();
    hud.showStart(false);
    world.setMenuOpen(true);
    firstRunCard(mission.name, () => {
      heistAudio.unlock();
      player.requestLock();
    }, leave);
  } else showMenu(!player.forceActive);
  canvas.addEventListener('click', () => {
    // pointerLocked statt locked: im ?test-Modus ist locked durch forceActive immer true
    if (!player.pointerLocked && !ended()) player.requestLock();
  });
  if (koop) {
    // P: Admin-Menü (nur auf dem PC des Gastgebers, das prüft der Server)
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyP' || e.repeat || adminPanelOpen() || !koop.conn.admin || ended()) return;
      if (e.target instanceof HTMLInputElement) return;
      releasePointer();
      openAdmin();
    });
  } else {
    // P: Pause. Esc geht auch, beendet auf Spieleseiten aber zugleich das Vollbild
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyP' && !e.repeat && player.locked && !ended() && !(e.target instanceof HTMLInputElement)) player.pause();
    });
  }
  document.addEventListener('pointerlockchange', () => showMenu(!player.locked && !ended()));
  // Pointer-Lock verweigert (Webview/Einbettung): Briefing trotzdem schließen, ohne Maussperre spielen
  player.onLockFallback = () => showMenu(false);

  const FIXED = 1 / 60;

  /** Ergebnis eines Logik-Schritts in Szene, Physik und HUD übernehmen. */
  /** Später freigeschaltete Interaktionen, deren Marker schon wieder eingeblendet wurde. */
  const revealedMarkers = new Set<string>();
  const clearing = new Map<string, number>();
  const applyFrame = (frame: ReturnType<HeistSession['update']>): void => {
    applyWorld(frame);
    usable = frame.focus.kind !== 'none' || !!session.minigame;
    syncGuide(frame.events);
    // Erst abrechnen: Vorschlag, Stufe und Erfolge in der Abrechnung brauchen den neuen Stand
    settle();
    hud.update(session, frame, player.stance());
  };
  const applyWorld = (frame: ReturnType<HeistSession['update']>): void => {
    world.onEvents(frame.events);
    for (const id of frame.spawned) {
      const b = mission.blocks.find((x) => x.id === id);
      // Aufgeschwenkte Tresortüren stellt `doorLeaves` samt Handrad als festen Körper hin
      if (b && b.spawnOn !== 'vault') physics.addBlock(b);
      if (b?.spawnOn === 'vault') world.addVaultLeaf(b);
    }
    for (const id of frame.opened) {
      world.removeBlock(id);
      // Durch eine Tresortür kommt man erst, wenn das schwere Blatt den Weg freigibt
      const b = mission.blocks.find((x) => x.id === id);
      if (b && isSwingVault(b)) clearing.set(id, session.elapsed + LEAF_CLEAR);
      else physics.removeBlock(id);
    }
    for (const [id, at] of clearing) {
      if (session.elapsed < at) continue;
      clearing.delete(id);
      physics.removeBlock(id);
    }
    for (const it of session.interactables) {
      if (!it.enabled) world.hideMarker(it.id);
      else if (it.appearsOn && !revealedMarkers.has(it.id)) {
        revealedMarkers.add(it.id);
        world.showMarker(it.id);
      }
    }
  };

  /** Ein fester Logik-Schritt (1/60 s). */
  const stepOnce = (): void => {
    player.zoom = session.player.weapon.zoom ?? 1.15;
    if (player.consumeInspect()) world.inspectWeapon();
    player.speedMultiplier = session.speedMultiplier();
    player.sprintAllowed = session.canSprint();
    player.canStand = session.cartOf(session.viewIndex) ? (x, z) => session.cartFollows(session.viewIndex, x, z) : null;
    world.doorLeaves.update(physics, player.feet(), (x, z) => player.nudge(x, z));
    player.update(FIXED);
    if (koop && lockstep) {
      // Eigene Eingabe verschicken, dann alle Ticks rechnen, für die alle Eingaben da sind (aufholen nach Rucklern)
      for (const m of lockstep.sendInput(player.frameInput())) koop.conn.send(m);
      // nach einer Pause (verdeckter Tab) schneller aufholen
      const burst = lockstep.stepsDue();
      for (let n = 0; n < burst && lockstep.canStep() && !ended(); n++) {
        const { frame, send } = lockstep.step(session);
        if (send) koop.conn.send(send);
        applyFrame(frame);
      }
    } else {
      applyFrame(session.update(FIXED, player.frameInput()));
    }
    physics.step();
  };

  // ── Wegweiser: Schritt zweimal je Sekunde neu bestimmen, Pfeile und Marke in jedem Bild ──
  const guide = mission.tutorial ? null : new Guide(session);
  if (guide) guide.leaves = () => world.doorLeaves.footprints();
  const guidePath = new GuidePath();
  world.scene.add(guidePath.mesh);
  const coach = new Coach();
  let guideOn = getUserSettings().help;
  onUserSettingsChange((v) => (guideOn = v.help));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyB' && !e.repeat && player.locked && !(e.target instanceof HTMLInputElement)) updateUserSettings((v) => ({ ...v, help: !v.help }));
  });
  let guideTicks = 0;
  const target = new THREE.Vector3();
  const syncGuide = (events: readonly HeistEvent[]): void => {
    const me = session.operatives[session.viewIndex];
    hud.tip = guideOn && !mission.tutorial ? coach.update(session, me.pos, events) : null;
    if (!guide || !guideOn) {
      hud.guideStep = null;
      guidePath.set([]);
    } else if (guideTicks > 0) guideTicks--;
    else {
      const step = guide.tick(me.pos);
      if (step !== undefined) {
        guideTicks = 30;
        hud.guideStep = step;
        guidePath.set(step?.path ?? []);
      }
    }
    // Gefahr: wie weit ist der auffälligste Beobachter?
    const near = Math.max(0, ...session.guards.filter((g) => g.conscious && g.state !== 'alarmed').map((g) => g.detection), ...session.cameras.map((c) => c.detection));
    hud.setDanger(session.status === 'stealth' ? near ** 1.5 : 0);
  };
  const drawGuide = (): void => {
    const p = player.feet();
    guidePath.update(p, performance.now() / 1000);
    const at = hud.guideStep?.at;
    const meters = at ? Math.hypot(at.x - p.x, at.z - p.z, at.y - p.y - 1) : 0;
    if (!at || !guideOn || ended() || meters < 1.8) return hud.setWaypoint(null);
    target.set(at.x, Math.max(at.y, p.y - 2) + 0.35, at.z).project(camera);
    const behind = target.z > 1;
    let [x, y] = behind ? [-target.x, 1] : [target.x, -target.y];
    const edge = behind || Math.abs(x) > 0.9 || Math.abs(y) > 0.8;
    if (edge) {
      // Hinter dem Spieler: unten entlang, aber oberhalb der Tipps
      if (behind) [x, y] = [Math.max(-0.9, Math.min(0.9, x)), 0.45];
      else {
        const k = Math.max(1, Math.abs(x) / 0.9, Math.abs(y) / 0.8);
        [x, y] = [x / k, y / k];
      }
    }
    hud.setWaypoint({ x: (x + 1) / 2, y: (y + 1) / 2, edge, angle: Math.atan2(x, -y), meters });
  };

  let lastDraw = performance.now();
  /** Kameraplatz vor dem letzten Logik-Schritt: dazwischen liegen auf schnellen Monitoren mehrere Bilder. */
  const before = camera.position.clone();
  const settled = new THREE.Vector3();
  /** `between` = Anteil des nächsten Logik-Schritts, der schon vergangen ist (1 = genau auf dem Schritt). */
  const draw = (between = 1): void => {
    settled.copy(camera.position);
    const turned = camera.rotation.clone();
    // Ab 1 m ist es ein Sprung an einen anderen Ort, kein Schritt
    if (between < 1 && before.distanceToSquared(settled) < 1) {
      camera.position.lerpVectors(before, settled, between);
      if (player.locked) camera.rotation.set(player.pitch, player.yaw, turned.z);
    }
    camera.updateMatrixWorld();
    drawGuide();
    world.syncGuards(session.guards, camera);
    world.syncSession(session, camera);
    const done = session.requiredDone();
    (world.extractionRing.material as THREE.MeshBasicMaterial).opacity = done ? 0.55 + 0.3 * Math.sin(performance.now() / 200) : 0.2;
    planMarkers.update(camera);
    planHud.update(session.operatives.filter((o) => o.alive && !o.gone).map((o) => ({ x: o.pos.x, z: o.pos.z, yaw: o.yaw, index: o.index })));
    // Rückstoß nur für dieses Bild: die Zielrichtung der Steuerung bleibt unberührt
    const now = performance.now();
    world.applyRecoil(camera, Math.min(0.05, (now - lastDraw) / 1000));
    lastDraw = now;
    renderer.render(world.scene, camera);
    camera.rotation.copy(turned);
    camera.position.copy(settled);
  };

  // Debug-Zugriff für Browser-Tests (Antigravity/Playwright).
  // step(n) spult n Logik-Schritte synchron vor – unabhängig davon, ob der Tab sichtbar ist.
  (window as unknown as Record<string, unknown>).__vault = {
    session,
    seed,
    dailyDate,
    lent,
    special,
    get specialResult() {
      return specialResult;
    },
    get achievements() {
      return fresh;
    },
    camera,
    world,
    get settings() {
      return settings;
    },
    get campaign() {
      return shownCampaign;
    },
    get gain() {
      return gain;
    },
    get payout() {
      return payout;
    },
    player,
    physics,
    step: (n = 1) => {
      for (let i = 0; i < n && !ended(); i++) stepOnce();
      draw();
    },
  };

  await world.prepare(renderer, camera, session, (part) => loader.progress(0.42 + part * 0.55));
  await heistAudio.preload([...new Set([...session.operatives.flatMap((o) => o.state.weapons.map((w) => (w as { id?: string }).id ?? 'k9')), 'k9', 'wespe', 'falke', 'm4a1'])]);
  if (koop && lockstep?.returning) {
    // Wiedereinstieg nach Neuladen: den bisherigen Einsatz im Zeitraffer nachrechnen, dann dort weitermachen, wo man stand
    loader.note('Einsatz wird nachgeholt');
    let paused = performance.now();
    while (lockstep.buffered(120) > 100 && !ended()) {
      for (let n = 0; n < 60 && lockstep.canStep() && !ended(); n++) applyWorld(lockstep.step(session).frame);
      if (performance.now() - paused > 60) {
        await nextPaint();
        paused = performance.now();
      }
    }
    const me = session.operatives[koop.index];
    player.moveTo({ x: me.pos.x, y: session.nav.groundY(me.pos), z: me.pos.z });
    player.yaw = me.yaw;
    physics.step();
  }
  const clock = new THREE.Clock();
  let acc = 0;
  let hiddenFrames = 0;
  renderer.setAnimationLoop(() => {
    acc += Math.min(clock.getDelta(), 0.1);
    // Logik mit festem Zeitschritt, damit Simulation und Tests deterministisch bleiben
    while (acc >= FIXED) {
      acc -= FIXED;
      before.copy(camera.position);
      if (!koop && !player.locked && !ended()) continue; // pausiert (im Koop läuft die gemeinsame Partie weiter)
      stepOnce();
    }
    portal.play(player.locked && !ended());
    if (missionMenu.open && ended()) showMenu(false);
    // Hinter dem Menü bleibt der Ort des Überfalls zu sehen, nach dem Laden nur noch mit jedem dritten Bild
    hiddenFrames = missionMenu.open ? hiddenFrames + 1 : 0;
    if (hiddenFrames < 20 || hiddenFrames % 3 === 0) draw(acc / FIXED);
  });

  player.update(0);
  void loader.done();
  hud.update(session, { focus: { kind: 'none' }, holdRatio: 0, opened: [], spawned: [], events: [] }, player.stance());
}

let noticeTimer: ReturnType<typeof setTimeout> | undefined;
/** Kurzer Hinweis oben im Bild (Koop-Ereignisse). */
function koopNotice(text: string, stay = false): void {
  let el = document.getElementById('koop-notice');
  if (!el) {
    el = document.createElement('div');
    el.id = 'koop-notice';
    el.style.cssText = 'position:fixed;top:84px;left:50%;transform:translateX(-50%);max-width:90vw;box-sizing:border-box;background:#141516;color:#ffd400;padding:8px 20px;font:700 22px \'Barlow Condensed\',\'Arial Narrow\',sans-serif;z-index:250';
    document.body.appendChild(el);
  }
  el.textContent = text;
  clearTimeout(noticeTimer);
  if (!stay) noticeTimer = setTimeout(() => el.remove(), 8000);
}


boot();
