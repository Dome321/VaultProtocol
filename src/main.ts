import * as THREE from 'three';
import { forDifficulty } from './core/annex';
import { isDifficulty, type Difficulty } from './core/difficulty';
import { ALL_HEISTS, applyDebrief, buildLoadout, crewFor, deserialize, heatArrivalPenalty, heistById, isLegacySave, isMissionUnlocked, serialize, type Payout } from './core/campaign';
import { scaleLoot } from './core/economy';
import { hqPerks, mergePerks } from './core/headquarters';
import { HeistSession, type HeistEvent } from './core/heist';
import { buildOf } from './core/arsenal';
import { plainBuild, weaponById, type WeaponId } from './core/weapons';
import { Guide } from './core/guide';
import { gainXp, lentShare, xpLines, type LevelGain } from './core/level';
import { hashSeed } from './core/math';
import { isHeistMode, TIME_LIMIT, type HeistMode } from './core/modes';
import { resolveVariants } from './core/variants';
import type { MissionDefinition } from './core/mission';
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
import { dailySeed, dateKey } from './core/daily';
import { loadSettings, sanitizeSettings, serializeSettings, SETTINGS_KEY, type Settings } from './core/settings';
import { Physics } from './render/physics';
import { GuidePath } from './render/guidePath';
import { Coach } from './ui/coach';
import { askForHelp, helpAsked } from './ui/helpAsk';
import { getUserSettings, onUserSettingsChange, updateUserSettings } from './ui/settings';
import { clickToPlay } from './ui/clickToPlay';
import { PlayerController } from './render/player';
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
import { KoopConnection } from './net/client';
import { adminPanelOpen, openAdminPanel } from './ui/adminPanel';
import { PlanStore } from './planStore';
import { PlanMarkers } from './render/planMarkers';
import { openPlanBoard, planBoardOpen } from './ui/planboard';
import { PlanHud } from './ui/planHud';
import { watchKoopGate } from './ui/koopGate';
import { showKoopHq } from './koopHq';
import { contributionFrom, koopArrivalPenalty, koopLoadout, withBasics, koopSettlement } from './core/koopcampaign';
import { LockstepClient, type MatchConfig } from './net/lockstep';
import { getA55DecorColliders } from './render/models/missionDecorA55';

