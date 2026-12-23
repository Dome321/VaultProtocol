import './helpAsk.css';
import { Coach } from './coach';
import { updateUserSettings } from './settings';

/** Einmalige Frage vor dem ersten Einsatz: Hilfen sind aus, hier schaltet man sie auf Wunsch ein. */
const KEY = 'vaultprotocol.helpAsked';

const arrow = (x: number, y: number, s: number): string => `<path d="M${x - 34 * s} ${y + 14 * s}L${x} ${y - 14 * s}L${x + 34 * s} ${y + 14 * s}" fill="none" stroke="#ffd400" stroke-width="${9 * s}"/>`;
const key = (x: number, y: number, t: string, w = 46): string => `<rect x="${x}" y="${y}" width="${w}" height="46" fill="#ffd400"/><text x="${x + w / 2}" y="${y + 33}" text-anchor="middle" fill="#141516">${t}</text>`;
const PAGES: readonly { title: string; text: string; art: string }[] = [
  {
    title: 'Pfeile zeigen den Weg',
    text: 'Gelbe Pfeile am Boden führen dich zum nächsten Ziel, eine Marke zeigt die Entfernung.',
    art: `<path d="M0 270L215 120H425L640 270Z" fill="#2b2e33"/><rect x="266" y="44" width="108" height="78" fill="#3a3f46"/><rect x="309" y="58" width="22" height="22" fill="#ffd400"/><text x="320" y="108" text-anchor="middle" fill="#ffd400">15 m</text>${arrow(320, 142, 0.45)}${arrow(320, 176, 0.75)}${arrow(320, 226, 1.15)}`,
  },
  {
    title: 'Tipps im richtigen Moment',
    text: 'Kurze Hinweise sagen dir, welche Taste gerade hilft. Jeder erscheint höchstens zweimal.',
    art: `<rect x="70" y="86" width="500" height="92" fill="#2b2e33"/><rect x="70" y="86" width="9" height="92" fill="#ffd400"/>${key(104, 109, 'F')}<text x="176" y="142" fill="#fff">Halten, um etwas einzupacken.</text>`,
  },
  {
    title: 'Die wichtigsten Tasten',
    text: 'Mit B schaltest du die Hilfen im Einsatz jederzeit ein und aus, im Menü unter Einstellungen.',
    art: `${key(96, 40, 'W')}${key(44, 92, 'A')}${key(96, 92, 'S')}${key(148, 92, 'D')}<text x="119" y="178" text-anchor="middle" fill="#fff">Laufen</text>${key(260, 66, '1')}${key(312, 66, '2')}${key(364, 66, '3')}<text x="335" y="152" text-anchor="middle" fill="#fff">Hand und Waffen</text>${key(494, 40, 'F')}<text x="517" y="118" text-anchor="middle" fill="#fff">Benutzen</text>${key(494, 142, 'B')}<text x="517" y="220" text-anchor="middle" fill="#fff">Hilfen</text>`,
  },
];

export const helpAsked = (): boolean => localStorage.getItem(KEY) === '1';

export function askForHelp(): Promise<void> {
  return new Promise((done) => {
    const root = document.createElement('div');
    root.id = 'help-ask';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Hilfen');
    let page = 0;
    const draw = () => {
      const p = PAGES[page];
      root.innerHTML = `<div><svg viewBox="0 0 640 270" aria-hidden="true">${p.art}</svg><h2>${p.title}</h2><p>${p.text}</p>
        <footer><button type="button" data-a="next">Weiter</button><button type="button" data-a="on" class="on">Aktivieren</button><button type="button" data-a="off">Schließen</button><i>${page + 1} von ${PAGES.length}</i></footer></div>`;
    };
    const finish = (on: boolean) => {
      localStorage.setItem(KEY, '1');
      updateUserSettings((s) => ({ ...s, help: on }));
      if (on) Coach.reset();
      window.removeEventListener('keydown', onKey, true);
      root.remove();
      done();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      finish(false);
    };
    root.addEventListener('click', (e) => {
      e.stopPropagation();
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'on' || a === 'off') return finish(a === 'on');
      if (a === 'next') {
        page = (page + 1) % PAGES.length;
        draw();
        root.querySelector<HTMLElement>('[data-a="next"]')!.focus();
      }
    });
    window.addEventListener('keydown', onKey, true);
    draw();
    document.body.appendChild(root);
    root.querySelector<HTMLElement>('.on')!.focus();
  });
}
