import { ACTIONS, codeOf, KEYMAP_KEY, loadKeymap, rebind, translate, type ActionId, type Keymap } from '../core/keymap';
import { inputDevice, onDeviceChange, useDevice } from './pointer';

/**
 * Eigene Tastenbelegung und Beschriftung. Umbelegte Tasten fängt diese Datei als Erste ab und schickt an ihrer Stelle
 * die Standardtaste weiter. Alle anderen Dateien kennen nur die Standardtasten.
 */
let map: Keymap = {};
try {
  map = loadKeymap(localStorage.getItem(KEYMAP_KEY));
} catch {
  // Speicher nicht verfügbar
}
const listeners = new Set<() => void>();
const changed = (): void => listeners.forEach((fn) => fn());
/** Belegung oder Gerät hat gewechselt: Beschriftungen neu zeichnen. */
export const onKeysChange = (fn: () => void): void => void listeners.add(fn);
onDeviceChange(changed);

function store(next: Keymap): void {
  map = next;
  try {
    localStorage.setItem(KEYMAP_KEY, JSON.stringify(map));
  } catch {
    // Speicher nicht verfügbar
  }
  changed();
}
export const resetKeys = (): void => store({});
export const keysChanged = (): boolean => Object.keys(map).length > 0;

/** Läuft gerade das Spiel (und kein Menü oder Textfeld)? Setzt main.ts bzw. das Hauptquartier. */
let playing: () => boolean = () => false;
export const whenPlaying = (fn: () => boolean): void => void (playing = fn);

/** Wartet auf die neue Taste für eine Aktion. */
let capture: ((code: string | null) => void) | null = null;
let capturingId: ActionId | null = null;
export const capturing = (): ActionId | null => capturingId;
export function captureKey(id: ActionId, done: () => void): void {
  capturingId = id;
  capture = (code) => {
    capture = capturingId = null;
    if (code) store(rebind(map, id, code));
    done();
  };
}
/** Ein Mausklick bricht ab; gezeichnet wird erst danach, sonst ginge der Klick verloren. */
window.addEventListener('mousedown', () => {
  if (!capture) return;
  const cancel = capture;
  capture = capturingId = null;
  setTimeout(() => !capture && cancel(null), 250);
}, true);

/** Was eine gerade gehaltene Taste beim Drücken bedeutet hat: nur so passt das Loslassen dazu. */
const down = new Map<string, string>();

function relay(e: KeyboardEvent): void {
  if (!e.isTrusted) return;
  useDevice('keys');
  if (capture) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'keydown' && !e.repeat) capture(e.code === 'Escape' ? null : e.code);
    return;
  }
  if (!keysChanged() && !down.size) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  let to: string | null = e.code;
  if (e.type === 'keyup') {
    to = down.get(e.code) ?? e.code;
    down.delete(e.code);
  } else if (playing()) {
    to = translate(map, e.code);
    if (to && to !== e.code) down.set(e.code, to);
  }
  if (to === e.code) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (to) (e.target ?? window).dispatchEvent(new KeyboardEvent(e.type, { code: to, repeat: e.repeat, bubbles: true, cancelable: true }));
}
window.addEventListener('keydown', relay, true);
window.addEventListener('keyup', relay, true);
window.addEventListener('blur', () => down.clear());
window.addEventListener('mousedown', (e) => e.isTrusted && useDevice('keys'), true);

// ── Beschriftung ───────────────────────────────────────────────────────────

const NAMES: Record<string, string> = {
  Space: 'Leertaste', ShiftLeft: 'Shift', ShiftRight: 'Shift rechts', ControlLeft: 'Strg', ControlRight: 'Strg rechts', AltLeft: 'Alt', AltRight: 'Alt Gr',
  Backspace: 'Rücktaste', Delete: 'Entf', Insert: 'Einfg', Home: 'Pos1', End: 'Ende', PageUp: 'Bild auf', PageDown: 'Bild ab', Tab: 'Tab',
};
/** Aufdruck der angeschlossenen Tastatur (sonst hieße Z auf deutschen Tastaturen Y). */
let layout: { get(code: string): string | undefined } | null = null;
void (navigator as unknown as { keyboard?: { getLayoutMap?(): Promise<typeof layout> } }).keyboard?.getLayoutMap?.().then((l) => {
  layout = l;
  if (keysChanged()) changed();
}).catch(() => undefined);

export function keyName(code: string): string {
  return NAMES[code] ?? layout?.get(code)?.toUpperCase() ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}
export const actionKey = (id: ActionId): string => keyName(codeOf(map, id));

/** Knöpfe des Controllers je Aktion (Xbox-Beschriftung). */
export const PAD_NAMES: Partial<Record<ActionId, string>> = {
  forward: 'Linker Stick', sprint: 'Stick drücken', crouch: 'B', jump: 'A', use: 'X', reload: 'X', threat: 'RB', gadget: 'LB', coin: '◀', jammer: '▶', drop: '▼',
  overview: 'Ansicht', crew: 'Rechter Stick drücken',
};

/** Als Paare, damit auch die Maustasten übersetzt werden (Schlüssel eines Objekts blieben deutsch). */
const PAD_MOUSE: Record<string, string> = Object.fromEntries([['Esc', 'Menü'], ['Linksklick', 'RT'], ['Rechtsklick', 'LT'], ['Maus links', 'RT'], ['rechts', 'LT'], ['Mausrad', 'Y']]);

/** Standardaufdruck → das, was der Spieler drücken muss. */
export function shownKey(label: string): string {
  if (label === 'W A S D') {
    return inputDevice() === 'pad' ? PAD_NAMES.forward! : (['forward', 'left', 'back', 'right'] as const).map(actionKey).join(' ');
  }
  if (inputDevice() === 'pad' && label in PAD_MOUSE) return PAD_MOUSE[label];
  const a = ACTIONS.find((x) => keyLabelDefault(x.code) === label);
  if (!a) return label;
  return inputDevice() === 'pad' ? PAD_NAMES[a.id] ?? label : actionKey(a.id);
}
const keyLabelDefault = (code: string): string => NAMES[code] ?? code.replace(/^Key/, '');

/** Alle `<kbd>`-Hinweise in fertigem HTML anpassen. */
export function showKeys(html: string): string {
  if (inputDevice() === 'keys' && !keysChanged()) return html;
  return html.replace(/<kbd>([^<]+)<\/kbd>/g, (_, k: string) => `<kbd>${shownKey(k)}</kbd>`);
}
