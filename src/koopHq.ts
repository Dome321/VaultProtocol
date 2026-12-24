import { heistAudio } from './audio/sound';
import { desktop } from './desktop';
import { deserialize, ALL_HEISTS } from './core/campaign';
import { DEFAULT_FIT } from './core/character';
import { MODES, type HeistMode } from './core/modes';
import { DIFFICULTIES, type Difficulty } from './core/difficulty';
import { activeHq, activeLayout, hqById, hqPerks, hqSpawn, sanitizeLayout, type HqDef, type HqLayout } from './core/headquarters';
import type { KoopContribution } from './core/koopcampaign';
import type { MissionDefinition } from './core/mission';
import { aimItem } from './core/hqbuild';
import { addRoom, showWeapons } from './hqRoom';
import { isLoopback } from './net/address';
import { GameSearch } from './net/gamesearch';
import { playerId, KoopConnection, type LobbyPlayer } from './net/client';
import type { ServerMessage } from './net/lockstep';
import type { PlanStore } from './planStore';
import { HqCrew } from './render/hqCrew';
import { HqScene } from './render/hqScene';
import { KOOP_COLOR_HEX, setKoopPlayerNames } from './render/models/operative';
import { setKoopFits, setKoopVehicle } from './render/models/weaponBuildLookup';
import { Physics } from './render/physics';
import { clickToPlay } from './ui/clickToPlay';
import { PlayerController } from './render/player';
import { adminPanelOpen, openAdminPanel } from './ui/adminPanel';
import { lastChoice, openMapPicker, quickPlayOpen } from './ui/quickPlay';
import { closePlanBoard, openPlanBoard, planBoardOpen } from './ui/planboard';
import { loader, nextPaint } from './ui/loader';
import { cash, esc, Menu, type MenuEntry, type MenuPage } from './ui/menu';
import { createSettings, gameEntries, missionBrief, PLAYER_NAME_KEY } from './ui/mainMenu';
import { getUserSettings, onUserSettingsChange } from './ui/settings';
import { releasePointer } from './input/pointer';
import { padContext, startGamepad } from './input/gamepad';
import { shownKey, whenPlaying } from './input/keys';

