import * as THREE from 'three';
import type { HeistSession } from '../core/heist';
import { createCar } from './models/vehicles';

/** Sekunden, die der Streifenwagen sichtbar anrollt, bevor die Beamten aussteigen. */
const DRIVE_IN = 3.5;
const DRIVE_FROM = 34;

interface Car {
  group: THREE.Group;
  glow: THREE.PointLight | null;
  beacons: THREE.MeshBasicMaterial[];
  stop: THREE.Vector3;
  dir: THREE.Vector3;
  arrives: number;
}

/** Streifenwagen, die vor den Eingängen (`mission.police.ways`) vorfahren und mit Blaulicht stehen bleiben. */
export class PoliceCars {
  private cars: Car[] | null = null;

  constructor(private readonly scene: THREE.Scene) {}

  /** Vor dem Einsatz bauen, damit der Alarm nicht hakt. */
  preload(session: HeistSession): void {
    if (session.police.ways.length) this.cars ??= this.create(session);
  }

  private create(session: HeistSession): Car[] {
    const { ways, cfg, entries } = session.police;
    return ways.map((w, i) => {
      const gate = w.doorPos ?? entries[i];
      const out = new THREE.Vector3(w.from.x - gate.x, 0, w.from.z - gate.z).normalize();
      const along = w.drive === 'along';
      // quer vor dem Eingang bzw. im Tunnel geradeaus; Beamte steigen auf der Hausseite aus
      const side = i % 2 ? -1 : 1;
      const dir = along ? out.clone().negate() : new THREE.Vector3(-out.z * side, 0, out.x * side);
      const stop = new THREE.Vector3(w.from.x, 0, w.from.z).addScaledVector(out, along ? 3.4 : 1.7);
      const group = createCar('streife');
      group.rotation.y = Math.atan2(dir.x, dir.z) + (along ? 0.35 : 0.12 * side);
      group.visible = false;
      group.traverse((o) => (o.userData.noBatch = true));
      let glow: THREE.PointLight | null = null;
      if (i === 0) {
        glow = new THREE.PointLight(0x2f7bff, 0, 22, 1.4);
        glow.position.set(0, 2.6, 0);
        group.add(glow);
      }
      this.scene.add(group);
      const beacons = group.children.filter((c) => c.name.startsWith('beacon')).map((c) => (c as THREE.Mesh).material as THREE.MeshBasicMaterial);
      return { group, glow, beacons, stop, dir, arrives: i === 0 ? cfg.arrival : cfg.perimeterAt };
    });
  }

  update(session: HeistSession, nowMs: number): void {
    const p = session.police;
    if (!p.active || !p.ways.length) return;
    this.cars ??= this.create(session);
    for (const [i, c] of this.cars.entries()) {
      const t = (p.sinceAlarm - c.arrives + DRIVE_IN) / DRIVE_IN;
      c.group.visible = t > 0;
      if (t <= 0) continue;
      const rest = Math.max(0, 1 - t);
      c.group.position.copy(c.stop).addScaledVector(c.dir, -DRIVE_FROM * rest * rest);
      // Nicken beim Bremsen
      c.group.rotation.x = t < 1 ? 0.02 * t : 0;
      const phase = (nowMs / 90 + i * 3) % 10;
      const on = [phase < 1 || (phase >= 2 && phase < 3), (phase >= 5 && phase < 6) || (phase >= 7 && phase < 8)];
      c.beacons.forEach((m, k) => m.color.setHex(on[k] ? 0x7db4ff : 0x0c2a66));
      if (c.glow) c.glow.intensity = on[0] || on[1] ? 26 : 2;
    }
  }
}
