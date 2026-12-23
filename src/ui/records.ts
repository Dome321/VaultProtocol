import { ALL_HEISTS, campaignSummary, serialize, type CampaignState } from '../core/campaign';
import { challengesFor } from '../core/challenges';
import { DIFFICULTIES } from '../core/difficulty';
import { exportCode, importCode, importErrorText } from '../core/savecode';
import { cash, esc, type Menu, type MenuEntry, type MenuPage } from './menu';

/** Seiten „Akten“: Zahlen der Kampagne, Rekorde je Einsatz, Spielstand sichern und laden. */

const SAVE_KEY = 'vaultprotocol.campaign';
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const row = (label: string, value: string) => `<li style="display:flex;justify-content:space-between;gap:24px"><span>${label}</span><b>${value}</b></li>`;

export function createRecords(c: CampaignState, menu: Menu, self: () => void): { records: MenuPage; save: MenuPage } {
  const totals = (): string => {
    const s = campaignSummary(c);
    return `<h2>Bisher</h2><ul>${[
      row('Einsätze', String(s.stats.heists)), row('Beute', cash(s.stats.totalLoot)), row('Missionen geschafft', `${s.missionsDone} von ${s.missionsTotal}`), row('Unbemerkt geschafft', String(s.ghostMissions)),
      row('Herausforderungen', `${s.challengesDone} von ${s.challengesTotal}`), row('Festgenommen', String(s.stats.arrests)), row('Von Mara getragen', cash(s.stats.crewLoot)),
      ...(s.missionsDone ? [row('Alle Bestzeiten zusammen', clock(s.bestTimeTotal))] : []),
    ].join('')}</ul>`;
  };
  const mission = (id: string, name: string): string => {
    const top = c.boards?.[id] ?? [];
    const goals = challengesFor(id);
    return `<h2>${esc(name)}</h2>
      ${top.length ? `<ul>${top.map((e, i) => `<li style="display:flex;gap:14px"><b style="width:1.2em">${i + 1}</b><span style="flex:1">${cash(e.loot)}, ${clock(e.time)}${e.ghost ? ', unbemerkt' : ''}<br><small>${esc(DIFFICULTIES[e.difficulty]?.label ?? e.difficulty)}${e.date ? `, ${esc(e.date)}` : ''}</small></span><b>${e.rank}</b></li>`).join('')}</ul>` : '<p>Hier warst du noch nicht erfolgreich.</p>'}
      ${goals.length ? `<p>Herausforderungen</p><ul>${goals.map((g) => `<li style="opacity:${c.challenges.includes(g.id) ? 1 : 0.6}">${c.challenges.includes(g.id) ? '<b>Geschafft:</b> ' : ''}${esc(g.label)}</li>`).join('')}</ul>` : ''}`;
  };

  let code = '';
  const save: MenuPage = {
    title: 'Spielstand',
    dense: true,
    entries: (): MenuEntry[] => [
      { label: 'Code kopieren', detail: '<h2>Spielstand sichern</h2><p>Der Code enthält Geld, Waffen, Hauptquartier und Rekorde. Bewahre ihn irgendwo auf oder nimm ihn mit auf einen anderen PC.</p>', action: () => {
        code = exportCode(c);
        // Über http im WLAN gibt es keine Zwischenablage; der Code steht dann im Feld darunter
        void (navigator.clipboard?.writeText(code) ?? Promise.reject(new Error())).then(() => menu.say('Der Code ist in der Zwischenablage'), () => menu.say('Kopier den Code aus dem Feld'));
        menu.render();
      } },
      { label: 'Code', input: { value: code, placeholder: 'Hier einfügen', maxLength: 200000, commit: (v) => { code = v; } } },
      { label: 'Laden', detail: '<h2>Spielstand laden</h2><p>Der jetzige Spielstand wird dabei ersetzt.</p>', action: () => {
        const res = importCode(code);
        if (!res.ok) return menu.say(importErrorText(res.reason));
        menu.push({
          title: 'Ersetzen?',
          entries: () => [
            { label: 'Ja, laden', detail: `<h2>Spielstand laden</h2><p>Kontostand im Code: <b>${cash(res.state.balance)}</b>. Dein jetziger Spielstand mit ${cash(c.balance)} ist danach weg.</p>`, action: () => {
              localStorage.setItem(SAVE_KEY, serialize(res.state));
              location.reload();
            } },
            { label: 'Nein', action: () => menu.back() },
          ],
        });
      } },
    ],
  };
  const records: MenuPage = {
    title: 'Akten',
    dense: true,
    entries: () => [
      { label: 'Übersicht', detail: totals(), focus: self },
      ...ALL_HEISTS.map((m) => ({ label: m.name, value: c.missions[m.id]?.bestRank ? `Rang ${c.missions[m.id].bestRank}` : '', detail: mission(m.id, m.name) })),
      { label: 'Spielstand sichern oder laden', action: () => menu.push(save) },
    ],
  };
  return { records, save };
}
