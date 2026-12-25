import { WEB } from '../edition';
import { en, num, setLang } from '../i18n/lang';
import {
  buy, hasItem, heatArrivalPenalty, isMissionUnlocked, MAX_HEAT, ALL_HEISTS, setDifficulty, SHOP_ITEMS, toggleEquip, unlockHint, type CampaignState,
} from '../core/campaign';
import { buyPart, itemsFor, ownsPart, wearPart, type CharacterFit, type CharacterSlot } from '../core/character';
import { dailyDoneToday, dateKey } from '../core/daily';
import { DIFFICULTIES, type Difficulty } from '../core/difficulty';
import {
  activeLayout, buyHq, buyVehicle, furnitureById, HEADQUARTERS, hqPerks, MATERIALS, newLayout, paint, selectHq, selectVehicle, setDisplay, displayed, VEHICLES,
  type HqDef, type HqLayout, type HqPerks, type Surface, type VehicleId,
} from '../core/headquarters';
import { levelOf, titleOf } from '../core/level';
import { gateOf, gateOpen } from '../core/levelgate';
import { modeLabel, runsOf, SPECIAL_REWARD, specialFor, specialKey, type Special, type SpecialKind } from '../core/specials';
import { chapterOf, STORY } from '../core/story';
import { nextGoal, unlockNames } from '../core/unlocks';
import type { MissionDefinition } from '../core/mission';
import { SUBTITLES, type Subtitles } from '../core/settings';
import { MODES, HEIST_CLASSES } from '../core/modes';
import { weaponById, WEAPONS } from '../core/weapons';
import { isLoopback, joinUrlFrom } from '../net/address';
import { GameSearch } from '../net/gamesearch';
import { lastMatch } from '../net/resume';
import { desktop, isFullscreen } from '../desktop';
import { DEMO, DEMO_HEISTS } from '../edition';
import { createLegal } from './legal';
import { getQualityPreset, setQualityLevel, type QualityLevel } from '../render/quality';
import { cash, esc, type Menu, type MenuEntry, type MenuPage } from './menu';
import { inExe, quitExe } from './exe';
import { loader } from './loader';
import { Coach } from './coach';
import { createRecords } from './records';
import { ACTIONS } from '../core/keymap';
import { actionKey, captureKey, capturing, keysChanged, resetKeys, shownKey } from '../input/keys';
import { getUserSettings, KEYBINDINGS, updateUserSettings } from './settings';

/** Alle Seiten des Hauptmenüs (Ausbau E2/E3). Anzeige und Bedienung: `menu.ts`, Ablauf und 3D: `src/hq.ts`. */

export const PLAYER_NAME_KEY = 'vaultprotocol.koopName';

export interface MenuHost {
  campaign: CampaignState;
  missions: Record<string, MissionDefinition>;
  menu: Menu;
  save(): void;
  /** Schnellstart: jede Karte, jeder Modus. */
  quick(): void;
  /** Eigene Figur im aktiven Hauptquartier zeigen. */
  showSelf(): void;
  /** Gebäude oder Anstrich zur Ansicht. */
  preview(hq: HqDef, layout: HqLayout): void;
  showVehicle(id: VehicleId): void;
  /** Figur in anderer Kleidung zeigen. */
  showFit(fit: CharacterFit): void;
  walk(): void;
  build(): void;
  start(missionId: string, daily: boolean, quick?: { special: { kind: SpecialKind; key: string } }): void;
  /** Ausgestellte Waffen haben sich geändert. */
  redisplay?(): void;
  /** Planungstafel für diese Mission öffnen. */
  plan(missionId: string): void;
  /** Waffenkammer (null, solange es sie nicht gibt). */
  armory: (() => void) | null;
  resetCampaign(): void;
}

/** Zeilen der Spielsuche: Gastgeber, Spielerzahl, Karte. Auch die Lobby benutzt sie, solange man dort allein sitzt. */
export function gameEntries(search: GameSearch, missions: Record<string, MissionDefinition>, open: (url: string) => void): MenuEntry[] {
  if (search.games.length === 0) {
    const text = search.works === false
      ? '<h2>Keine Suche möglich</h2><p>Dieser Server kann nicht suchen. Tritt mit der Adresse des Gastgebers bei.</p>'
      : '<h2>Noch kein Spiel gefunden</h2><p>Die Liste füllt sich von selbst, sobald jemand im selben WLAN ein Spiel eröffnet.</p><p>Bleibt sie leer, obwohl ein Freund wartet: Beide müssen im selben WLAN sein, und Windows muss dem Spiel auf beiden PCs den Zugriff im Netzwerk erlauben.</p>';
    return [{ label: search.works === false ? 'Suche nicht verfügbar' : 'Suche Spiele', value: search.works === false ? '' : '…', detail: text }];
  }
  return search.games.map((g): MenuEntry => {
    const full = g.players >= g.max;
    const other = !search.canJoin(g);
    const map = missions[g.mission]?.name ?? 'Karte offen';
    return {
      label: g.host,
      value: `${g.players} von ${g.max}${full ? ', voll' : other ? ', andere Version' : g.running ? ', im Einsatz' : ''}`,
      disabled: full || other,
      action: () => open(search.joinUrl(g)),
      detail: `<h2>Spiel von ${esc(g.host)}</h2><p>${g.players} von ${g.max} Spielern<br>Karte: ${esc(map)}${g.locked ? '<br>Mit Passwort' : ''}</p>${other ? '<p>Dein Freund hat eine andere Spielversion. Bringt beide Spiele auf denselben Stand.</p>' : full ? '<p>Gerade ist kein Platz frei.</p>'
        : g.running ? '<p>Die Crew ist im Einsatz. Du kommst dazu, sobald er vorbei ist.</p>' : '<p>Klicken zum Beitreten.</p>'}${search.sameVersion(g) || other ? '' : '<p>Der Gastgeber hat eine andere Fassung. Du spielst dann mit seiner, dein Geld und deine Waffen von hier sind dort nicht dabei.</p>'}`,
    };
  });
}

