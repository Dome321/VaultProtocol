import * as THREE from 'three';
import { storeyOf } from '../core/storeys';
import { storeysInView } from './ground';

/** Ebene, die keine Kamera zeichnet: Quellen dort leuchten nur über ihren Stellvertreter. */
const SOURCE_LAYER = 31;
/** So viele echte Punktlichter hat jede Karte – immer gleich viele, damit kein Shader im Spiel neu gebaut wird. */
export const LIGHT_SLOTS = 11;
const FADE = 0.22;

interface Slot {
  light: THREE.PointLight;
  source: THREE.PointLight | null;
  level: number;
}

/**
 * Ändert sich die Zahl der Lichter, baut Three.js alle Shader neu – das Bild steht dann sekundenlang (Alarm mit Blaulicht,
 * Stromausfall). Deshalb folgen feste Stellvertreter den jeweils wichtigsten Lichtquellen, auf mehrstöckigen Karten nur
 * denen der sichtbaren Etage: Punktlichter ohne Schatten schienen sonst durch die Decken.
 */
export class LightKeeper {
  private readonly slots: Slot[] = [];
  private readonly sources = new Set<THREE.PointLight>();
  private seenChildren = -1;
  private frame = 0;
  private readonly at = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, private readonly storeys: readonly number[] = [0]) {
    for (let i = 0; i < LIGHT_SLOTS; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 10, 1);
      light.userData.slot = true;
      this.slots.push({ light, source: null, level: 0 });
      scene.add(light);
    }
  }

  /** Neue Lichter (vorfahrende Wagen, Scheinwerfer) aufnehmen, bevor sie zum ersten Mal gezeichnet werden. */
  private scan(): void {
    this.sources.clear();
    this.scene.traverse((o) => {
      // Durchsichtig und beidseitig: Three.js würde das Material sonst in jedem Bild zweimal neu aufbereiten
      const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (mat) for (const m of Array.isArray(mat) ? mat : [mat]) m.forceSinglePass = true;
      if (!(o instanceof THREE.PointLight) || o.userData.slot) return;
      o.layers.set(SOURCE_LAYER);
      this.sources.add(o);
    });
    this.seenChildren = this.scene.children.length;
  }

  update(eye: THREE.Vector3, dt: number): void {
    if (this.scene.children.length !== this.seenChildren || this.frame++ % 45 === 0) this.scan();
    const inView = this.storeys.length > 1 ? storeysInView(eye) : null;
    const ranked: { light: THREE.PointLight; score: number }[] = [];
    for (const light of this.sources) {
      if (light.intensity <= 0.01 || !shown(light)) continue;
      light.getWorldPosition(this.at);
      if (inView && !inView.has(storeyOf(this.storeys, this.at.y - 0.3))) continue;
      const d = this.at.distanceTo(eye);
      // Wer schon leuchtet, behält seinen Platz bei ähnlicher Wertung: kein Flackern an der Grenze
      const held = this.slots.some((s) => s.source === light) ? 1.35 : 1;
      ranked.push({ light, score: (held * (light.intensity + 2)) / (6 + Math.max(0, d - light.distance * 0.35)) });
    }
    ranked.sort((a, b) => b.score - a.score);
    const wanted = new Set(ranked.slice(0, LIGHT_SLOTS).map((r) => r.light));
    for (const s of this.slots) if (s.source && !wanted.has(s.source)) {
      s.level = s.source.intensity > 0.01 && shown(s.source) ? Math.max(0, s.level - dt / FADE) : 0;
      if (s.level === 0) s.source = null;
    } else if (s.source) {
      s.level = Math.min(1, s.level + dt / FADE);
      wanted.delete(s.source);
    }
    for (const s of this.slots) {
      if (s.source) continue;
      const next = wanted.values().next().value;
      if (!next) break;
      wanted.delete(next);
      s.source = next;
      s.level = this.frame < 3 ? 1 : 0;
    }
    for (const { light, source, level } of this.slots) {
      light.intensity = source ? source.intensity * level : 0;
      if (!source) continue;
      source.getWorldPosition(light.position);
      light.color.copy(source.color);
      light.distance = source.distance;
      light.decay = source.decay;
    }
  }
}

function shown(o: THREE.Object3D | null): boolean {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}