/** Koop-Lobby: die Crew steht im Hauptquartier des Gastgebers, kann sich umsehen und startet von dort den Einsatz. */
export async function showKoopHq(conn: KoopConnection, missions: Record<string, MissionDefinition>, saveKey: string, plans: PlanStore, early: readonly ServerMessage[]): Promise<() => void> {
  loader.begin('Koop');
  await loader.fonts();
  loader.progress(0.2);
  await nextPaint();
  const campaign = deserialize(localStorage.getItem(saveKey));
  // Was während des Ladens ankommt, wird danach nachgeholt
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:10';
  document.body.appendChild(canvas);
  const scene = new HqScene(canvas);
  showWeapons(scene, campaign.arsenal);
  const crew = new HqCrew();
  scene.scene.add(crew.group);
  scene.setCharacter(campaign.character.fit);
  const physics = await Physics.create();
  let hq: HqDef = activeHq(campaign.hq);
  let layout: HqLayout = activeLayout(campaign.hq);
  const player = new PlayerController(physics, hqSpawn(hq), scene.camera, canvas);
  clickToPlay(player);
  player.forceActive = false;
  padContext.place = 'mission';
  padContext.canUse = () => true;
  whenPlaying(() => player.locked);
  startGamepad();
  const applySettings = () => {
    const s = getUserSettings();
    player.sensitivity = s.mouseSensitivity;
    player.invertY = s.invertY;
    player.shake = s.shake;
    padContext.sensitivity = s.padSensitivity / s.mouseSensitivity;
    player.baseFov = s.fov;
  };
  applySettings();
  onUserSettingsChange(applySettings);

  let mode: 'menu' | 'walk' | 'plan' = 'menu';
  let closed = false;
  let blockIds: string[] = [];
  const setRoom = (nextHq: HqDef, nextLayout: HqLayout) => {
    hq = nextHq;
    layout = nextLayout;
    for (const id of blockIds) physics.removeBlock(id);
    blockIds = addRoom(physics, hq, layout);
    const s = hqSpawn(hq);
    physics.playerCollider?.setTranslation({ x: s.x, y: s.y + 0.95, z: s.z });
    scene.setHq(hq, layout);
    scene.setView({ kind: mode === 'walk' ? 'walk' : 'self' });
  };
  setRoom(hq, layout);

  // ---------- Menü ----------
  const menu = new Menu();
  menu.blocked = () => quickPlayOpen() || adminPanelOpen() || planBoardOpen() || !!document.getElementById('koop-gate');
  const playable = ALL_HEISTS.filter((m) => missions[m.id]);
  let mission = Math.max(0, playable.findIndex((m) => m.id === lastChoice(missions).mission));
  let heistMode: HeistMode = lastChoice(missions).mode;
  let difficulty: Difficulty = campaign.difficulty;
  let ready = false;
  let address = '';
  /** Vom eigenen PC aus mit einem anderen Gastgeber verbunden. */
  const remote = KoopConnection.remote;
  /** Allein in der eigenen Lobby: zeigen, welche Spiele es im WLAN schon gibt. */
  const search = new GameSearch(() => menu.current === lobby && menu.refresh());
  if (!remote) search.start();
  /** Ersetzt das Menü, solange kein Platz frei ist oder die Verbindung fehlt. */
  let trouble = '';
  const boardFits = () => !!missions[plans.board.mission];
  scene.planPicture = () => (boardFits() ? { mission: missions[plans.board.mission], plan: plans.plan, routes: true } : null);
  /** Gemeinsame Planungstafel; danach dorthin zurück, wo man herkam. */
  const plan = (back: () => void) => {
    if (!boardFits()) return;
    mode = 'plan';
    menu.hide();
    hud.remove();
    releasePointer();
    openPlanBoard({
      store: plans, missions, choices: playable.map((m) => ({ id: m.id, name: m.cls === 'schnell' ? m.name : `${m.num}  ${m.name}` })),
      routes: hqPerks(campaign.hq).planRoutes || layout.items.some((i) => i.item === 'planungstafel'),
      onClose: () => {
        scene.refreshItems();
        back();
      },
    });
  };
  const levels = Object.keys(DIFFICULTIES) as Difficulty[];
  type Mate = LobbyPlayer & { contribution?: KoopContribution };
  const mates = () => conn.players as Mate[];

  const crewHtml = () => `<h2>Crew ${mates().length} von 4</h2><ul>${mates().map((p) => `<li><b style="color:${KOOP_COLOR_HEX[p.index % 4]}">${esc(p.name)}</b> ${p.index === 0 ? 'Gastgeber' : p.ready ? 'bereit' : 'noch nicht bereit'}</li>`).join('')}</ul>${address ? `<p>Deine Freunde wählen im Hauptmenü <b>Mit Freunden</b> und klicken auf deinen Namen.</p>${desktop ? `<p>Steht dein Spiel nicht in ihrer Liste, geben sie diese Adresse ein:<br><b style="user-select:text">${esc(new URL(address).host)}</b></p>` : `<p>Ohne eigenes Spiel: im Browser<br><b style="user-select:text">${esc(address)}</b></p>`}` : ''}`;
  const leave = () => void loader.leave('Vault\nProtocol', () => (location.href = location.pathname));
  const settings = createSettings(menu);
  const planned = () => playable[mission];
  const choose = (i: number) => {
    mission = i;
    plans.send({ do: 'mission', mission: playable[i].id });
  };
  const missionHtml = () => `<h2>${esc(planned().name)}</h2>${missionBrief(missions[planned().id], hqPerks(campaign.hq).planRoutes)}`;
  /** Karte und Modus wie im Schnellstart; im Koop ist immer alles spielbar. */
  const pickMap = () => openMapPicker({
    missions, choice: { mission: planned().id, mode: heistMode },
    onPick: (c) => {
      heistMode = c.mode;
      choose(playable.findIndex((m) => m.id === c.mission));
    },
    onClose: () => menu.render(),
  });
  const lobby: MenuPage = {
    title: 'Crew',
    onBack: () => (trouble ? leave() : walk()),
    entries: (): MenuEntry[] => {
      if (trouble) return [{ label: 'Verlassen', action: leave, detail: `<h2>Bitte warten</h2><p>${esc(trouble)}</p>` }];
      const host = conn.isHost;
      const waiting = mates().filter((p) => p.index !== 0 && !p.ready).length;
      const others = mates().length <= 1 && search.games.length > 0 ? gameEntries(search, missions, (url) => void loader.leave('Koop', () => (location.href = url))).map((e) => ({ ...e, label: `Zu ${e.label} wechseln` })) : [];
      return [
        ...others,
        ...(host ? [
          { label: 'Einsatz starten', value: waiting ? `${waiting} nicht bereit` : '', detail: crewHtml(), action: () => conn.send({ t: 'start', missionId: planned().id, difficulty, mode: heistMode }) },
          { label: 'Karte', value: planned().name, detail: missionHtml(), action: pickMap },
          { label: 'Modus', value: MODES[heistMode].label, detail: `<h2>${MODES[heistMode].label}</h2><p>${MODES[heistMode].desc}</p>`, action: pickMap },
          { label: 'Härte', value: DIFFICULTIES[difficulty].label, detail: crewHtml(), adjust: (d: number) => { difficulty = levels[(levels.indexOf(difficulty) + d + levels.length) % levels.length]; } },
        ] : [
          { label: ready ? 'Doch nicht bereit' : 'Bereit', detail: crewHtml(), action: () => { ready = !ready; conn.send({ t: 'ready', ready }); menu.render(); } },
        ]),
        { label: 'Planen', value: missions[plans.board.mission]?.name ?? '', detail: crewHtml(), action: () => plan(toMenu) },
        { label: 'Name', detail: crewHtml(), input: { value: localStorage.getItem(PLAYER_NAME_KEY) ?? '', placeholder: 'Dein Name', maxLength: 20, commit: (v: string) => {
          localStorage.setItem(PLAYER_NAME_KEY, v.trim());
          hello();
        } } },
        ...(desktop?.steam && !remote && mates().length < 4 ? [{ label: 'Freunde einladen', value: 'Steam', detail: `<h2>Freunde einladen</h2><p>Öffnet deine Steam-Freundesliste. Rechtsklick auf den Namen, dann „Zum Spiel einladen“.</p><p>Deine Freunde brauchen nicht im selben WLAN zu sein.</p>`, action: () => { desktop!.friends(); menu.say('Rechtsklick auf den Namen, dann „Zum Spiel einladen“'); } }] : []),
        { label: 'Umsehen', detail: crewHtml(), action: walk },
        ...(address ? [{ label: 'Adresse kopieren', detail: crewHtml(), action: () => void navigator.clipboard?.writeText(desktop ? new URL(address).host : address).then(() => menu.say('Adresse kopiert'), () => menu.say('Bitte von Hand abschreiben')) }] : []),
        ...(conn.admin ? [{ label: 'Admin-Menü', detail: crewHtml(), action: () => openAdminPanel(conn, null) }] : []),
        { label: 'Einstellungen', action: () => menu.push(settings) },
        { label: 'Verlassen', action: leave },
      ];
    },
  };
  menu.status = () => {
    const name = localStorage.getItem(PLAYER_NAME_KEY)?.trim();
    return `${name ? esc(name) : 'Ohne Namen'}<b>${cash(campaign.balance)}</b>`;
  };

  // ---------- Umsehen ----------
  const hud = document.createElement('div');
  hud.id = 'hq-hud';
  hud.innerHTML = '<div class="hh-dot"></div><div class="hh-use"></div>';
  const useEl = hud.querySelector<HTMLElement>('.hh-use')!;
  const atBoard = () => {
    const hit = aimItem(hq, layout.items, player.eye(), player.lookDir(), 2.4);
    return !!hit && layout.items.find((i) => i.uid === hit.uid)?.item === 'planungstafel';
  };
  function walk(): void {
    mode = 'walk';
    menu.hide();
    document.body.appendChild(hud);
    scene.setView({ kind: 'walk' });
    player.requestLock();
  }
  const toMenu = () => {
    mode = 'menu';
    hud.remove();
    scene.setView({ kind: 'self' });
    menu.show(lobby);
  };
  const onLock = () => {
    if (!closed && !player.pointerLocked && mode === 'walk') toMenu();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'KeyF' && mode === 'walk' && !e.repeat && atBoard()) plan(walk);
    // Ohne Maussperre (eingebettete Browser) kommt Esc hier an
    if (e.code === 'Escape' && mode === 'walk' && !player.pointerLocked) {
      e.stopImmediatePropagation();
      toMenu();
    }
  };
  document.addEventListener('pointerlockchange', onLock);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('pointerdown', () => heistAudio.unlock(), { once: true });

  // ---------- Verbindung ----------
  let hqSent = false;
  let count = 0;
  let sentMenu = '';
  const refresh = () => {
    const list = mates();
    setKoopPlayerNames(list.map((p) => p.name));
    setKoopFits(list.map((p) => p.contribution));
    if (list.length < count) crew.forgetPoses();
    count = list.length;
    crew.set(list.filter((p) => p.index !== conn.lobbyIndex).map((p) => ({ index: p.index, name: p.name, color: KOOP_COLOR_HEX[p.index % 4], fit: p.contribution?.fit ?? DEFAULT_FIT })));
    if (conn.isHost && !hqSent) {
      hqSent = true;
      conn.send({ t: 'hq', hq: { id: campaign.hq.active, layout: activeLayout(campaign.hq), vehicle: campaign.hq.vehicle } });
      setRoom(activeHq(campaign.hq), activeLayout(campaign.hq));
      plans.share();
    } else if (!conn.isHost) hqSent = false;
    // Nur neu zeichnen, wenn sich etwas geändert hat (sonst springt die Auswahl beim Tippen)
    const key = JSON.stringify([list, conn.lobbyIndex, !!conn.admin]);
    if (key !== sentMenu && !(document.activeElement instanceof HTMLInputElement)) {
      sentMenu = key;
      menu.render();
    }
  };
  /** Mit Kennung: daran erkennt der Server gesperrte Spieler. */
  const hello = () => conn.send({ t: 'hello', name: localStorage.getItem(PLAYER_NAME_KEY)?.trim() ?? '', playerId: playerId() });
  let retryTimer: ReturnType<typeof setInterval> | undefined;
  /** Hinweis zeigen und neu laden, sobald der Server wieder antwortet. */
  const retry = (text: string) => {
    if (retryTimer !== undefined) return;
    trouble = text;
    closePlanBoard();
    releasePointer();
    toMenu();
    retryTimer = setInterval(() => {
      void fetch(location.pathname, { cache: 'no-store' }).then((r) => r.ok && location.reload()).catch(() => undefined);
    }, 5000);
  };
  const handle = (m: ServerMessage) => {
    if (m.t === 'welcome') hello();
    if (m.t === 'lobby') refresh();
    if (m.t === 'pose') crew.pose(m.index, m);
    if (m.t === 'hq') {
      const def = hqById(m.hq.id);
      setKoopVehicle(m.hq.vehicle);
      if (def && !conn.isHost) setRoom(def, sanitizeLayout(def, m.hq.layout));
    }
    if (m.t === 'full') {
      retry(m.reason === 'match'
        ? 'Die Crew ist gerade im Einsatz. Du kommst automatisch dazu, sobald er vorbei ist.'
        : 'Die Crew ist voll. Sobald ein Platz frei wird, kommst du automatisch dazu.');
    }
    if (m.t === 'left' && m.index < 0 && !conn.removed) retry('Verbindung zum Gastgeber verloren. Läuft sein Spiel noch? Neuer Versuch läuft.');
  };
  const offPlan = plans.on(() => {
    const i = playable.findIndex((m) => m.id === plans.board.mission);
    if (i >= 0) mission = i;
    planStale = true;
    if (mode === 'menu' && !(document.activeElement instanceof HTMLInputElement)) menu.render();
  });
  let planStale = false;
  let planDrawn = 0;
  const off = conn.on(handle);
  // Nur der Gastgeber-PC kennt die Adresse für die anderen; wer von seinem PC aus woanders mitspielt, nicht
  if (isLoopback(location.hostname) && !remote) {
    void fetch('/lan.json').then((r) => r.json()).then((urls: unknown) => {
      if (!Array.isArray(urls) || typeof urls[0] !== 'string') return;
      address = urls[0];
      menu.render();
    }).catch(() => undefined); // Dev-Server kennt /lan.json nicht
  }

  // ---------- Schleife ----------
  let last = performance.now();
  let acc = 0;
  let poseAt = 0;
  let poseKey = '';
  loader.progress(0.6);
  await scene.prepare();
  void loader.done();
  scene.renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (mode === 'walk') {
      for (acc += dt; acc >= 1 / 60; acc -= 1 / 60) {
        player.update(1 / 60);
        physics.step();
      }
      // Eigene Position melden: bei Bewegung 10-mal je Sekunde, sonst jede Sekunde
      const f = player.feet();
      const key = `${f.x.toFixed(2)}|${f.z.toFixed(2)}|${player.yaw.toFixed(2)}`;
      if (now - poseAt > (key === poseKey ? 1000 : 100)) {
        poseAt = now;
        poseKey = key;
        conn.send({ t: 'pose', x: f.x, z: f.z, yaw: player.yaw });
      }
    }
    if (mode === 'walk') {
      const text = atBoard() ? `${shownKey('F')}: Gemeinsam planen` : `${shownKey('Esc')}: Menü`;
      if (useEl.textContent !== text) useEl.textContent = text;
    }
    // Wer im Raum steht, sieht auf der Tafel mit, was die anderen zeichnen
    if (planStale && now - planDrawn > 500) {
      planStale = false;
      planDrawn = now;
      scene.refreshPlan();
    }
    crew.update(dt, hqSpawn(hq), mode !== 'walk');
    scene.render(dt);
  });

  hello();
  menu.show(lobby);
  early.forEach(handle);

  return () => {
    closed = true;
    closePlanBoard();
    offPlan();
    clearInterval(retryTimer);
    off();
    search.stop();
    menu.hide();
    hud.remove();
    document.removeEventListener('pointerlockchange', onLock);
    window.removeEventListener('keydown', onKey, true);
    releasePointer();
    scene.renderer.setAnimationLoop(null);
    scene.offQuality();
    scene.renderer.dispose();
    scene.renderer.forceContextLoss();
    canvas.remove();
  };
}
