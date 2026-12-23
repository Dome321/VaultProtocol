import * as THREE from 'three';

/**
 * A44 – Raumausstattung & Erzähl-Details nach `docs/grafik_konzept.md` §5:
 * - Grundausstattung je Raumtyp (Rasterdecken, 8 cm Sockelleisten, #3A2A1E Holzpaneele bis 1,2 m,
 *   Rohre an Decken, Leitsystem-Bodenstreifen, Schilder).
 * - Erzähl-Details (Kaffeebecher, Post-its, Jacke über Stuhl, Whiteboard, Pizzakarton, Thermoskanne,
 *   Pflanze im kantigen Kübel, Nummernanzeige „A 047“, Geldwagen, Werkzeugkiste, Eimer + Pfütze, Leitkegel, Ölfleck).
 */

function flat(color: number, roughness = 0.78, metalness = 0.08): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });
}

const mat = {
  woodDark: flat(0x3a2a1e, 0.82, 0.04), // §5 dunkles Holz #3A2A1E
  woodTrim: flat(0x4b3627, 0.78, 0.05),
  slate: flat(0x202630, 0.72, 0.14),
  steel: flat(0x313a47, 0.48, 0.65),
  chrome: flat(0x9aa6b8, 0.28, 0.82),
  bucketBlue: flat(0x2563eb, 0.55, 0.08),
  boxRed: flat(0x991b1b, 0.55, 0.25),
  pizzaBox: flat(0xd6c7ad, 0.88, 0.02),
  pot: flat(0x262d36, 0.7, 0.12),
  soil: flat(0x2f2318, 0.95, 0.0),
  leafA: flat(0x2e6f40, 0.82, 0.02),
  leafB: flat(0x3b8750, 0.82, 0.02),
  jacket: flat(0x2a3342, 0.86, 0.04),
  mug: flat(0xe5e0d5, 0.42, 0.04),
  coffee: flat(0x24140b, 0.18, 0.02),
  coneOrange: flat(0xea580c, 0.62, 0.05),
  coneWhite: flat(0xf1f5f9, 0.55, 0.05),
  puddle: new THREE.MeshStandardMaterial({
    color: 0x162432,
    roughness: 0.06,
    metalness: 0.75,
    transparent: true,
    opacity: 0.82,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }),
  oil: new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.08,
    metalness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }),
  beamMat: flat(0x272e3a, 0.75, 0.2),
};

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  startSize: number,
  weight: string,
  family: string,
): void {
  let size = startSize;
  while (size > 11) {
    ctx.font = `${weight} ${Math.round(size)}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  ctx.fillText(text, x, y, maxWidth);
}

function makeLabelTex(
  w: number,
  h: number,
  bg: string,
  border: string,
  title: string,
  subtitle?: string,
  accent = '#f8fafc',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = Math.max(4, Math.round(Math.min(w, h) * 0.03));
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const maxTextW = w - 34;
  drawFittedText(
    ctx,
    title,
    w / 2,
    subtitle ? h * 0.38 : h * 0.52,
    maxTextW,
    Math.min(w * 0.19, h * (subtitle ? 0.24 : 0.36)),
    'bold',
    "Consolas, 'Barlow Condensed', sans-serif",
  );
  if (subtitle) {
    ctx.fillStyle = border;
    drawFittedText(
      ctx,
      subtitle,
      w / 2,
      h * 0.68,
      maxTextW,
      Math.min(w * 0.11, h * 0.14),
      '600',
      "'Barlow Condensed', sans-serif",
    );
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Geschlossene Architektur-Decke mit sichtbaren Rasterträgern (vermeidet schwarze Deckenlücken). */
export function createStructuredCeiling(
  cx: number,
  cz: number,
  width: number,
  depth: number,
  y: number,
  gridStep = 4.8,
  color = 0x3b4452,
): THREE.Group {
  const g = new THREE.Group();
  // Heller Putz statt fast schwarzer Platte: die Decke fängt sonst kaum Licht und der Raum wirkt wie eine Höhle
  const tone = new THREE.Color(color).lerp(new THREE.Color(0xc4beb4), 0.5);
  const cMat = new THREE.MeshStandardMaterial({
          color: tone,
          emissive: tone,
          emissiveIntensity: 0.13,
          roughness: 0.85,
          metalness: 0.06,
          flatShading: true,
        });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), cMat);
  plate.rotation.x = Math.PI / 2;
  plate.position.set(cx, y, cz);
  g.add(plate);

  // Deckenraster-Unterzüge (entlang X und Z) per Instancing für minimalen Draw-Call-Overhead
  const beamTransforms: { x: number; y: number; z: number; sx: number; sz: number }[] = [];
  for (let z = cz - depth / 2 + gridStep / 2; z <= cz + depth / 2 - gridStep / 2; z += gridStep) {
    beamTransforms.push({ x: cx, y: y - 0.04, z, sx: width - 0.1, sz: 0.12 });
  }
  for (let x = cx - width / 2 + gridStep / 2; x <= cx + width / 2 - gridStep / 2; x += gridStep) {
    beamTransforms.push({ x, y: y - 0.04, z: cz, sx: 0.12, sz: depth - 0.1 });
  }
  if (beamTransforms.length > 0) {
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 1), mat.beamMat, beamTransforms.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < beamTransforms.length; i++) {
      const bt = beamTransforms[i];
      dummy.position.set(bt.x, bt.y, bt.z);
      dummy.scale.set(bt.sx, 1, bt.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    g.add(inst);
  }
  return g;
}

/** 8-cm-Sockelleiste & optionales 1,2-m-Holzpaneel (#3A2A1E) sauber vor der Wand. */
export function createWallWainscot(length: number, withWoodPanel = true): THREE.Group {
  const g = new THREE.Group();
  if (withWoodPanel) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(length, 1.18, 0.024), mat.woodDark);
    panel.position.y = 0.59;
    panel.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(length, 0.05, 0.036), mat.woodTrim);
    cap.position.y = 1.2;
    g.add(panel, cap);
    // Kassetten: ohne sie wirkt die Fläche wie ein brauner Platzhalter
    const n = Math.max(1, Math.round(length / 0.8));
    const fields = new THREE.InstancedMesh(new THREE.BoxGeometry(length / n - 0.16, 0.84, 0.014), mat.woodTrim, n);
    const inner = new THREE.InstancedMesh(new THREE.BoxGeometry(length / n - 0.24, 0.76, 0.014), mat.woodDark, n);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const x = -length / 2 + ((i + 0.5) * length) / n;
      fields.setMatrixAt(i, m4.makeTranslation(x, 0.62, 0.016));
      inner.setMatrixAt(i, m4.makeTranslation(x, 0.62, 0.021));
    }
    g.add(fields, inner);
  }
  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(length, 0.08, 0.042), mat.slate);
  baseboard.position.y = 0.04;
  g.add(baseboard);
  return g;
}

/** Leitsystem-Bodenstreifen mit Richtungspfeil (polygonOffset gegen Z-Fighting). */
export function createFloorGuideStrip(length: number, color = 0x38bdf8): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(length, 0.14),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** Pflanze im kantigen Kübel (keine Kugeln!). */
export function createPlanterBox(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.46), mat.pot);
  pot.position.y = 0.21;
  pot.castShadow = true;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.4), mat.soil);
  soil.position.y = 0.41;
  g.add(pot, soil);
  const leaves = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.48, 0.06), mat.leafA, 6);
  leaves.castShadow = true;
  const dummy = new THREE.Object3D();
  const cLeaf = new THREE.Color();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.2;
    dummy.position.set(Math.cos(a) * 0.08, 0.62, Math.sin(a) * 0.08);
    dummy.rotation.set(Math.cos(a) * 0.34, a, Math.sin(a) * 0.34);
    dummy.scale.set(1, i % 2 === 0 ? 0.92 : 1.18, 1);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    cLeaf.setHex(i % 2 === 0 ? 0x2e6f40 : 0x3b8750);
    leaves.setColorAt(i, cLeaf);
  }
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  g.add(leaves);
  g.scale.setScalar(scale);
  return g;
}

/** Leuchtende Wartenummern-Anzeige („A 047“) für Schalterhalle. */
export function createTicketDisplay(code = 'A 047', label = 'SCHALTER 2'): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.08), mat.slate);
  const tex = makeLabelTex(256, 112, '#0c1118', '#ef4444', code, label, '#ff6b6b');
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.26),
    new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  screen.position.z = 0.044;
  g.add(box, screen);
  return g;
}

/** Bank-Werbeaufsteller & Prospektständer. */
export function createPromoStand(headline = 'FESTGELD 4,2 %', sub = 'SICHER · FLEXIBEL'): THREE.Group {
  const g = new THREE.Group();
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.36), mat.slate);
  stand.position.y = 0.03;
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.38, 0.05), mat.steel);
  board.position.y = 0.75;
  board.castShadow = true;
  const tex = makeLabelTex(256, 384, '#162436', '#eab308', headline, sub, '#fef08a');
  const posterMat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: 0x1e293b,
    emissiveMap: tex,
    emissiveIntensity: 0.4,
    roughness: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const posterGeo = new THREE.PlaneGeometry(0.5, 1.1);
  const posterBack = new THREE.Mesh(posterGeo, posterMat);
  posterBack.position.set(0, 0.82, -0.028);
  posterBack.rotation.y = Math.PI;
  const posterFront = new THREE.Mesh(posterGeo, posterMat);
  posterFront.position.set(0, 0.82, 0.028);
  g.add(stand, board, posterBack, posterFront);
  return g;
}

/** Kantiges Whiteboard mit Marker-Notizen an der Wand. */
export function createWhiteboard(title = 'SCHICHTPLAN / CODE'): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.96, 0.04), mat.chrome);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 300;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e5e9f0';
  ctx.fillRect(0, 0, 512, 300);
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 26px Consolas, sans-serif';
  ctx.fillText(title, 26, 44);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(26, 62);
  ctx.lineTo(310, 62);
  ctx.stroke();
  ctx.fillStyle = '#334155';
  ctx.font = '20px Consolas, monospace';
  ctx.fillText('- Kasse 1-2: 20:00 Schluss', 28, 108);
  ctx.fillText('- Tresor: Zwei-Mann-Regel', 28, 146);
  ctx.fillText('- Sicherheit: Kamera-Check', 28, 184);
  ctx.strokeStyle = '#16a34a';
  ctx.strokeRect(350, 92, 128, 120);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.46, 0.86),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  board.position.z = 0.024;
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.08), mat.steel);
  tray.position.set(0, -0.455, 0.045);
  g.add(frame, board, tray);
  return g;
}

/** Schreibtisch-Erzähl-Details: Kaffeebecher, Post-its, Ordner. */
export function createDeskStorySet(): THREE.Group {
  const g = new THREE.Group();
  // 8-Eck Kaffeebecher
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.095, 8), mat.mug);
  mug.position.set(0, 0.048, 0);
  const coffee = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 8), mat.coffee);
  coffee.position.set(0, 0.092, 0);
  // 3 bunte Post-it Zettel
  for (const [px, pz, col] of [
    [-0.18, 0.04, 0xfef08a],
    [-0.1, 0.08, 0xfda4af],
    [-0.16, -0.05, 0xbae6fd],
  ] as const) {
    const note = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.005, 0.07), flat(col, 0.9, 0));
    note.position.set(px, 0.004, pz);
    note.rotation.y = px * 2.5;
    g.add(note);
  }
  g.add(mug, coffee);
  return g;
}

/** Kantige Jacke über der Lehne von `createOfficeChair`: gleiche Lage und Drehung wie der Stuhl geben. */
export function createChairJacket(): THREE.Group {
  const g = new THREE.Group();
  // Raum der Lehne: Mitte (0; 0,84; −0,24), 10 cm je Meter nach hinten geneigt
  const back = new THREE.Group();
  back.position.set(0, 0.84, -0.24);
  back.rotation.x = -0.1;
  const part = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, rz = 0): void => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    p.position.set(x, y, z);
    p.rotation.z = rz;
    p.castShadow = true;
    back.add(p);
  };
  part(mat.jacket, 0, -0.03, -0.053, 0.47, 0.53, 0.036);
  part(mat.jacket, 0, 0.25, 0, 0.47, 0.034, 0.142);
  for (const s of [-1, 1]) {
    part(mat.jacket, s * 0.155, 0.1, 0.05, 0.15, 0.3, 0.03);
    part(mat.jacket, s * 0.262, 0.0, -0.03, 0.05, 0.46, 0.1, s * 0.04);
  }
  part(mat.slate, 0, 0.274, -0.02, 0.2, 0.03, 0.09);
  g.add(back);
  return g;
}

/** Sicherheitsraum-Details: Pizzakarton & 8-Eck-Thermoskanne. */
export function createSecurityPantrySet(): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.048, 0.36), mat.pizzaBox);
  box.position.set(0, 0.024, 0);
  box.rotation.y = 0.22;
  const label = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.005, 0.12), mat.boxRed);
  label.position.set(0, 0.05, 0);
  label.rotation.y = 0.22;
  const thermos = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.05, 0.24, 8), mat.steel);
  thermos.position.set(0.28, 0.12, -0.06);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.06, 8), mat.chrome);
  cap.position.set(0.28, 0.26, -0.06);
  g.add(box, label, thermos, cap);
  return g;
}

/** Geldwagen / Banderolen-Transportwagen für Tresorraum. */
export function createMoneyCartModel(): THREE.Group {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.56), mat.steel);
  deck.position.y = 0.22;
  deck.castShadow = true;
  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.045, 0.56), mat.steel);
  upper.position.y = 0.62;
  const dummy = new THREE.Object3D();
  const corners: [number, number][] = [
    [-0.38, -0.24],
    [0.38, -0.24],
    [-0.38, 0.24],
    [0.38, 0.24],
  ];
  const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.62, 0.045), mat.chrome, 4);
  const wheels = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.09, 0.05), mat.slate, 4);
  corners.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 0.34, lz);
    dummy.updateMatrix();
    legs.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lx, 0.045, lz);
    dummy.updateMatrix();
    wheels.setMatrixAt(i, dummy.matrix);
  });
  legs.instanceMatrix.needsUpdate = true;
  wheels.instanceMatrix.needsUpdate = true;
  const billGreen = flat(0x2f6f4e, 0.85, 0);
  const bandWhite = flat(0xe2e8f0, 0.7, 0);
  const stacks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.12, 0.14), billGreen, 4);
  const bands = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.126, 0.146), bandWhite, 4);
  for (let i = 0; i < 4; i++) {
    const bx = -0.24 + (i % 2) * 0.48;
    const bz = i < 2 ? -0.12 : 0.12;
    dummy.position.set(bx, 0.7, bz);
    dummy.updateMatrix();
    stacks.setMatrixAt(i, dummy.matrix);
    bands.setMatrixAt(i, dummy.matrix);
  }
  stacks.instanceMatrix.needsUpdate = true;
  bands.instanceMatrix.needsUpdate = true;
  g.add(deck, upper, legs, wheels, stacks, bands);
  return g;
}

/** Warnschild (z. B. „ZUTRITT NUR ZU ZWEIT“ / „TUNNEL 1,2 KM“). */
export function createWallSign(
  width: number,
  height: number,
  bg: string,
  border: string,
  title: string,
  subtitle?: string,
  accent = '#f8fafc',
): THREE.Group {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.03), mat.slate);
  const tex = makeLabelTex(512, 224, bg, border, title, subtitle, accent);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.04, height - 0.04),
    new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  face.position.z = 0.018;
  g.add(plate, face);
  return g;
}

/** Technik-Details: Deckenrohr (8-Eck-Prisma), Werkzeugkiste, Eimer + Wasserpfütze. */
export function createCeilingPipe(length: number, radius = 0.09, alongX = true): THREE.Group {
  const g = new THREE.Group();
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 8), mat.steel);
  pipe.rotation.z = alongX ? Math.PI / 2 : 0;
  pipe.rotation.x = alongX ? 0 : Math.PI / 2;
  g.add(pipe);
  for (let p = -length * 0.35; p <= length * 0.35; p += length * 0.35) {
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.02, radius + 0.02, 0.08, 8), mat.chrome);
    if (alongX) {
      clamp.rotation.z = Math.PI / 2;
      clamp.position.x = p;
    } else {
      clamp.rotation.x = Math.PI / 2;
      clamp.position.z = p;
    }
    g.add(clamp);
  }
  return g;
}

export function createUtilityClutter(): THREE.Group {
  const g = new THREE.Group();
  // Rote Werkzeugkiste
  const toolbox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.24), mat.boxRed);
  toolbox.position.set(0, 0.11, 0);
  toolbox.castShadow = true;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.03), mat.chrome);
  handle.position.set(0, 0.24, 0);
  // Blauer Eimer (8-Eck)
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.28, 8), mat.bucketBlue);
  bucket.position.set(0.48, 0.14, 0.1);
  bucket.castShadow = true;
  // Glänzende Wasserpfütze unter Rohr/Eimer
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.44, 8), mat.puddle);
  puddle.rotation.x = -Math.PI / 2;
  puddle.scale.set(1.3, 0.85, 1);
  puddle.position.set(0.55, 0.012, 0.28);
  g.add(toolbox, handle, bucket, puddle);
  return g;
}

/** Tunnel- & Straßen-Details: Leitkegel & Ölfleck. */
export function createTrafficCone(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.38), mat.slate);
  base.position.y = 0.02;
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.15, 0.56, 8), mat.coneOrange);
  cone.position.y = 0.31;
  cone.castShadow = true;
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.115, 0.14, 8), mat.coneWhite);
  stripe.position.y = 0.34;
  g.add(base, cone, stripe);
  return g;
}

export function createOilSlick(radius = 0.85): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 8), mat.oil);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(1.4, 0.85, 1);
  return m;
}
