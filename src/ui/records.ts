import { num } from '../i18n/lang';
import { ALL_HEISTS, campaignSummary, isMissionUnlocked, serialize, type CampaignState } from '../core/campaign';
import { CHAPTERS, STORY } from '../core/story';
import { ACHIEVEMENTS } from '../core/achievements';
import { challengesFor } from '../core/challenges';
import { DIFFICULTIES } from '../core/difficulty';
import { levelOf, levelReward, titleOf, xpAt } from '../core/level';
import { unlockLevels, unlocksAt } from '../core/unlocks';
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
  const KIND = { map: 'Karte', weapon: 'Waffe', tool: 'Werkzeug', wear: 'Kleidung' } as const;
  const feats: MenuPage = {
    title: 'Erfolge',
    dense: true,
    entries: () => ACHIEVEMENTS.map((a) => {
      const got = c.achievements.includes(a.id);
      const p = a.progress?.(c);
      const state = p && p[1] > 1 ? `${num(p[0])} von ${num(p[1])}` : '';
      return { label: a.name, value: got ? 'Geschafft' : state, focus: self, detail: `<h2>${esc(a.name)}</h2><p>${esc(a.desc)}</p>${got ? '<p><b>Geschafft</b></p>' : state ? `<p>Stand: <b>${state}</b></p>` : ''}` };
    }),
  };
  const levels: MenuPage = {
    title: 'Stufen',
    dense: true,
    entries: () => unlockLevels().map((l) => {
      const got = levelOf(c.xp) >= l;
      return {
        label: `Stufe ${l}`, value: got ? 'Erreicht' : `Noch ${num(Math.ceil(xpAt(l) - c.xp))} Punkte`, focus: self,
        detail: `<h2>Stufe ${l}, ${titleOf(l)}</h2><p>Prämie: ${cash(levelReward(l))}</p><ul>${unlocksAt(l).map((u) => row(esc(u.name), KIND[u.kind])).join('')}</ul>`,
      };
    }),
  };
  const story: MenuPage = {
    title: 'Geschichte',
    dense: true,
    entries: () => CHAPTERS.map((ch) => {
      const open = ch.missions.filter((id) => isMissionUnlocked(c, id));
      const all = ch.missions.every((id) => c.missions[id]?.completed);
      return {
        label: ch.title, value: all ? 'Geschafft' : open.length ? 'Läuft' : 'Gesperrt', focus: self,
        detail: `<h2>${esc(ch.title)}</h2>${open.length ? open.map((id) => `<p>${esc(STORY[id].intro)}</p>${c.missions[id]?.completed ? `<p>${esc(STORY[id].outro)}</p>` : ''}`).join('') : '<p>Schaff erst die Missionen davor.</p>'}`,
      };
    }),
  };
  const records: MenuPage = {
    title: 'Akten',
    dense: true,
    entries: () => [
      { label: 'Übersicht', detail: totals(), focus: self },
      { label: 'Geschichte', action: () => menu.push(story) },
      { label: 'Erfolge', value: `${c.achievements.length} von ${ACHIEVEMENTS.length}`, action: () => menu.push(feats) },
      { label: 'Stufen', value: `Stufe ${levelOf(c.xp)}`, action: () => menu.push(levels) },
      ...ALL_HEISTS.map((m) => ({ label: m.name, value: c.missions[m.id]?.bestRank ? `Rang ${c.missions[m.id].bestRank}` : '', detail: mission(m.id, m.name) })),
      { label: 'Spielstand sichern oder laden', action: () => menu.push(save) },
    ],
  };
  return { records, save };
}
