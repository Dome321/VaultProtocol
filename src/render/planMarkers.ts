import * as THREE from 'three';
import { PLAN_COLORS, type PlanMark } from '../core/planboard';
import { drawSign } from '../ui/planMap';

/** Symbole der Planungstafel als kleine Schilder am echten Ort im Einsatz. */
export class PlanMarkers {
  readonly group = new THREE.Group();
  private readonly materials = new Map<string, THREE.SpriteMaterial>();
  private key = '';

  private material(symbol: Extract<PlanMark, { kind: 'sign' }>['symbol'], color: number): THREE.SpriteMaterial {
    const k = `${symbol}:${color}`;
    let m = this.materials.get(k);
    if (!m) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d')!;
      drawSign(g, symbol, 64, 50, 84, PLAN_COLORS[color]);
      // Spitze nach unten zeigt auf die Stelle
      g.fillStyle = '#141516';
      g.beginPath();
      g.moveTo(46, 97);
      g.lineTo(82, 97);
      g.lineTo(64, 124);
      g.fill();
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      this.materials.set(k, (m = new THREE.SpriteMaterial({ map: t, transparent: true, fog: false, toneMapped: false })));
    }
    return m;
  }

  set(marks: readonly PlanMark[]): void {
    const signs = marks.filter((m) => m.kind === 'sign').slice(0, 40);
    const key = JSON.stringify(signs);
    if (key === this.key) return;
    this.key = key;
    this.group.clear();
    for (const s of signs) {
      const sp = new THREE.Sprite(this.material(s.symbol, s.color));
      sp.position.set(s.x, 2.15, s.z);
      sp.scale.setScalar(0.42);
      this.group.add(sp);
    }
  }

  /** Aus der Nähe ausblenden, damit die Schilder nicht im Weg stehen. */
  update(camera: THREE.Camera): void {
    for (const s of this.group.children) {
      const d = Math.hypot(s.position.x - camera.position.x, s.position.z - camera.position.z);
      s.visible = d > 1.1 && d < 45;
      s.scale.setScalar(Math.min(0.9, 0.3 + d * 0.022));
    }
  }
}
