import './adminPanel.css';
import { playerId, type KoopConnection } from '../net/client';
import { reportStart } from './exe';

const REMOVED = {
  kick: ['Hinausgeworfen', 'Der Gastgeber hat dich aus der Crew geworfen. Du kannst es erneut versuchen.'],
  ban: ['Gesperrt', 'Der Gastgeber hat dich gesperrt. Nur er kann die Sperre aufheben.'],
  private: ['Kein Zutritt', 'Dieser Server ist nur im Netz des Gastgebers offen. Er muss im Admin-Menü ein Passwort setzen, damit du von außerhalb beitreten kannst.'],
} as const;

/** Der Gastgeber antwortet nicht. */
export function unreachable(): void {
  document.getElementById('loader')?.classList.add('gone');
  reportStart(1);
  const el = document.createElement('div');
  el.id = 'koop-gate';
  el.innerHTML = `<form><h2>Nicht erreichbar</h2><p>Der Gastgeber antwortet nicht. Läuft sein Spiel noch, und seid ihr im selben WLAN?</p><button type="submit">Erneut versuchen</button><a href="${location.pathname}">Zurück zum Spiel</a></form>`;
  el.querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    location.reload();
  });
  document.body.appendChild(el);
}

/** Passwortfrage und Abweisung vor der Lobby. Verschwindet von selbst, sobald der Server den Spieler hereinlässt. */
export function watchKoopGate(conn: KoopConnection): void {
  let root: HTMLElement | null = null;
  let countdown: ReturnType<typeof setInterval> | undefined;

  const screen = (html: string): HTMLElement => {
    clearInterval(countdown);
    root?.remove();
    root = document.createElement('div');
    root.id = 'koop-gate';
    root.innerHTML = html;
    document.body.appendChild(root);
    return root;
  };

  const ask = (wrong: boolean, wait: number) => {
    const el = screen(`<form>
      <h2>Passwort</h2>
      <input type="password" maxlength="60" autocomplete="off" aria-label="Passwort des Gastgebers">
      <button type="submit">Beitreten</button>
      <p role="alert"></p>
    </form>`);
    const field = el.querySelector('input')!;
    const button = el.querySelector('button')!;
    const note = el.querySelector('p')!;
    let left = wait;
    const show = () => {
      button.disabled = left > 0;
      note.textContent = left > 0 ? `Zu viele Fehlversuche. Weiter in ${left} s.` : wrong ? 'Das Passwort stimmt nicht.' : '';
    };
    show();
    if (left > 0) countdown = setInterval(() => {
      left--;
      if (left <= 0) {
        clearInterval(countdown);
        wrong = false;
      }
      show();
    }, 1000);
    el.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      if (left <= 0 && field.value) conn.send({ t: 'auth', password: field.value.trim(), playerId: playerId() });
    });
    field.focus();
  };

  const refuse = (reason: keyof typeof REMOVED) => {
    document.exitPointerLock?.();
    const [title, text] = REMOVED[reason];
    const el = screen(`<form><h2>${title}</h2><p>${text}</p>${reason === 'ban' ? '' : '<button type="submit">Erneut versuchen</button>'}<a href="${location.pathname}">Zurück zum Spiel</a></form>`);
    el.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      location.reload();
    });
  };

  conn.on((m) => {
    if (m.t === 'locked') ask(m.wrong, m.wait);
    if (m.t === 'removed') refuse(m.reason);
    if (m.t === 'welcome' || m.t === 'full') {
      clearInterval(countdown);
      root?.remove();
      root = null;
    }
  });
  // Nachrichten, die vor dem Anmelden dieses Fensters kamen
  if (conn.removed) refuse(conn.removed);
  else if (conn.locked) ask(conn.locked.wrong, conn.locked.wait);
}
