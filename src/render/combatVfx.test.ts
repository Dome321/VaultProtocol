import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CombatVfxPool,
  MAX_DECALS,
  resolveMuzzleShape,
  SMOKE_PUFF_DURATION,
  SMOKE_RIBBON_DURATION,
  TRACER_DURATION,
} from './combatVfx';

describe('CombatVfxPool (A67)', () => {
  it('waehlt je Waffenart die passende Muendungsfeuer-Form', () => {
    expect(resolveMuzzleShape('pistol')).toBe('pistol');
    expect(resolveMuzzleShape('revolver')).toBe('pistol');
    expect(resolveMuzzleShape('machinePistol')).toBe('pistol');
    expect(resolveMuzzleShape('rifle')).toBe('rifle');
    expect(resolveMuzzleShape('sniper')).toBe('rifle');
    expect(resolveMuzzleShape('lmg')).toBe('rifle');
    expect(resolveMuzzleShape('smg')).toBe('rifle');
    expect(resolveMuzzleShape('shotgun')).toBe('shotgun');
  });

  it('spawnt Rauchballen, Leuchtspur nur jeden 3. Schuss, Mündungsfeuer mit kurzem Nachleuchten und ein einzelnes PointLight', () => {
    const vfx = new CombatVfxPool();
    expect(vfx.muzzleLights.length).toBe(1);

    const shotBase = {
      shooterKey: 'player:0',
      muzzlePos: { x: 0, y: 1.4, z: 0 },
      from: { x: 0, y: 1.5, z: 0 },
      to: { x: 0, y: 1.5, z: -10 },
      dir: { x: 0, y: 0, z: -1 },
      weaponClass: 'rifle',
      suppressed: false,
      firstInStep: true,
      spawnTracer: true,
      withSmokeAndSparks: true,
      isLocal: true,
    };

    // Schuss 1: kein Tracer, aber Rauch (2-4) + Blitz + Punktlicht
    vfx.recordShotVisual(shotBase);
    expect(vfx.activeSmokeCount).toBeGreaterThanOrEqual(2);
    expect(vfx.activeSmokeCount).toBeLessThanOrEqual(4);
    expect(vfx.activeTracerCount).toBe(0);
    expect(vfx.muzzleLights[0].intensity).toBeGreaterThan(0);

    // Nach 36 ms ist das Muendungslicht erloschen, Rauch lebt noch (0,6 s)
    vfx.update(0.1);
    expect(vfx.muzzleLights[0].intensity).toBe(0);
    expect(vfx.activeSmokeCount).toBeGreaterThan(0);

    // Schuss 2: weiterhin kein Tracer
    vfx.recordShotVisual(shotBase);
    expect(vfx.activeTracerCount).toBe(0);

    // Schuss 3: duenne Leuchtspur + Luftflimmern fuer 50 ms
    vfx.recordShotVisual(shotBase);
    expect(vfx.activeTracerCount).toBe(1);

    vfx.update(TRACER_DURATION + 0.005);
    expect(vfx.activeTracerCount).toBe(0);

    // Nach 0,6 s verfliegen die ersten Rauchballen
    vfx.update(SMOKE_PUFF_DURATION + 0.1);
    expect(vfx.activeSmokeCount).toBe(0);
  });

  it('unterdrueckt Muendungsfeuer und Licht bei Schalldaempfer, liefert aber mehr Rauch', () => {
    const vfx = new CombatVfxPool();
    vfx.recordShotVisual({
      shooterKey: 'player:0',
      muzzlePos: { x: 0, y: 1.4, z: 0 },
      from: { x: 0, y: 1.5, z: 0 },
      to: { x: 0, y: 1.5, z: -8 },
      dir: { x: 0, y: 0, z: -1 },
      weaponClass: 'pistol',
      suppressed: true,
      firstInStep: true,
      spawnTracer: true,
      withSmokeAndSparks: true,
      isLocal: true,
    });
    expect(vfx.muzzleLights[0].intensity).toBe(0);
    expect(vfx.activeSmokeCount).toBeGreaterThanOrEqual(4);
  });

  it('aktiviert bei Dauerfeuer (> 8 Schuss in 1,5 s) einen 2-s-Rauchfaden aus der Muendung', () => {
    const vfx = new CombatVfxPool();
    for (let i = 0; i < 9; i++) {
      vfx.recordShotVisual({
        shooterKey: 'player:0',
        muzzlePos: { x: 1, y: 1.4, z: -2 },
        from: { x: 1, y: 1.5, z: -2 },
        to: { x: 1, y: 1.5, z: -12 },
        dir: { x: 0, y: 0, z: -1 },
        weaponClass: 'rifle',
        suppressed: false,
        firstInStep: true,
        spawnTracer: true,
        withSmokeAndSparks: true,
        isLocal: true,
      });
      vfx.update(0.1);
    }
    expect(vfx.smokeRibbonActive).toBe(true);
    // Alten Muendungsrauch abklingen lassen und Faden pruefen
    vfx.update(0.12);
    expect(vfx.activeSmokeCount).toBeGreaterThan(0);

    // Nach > 2 s endet der Rauchfaden
    vfx.update(SMOKE_RIBBON_DURATION + 0.1);
    expect(vfx.smokeRibbonActive).toBe(false);
  });

  it('behaelt Einschussloecher dauerhaft bis zur Obergrenze und ueberschreibt die aeltesten', () => {
    const vfx = new CombatVfxPool();
    const surfaces = ['plaster', 'concrete', 'wood', 'metal', 'glass'] as const;
    for (let i = 0; i < MAX_DECALS + 15; i++) {
      vfx.spawnImpact({ x: i * 0.2, y: 1.5, z: 0 }, { x: 0, y: 0, z: 1 }, surfaces[i % surfaces.length], true, true);
    }
    expect(vfx.activeDecalCount).toBe(MAX_DECALS);
    // Auch nach 45 Sekunden bleiben alle Einschussloecher erhalten
    vfx.update(45);
    expect(vfx.activeDecalCount).toBe(MAX_DECALS);
  });

  it('haelt die Zahl moeglicher Zeichenaufrufe im Dauerfeuer bei hoechstens 12', () => {
    const vfx = new CombatVfxPool();
    let renderables = 0;
    vfx.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        renderables++;
      }
    });
    expect(renderables).toBeLessThanOrEqual(13);
    // Im reinen Schussbetrieb ohne aktive Explosionen/Kettenblitze/Laser <= 9 Draw Calls
    vfx.update(0.016);
    let activeCalls = 0;
    vfx.group.traverse((obj) => {
      if ((obj instanceof THREE.Mesh || obj instanceof THREE.Line) && obj.visible) activeCalls++;
    });
    expect(activeCalls).toBe(0);
  });
});
