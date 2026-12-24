import { inPlay, padPlaying, releasePointer, stick, useDevice } from './pointer';

/**
 * Controller (Standardbelegung der Browser, Xbox-Anordnung). Er bedient das Spiel wie Maus und Tastatur: Knöpfe werden
 * zu Tasten- und Mausereignissen, nur der linke Stick geht stufenlos an die Figur.
 */
const DEAD = 0.18;
/** Mausweg je Sekunde bei voll ausgelenktem Stick. */
const LOOK_SPEED = 1150;
const REPEAT_FIRST = 0.38;
const REPEAT_NEXT = 0.13;

const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15 } as const;

export interface PadContext {
  /** Im Hauptquartier gelten Bautasten statt Einsatztasten. */
  place: 'hq' | 'mission';
  /** Steht der Spieler vor etwas Benutzbarem? Sonst lädt X nach. */
  canUse: () => boolean;
  sensitivity: number;
}
export const padContext: PadContext = { place: 'mission', canUse: () => true, sensitivity: 1 };

const target = (): EventTarget => (document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body);
const key = (type: 'keydown' | 'keyup', code: string): void => void target().dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
const tap = (code: string): void => {
  key('keydown', code);
  key('keyup', code);
};
const canvas = (): HTMLElement => document.getElementById('game') ?? document.body;
const mouse = (type: 'mousedown' | 'mouseup', button: number): void => void canvas().dispatchEvent(new MouseEvent(type, { button, bubbles: true, cancelable: true }));

let before: boolean[] = [];
/** Gehaltene Knöpfe: was beim Loslassen zu tun ist. */
const held = new Map<number, () => void>();
let category = 0;

const holdKey = (b: number, code: string): void => {
  key('keydown', code);
  held.set(b, () => key('keyup', code));
};
const holdMouse = (b: number, button: number): void => {
  mouse('mousedown', button);
  held.set(b, () => mouse('mouseup', button));
};

function pressInPlay(b: number): void {
  if (b === B.menu) return releasePointer();
  if (b === B.a) return holdKey(b, 'Space');
  if (b === B.b) return tap('KeyC');
  if (b === B.y) return void canvas().dispatchEvent(new WheelEvent('wheel', { deltaY: 1, bubbles: true }));
  if (b === B.rt) return holdMouse(b, 0);
  if (b === B.lt) return holdMouse(b, 2);
  if (padContext.place === 'hq') {
    if (b === B.x) return tap('KeyF');
    if (b === B.down) return tap('KeyB');
    if (b === B.lb) return tap('KeyR');
    if (b === B.rb) return tap('KeyX');
    if (b === B.left || b === B.right) {
      category = (category + (b === B.right ? 1 : 7)) % 8;
      return tap(`Digit${category + 1}`);
    }
    return;
  }
  if (b === B.x) return holdKey(b, padContext.canUse() ? 'KeyF' : 'KeyR');
  const code = ({ [B.lb]: 'KeyE', [B.rb]: 'KeyQ', [B.view]: 'Tab', [B.rs]: 'KeyV', [B.up]: 'Digit1', [B.left]: 'KeyT', [B.right]: 'KeyH', [B.down]: 'KeyG' } as Record<number, string>)[b];
  if (code) holdKey(b, code);
}

// ── Menüs ──────────────────────────────────────────────────────────────────

const FOCUSABLE = 'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea,a[href],[tabindex="0"]';

/** Bedienelemente, die wirklich oben liegen und nicht verdeckt sind. */
function reachable(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => {
    if (el.closest('#vp-menu')) return false;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (!r.width || !r.height || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
    const top = document.elementFromPoint(x, y);
    return !!top && (el === top || el.contains(top));
  });
}

/** Nächstes Element in dieser Richtung; seitlicher Versatz zählt doppelt. */
function moveFocus(dx: number, dy: number, list: HTMLElement[]): void {
  const now = list.find((el) => el === document.activeElement);
  const center = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  let next: HTMLElement | undefined = list[0];
  if (now) {
    const a = center(now);
    let best = Infinity;
    next = undefined;
    for (const el of list) {
      if (el === now) continue;
      const c = center(el);
      const along = (c.x - a.x) * dx + (c.y - a.y) * dy;
      const across = Math.abs((c.x - a.x) * dy) + Math.abs((c.y - a.y) * dx);
      if (along > 4 && along + across * 2 < best) {
        best = along + across * 2;
        next = el;
      }
    }
  }
  next?.focus();
  next?.scrollIntoView({ block: 'nearest' });
}

