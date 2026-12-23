import * as THREE from 'three';
import type { Block } from '../../core/mission';
import {
  createArmchairModel,
  createBookshelfWithBooksModel,
  createCoatRackModel,
  createCoffeeMachineModel,
  createCoffeeTableModel,
  createFloorLampModel,
  createHousePlantA,
  createHousePlantB,
  createHousePlantC,
  createMoneyCounterModel,
  createOfficePrinterModel,
  createRollingCartModel,
  createSofaModel,
  createStanchionBarrierModel,
  createWaterDispenserModel,
} from './decorPack';
import { createArtPaintingModel, type FrameStyle, type PaintingMotif } from './paintings';
import type { ReservedWallZone } from './wallDetails';

type FurnitureKind =
  | 'sofaNavy'
  | 'sofaBurgundy'
  | 'armchairSlate'
  | 'armchairBurgundy'
  | 'coffeeTable'
  | 'floorLamp'
  | 'plantA'
  | 'plantB'
  | 'plantC'
  | 'coffeeMachine'
  | 'printer'
  | 'waterDispenser'
  | 'coatRack'
  | 'bookshelf'
  | 'moneyCounter'
  | 'rollingCart'
  | 'stanchion';

interface PaintingSpec {
  motif: PaintingMotif;
  frame: FrameStyle;
  w: number;
  h: number;
  x: number;
  y: number;
  z: number;
  ry: number;
  withLight?: boolean;
}

interface FurnitureSpec {
  kind: FurnitureKind;
  x: number;
  y: number;
  z: number;
  ry?: number;
  reserveRad?: number;
  stanchionLength?: number;
  brassPost?: boolean;
}

interface MissionDecorLayout {
  paintings?: PaintingSpec[];
  furniture: FurnitureSpec[];
}

/** Rohmaße `[Breite, Höhe, Tiefe]` (m) aller A55-Modelle; ab Höhe >= 0,4 m wird ein fester Quader-Kollider erzeugt. */
const MODEL_BOUNDS: Record<FurnitureKind, readonly [number, number, number]> = {
  sofaNavy: [1.96, 0.8, 0.84],
  sofaBurgundy: [1.96, 0.8, 0.84],
  armchairSlate: [0.82, 0.82, 0.78],
  armchairBurgundy: [0.82, 0.82, 0.78],
  coffeeTable: [1.12, 0.44, 0.64],
  floorLamp: [0.44, 1.78, 0.44],
  plantA: [0.46, 1.15, 0.46],
  plantB: [0.54, 1.08, 0.46],
  plantC: [0.36, 0.68, 0.36],
  coffeeMachine: [0.48, 0.78, 0.5],
  printer: [0.74, 1.02, 0.64],
  waterDispenser: [0.4, 1.42, 0.42],
  coatRack: [0.56, 1.74, 0.56],
  bookshelf: [1.42, 1.98, 0.38],
  moneyCounter: [0.32, 0.27, 0.28],
  rollingCart: [0.84, 0.96, 0.5],
  stanchion: [1.8, 0.96, 0.34],
};

const COLLIDER_MIN_HEIGHT = 0.4;

function createFurnitureObject(spec: FurnitureSpec): THREE.Object3D {
  switch (spec.kind) {
    case 'sofaNavy':
      return createSofaModel(false);
    case 'sofaBurgundy':
      return createSofaModel(true);
    case 'armchairSlate':
      return createArmchairModel(false);
    case 'armchairBurgundy':
      return createArmchairModel(true);
    case 'coffeeTable':
      return createCoffeeTableModel();
    case 'floorLamp':
      return createFloorLampModel();
    case 'plantA':
      return createHousePlantA();
    case 'plantB':
      return createHousePlantB();
    case 'plantC':
      return createHousePlantC();
    case 'coffeeMachine':
      return createCoffeeMachineModel();
    case 'printer':
      return createOfficePrinterModel();
    case 'waterDispenser':
      return createWaterDispenserModel();
    case 'coatRack':
      return createCoatRackModel();
    case 'bookshelf':
      return createBookshelfWithBooksModel();
    case 'moneyCounter':
      return createMoneyCounterModel();
    case 'rollingCart':
      return createRollingCartModel();
    case 'stanchion':
      return createStanchionBarrierModel(spec.stanchionLength ?? 1.8, spec.brassPost ?? true);
  }
}