/** Laufende Koop-Partie (docs/koop_bauplan.md, K5). */
interface KoopMatch {
  conn: KoopConnection;
  config: MatchConfig;
  index: number;
  plans: PlanStore;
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
const MISSION_DEFS: Record<string, MissionDefinition> = Object.fromEntries(Object.entries({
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
  backupLegacySave();
  watchUiSounds();
  const params = new URLSearchParams(location.search);
  const testMode = params.has('test');
  const active = sessionStorage.getItem(ACTIVE_MISSION_KEY);
  if (params.has('koop')) {
    void startKoop().catch(fail);
  } else if (testMode && !params.has('hq')) {
    // ?test&mission=m02-konvoi startet eine andere Mission direkt
    const wanted = params.get('mission');
    void start(wanted && MISSION_DEFS[wanted] ? wanted : GREYBOX_MISSION.id, true).catch(fail);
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
  await conn.opened();
  const match = conn.nextMatch(); // vor dem Laden der Szene anmelden, der Start kann sofort kommen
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
  const close = await showKoopHq(conn, MISSION_DEFS, SAVE_KEY, plans);
  const { config, index } = await match;
  close();
  if (!MISSION_DEFS[config.missionId]) throw new Error(`Unbekannte Mission ${config.missionId}`);
  await start(config.missionId, false, { conn, config, index, plans });
}

async function start(missionId: string, testMode: boolean, koop?: KoopMatch): Promise<void> {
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
  const wantedMode = koop ? koop.config.mode : testMode ? new URLSearchParams(location.search).get('mode') : quick?.mode;
  const mode: HeistMode = isHeistMode(wantedMode) ? wantedMode : 'klassisch';
  const modeOptions = { handSlot: true, contracts: true, mode, timeLimit: TIME_LIMIT[heistById(missionId)?.cls ?? 'mittel'] };
  /** Leihausrüstung: noch nicht freigeschaltet, der Einsatz zählt nicht. */
  const lent = !!quick?.lent;
  const seed = koop ? koop.config.seed
    : seedParam !== null ? Number(seedParam) >>> 0
    : dailyDate ? dailySeed(dailyDate, missionId)
    : testMode ? hashSeed(missionId) : (Math.random() * 2 ** 32) >>> 0;
  // ?test ohne ?seed/?daily: festes Grundlayout (Browser-Skripte verlassen sich auf die Standard-Fundorte)
  const savedDifficulty = (): string => deserialize(localStorage.getItem(SAVE_KEY)).difficulty;
  const wantedDifficulty = koop ? (koop.config.difficulty ?? null) : testMode ? difficultyParam : savedDifficulty();
  const difficulty: Difficulty = isDifficulty(wantedDifficulty) ? wantedDifficulty : 'normal';
  const definition = forDifficulty(MISSION_DEFS[missionId], difficulty);
  const mission = withVaultLeaves(koop ? resolveVariants(definition, seed, { shufflePatrolStart: false })
    : testMode && seedParam === null && !dailyDate ? definition : resolveVariants(definition, seed, { shufflePatrolStart: !!dailyDate }));
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
    player.baseFov = settings.fov;
    camera.fov = settings.fov;
    camera.updateProjectionMatrix();
  };
  applySettings(settings);
  window.addEventListener('vault:settings', (e) => {
    applySettings((e as CustomEvent<Settings>).detail);
    localStorage.setItem(SETTINGS_KEY, serializeSettings(settings));
  });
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
      : { seed, ...modeOptions, loadout: loadout.items, zipties: loadout.zipties, weapons: [loadout.weapons ?? []], gear: [gearOf(campaign.character.fit)], perks: hqPerks(campaign.hq), policeArrivalPenalty: heatArrivalPenalty(campaign), difficulty: campaign.difficulty, crew: crewFor(mission.id, campaign) ?? undefined },
  );
  if (koop) session.viewIndex = koop.index;
  const lockstep = koop ? new LockstepClient(koop.index, koop.config) : null;
  if (koop && lockstep) {
    koop.conn.on((m) => {
      lockstep.receive(m);
      if (m.t === 'desync') koopNotice(`Desync bei Tick ${m.tick} – die Rechner laufen auseinander. Bitte neu starten.`);
      if (m.t === 'left') koopNotice(m.index < 0 ? 'Verbindung zum Koop-Server verloren.' : `Spieler ${m.index + 1} hat die Partie verlassen.`);
    });
  }
  let payout: Payout | null = null;
  let gain: LevelGain | null = null;
  let koopSettled = false;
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
      gain = gainXp(mine, xpLines(debrief, session.contracts?.done ?? 0));
      localStorage.setItem(SAVE_KEY, serialize(mine));
      // Debriefing im HUD liest Kampagne/Auszahlung über __vault
      shownCampaign = mine;
      return;
    }
    if (mission.tutorial) return; // Übung: keine Buchung in der Kampagne
    const result = session.debrief();
    if (lent) {
      // Leihausrüstung: kleiner Anteil, keine Rekorde, kein Fahndungsdruck
      campaign.balance += lentShare(result.loot);
      gain = gainXp(campaign, xpLines(result, session.contracts?.done ?? 0));
      if (!testMode) localStorage.setItem(SAVE_KEY, serialize(campaign));
      return;
    }
    payout = applyDebrief(campaign, result, { ziptiesUsed: session.ziptiesUsed(), empUsed: session.empUsed, thermiteUsed: session.thermiteUsed, dailyDate, mode, playedOn: dateKey(new Date()) });
    gain = gainXp(campaign, xpLines(result, session.contracts?.done ?? 0));
    if (!testMode) localStorage.setItem(SAVE_KEY, serialize(campaign));
  };
  const ended = (): boolean => session.status === 'escaped' || session.status === 'failed';

