import { WEB } from '../edition';
import './firstRun.css';
import { updateUserSettings } from './settings';
import { CAMPAIGN_STORAGE_KEY } from './session';

/**
 * Allererster Start: ohne Menü direkt in den kürzesten Überfall, mit eingeschalteten Hilfen.
 * Danach gilt wieder der Standard (Hilfen aus), und das Hauptmenü erscheint wie gewohnt.
 */
export const FIRST_MISSION = 's01-tankstelle';
const DONE = 'vaultprotocol.firstRun';
const RUNNING = 'vaultprotocol.firstRunNow';

/** Beim Laden der Seite aufrufen: beginnt jetzt der erste Überfall? */
export function beginFirstRun(): boolean {
  const state = localStorage.getItem(DONE);
  if (state === 'done') return false;
  if (state === 'running') {
    // Fenster beim ersten Mal einfach geschlossen: nicht noch einmal aufdrängen
    if (!firstRunActive()) endFirstRun();
    return false;
  }
  if (localStorage.getItem(CAMPAIGN_STORAGE_KEY)) {
    localStorage.setItem(DONE, 'done');
    return false;
  }
  localStorage.setItem(DONE, 'running');
  sessionStorage.setItem(RUNNING, '1');
  updateUserSettings((s) => ({ ...s, help: true }));
  return true;
}

export const firstRunActive = (): boolean => sessionStorage.getItem(RUNNING) === '1';

export function endFirstRun(): void {
  if (localStorage.getItem(DONE) !== 'running') return;
  localStorage.setItem(DONE, 'done');
  sessionStorage.removeItem(RUNNING);
  updateUserSettings((s) => ({ ...s, help: false }));
}

/** Startbild: ein Klick, und es geht los. */
export function firstRunCard(name: string, go: () => void, menu: () => void): void {
  const root = document.createElement('div');
  root.id = 'first-run';
  root.innerHTML = `<section><h1>${name}</h1><p>Kasse leeren, Geld in den Wagen, abhauen.</p><p class="note">Das Spiel zeigt Raub und Waffengewalt.</p>
    <button type="button" class="go">Loslegen</button><button type="button" class="menu">Hauptmenü</button></section>`;
  // Auf Spieleseiten reicht ein Klick irgendwohin
  (WEB ? root : root.querySelector('.go')!).addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('.menu')) return;
    e.stopPropagation();
    root.remove();
    document.body.classList.remove('mission-menu');
    go();
  });
  root.querySelector('.menu')!.addEventListener('click', menu);
  document.body.classList.add('mission-menu');
  document.body.appendChild(root);
  root.querySelector<HTMLElement>('.go')!.focus();
}
