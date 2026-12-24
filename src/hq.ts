import { ACHIEVEMENT_XP, collectAchievements } from './core/achievements';
import { desktop } from './desktop';
import type { SpecialKind } from './core/specials';
import { equippedBuilds } from './core/arsenal';
import type { WeaponId } from './core/weapons';
import { heistAudio } from './audio/sound';
import type { HeistMode } from './core/modes';
import { isMissionUnlocked, setDifficulty, ALL_HEISTS, newCampaign, type CampaignState } from './core/campaign';
import {
  activeHq, activeLayout, FURNITURE, furnitureById, hqPerks, hqSpawn, CELL, type FurnitureCategory, type FurnitureDef, type HqId,
} from './core/headquarters';
import { aimItem, aimRoom, BUILD_TEXT, BuildMode } from './core/hqbuild';
import type { MissionDefinition } from './core/mission';
import { addRoom, showWeapons } from './hqRoom';
import { PlanStore } from './planStore';
import { HqScene, type HqView } from './render/hqScene';
import { Physics } from './render/physics';
import { clickToPlay } from './ui/clickToPlay';
import { PlayerController } from './render/player';
import { cash, esc, Menu } from './ui/menu';
import { createPages, perkLines } from './ui/mainMenu';
import { openQuickPlay } from './ui/quickPlay';
import { openPlanBoard } from './ui/planboard';
import { getUserSettings, onUserSettingsChange } from './ui/settings';
import { loader, nextPaint } from './ui/loader';
import { TITLE_ENTERED_KEY } from './ui/session';
import { inputDevice, releasePointer } from './input/pointer';
import { padContext, startGamepad } from './input/gamepad';
import { shownKey, whenPlaying } from './input/keys';

/**
 * Hauptmenü im eigenen Hauptquartier (Ausbau E2/E3): Menü mit der eigenen Figur, Herumlaufen, Baumodus.
 * Ein Einsatz startet über Neuladen der Seite (`onStart`), Szene und Physik gehören also nur dieser Ansicht.
 */
/** Start aus dem Schnellstart: Modus und ob mit Leihausrüstung (ohne Wertung) gespielt wird. */
export interface QuickStart {
  mode: HeistMode;
  lent: boolean;
  guns?: WeaponId[];
}

export interface HqHooks {
  campaign: CampaignState;
  missions: Record<string, MissionDefinition>;
  save(): void;
  onStart(missionId: string, daily: boolean, quick?: QuickStart | { special: { kind: SpecialKind; key: string } }): void;
  /** Browser-Tests: Eingaben ohne Maussperre. */
  test: boolean;
  armory: ((state: CampaignState, save: () => void, close: () => void) => void) | null;
}

const CATEGORIES: [FurnitureCategory, string][] = [
  ['nuetzlich', 'Nützlich'], ['sitzen', 'Sitzen'], ['tische', 'Tische'], ['spiele', 'Spiele'], ['ausstellung', 'Ausstellung'], ['bilder', 'Bilder'], ['deko', 'Deko'], ['bau', 'Wände'],
];
function toast(text: string): void {
  document.querySelector('.vp-toast')?.remove();
  const el = Object.assign(document.createElement('div'), { className: 'vp-toast', textContent: text });
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 5000);
}
/** So nah muss man an einem Möbel stehen, um es zu benutzen. */
const USE_REACH = 2.4;

