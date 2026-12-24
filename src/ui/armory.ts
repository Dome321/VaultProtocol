import { num } from '../i18n/lang';
import { gateOf, gateOpen } from '../core/levelgate';
import './armory.css';
import {
  applyOwned, buildOf, cartFor, cartTotal, checkout, isCarried, leaveHome, takeAlong, type CartItem,
} from '../core/arsenal';
import type { CampaignState } from '../core/campaign';
import { hqPerks } from '../core/headquarters';
import {
  attachmentById, attachmentsFor, isMelee, MAX_GUNS, plainBuild, reticleOf, resolveWeapon, RETICLE_COLORS, RETICLE_SHAPES, skinOf, skinsFor, weaponById,
  weaponRatings, WEAPONS, type AttachmentSlot, type Reticle, type ReticleShape, type WeaponBuild, type WeaponClass, type WeaponDef, type WeaponId,
} from '../core/weapons';
import { SLOT_LABEL_DE } from '../render/weapons/model';
import { drawReticle } from '../render/weapons/reticle';
import { skinSwatch } from '../render/weapons/skinTextures';
import { ArmoryStage, type Spot } from './armoryStage';
import { cash, esc } from './menu';

/**
 * Werkstatt: Waffe allein groß im Bild, Quadrate an jeder Anbaustelle, Teile und Tarnungen gelten sofort als Vorschau.
 * Gekauftes wird gleich umgebaut, alles andere wandert in den Warenkorb und wird zusammen bezahlt.
 */
const GROUPS: readonly [string, readonly WeaponClass[]][] = [
  ['Pistolen', ['pistol', 'revolver', 'machinePistol']], ['Maschinenpistolen', ['smg']], ['Flinten', ['shotgun']], ['Sturmgewehre', ['rifle']],
  ['Präzisionsgewehre', ['sniper']], ['Maschinengewehre', ['lmg']], ['Messer', ['melee']],
];
const SHAPE_DE: Record<ReticleShape, string> = {
  dot: 'Punkt', plus: 'Plus', x: 'Kreuz schräg', circle: 'Kreis', circledot: 'Kreis mit Punkt', chevron: 'Winkel', tee: 'Dreibein', gapcross: 'Offenes Kreuz', mildot: 'Teilstriche', corners: 'Ecken',
};
const COLOR_DE = ['Rot', 'Grün', 'Hellblau', 'Gelb', 'Pink', 'Orange', 'Weiß', 'Schwarz'];
const GUN_BARS = [['damage', 'Schaden'], ['precision', 'Genauigkeit'], ['fireRate', 'Feuerrate'], ['magazine', 'Magazin'], ['mobility', 'Beweglichkeit'], ['quiet', 'Lautlosigkeit']] as const;
const KNIFE_BARS = [['damage', 'Schaden'], ['precision', 'Reichweite'], ['fireRate', 'Schlagtempo'], ['magazine', 'Überwältigen'], ['mobility', 'Beweglichkeit'], ['quiet', 'Lautlosigkeit']] as const;
/** Beschriftung über oder unter der Waffe. */
const ABOVE = new Set<Spot>(['sight', 'barrel', 'skin', 'blade', 'muzzle']);
const spotName = (s: Spot): string => (s === 'skin' ? 'Tarnung' : SLOT_LABEL_DE[s]);
const secs = (n: number): string => `${num(n, { maximumFractionDigits: 1 })} s`;
const clone = (b: WeaponBuild): WeaponBuild => ({ ...b, attachments: { ...b.attachments }, ...(b.reticle ? { reticle: { ...b.reticle } } : {}) });

/** Entwürfe und Warenkorb überleben das Schließen, bis die Seite neu lädt. */
const drafts = new Map<WeaponId, WeaponBuild>();
const wanted = new Set<WeaponId>();
let active: { close(): void } | null = null;

export function hideArmory(): void {
  active?.close();
  active = null;
}

