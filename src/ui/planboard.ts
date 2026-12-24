import './planboard.css';
import type { MissionDefinition } from '../core/mission';
import {
  markDistance, PLAN_APPROACHES, PLAN_COLORS, PLAN_LIMITS, PLAN_ROLES, PLAN_SYMBOLS, symbolLabel, thinPoints, type PlanMark, type PlanSymbol,
} from '../core/planboard';
import type { PlanStore } from '../planStore';
import { KOOP_COLOR_HEX } from '../render/models/operative';
import { esc } from './menu';
import { drawMarks, drawMission, drawSign, fitView, missionBounds, missionPlaces, signSize, type MapLayers, type MapView } from './planMap';

/**
 * Planungstafel: links der Ablauf, in der Mitte der Grundriss zum Bemalen, rechts der Notizzettel-Chat.
 * Alle Änderungen laufen über `PlanStore`, im Koop sieht sie die ganze Crew sofort.
 */
export interface PlanBoardHooks {
  store: PlanStore;
  missions: Record<string, MissionDefinition>;
  /** Auswählbare Missionen in Reihenfolge. */
  choices: { id: string; name: string }[];
  /** Rundgänge der Wachen sind nur mit Planungstafel bekannt. */
  routes: boolean;
  /** „Einsatz starten“ anbieten. */
  onStart?: (missionId: string) => void;
  onClose: () => void;
}

type Tool = 'move' | 'pen' | 'arrow' | 'text' | 'erase' | 'point' | 'sign';
const TOOLS: readonly [Tool, string, string][] = [
  ['move', 'Verschieben', 'Karte oder Symbole ziehen, Mausrad zoomt'], ['pen', 'Stift', 'Mit gedrückter Maustaste zeichnen'], ['arrow', 'Pfeil', 'Weg ziehen, am Ende sitzt die Spitze'],
  ['text', 'Text', 'Stelle anklicken und schreiben'], ['erase', 'Radierer', 'Über Striche und Symbole wischen'], ['point', 'Zeigen', 'Klick zeigt allen kurz diese Stelle'],
];

let open: { close(): void } | null = null;
export const planBoardOpen = (): boolean => open !== null;
export function closePlanBoard(): void {
  open?.close();
}