export async function runHq(hooks: HqHooks): Promise<void> {
  const { campaign } = hooks;
  /** Speichern; ein Kauf kann einen Erfolg auslösen. */
  const save = (): void => {
    const fresh = collectAchievements({ s: campaign });
    campaign.xp += fresh.length * ACHIEVEMENT_XP;
    hooks.save();
    if (fresh.length) desktop?.achieve(campaign.achievements);
    if (fresh.length) toast(`Erfolg: ${fresh.map((a) => a.name).join(', ')}`);
  };
  // Alles schon Erreichte melden: So kommen Erfolge aus der Zeit vor Steam oder aus der Demo nach
  desktop?.achieve(campaign.achievements);
  loader.begin('Vault\nProtocol');
  await loader.fonts();
  loader.progress(0.15);
  await nextPaint();
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const scene = new HqScene(canvas);
  // Ausgestellte Waffen zeigen Skin, Aufsätze und Mutation, quer zum Betrachter
  showWeapons(scene, campaign.arsenal);
  loader.progress(0.35);
  const physics = await Physics.create();
  const player = new PlayerController(physics, hqSpawn(activeHq(campaign.hq)), scene.camera, canvas);
  clickToPlay(player);
  const build = new BuildMode(campaign.hq, campaign);
  const menu = new Menu();
  let mode: 'menu' | 'walk' | 'build' = 'menu';
  let category = 0;
  const lastItem = new Map<number, number>();

  padContext.place = 'hq';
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

  // ---------- Raum ----------
  let blockIds: string[] = [];
  let room: HqId | null = null;
  const syncPhysics = () => {
    const hq = activeHq(campaign.hq);
    for (const id of blockIds) physics.removeBlock(id);
    blockIds = addRoom(physics, hq, activeLayout(campaign.hq));
    if (room !== hq.id) {
      room = hq.id;
      const s = hqSpawn(hq);
      physics.playerCollider?.setTranslation({ x: s.x, y: s.y + 0.95, z: s.z });
      player.yaw = 0;
      player.pitch = 0;
    }
  };
  /** Was gerade im 3D-Bild steht; verhindert unnötiges Neubauen beim Blättern. */
  let shown = '';
  const show = (key: string, setup: () => void, view: HqView) => {
    if (shown !== key) {
      shown = key;
      setup();
    }
    scene.setView(view);
  };
  const showActive = (view: HqView) => {
    const hq = activeHq(campaign.hq);
    const layout = activeLayout(campaign.hq);
    show(`own:${JSON.stringify([hq.id, layout])}`, () => scene.setHq(hq, layout), view);
  };
  const showSelf = () => {
    scene.setCharacter(campaign.character.fit);
    scene.setOwnVehicle(campaign.hq.vehicle);
    showActive({ kind: 'self' });
  };

  // ---------- Anzeige beim Laufen ----------
  const hud = document.createElement('div');
  hud.id = 'hq-hud';
  hud.innerHTML = '<div class="hh-dot"></div><div class="hh-money"></div><div class="hh-use"></div><div class="hh-build"></div>';
  const useEl = hud.querySelector<HTMLElement>('.hh-use')!;
  const buildEl = hud.querySelector<HTMLElement>('.hh-build')!;
  const moneyEl = hud.querySelector<HTMLElement>('.hh-money')!;
  const setText = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };
  let warning = '';
  let warnUntil = 0;
  const warn = (text: string) => {
    warning = text;
    warnUntil = performance.now() + 1800;
  };

  const inCategory = (): FurnitureDef[] => FURNITURE.filter((f) => f.category === CATEGORIES[category][0]);
  /** Tastenname für die Leiste; im Hauptquartier liegen einige Knöpfe am Controller anders. */
  const key = (k: string, pad?: string) => (pad && inputDevice() === 'pad' ? pad : shownKey(k));
  const drawBuildBar = () => {
    buildEl.style.display = mode === 'build' ? '' : 'none';
    if (mode !== 'build') return;
    const def = build.def;
    const target = activeLayout(campaign.hq).items.find((i) => i.uid === build.target);
    const seen = target && furnitureById(target.item);
    const name = def?.name ?? seen?.name ?? 'Nichts in der Hand';
    const price = def ? (build.moving !== null ? 'Umstellen kostet nichts' : cash(def.price)) : seen ? `Verkauf bringt ${cash(Math.round(seen.price / 2))}` : '';
    const keys = def
      ? `<b>${key('Linksklick')}</b> hinstellen  <b>${key('R', 'LB')}</b> drehen  <b>${key('Rechtsklick')}</b> weglegen`
      : `${seen ? `<b>${key('Linksklick')}</b> umstellen  <b>${key('X', 'RB')}</b> verkaufen  ` : ''}<b>${key('1–8', '◀ ▶')}</b> Möbel wählen  <b>${key('B', '▼')}</b> fertig`;
    const perks = perkLines((def ?? seen)?.perks ?? {}).join(', ');
    const html = `<div class="hh-cats">${CATEGORIES.map(([, label], i) => `<span class="${def && build.moving === null && i === category ? 'on' : ''}">${i + 1} ${label}</span>`).join('')}</div>
      <div class="hh-line"><strong>${esc(name)}</strong><em>${price}</em><span>${perks}</span><span class="hh-keys">${keys}${def && build.moving === null ? `  <b>${key('Mausrad')}</b> blättern` : ''}</span></div>`;
    if (buildEl.dataset.html !== html) {
      buildEl.dataset.html = html;
      buildEl.innerHTML = html;
    }
  };

  // ---------- Wechsel zwischen Menü, Laufen, Bauen ----------
  const enter = (next: 'walk' | 'build') => {
    mode = next;
    menu.hide();
    if (!hud.isConnected) document.body.appendChild(hud);
    syncPhysics();
    showActive({ kind: 'walk' });
    heistAudio.stopTitleMusic();
    if (hooks.test) player.forceActive = true;
    else player.requestLock();
  };
  const openMenu = (page: Parameters<Menu['show']>[0]) => {
    mode = 'menu';
    build.cancel();
    scene.setGhost(null, null);
    scene.setTarget(null);
    hud.remove();
    releasePointer();
    menu.show(page);
    heistAudio.startTitleMusic();
  };

  // ---------- Planungstafel ----------
  const open = ALL_HEISTS.filter((m) => m.playable && hooks.missions[m.id] && isMissionUnlocked(campaign, m.id));
  /** Zuerst der nächste Einsatz, der noch nicht geschafft ist. */
  const nextUp = (open.find((m) => m.cls !== 'schnell' && !campaign.missions[m.id]?.completed) ?? open[0]).id;
  const plans = new PlanStore(null, nextUp);
  scene.planPicture = () => (hooks.missions[plans.board.mission] ? { mission: hooks.missions[plans.board.mission], plan: plans.plan, routes: true } : null);
  const plan = (missionId: string | null, back: () => void) => {
    if (missionId) plans.send({ do: 'mission', mission: missionId });
    mode = 'menu';
    menu.hide();
    hud.remove();
    releasePointer();
    openPlanBoard({
      store: plans, missions: hooks.missions, choices: open.map((m) => ({ id: m.id, name: m.cls === 'schnell' ? m.name : `${m.num}  ${m.name}` })), routes: hqPerks(campaign.hq).planRoutes,
      onStart: (id) => hooks.onStart(id, false),
      onClose: () => {
        scene.refreshItems();
        back();
      },
    });
  };

  // ---------- Schnellstart ----------
  const quick = () => {
    menu.hide();
    scene.setCharacter(campaign.character.fit);
    showActive({ kind: 'self', lobby: true });
    const lent = (id: string) => !isMissionUnlocked(campaign, id);
    openQuickPlay({
      missions: hooks.missions, difficulty: campaign.difficulty, lent, carried: equippedBuilds(campaign.arsenal).map((b) => b.id),
      setDifficulty: (d) => {
        setDifficulty(campaign, d);
        save();
      },
      onPlay: (c) => hooks.onStart(c.mission, false, { mode: c.mode, lent: lent(c.mission), guns: c.guns?.filter((g) => g !== null) }),
      onClose: () => menu.show(pages.start),
    });
  };

  const pages = createPages({
    campaign, missions: hooks.missions, menu, save, showSelf,
    preview: (hq, layout) => show(`preview:${JSON.stringify([hq.id, layout])}`, () => scene.setHq(hq, layout), { kind: 'self', room: true }),
    showFit: (fit) => {
      showSelf();
      scene.setCharacter(fit);
    },
    showVehicle: (id) => scene.setView({ kind: 'vehicle', id }),
    walk: () => enter('walk'),
    build: () => enter('build'),
    start: hooks.onStart,
    quick,
    redisplay: () => scene.refreshItems(),
    plan: (id) => plan(id, () => {
      menu.show(pages.start);
      menu.push(pages.hub);
      menu.push(pages.missions, Math.max(0, ALL_HEISTS.findIndex((m) => m.id === plans.board.mission)));
    }),
    armory: hooks.armory && (() => {
      menu.hide();
      hooks.armory!(campaign, save, () => {
        if (mode === 'menu') menu.show(pages.start), menu.push(pages.hub, 3);
      });
    }),
    resetCampaign: () => {
      Object.assign(campaign, newCampaign());
      save();
      sessionStorage.removeItem(TITLE_ENTERED_KEY);
      location.reload();
    },
  });

  // ---------- Eingaben ----------
  /** Was unter dem Fadenkreuz benutzbar ist. */
  const usable = (): { text: string; run?: () => void } | null => {
    const hq = activeHq(campaign.hq);
    const items = activeLayout(campaign.hq).items;
    const eye = player.eye();
    const dir = player.lookDir();
    const hit = aimItem(hq, items, eye, dir, USE_REACH);
    const it = hit && items.find((i) => i.uid === hit.uid);
    const def = it && furnitureById(it.item);
    if (it && def?.use) {
      if (def.use === 'plan') return { text: `${shownKey('F')}: Einsatz planen`, run: () => plan(null, () => enter('walk')) };
      if (def.use === 'workbench' && hooks.armory) return { text: `${shownKey('F')}: An die Waffen`, run: () => {
        openMenu(pages.pause);
        menu.hide();
        hooks.armory!(campaign, save, () => enter('walk'));
      } };
      if (def.use === 'display') return { text: `${shownKey('F')}: Waffe ausstellen`, run: () => openMenu(pages.display(it.uid, () => enter('walk'))) };
      const perks = perkLines(def.perks ?? {});
      if (perks.length) return { text: `${def.name}: ${perks.join(', ')}` };
      return null;
    }
    if (!it) {
      const { t, point } = aimRoom(hq, eye, dir);
      const doorX = hqSpawn(hq).x;
      if (t < USE_REACH && point.z > (hq.d * CELL) / 2 - 0.05 && Math.abs(point.x - doorX) < 0.5) return { text: `${shownKey('F')}: Zum Einsatz`, run: () => { openMenu(pages.pause); menu.push(pages.missions); } };
    }
    return null;
  };

  const afterChange = () => {
    save();
    syncPhysics();
    showActive({ kind: 'walk' });
  };
  const place = () => {
    if (!build.item) {
      build.pickUp();
      return;
    }
    const res = build.confirm();
    if (res === 'ok') afterChange();
    else if (res) warn(res === 'insufficientFunds' ? `Es fehlen ${cash((build.def?.price ?? 0) - campaign.balance)}` : BUILD_TEXT[res]);
  };
  const choose = (cat: number, step = 0) => {
    category = cat;
    const items = inCategory();
    const i = ((lastItem.get(cat) ?? 0) + step + items.length) % items.length;
    lastItem.set(cat, i);
    build.take(items[i].id);
  };

  window.addEventListener('keydown', (e) => {
    if (mode === 'menu' || e.repeat || e.target instanceof HTMLInputElement) return;
    // Mit Maussperre beendet Esc zuerst die Sperre, siehe pointerlockchange
    if (e.code === 'Escape' && !player.pointerLocked) {
      e.stopImmediatePropagation();
      return openMenu(pages.pause);
    }
    if (!player.locked) return;
    if (e.code === 'KeyB') {
      if (mode === 'build') build.cancel();
      mode = mode === 'build' ? 'walk' : 'build';
    } else if (mode === 'walk') {
      if (e.code === 'KeyF') usable()?.run?.();
    } else if (/^Digit[1-8]$/.test(e.code)) choose(Number(e.code[5]) - 1);
    else if (e.code === 'KeyR') build.rotate();
    else if (e.code === 'KeyX') {
      const res = build.sell();
      if (res === 'ok') afterChange();
      else if (res === 'needsWall') warn('Hier hängt noch etwas');
    }
  }, true);
  canvas.addEventListener('mousedown', (e) => {
    if (mode === 'menu') return;
    if (!player.locked) return player.requestLock();
    if (mode !== 'build') return;
    if (e.button === 0) place();
    if (e.button === 2) build.cancel();
  });
  canvas.addEventListener('wheel', (e) => {
    if (mode === 'build' && player.locked && build.item && build.moving === null) choose(category, e.deltaY > 0 ? 1 : -1);
  }, { passive: true });
  document.addEventListener('pointerlockchange', () => {
    if (!player.pointerLocked && mode !== 'menu' && !player.forceActive) openMenu(pages.pause);
  });
  // Musik ab dem ersten Bild. Erlaubt der Browser das nicht (die EXE schon), setzt sie mit dem ersten Klick oder Tastendruck ein
  if (mode === 'menu') heistAudio.startTitleMusic();
  heistAudio.unlock();

  // ---------- Schleife ----------
  const FIXED = 1 / 60;
  const tick = (dt: number) => {
    if (mode === 'menu') return;
    player.update(dt);
    physics.step();
    if (mode === 'build') build.update(player.eye(), player.lookDir(), player.feet());
  };
  const draw = (dt: number) => {
    if (mode !== 'menu') {
      const building = mode === 'build';
      scene.setGhost(building ? build.ghost : null, building ? build.moving : null);
      scene.setTarget(building ? build.target : null);
      const now = performance.now();
      const bad = building && build.ghost && build.ghost.result !== 'ok' ? BUILD_TEXT[build.ghost.result] : '';
      const text = now < warnUntil ? warning : building ? bad : usable()?.text ?? '';
      setText(useEl, text);
      useEl.classList.toggle('no', text !== '' && (now < warnUntil || building));
      setText(moneyEl, cash(campaign.balance));
      drawBuildBar();
    }
    scene.render(dt);
  };
  showSelf();
  loader.progress(0.5);
  await nextPaint();
  await scene.prepare();
  void loader.done().then(() => mode === 'menu' && heistAudio.startTitleMusic());
  let last = performance.now();
  let acc = 0;
  scene.renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    for (acc += dt; acc >= FIXED; acc -= FIXED) tick(FIXED);
    draw(dt);
  });

  menu.show(pages.start);
  // Nach einem Einsatz oder Neuladen gleich weiter zum Solo-Menü
  if (sessionStorage.getItem(TITLE_ENTERED_KEY) === '1') menu.push(pages.hub);
  (window as unknown as Record<string, unknown>).__hq = {
    campaign, scene, player, physics, menu, build,
    get mode() {
      return mode;
    },
    step: (n = 1) => {
      for (let i = 0; i < n; i++) tick(FIXED);
      draw(FIXED);
    },
  };
}
