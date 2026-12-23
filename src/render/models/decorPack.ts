import * as THREE from 'three';
import {
  flatMat,
  makeBeveledBoxGeometry,
  makeOctaPrismGeometry,
} from './humanoid';

/**
 * A55 – 15 neue Möbel- & Deko-Modelle mit 1–2 cm Kanten-Fase und 2–3 Materialien je Modell.
 * Geometrien und Materialien sind gecacht und werden geteilt.
 */

const mat = {
  velvetNavy: flatMat(0x283e5c, 0.86, 0.04),
  velvetBurgundy: flatMat(0x632e3c, 0.86, 0.04),
  cushionSlate: flatMat(0x3a4a5e, 0.84, 0.04),
  woodWalnut: flatMat(0x5d3d26, 0.64, 0.06),
  woodOak: flatMat(0x7c5434, 0.68, 0.05),
  darkSteel: flatMat(0x232a34, 0.44, 0.72),
  chrome: flatMat(0xb8c4d4, 0.24, 0.86),
  brass: flatMat(0xc9a34c, 0.3, 0.82),
  ceramicCream: flatMat(0xdcd6cb, 0.42, 0.08),
  terrazzoPot: flatMat(0x576170, 0.56, 0.06),
  soil: flatMat(0x2b2019, 0.95, 0.0),
  leafDark: flatMat(0x235935, 0.76, 0.02),
  leafMid: flatMat(0x347548, 0.74, 0.02),
  leafLime: flatMat(0x4b8f55, 0.74, 0.02),
  printerCream: flatMat(0xcfd6de, 0.48, 0.12),
  waterJug: new THREE.MeshStandardMaterial({
    color: 0x67b8e3,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.62,
    flatShading: true,
  }),
  glassTop: new THREE.MeshStandardMaterial({
    color: 0x9ec5db,
    roughness: 0.1,
    metalness: 0.18,
    transparent: true,
    opacity: 0.48,
    flatShading: true,
  }),
  lampShade: new THREE.MeshStandardMaterial({
    color: 0xf4e4c4,
    emissive: 0xffd28a,
    emissiveIntensity: 0.62,
    roughness: 0.72,
    flatShading: true,
  }),
  ledCyan: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  ledGreen: new THREE.MeshBasicMaterial({ color: 0x3ecf6e }),
  ledRed: new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  coffeeGlow: new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
  cashGreen: flatMat(0x387854, 0.85, 0.02),
  paperWhite: flatMat(0xeaf0f5, 0.88, 0.0),
  redBelt: flatMat(0x9e2b36, 0.78, 0.04),
};

const legGeo = new THREE.BoxGeometry(0.055, 0.14, 0.055);
const bookGeo = makeBeveledBoxGeometry(1, 1, 1, 0.05);

/** 1) Sofa (dreisitzig, gefaste Polster & Armlehnen, Chrom-/Holzfüße). */
export function createSofaModel(burgundy = false): THREE.Group {
  const g = new THREE.Group();
  const uph = burgundy ? mat.velvetBurgundy : mat.velvetNavy;
  const base = new THREE.Mesh(makeBeveledBoxGeometry(1.96, 0.24, 0.84, 0.018), uph);
  base.position.y = 0.22;
  base.castShadow = true;
  base.receiveShadow = true;
  const back = new THREE.Mesh(makeBeveledBoxGeometry(1.96, 0.46, 0.18, 0.018), uph);
  back.position.set(0, 0.56, -0.33);
  back.castShadow = true;
  g.add(base, back);
  for (const sx of [-0.9, 0.9]) {
    const arm = new THREE.Mesh(makeBeveledBoxGeometry(0.16, 0.44, 0.84, 0.016), uph);
    arm.position.set(sx, 0.44, 0);
    arm.castShadow = true;
    g.add(arm);
  }
  for (let i = -1; i <= 1; i++) {
    const seat = new THREE.Mesh(makeBeveledBoxGeometry(0.54, 0.12, 0.64, 0.016), mat.cushionSlate);
    seat.position.set(i * 0.56, 0.39, 0.06);
    g.add(seat);
  }
  for (const [lx, lz] of [[-0.86, -0.34], [0.86, -0.34], [-0.86, 0.34], [0.86, 0.34]]) {
    const leg = new THREE.Mesh(legGeo, mat.woodWalnut);
    leg.position.set(lx, 0.07, lz);
    g.add(leg);
  }
  return g;
}