  world.bindSession(session, camera);
  world.onFoley = (k, id) => heistAudio.weaponFoley(k, id);
  const hud = new Hud(document.getElementById('hud')!, () => player.requestLock());
  const leave = () => {
    sessionStorage.removeItem(ACTIVE_MISSION_KEY);
    sessionStorage.removeItem(DAILY_KEY);
    sessionStorage.removeItem(QUICK_KEY);
    void loader.leave('Vault\nProtocol', () => {
      if (koop) location.href = location.pathname;
      else location.reload();
    });
  };
  hud.setOnReturnToHideout(leave);
  if (!koop) {
    // Nächster Vorschlag: Karriere → nächste freie Mission, Schnellstart → nächste Karte derselben Art
    const all = ALL_HEISTS.filter((m) => MISSION_DEFS[m.id] && m.id !== mission.id);
    const cls = heistById(mission.id)?.cls;
    const at = ALL_HEISTS.findIndex((m) => m.id === mission.id);
    const following = [...all.filter((m) => ALL_HEISTS.indexOf(m) > at), ...all.filter((m) => ALL_HEISTS.indexOf(m) < at)];
    const next = quick ? following.find((m) => m.cls === cls) : following.find((m) => isMissionUnlocked(campaign, m.id) && !campaign.missions[m.id]?.completed);
    if (next) hud.nextMission = { name: next.name, start: () => {
      sessionStorage.setItem(ACTIVE_MISSION_KEY, next.id);
      sessionStorage.removeItem(DAILY_KEY);
      if (quick) sessionStorage.setItem(QUICK_KEY, JSON.stringify({ mode, lent: !isMissionUnlocked(campaign, next.id), guns: quick.guns }));
      void loader.leave(next.name, () => location.reload());
    } };
  }
  clickToPlay(player);
  if (!testMode && !koop && !helpAsked()) void askForHelp().then(() => player.requestLock());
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
    plan: () => openPlanBoard({ store: plans, missions: MISSION_DEFS, choices: [], routes: planRoutes, onClose: () => undefined }),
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
  showMenu(!player.forceActive);
  canvas.addEventListener('click', () => {
    // pointerLocked statt locked: im ?test-Modus ist locked durch forceActive immer true
    if (!player.pointerLocked && !ended()) player.requestLock();
  });
  if (koop) {
    // P: Admin-Menü (nur auf dem PC des Gastgebers, das prüft der Server)
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyP' || e.repeat || adminPanelOpen() || !koop.conn.admin || ended()) return;
      if (e.target instanceof HTMLInputElement) return;
      document.exitPointerLock();
      openAdmin();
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
    syncGuide(frame.events);
    hud.update(session, frame, player.stance());
    settle();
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
      const burst = lockstep.buffered() > 120 ? 40 : 8;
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
  const draw = (): void => {
    drawGuide();
    world.syncGuards(session.guards, camera);
    world.syncSession(session, camera);
    const done = session.requiredDone();
    (world.extractionRing.material as THREE.MeshBasicMaterial).opacity = done ? 0.55 + 0.3 * Math.sin(performance.now() / 200) : 0.2;
    planMarkers.update(camera);
    planHud.update(session.operatives.filter((o) => o.alive && !o.gone).map((o) => ({ x: o.pos.x, z: o.pos.z, yaw: o.yaw, index: o.index })));
    // Rückstoß nur für dieses Bild: die Zielrichtung der Steuerung bleibt unberührt
    const { x, y, z } = camera.rotation;
    const now = performance.now();
    world.applyRecoil(camera, Math.min(0.05, (now - lastDraw) / 1000));
    lastDraw = now;
    renderer.render(world.scene, camera);
    camera.rotation.set(x, y, z);
  };

  // Debug-Zugriff für Browser-Tests (Antigravity/Playwright).
  // step(n) spult n Logik-Schritte synchron vor – unabhängig davon, ob der Tab sichtbar ist.
  (window as unknown as Record<string, unknown>).__vault = {
    session,
    seed,
    dailyDate,
    lent,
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
  const clock = new THREE.Clock();
  let acc = 0;
  let hiddenFrames = 0;
  renderer.setAnimationLoop(() => {
    acc += Math.min(clock.getDelta(), 0.1);
    // Logik mit festem Zeitschritt, damit Simulation und Tests deterministisch bleiben
    while (acc >= FIXED) {
      acc -= FIXED;
      if (!koop && !player.locked && !ended()) continue; // pausiert (im Koop läuft die gemeinsame Partie weiter)
      stepOnce();
    }
    if (missionMenu.open && ended()) showMenu(false);
    // Hinter dem Menü bleibt der Ort des Überfalls zu sehen, nach dem Laden nur noch mit jedem dritten Bild
    hiddenFrames = missionMenu.open ? hiddenFrames + 1 : 0;
    if (hiddenFrames < 20 || hiddenFrames % 3 === 0) draw();
  });

  player.update(0);
  void loader.done();
  hud.update(session, { focus: { kind: 'none' }, holdRatio: 0, opened: [], spawned: [], events: [] }, player.stance());
}

/** Kurzer Hinweis oben im Bild (Koop-Ereignisse). */
function koopNotice(text: string): void {
  let el = document.getElementById('koop-notice');
  if (!el) {
    el = document.createElement('div');
    el.id = 'koop-notice';
    el.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);background:#141516;color:#ffd400;padding:10px 24px;font:700 22px \'Barlow Condensed\',\'Arial Narrow\',sans-serif;z-index:60';
    document.body.appendChild(el);
  }
  el.textContent = text;
}


boot();
