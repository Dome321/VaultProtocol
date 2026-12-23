import './planboard.css';
import type { MissionDefinition } from '../core/mission';
import { planEmpty, PLAN_APPROACHES } from '../core/planboard';
import type { PlanStore } from '../planStore';
import { KOOP_COLOR_HEX } from '../render/models/operative';
import { esc } from './menu';
import { drawMarks, drawMission, fitView, missionBounds, type MapLayers } from './planMap';

export interface PlanDot {
  x: number;
  z: number;
  /** Blickrichtung (0 = −z). */
  yaw: number;
  index: number;
}

/** Karte mit dem eigenen Plan im Einsatz: Taste N, man kann dabei weiterlaufen. */
export class PlanHud {
  private readonly root = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly base = document.createElement('canvas');
  private dirty = true;
  private readonly w: number;
  private readonly h: number;

  constructor(private readonly store: PlanStore, private readonly mission: MissionDefinition, private readonly layers: MapLayers) {
    this.root.id = 'plan-hud';
    const b = missionBounds(mission);
    const ratio = Math.min(1.5, Math.max(0.7, (b.x1 - b.x0) / (b.z1 - b.z0)));
    this.h = Math.round(Math.min(innerHeight * 0.5, (innerWidth * 0.52) / ratio));
    this.w = Math.round(this.h * ratio);
    for (const c of [this.canvas, this.base]) {
      c.width = this.w * 2;
      c.height = this.h * 2;
    }
    this.canvas.style.cssText = `width:${this.w}px;height:${this.h}px;display:block`;
    this.root.append(document.createElement('div'), this.canvas);
    store.on(() => (this.dirty = true));
  }

  get open(): boolean {
    return this.root.isConnected;
  }

  toggle(on = !this.open): void {
    if (on) document.body.appendChild(this.root);
    else this.root.remove();
  }

  update(dots: readonly PlanDot[]): void {
    if (!this.open) return;
    const v = fitView(missionBounds(this.mission), this.w, this.h);
    if (this.dirty) {
      this.dirty = false;
      const g = this.base.getContext('2d')!;
      g.setTransform(2, 0, 0, 2, 0, 0);
      drawMission(g, this.mission, v, this.w, this.h, this.layers, 0.8);
      drawMarks(g, this.store.plan.marks, v, this.w, this.h, 0.8);
      const p = this.store.plan;
      const way = PLAN_APPROACHES.find(([id]) => id === p.approach)?.[1];
      const crew = this.store.crew;
      this.root.firstElementChild!.innerHTML = `<h3>${way ? `Plan: ${way}` : 'Plan'}</h3>
        ${planEmpty(p) ? '<p>Kein Plan gemacht. An der Planungstafel im Hauptquartier oder im Menü kannst du einen zeichnen.</p>' : ''}
        <ol>${p.steps.map((s, i) => `<li><b ${s.who === null ? '' : `style="background:${KOOP_COLOR_HEX[s.who]}"`}>${i + 1}</b><span>${esc(s.text)}${s.who !== null && crew.length > 1 ? ` (${esc(crew.find((c) => c.index === s.who)?.name ?? '')})` : ''}</span></li>`).join('')}</ol>
        ${p.fallback ? `<p><b>Wenn es schiefgeht:</b> ${esc(p.fallback)}</p>` : ''}
        ${p.notes.slice(-3).map((n) => `<p><b>${crew.length > 1 ? esc(n.name) : 'Notiz'}:</b> ${esc(n.text)}</p>`).join('')}`;
    }
    const g = this.canvas.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.base, 0, 0);
    g.setTransform(2, 0, 0, 2, 0, 0);
    for (const d of dots) {
      g.save();
      g.translate((d.x - v.cx) * v.scale + this.w / 2, (d.z - v.cz) * v.scale + this.h / 2);
      g.rotate(-d.yaw);
      g.beginPath();
      g.moveTo(0, -11);
      g.lineTo(8, 9);
      g.lineTo(0, 5);
      g.lineTo(-8, 9);
      g.closePath();
      g.fillStyle = KOOP_COLOR_HEX[d.index % 4];
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.5;
      g.stroke();
      g.fill();
      g.restore();
    }
  }
}