/** 2) Sessel (gefaster Loungesessel). */
export function createArmchairModel(burgundy = false): THREE.Group {
  const g = new THREE.Group();
  const uph = burgundy ? mat.velvetBurgundy : mat.cushionSlate;
  const base = new THREE.Mesh(makeBeveledBoxGeometry(0.82, 0.24, 0.78, 0.016), uph);
  base.position.y = 0.22;
  base.castShadow = true;
  const cushion = new THREE.Mesh(makeBeveledBoxGeometry(0.56, 0.12, 0.6, 0.015), mat.velvetNavy);
  cushion.position.set(0, 0.39, 0.04);
  const back = new THREE.Mesh(makeBeveledBoxGeometry(0.82, 0.48, 0.16, 0.016), uph);
  back.position.set(0, 0.56, -0.31);
  back.rotation.x = -0.1;
  g.add(base, cushion, back);
  for (const sx of [-0.35, 0.35]) {
    const arm = new THREE.Mesh(makeBeveledBoxGeometry(0.12, 0.36, 0.76, 0.014), uph);
    arm.position.set(sx, 0.46, 0);
    g.add(arm);
  }
  for (const [lx, lz] of [[-0.32, -0.3], [0.32, -0.3], [-0.32, 0.3], [0.32, 0.3]]) {
    const leg = new THREE.Mesh(legGeo, mat.brass);
    leg.position.set(lx, 0.07, lz);
    g.add(leg);
  }
  return g;
}

/** 3) Couchtisch (Glasplatte über Metallrahmen & Magazin-Ablage). */
export function createCoffeeTableModel(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(makeBeveledBoxGeometry(1.12, 0.04, 0.64, 0.01), mat.glassTop);
  top.position.y = 0.42;
  const shelf = new THREE.Mesh(makeBeveledBoxGeometry(0.96, 0.03, 0.52, 0.01), mat.woodWalnut);
  shelf.position.y = 0.16;
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.016, 0.3), mat.velvetBurgundy);
  mag.position.set(0.15, 0.184, 0.04);
  mag.rotation.y = 0.25;
  g.add(top, shelf, mag);
  for (const [lx, lz] of [[-0.5, -0.26], [0.5, -0.26], [-0.5, 0.26], [0.5, 0.26]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.41, 0.04), mat.darkSteel);
    leg.position.set(lx, 0.205, lz);
    g.add(leg);
  }
  return g;
}

/** 4) Stehlampe (Marmorsockel, Messingstab, warmer Lampenschirm). */
export function createFloorLampModel(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(makeOctaPrismGeometry(0.18, 0.2, 0.05), mat.terrazzoPot);
  base.position.y = 0.025;
  const pole = new THREE.Mesh(makeOctaPrismGeometry(0.02, 0.022, 1.48), mat.brass);
  pole.position.y = 0.78;
  pole.castShadow = true;
  const shade = new THREE.Mesh(makeOctaPrismGeometry(0.15, 0.25, 0.32), mat.lampShade);
  shade.position.y = 1.62;
  g.add(base, pole, shade);
  return g;
}

/** 5) Zimmerpflanze A (Ficus im Terrazzotopf, gefaste Blattklingen). */
export function createHousePlantA(): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(makeBeveledBoxGeometry(0.38, 0.38, 0.38, 0.015), mat.terrazzoPot);
  pot.position.y = 0.19;
  pot.castShadow = true;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.32), mat.soil);
  soil.position.y = 0.37;
  const stem = new THREE.Mesh(makeOctaPrismGeometry(0.022, 0.03, 0.56), mat.woodWalnut);
  stem.position.y = 0.62;
  g.add(pot, soil, stem);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const leaf = new THREE.Mesh(makeBeveledBoxGeometry(0.16, 0.34, 0.024, 0.006), i % 2 === 0 ? mat.leafDark : mat.leafMid);
    leaf.position.set(Math.cos(a) * 0.16, 0.78 + (i % 3) * 0.12, Math.sin(a) * 0.16);
    leaf.rotation.set(0.45, a, 0);
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