export function showArmory(state: CampaignState, onSave: () => void, onClose: () => void): void {
  hideArmory();
  const a = state.arsenal;
  const discount = hqPerks(state.hq).attachmentDiscount;
  let id: WeaponId = a.carry[0] ?? 'k9';
  let spot: Spot | null = null;
  let hover: WeaponBuild | null = null;
  let note = '';
  let bad = false;

  const root = document.createElement('div');
  root.id = 'armory-overlay';
  root.innerHTML = `
    <aside class="ar-list"><h1>Werkstatt</h1><div class="ar-weapons"></div></aside>
    <main class="ar-main">
      <canvas class="ar-canvas"></canvas>
      <svg class="ar-lines"></svg>
      <div class="ar-tags"></div>
      <header class="ar-head"><h2></h2><p></p><div class="ar-carry"></div></header>
      <section class="ar-strip"></section>
    </main>
    <aside class="ar-side">
      <div class="ar-money"></div>
      <div class="ar-stats"></div>
      <div class="ar-scope"><canvas class="ar-picture"></canvas><div class="ar-reticle"></div></div>
      <div class="ar-mut"></div>
    </aside>
    <footer class="ar-cart"></footer>`;
  document.body.appendChild(root);
  const q = <T extends Element = HTMLElement>(sel: string): T => root.querySelector<T>(sel)!;
  const [listEl, lines, tags, strip, cartEl, statsEl, picture, retEl] = ['.ar-weapons', '.ar-lines', '.ar-tags', '.ar-strip', '.ar-cart', '.ar-stats', '.ar-picture', '.ar-reticle'].map((s) => q(s)) as [HTMLElement, SVGSVGElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLCanvasElement, HTMLElement];

  // ---------- Zustand ----------
  const def = (): WeaponDef => weaponById(id)!;
  const owned = (w: WeaponId = id): boolean => !!a.weapons[w];
  const stored = (w: WeaponId = id): WeaponBuild => (owned(w) ? buildOf(a, w) : plainBuild(w));
  const draft = (w: WeaponId = id): WeaponBuild => drafts.get(w) ?? stored(w);
  const wishes = (): WeaponBuild[] => [...drafts.values()].filter((b) => owned(b.id) || wanted.has(b.id));
  const items = (): CartItem[] => cartFor(a, wishes(), discount);
  const say = (text: string, err = false) => {
    note = text;
    bad = err;
  };

  const change = (b: WeaponBuild): void => {
    hover = null;
    drafts.set(b.id, b);
    if (owned(b.id)) {
      applyOwned(a, b);
      onSave();
    }
    draw();
  };
  const withPart = (slot: AttachmentSlot, part: string | null): WeaponBuild => {
    const b = clone(draft());
    if (part) b.attachments[slot] = attachmentById(part)!.id;
    else delete b.attachments[slot];
    return b;
  };
  const withSkin = (skin: string | null): WeaponBuild => ({ ...clone(draft()), skin });
  /** Eine Position aus dem Warenkorb werfen: an dieser Stelle gilt wieder, was man besitzt. */
  const drop = (i: CartItem): void => {
    if (i.kind === 'weapon') wanted.delete(i.weapon);
    else {
      const b = clone(draft(i.weapon));
      const was = stored(i.weapon);
      if (i.kind === 'skin') b.skin = was.skin;
      else if (i.kind === 'mutation') b.mutated = false;
      else {
        const slot = attachmentById(i.id)!.slot;
        if (was.attachments[slot]) b.attachments[slot] = was.attachments[slot];
        else delete b.attachments[slot];
      }
      drafts.set(i.weapon, b);
    }
    draw();
  };

  const pay = (): void => {
    const list = items();
    const sum = cartTotal(list);
    if (!list.length) return;
    const late = list.find((i) => i.kind === 'weapon' && !gateOpen(state.xp, i.id));
    if (late) say(`${late.name} gibt es ab Stufe ${gateOf(late.id)}.`, true);
    else if (checkout(state, a, wishes(), discount) !== 'ok') say(`Es fehlen ${cash(sum - state.balance)}.`, true);
    else {
      for (const b of wishes()) drafts.delete(b.id);
      wanted.clear();
      onSave();
      say(`${list.length === 1 ? list[0].name : `${list.length} Teile`} gekauft und angebaut.`);
    }
    draw();
  };

  // ---------- Bühne ----------
  let tagEls = new Map<Spot, { tag: HTMLElement; line: SVGPolylineElement; box: SVGRectElement }>();
  const place = (): void => {
    const main = q('.ar-main');
    const W = main.clientWidth;
    const H = main.clientHeight;
    const top = q('.ar-head').offsetHeight + 14;
    const bottom = H - (spot ? strip.offsetHeight : 0) - 68;
    const pts = stage.spots();
    for (const up of [true, false]) {
      const row = pts.filter(([s]) => ABOVE.has(s) === up).sort((p, r) => p[1] - r[1]);
      let x = 20;
      const spread = row.map(([s, px]) => {
        const w = tagEls.get(s)?.tag.offsetWidth ?? 120;
        const left = Math.max(x, px - w / 2);
        x = left + w + 14;
        return { left, w };
      });
      // Nach rechts hinausgelaufen: von hinten zurückschieben
      let lim = W - 20;
      for (let i = spread.length - 1; i >= 0; i--) {
        spread[i].left = Math.min(spread[i].left, lim - spread[i].w);
        lim = spread[i].left - 14;
      }
      row.forEach(([s, px, py], i) => {
        const el = tagEls.get(s);
        if (!el) return;
        const { left, w } = spread[i];
        const ty = up ? top : bottom;
        el.tag.style.transform = `translate(${left.toFixed(1)}px,${ty.toFixed(1)}px)`;
        const cx = left + w / 2;
        const edge = up ? ty + el.tag.offsetHeight : ty;
        const knee = up ? Math.min(edge + 18, py - 14) : Math.max(edge - 18, py + 14);
        el.line.setAttribute('points', `${cx},${edge} ${cx},${knee} ${px},${up ? py - 11 : py + 11}`);
        el.box.setAttribute('x', String(px - 11));
        el.box.setAttribute('y', String(py - 11));
      });
    }
  };
  const stage = new ArmoryStage(q<HTMLCanvasElement>('.ar-canvas'), place);

  const pick = (s: Spot | null): void => {
    spot = s === spot ? null : s;
    hover = null;
    draw();
  };

  const buildTags = (): void => {
    const b = draft();
    tags.innerHTML = '';
    lines.innerHTML = '';
    tagEls = new Map();
    const all: Spot[] = [...def().slots, 'skin'];
    for (const s of all) {
      const tag = document.createElement('button');
      const part = s === 'skin' ? skinOf(id, b.skin)?.name ?? 'Werkszustand' : attachmentById(b.attachments[s] ?? '')?.name ?? (s === 'sight' && def().cls === 'sniper' ? 'Fernrohr ab Werk' : 'Standard');
      tag.className = `ar-tag${s === spot ? ' on' : ''}`;
      tag.dataset.spot = s;
      tag.innerHTML = `<b>${spotName(s)}</b><span>${esc(part)}</span>`;
      const ns = 'http://www.w3.org/2000/svg';
      const line = document.createElementNS(ns, 'polyline');
      const box = document.createElementNS(ns, 'rect');
      box.setAttribute('width', '22');
      box.setAttribute('height', '22');
      line.classList.toggle('on', s === spot);
      box.classList.toggle('on', s === spot);
      box.addEventListener('click', () => pick(s));
      tag.addEventListener('click', () => pick(s));
      const over = (on: boolean) => () => [line, box, tag].forEach((e) => e.classList.toggle('over', on));
      for (const e of [tag, box]) {
        e.addEventListener('mouseenter', over(true));
        e.addEventListener('mouseleave', over(false));
      }
      tags.appendChild(tag);
      lines.append(line, box);
      tagEls.set(s, { tag, line, box });
    }
  };

  // ---------- Einzelne Bereiche ----------
  const thumbs = new Map<string, HTMLCanvasElement>();
  const drawList = (): void => {
    if (!listEl.childElementCount) {
      for (const [label, classes] of GROUPS) {
        const h = document.createElement('h3');
        h.textContent = label;
        listEl.appendChild(h);
        for (const w of WEAPONS.filter((x) => classes.includes(x.cls))) {
          const el = document.createElement('button');
          el.className = 'ar-weapon';
          el.dataset.weapon = w.id;
          const c = document.createElement('canvas');
          c.width = 220;
          c.height = 88;
          thumbs.set(w.id, c);
          el.append(c, Object.assign(document.createElement('strong'), { textContent: w.name }), document.createElement('span'));
          listEl.appendChild(el);
        }
      }
    }
    for (const el of listEl.querySelectorAll<HTMLElement>('.ar-weapon')) {
      const w = el.dataset.weapon as WeaponId;
      el.classList.toggle('on', w === id);
      el.classList.toggle('mine', owned(w));
      const text = isCarried(a, w) ? 'dabei' : owned(w) ? 'zu Hause' : wanted.has(w) ? 'im Korb' : !gateOpen(state.xp, w) ? `Stufe ${gateOf(w)}` : cash(weaponById(w)!.price);
      const s = el.querySelector('span')!;
      if (s.textContent !== text) s.textContent = text;
      const c = thumbs.get(w)!;
      const bg = w === id ? '#ffd400' : '#141516';
      const key = JSON.stringify([draft(w), bg]);
      if (c.dataset.key !== key) {
        c.dataset.key = key;
        c.dataset.bg = bg;
        stage.thumb(c, draft(w));
      }
    }
  };

  const drawHead = (): void => {
    const d = def();
    q('.ar-head h2').textContent = d.name;
    q('.ar-head p').textContent = d.desc;
    const guns = a.carry.length;
    const buttons = owned()
      ? isCarried(a, id)
        ? `<button data-do="leave">Zu Hause lassen</button><em>${isMelee(id) ? 'Messer ist dabei' : `${guns} von ${MAX_GUNS} Schusswaffen dabei`}</em>`
        : `<button data-do="take">Mitnehmen</button><em>${isMelee(id) ? 'Ein Messer passt ins Gepäck' : `${guns} von ${MAX_GUNS} Schusswaffen dabei`}</em>`
      : wanted.has(id)
        ? '<button data-do="unwant">Aus dem Warenkorb nehmen</button>'
        : !gateOpen(state.xp, id)
          ? `<em>Gibt es ab Stufe ${gateOf(id)}. Testen kannst du sie schon.</em>`
          : `<button class="yes" data-do="want">In den Warenkorb</button><em>${cash(d.price)}</em>`;
    q('.ar-carry').innerHTML = `${buttons}<button data-do="test">Testen</button>`;
  };

  const drawStats = (): void => {
    const show = hover ?? draft();
    const cfg = resolveWeapon(show);
    const now = weaponRatings(cfg);
    const base = weaponRatings(resolveWeapon(hover ? draft() : stored()));
    statsEl.innerHTML = (isMelee(id) ? KNIFE_BARS : GUN_BARS).map(([k, label]) => {
      const [n, b] = [now[k], base[k]];
      const lo = Math.min(n, b);
      return `<div class="st"><span>${label}</span><b class="${n > b ? 'up' : n < b ? 'down' : ''}">${n}${n !== b ? ` (${n > b ? '+' : ''}${n - b})` : ''}</b>
        <i><u style="width:${lo}%"></u>${n !== b ? `<u class="${n > b ? 'up' : 'down'}" style="left:${lo}%;width:${Math.abs(n - b)}%"></u>` : ''}</i></div>`;
    }).join('') + `<p>${isMelee(id)
      ? `${Math.round(cfg.damage)} Schaden, alle ${secs(cfg.interval)} ein Hieb`
      : `${Math.round(cfg.damage)}${cfg.pellets ? ` × ${cfg.pellets}` : ''} Schaden, ${cfg.magazine} Schuss, Nachladen ${secs(cfg.reloadTime)}`}</p>`;
  };

  let picKey = '';
  const drawScope = (): void => {
    const box = q('.ar-scope');
    const melee = isMelee(id);
    box.style.display = melee ? 'none' : '';
    if (melee) return;
    const b = hover ?? draft();
    const optic = !!b.attachments.sight || def().cls === 'sniper';
    // Laser und Magazin ändern das Bild nicht, alles andere kann vor der Linse zu sehen sein
    const key = JSON.stringify([b, picture.clientWidth]);
    if (key !== picKey) {
      picKey = key;
      const dpr = Math.min(devicePixelRatio, 2);
      picture.width = Math.round((picture.clientWidth || 300) * dpr);
      picture.height = Math.round(picture.width * 0.62);
      stage.scopePicture(picture, b);
    }
    if (!optic) {
      retEl.innerHTML = '<p>Offenes Visier. Mit einer Optik wählst du hier Zeichen, Farbe und Größe.</p>';
      return;
    }
    const r = reticleOf(b);
    retEl.innerHTML = `<div class="rt-shapes">${RETICLE_SHAPES.map((s) => `<button data-shape="${s}" class="${s === r.shape ? 'on' : ''}" title="${SHAPE_DE[s]}" aria-label="${SHAPE_DE[s]}"><canvas width="56" height="56"></canvas></button>`).join('')}</div>
      <div class="rt-row">${RETICLE_COLORS.map((c, i) => `<button data-color="${i}" class="rt-color${i === r.color ? ' on' : ''}" title="${COLOR_DE[i]}" aria-label="${COLOR_DE[i]}" style="background:#${c.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
      <div class="rt-row">${['Klein', 'Mittel', 'Groß'].map((t, i) => `<button data-size="${i + 1}" class="rt-size${i + 1 === r.size ? ' on' : ''}">${t}</button>`).join('')}</div>`;
    for (const el of retEl.querySelectorAll<HTMLElement>('[data-shape]')) {
      const g = el.querySelector('canvas')!.getContext('2d')!;
      const shape = el.dataset.shape as ReticleShape;
      drawReticle(g, { shape, color: r.color, size: 2 }, 28, shape === 'chevron' ? 22 : 28, shape === 'mildot' ? 7 : 17);
    }
  };

  const drawMutation = (): void => {
    const m = def().mutation;
    const own = a.weapons[id];
    const on = draft().mutated;
    q('.ar-mut').innerHTML = `<h3>Mutation: ${esc(m.name)}</h3><p>${esc(m.desc)}</p>
      <button data-do="mutate" class="${on ? 'on' : ''}">${own?.mutation ? (on ? 'Ausschalten' : 'Einschalten') : on ? 'Doch nicht' : `Dazunehmen für ${cash(m.price)}`}</button>`;
  };

  const drawStrip = (): void => {
    strip.classList.toggle('open', spot !== null);
    if (!spot) {
      strip.innerHTML = '';
      strip.dataset.for = '';
      return;
    }
    const b = draft();
    const own = a.weapons[id];
    const card = (key: string, name: string, on: boolean, mine: boolean, price: number, body: string) => `<button class="ar-card${on ? ' on' : ''}" data-part="${esc(key)}">
      ${body}<strong>${esc(name)}</strong><em>${on ? (mine ? 'angebaut' : `${own || wanted.has(id) ? 'im Korb' : 'ausgewählt'}, ${cash(price)}`) : mine ? 'gehört dir' : cash(price)}</em></button>`;
    const keep = strip.dataset.for === `${id}:${spot}` ? strip.querySelector('.ar-cards')?.scrollLeft ?? 0 : 0;
    strip.dataset.for = `${id}:${spot}`;
    let html: string;
    if (spot === 'skin') {
      html = card('', 'Werkszustand', b.skin === null, true, 0, '<div class="sw sw-none"></div>') + skinsFor(id)
        .map((s) => card(s.id, s.name, b.skin === s.id, !!own?.skins.includes(s.id), s.price, `<div class="sw" style="background-image:url(${skinSwatch(s)})"></div>`)).join('');
    } else {
      const slot = spot;
      html = card('', slot === 'sight' && def().cls === 'sniper' ? 'Fernrohr ab Werk' : 'Standard', !b.attachments[slot], true, 0, '<p>Ohne Zubehör, so wie die Waffe verkauft wird.</p>') + attachmentsFor(id).filter((x) => x.slot === slot)
        .map((x) => card(x.id, x.name, b.attachments[slot] === x.id, !!own?.attachments.includes(x.id), Math.round(x.price * (1 - discount)), `<p><b>+ ${esc(x.pro)}</b><br>− ${esc(x.con)}</p>`)).join('');
    }
    strip.innerHTML = `<h3>${spotName(spot)}</h3><button class="ar-close" data-do="closeStrip" aria-label="Teile schließen">Fertig</button><div class="ar-cards${spot === 'skin' ? ' skins' : ''}">${html}</div>`;
    strip.querySelector('.ar-cards')!.scrollLeft = keep;
  };

  const drawCart = (): void => {
    const list = items();
    const sum = cartTotal(list);
    const short = sum - state.balance;
    cartEl.innerHTML = `<button data-do="close" class="ar-back">Zurück</button>
      <div class="ar-items">${list.length
        ? list.map((i, n) => `<span>${i.kind === 'weapon' ? '' : `${esc(weaponById(i.weapon)!.name)}: `}${esc(i.name)} <b>${cash(i.price)}</b><button data-drop="${n}" aria-label="${esc(i.name)} entfernen">×</button></span>`).join('')
        : `<p>${!owned() && JSON.stringify(draft()) !== JSON.stringify(plainBuild(id)) ? 'Leg die Waffe in den Warenkorb, dann kommen die gewählten Teile mit.' : 'Quadrat anklicken zum Umbauen. Neue Teile landen hier im Warenkorb. Ziehen dreht die Waffe, Mausrad zoomt.'}</p>`}</div>
      <div class="ar-note${bad ? ' bad' : ''}">${esc(note || (list.length && short > 0 ? `Es fehlen ${cash(short)}` : ''))}</div>
      <button data-do="pay" class="ar-pay" ${list.length && short <= 0 ? '' : 'disabled'}>${list.length ? `Bezahlen ${cash(sum)}` : 'Bezahlen'}</button>`;
    q('.ar-money').innerHTML = `<b>${cash(state.balance)}</b>${discount > 0 ? `<span>Werkbank: ${Math.round(discount * 100)} % Rabatt auf Teile</span>` : ''}`;
  };

  /** Nur Vorschau: beim Überfahren eines Teils. */
  const preview = (): void => {
    stage.setBuild(hover ?? draft());
    drawStats();
    drawScope();
  };
  function draw(): void {
    stage.setBuild(hover ?? draft());
    drawList();
    drawHead();
    buildTags();
    drawStrip();
    stage.setSpot(spot, spot ? strip.offsetHeight : 0);
    drawStats();
    drawScope();
    drawMutation();
    drawCart();
  }

  // ---------- Bedienung ----------
  const select = (w: WeaponId): void => {
    if (w === id) return;
    id = w;
    if (spot && spot !== 'skin' && !def().slots.includes(spot)) spot = null;
    hover = null;
    say('');
    draw();
    listEl.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  };
  const test = (): void => {
    root.classList.add('testing');
    stage.startTrial(draft(), () => {
      root.classList.remove('testing');
      picKey = '';
      draw();
    });
  };
  const setReticle = (r: Partial<Reticle>): void => change({ ...clone(draft()), reticle: { ...reticleOf(draft()), ...r } });

  root.addEventListener('click', (e) => {
    const t = (e.target as Element).closest<HTMLElement>('button');
    if (!t) return;
    const d = t.dataset;
    say('');
    if (d.weapon) return select(d.weapon as WeaponId);
    if (d.part !== undefined) return change(spot === 'skin' ? withSkin(d.part || null) : withPart(spot as AttachmentSlot, d.part || null));
    if (d.shape) return setReticle({ shape: d.shape as ReticleShape });
    if (d.color) return setReticle({ color: Number(d.color) });
    if (d.size) return setReticle({ size: Number(d.size) as Reticle['size'] });
    if (d.drop) return drop(items()[Number(d.drop)]);
    switch (d.do) {
      case 'want':
        wanted.add(id);
        if (!drafts.has(id)) drafts.set(id, plainBuild(id));
        return draw();
      case 'unwant': wanted.delete(id); return draw();
      case 'take': {
        const res = takeAlong(a, id);
        if (res === 'full') say(`Mehr als ${MAX_GUNS} Schusswaffen kannst du nicht tragen. Lass erst eine zu Hause.`, true);
        else onSave();
        return draw();
      }
      case 'leave':
        if (leaveHome(a, id)) onSave();
        else say('Eine Schusswaffe muss mit.', true);
        return draw();
      case 'mutate': return change({ ...clone(draft()), mutated: !draft().mutated });
      case 'test': return test();
      case 'pay': return pay();
      case 'closeStrip': return pick(null);
      case 'close': return leave();
    }
  });
  // Teile schon beim Überfahren zeigen
  strip.addEventListener('mouseover', (e) => {
    const c = (e.target as Element).closest<HTMLElement>('[data-part]');
    if (!c) return;
    const part = c.dataset.part || null;
    hover = spot === 'skin' ? withSkin(part) : withPart(spot as AttachmentSlot, part);
    preview();
  });
  strip.addEventListener('mouseleave', () => {
    if (!hover) return;
    hover = null;
    preview();
  });
  strip.addEventListener('wheel', (e) => {
    const c = strip.querySelector('.ar-cards');
    if (c) c.scrollLeft += e.deltaY;
  }, { passive: true });

  const onKey = (e: KeyboardEvent): void => {
    if (stage.testing) return;
    if (!['Escape', 'ArrowUp', 'ArrowDown', 'KeyT'].includes(e.code)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code === 'Escape') spot ? pick(null) : leave();
    else if (e.code === 'KeyT') test();
    else {
      const order = GROUPS.flatMap(([, c]) => WEAPONS.filter((w) => c.includes(w.cls)).map((w) => w.id));
      select(order[(order.indexOf(id) + (e.code === 'ArrowDown' ? 1 : order.length - 1)) % order.length]);
    }
  };
  window.addEventListener('keydown', onKey, true);

  const close = (): void => {
    window.removeEventListener('keydown', onKey, true);
    stage.dispose();
    root.remove();
  };
  function leave(): void {
    hideArmory();
    onClose();
  }
  active = { close };
  (window as unknown as Record<string, unknown>).__armory = { stage, select, pick, draft, items, state };
  draw();
}