const BIG_PURCHASE = 100000;

/** Verständlicher Satz zu einem gescheiterten Kauf. */
const missing = (price: number, balance: number) => `Es fehlen ${cash(price - balance)}`;

export function perkLines(p: Partial<HqPerks>): string[] {
  const out: string[] = [];
  if (p.planRoutes) out.push('Rundgänge der Wachen auf dem Einsatzplan');
  if (p.cameraBlackout) out.push(`Kameras in den ersten ${p.cameraBlackout} s aus`);
  if (p.bonusHealth) out.push(`${p.bonusHealth} zusätzliche Lebenspunkte`);
  if (p.policeDelay) out.push(`Polizei kommt ${p.policeDelay} s später`);
  if (p.attachmentDiscount) out.push(`Aufsätze ${Math.round(p.attachmentDiscount * 100)} % günstiger`);
  if (p.fence) out.push(`Hehler zahlt ${Math.round(p.fence * 100)} % mehr`);
  if (p.getawayDelay && p.getawayDelay < 0) out.push(`Fluchtwagen ${-p.getawayDelay} s schneller`);
  return out;
}

const list = (lines: string[]) => (lines.length ? `<ul>${lines.map((l) => `<li>${l}</li>`).join('')}</ul>` : '');

/** Höchstmögliche Beute einer Mission (vor dem Anteil des Hehlers). */
export function lootTotal(m: MissionDefinition): number {
  return m.interactables.reduce((sum, i) => sum + (i.effect.loot ?? 0) + (i.effect.spawnLoot ?? []).reduce((a, l) => a + l.value, 0), 0);
}

/** Einsatzplan: Grundriss mit Rundgängen der Wachen und Kameras (nur mit Planungstafel). */
export function routeMap(m: MissionDefinition): string {
  const walls = m.blocks.filter((b) => b.kind !== 'floor' && b.kind !== 'prop' && !b.spawnOn && b.size.y > 1);
  if (!walls.length) return '';
  const xs = walls.flatMap((b) => [b.pos.x - b.size.x / 2, b.pos.x + b.size.x / 2]);
  const zs = walls.flatMap((b) => [b.pos.z - b.size.z / 2, b.pos.z + b.size.z / 2]);
  const [x0, x1, z0, z1] = [Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...zs) - 1, Math.max(...zs) + 1];
  const f = (n: number) => n.toFixed(2);
  const unit = Math.max(x1 - x0, z1 - z0) / 100;
  return `<svg viewBox="${f(x0)} ${f(z0)} ${f(x1 - x0)} ${f(z1 - z0)}" style="display:block;width:100%;max-height:34vh;margin-top:12px" role="img" aria-label="Grundriss mit Rundgängen der Wachen">
    ${walls.map((b) => `<rect x="${f(b.pos.x - b.size.x / 2)}" y="${f(b.pos.z - b.size.z / 2)}" width="${f(b.size.x)}" height="${f(b.size.z)}" fill="${b.kind === 'wall' ? '#a5a8ac' : '#5a5d61'}"/>`).join('')}
    ${m.guards.filter((g) => !g.spawnOn).map((g) => `<polyline points="${[...g.waypoints, g.waypoints[0]].filter(Boolean).map((w) => `${f(w.x)},${f(w.z)}`).join(' ')}" fill="none" stroke="#e5341d" stroke-width="${f(unit)}"/><circle cx="${f(g.pos.x)}" cy="${f(g.pos.z)}" r="${f(unit * 1.8)}" fill="#e5341d"/>`).join('')}
    ${(m.cameras ?? []).map((c) => `<rect x="${f(c.pos.x - unit * 1.3)}" y="${f(c.pos.z - unit * 1.3)}" width="${f(unit * 2.6)}" height="${f(unit * 2.6)}" fill="#ffd400"/>`).join('')}
    <circle cx="${f(m.playerStart.x)}" cy="${f(m.playerStart.z)}" r="${f(unit * 1.8)}" fill="#fff"/>
  </svg><p>Rot: Wachen und ihre Rundgänge. Gelb: Kameras. Weiß: Start.</p>`;
}

/** Kurzfassung eines Einsatzes; mit Planungstafel samt Rundgängen der Wachen. */
const amount = (n: number, one: string, many: string): string => (n === 1 ? `eine ${one}` : `${n || 'keine'} ${many}`);