/** 6) Zimmerpflanze B (Hohe Palmfächer im Holz-Trog). */
export function createHousePlantB(): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(makeBeveledBoxGeometry(0.48, 0.32, 0.36, 0.015), mat.woodOak);
  pot.position.y = 0.16;
  pot.castShadow = true;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.38), mat.darkSteel);
  rim.position.y = 0.32;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.3), mat.soil);
  soil.position.y = 0.33;
  g.add(pot, rim, soil);
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78 + (i % 2) * 0.18, 0.02), i % 3 === 0 ? mat.leafLime : mat.leafMid);
    frond.position.set(Math.cos(a) * 0.14, 0.68, Math.sin(a) * 0.1);
    frond.rotation.set(Math.sin(a) * 0.42, a, -Math.cos(a) * 0.42);
    frond.castShadow = true;
    g.add(frond);
  }
  return g;
}

/** 7) Zimmerpflanze C (Tisch-/Eckenpflanze Bogenhanf im Keramiktopf). */
export function createHousePlantC(): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(makeOctaPrismGeometry(0.16, 0.12, 0.24), mat.ceramicCream);
  pot.position.y = 0.12;
  pot.castShadow = true;
  const soil = new THREE.Mesh(makeOctaPrismGeometry(0.14, 0.14, 0.02), mat.soil);
  soil.position.y = 0.235;
  g.add(pot, soil);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42 + (i % 2) * 0.12, 0.018), i % 2 === 0 ? mat.leafDark : mat.leafLime);
    blade.position.set(Math.cos(a) * 0.055, 0.42, Math.sin(a) * 0.055);
    blade.rotation.set(Math.sin(a) * 0.14, a, -Math.cos(a) * 0.14);
    g.add(blade);
  }
  return g;
}

/** 8) Kaffeeautomat (Edelstahlkorpus, Tasten, Auslauf, Tasse & Bohnenbehälter). */
export function createCoffeeMachineModel(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(makeBeveledBoxGeometry(0.46, 0.62, 0.44, 0.014), mat.darkSteel);
  body.position.y = 0.31;
  body.castShadow = true;
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.04), mat.chrome);
  front.position.set(0, 0.4, 0.21);
  const recess = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.1), mat.darkSteel);
  recess.position.set(0, 0.16, 0.21);
  const cup = new THREE.Mesh(makeOctaPrismGeometry(0.042, 0.034, 0.095), mat.ceramicCream);
  cup.position.set(0, 0.11, 0.24);
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.02), mat.ledCyan);
  screen.position.set(-0.08, 0.47, 0.232);
  const hopper = new THREE.Mesh(makeBeveledBoxGeometry(0.22, 0.16, 0.22, 0.012), mat.coffeeGlow);
  hopper.position.set(0, 0.7, -0.05);
  g.add(body, front, recess, cup, screen, hopper);
  return g;
}

/** 9) Drucker / Kopierer (2-Farb-Gehäuse, Papierfach, Einzug, Display). */
export function createOfficePrinterModel(): THREE.Group {
  const g = new THREE.Group();
  const stand = new THREE.Mesh(makeBeveledBoxGeometry(0.68, 0.56, 0.6, 0.014), mat.printerCream);
  stand.position.y = 0.28;
  stand.castShadow = true;
  // Papierkassetten im Unterschrank
  for (const y of [0.15, 0.39]) {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.02), mat.paperWhite);
    tray.position.set(0, y, 0.308);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.028, 0.014), mat.darkSteel);
    grip.position.set(0, y + 0.05, 0.324);
    g.add(tray, grip);
  }
  // Dunkle Fuge, darüber Gehäuse mit Ausgabefach: jedes Teil steht auf dem nächsten, nichts steckt ineinander
  const midTrim = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.03, 0.56), mat.darkSteel);
  midTrim.position.y = 0.575;
  const body = new THREE.Mesh(makeBeveledBoxGeometry(0.72, 0.3, 0.62, 0.014), mat.printerCream);
  body.position.y = 0.74;
  body.castShadow = true;
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.012), mat.darkSteel);
  slot.position.set(-0.06, 0.76, 0.316);
  const catcher = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.014, 0.16), mat.darkSteel);
  catcher.position.set(-0.06, 0.725, 0.4);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.012, 0.2), mat.paperWhite);
  paper.position.set(-0.06, 0.7385, 0.4);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.014, 0.52), mat.darkSteel);
  glass.position.set(0, 0.897, -0.03);
  const lid = new THREE.Mesh(makeBeveledBoxGeometry(0.66, 0.08, 0.52, 0.012), mat.printerCream);
  lid.position.set(0, 0.944, -0.03);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.024, 0.075), mat.darkSteel);
  desk.position.set(0.19, 0.902, 0.27);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.006, 0.05), mat.ledCyan);
  panel.position.set(0.16, 0.917, 0.27);
  g.add(stand, midTrim, body, slot, catcher, paper, glass, lid, desk, panel);
  return g;
}

