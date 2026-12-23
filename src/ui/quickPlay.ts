import './quickPlay.css';
import { ALL_HEISTS, heistById } from '../core/campaign';
import { DIFFICULTIES, type Difficulty } from '../core/difficulty';
import type { MissionDefinition } from '../core/mission';
import { HEIST_CLASSES, isHeistMode, MODES, type HeistClass, type HeistMode } from '../core/modes';
import { WEAPONS, isMelee, weaponById, type WeaponId } from '../core/weapons';
import { cash, esc } from './menu';

/**
 * Schnellstart: eigene Figur in der Mitte, rechts Karte, Modus und Härte, darunter „Spielen“.
 * Die Kartenauswahl (`openMapPicker`) nutzt auch der Gastgeber im Koop.
 */
export interface QuickChoice {
  mission: string;
  mode: HeistMode;
  /** Zwei Schusswaffen und ein Messer; null = keine. Ohne Angabe die eigene Ausrüstung. */
  guns?: (WeaponId | null)[];
}

const PICTURES = import.meta.glob<string>('../assets/maps/*.webp', { eager: true, query: '?url', import: 'default' });
export const mapPicture = (id: string): string => PICTURES[`../assets/maps/${id}.webp`] ?? '';

const LAST_KEY = 'vaultprotocol.quick';

export function lastChoice(missions: Record<string, MissionDefinition>): QuickChoice {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_KEY) ?? '{}') as Partial<QuickChoice>;
    return { mission: v.mission && missions[v.mission] ? v.mission : ALL_HEISTS[0].id, mode: isHeistMode(v.mode) ? v.mode : 'klassisch', guns: Array.isArray(v.guns) && v.guns.length === 3 && v.guns.every((g) => g === null || weaponById(g)) && v.guns[0] ? v.guns : undefined };
  } catch {
    return { mission: ALL_HEISTS[0].id, mode: 'klassisch' };
  }
}
const remember = (c: QuickChoice) => localStorage.setItem(LAST_KEY, JSON.stringify(c));

export const lootSum = (m: MissionDefinition): number =>
  m.interactables.reduce((a, i) => a + (i.effect.loot ?? 0) + (i.effect.spawnLoot?.reduce((b, l) => b + l.value, 0) ?? 0), 0);

const LEVELS = Object.keys(DIFFICULTIES) as Difficulty[];
const MODE_IDS = Object.keys(MODES) as HeistMode[];
const cycle = <T>(list: readonly T[], v: T, d: number): T => list[(list.indexOf(v) + d + list.length) % list.length];

const facts = (id: string, m: MissionDefinition): string => {
  const e = heistById(id)!;
  return `etwa ${e.minutes} Minuten, Beute bis ${cash(lootSum(m))}`;
};
const picture = (id: string): string => (mapPicture(id) ? `<img src="${mapPicture(id)}" alt="" draggable="false">` : '<span class="qp-nopic"></span>');

