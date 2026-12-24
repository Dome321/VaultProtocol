import type { HeistSession } from '../core/heist';
import { WEB } from '../edition';
import type { WeaponClass } from '../core/weaponCatalog';
import { WEAPONS } from '../core/weapons';
import type { Gadget } from '../render/player';
import { esc } from './menu';

/** Inventarleiste unten rechts: Hand, Waffen, Ausrüstung, jeweils mit ihrer Taste. */
const ICON: Record<WeaponClass | 'hand' | Gadget, string> = {
  hand: 'M14 26V12h3v8h1V8h3v12h1V7h3v13h1v-10h3v15l-3 7H18z',
  pistol: 'M6 10h30v7H22l-3 13h-9l3-13H6z',
  revolver: 'M6 11h30v4H25v5h-6l-3 11H8l4-12-6-3z',
  machinePistol: 'M4 10h34v6H26v12h-5V17h-3l-3 13H8l3-14H4z',
  smg: 'M2 11h40v5H28v13h-6V17h-5l-2 11H9l2-11H2z',
  shotgun: 'M2 14l14-3h28v3H34v4H20l-6 2-8 6H2z',
  rifle: 'M1 13l12-3h31v3H33l2 14h-6l-3-13h-6l-3 9h-5l2-9-13 6z',
  sniper: 'M1 16l12-3h32v2H28l-2 5h-5l-2 7h-5l2-9-13 5zM16 7h14v4H16z',
  lmg: 'M1 12l10-3h34v4H34v12H20v-9l-7 8H8l2-8-9 3zM36 15l5 13h-2l-6-13z',
  melee: WEB ? 'M3 25l10-7 4 5-10 7zM15 16L34 5l3 4-19 12zM36 3l6-2-4 5 4 1-6 5 1-5z' : 'M4 25l8-6 4 4-8 6zM15 17L38 6l3 1-3 5-18 10z',
  coin: 'M23 7a11 11 0 1 0 .1 0zM23 11v14h-3V13l-2 1v-3l3-2h2z',
  jammer: 'M15 14h16v18H15zM18 4h2v9h-2zM22 2h2v11h-2zM26 4h2v9h-2z',
};

export function slotBar(s: HeistSession, gadget: Gadget | null): string {
  const p = s.player;
  const cell = (key: number, icon: keyof typeof ICON, on: boolean, title: string, extra = '', off = false) =>
    `<div class="slot${on ? ' on' : ''}${off ? ' off' : ''}" title="${esc(title)}"><kbd>${key}</kbd><svg viewBox="0 0 46 36" aria-hidden="true"><path d="${ICON[icon]}"/></svg><span>${extra}</span></div>`;
  const out = [cell(1, 'hand', p.unarmed && !gadget, 'Hand')];
  p.weapons.forEach((w, i) => {
    const def = WEAPONS.find((x) => x.id === w.config.id);
    out.push(cell(i + 2, def?.cls ?? 'pistol', !p.unarmed && p.active === i, def?.name ?? 'Pistole', w.config.melee ? '' : String(w.ammo + w.reserve), !w.config.melee && w.ammo + w.reserve === 0));
  });
  // Münze und Störsender belegen keinen Platz: kleine Zeichen neben der Leiste, direkt mit ihrer Taste benutzt
  const small = (key: string, icon: Gadget, title: string, text: string) => `<div class="slot-mini" title="${title}"><svg viewBox="0 0 46 36" aria-hidden="true"><path d="${ICON[icon]}"/></svg><b>${text}</b><kbd>${key}</kbd></div>`;
  const mini = (s.throwables > 0 ? small('T', 'coin', 'Münze werfen', String(s.throwables)) : '') + (s.hasJammer ? small('H', 'jammer', 'Störsender', s.jammerCooldown > 0 ? `${Math.ceil(s.jammerCooldown)} s` : '') : '');
  return (mini ? `<div class="slot-minis">${mini}</div>` : '') + out.join('');
}
