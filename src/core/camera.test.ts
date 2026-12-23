import { describe, expect, it } from 'vitest';
import { SecurityCamera, type CameraEvent, type CameraSenses } from './camera';
import { angleXZ, vec3 } from './math';

const spawn = { id: 'cam', pos: vec3(0, 2.7, 0), yaw: 0, pitch: 0.3, sweep: 0, sweepSpeed: 0 };
const nobody: CameraSenses = { playerPos: vec3(0, 1, -20), playerStance: 'stand', lightLevel: 1, hasLineOfSight: false, bodies: [] };

function run(c: SecurityCamera, seconds: number, s: CameraSenses): CameraEvent[] {
  const ev: CameraEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) ev.push(...c.update(1 / 60, s));
  return ev;
}

describe('SecurityCamera', () => {
  it('schwenkt im eingestellten Bereich', () => {
    const c = new SecurityCamera({ ...spawn, sweep: 1, sweepSpeed: 1 });
    let maxAngle = 0;
    for (let t = 0; t < 8; t += 1 / 60) {
      c.update(1 / 60, nobody);
      maxAngle = Math.max(maxAngle, angleXZ(c.facing, vec3(0, 0, 1)));
    }
    expect(maxAngle).toBeGreaterThan(0.4);
    expect(maxAngle).toBeLessThanOrEqual(0.5 + 1e-6);
  });

  it('schickt zweimal nur jemanden hin, erst beim dritten Mal gibt es Alarm', () => {
    const c = new SecurityCamera(spawn);
    const seen = { ...nobody, playerPos: vec3(0, 1, 5), hasLineOfSight: true };
    const first = run(c, 24, seen).map((e) => e.type);
    expect(first.filter((t) => t === 'operatorCheck')).toHaveLength(2);
    expect(first).not.toContain('alarmRaised');
    expect(run(c, 16, seen).map((e) => e.type)).toContain('alarmRaised');
  });

  it('erfasst einen Täter und meldet Alarm erst nach Operator-Verzögerung', () => {
    const c = new SecurityCamera(spawn);
    const ev = run(c, 9, { ...nobody, provoked: true, playerPos: vec3(0, 1, 5), hasLineOfSight: true });
    const spotted = ev.findIndex((e) => e.type === 'spotted');
    const alarm = ev.findIndex((e) => e.type === 'alarmRaised');
    expect(spotted).toBeGreaterThanOrEqual(0);
    expect(alarm).toBeGreaterThan(spotted);
  });

  it('Abschalten vor Ablauf der Verzögerung verhindert den Alarm', () => {
    const c = new SecurityCamera(spawn);
    const ev = run(c, 2, { ...nobody, playerPos: vec3(0, 1, 4), hasLineOfSight: true });
    expect(ev.some((e) => e.type === 'spotted')).toBe(true);
    c.disable();
    expect(run(c, 5, { ...nobody, playerPos: vec3(0, 1, 4), hasLineOfSight: true })).toHaveLength(0);
  });

  it('sieht Bewusstlose', () => {
    const c = new SecurityCamera(spawn);
    const ev = run(c, 0.1, { ...nobody, bodies: [vec3(1, 0.3, 6)] });
    expect(ev[0]?.type).toBe('bodyFound');
  });

  it('Spieler außerhalb des Kegels bleibt unentdeckt', () => {
    const c = new SecurityCamera(spawn);
    run(c, 4, { ...nobody, playerPos: vec3(6, 1, 1), hasLineOfSight: true });
    expect(c.detection).toBe(0);
  });
});
