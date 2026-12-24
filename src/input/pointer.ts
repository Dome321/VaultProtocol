/**
 * „Der Spieler steuert gerade die Figur“: entweder über die Maussperre oder über den Controller, der keine braucht.
 * Beide Wege melden sich über dasselbe Ereignis `pointerlockchange`, damit Menüs nur eine Stelle beobachten.
 */
let pad = false;

/** Auslenkung des linken Sticks, −1 … 1 (y = vorwärts). */
export const stick = { x: 0, y: 0 };

/** Zuletzt benutztes Gerät; bestimmt die angezeigten Tasten. */
let device: 'keys' | 'pad' = 'keys';
const deviceListeners = new Set<() => void>();
export const inputDevice = (): 'keys' | 'pad' => device;
export function useDevice(d: 'keys' | 'pad'): void {
  if (d === device) return;
  device = d;
  for (const fn of deviceListeners) fn();
}
export function onDeviceChange(fn: () => void): void {
  deviceListeners.add(fn);
}

export const padPlaying = (): boolean => pad;
export const inPlay = (): boolean => pad || !!document.pointerLockElement;

function setPad(on: boolean): void {
  if (pad === on) return;
  pad = on;
  stick.x = stick.y = 0;
  document.dispatchEvent(new Event('pointerlockchange'));
}

/** Figur mit dem Controller übernehmen. */
export const playWithPad = (): void => setPad(true);

/** Steuerung abgeben (Pause, Fenster geht auf). */
export function releasePointer(): void {
  if (document.pointerLockElement) document.exitPointerLock();
  setPad(false);
}