function steer(dx: number, dy: number): void {
  const list = reachable();
  const active = document.activeElement;
  if (list.length && (dy || !(active instanceof HTMLInputElement && active.type === 'range'))) return moveFocus(dx, dy, list);
  if (active instanceof HTMLInputElement && active.type === 'range') {
    active[dx > 0 ? 'stepUp' : 'stepDown']();
    active.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  tap(dx > 0 ? 'ArrowRight' : dx < 0 ? 'ArrowLeft' : dy > 0 ? 'ArrowDown' : 'ArrowUp');
}

/**
 * Zeiger für alles, was sich nicht mit Feldern bedienen lässt (Planungstafel, Werkstatt): der rechte Stick bewegt ihn,
 * A drückt dort, X ist die rechte Maustaste, die Schultertasten hinten zoomen. Steuerkreuz und linker Stick blenden ihn aus.
 */
const cursor = { x: 0, y: 0, el: null as HTMLElement | null };
const CURSOR_SPEED = 900;

function hideCursor(): void {
  cursor.el?.remove();
  cursor.el = null;
}

function under(): Element {
  return document.elementFromPoint(cursor.x, cursor.y) ?? document.body;
}

function pointer(type: 'pointermove' | 'pointerdown' | 'pointerup', at: Element, button: number, buttons: number): void {
  const init = { clientX: cursor.x, clientY: cursor.y, button, buttons, bubbles: true, cancelable: true, view: window };
  at.dispatchEvent(new PointerEvent(type, { ...init, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
  at.dispatchEvent(new MouseEvent(type.replace('pointer', 'mouse'), init));
}

function moveCursor(dx: number, dy: number): void {
  if (!cursor.el) {
    if (!dx && !dy) return;
    const r = (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : document.documentElement).getBoundingClientRect();
    cursor.x = r.left + r.width / 2;
    cursor.y = Math.min(innerHeight, r.top + r.height) / 2 + Math.max(0, r.top) / 2;
    cursor.el = document.createElement('div');
    cursor.el.style.cssText = 'position:fixed;left:-11px;top:-11px;width:22px;height:22px;box-sizing:border-box;border:3px solid #ffd400;outline:2px solid #141516;z-index:2147483000;pointer-events:none';
    document.body.appendChild(cursor.el);
  }
  cursor.x = Math.min(innerWidth - 1, Math.max(0, cursor.x + dx));
  cursor.y = Math.min(innerHeight - 1, Math.max(0, cursor.y + dy));
  cursor.el.style.transform = `translate(${cursor.x}px, ${cursor.y}px)`;
  if (dx || dy) pointer('pointermove', pressed ?? under(), -1, pressed ? 1 : 0);
}

/** Was gerade gedrückt gehalten wird: Ziehen bleibt bei diesem Element, auch wenn der Zeiger es verlässt. */
let pressed: Element | null = null;

function pressCursor(b: number, button: number): void {
  const at = under();
  pressed = at;
  pointer('pointerdown', at, button, button === 2 ? 2 : 1);
  held.set(b, () => {
    pressed = null;
    pointer('pointerup', at, button, 0);
    if (button === 0 && under() === at) {
      if (at instanceof HTMLElement) at.closest<HTMLElement>(FOCUSABLE)?.focus();
      at.dispatchEvent(new MouseEvent('click', { clientX: cursor.x, clientY: cursor.y, bubbles: true, cancelable: true, view: window }));
    }
  });
}

function pressInMenu(b: number): void {
  if (cursor.el) {
    if (b === B.a) return pressCursor(b, 0);
    if (b === B.x) return pressCursor(b, 2);
    if (b === B.lt || b === B.rt) return void under().dispatchEvent(new WheelEvent('wheel', { deltaY: b === B.lt ? 100 : -100, clientX: cursor.x, clientY: cursor.y, bubbles: true, cancelable: true }));
  }
  if (b === B.b) return tap('Escape');
  if (b !== B.a && b !== B.menu) return;
  const list = reachable();
  if (!list.length) return tap('Enter');
  const now = list.find((el) => el === document.activeElement);
  if (now) now.click();
  else if (list.length === 1) list[0].click();
  else list[0].focus();
}

let repeat = { dx: 0, dy: 0, at: 0 };

const curve = (v: number): number => (Math.abs(v) < DEAD ? 0 : Math.sign(v) * ((Math.abs(v) - DEAD) / (1 - DEAD)) ** 1.6);

const look = { x: 0, y: 0 };
let last = performance.now();
function poll(): void {
  requestAnimationFrame(poll);
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const pad = navigator.getGamepads?.().find((g) => g && g.connected && g.mapping === 'standard');
  if (!pad) {
    if (before.length) dropAll();
    return;
  }
  const down = pad.buttons.map((b) => b.pressed || b.value > 0.4);
  const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes;
  const pushed = down.some((d, i) => d && !before[i]);
  if (pushed || Math.hypot(lx, ly) > 0.5 || Math.hypot(rx, ry) > 0.5) {
    useDevice('pad');
    document.body.classList.add('pad');
  }
  for (const [b, up] of held) if (!down[b]) {
    held.delete(b);
    up();
  }
  if (inPlay()) {
    hideCursor();
    const len = Math.hypot(lx, ly);
    const k = len < DEAD ? 0 : Math.min(1, (len - DEAD) / (0.95 - DEAD)) / len;
    stick.x = lx * k;
    stick.y = -ly * k;
    const speed = LOOK_SPEED * padContext.sensitivity;
    // Mausereignisse kennen nur ganze Punkte: der Rest wandert ins nächste Bild
    look.x += curve(rx) * speed * dt;
    look.y += curve(ry) * speed * 0.75 * dt;
    const [mx, my] = [Math.trunc(look.x), Math.trunc(look.y)];
    if (mx || my) document.dispatchEvent(new MouseEvent('mousemove', { movementX: mx, movementY: my, bubbles: true }));
    look.x -= mx;
    look.y -= my;
    // Rennen: linken Stick einmal drücken, es gilt bis zum Stehenbleiben
    if (down[B.ls] && !before[B.ls]) holdSprint(true);
    if (len < 0.4) holdSprint(false);
    down.forEach((d, b) => d && !before[b] && pressInPlay(b));
  } else {
    holdSprint(false);
    moveCursor(curve(rx) * CURSOR_SPEED * dt, curve(ry) * CURSOR_SPEED * dt);
    const dx = down[B.left] || lx < -0.6 ? -1 : down[B.right] || lx > 0.6 ? 1 : 0;
    const dy = dx ? 0 : down[B.up] || ly < -0.6 ? -1 : down[B.down] || ly > 0.6 ? 1 : 0;
    if (dx !== repeat.dx || dy !== repeat.dy) {
      repeat = { dx, dy, at: now / 1000 + REPEAT_FIRST };
      if (dx || dy) {
        hideCursor();
        steer(dx, dy);
      }
    } else if ((dx || dy) && now / 1000 >= repeat.at) {
      repeat.at = now / 1000 + REPEAT_NEXT;
      steer(dx, dy);
    }
    down.forEach((d, b) => d && !before[b] && pressInMenu(b));
  }
  before = down;
}

let sprinting = false;
function holdSprint(on: boolean): void {
  if (on === sprinting) return;
  sprinting = on;
  key(on ? 'keydown' : 'keyup', 'ShiftLeft');
}

/** Controller getrennt: nichts darf gedrückt bleiben, und das Spiel hält an. */
function dropAll(): void {
  before = [];
  for (const up of held.values()) up();
  held.clear();
  holdSprint(false);
  hideCursor();
  if (padPlaying()) releasePointer();
}

export function startGamepad(): void {
  if (typeof navigator.getGamepads === 'function') requestAnimationFrame(poll);
}
document.addEventListener('pointerlockchange', () => {
  if (inPlay()) return;
  for (const up of held.values()) up();
  held.clear();
});
window.addEventListener('mousemove', (e) => {
  if (!e.isTrusted) return;
  document.body.classList.remove('pad');
  hideCursor();
});