export function missionBrief(m: MissionDefinition, planRoutes: boolean): string {
  return `<p>Beute bis <b>${cash(lootTotal(m))}</b>, ${amount(m.guards.length, 'Wache', 'Wachen')}, ${amount(m.cameras?.length ?? 0, 'Kamera', 'Kameras')}</p>
    ${planRoutes ? routeMap(m) : list(m.objectives.filter((o) => !o.optional).map((o) => esc(o.label)))}`;
}

const SUBTITLE_NAMES: Record<Subtitles, string> = { off: 'Aus', normal: 'Normal', big: 'Groß' };
const PAD_HELP = `<h2>Controller</h2><ul>${[
  ['Sticks', 'Laufen und umsehen'], ['Linken Stick drücken', 'Rennen'], ['RT / LT', 'Schießen / zielen'], ['X', 'Benutzen, sonst nachladen'], ['A / B', 'Springen / ducken'],
  ['Y', 'Nächste Waffe'], ['RB / LB', 'Drohen / Ausrüstung'], ['▲ ▼', 'Hände frei / ablegen'], ['◀ ▶', 'Münze / Störsender'], ['Ansicht / Menü', 'Übersicht / Pause'],
].map(([k, t]) => `<li><b>${k}</b> ${t}</li>`).join('')}</ul>`;

/** Seite „Einstellungen“, im Hauptmenü und im Einsatz dieselbe (dort ohne Konto). */
export function createSettings(menu: Menu, account?: MenuPage): MenuPage {
  const percent = (label: string, get: () => number, set: (v: number) => void): MenuEntry => ({
    label, value: `${Math.round(get() * 100)} %`, adjust: (d) => set(Math.min(1, Math.max(0, Math.round((get() + d * 0.1) * 10) / 10))),
  });
  const volume = (label: string, key: 'master' | 'effects' | 'music') =>
    percent(label, () => getUserSettings().volume[key], (v) => updateUserSettings((p) => ({ ...p, volume: { ...p.volume, [key]: v } })));

  const keyPage: MenuPage = {
    title: 'Tasten',
    dense: true,
    entries: () => [
      ...ACTIONS.map((a): MenuEntry => ({
        label: a.label, value: capturing() === a.id ? 'Taste drücken' : actionKey(a.id),
        action: () => { captureKey(a.id, () => menu.render()); menu.render(); },
        detail: '<h2>Taste ändern</h2><p>Auswählen und dann die neue Taste drücken. Ist sie schon vergeben, tauschen beide. Esc bricht ab.</p>',
      })),
      ...(keysChanged() ? [{ label: 'Alle zurücksetzen', action: () => { resetKeys(); menu.render(); } }] : []),
    ],
  };
  const controls: MenuPage = {
    title: 'Steuerung',
    dense: true,
    entries: () => {
      const s = getUserSettings();
      const keys = `<h2>Tasten</h2><ul>${KEYBINDINGS.map((k) => `<li><b>${esc(k.keys.map(shownKey).join(' / '))}</b> ${esc(k.action)}</li>`).join('')}</ul>`;
      return [
        { label: 'Tasten ändern', action: () => menu.push(keyPage), detail: keys },
        { label: 'Mausempfindlichkeit', value: s.mouseSensitivity.toFixed(1), adjust: (d) => updateUserSettings((p) => ({ ...p, mouseSensitivity: Math.min(3, Math.max(0.2, Math.round((p.mouseSensitivity + d * 0.1) * 10) / 10)) })), detail: keys },
        { label: 'Sichtfeld', value: `${s.fov}°`, adjust: (d) => updateUserSettings((p) => ({ ...p, fov: Math.min(100, Math.max(60, p.fov + d * 5)) })), detail: keys },
        { label: 'Hilfen: Pfeile und Tipps', value: s.help ? 'An' : 'Aus', action: () => { updateUserSettings((p) => ({ ...p, help: !p.help })); if (getUserSettings().help) Coach.reset(); menu.render(); }, detail: '<h2>Hilfen: Pfeile und Tipps</h2><p>Gelbe Pfeile und eine Zielmarke zeigen den nächsten Schritt. Im Einsatz schaltest du sie mit B um.</p>' },
        { label: 'Maus hoch/runter umkehren', value: s.invertY ? 'An' : 'Aus', action: () => { updateUserSettings((p) => ({ ...p, invertY: !p.invertY })); menu.render(); }, detail: keys },
        percent('Kamerawackeln', () => s.shake, (v) => updateUserSettings((p) => ({ ...p, shake: v }))),
        { label: 'Controller: Drehtempo', value: s.padSensitivity.toFixed(1), adjust: (d) => updateUserSettings((p) => ({ ...p, padSensitivity: Math.min(3, Math.max(0.2, Math.round((p.padSensitivity + d * 0.1) * 10) / 10)) })), detail: PAD_HELP },
      ];
    },
  };
  const LEVELS: [QualityLevel, string][] = [['minimal', 'Sehr niedrig'], ['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch']];
  const graphics: MenuPage = {
    title: 'Grafik',
    entries: () => [
      ...LEVELS.map(([level, label]) => ({ label, value: getQualityPreset().level === level ? 'Aktiv' : '', action: () => { setQualityLevel(level); menu.render(); } })),
      ...(desktop ? [{ label: 'Vollbild', value: isFullscreen() ? 'An' : 'Aus', detail: '<h2>Vollbild</h2><p>F11 oder Alt+Enter schaltet jederzeit um.</p>', action: () => { desktop!.setFullscreen(!isFullscreen()); setTimeout(() => menu.render(), 500); } }] : []),
    ],
  };
  const legal = createLegal(menu);
  const sound: MenuPage = { title: 'Ton', dense: true, entries: () => [volume('Gesamt', 'master'), volume('Effekte', 'effects'), volume('Musik', 'music'),
    { label: 'Untertitel', value: SUBTITLE_NAMES[getUserSettings().subtitles], action: () => { updateUserSettings((p) => ({ ...p, subtitles: SUBTITLES[(SUBTITLES.indexOf(p.subtitles) + 1) % SUBTITLES.length] })); menu.render(); } },
  ] };
  return {
    title: 'Einstellungen',
    entries: () => [
      ...(account ? [{ label: 'Konto', action: () => menu.push(account) }] : []),
      { label: 'Steuerung', action: () => menu.push(controls) },
      { label: 'Grafik', action: () => menu.push(graphics) },
      { label: 'Ton', action: () => menu.push(sound) },
      // Der Wechsel lädt die Seite neu, deshalb nur außerhalb eines Einsatzes
      ...(account ? [{ label: 'Über das Spiel', action: () => menu.push(legal) }] : []),
      ...(account ? [{ label: en ? 'Language / Sprache' : 'Sprache / Language', value: en ? 'English' : 'Deutsch', action: () => setLang(en ? 'de' : 'en'), detail: en ? '<h2>Deutsch</h2><p>Das Spiel auf Deutsch umstellen.</p>' : '<h2>English</h2><p>Switch the game to English.</p>' }] : []),
    ],
  };
}