const MISSION_LAYOUTS: Record<string, MissionDecorLayout> = {
  'm00-probelauf': {
    paintings: [
      { motif: 'abstract', frame: 'black', w: 1.6, h: 1.1, x: 4.78, y: 1.85, z: -12.0, ry: -Math.PI / 2 },
    ],
    furniture: [
      { kind: 'rollingCart', x: 4.1, y: 0, z: -18.5, ry: 0.2 },
      { kind: 'coffeeMachine', x: 4.2, y: 0, z: -24.5, ry: -Math.PI / 2 },
      { kind: 'plantC', x: -4.2, y: 0, z: -22.5 },
    ],
  },
  'm01-lindenhof': {
    // Ost-Bürowand (geschlossene Holzkassettenwand x = 14.8, fern vom stehlbaren Gemälde -6 & Uhr -3.2)
    paintings: [
      { motif: 'rainCity', frame: 'wood', w: 1.65, h: 1.05, x: 14.8, y: 1.85, z: -8.45, ry: -Math.PI / 2 },
      { motif: 'mountain', frame: 'gold', w: 1.45, h: 0.98, x: 14.78, y: 1.85, z: 6.2, ry: -Math.PI / 2 },
    ],
    furniture: [
      { kind: 'sofaNavy', x: 14.05, y: 0, z: -8.45, ry: -Math.PI / 2, reserveRad: 1.1 },
      { kind: 'floorLamp', x: 14.4, y: 0, z: -3.2 },
      { kind: 'bookshelf', x: 14.32, y: 0, z: -0.4, ry: -Math.PI / 2, reserveRad: 0.9 },
      { kind: 'coatRack', x: 14.2, y: 0, z: -4.5 },
      { kind: 'printer', x: 14.1, y: 0, z: -2.0, ry: -Math.PI / 2 },
      { kind: 'waterDispenser', x: 14.2, y: 0, z: -7.2, ry: -Math.PI / 2 },
      { kind: 'moneyCounter', x: -7.4, y: 1.1, z: 0.0, ry: Math.PI },
      { kind: 'plantA', x: -14.25, y: 0, z: 1.55 },
      { kind: 'plantC', x: -5.5, y: 0, z: 1.45 },
      { kind: 'rollingCart', x: -3.4, y: 0, z: 10.6, ry: 0.4 },
      { kind: 'stanchion', x: -1.8, y: 0, z: 2.55, ry: 0, stanchionLength: 1.75, brassPost: true },
    ],
  },
  // m02-konvoi bleibt absichtlich leer (Straßentunnel)
  'm03-kronberg': {
    paintings: [
      { motif: 'stillLife', frame: 'wood', w: 1.9, h: 1.25, x: 11.2, y: 1.92, z: 11.78, ry: Math.PI },
      { motif: 'polyPortrait', frame: 'gold', w: 1.7, h: 1.2, x: -10.8, y: 1.92, z: 11.78, ry: Math.PI },
      { motif: 'geoRelief', frame: 'black', w: 1.65, h: 1.15, x: 2.5, y: 1.9, z: -11.78, ry: 0 },
    ],
    furniture: [
      { kind: 'armchairBurgundy', x: 10.4, y: 0, z: 10.8, ry: Math.PI * 0.82 },
      { kind: 'coffeeMachine', x: 15.1, y: 0, z: 5.2, ry: -Math.PI / 2 },
    ],
  },
  'm04-sektor4': {
    paintings: [
      { motif: 'harbor', frame: 'alu', w: 1.45, h: 0.95, x: 18.4, y: 1.8, z: -12.22, ry: Math.PI },
    ],
    furniture: [
      { kind: 'printer', x: 27.2, y: 0, z: -14.8, ry: -Math.PI / 2 },
      { kind: 'coffeeMachine', x: 27.2, y: 0, z: -16.8, ry: -Math.PI / 2 },
      { kind: 'waterDispenser', x: 27.2, y: 0, z: -18.0, ry: -Math.PI / 2 },
      { kind: 'rollingCart', x: 17.6, y: 0, z: -21.1, ry: 0.25 },
      { kind: 'plantC', x: 16.8, y: 0, z: -12.9 },
    ],
  },
  'm05-vandenberg': {
    paintings: [
      { motif: 'historicMap', frame: 'wood', w: 1.65, h: 1.15, x: 17.78, y: 1.85, z: -2.6, ry: -Math.PI / 2 },
    ],
    furniture: [
      { kind: 'sofaNavy', x: 17.05, y: 0, z: -2.6, ry: -Math.PI / 2, reserveRad: 1.1 },
      { kind: 'coffeeTable', x: 15.9, y: 0, z: -2.6, ry: Math.PI / 2 },
      { kind: 'armchairSlate', x: 16.9, y: 0, z: -5.2, ry: -Math.PI * 0.75 },
      { kind: 'floorLamp', x: 17.1, y: 0, z: -6.4 },
      { kind: 'bookshelf', x: 17.3, y: 0, z: -7.5, ry: -Math.PI / 2, reserveRad: 0.9 },
      { kind: 'coatRack', x: 6.65, y: 0, z: -11.6 },
      { kind: 'printer', x: 17.0, y: 0, z: 2.2, ry: -Math.PI / 2 },
      { kind: 'waterDispenser', x: 17.1, y: 0, z: 3.6, ry: -Math.PI / 2 },
      { kind: 'coffeeMachine', x: 17.0, y: 0, z: 5.0, ry: -Math.PI / 2 },
      { kind: 'plantB', x: -17.1, y: 0, z: -13.1 },
      { kind: 'plantA', x: 17.0, y: 0, z: -13.1 },
    ],
  },
  'm06-coldvault': {
    furniture: [
      { kind: 'coffeeMachine', x: 21.4, y: 0, z: -8.6, ry: -Math.PI / 2 },
      { kind: 'rollingCart', x: -10.75, y: 0, z: 9.6, ry: 0.15 },
      { kind: 'printer', x: 21.3, y: 0, z: -7.2, ry: -Math.PI / 2 },
      { kind: 'plantC', x: -17.1, y: 0, z: -10.9 },
    ],
  },
  'm07-mirage': {
    paintings: [
      { motif: 'sunset', frame: 'gold', w: 1.9, h: 1.25, x: -14.4, y: 1.92, z: -13.78, ry: 0 },
      { motif: 'abstract', frame: 'black', w: 1.75, h: 1.15, x: 14.5, y: 1.92, z: 13.78, ry: Math.PI },
      { motif: 'polyPortrait', frame: 'gold', w: 1.65, h: 1.15, x: 19.78, y: 1.88, z: 2.0, ry: -Math.PI / 2 },
    ],
    furniture: [
      { kind: 'sofaBurgundy', x: -14.4, y: 0, z: -13.0, ry: 0, reserveRad: 1.1 },
      { kind: 'armchairBurgundy', x: -12.7, y: 0, z: -12.7, ry: -0.5 },
      { kind: 'coffeeTable', x: -14.4, y: 0, z: -11.7, ry: 0 },
      { kind: 'floorLamp', x: -18.5, y: 0, z: -13.1 },
      { kind: 'moneyCounter', x: 4.0, y: 1.1, z: -11.0, ry: Math.PI },
      { kind: 'plantB', x: -19.1, y: 0, z: 13.1 },
      { kind: 'plantA', x: 18.9, y: 0, z: -13.1 },
      { kind: 'rollingCart', x: 18.6, y: 0, z: -9.2, ry: 0 },
      { kind: 'stanchion', x: -10.5, y: 0, z: -12.9, ry: 0, stanchionLength: 1.9, brassPost: true },
    ],
  },
  'm08-belvedere': {
    // Galerie Belvedere: Großformate bis 3,0 × 2,0 m & Museums-Stelen/Pfosten
    paintings: [
      { motif: 'polyHorse', frame: 'black', w: 2.95, h: 1.95, x: -17.78, y: 1.98, z: -4.5, ry: Math.PI / 2 },
      { motif: 'historicMap', frame: 'wood', w: 2.55, h: 1.7, x: -8.22, y: 1.95, z: 9.2, ry: -Math.PI / 2 },
      { motif: 'forest', frame: 'wood', w: 2.95, h: 1.95, x: -11.8, y: 1.98, z: 11.78, ry: Math.PI },
      { motif: 'sailboat', frame: 'alu', w: 2.65, h: 1.78, x: 11.4, y: 1.95, z: 11.78, ry: Math.PI },
      { motif: 'geoRelief', frame: 'gold', w: 2.9, h: 1.9, x: 14.5, y: 1.98, z: 0.22, ry: 0 },
    ],
    furniture: [
      { kind: 'stanchion', x: -16.85, y: 0, z: -4.5, ry: Math.PI / 2, stanchionLength: 2.1, brassPost: true },
      { kind: 'armchairSlate', x: -6.5, y: 0, z: 10.9, ry: Math.PI },
      { kind: 'plantA', x: -17.1, y: 0, z: 11.1 },
      { kind: 'plantC', x: 17.1, y: 0, z: -11.1 },
      { kind: 'coatRack', x: 17.1, y: 0, z: -9.2 },
      { kind: 'rollingCart', x: -17.2, y: 0, z: 8.2, ry: 0.25 },
    ],
  },
  'm09-muenzamt': {
    furniture: [
      { kind: 'bookshelf', x: -18.5, y: 0, z: -13.35, ry: 0, reserveRad: 0.9 },
      { kind: 'rollingCart', x: 16.5, y: 0, z: 11.8, ry: -0.3 },
      { kind: 'printer', x: -15.8, y: 0, z: -13.2, ry: 0 },
      { kind: 'moneyCounter', x: -3.2, y: 0.9, z: -5.5, ry: 0 },
    ],
  },
  'm10-reserve': {
    paintings: [
      { motif: 'rainCity', frame: 'black', w: 1.9, h: 1.28, x: 6.2, y: 1.92, z: -15.78, ry: 0 },
    ],
    furniture: [
      { kind: 'bookshelf', x: -16.5, y: 0, z: 15.35, ry: Math.PI, reserveRad: 0.9 },
      { kind: 'printer', x: 22.8, y: 0, z: -14.8, ry: -Math.PI / 2 },
      { kind: 'coffeeMachine', x: 22.8, y: 0, z: -13.2, ry: -Math.PI / 2 },
      { kind: 'waterDispenser', x: 22.8, y: 0, z: -12.0, ry: -Math.PI / 2 },
      { kind: 'coatRack', x: 22.8, y: 0, z: -10.5 },
      { kind: 'plantB', x: -23.0, y: 0, z: -14.8 },
      { kind: 'plantA', x: 22.8, y: 0, z: 14.8 },
      { kind: 'stanchion', x: 5.6, y: 0, z: 14.9, ry: 0, stanchionLength: 1.9, brassPost: true },
    ],
  },
};