/** 10) Wasserspender (Säule + transparenter 18L-Wassertank + Zapfhähne). */
export function createWaterDispenserModel(): THREE.Group {
  const g = new THREE.Group();
  const tower = new THREE.Mesh(makeBeveledBoxGeometry(0.36, 0.98, 0.36, 0.014), mat.ceramicCream);
  tower.position.y = 0.49;
  tower.castShadow = true;
  const recess = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.06), mat.darkSteel);
  recess.position.set(0, 0.76, 0.16);
  const tapCold = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.036, 0.03), mat.ledCyan);
  tapCold.position.set(-0.05, 0.82, 0.19);
  const tapHot = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.036, 0.03), mat.ledRed);
  tapHot.position.set(0.05, 0.82, 0.19);
  const jug = new THREE.Mesh(makeOctaPrismGeometry(0.145, 0.155, 0.44), mat.waterJug);
  jug.position.y = 1.2;
  const cup = new THREE.Mesh(makeOctaPrismGeometry(0.036, 0.028, 0.09), mat.paperWhite);
  cup.position.set(0, 0.71, 0.18);
  g.add(tower, recess, tapCold, tapHot, jug, cup);
  return g;
}

/** 11) Garderobe / Kleiderständer mit hängendem Mantel. */
export function createCoatRackModel(): THREE.Group {
  const g = new THREE.Group();
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.08), mat.darkSteel);
  base1.position.y = 0.02;
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.56), mat.darkSteel);
  base2.position.y = 0.02;
  const pole = new THREE.Mesh(makeOctaPrismGeometry(0.025, 0.032, 1.72), mat.chrome);
  pole.position.y = 0.88;
  pole.castShadow = true;
  g.add(base1, base2, pole);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.15), mat.brass);
    hook.position.set(Math.cos(a) * 0.07, 1.66, Math.sin(a) * 0.07);
    hook.rotation.set(-0.35, -a + Math.PI / 2, 0);
    g.add(hook);
  }
  const coat = new THREE.Mesh(makeBeveledBoxGeometry(0.24, 0.68, 0.12, 0.015), mat.velvetNavy);
  coat.position.set(0.11, 1.32, 0.05);
  coat.rotation.z = -0.06;
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.45, 0.06), mat.velvetBurgundy);
  scarf.position.set(-0.08, 1.44, -0.04);
  g.add(coat, scarf);
  return g;
}

/** 12) Bücherregal mit einzelnen unterschiedlich hohen, farbigen Büchern (Instanced). */
export function createBookshelfWithBooksModel(): THREE.Group {
  const g = new THREE.Group();
  const W = 1.42;
  const H = 1.98;
  const D = 0.36;
  const back = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, H - 0.04, 0.03), mat.woodWalnut);
  back.position.set(0, H / 2, -D / 2 + 0.015);
  g.add(back);
  for (const sx of [-W / 2 + 0.03, W / 2 - 0.03]) {
    const side = new THREE.Mesh(makeBeveledBoxGeometry(0.055, H, D, 0.01), mat.woodOak);
    side.position.set(sx, H / 2, 0);
    side.castShadow = true;
    g.add(side);
  }
  const shelfYs = [0.08, 0.48, 0.88, 1.28, 1.68, 1.95];
  for (const sy of shelfYs) {
    const plank = new THREE.Mesh(makeBeveledBoxGeometry(W - 0.06, 0.038, D - 0.01, 0.008), mat.woodOak);
    plank.position.set(0, sy, 0);
    plank.receiveShadow = true;
    g.add(plank);
  }

  // Einzelne instanzierte Bücher auf 4 Regalböden
  const bookPalette = [0x7c3543, 0x2c4b70, 0x3b6352, 0x9c7b40, 0x5c4738, 0x454d66, 0x875442, 0x34495e];
  const entries: { x: number; y: number; z: number; sx: number; sy: number; sz: number; rz: number; col: number }[] = [];
  for (let row = 0; row < 4; row++) {
    const baseY = shelfYs[row] + 0.02;
    let cx = -W / 2 + 0.1;
    for (let b = 0; b < 14 && cx < W / 2 - 0.12; b++) {
      const seed = row * 31 + b * 17;
      if (seed % 7 === 0) {
        cx += 0.07;
        continue;
      }
      const bw = 0.042 + (seed % 3) * 0.012;
      const bh = 0.22 + (seed % 5) * 0.024;
      const bd = 0.2 + (seed % 4) * 0.012;
      const tilt = seed % 9 === 0 ? 0.12 : 0;
      entries.push({
        x: cx + bw / 2,
        y: baseY + bh / 2,
        z: 0.02,
        sx: bw,
        sy: bh,
        sz: bd,
        rz: tilt,
        col: bookPalette[seed % bookPalette.length],
      });
      cx += bw + 0.01;
    }
  }
  const inst = new THREE.InstancedMesh(bookGeo, flatMat(0xffffff, 0.78, 0.04), entries.length);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  entries.forEach((bk, i) => {
    dummy.position.set(bk.x, bk.y, bk.z);
    dummy.rotation.set(0, 0, bk.rz);
    dummy.scale.set(bk.sx, bk.sy, bk.sz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    inst.setColorAt(i, c.setHex(bk.col));
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  g.add(inst);
  return g;
}

/** 13) Geldzählmaschine (kompaktes Zählwerk für Schalter & Tresorraum). */
export function createMoneyCounterModel(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(makeBeveledBoxGeometry(0.32, 0.2, 0.28, 0.012), mat.darkSteel);
  body.position.y = 0.1;
  body.castShadow = true;
  const hopper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.08), mat.chrome);
  hopper.position.set(0, 0.22, -0.05);
  const bills = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.075), mat.cashGreen);
  bills.position.set(0, 0.24, 0.04);
  bills.rotation.x = 0.32;
  const lcd = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, 0.016), mat.ledGreen);
  lcd.position.set(0, 0.14, 0.142);
  g.add(body, hopper, bills, lcd);
  return g;
}

