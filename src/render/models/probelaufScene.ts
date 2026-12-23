import * as THREE from 'three';
import { createStructuredCeiling } from './furnishings';

/**
 * Trainingshallen-Gestaltung für Übungsmission „Probelauf“ (`m00-probelauf`, A20):
 * - Industriehallen-Decke (y = 3.52), klare weiße Boden-Führungsmarkierungen
 * - Gut lesbare Stations-Nummernschilder 1–6 + Ziel-Markierung (ohne Z-Fighting)
 */

function createStationSign(num: string, title: string): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 140;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#121a26';
  ctx.fillRect(0, 0, 512, 140);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 0, 118, 140);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 136);

  ctx.fillStyle = '#07131e';
  ctx.font = "900 72px 'Barlow Condensed', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num, 59, 72);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = "800 36px 'Barlow Condensed', sans-serif";
  ctx.textAlign = 'left';
  ctx.fillText(title, 140, 72);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.6),
    new THREE.MeshBasicMaterial({
      map: tex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
}

export function createProbelaufDecor(): THREE.Group {
  const group = new THREE.Group();

  // Trainingshallen-Decke (10,4 × 64,4 m auf y = 3.52 mit Raster-Unterzügen)
  group.add(createStructuredCeiling(0, 0, 10.4, 64.4, 3.52, 4.5, 0x3b4452));

  // Weiße Boden-Leitlinie & Stationstrenner
  const lineMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const warnMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  for (const z of [-22, -10, 0, 12, 24]) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.22), warnMat);
    bar.rotation.x = -Math.PI / 2;
    bar.position.set(z === -10 ? -4 : 0, 0.016, z);
    group.add(bar);
  }

  // Führungspfeil-Streifen am Boden durch die Halle
  for (let z = -27; z <= 26; z += 4.5) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 1.4), lineMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(z >= -20 && z <= -11 ? -2.5 : 0, 0.014, z);
    group.add(strip);
  }

  // Bodenmarkierung links hinter dem Durchgang zu Station 6 (Deckung + Wurfpunkt für Münzwurf, #29)
  const s6Canvas = document.createElement('canvas');
  s6Canvas.width = 256;
  s6Canvas.height = 128;
  const s6ctx = s6Canvas.getContext('2d')!;
  s6ctx.fillStyle = 'rgba(56, 189, 248, 0.9)';
  s6ctx.font = "bold 26px 'Barlow Condensed', sans-serif";
  s6ctx.textAlign = 'center';
  s6ctx.fillText('← DECKUNG', 128, 52);
  s6ctx.fillStyle = '#fde68a';
  s6ctx.font = "bold 20px 'Barlow Condensed', sans-serif";
  s6ctx.fillText('MÜNZE [T] →', 128, 92);
  const s6Tex = new THREE.CanvasTexture(s6Canvas);
  s6Tex.colorSpace = THREE.SRGBColorSpace;
  const s6Marker = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.05),
    new THREE.MeshBasicMaterial({
      map: s6Tex,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  s6Marker.rotation.x = -Math.PI / 2;
  s6Marker.position.set(-2.6, 0.02, 14.5);
  group.add(s6Marker);

  // Stationsschilder 1–6 + Ziel an den jeweiligen Trennwänden (Blickrichtung -Z Richtung Spieler!)
  const signs: [string, string, number, number, number][] = [
    ['01', 'BEWEGUNG', 0, 2.55, -22.24],
    ['02', 'LICHT & SCHATTEN', 2.2, 2.55, -10.24],
    ['03', 'TAKEDOWN & PAGER', -2.8, 2.55, -0.17],
    ['04', 'DIETRICH', 2.8, 2.55, -0.17],
    ['05', 'BEUTE TRAGEN', 0, 2.55, 11.76],
    ['06', 'MÜNZWURF [T]', 0, 2.55, 23.76],
    ['ZIEL', 'FLUCHTPUNKT', 0, 2.55, 31.76],
  ];
  for (const [num, title, x, y, z] of signs) {
    const s = createStationSign(num, title);
    s.position.set(x, y, z);
    s.rotation.y = Math.PI; // zeigt nach -Z
    group.add(s);
  }

  return group;
}