const uid = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function openPlanBoard(hooks: PlanBoardHooks): void {
  closePlanBoard();
  const { store } = hooks;
  const root = document.createElement('div');
  root.id = 'plan-board';
  root.innerHTML = `
    <header><h1>Planung</h1><div class="pb-mission"></div><div class="pb-layers"></div><button class="pb-close" data-do="close">Fertig</button></header>
    <aside class="pb-plan"></aside>
    <main>
      <div class="pb-tools"></div>
      <div class="pb-map"><canvas></canvas><div class="pb-tip"></div></div>
      <div class="pb-signs"></div>
    </main>
    <aside class="pb-notes"><h2>Notizen</h2><div class="pb-list"></div><form><textarea rows="2" maxlength="${PLAN_LIMITS.note}" placeholder="Zettel schreiben" aria-label="Notiz"></textarea><button>Anheften</button></form></aside>`;
  document.body.appendChild(root);
  const q = <T extends HTMLElement = HTMLElement>(s: string): T => root.querySelector<T>(s)!;
  const canvas = q<HTMLCanvasElement>('.pb-map canvas');
  const mapEl = q('.pb-map');
  const g = canvas.getContext('2d')!;

  let tool: Tool = 'pen';
  let symbol: PlanSymbol = 'warten';
  let color = store.me;
  const layers: MapLayers = { guards: hooks.routes, cameras: true, targets: true };
  let view: MapView | null = null;
  let hot: PlanMark | null = null;
  let draft: PlanMark | null = null;
  let grab: { x: number; y: number; view: MapView } | null = null;
  let dragged: PlanMark | null = null;
  let erased = new Set<string>();
  let clearing = 0;
  let sentAt = 0;
  /** Eigene Markierungen in Reihenfolge, für „Rückgängig“. */
  const mine: string[] = [];
  const mission = () => hooks.missions[store.board.mission];

  // ---------- Karte ----------
  let base: HTMLCanvasElement | null = null;
  let baseKey = '';
  const dpr = () => Math.min(devicePixelRatio, 2);
  const size = () => ({ w: mapEl.clientWidth, h: mapEl.clientHeight });
  const paint = (): void => {
    const { w, h } = size();
    const m = mission();
    if (!m || !w || !h) return;
    const k = dpr();
    if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) {
      canvas.width = Math.round(w * k);
      canvas.height = Math.round(h * k);
    }
    view ??= fitView(missionBounds(m), w, h);
    const key = JSON.stringify([m.id, view, w, h, layers]);
    if (key !== baseKey) {
      baseKey = key;
      base ??= document.createElement('canvas');
      base.width = canvas.width;
      base.height = canvas.height;
      const b = base.getContext('2d')!;
      b.setTransform(k, 0, 0, k, 0, 0);
      drawMission(b, m, view, w, h, layers, 1);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(base!, 0, 0);
    g.setTransform(k, 0, 0, k, 0, 0);
    const moving = draft ?? dragged;
    drawMarks(g, [...store.plan.marks.filter((x) => !erased.has(x.id) && x.id !== moving?.id), ...(moving ? [moving] : [])], view, w, h, 1, hot?.id);
    const now = performance.now();
    for (const p of store.pointers) {
      if (p.until < now) continue;
      const [x, y] = [(p.x - view.cx) * view.scale + w / 2, (p.z - view.cz) * view.scale + h / 2];
      const t = ((now / 700) % 1 + 1) % 1;
      g.strokeStyle = p.color;
      for (const [r, a] of [[8 + t * 30, 1 - t], [8, 1]]) {
        g.globalAlpha = a;
        g.lineWidth = 4;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.font = "700 19px 'Barlow Condensed', sans-serif";
      const tw = g.measureText(p.name).width + 14;
      g.fillStyle = p.color;
      g.fillRect(x + 14, y - 13, tw, 25);
      g.fillStyle = '#141516';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(p.name, x + 21, y + 1);
    }
  };
  const world = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left - r.width / 2) / view!.scale + view!.cx, (e.clientY - r.top - r.height / 2) / view!.scale + view!.cz];
  };
  /** Oberste Markierung unter dem Zeiger. */
  const pick = (x: number, z: number): PlanMark | null => {
    const near = (m: PlanMark) => (m.kind === 'stroke' ? 9 : signSize(view!, 1) * 0.6) / view!.scale;
    return [...store.plan.marks].reverse().find((m) => !erased.has(m.id) && markDistance(m, x, z) <= near(m)) ?? null;
  };
  const add = (m: PlanMark): void => {
    if (!mine.includes(m.id)) mine.push(m.id);
    store.send({ do: 'mark', mark: m });
  };
  const tip = (e: PointerEvent, x: number, z: number): void => {
    const el = q('.pb-tip');
    const place = layers.targets && missionPlaces(mission()).find((p) => Math.hypot(p.x - x, p.z - z) * view!.scale < 11);
    const label = hot?.kind === 'sign' ? symbolLabel(hot.symbol) : place ? `${place.label}${place.maybe ? ' (vielleicht hier)' : ''}` : '';
    el.textContent = label;
    el.style.display = label ? '' : 'none';
    const r = mapEl.getBoundingClientRect();
    el.style.transform = `translate(${Math.min(e.clientX - r.left + 14, r.width - 220)}px, ${e.clientY - r.top + 16}px)`;
  };

  const writeAt = (x: number, z: number): void => {
    mapEl.querySelector('input')?.remove();
    const inp = document.createElement('input');
    inp.maxLength = PLAN_LIMITS.text;
    inp.setAttribute('aria-label', 'Text auf der Karte');
    const { w, h } = size();
    inp.style.left = `${Math.min(w - 230, Math.max(0, (x - view!.cx) * view!.scale + w / 2 - 110))}px`;
    inp.style.top = `${(z - view!.cz) * view!.scale + h / 2 - 18}px`;
    mapEl.appendChild(inp);
    let done = false;
    const finish = (keep: boolean) => {
      if (done) return;
      done = true;
      if (keep && inp.value.trim()) add({ id: uid(), kind: 'text', color, text: inp.value.trim(), x, z });
      inp.remove();
    };
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    inp.addEventListener('blur', () => finish(true));
    requestAnimationFrame(() => inp.focus());
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (!view) return;
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    // Der Zeiger des Controllers ist dem Browser unbekannt und lässt sich nicht festhalten
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
    const [x, z] = world(e);
    if (e.button === 1 || (e.button === 0 && tool === 'move')) {
      const m = tool === 'move' && e.button === 0 ? pick(x, z) : null;
      if (m && m.kind !== 'stroke') dragged = { ...m };
      else grab = { x: e.clientX, y: e.clientY, view: { ...view } };
    } else if (e.button === 2) {
      const m = pick(x, z);
      if (m) store.send({ do: 'erase', ids: [m.id] });
    } else if (e.button !== 0) return;
    else if (tool === 'pen' || tool === 'arrow') draft = { id: uid(), kind: 'stroke', color, arrow: tool === 'arrow', pts: [x, z] };
    else if (tool === 'erase') {
      const m = pick(x, z);
      erased = new Set(m ? [m.id] : []);
      grab = { x: NaN, y: NaN, view };
    } else if (tool === 'point') store.send({ do: 'point', x, z });
    else if (tool === 'text') writeAt(x, z);
    else if (tool === 'sign') add({ id: uid(), kind: 'sign', color, symbol, x, z });
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!view) return;
    const [x, z] = world(e);
    if (draft?.kind === 'stroke') {
      const p = draft.pts;
      if (Math.hypot(p[p.length - 2] - x, p[p.length - 1] - z) * view.scale > 2.5) p.push(x, z);
      // Beim Zeichnen schon mitschicken, damit die anderen zusehen können
      if (p.length >= 4 && performance.now() - sentAt > 120) {
        sentAt = performance.now();
        add({ ...draft, pts: thinPoints(p).slice(0, PLAN_LIMITS.points) });
      }
    } else if (dragged && dragged.kind !== 'stroke') {
      dragged = { ...dragged, x, z };
    } else if (grab && tool === 'erase' && Number.isNaN(grab.x)) {
      const m = pick(x, z);
      if (m) erased.add(m.id);
    } else if (grab) {
      view = { ...grab.view, cx: grab.view.cx - (e.clientX - grab.x) / view.scale, cz: grab.view.cz - (e.clientY - grab.y) / view.scale };
    } else {
      hot = tool === 'move' || tool === 'erase' ? pick(x, z) : null;
      canvas.style.cursor = tool === 'move' ? (hot && hot.kind !== 'stroke' ? 'move' : 'grab') : 'crosshair';
      tip(e, x, z);
    }
  });
  const release = (): void => {
    if (draft?.kind === 'stroke' && draft.pts.length >= 4) add({ ...draft, pts: thinPoints(draft.pts).slice(0, PLAN_LIMITS.points) });
    if (dragged) store.send({ do: 'mark', mark: dragged });
    if (erased.size) store.send({ do: 'erase', ids: [...erased] });
    draft = dragged = null;
    grab = null;
    // Bis die Antwort des Servers da ist, bleibt Radiertes verborgen
    if (erased.size) setTimeout(() => (erased = new Set()), 400);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerleave', () => {
    hot = null;
    q('.pb-tip').style.display = 'none';
  });
  canvas.addEventListener('wheel', (e) => {
    if (!view) return;
    e.preventDefault();
    const [x, z] = world(e);
    const fit = fitView(missionBounds(mission()), size().w, size().h).scale;
    const scale = Math.min(fit * 8, Math.max(fit * 0.8, view.scale * (e.deltaY > 0 ? 0.87 : 1.15)));
    const k = view.scale / scale;
    view = { scale, cx: x + (view.cx - x) * k, cz: z + (view.cz - z) * k };
  }, { passive: false });

  // ---------- Leisten ----------
  const undo = (): void => {
    const have = new Set(store.plan.marks.map((m) => m.id));
    while (mine.length) {
      const id = mine.pop()!;
      if (have.has(id)) return store.send({ do: 'erase', ids: [id] });
    }
  };
  const drawTools = (): void => {
    q('.pb-tools').innerHTML = `${TOOLS.map(([t, label, hint], i) => `<button data-tool="${t}" class="${t === tool ? 'on' : ''}" title="${hint} (Taste ${i + 1})">${label}</button>`).join('')}
      <span class="pb-colors">${PLAN_COLORS.map((c, i) => `<button data-color="${i}" class="${i === color ? 'on' : ''}" style="background:${c}" aria-label="Farbe ${i + 1}"></button>`).join('')}</span>
      <button data-do="undo" title="Strg + Z">Zurück</button><button data-do="clear" class="${clearing ? 'hot' : ''}">${clearing ? 'Wirklich alles?' : 'Alles löschen'}</button>`;
    q('.pb-signs').innerHTML = PLAN_SYMBOLS.map(([id, label]) => `<button data-sign="${id}" class="${tool === 'sign' && id === symbol ? 'on' : ''}"><canvas width="60" height="60"></canvas><span>${label}</span></button>`).join('');
    for (const el of root.querySelectorAll<HTMLElement>('[data-sign]')) {
      drawSign(el.querySelector('canvas')!.getContext('2d')!, el.dataset.sign as PlanSymbol, 30, 30, 50, PLAN_COLORS[color]);
    }
    q('.pb-layers').innerHTML = ([['guards', hooks.routes ? 'Wachen' : 'Wachen (Tafel fehlt)'], ['cameras', 'Kameras'], ['targets', 'Orte']] as const)
      .map(([k, label]) => `<button data-layer="${k}" class="${layers[k] ? 'on' : ''}" ${k === 'guards' && !hooks.routes ? 'disabled' : ''}>${label}</button>`).join('');
  };
  const who = (i: number | null): string => (i === null ? 'Alle' : store.crew.find((c) => c.index === i)?.name ?? `Spieler ${i + 1}`);

  const drawPlan = (): void => {
    const p = store.plan;
    const team = store.crew.length > 1;
    const typing = document.activeElement as HTMLInputElement | null;
    // Während jemand tippt, das Feld nicht unter den Fingern austauschen
    const hold = typing && root.querySelector('.pb-plan')!.contains(typing) && typing.tagName === 'INPUT' ? { name: typing.name, value: typing.value, at: typing.selectionStart } : null;
    q('.pb-plan').innerHTML = `
      <h2>Vorgehen</h2><div class="pb-way">${PLAN_APPROACHES.map(([id, label]) => `<button data-way="${id}" class="${p.approach === id ? 'on' : ''}">${label}</button>`).join('')}</div>
      <p>${esc(PLAN_APPROACHES.find(([id]) => id === p.approach)?.[2] ?? 'Noch nicht entschieden.')}</p>
      ${team ? `<h2>Aufgaben</h2><ul class="pb-roles">${store.crew.map((c) => `<li><b style="background:${KOOP_COLOR_HEX[c.index % 4]}">${c.index + 1}</b><span>${esc(c.name)}</span><button data-role="${c.index}">${PLAN_ROLES.find(([r]) => r === p.roles[c.index])![1]}</button></li>`).join('')}</ul>` : ''}
      <h2>Ablauf</h2><ol class="pb-steps">${p.steps.map((s, i) => `<li><b>${i + 1}</b><span>${esc(s.text)}</span>${team ? `<button data-who="${s.id}" ${s.who === null ? '' : `style="background:${KOOP_COLOR_HEX[s.who]};color:#141516"`}>${esc(who(s.who))}</button>` : ''}<button data-up="${s.id}" aria-label="Nach oben" ${i ? '' : 'disabled'}>↑</button><button data-drop="${s.id}" aria-label="Schritt löschen">×</button></li>`).join('')}</ol>
      ${p.steps.length < PLAN_LIMITS.steps ? `<form data-form="step"><input name="step" maxlength="${PLAN_LIMITS.step}" placeholder="Nächster Schritt" aria-label="Nächster Schritt" autocomplete="off"><button>+</button></form>` : ''}
      <h2>Wenn es schiefgeht</h2><form data-form="fallback"><input name="fallback" maxlength="${PLAN_LIMITS.step}" value="${esc(p.fallback)}" placeholder="Zum Beispiel: alle zum Wagen" aria-label="Wenn es schiefgeht" autocomplete="off"></form>`;
    if (hold) {
      const el = root.querySelector<HTMLInputElement>(`.pb-plan input[name="${hold.name}"]`);
      if (el) {
        el.value = hold.value;
        el.focus();
        el.setSelectionRange(hold.at, hold.at);
      }
    }
  };

  let noteKey = '';
  const drawNotes = (): void => {
    const notes = store.plan.notes;
    const key = JSON.stringify([store.board.mission, notes]);
    if (key === noteKey) return;
    noteKey = key;
    const el = q('.pb-list');
    el.innerHTML = notes.length
      ? `${notes.map((n) => `<div style="border-color:${KOOP_COLOR_HEX[n.by]}">${store.crew.length > 1 ? `<b>${esc(n.name)}</b>` : ''}${esc(n.text)}</div>`).join('')}<button data-do="clearNotes">Alle Zettel abnehmen</button>`
      : '<p>Noch keine Zettel. Schreib auf, was die anderen wissen müssen.</p>';
    el.scrollTop = el.scrollHeight;
  };
  const drawHead = (): void => {
    const id = store.board.mission;
    q('.pb-mission').innerHTML = `${store.leads && hooks.choices.length > 1
      ? `<select aria-label="Mission">${hooks.choices.map((c) => `<option value="${c.id}" ${c.id === id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`
      : `<strong>${esc(mission()?.name ?? '')}</strong>`}${hooks.onStart && store.leads ? '<button data-do="start">Einsatz starten</button>' : ''}`;
  };
  let shownMission = '';
  const draw = (): void => {
    if (shownMission !== store.board.mission) {
      shownMission = store.board.mission;
      view = null;
      mine.length = 0;
      drawHead();
    }
    drawPlan();
    drawNotes();
  };

  // ---------- Bedienung ----------
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button');
    if (!b) return;
    const d = b.dataset;
    const p = store.plan;
    if (d.do !== 'clear') clearing = 0;
    if (d.tool) tool = d.tool as Tool;
    else if (d.sign) [tool, symbol] = ['sign', d.sign as PlanSymbol];
    else if (d.color) color = Number(d.color);
    else if (d.layer) layers[d.layer as keyof MapLayers] = !layers[d.layer as keyof MapLayers];
    else if (d.way) return store.send({ do: 'approach', approach: p.approach === d.way ? null : (d.way as typeof p.approach) });
    else if (d.role) {
      const i = PLAN_ROLES.findIndex(([r]) => r === p.roles[Number(d.role)]);
      return store.send({ do: 'role', slot: Number(d.role), role: PLAN_ROLES[(i + 1) % PLAN_ROLES.length][0] });
    } else if (d.who) {
      const s = p.steps.find((x) => x.id === d.who)!;
      const order = [null, ...store.crew.map((c) => c.index)];
      return store.send({ do: 'step', step: { ...s, who: order[(order.indexOf(s.who) + 1) % order.length] } });
    } else if (d.up) return store.send({ do: 'moveStep', id: d.up, by: -1 });
    else if (d.drop) return store.send({ do: 'dropStep', id: d.drop });
    else if (d.do === 'undo') return undo();
    else if (d.do === 'clear') {
      if (clearing && performance.now() - clearing < 4000) {
        clearing = 0;
        store.send({ do: 'clear' });
      } else clearing = performance.now();
    } else if (d.do === 'clearNotes') return store.send({ do: 'clearNotes' });
    else if (d.do === 'start') {
      const id = store.board.mission;
      close(false);
      return hooks.onStart!(id);
    } else if (d.do === 'close') return close();
    else return;
    drawTools();
  });
  root.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    if (el instanceof HTMLSelectElement) {
      store.send({ do: 'mission', mission: el.value });
      el.blur();
    } else if (el.name === 'fallback') store.send({ do: 'fallback', text: el.value });
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    if (f.dataset.form === 'step') {
      const inp = f.elements.namedItem('step') as HTMLInputElement;
      const text = inp.value.trim();
      inp.value = '';
      if (text) store.send({ do: 'step', step: { id: uid(), text, who: null } });
    } else if (f.dataset.form === 'fallback') (document.activeElement as HTMLElement | null)?.blur();
    else {
      const t = f.querySelector('textarea')!;
      store.send({ do: 'note', text: t.value });
      t.value = '';
    }
  });
  const onKey = (e: KeyboardEvent): void => {
    const field = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    // Alles, was dahinter liegt (Menü, Spiel), bekommt keine Tasten
    e.stopPropagation();
    if (field) {
      if (e.code === 'Escape') {
        e.preventDefault();
        if (e.target.value && e.target.name !== 'fallback') return e.target.blur();
        e.target.blur();
        return close();
      }
      if (e.code === 'Enter' && e.target instanceof HTMLTextAreaElement && !e.shiftKey) {
        e.preventDefault();
        e.target.form!.requestSubmit();
      }
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      return close();
    }
    if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) return undo();
    const n = /^Digit([1-6])$/.exec(e.code);
    if (n) {
      tool = TOOLS[Number(n[1]) - 1][0];
      drawTools();
    }
  };
  // Ganz vorn abfangen, die Textfelder im Fenster bekommen die Taste trotzdem
  const capture = (e: KeyboardEvent): void => {
    if (e.target instanceof Node && mapEl.contains(e.target) && e.target instanceof HTMLInputElement) return;
    onKey(e);
  };
  window.addEventListener('keydown', capture, true);
  const onResize = (): void => void (view = null);
  window.addEventListener('resize', onResize);

  let frame = 0;
  const loop = (): void => {
    frame = requestAnimationFrame(loop);
    if (clearing && performance.now() - clearing > 4000) {
      clearing = 0;
      drawTools();
    }
    paint();
  };
  const off = store.on(draw);
  function close(tell = true): void {
    if (!root.isConnected) return;
    cancelAnimationFrame(frame);
    off();
    window.removeEventListener('keydown', capture, true);
    window.removeEventListener('resize', onResize);
    root.remove();
    open = null;
    if (tell) hooks.onClose();
  }
  open = { close: () => close(false) };
  drawTools();
  draw();
  loop();
}
