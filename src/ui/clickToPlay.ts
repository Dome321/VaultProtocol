import type { PlayerController } from '../render/player';

/** Bild „Klicken zum Weiterspielen“: nach Esc gibt der Browser die Maus erst nach einem Klick wieder her. */
export function clickToPlay(player: PlayerController): void {
  const el = document.createElement('div');
  el.id = 'click-to-play';
  el.innerHTML = '<b>Klicken zum Weiterspielen</b>';
  el.style.cssText = "position:fixed;inset:0;z-index:70;display:grid;place-items:center;cursor:pointer;background:rgba(20,21,22,.55);font:800 clamp(28px,4vw,56px) 'Barlow Condensed','Arial Narrow',sans-serif;color:#141516;text-transform:uppercase";
  el.querySelector('b')!.style.cssText = 'background:#ffd400;padding:14px 40px';
  const go = () => player.requestLock();
  el.addEventListener('click', go);
  // Jede Taste außer Esc geht auch
  window.addEventListener('keydown', (e) => {
    if (el.isConnected && e.code !== 'Escape' && !e.repeat && !player.pointerLocked) go();
  });
  player.onLockWait = (state) => {
    if (!state) return el.remove();
    el.querySelector('b')!.textContent = state === 'soon' ? 'Gleich geht es weiter' : 'Klicken zum Weiterspielen';
    document.body.appendChild(el);
  };
}
