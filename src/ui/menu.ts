import { usd } from '../i18n/lang';
import { heistAudio } from '../audio/sound';
import './menu.css';

/**
 * Menüsäule im Stil „Schwerlast“: links eine Liste, rechts bleibt das 3D-Bild frei, dazu ein optionales Textfeld unten rechts.
 * Bedienbar mit Maus, Pfeiltasten, Enter und Esc. Inhalte kommen als Seiten von außen (`mainMenu.ts`).
 */
export interface MenuEntry {
  label: string;
  /** Kleiner Text rechts in der Zeile (Preis, Zustand). */
  value?: string;
  disabled?: boolean;
  /** Enter oder Klick. */
  action?: () => void;
  /** Links/rechts verstellen (Regler). */
  adjust?: (dir: -1 | 1) => void;
  /** Texteingabe statt Knopf. */
  input?: { value: string; placeholder?: string; maxLength?: number; commit: (v: string) => void };
  /** Wird beim Auswählen aufgerufen (Vorschau im 3D-Bild). */
  focus?: () => void;
  /** Text rechts unten, solange die Zeile gewählt ist (bereits sicheres HTML). */
  detail?: string;
}

export interface MenuPage {
  title: string;
  /** Wird bei jedem Zeichnen neu gefragt, damit Preise und Zustände stimmen. */
  entries: () => MenuEntry[];
  /** Kleinere Zeilen für lange Listen. */
  dense?: boolean;
  /** Esc auf der ersten Seite (Standard: nichts). */
  onBack?: () => void;
}

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const cash = (n: number): string => `${usd(n)}`;

export class Menu {
  private readonly root = document.createElement('div');
  private stack: { page: MenuPage; index: number }[] = [];
  private notice = '';
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;
  private entries: MenuEntry[] = [];
  /** Zusätzliche Fenster liegen darüber: Tasten nicht verarbeiten. */
  blocked: () => boolean = () => false;
  /** Kopfzeile rechts oben (Name, Geld). */
  status: () => string = () => '';