/**
 * Liefert deterministische, nicht-sichtblockierende Quader-Kollider (`opaque: false`)
 * für alle platzierten A55-Möbel ab 0,4 m Höhe einer Mission (identisch für Solo & Koop).
 */
export function getA55DecorColliders(missionId: string): Block[] {
  const layout = MISSION_LAYOUTS[missionId];
  if (!layout) return [];
  const colliders: Block[] = [];
  for (const spec of layout.furniture) {
    const [baseW, h, d] = MODEL_BOUNDS[spec.kind];
    if (h < COLLIDER_MIN_HEIGHT) continue;
    const w = spec.kind === 'stanchion' ? (spec.stanchionLength ?? baseW) : baseW;
    const ry = spec.ry ?? 0;
    const c = Math.abs(Math.cos(ry));
    const s = Math.abs(Math.sin(ry));
    colliders.push({
      pos: { x: spec.x, y: spec.y + h / 2, z: spec.z },
      size: { x: w * c + d * s, y: h, z: w * s + d * c },
      kind: 'prop',
      opaque: false,
    });
  }
  return colliders;
}

/**
 * A55 – Platziert die 12 Kunstmotive (inkl. Großformate bis 3×2 m in M8 Belvedere)
 * sowie die 15 neuen Möbel-/Deko-Modelle wandbündig & kollisionssicher in allen Missionen.
 */