/** 14) Rollwagen (Büro-/Tresorwagen mit Aktenkisten). */
export function createRollingCartModel(): THREE.Group {
  const g = new THREE.Group();
  const tray1 = new THREE.Mesh(makeBeveledBoxGeometry(0.76, 0.045, 0.48, 0.01), mat.chrome);
  tray1.position.y = 0.22;
  const tray2 = new THREE.Mesh(makeBeveledBoxGeometry(0.76, 0.045, 0.48, 0.01), mat.chrome);
  tray2.position.y = 0.72;
  const crateA = new THREE.Mesh(makeBeveledBoxGeometry(0.32, 0.22, 0.36, 0.012), mat.darkSteel);
  crateA.position.set(-0.16, 0.85, 0);
  const crateB = new THREE.Mesh(makeBeveledBoxGeometry(0.28, 0.26, 0.34, 0.012), mat.woodOak);
  crateB.position.set(0.16, 0.37, 0);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.48), mat.darkSteel);
  handle.position.set(0.4, 0.92, 0);
  g.add(tray1, tray2, crateA, crateB, handle);
  for (const [lx, lz] of [[-0.34, -0.2], [0.34, -0.2], [-0.34, 0.2], [0.34, 0.2]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.82, 0.036), mat.chrome);
    post.position.set(lx, 0.48, lz);
    const wheel = new THREE.Mesh(makeOctaPrismGeometry(0.045, 0.045, 0.035), mat.darkSteel);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(lx, 0.045, lz);
    g.add(post, wheel);
  }
  return g;
}

/** 15) Absperrpfosten mit gespanntem Samtband. */
export function createStanchionBarrierModel(length = 1.8, brassPost = true): THREE.Group {
  const g = new THREE.Group();
  const postMat = brassPost ? mat.brass : mat.chrome;
  const half = length / 2;
  for (const sx of [-half, half]) {
    const foot = new THREE.Mesh(makeOctaPrismGeometry(0.15, 0.17, 0.045), postMat);
    foot.position.set(sx, 0.0225, 0);
    const pole = new THREE.Mesh(makeOctaPrismGeometry(0.028, 0.032, 0.9), postMat);
    pole.position.set(sx, 0.47, 0);
    pole.castShadow = true;
    const knob = new THREE.Mesh(makeOctaPrismGeometry(0.042, 0.042, 0.06), postMat);
    knob.position.set(sx, 0.94, 0);
    g.add(foot, pole, knob);
  }
  const strap = new THREE.Mesh(new THREE.BoxGeometry(length - 0.04, 0.055, 0.014), mat.redBelt);
  strap.position.set(0, 0.84, 0);
  g.add(strap);
  return g;
}
