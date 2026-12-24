import type { Camera } from 'three';
import { weaponById, type WeaponBuild, type WeaponClass } from '../../core/weapons';

/** Wie eine Waffenart den Blick mitnimmt: hoch, seitlich, verkantet, und wie schnell er zurückkommt. */
const STYLE: Record<WeaponClass, { up: number; side: number; roll: number; back: number }> = {
  pistol: { up: 0.013, side: 0.003, roll: 0.006, back: 15 },
  revolver: { up: 0.024, side: 0.005, roll: 0.011, back: 11 },
  machinePistol: { up: 0.0065, side: 0.0045, roll: 0.005, back: 19 },
  smg: { up: 0.0055, side: 0.003, roll: 0.004, back: 19 },
  shotgun: { up: 0.034, side: 0.007, roll: 0.017, back: 9 },
  rifle: { up: 0.0085, side: 0.0035, roll: 0.005, back: 17 },
  sniper: { up: 0.036, side: 0.006, roll: 0.012, back: 8 },
  lmg: { up: 0.007, side: 0.005, roll: 0.006, back: 16 },
  melee: { up: 0, side: 0, roll: 0, back: 15 },
};

/** 0,7 (leichte MP) bis 1,6 (schwerstes Kaliber): trennt Waffen derselben Art. */
export function shotPower(id: string): number {
  const w = weaponById(id);
  if (!w || w.cls === 'melee') return 1;
  return Math.min(1.6, Math.max(0.7, Math.sqrt((w.base.damage * (w.base.pellets ?? 1)) / 42)));
}

/**
 * Rückstoß im Blick. Reine Anzeige: der Zielpunkt der Spiellogik bleibt, wo die Maus hinzeigt.
 * Kritisch gedämpft, kehrt also ohne Nachwippen genau in die Mitte zurück.
 */
export class ViewRecoil {
  pitch = 0;
  yaw = 0;
  roll = 0;
  private vp = 0;
  private vy = 0;
  private vr = 0;
  private back = 15;
  private shots = 0;

  shoot(build: WeaponBuild, aiming: boolean): void {
    const w = weaponById(build.id);
    if (!w) return;
    const s = STYLE[w.cls];
    const m = build.attachments.muzzle;
    const k = shotPower(build.id) * (aiming ? 0.6 : 1) * (m === 'brake' || m === 'compensator' ? 0.7 : 1);
    const sway = this.shots++ % 2 ? 1 : -1;
    // Anfangsgeschwindigkeit so, dass der Ausschlag gerade s.up erreicht (Maximum bei t = 1/back)
    const gain = s.back * Math.E;
    this.back = s.back;
    this.vp += s.up * k * gain;
    this.vy += s.side * k * gain * sway * (0.5 + Math.random() * 0.5);
    this.vr += s.roll * k * gain * -sway;
  }

  update(dt: number): void {
    const b = this.back;
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.004) {
      const h = Math.min(left, 0.004);
      this.vp += (-b * b * this.pitch - 2 * b * this.vp) * h;
      this.vy += (-b * b * this.yaw - 2 * b * this.vy) * h;
      this.vr += (-b * b * this.roll - 2 * b * this.vr) * h;
      this.pitch += this.vp * h;
      this.yaw += this.vy * h;
      this.roll += this.vr * h;
    }
    this.pitch = Math.min(0.075, this.pitch);
  }

  /** `scale` = Stärke der Kamerabewegung aus den Einstellungen. */
  apply(camera: Camera, scale = 1): void {
    if (Math.abs(this.pitch) + Math.abs(this.yaw) + Math.abs(this.roll) < 1e-5) return;
    camera.rotation.x += this.pitch * scale;
    camera.rotation.y += this.yaw * scale;
    camera.rotation.z += this.roll * scale;
    camera.updateMatrixWorld();
  }
}