/** Fenster über dem Menü; Esc schließt. Liefert das Element und die Schließfunktion. */
function overlay(cls: string, onEsc: () => void): { root: HTMLElement; close(): void } {
  const root = document.createElement('div');
  root.className = `qp ${cls}`;
  const key = (e: KeyboardEvent) => {
    if (e.code !== 'Escape' || e.repeat || root.nextElementSibling?.classList.contains('qp')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    onEsc();
  };
  window.addEventListener('keydown', key, true);
  document.body.appendChild(root);
  return { root, close: () => (window.removeEventListener('keydown', key, true), root.remove()) };
}

export const quickPlayOpen = (): boolean => !!document.querySelector('.qp');

/** Karten als Bilder, nach Klassen gefiltert, darunter die Modi. */
export function openMapPicker(o: {
  missions: Record<string, MissionDefinition>;
  choice: QuickChoice;
  /** Hinweis auf der Karte, z. B. wenn mit Leihausrüstung gespielt wird. */
  note?: (id: string) => string;
  onPick: (c: QuickChoice) => void;
  onClose?: () => void;
}): void {
  const choice = { ...o.choice };
  let tab: HeistClass | 'alle' = 'alle';
  const done = () => {
    win.close();
    remember(choice);
    o.onPick(choice);
    o.onClose?.();
  };
  const win = overlay('qp-pick', () => {
    win.close();
    o.onClose?.();
  });
  const tabs: [HeistClass | 'alle', string][] = [['alle', 'Alle'], ...(Object.entries(HEIST_CLASSES) as [HeistClass, { label: string }][]).map(([k, v]): [HeistClass, string] => [k, v.label])];
  const draw = () => {
    const list = ALL_HEISTS.filter((h) => o.missions[h.id] && (tab === 'alle' || h.cls === tab));
    const top = win.root.querySelector('.qp-grid')?.scrollTop ?? 0;
    const m = o.missions[choice.mission];
    win.root.innerHTML = `
      <header><h1>Karte und Modus</h1><nav role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === tab}" data-tab="${k}">${l}</button>`).join('')}</nav></header>
      <p class="qp-class">${esc(tab === 'alle' ? 'Alle Überfälle, von der Tankstelle bis zur Bundesreserve.' : HEIST_CLASSES[tab].desc)}</p>
      <div class="qp-grid">${list.map((h) => {
        const note = o.note?.(h.id) ?? '';
        return `<button type="button" class="qp-card" data-map="${h.id}" aria-pressed="${h.id === choice.mission}">${picture(h.id)}<strong>${esc(h.name)}</strong><span><b>${HEIST_CLASSES[h.cls].label}</b> ${h.minutes} Min.${note ? `<i>${esc(note)}</i>` : ''}</span></button>`;
      }).join('')}</div>
      <div class="qp-modes" role="group" aria-label="Modus">${MODE_IDS.map((k) => `<button type="button" data-mode="${k}" aria-pressed="${k === choice.mode}"><strong>${MODES[k].label}</strong><span>${esc(MODES[k].desc)}</span>${MODES[k].bonus ? `<b>${Math.round(MODES[k].bonus * 100)} % mehr Beute</b>` : ''}</button>`).join('')}</div>
      <footer><button type="button" data-back>Zurück</button><p><strong>${esc(heistById(choice.mission)!.name)}</strong> ${facts(choice.mission, m)}</p><button type="button" class="qp-go" data-ok>Übernehmen</button></footer>`;
    win.root.querySelector('.qp-grid')!.scrollTop = top;
  };
  win.root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const { map, tab: t, mode } = b.dataset;
    if ('back' in b.dataset) {
      win.close();
      return o.onClose?.();
    }
    if ('ok' in b.dataset) return done();
    if (map) choice.mission = map;
    if (t) tab = t as typeof tab;
    if (isHeistMode(mode)) choice.mode = mode;
    const key = map ? `[data-map="${map}"]` : t ? `[data-tab="${t}"]` : `[data-mode="${mode}"]`;
    draw();
    win.root.querySelector<HTMLElement>(key)?.focus({ preventScroll: true });
  });
  win.root.addEventListener('dblclick', (e) => (e.target as HTMLElement).closest('[data-map]') && done());
  win.root.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.code];
    const cards = [...win.root.querySelectorAll<HTMLElement>('.qp-card')];
    const at = cards.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const cols = getComputedStyle(win.root.querySelector('.qp-grid')!).gridTemplateColumns.split(' ').length;
    const d = step ?? { ArrowDown: cols, ArrowUp: -cols }[e.code];
    if (!d) return;
    e.preventDefault();
    cards[Math.min(cards.length - 1, Math.max(0, at + d))].focus();
  });
  draw();
  win.root.querySelector<HTMLElement>(`[data-map="${choice.mission}"]`)?.focus();
}

/** Der Schnellstart-Bildschirm. */
export function openQuickPlay(o: {
  missions: Record<string, MissionDefinition>;
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  /** Noch nicht freigeschaltet: Einsatz läuft mit Leihausrüstung und ohne Wertung. */
  lent: (id: string) => boolean;
  /** Waffen aus der eigenen Ausrüstung, Vorgabe für die Auswahl. */
  carried: readonly WeaponId[];
  onPlay: (c: QuickChoice) => void;
  onClose: () => void;
}): void {
  let choice = lastChoice(o.missions);
  const GUNS = WEAPONS.filter((w) => !isMelee(w.id)).map((w) => w.id);
  const KNIVES = WEAPONS.filter((w) => isMelee(w.id)).map((w) => w.id);
  const mine = (): (WeaponId | null)[] => {
    const g = o.carried.filter((id) => !isMelee(id));
    return [g[0] ?? GUNS[0], g[1] ?? null, o.carried.find((id) => isMelee(id)) ?? null];
  };
  const guns = (): (WeaponId | null)[] => choice.guns ?? mine();
  let difficulty = o.difficulty;
  const win = overlay('qp-lobby', () => {
    win.close();
    o.onClose();
  });
  const pick = () => openMapPicker({
    missions: o.missions, choice, note: (id) => (o.lent(id) ? 'Leihausrüstung' : ''),
    onPick: (c) => {
      choice = c;
      draw();
    },
    onClose: () => win.root.querySelector<HTMLElement>('[data-play]')?.focus(),
  });
  const row = (label: string, value: string, key: string) =>
    `<div class="qp-row"><span>${label}</span><button type="button" data-step="${key}" data-d="-1" aria-label="${label} zurück">−</button><b>${esc(value)}</b><button type="button" data-step="${key}" data-d="1" aria-label="${label} weiter">+</button></div>`;
  const draw = () => {
    const e = heistById(choice.mission)!;
    win.root.innerHTML = `
      <button type="button" class="qp-back" data-back>Zurück</button>
      <section>
        <button type="button" class="qp-map" data-pick>${picture(choice.mission)}<em>${HEIST_CLASSES[e.cls].label}</em><strong>${esc(e.name)}</strong><span>${facts(choice.mission, o.missions[choice.mission])}</span><i>Karte wechseln</i></button>
        ${row('Modus', MODES[choice.mode].label, 'mode')}
        ${row('Härte', DIFFICULTIES[difficulty].label, 'level')}
        ${guns().map((g, i) => row(['Waffe 1', 'Waffe 2', 'Messer'][i], g ? weaponById(g)!.name : 'Keine', `gun${i}`)).join('')}
        <p>${esc(MODES[choice.mode].desc)}${o.lent(choice.mission) ? ' <b>Noch nicht freigeschaltet: Du bekommst die Ausrüstung geliehen und behältst ein Viertel der Beute, höchstens 20.000 $.</b>' : ''}</p>
        <button type="button" class="qp-go" data-play>Spielen</button>
      </section>`;
  };
  win.root.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    if ('back' in b.dataset) {
      win.close();
      return o.onClose();
    }
    if ('pick' in b.dataset) return pick();
    if ('play' in b.dataset) {
      remember(choice);
      return o.onPlay({ ...choice, guns: guns() });
    }
    const d = Number(b.dataset.d);
    if (b.dataset.step === 'mode') choice = { ...choice, mode: cycle(MODE_IDS, choice.mode, d) };
    else if (b.dataset.step?.startsWith('gun')) {
      const i = Number(b.dataset.step.slice(3));
      const list: (WeaponId | null)[] = i === 0 ? GUNS : [null, ...(i === 1 ? GUNS : KNIVES)];
      const next = [...guns()];
      do next[i] = cycle(list, next[i], d);
      while (i < 2 && next[i] && next[0] === next[1]);
      choice = { ...choice, guns: next };
    }
    else o.setDifficulty((difficulty = cycle(LEVELS, difficulty, d)));
    const at = `[data-step="${b.dataset.step}"][data-d="${d}"]`;
    remember(choice);
    draw();
    win.root.querySelector<HTMLElement>(at)?.focus();
  });
  draw();
  win.root.querySelector<HTMLElement>('[data-play]')?.focus();
}