export function buildA55MissionDecor(
  missionId: string,
  group: THREE.Group,
  reservedZones: ReservedWallZone[],
  hanger?: { hang(obj: THREE.Object3D): boolean },
): void {
  const layout = MISSION_LAYOUTS[missionId];
  if (!layout) return;

  for (const pSpec of layout.paintings ?? []) {
    const p = createArtPaintingModel(
      pSpec.motif,
      pSpec.frame,
      pSpec.w,
      pSpec.h,
      pSpec.withLight ?? true,
      false,
    );
    p.position.set(pSpec.x, pSpec.y, pSpec.z);
    p.rotation.y = pSpec.ry;
    if (hanger && !hanger.hang(p)) continue;
    group.add(p);
    reservedZones.push({ x: p.position.x, z: p.position.z, radius: Math.max(0.95, pSpec.w * 0.55) });
  }

  for (const fSpec of layout.furniture) {
    const obj = createFurnitureObject(fSpec);
    obj.position.set(fSpec.x, fSpec.y, fSpec.z);
    obj.rotation.y = fSpec.ry ?? 0;
    group.add(obj);
    if (fSpec.reserveRad && fSpec.reserveRad > 0) {
      reservedZones.push({ x: fSpec.x, z: fSpec.z, radius: fSpec.reserveRad, lowerOnly: true });
    }
  }
}
