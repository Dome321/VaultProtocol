import * as THREE from 'three';
import type { CharacterFit } from '../core/character';
import type { Vec3 } from '../core/math';
import { createCharacter } from './models/character';
import type { BlockyHumanoidRig } from './models/humanoid';

export interface CrewPose {
  x: number;
  z: number;
  yaw: number;
}
export interface CrewMate {
  index: number;
  name: string;
  /** Farbe des Namensschilds. */
  color: string;
  fit: CharacterFit;
}

interface Figure {
  key: string;
  rig: BlockyHumanoidRig;
  label: THREE.Sprite;
  pose: CrewPose | null;
  phase: number;
  swing: number;
}

/** Aufstellung im Menü: versetzt rechts hinter der eigenen Figur. */
const LINE_UP = [{ x: 0.85, z: -0.7 }, { x: 1.6, z: -1.3 }, { x: 0.35, z: -1.9 }];

/** Mitspieler im Hauptquartier: Figuren mit Namen, die zu den gemeldeten Positionen laufen. */
export class HqCrew {
  readonly group = new THREE.Group();
  private readonly figures = new Map<number, Figure>();

  set(mates: readonly CrewMate[]): void {
    for (const [index, f] of this.figures) if (!mates.some((m) => m.index === index)) this.remove(index, f);
    for (const m of mates) {
      const key = JSON.stringify([m.name, m.color, m.fit]);
      const old = this.figures.get(m.index);
      if (old?.key === key) continue;
      if (old) this.remove(m.index, old);
      const rig = createCharacter(m.fit);
      const label = nameLabel(m.name, m.color);
      label.position.y = 2.12;
      rig.root.add(label);
      this.group.add(rig.root);
      this.figures.set(m.index, { key, rig, label, pose: old?.pose ?? null, phase: m.index * 2.1, swing: 0 });
    }
  }

  private remove(index: number, f: Figure): void {
    this.group.remove(f.rig.root);
    f.label.material.map?.dispose();
    f.label.material.dispose();
    this.figures.delete(index);
  }

  pose(index: number, pose: CrewPose): void {
    const f = this.figures.get(index);
    if (!f) return;
    if (!f.pose) f.rig.root.position.set(pose.x, 0, pose.z);
    f.pose = pose;
  }

  /** Plätze sind nachgerückt: gemeldete Positionen gelten nicht mehr. */
  forgetPoses(): void {
    for (const f of this.figures.values()) f.pose = null;
  }

  update(dt: number, spawn: Vec3, lineUp: boolean): void {
    let n = 0;
    for (const f of this.figures.values()) {
      const spot = LINE_UP[n++ % LINE_UP.length];
      const { rig } = f;
      const root = rig.root;
      let speed = 0;
      if (lineUp || !f.pose) {
        root.position.set(spawn.x + spot.x, 0, spawn.z + spot.z);
        root.rotation.y = -0.3;
      } else {
        const dx = f.pose.x - root.position.x;
        const dz = f.pose.z - root.position.z;
        const k = 1 - Math.exp(-dt * 12);
        root.position.x += dx * k;
        root.position.z += dz * k;
        speed = dt > 0 ? (Math.hypot(dx, dz) * k) / dt : 0;
        // Blickrichtung des Spielers: yaw 0 schaut nach −z, die Figur nach +z
        const target = f.pose.yaw + Math.PI;
        root.rotation.y += Math.atan2(Math.sin(target - root.rotation.y), Math.cos(target - root.rotation.y)) * k;
      }
      f.swing += ((speed > 0.3 ? Math.min(1, speed / 4) : 0) - f.swing) * (1 - Math.exp(-dt * 10));
      f.phase += dt * (1.5 + f.swing * 8);
      const s = Math.sin(f.phase) * f.swing;
      const idle = Math.sin(f.phase) * (1 - f.swing);
      rig.leftHip.rotation.x = s * 0.6;
      rig.rightHip.rotation.x = -s * 0.6;
      rig.leftKnee.rotation.x = Math.max(0, -s) * 0.8;
      rig.rightKnee.rotation.x = Math.max(0, s) * 0.8;
      rig.leftShoulder.rotation.set(-s * 0.5, 0, -0.1);
      rig.rightShoulder.rotation.set(s * 0.5, 0, 0.1);
      rig.leftElbow.rotation.x = rig.rightElbow.rotation.x = -0.2 - f.swing * 0.4;
      rig.upperBody.rotation.set(0.015 + idle * 0.01, 0, idle * 0.012);
      rig.headGroup.rotation.y = idle * 0.3;
    }
  }
}

function nameLabel(name: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = "800 44px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  g.font = font;
  c.width = Math.ceil(g.measureText(name).width) + 44;
  c.height = 60;
  g.fillStyle = '#141516';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = color;
  g.fillRect(0, 0, 12, c.height);
  g.fillStyle = '#ffffff';
  g.font = font;
  g.textBaseline = 'middle';
  g.fillText(name, 28, 32);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map }));
  sprite.scale.set((c.width / c.height) * 0.15, 0.15, 1);
  return sprite;
}
