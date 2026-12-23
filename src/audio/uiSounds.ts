import { heistAudio } from './sound';

const HIT = 'button, [data-i], [role="menuitem"], [role="option"], select, summary, input[type="checkbox"], input[type="range"], label[for]';

/** Ein Ort für alle Bedienklänge: Jeder Knopf klingt, egal aus welchem Fenster. Tasten meldet `menu.ts` selbst. */
export function watchUiSounds(): void {
  let over: Element | null = null;
  const at = (e: Event) => (e.target instanceof Element ? e.target.closest(HIT) : null);
  const off = (el: Element) => (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true';
  document.addEventListener('pointerover', (e) => {
    const el = at(e);
    if (el && el !== over && !off(el) && !document.pointerLockElement) heistAudio.ui('move');
    over = el;
  });
  document.addEventListener('pointerdown', () => heistAudio.unlock(), true);
  document.addEventListener('keydown', () => heistAudio.unlock(), true);
  document.addEventListener('click', (e) => {
    const el = at(e);
    if (!el || document.pointerLockElement) return;
    const own = (el as HTMLElement).dataset.sound as Parameters<typeof heistAudio.ui>[0] | undefined;
    heistAudio.ui(off(el) ? 'deny' : own ?? (el.closest('[data-back]') ? 'back' : e.target instanceof Element && e.target.closest('[data-dir]') ? 'adjust' : 'ok'));
  }, true);
  document.addEventListener('input', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type === 'range') heistAudio.ui('adjust');
  });
}
