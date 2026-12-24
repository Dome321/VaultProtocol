/**
 * Tastenbelegung. Das ganze Spiel fragt feste Standardtasten ab (`KeyF`, `Space` …); `translate` macht aus der
 * gedrückten Taste die Standardtaste ihrer Aktion. Esc, Enter, Pfeile und Ziffern bleiben immer, wie sie sind.
 */
export const KEYMAP_KEY = 'vaultprotocol.keys';

export const ACTIONS = [
  { id: 'forward', label: 'Vorwärts', code: 'KeyW' },
  { id: 'back', label: 'Rückwärts', code: 'KeyS' },
  { id: 'left', label: 'Links', code: 'KeyA' },
  { id: 'right', label: 'Rechts', code: 'KeyD' },
  { id: 'sprint', label: 'Rennen', code: 'ShiftLeft' },
  { id: 'crouch', label: 'Ducken', code: 'KeyC' },
  { id: 'jump', label: 'Springen', code: 'Space' },
  { id: 'use', label: 'Benutzen', code: 'KeyF' },
  { id: 'threat', label: 'Drohen', code: 'KeyQ' },
  { id: 'reload', label: 'Nachladen', code: 'KeyR' },
  { id: 'gadget', label: 'Ausrüstung in die Hand', code: 'KeyE' },
  { id: 'coin', label: 'Münze werfen', code: 'KeyT' },
  { id: 'jammer', label: 'Kameras stören', code: 'KeyH' },
  { id: 'drop', label: 'Ablegen', code: 'KeyG' },
  { id: 'overview', label: 'Übersicht', code: 'Tab' },
  { id: 'crew', label: 'Mara rufen', code: 'KeyV' },
  { id: 'plan', label: 'Plan', code: 'KeyN' },
  { id: 'help', label: 'Hilfen', code: 'KeyB' },
  { id: 'inspect', label: 'Waffe ansehen', code: 'KeyI' },
  { id: 'mute', label: 'Ton aus', code: 'KeyM' },
] as const;

export type ActionId = (typeof ACTIONS)[number]['id'];
/** Nur Abweichungen vom Standard. */
export type Keymap = Partial<Record<ActionId, string>>;

const FIXED = /^(Escape|Enter|NumpadEnter|Arrow\w+|Digit\d|F\d+|Meta\w+|ContextMenu|CapsLock|PrintScreen|Pause)$/;

export const bindable = (code: string): boolean => code !== '' && !FIXED.test(code);
export const codeOf = (map: Keymap, id: ActionId): string => map[id] ?? ACTIONS.find((a) => a.id === id)!.code;

/** Taste einer Aktion zuweisen. Gehört sie schon einer anderen, tauschen beide. */
export function rebind(map: Keymap, id: ActionId, code: string): Keymap {
  if (!bindable(code)) return map;
  const old = codeOf(map, id);
  const other = ACTIONS.find((a) => a.id !== id && codeOf(map, a.id) === code);
  const out: Keymap = { ...map, [id]: code, ...(other ? { [other.id]: old } : {}) };
  for (const a of ACTIONS) if (out[a.id] === a.code) delete out[a.id];
  return out;
}

/** Gedrückte Taste → Standardtaste ihrer Aktion. null = die Taste ist jetzt frei und tut nichts. */
export function translate(map: Keymap, code: string): string | null {
  const own = ACTIONS.find((a) => codeOf(map, a.id) === code);
  if (own) return own.code;
  return ACTIONS.some((a) => a.code === code) ? null : code;
}

/** Gespeicherte Belegung prüfen: unbekannte Aktionen, gesperrte und doppelte Tasten fallen heraus. */
export function loadKeymap(json: string | null): Keymap {
  let raw: unknown = null;
  try {
    raw = JSON.parse(json ?? 'null');
  } catch {
    // kaputter Eintrag: Standard
  }
  if (typeof raw !== 'object' || !raw) return {};
  const out: Keymap = {};
  for (const a of ACTIONS) {
    const code = (raw as Record<string, unknown>)[a.id];
    if (typeof code === 'string' && bindable(code) && code !== a.code) out[a.id] = code;
  }
  const used = ACTIONS.map((a) => codeOf(out, a.id));
  return new Set(used).size === used.length ? out : {};
}
