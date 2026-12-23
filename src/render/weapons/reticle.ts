import { RETICLE_COLORS, type Reticle } from '../../core/weapons';

const css = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/** Zielbild auf eine 2D-Fläche malen; `u` = halbe Größe des Zeichens in Bildpunkten. Gleiche Formen wie im Linsen-Shader (`model.ts`). */
export function drawReticle(g: CanvasRenderingContext2D, r: Reticle, x: number, y: number, u: number): void {
  g.save();
  g.translate(x, y);
  g.strokeStyle = g.fillStyle = css(RETICLE_COLORS[r.color]);
  g.lineWidth = Math.max(1.4, u * 0.13);
  g.lineCap = 'butt';
  const line = (...p: number[]) => {
    g.beginPath();
    g.moveTo(p[0] * u, p[1] * u);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i] * u, p[i + 1] * u);
    g.stroke();
  };
  const dot = (px: number, py: number, s: number) => {
    g.beginPath();
    g.arc(px * u, py * u, Math.max(1, s * u), 0, Math.PI * 2);
    g.fill();
  };
  const ring = (s: number) => {
    g.beginPath();
    g.arc(0, 0, s * u, 0, Math.PI * 2);
    g.stroke();
  };
  switch (r.shape) {
    case 'dot': dot(0, 0, 0.24); break;
    case 'plus': line(-1, 0, 1, 0); line(0, -1, 0, 1); break;
    case 'x': line(-0.75, -0.75, 0.75, 0.75); line(-0.75, 0.75, 0.75, -0.75); break;
    case 'circle': ring(0.85); break;
    case 'circledot': ring(0.95); dot(0, 0, 0.16); break;
    case 'chevron': line(-0.6, 0.65, 0, 0, 0.6, 0.65); break;
    case 'tee': line(-1.1, 0, -0.3, 0); line(0.3, 0, 1.1, 0); line(0, 0.3, 0, 1.2); break;
    case 'gapcross': line(-1.1, 0, -0.35, 0); line(0.35, 0, 1.1, 0); line(0, -1.1, 0, -0.35); line(0, 0.35, 0, 1.1); break;
    case 'mildot':
      g.lineWidth = Math.max(1.2, u * 0.05);
      line(-3.4, 0, 3.4, 0);
      line(0, -3.4, 0, 3.4);
      for (let i = 1; i <= 4; i++) for (const [px, py] of [[i, 0], [-i, 0], [0, i], [0, -i]]) dot(px * 0.6, py * 0.6, 0.09);
      break;
    case 'corners':
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) line(sx * 0.45, sy * 0.85, sx * 0.85, sy * 0.85, sx * 0.85, sy * 0.45);
      dot(0, 0, 0.1);
  }
  g.restore();
}

/** Halbe Zeichengröße im Vollbild-Fernrohr, bezogen auf den Linsenradius. */
export const RETICLE_UNIT = [0.085, 0.13, 0.19] as const;

/** Fernrohrbild auf eine Fläche malen; `over` = Faktor, um den sie später vergrößert wird. */
export function paintScope(el: HTMLCanvasElement, w: number, h: number, zoom: number, r: Reticle, over = 1): void {
  el.width = w;
  el.height = h;
  const g = el.getContext('2d')!;
  // Die Fläche ist um 1,16 vergrößert, damit beim Verschieben kein Rand frei wird
  const R = (Math.min(w, h) * 0.45) / over;
  const [x, y] = [w / 2, h / 2];
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.arc(x, y, R, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'source-over';
  // weicher Schattenrand, leichter Farbsaum der Linse
  const v = g.createRadialGradient(x, y, R * 0.62, x, y, R * 1.01);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.72, 'rgba(0,0,0,0.16)');
  v.addColorStop(0.92, 'rgba(6,12,20,0.62)');
  v.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = v;
  g.beginPath();
  g.arc(x, y, R * 1.01, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.beginPath();
  g.arc(x, y, R, 0, Math.PI * 2);
  g.clip();
  // Fäden: außen kräftig, innen fein
  const dark = r.color === 7 ? '#0b0c0d' : 'rgba(8,9,10,0.92)';
  g.strokeStyle = dark;
  for (const [from, width] of [[0.46, 0.012], [0, 0]] as const) {
    if (!width) continue;
    g.lineWidth = R * width;
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1]]) {
      g.beginPath();
      g.moveTo(x + ax * R * from, y + ay * R * from);
      g.lineTo(x + ax * R, y + ay * R);
      g.stroke();
    }
  }
  if (r.shape !== 'mildot') {
    g.lineWidth = Math.max(1, R * 0.0028);
    const gap = RETICLE_UNIT[r.size - 1] * 1.35;
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      g.beginPath();
      g.moveTo(x + ax * R * gap, y + ay * R * gap);
      g.lineTo(x + ax * R, y + ay * R);
      g.stroke();
    }
  }
  drawReticle(g, r, x, y, R * RETICLE_UNIT[r.size - 1]);
  g.restore();
  g.fillStyle = 'rgba(210,216,222,0.75)';
  g.font = `600 ${Math.round(R * 0.05)}px "Barlow Condensed", sans-serif`;
  g.textAlign = 'center';
  g.fillText(`${Number.isInteger(zoom) ? zoom : zoom.toFixed(1)}×`, x, y + R * 0.88);
}

/**
 * Vollbild-Zielfernrohr nur für Präzisionsgewehre: fast alles schwarz, große Linse, feine Fäden bis zum Rand, dazu das gewählte Zielbild.
 */
export class SniperScope {
  private readonly el: HTMLCanvasElement;
  private key = '';
  private shown = false;

  constructor() {
    this.el = document.createElement('canvas');
    this.el.id = 'scope-overlay';
    this.el.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2;display:none;will-change:transform;transform:scale(1.16)';
    document.body.appendChild(this.el);
  }

  /** `dx`, `dy` = Restbewegung der Waffe (−1..1): schiebt den Augenabstand leicht aus der Mitte. */
  update(show: boolean, zoom: number, r: Reticle, dx: number, dy: number): void {
    if (show !== this.shown) {
      this.shown = show;
      this.el.style.display = show ? 'block' : 'none';
      // Im Schießstand der Waffenkammer liegt das Bild unter einer Vollbild-Oberfläche: Fernrohr darüber, Anzeige darüber hinaus
      if (show) this.el.style.zIndex = document.getElementById('armory-overlay') ? '130' : '2';
      if (show && this.el.nextSibling) document.body.appendChild(this.el);
    }
    if (!show) return;
    const key = `${innerWidth}x${innerHeight}:${zoom}:${r.shape}${r.color}${r.size}`;
    if (key !== this.key) {
      this.key = key;
      const dpr = Math.min(2, devicePixelRatio || 1);
      paintScope(this.el, Math.round(innerWidth * dpr), Math.round(innerHeight * dpr), zoom, r, 1.16);
    }
    this.el.style.transform = `translate(${(dx * 22).toFixed(1)}px,${(dy * 22).toFixed(1)}px) scale(1.16)`;
  }

  dispose(): void {
    this.el.remove();
  }
}