export function createPages(host: MenuHost) {
  const { campaign: c, menu } = host;
  const self = () => host.showSelf();
  const { records, save: savePage } = createRecords(c, menu, self);

  /** Preis oder die Stufe, die noch fehlt. */
  const priceTag = (id: string, price: number): string => (gateOpen(c.xp, id) ? cash(price) : `Stufe ${gateOf(id)}`);
  /** Kauf ausführen; große Beträge einmal nachfragen. */
  const purchase = (name: string, price: number, run: () => string, done: () => void, id = '') => {
    if (!gateOpen(c.xp, id)) return menu.say(`Gibt es ab Stufe ${gateOf(id)}`);
    const go = () => {
      const res = run();
      if (res === 'ok') {
        host.save();
        done();
        menu.say(`${name} gehört dir`);
      } else menu.say(res === 'insufficientFunds' ? missing(price, c.balance) : 'Das geht gerade nicht');
    };
    if (c.balance < price) return menu.say(missing(price, c.balance));
    if (price < BIG_PURCHASE) return go();
    menu.push({
      title: name,
      entries: () => [
        { label: `Kaufen ${cash(price)}`, action: () => { menu.back(); go(); }, detail: `<h2>${esc(name)}</h2><p>Danach bleiben dir ${cash(c.balance - price)}.</p>` },
        { label: 'Nicht kaufen', action: () => menu.back() },
      ],
    });
  };

  // ---------- Einstellungen ----------
  const account: MenuPage = {
    title: 'Konto',
    dense: true,
    entries: () => [
      ...(WEB ? [] : [{ label: 'Name', input: { value: localStorage.getItem(PLAYER_NAME_KEY) ?? '', placeholder: 'Dein Name', maxLength: 20, commit: (v: string) => { localStorage.setItem(PLAYER_NAME_KEY, v.trim()); menu.render(); } } }]),
      { label: 'Spielstand sichern oder laden', action: () => menu.push(savePage) },
      { label: 'Neu anfangen', action: () => menu.push({
        title: 'Neu anfangen',
        entries: () => [
          { label: 'Alles löschen', action: () => host.resetCampaign(), detail: `<h2>Alles löschen</h2><p>Geld (${cash(c.balance)}), Waffen, Hauptquartiere und Rekorde sind dann weg. Das lässt sich nicht rückgängig machen.</p>` },
          { label: 'Behalten', action: () => menu.back() },
        ],
      }) },
    ],
  };
  const settings = createSettings(menu, account);

  // ---------- Missionen ----------
  const missionDetail = (id: string): string => {
    const m = host.missions[id];
    const entry = ALL_HEISTS.find((x) => x.id === id)!;
    const hint = unlockHint(c, id);
    const rec = c.missions[id];
    if (!m) return '';
    const tale = STORY[id];
    return `<h2>${esc(entry.name)}</h2>
      ${tale ? `<p><b>${esc(chapterOf(id)!.title)}</b></p>${hint ? '' : `<p>${esc(tale.intro)}</p>`}` : ''}
      ${hint ? `<p class="no">${esc(hint)}</p>` : ''}
      ${rec?.completed ? `<p>Schon ausgeraubt${c.repeat.missionId === id && c.repeat.count > 0 ? ', die Bank ist gewarnt und zahlt weniger' : ''}</p>` : ''}
      ${missionBrief(m, hqPerks(c.hq).planRoutes)}`;
  };
  const missionPage = (id: string): MenuPage => ({
    title: ALL_HEISTS.find((m) => m.id === id)!.name,
    entries: () => {
      const levels = Object.keys(DIFFICULTIES) as Difficulty[];
      const today = dailyDoneToday(c.daily, dateKey(new Date()), id);
      const detail = missionDetail(id);
      return [
        { label: 'Einsatz starten', action: () => host.start(id, false), detail },
        { label: 'Planen', action: () => host.plan(id), detail },
        { label: 'Härte', value: DIFFICULTIES[c.difficulty].label, detail, adjust: (d) => { setDifficulty(c, levels[(levels.indexOf(c.difficulty) + d + levels.length) % levels.length]); host.save(); } },
        { label: 'Tagesvariante', value: today ? 'Heute erledigt' : '15 % mehr', action: () => host.start(id, true), detail: '<h2>Tagesvariante</h2><p>Heute stehen Schlüssel und Wachen für alle gleich, morgen wieder anders. Der erste Erfolg am Tag bringt 15 % mehr.</p>' },
      ];
    },
  });
  const missions: MenuPage = {
    title: 'Missionen',
    dense: true,
    entries: () => ALL_HEISTS.map((m) => {
      const open = m.playable && isMissionUnlocked(c, m.id) && !!host.missions[m.id];
      return {
        label: m.name, value: !host.missions[m.id] ? 'Vollversion' : !open ? 'Gesperrt' : c.missions[m.id]?.completed ? 'Geschafft' : HEIST_CLASSES[m.cls].label, disabled: !open,
        action: () => menu.push(missionPage(m.id)), detail: missionDetail(m.id), focus: self,
      };
    }),
  };

  // ---------- Überfall des Tages und der Woche ----------
  const today = (kind: SpecialKind): Special => specialFor(kind, specialKey(kind, new Date()));
  const specialDetail = (s: Special): string => {
    const runs = runsOf(c.specials, s);
    const [gift, m] = [SPECIAL_REWARD[s.kind], host.missions[s.missionId]];
    const line = (label: string, value: string) => `<li style="display:flex;justify-content:space-between;gap:24px"><span>${label}</span><b>${value}</b></li>`;
    return `<h2>${esc(m?.name ?? '')}</h2><p>${esc(MODES[s.mode].desc)}</p>
      <ul>${line('Modus', modeLabel(s))}${line('Härte', DIFFICULTIES[s.difficulty].label)}${line('Waffen', s.guns.map((g) => esc(weaponById(g)!.name)).join(', '))}${line('Erster Erfolg', c.specials[s.kind].key === s.key && c.specials[s.kind].paid ? 'Belohnung erhalten' : `${cash(gift.cash)}, ${gift.xp} Punkte`)}</ul>
      ${runs.length ? `<p>Deine besten Versuche</p><ul>${runs.map((r, i) => line(`${i + 1}. ${Math.floor(r.time / 60)}:${String(r.time % 60).padStart(2, '0')}${r.ghost ? ', unbemerkt' : ''}`, `${num(r.points)} Punkte`)).join('')}</ul>` : '<p>Noch kein Erfolg. Es zählen Beute, Tempo und Unauffälligkeit.</p>'}`;
  };
  const specials: MenuPage = {
    title: 'Tagesüberfall',
    entries: () => (['tag', 'woche'] as const).map((kind) => {
      const s = today(kind);
      return { label: kind === 'tag' ? 'Heute' : 'Diese Woche', value: HEIST_CLASSES[ALL_HEISTS.find((m) => m.id === s.missionId)!.cls].label, detail: specialDetail(s), focus: self,
        action: () => host.start(s.missionId, false, { special: { kind, key: s.key } }) };
    }),
  };

  // ---------- Ausrüstung ----------
  const tools: MenuPage = {
    title: 'Werkzeug',
    dense: true,
    entries: () => SHOP_ITEMS.map((it) => {
      const own = hasItem(c, it.id);
      const on = c.equipped.includes(it.id) && own;
      return {
        label: it.name,
        value: it.consumable && own ? `${c.stock[it.id]} Stück` : !own ? priceTag(it.id, it.price) : on ? 'Dabei' : 'Zu Hause',
        detail: `<h2>${esc(it.name)}</h2><p>${esc(it.desc)}</p><p>${it.consumable ? `Enter kauft ${it.packSize} Stück für ${cash(it.price)}.` : own ? `Enter ${on ? 'lässt es zu Hause' : 'nimmt es mit'}.` : `Enter kauft es für ${cash(it.price)}.`}</p>`,
        action: () => {
          if (own && !it.consumable) {
            toggleEquip(c, it.id);
            host.save();
            menu.render();
          } else purchase(it.name, it.price, () => buy(c, it.id), () => menu.render(), it.id);
        },
      };
    }),
  };

  // ---------- Figur ----------
  const SLOTS: [CharacterSlot, string][] = [['mask', 'Maske'], ['outfit', 'Kleidung'], ['accent', 'Abzeichen'], ['shoes', 'Schuhe'], ['gloves', 'Handschuhe'], ['back', 'Rücken']];
  const fitName = (slot: CharacterSlot) => itemsFor(slot).find((i) => i.id === c.character.fit[slot])?.name ?? '';
  const partPage = (slot: CharacterSlot, title: string): MenuPage => ({
    title,
    dense: true,
    entries: () => itemsFor(slot).map((it) => {
      const own = ownsPart(c.character, it.id);
      return {
        label: it.name, value: c.character.fit[slot] === it.id ? 'Angezogen' : own ? 'Anziehen' : priceTag(it.id, it.price),
        focus: () => host.showFit({ ...c.character.fit, [slot]: it.id }),
        detail: `<h2>${esc(it.name)}</h2><p>${esc(it.desc)}</p>`,
        action: () => {
          if (own) {
            wearPart(c.character, it.id);
            host.save();
            menu.render();
          } else purchase(it.name, it.price, () => buyPart(c, c.character, it.id), () => menu.render(), it.id);
        },
      };
    }),
  });
  const figure: MenuPage = {
    title: 'Figur',
    dense: true,
    entries: () => SLOTS.map(([slot, label]) => ({ label, value: fitName(slot), action: () => menu.push(partPage(slot, label)), focus: self })),
  };

  // ---------- Hauptquartier ----------
  const buildings: MenuPage = {
    title: 'Gebäude',
    dense: true,
    entries: () => HEADQUARTERS.map((h) => {
      const own = c.hq.owned.includes(h.id);
      return {
        label: h.name, value: c.hq.active === h.id ? 'Hier wohnst du' : own ? 'Einziehen' : cash(h.price),
        focus: () => host.preview(h, c.hq.layouts[h.id] ?? newLayout()),
        detail: `<h2>${esc(h.name)}</h2><p>${esc(h.desc)}</p><p>${h.w / 2} × ${h.d / 2} m</p>${h.special ? `<p><b>${esc(h.special.name)}</b></p>${list(perkLines(h.special.perks))}` : ''}`,
        action: () => {
          if (own) {
            selectHq(c.hq, h.id);
            host.save();
            menu.say(`Du wohnst jetzt hier: ${h.name}`);
          } else purchase(h.name, h.price, () => buyHq(c, c.hq, h.id), () => menu.render());
        },
      };
    }),
  };
  const vehicles: MenuPage = {
    title: 'Fluchtwagen',
    dense: true,
    entries: () => VEHICLES.map((v) => {
      const own = c.hq.vehicles.includes(v.id);
      return {
        label: v.name, value: c.hq.vehicle === v.id ? 'Im Einsatz' : own ? 'Nehmen' : cash(v.price), focus: () => host.showVehicle(v.id),
        detail: `<h2>${esc(v.name)}</h2><p>${esc(v.desc)}</p><p>Nach dem Alarm da in <b>${v.delay} s</b></p>`,
        action: () => {
          if (own) {
            selectVehicle(c.hq, v.id);
            host.save();
            menu.render();
          } else purchase(v.name, v.price, () => buyVehicle(c, c.hq, v.id), () => menu.render());
        },
      };
    }),
  };
  const SURFACES: [Surface, string][] = [['wall', 'Wände'], ['floor', 'Boden'], ['roof', 'Decke']];
  const paintPage = (surface: Surface, title: string): MenuPage => ({
    title,
    dense: true,
    entries: () => {
      const layout = activeLayout(c.hq);
      const hq = HEADQUARTERS.find((h) => h.id === c.hq.active)!;
      return MATERIALS.filter((m) => m.surfaces.includes(surface)).map((m) => {
        const own = m.price === 0 || c.hq.materials.includes(`${surface}:${m.id}`);
        return {
          label: m.name, value: layout.paint[surface] === m.id ? 'Aufgetragen' : own ? 'Gehört dir' : cash(m.price),
          focus: () => host.preview(hq, { ...layout, paint: { ...layout.paint, [surface]: m.id } }),
          action: () => purchase(m.name, own ? 0 : m.price, () => paint(c, c.hq, surface, m.id), () => menu.render()),
        };
      });
    },
  });
  const decorate: MenuPage = {
    title: 'Einrichten',
    entries: () => [
      { label: 'Möbel aufstellen', action: () => host.build(), focus: self },
      ...SURFACES.map(([s, label]): MenuEntry => ({ label, action: () => menu.push(paintPage(s, label)), focus: self })),
    ],
  };
  /** Waffe für Vitrine, Podest oder Wandhalter aussuchen. */
  const display = (uid: number, done: () => void): MenuPage => {
    const item = () => activeLayout(c.hq).items.find((i) => i.uid === uid);
    const def = furnitureById(item()?.item ?? '');
    const places = def?.places ?? 1;
    const shown = () => (item() ? displayed(item()!) : []);
    const owned = WEAPONS.filter((w) => c.arsenal.weapons[w.id]).map((w) => w.id as string);
    const fits = owned.filter((id) => def?.id !== 'messerbrett' || weaponById(id)!.cls === 'melee');
    const info = `<h2>${esc(def?.name ?? '')}</h2><p>Das Ausstellen nimmt dir die Waffe nicht weg.</p>`;
    const choose = (place: number, after: () => void): MenuPage => ({
      title: places > 1 ? `Platz ${place + 1}` : 'Ausstellen',
      dense: true,
      ...(places > 1 ? {} : { onBack: done }),
      entries: () => {
        const set = (id: string | null) => {
          setDisplay(c.hq, uid, id, owned, place);
          host.save();
          host.redisplay?.();
          after();
        };
        return [
          ...fits.map((id): MenuEntry => ({ label: weaponById(id)!.name, value: shown()[place] === id ? 'Ausgestellt' : '', action: () => set(id), detail: info })),
          { label: 'Leer lassen', action: () => set(null), detail: fits.length ? info : `${info}<p>Du hast noch nichts, was hierher passt.</p>` },
        ];
      },
    });
    if (places === 1) return choose(0, done);
    return {
      title: def!.name,
      dense: true,
      onBack: done,
      entries: () => [
        ...shown().map((id, i): MenuEntry => ({ label: `Platz ${i + 1}`, value: id ? weaponById(id)!.name : 'Leer', action: () => menu.push(choose(i, () => menu.back())), detail: info })),
        { label: 'Alle Plätze füllen', action: () => {
          // Noch nicht Ausgestelltes der Reihe nach in die leeren Plätze
          const rest = fits.filter((id) => !shown().includes(id));
          shown().forEach((id, i) => !id && rest.length && setDisplay(c.hq, uid, rest.shift()!, owned, i));
          host.save();
          host.redisplay?.();
          menu.render();
        }, detail: info },
      ],
    };
  };

  // ---------- Koop ----------
  const go = (query: string) => void loader.leave('Koop', () => (location.href = `${location.origin}${location.pathname}${query}`));
  const joinEntry = (hint: string, label = 'Beitreten'): MenuEntry => ({
    label,
    detail: hint,
    input: { value: '', placeholder: '192.168.1.23', maxLength: 120, commit: (v) => {
      if (!v.trim()) return;
      const url = joinUrlFrom(v);
      if (!url) return menu.say('Das ist keine gültige Adresse');
      if (!desktop) return void loader.leave('Koop', () => (location.href = url));
      // Im eigenen Programm rechnet immer das eigene Spiel: vorher nachsehen, ob beide dieselbe Fassung haben
      const address = new URL(url).host;
      menu.say('Verbinde …');
      void desktop.probe(address).then((r) => (r === 'same' ? go(`?koop&server=${address}`) : menu.say(r === 'other' ? 'Dein Freund hat eine andere Spielversion' : 'Unter dieser Adresse antwortet kein Spiel')));
    } },
  });
  const server: MenuPage = {
    title: 'Internet',
    entries: () => [
      { label: 'Server eröffnen', action: () => go('?koop&mode=server'), detail: '<h2>Server eröffnen</h2><p>Für Freunde außerhalb deines WLANs. Du setzt gleich ein Passwort und gibst im Router Port 8080 (TCP) für diesen PC frei.</p><p>Die Verbindung ist nicht verschlüsselt: nimm ein Passwort, das du sonst nirgends benutzt.</p>' },
      joinEntry('<h2>Beitreten</h2><p>Öffentliche Adresse des Gastgebers eintippen und Enter drücken. Danach fragt der Server nach dem Passwort.</p>'),
    ],
  };
  // Spielsuche: alle offenen Spiele im selben WLAN
  const search = new GameSearch(() => {
    if (menu.current === koop) menu.refresh();
    else search.stop();
  });
  const koop: MenuPage = {
    title: 'Mit Freunden',
    entries: () => {
      search.start();
      const local = isLoopback(location.hostname);
      return [
        ...gameEntries(search, host.missions, (url) => void loader.leave('Koop', () => (location.href = url))),
        { label: local ? 'Eigenes Spiel eröffnen' : 'Diesem Gastgeber beitreten', action: () => go('?koop'), focus: self, detail: local
          ? '<h2>Eigenes Spiel eröffnen</h2><p>Du bist der Gastgeber. Deine Freunde sehen dein Spiel in ihrer Liste und treten mit einem Klick bei.</p>' + (desktop?.steam ? '<p>Wer nicht im selben WLAN ist, kommt über eine Steam-Einladung dazu.</p>' : '')
          : `<h2>Beitreten</h2><p>Du bist mit ${esc(location.host)} verbunden.</p>` },
        { label: 'Dein Name', detail: '<h2>Dein Name</h2><p>So sehen dich deine Freunde in der Liste und im Spiel.</p>', input: {
          value: localStorage.getItem(PLAYER_NAME_KEY) ?? '', placeholder: 'Eintippen', maxLength: 20, commit: (v) => {
            localStorage.setItem(PLAYER_NAME_KEY, v.trim());
            setTimeout(() => menu.refresh());
          },
        } },
        joinEntry('<h2>Mit Adresse beitreten</h2><p>Falls ein Spiel nicht in der Liste steht: Der Gastgeber sieht seine Adresse in der Lobby. Hier eintippen und Enter drücken.</p>', 'Adresse eingeben'),
        ...(local && !desktop?.steam ? [{ label: 'Über das Internet', action: () => menu.push(server), detail: '<h2>Über das Internet</h2><p>Deine Freunde spielen von woanders mit, geschützt durch ein Passwort.</p>' }] : []),
      ];
    },
  };

  // ---------- Start ----------
  const back = lastMatch(localStorage, Date.now(), desktop?.run);
  const hubEntries = (): MenuEntry[] => [
    { label: 'Missionen', action: () => menu.push(missions), focus: self },
    { label: 'Hauptquartier', action: () => host.walk(), focus: self },
    { label: 'Einrichten', action: () => menu.push(decorate), focus: self },
    ...(host.armory ? [{ label: 'Waffenkammer', action: host.armory, focus: self }] : []),
    { label: 'Figur', action: () => menu.push(figure), focus: self },
    { label: 'Werkzeug', action: () => menu.push(tools), focus: self },
    { label: 'Fluchtwagen', action: () => menu.push(vehicles), focus: self },
    { label: 'Gebäude', action: () => menu.push(buildings), focus: self },
    { label: 'Akten', action: () => menu.push(records), focus: self },
    { label: 'Einstellungen', action: () => menu.push(settings), focus: self },
  ];
  const hub: MenuPage = { title: 'Karriere', entries: hubEntries };
  /** Esc beim Herumlaufen: dasselbe Menü, Esc führt zurück ins Hauptquartier. */
  const pause: MenuPage = { title: 'Pause', entries: () => [...hubEntries(), { label: 'Hauptmenü', action: () => { menu.show(start); }, focus: self }], onBack: () => host.walk() };
  const start: MenuPage = {
    title: 'Vault<br>Protocol',
    entries: () => [
      ...(back && !WEB ? [{ label: 'Zurück ins Spiel', action: () => { const q = back.query; go(q); }, focus: self, detail: `<h2>Zurück ins Spiel</h2><p>${esc(host.missions[back.mission]?.name ?? '')}</p><p>Dein Platz in der Crew ist noch frei, solange der Einsatz läuft.</p>` }] : []),
      { label: 'Schnellstart', action: () => host.quick(), focus: self, detail: '<h2>Schnellstart</h2><p>Karte und Spielart aussuchen, sofort loslegen. Alles ist freigeschaltet und geliehen.</p>' },
      ...(WEB ? [] : [{ label: 'Mit Freunden', action: () => menu.push(koop), focus: self, detail: '<h2>Mit Freunden</h2><p>Zeigt alle offenen Spiele in deinem WLAN. Bis zu vier Spieler.</p>' }]),
      ...(DEMO ? [] : [{ label: 'Tagesüberfall', value: runsOf(c.specials, today('tag')).length ? 'Geschafft' : '', action: () => menu.push(specials), focus: self, detail: '<h2>Tagesüberfall</h2><p>Heute und diese Woche gelten für alle dieselben Regeln. Schaffst du mehr Punkte als beim letzten Mal?</p>' }]),
      { label: 'Karriere', action: () => menu.push(hub), focus: self, detail: '<h2>Karriere</h2><p>Geld verdienen, Waffen und Ausrüstung kaufen, dein Hauptquartier ausbauen.</p>' },
      { label: 'Einstellungen', action: () => menu.push(settings), focus: self },
      ...(DEMO ? [{ label: 'Vollversion', action: () => desktop?.store?.(), focus: self, detail: `<h2>Vollversion</h2><p>${ALL_HEISTS.length} Überfälle, davon ${ALL_HEISTS.length - DEMO_HEISTS.length} neue: Casino, Bundesreserve, Datenbunker, Grandhotel und mehr. Dazu jeden Tag ein neuer Überfall.</p><p>Dein Spielstand aus der Demo geht mit.</p>${desktop?.store ? '<p>Enter öffnet die Shop-Seite.</p>' : ''}` }] : []),
      ...(desktop || inExe ? [{ label: 'Beenden', action: () => (desktop ? desktop.quit() : quitExe()), focus: self }] : []),
    ],
  };
  menu.status = () => {
    const name = localStorage.getItem(PLAYER_NAME_KEY)?.trim();
    const wait = heatArrivalPenalty(c);
    const lv = levelOf(c.xp);
    const goal = nextGoal(c.xp);
    return `${WEB ? '' : name ? esc(name) : 'Ohne Namen'}<b>${cash(c.balance)}</b>Stufe ${lv}, ${titleOf(lv)}<br>${goal ? `<small>Noch ${goal.missing} Punkte bis Stufe ${goal.level}${goal.unlocks.length ? `:<br>${esc(unlockNames(goal.unlocks))}` : ''}</small><br>` : ''}${c.heat > 0 ? `Fahndung ${c.heat} von ${MAX_HEAT}${wait ? `, Polizei ${wait} s früher` : ''}` : ''}`;
  };
  return { start, hub, pause, missions, display };
}