  constructor() {
    this.root.id = 'vp-menu';
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.root.addEventListener('mousemove', (e) => {
      const li = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
      if (li) this.select(Number(li.dataset.i), false);
    });
    this.root.addEventListener('change', (e) => {
      const field = e.target as HTMLInputElement;
      this.entries[Number(field.closest<HTMLElement>('[data-i]')?.dataset.i)]?.input?.commit(field.value);
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  get open(): boolean {
    return this.root.isConnected;
  }

  /** Gerade gezeigte Seite. */
  get current(): MenuPage | undefined {
    return this.open ? this.stack.at(-1)?.page : undefined;
  }

  /** Neu zeichnen, ohne eine laufende Texteingabe zu stören (für Listen, die sich von selbst ändern). */
  refresh(): void {
    if (!(document.activeElement instanceof HTMLInputElement)) this.render();
  }

  /** Menü mit dieser Seite als Anfang öffnen. */
  show(page: MenuPage): void {
    this.stack = [{ page, index: 0 }];
    if (!this.root.isConnected) document.body.appendChild(this.root);
    this.render(true);
  }

  hide(): void {
    this.root.remove();
  }

  push(page: MenuPage, index = 0): void {
    this.notice = '';
    this.stack.push({ page, index });
    this.render(true);
  }

  back(): void {
    this.notice = '';
    if (this.stack.length > 1) {
      this.stack.pop();
      this.render(true);
    } else this.stack[0]?.page.onBack?.();
  }

  /** Kurze Meldung unter der Liste („Es fehlen 4.200 $“). */
  say(text: string): void {
    this.notice = text;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => {
      this.notice = '';
      this.root.querySelector('.vm-notice')?.replaceChildren();
    }, 4000);
    this.render();
  }

  render(refocus = false): void {
    const top = this.stack.at(-1);
    if (!top || !this.open) return;
    this.entries = top.page.entries();
    if (!this.usable(top.index)) top.index = Math.max(0, this.entries.findIndex((_, i) => this.usable(i)));
    const listTop = this.root.querySelector('.vm-list')?.scrollTop ?? 0;
    const first = this.stack.length === 1;
    this.root.innerHTML = `
      <div class="vm-side${refocus ? ' enter' : ''}">
        <h1 class="${top.page.title.includes('<br>') ? 'vm-logo' : ''}">${first ? top.page.title : esc(top.page.title)}</h1>
        <ul class="vm-list ${top.page.dense ? 'dense' : ''}" role="menu">${this.entries.map((e, i) => this.row(e, i)).join('')}</ul>
        <p class="vm-notice" role="status">${esc(this.notice)}</p>
        <div class="vm-foot">${first ? '' : '<button type="button" data-back="1">Zurück</button>'}</div>
      </div>
      <div class="vm-status">${this.status()}</div>
      <div class="vm-detail"></div>`;
    const list = this.root.querySelector('.vm-list')!;
    if (!refocus) list.scrollTop = listTop;
    this.select(top.index, true, true);
  }

  private row(e: MenuEntry, i: number): string {
    const value = e.adjust
      ? `<span class="vm-adjust"><button type="button" data-dir="-1" aria-label="${esc(e.label)} weniger">−</button><b>${esc(e.value ?? '')}</b><button type="button" data-dir="1" aria-label="${esc(e.label)} mehr">+</button></span>`
      : e.input
        ? `<input value="${esc(e.input.value)}" placeholder="${esc(e.input.placeholder ?? '')}" maxlength="${e.input.maxLength ?? 60}" aria-label="${esc(e.label)}" autocomplete="off" spellcheck="false">`
        : e.value ? `<span class="vm-value">${esc(e.value)}</span>` : '';
    return `<li style="--i:${Math.min(i, 12)}" data-i="${i}" role="menuitem" aria-disabled="${!!e.disabled}"><span>${esc(e.label)}</span>${value}</li>`;
  }

  private usable(i: number): boolean {
    const e = this.entries[i];
    return !!e && !!(e.action || e.adjust || e.input || e.focus || e.detail);
  }

  private select(i: number, scroll: boolean, force = false): void {
    const top = this.stack.at(-1);
    if (!top || !this.usable(i) || (i === top.index && !force)) return;
    top.index = i;
    this.root.querySelectorAll<HTMLElement>('[data-i]').forEach((li) => {
      const on = Number(li.dataset.i) === i;
      li.classList.toggle('on', on);
      if (on && scroll) li.scrollIntoView({ block: 'nearest' });
    });
    const e = this.entries[i];
    const box = this.root.querySelector<HTMLElement>('.vm-detail')!;
    box.innerHTML = e.detail ?? '';
    box.style.display = e.detail ? '' : 'none';
    e.focus?.();
  }

  private activate(i: number): void {
    const e = this.entries[i];
    if (!e || e.disabled) return;
    if (e.input) this.root.querySelector<HTMLInputElement>(`[data-i="${i}"] input`)?.focus();
    else e.action?.();
  }

  private onClick(ev: MouseEvent): void {
    const t = ev.target as HTMLElement;
    if (t.closest('[data-back]')) return this.back();
    const li = t.closest<HTMLElement>('[data-i]');
    if (!li || t instanceof HTMLInputElement) return;
    const i = Number(li.dataset.i);
    const dir = t.closest<HTMLElement>('[data-dir]')?.dataset.dir;
    if (dir) {
      this.entries[i].adjust?.(Number(dir) as -1 | 1);
      this.render();
    } else this.activate(i);
  }

  private onKey(e: KeyboardEvent): void {
    const top = this.stack.at(-1);
    if (!this.open || !top || this.blocked()) return;
    if (e.target instanceof HTMLInputElement) {
      if (e.code === 'Enter' || e.code === 'Escape') e.target.blur();
      return;
    }
    const step = (d: 1 | -1) => {
      for (let i = top.index + d; i >= 0 && i < this.entries.length; i += d) if (this.usable(i)) {
        heistAudio.ui('move');
        return this.select(i, true);
      }
    };
    if (e.code === 'ArrowDown') step(1);
    else if (e.code === 'ArrowUp') step(-1);
    else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && this.entries[top.index]?.adjust) {
      heistAudio.ui('adjust');
      this.entries[top.index].adjust!(e.code === 'ArrowLeft' ? -1 : 1);
      this.render();
    } else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      heistAudio.ui(this.entries[top.index]?.disabled ? 'deny' : 'ok');
      this.activate(top.index);
    } else if (e.code === 'Escape' && !e.repeat) {
      heistAudio.ui('back');
      this.back();
    }
    else return;
    e.preventDefault();
  }
}
