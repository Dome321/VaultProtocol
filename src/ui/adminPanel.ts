import './adminPanel.css';
import type { AdminMissionCommand } from '../core/admin';
import type { HeistSession } from '../core/heist';
import type { KoopConnection } from '../net/client';

/**
 * Admin-Menü des Gastgebers (Ausbau E4, Stil „Schwerlast“): Spieler hinauswerfen und sperren, Passwort, Mission verändern.
 * Alle Rechte prüft der Server; dieses Fenster zeigt nur, was er dem Gastgeber-PC mitteilt.
 */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let close: (() => void) | null = null;

export const adminPanelOpen = (): boolean => close !== null;
export const closeAdminPanel = (): void => close?.();

export function openAdminPanel(conn: KoopConnection, session: HeistSession | null, onClose: () => void = () => undefined): void {
  if (close || !conn.admin) return;
  const root = document.createElement('div');
  root.id = 'admin-panel';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Admin-Menü');
  document.body.appendChild(root);
  let confirmBan: number | null = null;
  /** Schalterstellungen, die nur dieses Fenster kennt. */
  const on = panelState;

  const mission = (command: AdminMissionCommand) => conn.send({ t: 'admin', do: 'mission', command });

  const render = () => {
    const a = conn.admin;
    if (!a) return shut();
    const typed = root.querySelector<HTMLInputElement>('#ap-password');
    if (typed && document.activeElement === typed) return; // nicht mitten im Tippen neu aufbauen
    const top = root.querySelector('.ap-main')?.scrollTop ?? 0;
    const players = a.peers.map((p) => `
      <li>
        <span class="ap-name">${esc(p.name)}</span>
        <span class="ap-addr">${p.local ? 'Gastgeber' : esc(p.address)}</span>
        ${session && p.slot !== null ? `
          <button type="button" data-m="heal" data-slot="${p.slot}">Heilen</button>
          <button type="button" data-m="ammo" data-slot="${p.slot}">Munition</button>
          <button type="button" data-m="god" data-slot="${p.slot}" aria-pressed="${on.god.has(p.slot)}">Unverwundbar</button>
          <button type="button" data-m="speed" data-slot="${p.slot}" aria-pressed="${on.speed.has(p.slot)}">Schneller</button>` : ''}
        ${p.local ? '' : confirmBan === p.id
          ? `<button type="button" class="ap-red" data-ban="${p.id}">Spieler sperren</button><button type="button" class="ap-red" data-ban="${p.id}" data-addr="1">Ganzen Anschluss sperren</button><button type="button" data-cancel="1">Abbrechen</button>`
          : `<button type="button" data-kick="${p.id}">Hinauswerfen</button><button type="button" class="ap-red" data-askban="${p.id}">Sperren</button>`}
      </li>`).join('');
    const toggle = (k: 'freeze' | 'cameras' | 'power', label: string, active: boolean) => `<button type="button" data-toggle="${k}" aria-pressed="${active}">${label}</button>`;
    root.innerHTML = `
      <div class="ap-side">
        <h2>Admin</h2>
        <p>${session ? 'Eingriffe gelten nur für diese Mission. Danach ist alles wie vorher, und der Einsatz zählt nicht für Geld und Rekorde.' : 'Missionsbefehle erscheinen, sobald ein Einsatz läuft.'}</p>
        <button type="button" class="ap-close" data-close="1">Schließen</button>
      </div>
      <div class="ap-main">
        <h3>Spieler</h3>
        <ul>${players}</ul>
        ${session ? `
          <h3>Mission</h3>
          <div class="ap-row">
            ${toggle('freeze', 'Gegner einfrieren', session.frozen)}
            ${toggle('cameras', 'Kameras aus', session.cameras.length > 0 && session.cameras.every((c) => c.state === 'off'))}
            ${toggle('power', 'Strom aus', !session.powerOn)}
            <button type="button" data-m="openDoors">Alle Türen öffnen</button>
            <button type="button" data-m="supplies">Nachschub</button>
            <button type="button" data-m="alarm" ${session.status !== 'stealth' ? 'disabled' : ''}>Alarm auslösen</button>
            <button type="button" data-m="clearPolice" ${session.status !== 'loud' ? 'disabled' : ''}>Polizei entfernen</button>
            <button type="button" data-m="getaway" ${session.getawayReady ? 'disabled' : ''}>Fluchtwagen sofort</button>
          </div>
          <h3>Ziele abhaken</h3>
          <div class="ap-row">${session.mission.objectives.map((o) => `<button type="button" data-objective="${esc(o.id)}" ${session.completed.has(o.id) ? 'disabled' : ''}>${esc(o.label)}</button>`).join('')}</div>` : ''}
        <h3>Passwort</h3>
        <form class="ap-row">
          <input id="ap-password" type="text" maxlength="60" autocomplete="off" aria-label="Neues Passwort" placeholder="${a.password ? 'Passwort ist gesetzt' : 'Kein Passwort'}">
          <button type="submit">Setzen</button>
          ${a.password ? '<button type="button" data-nopass="1">Entfernen</button>' : ''}
        </form>
        <p>${a.password ? 'Mitspieler von außerhalb können mit dem Passwort beitreten.' : 'Ohne Passwort kommen nur Geräte aus deinem eigenen Netz hinein.'}</p>
        ${a.bans.length ? `<h3>Gesperrte Spieler</h3><ul>${a.bans.map((b) => `<li><span class="ap-name">${esc(b.name)}</span><span class="ap-addr">${b.address ? `Anschluss ${esc(b.address)}` : 'nur dieser Spieler'}</span><button type="button" data-unban="${b.id}">Aufheben</button></li>`).join('')}</ul>` : ''}
      </div>`;
    root.querySelector('.ap-main')!.scrollTop = top;
  };

  const shut = () => {
    off();
    clearInterval(timer);
    window.removeEventListener('keydown', onKey, true);
    root.remove();
    close = null;
    onClose();
  };
  const onKey = (e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLInputElement;
    if (e.code === 'Escape' || (e.code === 'KeyP' && !typing)) {
      e.preventDefault();
      e.stopPropagation();
      shut();
    }
  };

  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    // „Setzen“ schickt das Formular ab; ein Neuaufbau hier würde es vorher aus der Seite nehmen
    if (!b || b.disabled || b.type === 'submit') return;
    const d = b.dataset;
    if (d.close) return shut();
    if (d.kick) conn.send({ t: 'admin', do: 'kick', peer: Number(d.kick) });
    if (d.askban) confirmBan = Number(d.askban);
    if (d.cancel) confirmBan = null;
    if (d.ban) {
      conn.send({ t: 'admin', do: 'ban', peer: Number(d.ban), address: d.addr === '1' });
      confirmBan = null;
    }
    if (d.unban) conn.send({ t: 'admin', do: 'unban', ban: Number(d.unban) });
    if (d.nopass) conn.send({ t: 'admin', do: 'password', password: null });
    if (d.objective) mission({ k: 'objective', id: d.objective });
    if (d.toggle && session) {
      if (d.toggle === 'freeze') mission({ k: 'freeze', on: !session.frozen });
      if (d.toggle === 'cameras') mission({ k: 'cameras', on: b.getAttribute('aria-pressed') === 'true' });
      if (d.toggle === 'power') mission({ k: 'power', on: !session.powerOn });
    }
    if (d.m) {
      const slot = Number(d.slot);
      const flip = (set: Set<number>) => (set.has(slot) ? (set.delete(slot), false) : (set.add(slot), true));
      if (d.m === 'heal' || d.m === 'ammo') mission({ k: d.m, slot });
      else if (d.m === 'god') mission({ k: 'god', slot, on: flip(on.god) });
      else if (d.m === 'speed') mission({ k: 'speed', slot, factor: flip(on.speed) ? 1.5 : 1 });
      else if (d.m === 'openDoors' || d.m === 'supplies' || d.m === 'alarm' || d.m === 'clearPolice' || d.m === 'getaway') mission({ k: d.m });
    }
    render();
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const field = root.querySelector<HTMLInputElement>('#ap-password')!;
    if (field.value.trim()) conn.send({ t: 'admin', do: 'password', password: field.value.trim() });
    field.blur();
  });
  window.addEventListener('keydown', onKey, true);
  const off = conn.on((m) => {
    if (m.t === 'lobby') render();
  });
  // Knöpfe folgen dem Stand der Mission (Befehle wirken erst mit dem nächsten gemeinsamen Schritt)
  const timer = setInterval(() => {
    if (session && !root.querySelector('button:active')) render();
  }, 400);
  close = shut;
  render();
  root.querySelector<HTMLButtonElement>('.ap-close')?.focus();
}

/** Schalter je Platz; gilt für die laufende Partie (die Seite lädt danach neu). */
const panelState = { god: new Set<number>(), speed: new Set<number>() };
