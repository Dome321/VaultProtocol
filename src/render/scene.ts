import { WEB } from '../edition';
import { RestPose } from './restPose';
import { shotPower, ViewRecoil } from './weapons/recoil';
import { WallHanger } from './wallHanger';
import * as THREE from 'three';
import { heistAudio } from '../audio/sound';
import { LivingEnvironmentSystem } from './ambientLife';
import {
  BloomPipeline,
  createSoftLightPoolTexture,
  getMissionAtmosphere,
  LightConeSystem,
  type MissionAtmosphere,
} from './atmosphere';
import { AlarmBeaconSystem, CombatVfxPool, type ImpactSurface } from './combatVfx';
import type { Civilian } from '../core/civilian';
import type { Guard } from '../core/guard';
import { JAMMER, type HeistEvent, type HeistSession } from '../core/heist';
import type { FocusResult } from '../core/interaction';
import type { Block, MissionDefinition } from '../core/mission';
import type { PoliceUnit } from '../core/police';
import { weaponById } from '../core/weapons';
import {
  applyBakedFloorEnvMap,
  blockVariantAndRepeat,
  configureTexture,
  createProceduralEnvironment,
  getMaterial,
  materialForBlock,
  scaleGeometryUv,
  setTextureMaxAnisotropy,
} from './materials';
import { mountAlarmButton } from '../core/alarmMount';
import type { Gadget } from './player';
import { WallCulling } from './wallCulling';
import { groundAt, setGround } from './ground';
import { LightKeeper } from './lightKeeper';
import { storeyOf } from '../core/storeys';
import { buildStairs } from './stairs';
import { buildRoofs } from './roofs';
import { createSecurityCamera, type CameraVisual } from './models/camera';
import { createCivilian, type CivilianVisual } from './models/civilian';
import {
  CIV_ARCHETYPES,
  CIV_ARCHETYPE_LABELS,
  GUARD_ARCHETYPES,
  GUARD_ARCHETYPE_LABELS,
} from './models/personVariants';
import { createCompanion, type CompanionVisual } from './models/companion';
import { createOperativeVisual, type OperativeVisual } from './models/operative';
import {
  createBackExitFrame,
  createCourtyardDecor,
  createHqGetawayVehicleVisual,
  type GetawayVanVisual,
} from './models/courtyard';
import type { VehicleId } from '../core/headquarters';
import { resolveGetawayVehicleId, resolveOperativeWeaponBuild } from './models/weaponBuildLookup';
import {
  clearAnimatedServerLeds,
  createCabinet,
  openDrawerTop,
  type OpenDrawer,
  createColumn,
  createDesk,
  createPinboard,
  createSecurityConsole,
  createServerRack,
  createTellerCounter,
  createVaultShelf,
  createWaitingBench,
  setFurniturePower,
  updateAnimatedServerLeds,
} from './models/furniture';
import {
  createCeilingPipe,
  createChairJacket,
  createDeskStorySet,
  createFloorGuideStrip,
  createMoneyCartModel,
  createPlanterBox,
  createPromoStand,
  createSecurityPantrySet,
  createTicketDisplay,
  createUtilityClutter,
  createWallSign,
  createWallWainscot,
  createWhiteboard,
} from './models/furnishings';
import {
  buildGlassFacadeMesh,
  buildOpenPerimeterMesh,
  buildOutsideWorld,
  type OutsideWorldVisual,
} from './models/outsideWorld';
import { buildMissionWallDetails, type ReservedWallZone } from './models/wallDetails';
import { CarriedBodyRig, createGuard, GUARD_STATE_COLOR, type GuardVisual } from './models/guard';
import {
  createConvoyVehicleModel,
  createGuardrailModel,
  createJammerVisual,
  createSpikeStripVisual,
  createTunnelCabinetModel,
  createTunnelDecor,
  type ConvoyVehicleVisual,
  type JammerVisual,
  type SpikeStripVisual,
  type TunnelDecorVisual,
} from './models/konvoiScene';
import { CartVisuals } from './carts';
import { DoorLeaves } from './doorLeaves';
import type { Physics } from './physics';
import { CarriedBagRig, createLootBagModel } from './models/lootBag';
import {
  createAuctionExhibitModel,
  createBiometryScannerModel,
  createBunkerCratesModel,
  createBunkerServerRowModel,
  createBypassCabinetModel,
  createColdVaultDecor,
  createContrabandCrateModel,
  createDataCoreModel,
  createDualKeyTerminalModel,
  createEmpJunctionModel,
  createGlassCaseModel,
  createHackingTerminalModel,
  createHarborCraneModel,
  createKronbergDecor,
  createRadioMastModel,
  createSektor4Decor,
  createShippingContainerModel,
  createVandenbergDecor,
  createWalletRackModel,
  type BiometryScannerVisual,
  type BypassCabinetVisual,
  type DataCoreVisual,
  type DualKeyVisual,
  type GlassCaseVisual,
  type HarborCraneVisual,
  type Sektor4DecorVisual,
} from './models/m4Scenes';
import {
  createBanknoteStandModel,
  createConveyorBeltModel,
  createGoldPalletModel,
  createMuenzamtDecor,
  createPrintingPlateModel,
  createReserveDecor,
  createReserveEscapeRouteVisual,
  createReserveGoldRackModel,
  createReserveLayerDoor,
  createRoofHatchControlModel,
  createStampPressModel,
  createThermiteBreachGlow,
  createUniformModel,
  createVentilationUnit,
  type ConveyorVisual,
  type EscapeRouteVisual,
  type StampPressVisual,
  type VentilationVisual,
} from './models/m5FinaleScenes';
import {
  createBelvedereDecor,
  createCasinoBarModel,
  createCasinoDecor,
  createCasinoTableModel,
  createChipStackTrayModel,
  createCountingTableModel,
  createDeskPhoneModel,
  createEaselForgeryModel,
  createGalleryBenchModel,
  createGalleryMainPaintingModel,
  createPedestalModel,
  createRollShutterModel,
  createSafeDepositWallModel,
  createSweeperVisual,
  createVipGuestProp,
  type MainPaintingVisual,
  type RollShutterVisual,
  type SweeperVisual,
} from './models/m5Scenes';
import { createBlockModel, hasModel } from './models/shopModels';
import { PoliceCars } from './policeCars';
import { createEntranceDoor, type EntranceDoorVisual } from './models/entranceDoor';
import { createPoliceUnit, type PoliceVisual } from './models/police';
import { createProbelaufDecor } from './models/probelaufScene';
import { SurfaceRay } from './surfaceRay';
import { buildA55MissionDecor, getA55DecorColliders } from './models/missionDecorA55';
import {
  clearAnimatedMonitors,
  createBankSignModel,
  createDeskLampModel,
  createJewelryBoxModel,
  createKeycardModel,
  createLootPileModel,
  createMonitorWallModel,
  createPaintingModel,
  createSafe,
  createValuableBondsModel,
  updateAnimatedMonitors,
  type VaultDoorVisual,
} from './models/props';
import {
  createAlarmButtonModel,
  createDrilledSafeOverlay,
  createFlashbangModel,
  createLaserVisual,
  createPowerBoxModel,
  DrillVisual,
} from './models/securityDevices';
import { FirstPersonWeapon } from './weapons/view';
import { batchStaticGroup } from './models/staticBatch';
import {
  createFpsDowngradeTracker,
  evaluateFpsDowngrade,
  getLastManualQualityChangeMs,
  getQualityPreset,
  onQualityChange,
  pixelRatio,
  setQualityLevel,
  type QualityPreset,
} from './quality';
import { OcclusionWorld, type RaycastHit } from './raycast';

/** Lampenflächen sind unbeleuchtet gezeichnet; der Faktor ersetzt das Licht der eigenen Lampe (sonst fehlt der Lichthof). */
const DIFFUSER_SELF_LIGHT = 1.7;

/**
 * 3D-Szenenrenderer für Vault Protocol (Meilenstein 2 – Review-Optimierung):
 * - Klare Lesbarkeit in der Lautphase (Sichtkegel im Gefecht aus, kurzes rotes Warnlicht statt roter Wand)
 * - Performance-Optimierung (Objekt-Pooling für Tracer/Funken/Blitz, reduziertes Lichter-/Schatten-Budget,
 *   Qualitätsstufen Niedrig/Mittel/Hoch live umschaltbar)
 * - Eindeutige 3D-Fokus-Hervorhebung am aktuell anvisierten Interaktionsziel (`frame.focus.target`)
 */

export const STATE_COLOR = GUARD_STATE_COLOR;

export interface PlayerCameraPose {
  x: number;
  y: number;
  z: number;
  forwardX: number;
  forwardZ: number;
}

export interface RenderStats {
  calls: number;
  triangles: number;
}

let activeCameraRef: THREE.Camera | null = null;
let currentFocus: FocusResult = { kind: 'none' };
let lastRenderStats: RenderStats = { calls: 0, triangles: 0 };
const _tmpForward = new THREE.Vector3();

export function getActiveCameraPose(): PlayerCameraPose | null {
  if (!activeCameraRef) return null;
  activeCameraRef.getWorldDirection(_tmpForward);
  return {
    x: activeCameraRef.position.x,
    y: activeCameraRef.position.y,
    z: activeCameraRef.position.z,
    forwardX: _tmpForward.x,
    forwardZ: _tmpForward.z,
  };
}

/** Vom HUD pro Logik-Frame aufgerufen, um das aktuelle `frame.focus`-Objekt in der 3D-Welt hervorzuheben. */
export function setFocusedTarget(focus: FocusResult): void {
  currentFocus = focus;
}

export function getRenderStats(): RenderStats {
  return lastRenderStats;
}

/** Decke der Ober- und Kellergeschosse über deren Fußboden (m). */
const UPPER_CEIL = 3.57;
/** Fach des Büroschranks, in dem die Schlüsselkarte liegen kann. */
const CARD_DRAWER: OpenDrawer = { row: 2, side: -1, pull: 0.42 };

interface PoweredZoneLight {
  /** Index in `mission.storeys`. */
  storey: number;
  powered: boolean;
  emergencyRole: boolean;
  level: number;
  light: THREE.PointLight;
  baseIntensity: number;
  panelMat: THREE.MeshStandardMaterial | null;
  diffuserIndex: number;
  baseColor: number;
  baseDiffuseColor: number;
  baseEmissiveIntensity: number;
  poolIndex: number;
  basePoolOpacity: number;
}

interface PooledSpark {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
}

interface OpeningDoorAnim {
  pivot: THREE.Group;
  targetAngle: number;
  progress: number;
  duration: number;
  slideAxis?: 'x' | 'z';
  startCoord?: number;
  slideDelta?: number;
}

const SPARK_POOL_SIZE = 16;
const FLASH_POOL_SIZE = 4;

const sparkGeoShared = new THREE.OctahedronGeometry(0.075, 0);
const sparkMatShield = new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.95, depthWrite: false });
const sparkMatHit = new THREE.MeshBasicMaterial({ color: 0xff7b54, transparent: true, opacity: 0.95, depthWrite: false });
const sparkMatWall = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95, depthWrite: false });
const flashGeoShared = new THREE.SphereGeometry(0.45, 12, 10);
const flashMatShared = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});

export class GreyboxScene {
  readonly scene = new THREE.Scene();
  readonly extractionRing: THREE.Mesh;

  private readonly occlusion: OcclusionWorld;
  private readonly blockMeshes = new Map<string, THREE.Object3D>();
  private readonly blockMeta = new Map<string, Block>();
  private readonly hanger: WallHanger;
  private readonly rest: RestPose;
  private readonly recoil = new ViewRecoil();
  /** Deckenlampen (Unterkante der Aufhängung) für `hangFromCeiling`. */
  private readonly lampSpots: { x: number; y: number; z: number }[] = [];
  private readonly openingDoors: OpeningDoorAnim[] = [];
  private readonly wallCulling: WallCulling;
  private readonly guardVisuals = new Map<string, GuardVisual>();
  private readonly usedGuardKeys = new Set<string>();
  private guardSpawnIndex = 0;
  private readonly cameraVisuals = new Map<string, CameraVisual>();
  private readonly policeVisuals = new Map<string, PoliceVisual>();
  /** Gerade Betäubte (Web-Fassung): so lange laufen noch Funken über sie. */
  private readonly stunned = new Map<string, number>();
  private policeSpawnIndex = 0;
  private readonly policeCars = new PoliceCars(this.scene);
  private readonly lightKeeper: LightKeeper;
  private readonly entranceDoors = new Map<string, EntranceDoorVisual>();
  private readonly civilianVisuals = new Map<string, CivilianVisual>();
  private readonly usedCivKeys = new Set<string>();
  private civSpawnIndex = 0;
  private companionVisual: CompanionVisual | null = null;
  private readonly operativeVisuals = new Map<number, OperativeVisual>();
  /** Ausrüstung in der Hand (setzt main.ts). */
  gadget: () => Gadget | null = () => null;
  private readonly laserVisuals = new Map<string, { setActive(active: boolean, nowMs: number): void }>();
  private readonly drillVisuals = new Map<string, DrillVisual>();
  private readonly drilledSafes = new Set<string>();
  private readonly bagMeshes = new Map<string, THREE.Group>();
  /** Physik für bewegliche Hindernisse (Transportwagen), von außen gesetzt. */
  physics: Physics | null = null;
  private cartVisuals: CartVisuals | null = null;
  /** Aufgeschwenkte Türblätter als feste Körper. */
  readonly doorLeaves = new DoorLeaves();
  private readonly markers = new Map<string, THREE.Object3D>();
  private readonly flashbangPool: THREE.Group[] = [];

  // Objekt-Pools (0 Allocations im Gefecht!)
  private readonly sparkPool: PooledSpark[] = [];
  private readonly flashPool: PooledSpark[] = [];
  private sparkCursor = 0;
  private flashCursor = 0;

  // Münzwurf-Animation (A19) & Suchtrupp-Marker (C23)
  private readonly coinMesh: THREE.Mesh;
  private readonly coinWave: THREE.Mesh;
  private readonly coinWaveMat: THREE.MeshBasicMaterial;
  private coinArc: { from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number } | null = null;
  private coinWaveLife = 0;
  private coinWaveDur = 0.6;
  private coinWaveSize = 4.5;
  private readonly lastKnownRing: THREE.Mesh;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly moonFill: THREE.DirectionalLight;
  private readonly zoneLights: PoweredZoneLight[] = [];
  private readonly visualFillLights: { light: THREE.PointLight; baseIntensity: number }[] = [];
  private poolInst: THREE.InstancedMesh | null = null;
  private diffuserInst: THREE.InstancedMesh | null = null;
  private readonly poolColorTmp = new THREE.Color();
  private readonly emergencyFixtures: THREE.MeshBasicMaterial[] = [];
  /** Ein einzelnes zentrales Not-/Alarm-Punktlicht statt 3 separater (spart 2 Lichter pro Fragment-Shader!). */
  private readonly alarmPulseLight: THREE.PointLight;
  private readonly pagerPointLight: THREE.PointLight;

  // 3D-Fokus-Indikator für `frame.focus.target`
  private readonly focusGroup = new THREE.Group();
  private readonly focusRing: THREE.Mesh;
  private readonly focusChevron: THREE.Mesh;
  private readonly focusFloorRing: THREE.Mesh;
  private readonly focusMat: THREE.MeshBasicMaterial;

  private powerBox: { group: THREE.Group; setPower(on: boolean): void } | null = null;
  private monitorWall: { group: THREE.Group; setOnline(online: boolean, powered?: boolean): void } | null = null;
  private monitorsOnline = true;
  private monitorsPowered = true;
  private lastPowerOn = true;

  private carriedRig: CarriedBagRig | null = null;
  private carriedBodyRig: CarriedBodyRig | null = null;
  private pistol: FirstPersonWeapon | null = null;
  private menuOpen = false;
  private tunnelDecor: TunnelDecorVisual | null = null;
  private backExit: ReturnType<typeof createBackExitFrame> | null = null;
  private getawayVan: GetawayVanVisual | null = null;
  private getawayBlock: Block | null = null;
  private getawayVehicleId = '';
  private vaultDoors = new Map<string, VaultDoorVisual>();
  private convoyVehicles = new Map<string, ConvoyVehicleVisual>();
  private spikeStrip: SpikeStripVisual | null = null;
  private jammerVisual: JammerVisual | null = null;
  private sweeperVisuals = new Map<string, SweeperVisual>();
  private shutters = new Map<string, RollShutterVisual>();
  private mainPainting: MainPaintingVisual | null = null;
  private pedestals = new Map<string, { hideArtifact(): void }>();
  private stampPresses: StampPressVisual[] = [];
  private conveyorBelt: ConveyorVisual | null = null;
  private ventilation: VentilationVisual | null = null;
  private escapeRouteVisuals: EscapeRouteVisual[] = [];
  // Missionen 3–6 (A8–A11)
  private glassCases = new Map<string, GlassCaseVisual>();
  private bypassCabinet: BypassCabinetVisual | null = null;
  private irBypassCabinet: BypassCabinetVisual | null = null;
  private sektor4Decor: Sektor4DecorVisual | null = null;
  private harborCrane: HarborCraneVisual | null = null;
  private placedBoxSpawned = false;
  private containerCounter = 0;
  private bioScanner: BiometryScannerVisual | null = null;
  private dualKeyVisuals = new Map<string, DualKeyVisual>();
  private dataCoreVisual: DataCoreVisual | null = null;
  private forgerySwapped = false;
  private lockdownActive = false;
  private torchSparkTimer = 0;
  private interactPulseTimer = 0;
  private readonly openingVaults = new Set<VaultDoorVisual>();

  private rendererRef: THREE.WebGLRenderer | null = null;
  private quality: QualityPreset = getQualityPreset();
  private readonly atmosphere: MissionAtmosphere;
  private readonly lightCones = new LightConeSystem();
  private readonly livingEnv = new LivingEnvironmentSystem();
  private readonly alarmBeacons: AlarmBeaconSystem;
  private readonly combatVfx = new CombatVfxPool();
  private readonly surfaceRay = new SurfaceRay();
  private exitFaceMat: THREE.MeshStandardMaterial | null = null;
  private outsideWorld: OutsideWorldVisual | null = null;
  private readonly staticStageGroup = new THREE.Group();
  private readonly fpsDowngradeTracker = createFpsDowngradeTracker();
  private flickerZoneIdx = -1;
  private flickerNextAt = 9;
  private flickerBurst = 0;
  private bloomPipeline: BloomPipeline | null = null;

  private boundSession: HeistSession | null = null;
  private lastCamX = 0;
  private lastCamZ = 0;
  private lastCamInit = false;
  private lastSyncMs = performance.now();

  constructor(private readonly mission: MissionDefinition) {
    clearAnimatedServerLeds();
    clearAnimatedMonitors();
    this.occlusion = new OcclusionWorld(mission.blocks);
    setGround(mission);
    this.lightKeeper = new LightKeeper(this.scene, mission.storeys);
    this.wallCulling = new WallCulling(mission.blocks, mission.storeys);
    const isLindenhof = mission.id === 'm01-lindenhof';
    const isKonvoi = mission.id === 'm02-konvoi';
    const isKronberg = mission.id === 'm03-kronberg';
    const isSektor4 = mission.id === 'm04-sektor4';
    const isVandenberg = mission.id === 'm05-vandenberg';
    const isColdVault = mission.id === 'm06-coldvault';
    const isMirage = mission.id === 'm07-mirage';
    const isBelvedere = mission.id === 'm08-belvedere';
    const isMuenzamt = mission.id === 'm09-muenzamt';
    const isReserve = mission.id === 'm10-reserve';
    const isProbelauf = mission.id === 'm00-probelauf';

    const atmo = getMissionAtmosphere(mission.id);
    this.atmosphere = atmo;
    this.lightCones.setFogDensity(atmo.fogDensity);

    this.scene.background = new THREE.Color(atmo.bgColor);
    this.scene.fog = new THREE.FogExp2(atmo.fogColor, atmo.fogDensity);

    this.hemiLight = new THREE.HemisphereLight(
      atmo.hemiSky,
      atmo.hemiGround,
      atmo.hemiBase + mission.ambientLight * 0.45,
    );
    this.scene.add(this.hemiLight);

    this.moonFill = new THREE.DirectionalLight(atmo.moonColor, atmo.moonIntensity);
    this.moonFill.position.set(-14, 24, -14);
    this.moonFill.shadow.camera.left = -36;
    this.moonFill.shadow.camera.right = 36;
    this.moonFill.shadow.camera.top = 36;
    this.moonFill.shadow.camera.bottom = -36;
    this.moonFill.shadow.camera.near = 2;
    this.moonFill.shadow.camera.far = 75;
    this.moonFill.shadow.bias = -0.0015;
    this.scene.add(this.moonFill);
    this.scene.add(this.lightCones.group);
    this.scene.add(this.livingEnv.group);
    this.scene.add(this.staticStageGroup);
    this.outsideWorld = buildOutsideWorld(mission);
    this.scene.add(this.outsideWorld.group);

    if (isLindenhof) {
      this.buildRoomSurfaces();
    } else if (isKonvoi) {
      this.tunnelDecor = createTunnelDecor(this.lightCones);
      this.scene.add(this.tunnelDecor.group);
    } else if (isKronberg) {
      this.staticStageGroup.add(createKronbergDecor());
    } else if (isSektor4) {
      this.sektor4Decor = createSektor4Decor();
      this.scene.add(this.sektor4Decor.group);
    } else if (isVandenberg) {
      this.staticStageGroup.add(createVandenbergDecor());
    } else if (isColdVault) {
      this.staticStageGroup.add(createColdVaultDecor());
    } else if (isMirage) {
      this.staticStageGroup.add(createCasinoDecor());
    } else if (isBelvedere) {
      this.staticStageGroup.add(createBelvedereDecor());
    } else if (isMuenzamt) {
      this.staticStageGroup.add(createMuenzamtDecor());
    } else if (isReserve) {
      this.staticStageGroup.add(createReserveDecor());
    } else if (isProbelauf) {
      this.staticStageGroup.add(createProbelaufDecor());
    }
    this.rest = new RestPose(mission, getA55DecorColliders(mission.id));
    this.hanger = new WallHanger(mission, getA55DecorColliders(mission.id));
    let blockIndex = 0;
    for (const b of mission.blocks) this.addBlock(b, blockIndex++);
    this.staticStageGroup.add(buildRoofs(mission));
    if (mission.stairs?.length) this.staticStageGroup.add(buildStairs(mission.stairs));
    if (isLindenhof) {
      this.buildSecurityRoomDecor();
      this.buildBankValuables();
      const lobbySign = createBankSignModel(mission.name.toUpperCase());
      lobbySign.position.set(-9, 2.24, 1.84);
      lobbySign.rotation.y = Math.PI; // zeigt Richtung Schalterhalle (-Z)
      this.staticStageGroup.add(lobbySign);
    }
    if (!isKonvoi) {
      this.buildLightZones();
    }
    this.buildMissionFloorOverlays();
    this.buildFloorWearDecals();
    this.lightCones.finalizeDust();
    this.buildLivingEnvironment();
    this.livingEnv.finalizeSteam();
    this.buildMissionFurnishings();
    if (isLindenhof) {
      this.buildEmergencyFixtures();
    }
    this.buildInteractableVisuals();

    for (const pos of mission.alarmButtons ?? []) {
      this.scene.add(createAlarmButtonModel(mountAlarmButton(pos, mission.blocks)));
    }

    const ex = mission.extraction;
    this.extractionRing = new THREE.Mesh(
      new THREE.RingGeometry(ex.radius - 0.18, ex.radius, 48),
      new THREE.MeshBasicMaterial({
        color: 0x3ecf6e,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    this.extractionRing.rotation.x = -Math.PI / 2;
    this.extractionRing.position.set(ex.pos.x, 0.026, ex.pos.z);
    this.extractionRing.renderOrder = 2;
    this.scene.add(this.extractionRing);

    if (isLindenhof) {
      this.backExit = createBackExitFrame();
      this.scene.add(this.backExit.group);
      this.staticStageGroup.add(createCourtyardDecor(ex.pos));
    }
    for (const route of mission.escapeRoutes ?? []) {
      const rv = createReserveEscapeRouteVisual(route.id, route.pos, route.radius);
      this.scene.add(rv.group);
      this.escapeRouteVisuals.push(rv);
    }

    // Schatten im statischen Block nur auf tragenden Wänden / großen Säulen behalten (spart ~12 Shadow-Calls)
    this.staticStageGroup.traverse((o) => {
      if (o instanceof THREE.Mesh && o.castShadow && !o.userData?.keepShadow) {
        o.castShadow = false;
      }
    });
    this.clearChairs();
    // Statische Raum-, Deko- und Möbel-Meshes pro Material zusammenfassen (A52 Draw-Call-Reduktion)
    batchStaticGroup(this.staticStageGroup, {
      materialPool: new Map(),
      includeInstanced: true,
      mergeVertexColors: true,
      unifyFlatShading: true,
      maxSubtleEmissive: 0.15, // Decken (0,2) behalten ihr Eigenleuchten, sonst werden sie schwarz
    });

    this.surfaceRay.prepare(this.scene);

    // Ein einziges zentrales Alarm-/Notlicht über dem Hauptinnenraum (spart 2 PointLights im Shader!)
    this.alarmPulseLight = new THREE.PointLight(0xff2a20, 0, 36, 1.25);
    if (isSektor4) this.alarmPulseLight.position.set(20, 2.75, -18);
    else if (isLindenhof) this.alarmPulseLight.position.set(-4, 2.75, -3);
    else if (isColdVault) this.alarmPulseLight.position.set(-10, 3.0, -4);
    else this.alarmPulseLight.position.set(0, 2.85, 0);
    this.scene.add(this.alarmPulseLight);
    this.alarmBeacons = new AlarmBeaconSystem(mission);
    this.scene.add(this.alarmBeacons.group);
    this.hangFromCeiling();
    this.scene.add(this.combatVfx.group);
    setFurniturePower(true);

    this.pagerPointLight = new THREE.PointLight(0xff9f1c, 0, 5.5, 2);
    this.scene.add(this.pagerPointLight);

    // ── Objekt-Pools vorallokieren ──────────────────────────────────────────
    this.initVfxPools();

    // ── Münzwurf (A19) & Suchtrupp „zuletzt gesehen“-Marker (C23) ──────────
    this.coinMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.014, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.2, metalness: 0.92, emissive: 0x5c4200, emissiveIntensity: 0.45 }),
    );
    this.coinMesh.visible = false;
    this.coinWaveMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.coinWave = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.48, 28), this.coinWaveMat);
    this.coinWave.rotation.x = -Math.PI / 2;
    this.coinWave.visible = false;
    this.lastKnownRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.56, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    this.lastKnownRing.rotation.x = -Math.PI / 2;
    this.lastKnownRing.visible = false;
    this.scene.add(this.coinMesh, this.coinWave, this.lastKnownRing);

    // ── 3D-Fokus-Indikator (Umriss-Ring + schwebender Zielpfeil am Objekt) ──
    this.focusMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    this.focusRing = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.135, 24), this.focusMat);
    this.focusRing.renderOrder = 16;

    this.focusChevron = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.13, 4), this.focusMat);
    this.focusChevron.rotation.x = Math.PI; // zeigt nach unten auf das Objekt!
    this.focusChevron.renderOrder = 16;

    this.focusFloorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.35, 28),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    );
    this.focusFloorRing.rotation.x = -Math.PI / 2;
    this.focusFloorRing.renderOrder = 15;

    this.focusGroup.add(this.focusRing, this.focusChevron);
    this.focusGroup.visible = false;
    this.focusFloorRing.visible = false;
    this.scene.add(this.focusGroup, this.focusFloorRing);

    // ── Offizieller Three.js onBeforeRender-Hook: Qualitätsstufe + Draw-Call-Profiling ─
    // Ein winziges transparentes Dreieck (material.visible = true!), damit Three.js onBeforeRender garantiert aufruft.
    const hookGeo = new THREE.BufferGeometry();
    hookGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, -10, 0, 0, -10, 0, 0, -10, 0], 3));
    const hookMesh = new THREE.Mesh(
      hookGeo,
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    );
    hookMesh.frustumCulled = false;
    hookMesh.renderOrder = 999; // läuft ganz am Ende des Frames → misst echte Draw-Calls dieses Frames!
    hookMesh.onBeforeRender = (renderer, _scene, camera) => {
      this.attach(renderer, activeCameraRef ?? camera);
      lastRenderStats = {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      };
    };
    this.scene.add(hookMesh);

    this.applyQuality(this.quality);
    onQualityChange((preset) => {
      this.quality = preset;
      this.applyQuality(preset);
    });

    if (typeof window !== 'undefined' && window.location.search.includes('lineup=a54')) {
      this.buildA54LineupShowcase();
    }
  }

  private initVfxPools(): void {
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(sparkGeoShared, sparkMatWall);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sparkPool.push({ mesh, life: 0, maxLife: 0.24, vx: 0, vy: 0, vz: 0 });
    }
    for (let i = 0; i < FLASH_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(flashGeoShared, flashMatShared);
      mesh.visible = false;
      this.scene.add(mesh);
      this.flashPool.push({ mesh, life: 0, maxLife: 0.25, vx: 0, vy: 0, vz: 0 });
    }
  }

  /** Hinter dem Menü steht nur der Ort des Überfalls, nicht die Waffe in der Hand. */
  setMenuOpen(open: boolean): void {
    this.menuOpen = open;
  }

  /** Kamera des Spielers: Staub direkt vor der Linse wäre bildfüllend. */
  private viewer: THREE.Camera | null = null;

  private attach(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    this.viewer = camera;
    if (this.rendererRef) return;
    this.rendererRef = renderer;
    setTextureMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = this.atmosphere.exposure;
    this.scene.environment = createProceduralEnvironment(renderer);
    this.scene.environmentIntensity = this.atmosphere.envIntensity;
    this.bloomPipeline = new BloomPipeline(renderer, this.scene, camera, this.quality);
    this.applyQuality(this.quality);
  }

  /**
   * Lädt alles vor, was im Einsatz auftauchen kann: Shader werden nebenläufig gebaut, Beamte und Streifenwagen
   * einmal gezeichnet. Danach ruckelt weder der Alarm noch der erste Schuss.
   */
  async prepare(renderer: THREE.WebGLRenderer, camera: THREE.Camera, session: HeistSession, progress: (part: number) => void): Promise<void> {
    this.attach(renderer, camera);
    this.syncGuards(session.guards, camera);
    this.syncSession(session, camera);
    this.policeCars.preload(session);
    const extras = new THREE.Group();
    const stage = new THREE.Scene();
    for (const [i, role] of (['patrol', 'swat'] as const).entries()) {
      createPoliceUnit({ id: `vorschau${i}`, role, pos: { x: 0, y: -40, z: 0 }, facing: { x: 0, z: 1 }, state: 'advance', health: 100, path: [], pathIdx: 0, pathAge: 0, fireCooldown: 0 } as unknown as PoliceUnit, stage, { missionId: this.mission.id, index: i });
    }
    extras.add(...stage.children);
    this.scene.add(extras);
    this.lightKeeper.update(camera.position, 1);
    progress(0.1);
    // Dasselbe Ziel wie später im Bild (HDR-Puffer), sonst entstehen andere Shader-Varianten
    const target = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType });
    const compile = async () => {
      renderer.setRenderTarget(target);
      const done = renderer.compileAsync(this.scene, camera);
      renderer.setRenderTarget(null);
      await done;
    };
    await compile();
    progress(0.7);
    this.bakeFloorEnvironment(renderer);
    await compile();
    progress(0.85);
    // Ein Bild mit wirklich allem: lädt Texturen und Netze hoch und baut die Schatten-Shader
    const hidden: THREE.Object3D[] = [];
    const culled: THREE.Object3D[] = [];
    this.scene.traverse((o) => {
      if (o instanceof THREE.PointLight || o instanceof THREE.SpotLight) return;
      if (!o.visible) hidden.push(o), (o.visible = true);
      if (o.frustumCulled) culled.push(o), (o.frustumCulled = false);
    });
    renderer.setRenderTarget(target);
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(null);
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    this.scene.remove(extras);
    target.dispose();
    renderer.render(this.scene, camera);
    progress(1);
  }

  /** Wendet Qualitätsstufe Niedrig/Mittel/Hoch live auf Renderer, Schatten & Licht-Budget an. */
  private applyQuality(preset: QualityPreset): void {
    if (this.rendererRef) {
      this.rendererRef.setPixelRatio(pixelRatio(preset));
      // Schatten nur einfrieren und ausblenden: ganz abschalten hieße, alle Shader neu zu bauen
      this.rendererRef.shadowMap.autoUpdate = preset.shadowsEnabled;
      this.rendererRef.shadowMap.needsUpdate = true;
    }

    // Schatten nur für das Haupt-Richtungslicht (1 Shadow-Pass statt 6 Cube-Map-Pässe pro PointLight!)
    this.moonFill.castShadow = true;
    this.moonFill.shadow.intensity = preset.shadowsEnabled ? 1 : 0;
    if (preset.shadowsEnabled && this.moonFill.shadow.mapSize.x !== preset.shadowMapSize) {
      this.moonFill.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      this.moonFill.shadow.map?.dispose();
      this.moonFill.shadow.map = null;
    }

    // Zonenlichter nach Priorität (hellste zuerst) aktivieren; PointLights werfen keine teuren Cube-Schatten mehr
    const sorted = [...this.zoneLights].sort((a, b) => b.level - a.level);
    let activeCount = 0;
    for (const z of sorted) {
      const allowLight = activeCount < preset.maxZoneLights && z.level >= 0.2;
      activeCount++;
      z.light.visible = allowLight;
      z.light.castShadow = false;
    }

    this.lightCones.applyQuality(preset);
    this.bloomPipeline?.applyQuality(preset);
    this.outsideWorld?.setLowDetail?.(preset.level === 'low' || preset.level === 'minimal');
  }

  /** Handgriffe an der eigenen Waffe, für den Ton. */
  onFoley: ((kind: 'aimIn' | 'aimOut' | 'inspect', id: string) => void) | null = null;

  /** Blick nach dem Schuss: nur für dieses Bild, die Spielersteuerung setzt die Kamera danach neu. */
  /** Kamerabewegung beim Schießen (Einstellung). */
  recoilScale = 1;

  applyRecoil(camera: THREE.Camera, dt: number): void {
    this.recoil.update(dt);
    this.recoil.apply(camera, this.recoilScale);
  }

  inspectWeapon(): void {
    this.pistol?.triggerInspect();
  }

  bindSession(session: HeistSession, camera: THREE.Camera): void {
    this.boundSession = session;
    activeCameraRef = camera;
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.near = 0.05;
      camera.far = 280;
      camera.updateProjectionMatrix();
    }
    if (this.getawayBlock) {
      const vid = resolveGetawayVehicleId(session.operatives.length > 1);
      if (vid !== this.getawayVehicleId) {
        if (this.getawayVan) this.scene.remove(this.getawayVan.group);
        this.mountGetawayVehicle(this.getawayBlock, vid);
      }
    }
    if (!this.carriedRig) {
      this.carriedRig = new CarriedBagRig(camera);
      this.carriedBodyRig = new CarriedBodyRig(camera);
      this.pistol = new FirstPersonWeapon(camera as THREE.PerspectiveCamera);
      this.pistol.onFoley = (k, id) => this.onFoley?.(k, id);
      this.pistol.setBuild(resolveOperativeWeaponBuild(session, session.viewIndex));
      this.scene.add(camera);
    }
    for (const c of session.cameras) {
      if (!this.cameraVisuals.has(c.id)) {
        this.cameraVisuals.set(c.id, createSecurityCamera(c, this.scene));
      }
    }
    for (const l of session.lasers) {
      if (!this.laserVisuals.has(l.id)) {
        this.laserVisuals.set(l.id, createLaserVisual(l, this.scene));
      }
    }
  }

  /** Verarbeitet Kampf-VFX komplett über vorallokierte Objekt-Pools (0 GC-Allocations im Gefecht!). */
  onEvents(events: readonly HeistEvent[]): void {
    const firedMuzzleAndCasing = new Set<string>();
    const muzzleWorldTmp = new THREE.Vector3();
    for (const e of events) {
      if (e.type === 'shot') {
        const isPlayer = e.by === 'player';
        const viewIdx = this.boundSession?.viewIndex ?? 0;
        const isLocal = isPlayer && (e.operative === undefined || e.operative === viewIdx);
        const shooterKey = `${e.by}:${e.operative ?? 'solo'}`;
        const firstInStep = !firedMuzzleAndCasing.has(shooterKey);
        if (firstInStep) {
          firedMuzzleAndCasing.add(shooterKey);
          if (isLocal) {
            this.pistol?.triggerShot();
            if (this.pistol) this.recoil.shoot(this.pistol.current, !!this.boundSession?.player.aiming);
          } else if (isPlayer && e.operative !== undefined) {
            this.operativeVisuals.get(e.operative)?.triggerMuzzleFlash();
          } else if (this.guardVisuals.has(e.by)) {
            this.guardVisuals.get(e.by)?.triggerMuzzleFlash();
          } else {
            this.policeVisuals.get(e.by)?.triggerMuzzleFlash();
          }
        }

        const dx = e.to.x - e.from.x;
        const dy = e.to.y - e.from.y;
        const dz = e.to.z - e.from.z;
        const dist = Math.max(0.05, Math.hypot(dx, dy, dz));
        const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
        const hLen = Math.max(0.001, Math.hypot(dx, dz));
        const rightX = -dz / hLen;
        const rightZ = dx / hLen;

        const weaponCls = isLocal ? this.pistol?.weapon.cls : e.weapon ? weaponById(e.weapon)?.cls : undefined;
        const build =
          isPlayer && this.boundSession
            ? resolveOperativeWeaponBuild(this.boundSession, isLocal ? viewIdx : (e.operative ?? viewIdx))
            : null;
        const suppressed = Boolean(
          build?.attachments.muzzle === 'suppressor' ||
            e.mutation === 'silent' ||
            (isLocal && this.boundSession?.player.weapon.mutation?.kind === 'silent'),
        );
        const muzzlePos =
          isLocal && this.pistol
            ? (() => {
                const w = this.pistol!.getWorldMuzzlePos(muzzleWorldTmp);
                return { x: w.x, y: w.y, z: w.z };
              })()
            : {
                x: e.from.x + dir.x * 0.45,
                y: e.from.y - (isPlayer ? 0.12 : 0.08),
                z: e.from.z + dir.z * 0.45,
              };
        const isNovaLaser = e.weapon === 'falke' && e.mutation === 'explosive';

        this.combatVfx.recordShotVisual({
          shooterKey,
          muzzlePos,
          from: e.from,
          to: e.to,
          dir,
          weaponClass: weaponCls,
          suppressed,
          firstInStep,
          spawnTracer: !isNovaLaser,
          withSmokeAndSparks: this.quality.enableSparks,
          isLocal,
          power: shotPower(e.weapon ?? 'k9'),
        });

        // Pro Abzug nur EINE Hülse (Flinte = 8, Prisma = 5 Events im selben Schritt!)
        if (firstInStep) {
          // Eigene Hülse kommt aus dem Auswurffenster; Revolver werfen keine aus
          // Durchs Fernrohr würde die eigene Hülse riesig durchs Bild fliegen
          const magnified = isLocal && this.boundSession?.player.aiming && (this.boundSession.player.weapon.zoom ?? 1) >= 2;
          if (weaponCls !== 'revolver' && !magnified) {
            const w = isLocal ? this.pistol?.getWorldEjectPos(muzzleWorldTmp) : null;
            this.combatVfx.spawnCasing(
              w
                ? { x: w.x, y: w.y, z: w.z }
                : {
                    x: e.from.x + dir.x * 0.5 + rightX * 0.16,
                    y: e.from.y - (isPlayer ? 0.14 : 0.08),
                    z: e.from.z + dir.z * 0.5 + rightZ * 0.16,
                  },
              rightX,
              rightZ,
            );
          }
        }

        // Laserstrahl für Falke-Mutation (`Nova`); normale Leuchtspur & Luftflimmern übernimmt `recordShotVisual`
        if (isNovaLaser) {
          const laserStart =
            isLocal && this.pistol && !this.boundSession?.player.aiming
              ? (() => {
                  const w = this.pistol!.getWorldMuzzlePos(muzzleWorldTmp);
                  return { x: w.x, y: w.y, z: w.z };
                })()
              : { x: e.from.x, y: e.from.y - (isPlayer ? 0.1 : 0.05), z: e.from.z };
          this.combatVfx.spawnLaserBeam(laserStart, e.to);
        }

        // Treffer-Zucken (8° Oberkörper-Kippen) + Einschuss-Decal + Material-Partikel
        if (e.hit === 'guard' && e.targetId) {
          this.guardVisuals.get(e.targetId)?.triggerHitFlinch();
        } else if (e.hit === 'police' && e.targetId) {
          this.policeVisuals.get(e.targetId)?.triggerHitFlinch(dir, e.head ? 1.6 : 1);
        } else if (e.hit === 'civilian' && e.targetId) {
          this.civilianVisuals.get(e.targetId)?.triggerHitFlinch();
        } else if (e.hit === 'shield') {
          this.policeVisuals.get(e.targetId ?? '')?.triggerHitFlinch(dir, 0.45);
          this.combatVfx.spawnImpact(e.to, { x: -dir.x, y: 0.2, z: -dir.z }, 'metal', this.quality.enableSparks, false);
        } else if (e.hit === null) {
          // Vorbeigeschossen: der Einschlag sitzt an der Wand dahinter, nicht in der Luft neben dem Spieler
          const hit = this.occlusion.castRayHit(e.from, dir, isPlayer ? dist + 0.25 : 60);
          // Was man wirklich sieht: auch Möbel, Decken, Obergeschosse, Türen und Autos bekommen ihr Loch
          const seen = hit?.look === 'glass' ? null : this.surfaceRay.cast(this.scene, this.softThings(), e.from, dir, 70);
          if (seen) {
            const gap = seen.point.distanceTo(this.viewer?.position ?? muzzleWorldTmp.set(0, -99, 0));
            const surface = hit && Math.abs(hit.dist - seen.dist) < 0.12 ? this.resolveImpactSurface(hit, seen.point) : seen.metal ? 'metal' : seen.point.y < 0.15 ? this.resolveImpactSurface(null, seen.point) : hit ? 'wood' : 'concrete';
            this.combatVfx.spawnImpact(seen.point, seen.normal, surface, this.quality.enableSparks && gap > 1.4, true, this.rideOn(seen.mesh));
          }
          const at = hit && !isPlayer ? { x: e.from.x + dir.x * hit.dist, y: e.from.y + dir.y * hit.dist, z: e.from.z + dir.z * hit.dist } : e.to;
          const eye = this.viewer?.position;
          const near = !!eye && Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) < 1.4;
          if (seen) {
            // schon erledigt
          } else if (hit ? hit.look === 'open' : at.y > 0.15) {
            // Kugel fliegt ins Freie: kein Einschuss-Decal, kein Staub (A53)
          } else if (hit?.look === 'glass') {
            // Panzerglas hält, bekommt aber einen deutlichen Sprung
            this.combatVfx.spawnImpact(at, hit.normal, 'glass', this.quality.enableSparks && !near, true, null, 2.6);
            heistAudio.playGlassHit(eye ? Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) : 0);
          } else if (hit !== null || at.y <= 0.15) {
            const surface = this.resolveImpactSurface(hit, at);
            this.combatVfx.spawnImpact(
              at,
              hit?.normal ?? { x: 0, y: 1, z: 0 },
              surface,
              this.quality.enableSparks && !near,
            );
          }
        }

        // Gepoolte Trefferfunken bei Körpertreffern (auf Qualitätsstufe Niedrig übersprungen)
        if (this.quality.enableSparks && e.hit && e.hit !== 'shield') {
          this.combatVfx.spawnHitSparks(e.to, { x: -dir.x, y: 0.35, z: -dir.z });
        }
      } else if (e.type === 'melee') {
        const local = e.operative === (this.boundSession?.viewIndex ?? 0);
        if (local) this.pistol?.triggerSwing();
        else this.operativeVisuals.get(e.operative)?.triggerSwing();
        if (e.targetId && e.hit !== 'shield') {
          (this.guardVisuals.get(e.targetId) ?? this.policeVisuals.get(e.targetId) ?? this.civilianVisuals.get(e.targetId))?.triggerHitFlinch();
        }
      } else if (WEB && (e.type === 'guardKilled' || e.type === 'unitDown')) {
        this.stunned.set(e.id, 1.8);
      } else if (e.type === 'explosion') {
        this.combatVfx.spawnExplosion(e.at, e.radius, this.quality.enableSparks);
      } else if (e.type === 'chainArc') {
        this.combatVfx.spawnChainArc(e.from, e.to, this.quality.enableSparks);
      } else if (e.type === 'weaponSwitched') {
        if (e.operative === (this.boundSession?.viewIndex ?? 0)) {
          this.pistol?.triggerSwitch();
        }
      } else if (e.type === 'crewHit') {
        this.companionVisual?.triggerHitFlinch();
      } else if (e.type === 'flashbang' || e.type === 'empDetonated') {
        const fl = this.flashPool[this.flashCursor];
        this.flashCursor = (this.flashCursor + 1) % FLASH_POOL_SIZE;
        fl.mesh.position.set(e.pos.x, Math.max(0.35, e.pos.y), e.pos.z);
        fl.mesh.scale.setScalar(e.type === 'empDetonated' ? 2.4 : 1);
        fl.mesh.visible = true;
        fl.life = 0.28;
        fl.maxLife = 0.28;
      } else if (e.type === 'lockdown') {
        this.lockdownActive = true;
      } else if (e.type === 'forgerySwapped') {
        this.forgerySwapped = true;
      } else if (e.type === 'camerasJammed' && e.cameras.length) {
        // Störwelle über den Boden, so weit wie der Störsender reicht
        this.coinWave.position.set(e.at.x, groundAt(e.at) + 0.04, e.at.z);
        this.coinWave.visible = true;
        this.coinWaveLife = this.coinWaveDur = 0.9;
        this.coinWaveSize = JAMMER.radius / 0.48;
        this.coinWaveMat.color.setHex(0x38bdf8);
      } else if (e.type === 'itemThrown') {
        const from = activeCameraRef
          ? activeCameraRef.position.clone().add(new THREE.Vector3(0, -0.15, 0))
          : new THREE.Vector3(e.at.x, 1.4, e.at.z);
        this.coinArc = { from, to: new THREE.Vector3(e.at.x, 0.04, e.at.z), t: 0, dur: 0.36 };
        this.coinMesh.visible = true;
      } else if (e.type === 'glassCut') {
        this.interactPulseTimer = 0.42;
        this.glassCases.get(e.id)?.setState('cut');
      } else if (e.type === 'glassBroken') {
        const gc = this.glassCases.get(e.id);
        gc?.setState('broken');
        if (gc && this.quality.enableSparks) {
          this.combatVfx.spawnImpact(
            { x: gc.group.position.x, y: 1.15, z: gc.group.position.z },
            { x: 0, y: 1, z: 0 },
            'glass',
            true,
            false,
          );
        }
      } else if (e.type === 'bagDamaged') {
        const bag = this.boundSession?.bags.find((b) => b.id === e.bagId);
        if (bag && this.quality.enableSparks) {
          for (let i = 0; i < 4; i++) {
            const sp = this.sparkPool[this.sparkCursor];
            this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL_SIZE;
            sp.mesh.material = sparkMatShield;
            sp.mesh.position.set(bag.pos.x + (Math.random() - 0.5) * 0.4, 0.25 + Math.random() * 0.3, bag.pos.z + (Math.random() - 0.5) * 0.4);
            sp.mesh.scale.setScalar(1.3);
            sp.vx = (Math.random() - 0.5) * 3.0;
            sp.vy = 1.2 + Math.random() * 1.8;
            sp.vz = (Math.random() - 0.5) * 3.0;
            sp.mesh.visible = true;
            sp.life = 0.28;
            sp.maxLife = 0.28;
          }
        }
      } else if (
        e.type === 'opened' ||
        e.type === 'bagPickup' ||
        e.type === 'bodyPickup' ||
        e.type === 'pagerAnswered' ||
        e.type === 'lockpickPin' ||
        e.type === 'lockpickDone' ||
        e.type === 'camerasDisabled' ||
        e.type === 'powerCut' ||
        e.type === 'itemTaken' ||
        e.type === 'itemCloned' ||
        e.type === 'drillStarted' ||
        e.type === 'drillFixed'
      ) {
        this.interactPulseTimer = 0.42;
      }
    }
  }

  private buildRoomSurfaces(): void {
    const addFloorOverlay = (
      x1: number,
      x2: number,
      z1: number,
      z2: number,
      variant: 'floor-carpet' | 'floor-concrete' | 'floor-security',
      rx: number,
      rz: number,
    ) => {
      const w = x2 - x1;
      const d = z2 - z1;
      const geo = new THREE.PlaneGeometry(w, d);
      scaleGeometryUv(geo, rx, rz);
      const mesh = new THREE.Mesh(geo, getMaterial(variant, 1, 1));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set((x1 + x2) / 2, 0.008, (z1 + z2) / 2);
      mesh.receiveShadow = true;
      this.staticStageGroup.add(mesh);
    };

    addFloorOverlay(5.16, 14.84, -11.84, 1.84, 'floor-carpet', 5, 7);
    addFloorOverlay(-5.84, 5.84, 2.2, 11.84, 'floor-concrete', 1.5, 1.2);
    addFloorOverlay(6.16, 14.84, 2.2, 11.84, 'floor-security', 3.5, 4);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(30.4, 24.4), getMaterial('ceiling', 12, 10));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 3.015, 0);
    this.staticStageGroup.add(ceiling);

    // Raster-Unterzüge unter der M1-Decke (InstancedMesh = 1 Draw-Call)
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x262f3b, roughness: 0.78, metalness: 0.16, flatShading: true });
    const beams: { x: number; z: number; sx: number; sz: number }[] = [];
    for (let z = -9; z <= 9; z += 6) beams.push({ x: 0, z, sx: 29.8, sz: 0.12 });
    for (let x = -12; x <= 12; x += 6) beams.push({ x, z: 0, sx: 0.12, sz: 23.8 });
    const beamInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 1), beamMat, beams.length);
    const bDummy = new THREE.Object3D();
    beams.forEach((b, i) => {
      bDummy.position.set(b.x, 2.975, b.z);
      bDummy.scale.set(b.sx, 1, b.sz);
      bDummy.updateMatrix();
      beamInst.setMatrixAt(i, bDummy.matrix);
    });
    beamInst.instanceMatrix.needsUpdate = true;
    this.scene.add(beamInst);
  }

  /**
   * A48 – Raumtyp-spezifische Bodenbeläge (Fliesen, Teppich, Riffelblech) und Schmutz-/Laufspur-Decals:
   * alle Overlays ≥ 4 mm über Grund bzw. polygonOffset -2, Null-Z-Fighting.
   */
  private buildMissionFloorOverlays(): void {
    const mid = this.mission.id;
    const addOverlay = (
      x1: number,
      x2: number,
      z1: number,
      z2: number,
      variant: 'floor-tiles' | 'floor-security' | 'floor-carpet' | 'floor-checker',
      tileMeters: number,
    ) => {
      const w = x2 - x1;
      const d = z2 - z1;
      const geo = new THREE.PlaneGeometry(w, d);
      scaleGeometryUv(geo, Math.max(1, w / tileMeters), Math.max(1, d / tileMeters));
      const mesh = new THREE.Mesh(geo, getMaterial(variant, 1, 1));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set((x1 + x2) / 2, 0.008, (z1 + z2) / 2);
      mesh.receiveShadow = true;
      this.staticStageGroup.add(mesh);
    };

    if (mid === 'm03-kronberg') {
      addOverlay(5.2, 14.8, -11.8, 11.8, 'floor-tiles', 2.4);
      addOverlay(-14.8, -6.2, 2.2, 11.8, 'floor-checker', 1.6);
    } else if (mid === 'm05-vandenberg') {
      addOverlay(-17.8, -8.2, -13.8, 13.8, 'floor-carpet', 2.0);
      addOverlay(8.2, 17.8, -13.8, 13.8, 'floor-tiles', 2.4);
      addOverlay(-7.8, 7.8, 8.2, 13.8, 'floor-checker', 1.6);
    } else if (mid === 'm06-coldvault') {
      addOverlay(-6.8, 6.8, 4.2, 15.8, 'floor-checker', 1.6);
    } else if (mid === 'm07-mirage') {
      addOverlay(-19.8, -12.2, -13.8, -8.2, 'floor-security', 2.4);
      addOverlay(8.18, 11.82, -13.8, 13.8, 'floor-tiles', 2.4);
      addOverlay(12.18, 19.82, -7.8, 3.8, 'floor-carpet', 2.0);
      addOverlay(12.18, 19.82, -13.8, -8.2, 'floor-security', 2.4);
      addOverlay(12.18, 19.82, 4.2, 13.8, 'floor-checker', 1.6);
    } else if (mid === 'm08-belvedere') {
      addOverlay(8.2, 17.8, -11.8, -0.2, 'floor-tiles', 2.4);
    } else if (mid === 'm09-muenzamt') {
      addOverlay(10.2, 19.8, -13.8, -6.2, 'floor-security', 2.4);
      addOverlay(8.2, 19.8, -5.8, 5.8, 'floor-checker', 1.6);
    } else if (mid === 'm10-reserve') {
      addOverlay(-23.8, -8.2, 0.2, 15.8, 'floor-carpet', 2.0);
      addOverlay(-7.8, 9.8, -15.8, 15.8, 'floor-tiles', 2.4);
      addOverlay(10.2, 23.8, -15.8, -6.2, 'floor-security', 2.4);
      addOverlay(10.2, 23.8, -5.8, 5.8, 'floor-checker', 1.6);
    }
  }

  private buildFloorWearDecals(): void {
    const mid = this.mission.id;
    const isOuterOrTunnel = mid === 'm02-konvoi' || mid === 'm04-sektor4';
    const grimeY = isOuterOrTunnel ? 0.024 : 0.015;
    const wearY = isOuterOrTunnel ? 0.026 : 0.016;

    // 1) Wandkanten-Schmutzstreifen
    const gCanvas = document.createElement('canvas');
    gCanvas.width = 64;
    gCanvas.height = 64;
    const gctx = gCanvas.getContext('2d')!;
    const gGrad = gctx.createLinearGradient(0, 0, 0, 64);
    gGrad.addColorStop(0.0, 'rgba(10,14,20,0.0)');
    gGrad.addColorStop(0.5, 'rgba(10,14,20,0.34)');
    gGrad.addColorStop(1.0, 'rgba(10,14,20,0.0)');
    gctx.fillStyle = gGrad;
    gctx.fillRect(0, 0, 64, 64);
    const grimeTex = configureTexture(new THREE.CanvasTexture(gCanvas), true);
    grimeTex.wrapS = THREE.ClampToEdgeWrapping;
    grimeTex.wrapT = THREE.ClampToEdgeWrapping;

    const grimeMat = new THREE.MeshBasicMaterial({
      map: grimeTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const grimeTransforms: { y?: number; x: number; z: number; sx: number; sz: number }[] = [];
    const wearTransforms: { y?: number; x: number; z: number; sx: number; sz: number; rot: number }[] = [];

    for (const b of this.mission.blocks) {
      if (b.stair) continue;
      const y = b.pos.y - b.size.y / 2;
      const base = Math.abs(y) < 0.3 ? 0 : y; // Fußboden der Etage
      if (b.kind === 'wall' && !b.look && b.size.y > 1.5 && b.size.y <= 4.7 && b.pos.z >= -12.5) {
        if (b.size.x >= 2.2 && b.size.z <= 0.5) {
          grimeTransforms.push({ y: base, x: b.pos.x, z: b.pos.z + b.size.z / 2 + 0.16, sx: b.size.x - 0.15, sz: 0.36 });
          grimeTransforms.push({ y: base, x: b.pos.x, z: b.pos.z - b.size.z / 2 - 0.16, sx: b.size.x - 0.15, sz: 0.36 });
        } else if (b.size.z >= 2.2 && b.size.x <= 0.5) {
          grimeTransforms.push({ y: base, x: b.pos.x + b.size.x / 2 + 0.16, z: b.pos.z, sx: 0.36, sz: b.size.z - 0.15 });
          grimeTransforms.push({ y: base, x: b.pos.x - b.size.x / 2 - 0.16, z: b.pos.z, sx: 0.36, sz: b.size.z - 0.15 });
        }
      } else if (b.kind === 'prop' && this.onFloor(y) && Math.max(b.size.x, b.size.z) <= 6) {
        wearTransforms.push({ y: base, x: b.pos.x, z: b.pos.z, sx: b.size.x + 0.45, sz: b.size.z + 0.45, rot: 0 });
      } else if (b.kind === 'wall' && b.size.x <= 1.2 && b.size.z <= 1.2 && this.onFloor(y)) {
        wearTransforms.push({ y: base, x: b.pos.x, z: b.pos.z, sx: b.size.x + 0.45, sz: b.size.z + 0.45, rot: 0 });
      } else if (b.kind === 'door' || b.kind === 'vaultDoor') {
        const alongZ = b.size.z > b.size.x;
        const offset = 0.72;
        if (alongZ) {
          wearTransforms.push({ y: base, x: b.pos.x - offset, z: b.pos.z, sx: 1.0, sz: 1.05, rot: 0 });
          wearTransforms.push({ y: base, x: b.pos.x + offset, z: b.pos.z, sx: 1.0, sz: 1.05, rot: 0 });
        } else {
          wearTransforms.push({ y: base, x: b.pos.x, z: b.pos.z - offset, sx: 1.05, sz: 1.0, rot: 0 });
          wearTransforms.push({ y: base, x: b.pos.x, z: b.pos.z + offset, sx: 1.05, sz: 1.0, rot: 0 });
        }
      }
    }

    // Laufspuren entlang der Wach-Patrouillen (alle ~2,4 m)
    for (const g of this.mission.guards) {
      if (g.spawnOn) continue;
      for (let i = 0; i < g.waypoints.length; i++) {
        const a = g.waypoints[i];
        const b = g.waypoints[(i + 1) % g.waypoints.length];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.5) continue;
        const rot = Math.atan2(dx, dz);
        const steps = Math.max(1, Math.floor(dist / 2.4));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          wearTransforms.push({ y: a.y, x: a.x + dx * t, z: a.z + dz * t, sx: 0.78, sz: 1.45, rot });
        }
      }
    }

    const planeGeo = new THREE.PlaneGeometry(1, 1);
    planeGeo.rotateX(-Math.PI / 2);

    if (grimeTransforms.length > 0) {
      const grimeInst = new THREE.InstancedMesh(planeGeo, grimeMat, grimeTransforms.length);
      const dummy = new THREE.Object3D();
      grimeTransforms.forEach((gt, i) => {
        dummy.position.set(gt.x, (gt.y ?? 0) + grimeY, gt.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(gt.sx, 1, gt.sz);
        dummy.updateMatrix();
        grimeInst.setMatrixAt(i, dummy.matrix);
      });
      grimeInst.instanceMatrix.needsUpdate = true;
      grimeInst.renderOrder = 1;
      this.scene.add(grimeInst);
    }

    if (wearTransforms.length > 0) {
      const wCanvas = document.createElement('canvas');
      wCanvas.width = 128;
      wCanvas.height = 128;
      const wctx = wCanvas.getContext('2d')!;
      const wGrad = wctx.createRadialGradient(64, 64, 6, 64, 64, 62);
      wGrad.addColorStop(0.0, 'rgba(14,18,24,0.28)');
      wGrad.addColorStop(0.55, 'rgba(14,18,24,0.14)');
      wGrad.addColorStop(1.0, 'rgba(14,18,24,0.0)');
      wctx.fillStyle = wGrad;
      wctx.fillRect(0, 0, 128, 128);
      const wearTex = configureTexture(new THREE.CanvasTexture(wCanvas), true);
      wearTex.wrapS = THREE.ClampToEdgeWrapping;
      wearTex.wrapT = THREE.ClampToEdgeWrapping;

      const wearMat = new THREE.MeshBasicMaterial({
        map: wearTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const wearInst = new THREE.InstancedMesh(planeGeo, wearMat, wearTransforms.length);
      const dummy = new THREE.Object3D();
      wearTransforms.forEach((wt, i) => {
        dummy.position.set(wt.x, (wt.y ?? 0) + wearY, wt.z);
        dummy.rotation.set(0, wt.rot, 0);
        dummy.scale.set(wt.sx, 1, wt.sz);
        dummy.updateMatrix();
        wearInst.setMatrixAt(i, dummy.matrix);
      });
      wearInst.instanceMatrix.needsUpdate = true;
      wearInst.renderOrder = 1;
      this.scene.add(wearInst);
    }
  }

  /** Steht die Unterkante auf dem Fußboden einer Etage? */
  private onFloor(y: number): boolean {
    return (this.mission.storeys ?? [0]).some((f) => y >= f - 0.16 && y <= f + 0.16);
  }

  private bakeFloorEnvironment(renderer: THREE.WebGLRenderer): void {
    const mid = this.mission.id;
    let cx = -4;
    let cy = 1.5;
    let cz = -4;
    if (mid === 'm01-lindenhof') {
      cx = -8;
      cy = 1.45;
      cz = -5;
    } else if (mid === 'm03-kronberg') {
      cx = -2;
      cy = 1.5;
      cz = -2;
    } else if (mid === 'm05-vandenberg') {
      cx = 0;
      cy = 1.55;
      cz = 4;
    } else if (mid === 'm08-belvedere') {
      cx = 5;
      cy = 1.7;
      cz = 6;
    } else if (mid === 'm10-reserve') {
      cx = -15;
      cy = 1.8;
      cz = -6;
    }
    const cubeRT = new THREE.WebGLCubeRenderTarget(128, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    const cubeCam = new THREE.CubeCamera(0.2, 55, cubeRT);
    cubeCam.position.set(cx, cy, cz);
    cubeCam.update(renderer, this.scene);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromCubemap(cubeRT.texture);
    applyBakedFloorEnvMap(envRT.texture);
    cubeRT.dispose();
    pmrem.dispose();
  }

  private buildSecurityRoomDecor(): void {
    const rack1 = createServerRack(0.78, 2.12, 0.52);
    rack1.position.set(6.75, 0, 11.52);
    const rack2 = createServerRack(0.78, 2.12, 0.52);
    rack2.position.set(7.62, 0, 11.52);
    this.staticStageGroup.add(rack1, rack2);

    const pinboard = createPinboard();
    pinboard.position.set(14.82, 1.62, 6.4);
    pinboard.rotation.y = -Math.PI / 2;
    this.staticStageGroup.add(...this.hangAll(pinboard));

    const trunking = new THREE.Mesh(
      new THREE.BoxGeometry(8.4, 0.08, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x1d232b, roughness: 0.6, metalness: 0.45 }),
    );
    trunking.position.set(10.5, 0.45, 11.81);
    this.staticStageGroup.add(trunking);
  }

  private buildBankValuables(): void {
    const bondsLeft = createValuableBondsModel();
    bondsLeft.position.set(-4.42, 0.72, 8.2);
    bondsLeft.rotation.y = Math.PI / 2 + 0.12;
    const jewelLeft = createJewelryBoxModel();
    jewelLeft.position.set(-4.42, 0.72, 4.9);
    jewelLeft.rotation.y = Math.PI / 2;
    const jewelLow = createJewelryBoxModel();
    jewelLow.position.set(-4.42, 0.1, 7.1);
    jewelLow.rotation.y = Math.PI / 2 - 0.18;
    this.staticStageGroup.add(bondsLeft, jewelLeft, jewelLow);

    const vaultArt = createPaintingModel('modern', 1.15, 0.82);
    vaultArt.position.set(-2.6, 1.74, 11.83);
    vaultArt.rotation.y = Math.PI;

    const lobbyArt = createPaintingModel('harbor', 1.35, 0.9);
    lobbyArt.position.set(-14.83, 1.82, -5.0);
    lobbyArt.rotation.y = Math.PI / 2;

    this.staticStageGroup.add(...this.hangAll(vaultArt, lobbyArt));
  }

  private setZonePoolColor(index: number, hexColor: number, opacity: number, visible: boolean): void {
    if (!this.poolInst) return;
    if (!visible || opacity <= 0.001) {
      this.poolColorTmp.setRGB(0, 0, 0);
    } else {
      this.poolColorTmp.setHex(hexColor).multiplyScalar(opacity);
    }
    this.poolInst.setColorAt(index, this.poolColorTmp);
    if (this.poolInst.instanceColor) this.poolInst.instanceColor.needsUpdate = true;
  }

  private setZoneDiffuserColor(z: PoweredZoneLight, hexColor: number, emissiveIntensity: number): void {
    if (z.diffuserIndex >= 0 && this.diffuserInst) {
      this.poolColorTmp.setHex(hexColor).multiplyScalar(Math.max(0.15, emissiveIntensity) * (emissiveIntensity > 0 ? DIFFUSER_SELF_LIGHT : 1));
      this.diffuserInst.setColorAt(z.diffuserIndex, this.poolColorTmp);
      if (this.diffuserInst.instanceColor) this.diffuserInst.instanceColor.needsUpdate = true;
    } else if (z.panelMat) {
      z.panelMat.color.setHex(hexColor === 0x161c24 || hexColor === 0x090c11 ? hexColor : z.baseDiffuseColor);
      z.panelMat.emissive.setHex(emissiveIntensity > 0 ? hexColor : 0x000000);
      z.panelMat.emissiveIntensity = emissiveIntensity;
    }
  }

  private buildLightZones(): void {
    const poolTex = createSoftLightPoolTexture();
    const frameGeo = new THREE.BoxGeometry(0.96, 0.065, 0.54);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.48, metalness: 0.65 });
    const diffuserGeo = new THREE.BoxGeometry(0.84, 0.04, 0.42);
    const emStripGeo = new THREE.BoxGeometry(0.34, 0.024, 0.042);
    const sharedEmMat = new THREE.MeshBasicMaterial({ color: 0x3ecf6e });
    const indoorPositions: { x: number; y: number; z: number; color: number; lit: boolean; em: number }[] = [];
    const poolTransforms: { x: number; y: number; z: number; diam: number; color: number; opacity: number; visible: boolean }[] = [];
    let indoorEmIdx = 0;
    const mid = this.mission.id;
    const ceilY =
      mid === 'm00-probelauf'
        ? 3.47
        : mid === 'm06-coldvault'
          ? 3.38
          : mid === 'm03-kronberg' || mid === 'm05-vandenberg'
            ? 3.18
            : mid === 'm07-mirage'
              ? 3.57
              : mid === 'm08-belvedere'
                ? 3.97
                : mid === 'm09-muenzamt' || mid === 'm10-reserve'
                  ? 4.47
                  : 2.97;

    const storeys = this.mission.storeys ?? [0];
    const groundCeil = ceilY;
    for (const z of this.mission.lightZones) {
      const storey = storeyOf(storeys, z.pos.y);
      const floorY = storeys[storey];
      const ceilY = floorY === 0 ? groundCeil : floorY + UPPER_CEIL;
      const isLit = z.level >= 0.25;
      const isOffice = z.pos.x > 8 && z.pos.z < 0;
      const isSecurity = z.pos.x > 6 && z.pos.z > 2;
      let color = 0xffe8be;
      if (mid === 'm06-coldvault') {
        color = z.pos.x > 10 ? 0xffa64d : 0x7de0ff; // Warmgang Ost vs. Kaltgang Server/Tresor
      } else if (mid === 'm07-mirage') {
        color = z.pos.x < 8 ? 0xffcf6e : 0xbce0ff; // Kasino-Gold vs. Personal/Sicherheit
      } else if (mid === 'm08-belvedere') {
        color = z.pos.z > 0 ? 0xffe2a8 : 0x8fb8e0; // Spotlights auf Exponate
      } else if (mid === 'm09-muenzamt') {
        color = z.pos.x < 8 ? 0xffca82 : 0xa6d4f5; // Industrie-Warm vs. Leitstand
      } else if (mid === 'm10-reserve') {
        color = z.pos.x > 10 && Math.abs(z.pos.z) < 6 ? 0xffcf5c : 0xd0e4fa; // Goldtresor vs. Stein
      } else if (mid === 'm00-probelauf') {
        color = 0xe8f1fc;
      } else {
        color = isOffice ? 0xffd27a : isSecurity ? 0x8ad8ff : 0xffeec8;
      }

      const isDeepDark = mid === 'm05-vandenberg' || mid === 'm10-reserve' || mid === 'm07-mirage';
      const isOutdoorSektor4 = mid === 'm04-sektor4' && !(z.pos.x > 16 && z.pos.z < -12);
      const poolDiameter = Math.min(8.5, Math.max(2.6, Math.min(z.size.x, z.size.z) * 0.85));
      const isLowSmallRoom = !isOutdoorSektor4 && (ceilY - floorY <= 3.3 || poolDiameter <= 5.2 || isSecurity || isOffice);
      const radius = Math.max(z.size.x, z.size.z) * (isDeepDark ? 1.45 : 1.15);
      const visualLevel = isDeepDark ? Math.max(z.level, 0.48) : mid === 'm06-coldvault' ? Math.max(z.level, 0.42) : z.level;
      const baseIntensity = isLit ? (isLowSmallRoom ? (isDeepDark ? 8.2 : 7.0) : isDeepDark ? 14.8 : 16.0) * visualLevel : 0;

      const light = new THREE.PointLight(color, baseIntensity, radius * (isDeepDark ? 1.55 : 1.35), isDeepDark ? 1.0 : 1.35);
      // Abstand zur Decke ≥ 0.35 m verhindert weißen Bloom-Hotspot auf Decke und Lampengehäuse
      light.position.set(z.pos.x, Math.min(ceilY - 0.36, isOffice ? floorY + 2.55 : ceilY - 0.36), z.pos.z);
      light.shadow.bias = -0.002;
      this.scene.add(light);

      const baseDiffuseColor = isLit ? new THREE.Color(color).multiplyScalar(0.18).getHex() : 0x161c24;
      const baseEmissiveIntensity = isLit ? (isLowSmallRoom ? 1.24 : 1.38) : 0;
      let panelMat: THREE.MeshStandardMaterial | null = null;
      let diffuserIndex = -1;
      if (!isOutdoorSektor4) {
        diffuserIndex = indoorPositions.length;
        indoorPositions.push({ x: z.pos.x, y: ceilY, z: z.pos.z, color, lit: isLit, em: baseEmissiveIntensity });
      } else {
        // Außen-Laternenmast statt schwebendem Deckenpaneel im freien Nachthimmel (Sektor 4)
        panelMat = new THREE.MeshStandardMaterial({
          color: baseDiffuseColor,
          emissive: isLit ? color : 0x000000,
          emissiveIntensity: baseEmissiveIntensity,
          roughness: 0.52,
          metalness: 0.05,
        });
        const postX = z.pos.x + (z.pos.x < 6 ? 2.2 : -1.8);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 8), frameMat);
        pole.position.set(postX, 1.8, z.pos.z);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.24), panelMat);
        lamp.position.set(postX - (z.pos.x < 6 ? 0.22 : -0.22), 3.55, z.pos.z);
        this.staticStageGroup.add(pole);
        this.scene.add(lamp);
      }

      // Weicher radialer Lichtfleck am Boden (gepoolt im einzigen InstancedMesh!) + Shader-Lichtkegel
      const basePoolOpacity = isLit ? (isLowSmallRoom ? 0.072 : 0.11) * z.level : 0;
      const poolIndex = poolTransforms.length;
      poolTransforms.push({
        x: z.pos.x,
        y: floorY + (mid === 'm04-sektor4' ? 0.022 : 0.014),
        z: z.pos.z,
        diam: poolDiameter,
        color,
        opacity: basePoolOpacity,
        visible: isLit,
      });

      if (isLit) {
        const coneH = isOutdoorSektor4 ? 3.45 : Math.max(1.2, ceilY - floorY - 0.08);
        const coneR = isLowSmallRoom ? Math.min(1.65, Math.max(1.0, poolDiameter * 0.32)) : Math.min(2.6, Math.max(1.3, poolDiameter * 0.4));
        const coneOpacity = isLowSmallRoom ? Math.min(0.035, 0.018 + 0.017 * z.level) : Math.min(0.058, 0.032 + 0.026 * z.level);
        this.lightCones.addCone(
          {
            x: z.pos.x,
            y: isOutdoorSektor4 ? 3.5 : ceilY - 0.06,
            z: z.pos.z,
            radius: coneR,
            height: coneH,
            color,
            opacity: coneOpacity,
            powered: z.powered !== false,
          },
          isLowSmallRoom ? 18 : 34,
        );
      }

      const isDeepDarkEm = mid === 'm05-vandenberg' || mid === 'm10-reserve' || mid === 'm07-mirage';
      const emergencyRole = z.powered !== false && !isOutdoorSektor4 && (isDeepDarkEm ? indoorEmIdx++ % 2 === 0 : indoorEmIdx++ % 3 === 0);
      this.zoneLights.push({
        powered: z.powered !== false,
        emergencyRole,
        storey,
        level: z.level,
        light,
        baseIntensity,
        panelMat,
        diffuserIndex,
        baseColor: color,
        baseDiffuseColor,
        baseEmissiveIntensity,
        poolIndex,
        basePoolOpacity,
      });
    }
    this.lampSpots.push(...indoorPositions);
    if (indoorPositions.length > 0) {
      const diffuserMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.diffuserInst = new THREE.InstancedMesh(diffuserGeo, diffuserMat, indoorPositions.length);
      const dDummy = new THREE.Object3D();
      for (let i = 0; i < indoorPositions.length; i++) {
        const ip = indoorPositions[i];
        dDummy.position.set(ip.x, ip.y - 0.068, ip.z);
        dDummy.updateMatrix();
        this.diffuserInst.setMatrixAt(i, dDummy.matrix);
        this.poolColorTmp.setHex(ip.lit ? ip.color : 0x161c24).multiplyScalar(ip.lit ? ip.em * DIFFUSER_SELF_LIGHT : 1);
        this.diffuserInst.setColorAt(i, this.poolColorTmp);
      }
      this.diffuserInst.instanceMatrix.needsUpdate = true;
      if (this.diffuserInst.instanceColor) this.diffuserInst.instanceColor.needsUpdate = true;
      this.scene.add(this.diffuserInst);
    }
    if (poolTransforms.length > 0) {
      const poolGeo = new THREE.PlaneGeometry(1, 1);
      poolGeo.rotateX(-Math.PI / 2);
      const poolMat = new THREE.MeshBasicMaterial({
        map: poolTex,
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      this.poolInst = new THREE.InstancedMesh(poolGeo, poolMat, poolTransforms.length);
      this.poolInst.renderOrder = 1;
      const pDummy = new THREE.Object3D();
      for (let i = 0; i < poolTransforms.length; i++) {
        const pt = poolTransforms[i];
        pDummy.position.set(pt.x, pt.y, pt.z);
        pDummy.scale.set(pt.diam, 1, pt.diam);
        pDummy.updateMatrix();
        this.poolInst.setMatrixAt(i, pDummy.matrix);
        this.setZonePoolColor(i, pt.color, pt.opacity, pt.visible);
      }
      this.poolInst.instanceMatrix.needsUpdate = true;
      this.scene.add(this.poolInst);
    }
    if (indoorPositions.length > 0) {
      const frames = new THREE.InstancedMesh(frameGeo, frameMat, indoorPositions.length);
      const strips = new THREE.InstancedMesh(emStripGeo, sharedEmMat, indoorPositions.length);
      const dummy = new THREE.Object3D();
      indoorPositions.forEach((p, i) => {
        dummy.position.set(p.x, p.y - 0.032, p.z);
        dummy.updateMatrix();
        frames.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x + 0.34, p.y - 0.072, p.z + 0.23);
        dummy.updateMatrix();
        strips.setMatrixAt(i, dummy.matrix);
      });
      frames.instanceMatrix.needsUpdate = true;
      strips.instanceMatrix.needsUpdate = true;
      this.scene.add(frames, strips);
      this.emergencyFixtures.push(sharedEmMat);
    }
    this.flickerZoneIdx = this.zoneLights.findIndex((z) => z.powered && z.level >= 0.35);

    // Zusätzliche reine Render-Fülllichter für weite Zonen ohne eigene Lichtquellen (keine Logik-/Draw-Call-Änderung)
    const addVisualFill = (x: number, y: number, z: number, col: number, intensity: number, dist: number) => {
      const pl = new THREE.PointLight(col, intensity, dist, 1.0);
      pl.position.set(x, y, z);
      this.scene.add(pl);
      this.visualFillLights.push({ light: pl, baseIntensity: intensity });
    };
    if (mid === 'm05-vandenberg') {
      // Großraumbüro Süd & Flurenden der Privatbank (im Gameplay dunkel, optisch aber mit klar lesbaren Holzwänden)
      addVisualFill(-4.5, 2.7, -9.0, 0xffe4be, 6.2, 22);
      addVisualFill(11.5, 2.7, -9.0, 0xffe2b8, 4.8, 16);
      addVisualFill(-12.5, 2.7, -2.0, 0xffe6c4, 4.6, 14);
      addVisualFill(12.5, 2.7, -2.0, 0xffe6c4, 4.6, 14);
    } else if (mid === 'm10-reserve') {
      // Weitläufige Nordwest-/Inspektions- und Übergangshalle der Bundesreserve
      addVisualFill(-11.0, 3.6, 4.5, 0xffe8c6, 6.4, 22);
      addVisualFill(-16.0, 3.6, -4.5, 0xffe6c4, 5.2, 18);
      addVisualFill(7.5, 3.6, 0.0, 0xffe6c0, 4.8, 16);
    } else if (mid === 'm07-mirage') {
      // Langer Personalgang (z = -14..+14), VIP, Büro & Zählraum (im Gameplay teils schummrig, optisch klar lesbar)
      addVisualFill(10.0, 3.0, -9.0, 0xffe4c2, 6.2, 16);
      addVisualFill(10.0, 3.0, 9.0, 0xffe4c2, 5.8, 16);
      addVisualFill(16.0, 3.0, -3.0, 0xffe6c4, 5.6, 15);
      addVisualFill(16.0, 3.0, 9.0, 0xffe8cc, 5.2, 14);
    } else if (mid === 'm04-sektor4') {
      // Container-Gassen mit hohem, gleichmäßigem Hafen-Mondfülllicht ohne grellen Bodenspot
      addVisualFill(-6.0, 11.5, -10.0, 0x9ec4ee, 10.5, 38);
      addVisualFill(6.0, 11.5, 5.0, 0x9ec4ee, 10.0, 36);
    }
  }

  /** Wanduhr an die nächste freie Wand hängen (nie auf Glas oder ins Freie). */
  private hangClock(x: number, y: number, z: number, ry: number): void {
    const c = this.livingEnv.addWallClock(x, y, z, ry);
    if (!this.hanger.hang(c.group, 12)) c.group.visible = false;
  }

  /** Wandstücke bündig aufhängen; was keinen Platz findet, entfällt. */
  private hangAll(...items: THREE.Object3D[]): THREE.Object3D[] {
    return items.filter((o) => this.hanger.hang(o));
  }

  /** Lampen und Ventilatoren sitzen an der echten Decke: Lücken schließen Pendelstangen, Ventilatoren rücken hoch. */
  private hangFromCeiling(): void {
    this.scene.updateMatrixWorld(true);
    const targets: THREE.Object3D[] = [];
    this.staticStageGroup.traverse((o) => { if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent) targets.push(o); });
    for (const m of this.blockMeshes.values()) m.traverse((o) => { if (o instanceof THREE.Mesh) targets.push(o); });
    const ray = new THREE.Raycaster();
    ray.far = 4;
    const up = new THREE.Vector3(0, 1, 0);
    const gap = (x: number, y: number, z: number): number => {
      ray.set(new THREE.Vector3(x, y, z), up);
      return ray.intersectObjects(targets, false)[0]?.distance ?? -1;
    };
    for (const f of this.livingEnv.fanUnits) {
      const g = gap(f.position.x + 0.05, f.position.y - 0.3, f.position.z + 0.05);
      if (g > 0) f.position.y += g - 0.3 - 0.008;
      else f.visible = false; // unter freiem Himmel gibt es keinen Deckenventilator
    }
    const rods: [number, number, number, number][] = [];
    for (const p of this.lampSpots) {
      const g = gap(p.x, p.y - 0.12, p.z + 0.02);
      const h = g - 0.12;
      if (g > 0 && h > 0.02) for (const dx of [-0.36, 0.36]) rods.push([p.x + dx, p.y + h / 2, p.z, h + 0.01]);
    }
    for (const s of this.alarmBeacons.spots) {
      const g = gap(s.x, s.y + 0.036, s.z);
      if (g > 0.01) rods.push([s.x, s.y + 0.03 + g / 2, s.z, g + 0.02]);
    }
    if (!rods.length) return;
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.022, 1, 0.022), new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5, metalness: 0.4 }), rods.length);
    const m = new THREE.Matrix4();
    rods.forEach(([x, y, z, h], i) => inst.setMatrixAt(i, m.makeScale(1, h, 1).setPosition(x, y, z)));
    this.scene.add(inst);
  }

  private buildLivingEnvironment(): void {
    const mid = this.mission.id;
    const ceilY =
      mid === 'm10-reserve'
        ? 4.0
        : mid === 'm08-belvedere' || mid === 'm07-mirage' || mid === 'm06-coldvault' || mid === 'm09-muenzamt'
          ? 3.55
          : 3.15;

    if (mid === 'm02-konvoi') {
      this.livingEnv.addSteamVent(-7.68, 2.2, -32, Math.PI / 2, 0.35, 0);
      this.livingEnv.addSteamVent(-7.68, 2.2, 26, Math.PI / 2, 0.35, 0);
      return;
    }

    if (mid === 'm04-sektor4') {
      this.livingEnv.addCeilingFan(20, 3.15, -18, 0.56, 0.5);
      this.hangClock(24.2, 2.3, -21.78, 0);
      this.livingEnv.addSteamVent(15.74, 1.8, -19.4, -Math.PI / 2, -0.35, 0);
      this.livingEnv.addSteamVent(10.5, 0.9, -4.77, 0, 0, 0.3);
      this.livingEnv.addPassingTrafficStreak(-28, 0.55, -33, 'x', -36, 36, 18, 0xfff3c4);
      this.livingEnv.addExteriorRain(4, -6, 44, 44, 110, { minX: 15.7, maxX: 28.3, minZ: -22.3, maxZ: -11.7 });
      return;
    }

    if (mid === 'm00-probelauf') {
      this.livingEnv.addCeilingFan(-4, ceilY - 0.04, -2, 0.65, 0.5);
      this.livingEnv.addCeilingFan(4, ceilY - 0.04, -12, 0.65, 0.5);
      this.hangClock(-4.78, 2.25, -19.6, Math.PI / 2);
      this.livingEnv.addSteamVent(-4.8, 2.3, -7, Math.PI / 2, 0.35, 0);
      this.livingEnv.addSteamVent(4.8, 2.3, -6, -Math.PI / 2, -0.35, 0);
      return;
    }

    if (mid === 'm01-lindenhof') {
      this.livingEnv.addCeilingFan(-7, ceilY - 0.16, -4.5, 0.64, 0.5);
      this.livingEnv.addCeilingFan(9.5, ceilY - 0.16, -5.0, 0.58, 0.5);
      this.hangClock(-14.78, 2.28, -2.0, Math.PI / 2);
      this.hangClock(14.78, 2.28, -3.2, -Math.PI / 2);
      this.livingEnv.addSteamVent(14.75, 2.4, 9.5, -Math.PI / 2, -0.35, 0);
      this.livingEnv.addExteriorRain(-4, -19, 24, 10, 70);
      return;
    }

    // M3, M5, M6, M7, M8, M9, M10
    const firstLit = this.zoneLights.find((z) => z.level >= 0.35);
    const fx = firstLit ? firstLit.light.position.x : -4;
    const fz = firstLit ? firstLit.light.position.z : -4;
    this.fan(fx, ceilY - 0.04, fz, 0.64);
    this.fan(-fx * 0.65, ceilY - 0.04, fz + 6, 0.58);
    if (mid === 'm05-vandenberg') {
      this.hangClock(-8.2, 2.35, -3.82, 0);
      this.livingEnv.addSteamVent(17.78, 2.2, 8.0, -Math.PI / 2, -0.35, 0);
      this.livingEnv.addSteamVent(-12.5, 2.2, 13.78, Math.PI, 0, -0.35);
    } else if (mid === 'm07-mirage' || mid === 'm08-belvedere' || mid === 'm09-muenzamt' || mid === 'm10-reserve') {
      const southZ = mid === 'm08-belvedere' ? -11.78 : mid === 'm10-reserve' ? -15.78 : -13.78;
      this.hangClock(14.5, 2.35, southZ, 0);
      if (mid === 'm08-belvedere') {
        this.livingEnv.addSteamVent(-17.78, 2.2, -10.0, Math.PI / 2, 0.3, 0);
      } else if (mid === 'm07-mirage') {
        this.livingEnv.addSteamVent(19.78, 2.2, -4.0, -Math.PI / 2, -0.3, 0);
      } else if (mid === 'm09-muenzamt') {
        this.livingEnv.addSteamVent(-12.5, 2.2, 13.78, Math.PI, 0, -0.35);
        this.livingEnv.addSteamVent(11.5, 2.2, 13.78, Math.PI, 0, -0.35);
      } else {
        this.livingEnv.addSteamVent(15.5, 2.2, -15.78, 0, 0, 0.35);
        this.livingEnv.addSteamVent(-12.5, 2.2, 15.78, Math.PI, 0, -0.35);
      }
    } else {
      if (mid === 'm01-lindenhof') {
        // Nordwand z = -12 ist Glasfront -> Wanduhr auf geschlossene Westwand (x = -14.83) setzen
        this.hangClock(-14.78, 2.35, -3.4, Math.PI / 2);
      } else {
        // Läden, Bank und Hotel: Uhr in den ersten beleuchteten Raum
        if (mid === 'm03-kronberg') this.hangClock(6.5, 2.35, -11.78, 0);
        else if (mid === 'm06-coldvault') this.hangClock(-11.5, 2.35, -11.72, 0);
        else this.hangClock(fx, 2.35, fz, 0);
      }
      if (mid === 'm03-kronberg') {
        this.livingEnv.addSteamVent(-15.8, 2.2, 6.0, Math.PI / 2, 0.35, 0);
      } else if (mid === 'm06-coldvault') {
        this.livingEnv.addSteamVent(13.78, 2.2, 8.0, -Math.PI / 2, -0.35, 0);
        this.livingEnv.addSteamVent(13.78, 2.2, -10.4, -Math.PI / 2, -0.35, 0);
      }
    }
  }

  /**
   * A44 – Grundausstattung & 2–4 Erzähl-Details je Raumtyp gemäß `docs/grafik_konzept.md` §5:
   * Kollision der Blöcke bleibt völlig unberührt (reine Deko an Wänden/Ecken/auf Tischen).
   */
  private buildMissionFurnishings(): void {
    const mid = this.mission.id;
    const g = new THREE.Group();

    if (mid === 'm01-lindenhof') {
      // ── 1) Schalterhalle: #3A2A1E Holzpaneele nur auf geschlossenen Wandteilen (nicht vor Fenstern!) ─
      const hallNorthPanel = createWallWainscot(7.2, true);
      hallNorthPanel.position.set(-9.6, 0, 1.82);
      hallNorthPanel.rotation.y = Math.PI;
      g.add(hallNorthPanel);

      const guideA = createFloorGuideStrip(6.4, 0x38bdf8);
      guideA.position.set(-9.2, 0.012, -5.6);
      guideA.rotation.z = Math.PI / 2;
      const guideB = createFloorGuideStrip(4.8, 0x38bdf8);
      guideB.position.set(-7.2, 0.012, -2.5);
      g.add(guideA, guideB);

      const promo = createPromoStand('FESTGELD 4,2 %', 'BERATUNG AM SCHALTER');
      promo.position.set(-13.8, 0, 1.05);
      promo.rotation.y = Math.PI * 0.28;
      const plantA = createPlanterBox(1.0);
      plantA.position.set(-14.15, 0, -10.9);
      const plantB = createPlanterBox(0.92);
      plantB.position.set(-14.15, 0, 1.1);
      const ticket = createTicketDisplay('A 047', 'SCHALTER 2');
      ticket.position.set(-6.35, 2.38, 1.78);
      ticket.rotation.y = Math.PI;
      g.add(promo, plantA, plantB, ticket);

      // ── 2) Büro: Holzpaneele Ostwand (dort hängt das stehlbare Gemälde – keine Tafel dahinter) ─
      const deskClutter = createDeskStorySet();
      deskClutter.position.set(10.55, 0.805, -6.3);
      const chairJacket = createChairJacket();
      chairJacket.position.set(10.28, 0, -6.91);
      chairJacket.rotation.y = 0.24;
      g.add(deskClutter, chairJacket);

      // ── 3) Sicherheitsraum: Pizzakarton & Thermoskanne auf Pult, Werkzeugkiste + Eimer + Pfütze unter Deckenrohr ─
      const pantry = createSecurityPantrySet();
      pantry.position.set(11.5, 0.8, 10.38);
      const secPipe = createCeilingPipe(7.6, 0.08, true);
      secPipe.position.set(10.5, 2.86, 10.6);
      const secClutter = createUtilityClutter();
      secClutter.position.set(13.6, 0, 10.8);
      g.add(pantry, secPipe, secClutter);

      // ── 4) Tresorraum: Geldwagen mit Banderolen, Warnschild, weiße Deckenröhren & Rohre ─
      const cart = createMoneyCartModel();
      cart.position.set(3.2, 0, 9.8);
      cart.rotation.y = -0.35;
      const warnSign = createWallSign(1.4, 0.52, '#451a03', '#f59e0b', 'ZUTRITT NUR ZU ZWEIT', 'SICHERHEITSBEREICH TRESOR', '#fef08a');
      warnSign.position.set(4.1, 2.15, 2.18);
      const vaultPipe = createCeilingPipe(9.2, 0.095, false);
      vaultPipe.position.set(4.6, 2.86, 7.0);
      g.add(cart, vaultPipe, ...this.hangAll(warnSign));
    } else if (mid === 'm00-probelauf') {
      const pipeL = createCeilingPipe(42, 0.1, false);
      pipeL.position.set(-4.3, 3.35, 0);
      const pipeR = createCeilingPipe(42, 0.1, false);
      pipeR.position.set(4.3, 3.35, 0);
      const bench = createPlanterBox(0.9);
      bench.position.set(-4.3, 0, -28);
      const clutter = createUtilityClutter();
      clutter.position.set(3.9, 0, -14);
      const sign = createWallSign(1.8, 0.58, '#0f172a', '#38bdf8', 'TRAININGSSEKTOR 01', 'LICHT · SCHATTEN · TAKEDOWN');
      sign.position.set(0, 2.55, -22.2);
      g.add(pipeL, pipeR, bench, clutter, sign);
    } else if (mid === 'm05-vandenberg') {
      const display = createTicketDisplay('B 012', 'DIREKTION');
      display.position.set(-4.5, 2.4, 0.5);
      const planterA = createPlanterBox(1.05);
      planterA.position.set(-17.1, 0, -13.1);
      const planterB = createPlanterBox(1.05);
      planterB.position.set(17.1, 0, -13.1);
      const clutter = createUtilityClutter();
      clutter.position.set(16.8, 0, 12.6);
      g.add(display, planterA, planterB, clutter);
    } else if (mid === 'm03-kronberg') {
      const panelL = createWallWainscot(9.2, true);
      panelL.position.set(-15.83, 0, 7.0);
      panelL.rotation.y = Math.PI / 2;
      const planterA = createPlanterBox(1.05);
      planterA.position.set(-15.1, 0, 11.1);
      const planterB = createPlanterBox(1.05);
      planterB.position.set(15.1, 0, -11.1);
      const wb = createWhiteboard('SICHERHEITSDIENST · SCHICHTPLAN');
      wb.position.set(8.5, 1.72, -11.78);
      const clutter = createUtilityClutter();
      clutter.position.set(-14.6, 0, 10.6);
      g.add(panelL, planterA, planterB, clutter, ...this.hangAll(wb));
    } else if (mid === 'm08-belvedere') {
      const panelL = createWallWainscot(14, true);
      panelL.position.set(-17.83, 0, 0);
      panelL.rotation.y = Math.PI / 2;
      const planterA = createPlanterBox(1.05);
      planterA.position.set(-17.1, 0, -11.1);
      const planterB = createPlanterBox(1.05);
      planterB.position.set(17.45, 0, -11.1);
      const wb = createWhiteboard('SICHERHEITSDIENST · SCHICHTPLAN');
      wb.position.set(14.5, 1.72, -11.78);
      const clutter = createUtilityClutter();
      clutter.position.set(-16.8, 0, 10.6);
      g.add(panelL, planterA, planterB, clutter, ...this.hangAll(wb));
    } else if (mid === 'm04-sektor4') {
      const wb = createWhiteboard('FRACHTLISTE · KAI 4');
      wb.position.set(19.5, 1.65, -21.75);
      const clutter = createUtilityClutter();
      clutter.position.set(17.2, 0, -14.2);
      const cone = createPromoStand('SPERRZONE KAI 4', 'ZUTRITT UNBEFUGTEN VERBOTEN');
      cone.position.set(-12, 0, -18);
      g.add(clutter, cone, ...this.hangAll(wb));
    } else if (mid === 'm06-coldvault' || mid === 'm07-mirage' || mid === 'm09-muenzamt' || mid === 'm10-reserve') {
      const signTitle =
        mid === 'm06-coldvault'
          ? 'KRYO-SEKTOR -12°C'
          : mid === 'm07-mirage'
            ? 'SALON GRAND MIRAGE'
            : mid === 'm09-muenzamt'
              ? 'PRÄGEWERK NORD'
              : 'ZENTRALTRESOR';
      const warn = createWallSign(1.8, 0.58, '#172554', '#f59e0b', signTitle, 'ZUTRITT NUR MIT FREIGABE', '#fef08a');
      const warnZ = mid === 'm06-coldvault' ? -11.76 : mid === 'm10-reserve' ? -15.76 : -13.76;
      const warnX = mid === 'm06-coldvault' ? -10.5 : 14.2;
      warn.position.set(warnX, 2.4, warnZ);
      const pipe = createCeilingPipe(18, 0.1, true);
      pipe.position.set(0, 3.25, -8.5);
      const clutter = createUtilityClutter();
      clutter.position.set(-13.2, 0, 9.6);
      const cart = createMoneyCartModel();
      cart.position.set(mid === 'm10-reserve' ? 20.5 : 11.5, 0, 9.5);
      g.add(pipe, clutter, cart, ...this.hangAll(warn));
      if (mid === 'm10-reserve') {
        const panel = createWallWainscot(7.6, true);
        panel.position.set(-4.0, 0, -15.82);
        const p = createPlanterBox(1.1);
        p.position.set(-23.0, 0, -14.8);
        g.add(panel, p);
      }
    }

    const reservedWallZones: ReservedWallZone[] = [];
    buildA55MissionDecor(mid, g, reservedWallZones, this.hanger);
    this.staticStageGroup.add(g);

    // A46 – Automatische Wandgliederung (> 4 m): Pilaster, Zierleiste bei 2,4 m, Sockel, Deckenabschluss, Lüftung, Feuerlöscher, Fluchtweg, Plakate, Schalter
    for (const pos of this.mission.alarmButtons ?? []) {
      reservedWallZones.push({ x: pos.x, z: pos.z, radius: 0.7 });
    }
    if (mid === 'm01-lindenhof') {
      reservedWallZones.push(
        { x: -9, z: 1.84, radius: 2.1 }, // FILIALE LINDENHOF
        { x: -6.35, z: 1.78, radius: 0.9 }, // Wartenummern A 047
        { x: -14.83, z: -5, radius: 1.2 }, // lobbyArt Gemälde
        { x: -14.78, z: -2, radius: 0.65 }, // Hallenuhr
        { x: -14.83, z: -5, radius: 6.9, lowerOnly: true }, // westPanel 1,2 m
        { x: -9.6, z: 1.82, radius: 3.7, lowerOnly: true }, // hallNorthPanel 1,2 m
        { x: 14.83, z: -5, radius: 4.7, lowerOnly: true }, // officePanel 1,2 m
        { x: 14.82, z: -6.2, radius: 1.2 }, // Büro: stehlbares Gemälde Ostwand
        { x: 14.78, z: -3.2, radius: 0.65 }, // Büro Uhr Ostwand
        { x: 4.1, z: 2.18, radius: 1.1 }, // Tresor Warnschild
        { x: -2.6, z: 11.83, radius: 1.0 }, // vaultArt
        { x: -11.5, z: -11.79, radius: 0.55 }, // Notlichter
        { x: -5.5, z: 1.79, radius: 0.55 },
        { x: 9.75, z: 1.79, radius: 0.55 },
      );
    } else if (mid === 'm02-konvoi') {
      reservedWallZones.push(
        { x: -7.7, z: -56, radius: 1.5 },
        { x: 7.7, z: 40, radius: 1.5 },
        { x: -6.5, z: -30, radius: 1.4 },
      );
    } else if (mid === 'm00-probelauf') {
      reservedWallZones.push({ x: 0, z: -22.2, radius: 1.3 }, { x: -8.2, z: -19.6, radius: 0.7 });
    } else {
      reservedWallZones.push(
        { x: 8.5, z: -11.78, radius: 1.2 },
        { x: 14.5, z: -11.78, radius: 1.2 },
        { x: -10.5, z: -11.76, radius: 1.3 },
        { x: 14.2, z: -13.76, radius: 1.3 },
        { x: -11.5, z: -11.72, radius: 0.7 },
      );
      if (mid === 'm03-kronberg') {
        reservedWallZones.push({ x: -15.83, z: 7.0, radius: 4.9, lowerOnly: true }, { x: 6.5, z: -11.78, radius: 0.7 });
      }
      if (mid === 'm08-belvedere') {
        reservedWallZones.push({ x: -17.83, z: 0, radius: 7.2, lowerOnly: true });
      }
      if (mid === 'm04-sektor4') reservedWallZones.push({ x: 19.5, z: -21.75, radius: 1.2 });
      if (mid === 'm10-reserve') {
        reservedWallZones.push(
          { x: -17.6, z: -0.22, radius: 2.6 }, // DIE BUNDESRESERVE
          { x: -4.0, z: -15.82, radius: 4.0, lowerOnly: true },
          { x: 14.2, z: -15.76, radius: 1.3 },
        );
      }
    }
    // Je Stockwerk getrennt, sonst sperren sich Wände verschiedener Etagen gegenseitig
    const storeys = this.mission.storeys ?? [0];
    const detailsGroup = new THREE.Group();
    for (let i = 0; i < storeys.length; i++) {
      const on = (y: number) => storeys.length < 2 || storeyOf(storeys, y) === i;
      const level = { ...this.mission, blocks: this.mission.blocks.filter((b) => !b.stair && on(b.pos.y)), interactables: this.mission.interactables.filter((it) => on(it.pos.y)) };
      const g = buildMissionWallDetails(level, storeys[i] === 0 ? reservedWallZones : []);
      detailsGroup.userData.exitFaceMat ??= g.userData.exitFaceMat;
      detailsGroup.add(g);
    }
    this.exitFaceMat = (detailsGroup.userData.exitFaceMat as THREE.MeshStandardMaterial | undefined) ?? null;
    this.scene.add(detailsGroup);
  }

  private buildEmergencyFixtures(): void {
    const housingGeo = new THREE.BoxGeometry(0.42, 0.14, 0.09);
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.6, metalness: 0.5 });
    const glowGeo = new THREE.BoxGeometry(0.32, 0.075, 0.024);
    const spots: [number, number, number][] = [
      [-11.5, 2.65, -11.79],
      [-5.5, 2.65, 1.79],
      [8.55, 2.65, 1.79],
    ];
    const sharedGlowMat = new THREE.MeshBasicMaterial({ color: 0x3ecf6e });
    const glowInst = new THREE.InstancedMesh(glowGeo, sharedGlowMat, spots.length);
    const gDummy = new THREE.Object3D();
    spots.forEach(([x, y, z], i) => {
      const dir = z < 0 ? 1 : -1;
      const housing = new THREE.Mesh(housingGeo, housingMat);
      housing.position.set(x, y, z);
      this.staticStageGroup.add(housing);
      gDummy.position.set(x, y, z + dir * 0.062);
      gDummy.updateMatrix();
      glowInst.setMatrixAt(i, gDummy.matrix);
    });
    glowInst.instanceMatrix.needsUpdate = true;
    this.scene.add(glowInst);
    this.emergencyFixtures.push(sharedGlowMat);
  }

  private buildInteractableVisuals(): void {
    if (this.mission.id === 'm01-lindenhof') {
      const deskLamp = createDeskLampModel();
      deskLamp.position.set(11.18, 0.8, -6.24);
      deskLamp.rotation.y = -0.65;
      this.staticStageGroup.add(deskLamp);
    }

    for (const it of this.mission.interactables) {
      if (it.effect.cutPower) {
        const faceEast = this.mission.id === 'm02-konvoi' || (this.mission.id === 'm06-coldvault' && it.pos.x < -15);
        this.powerBox = createPowerBoxModel(it.pos, faceEast);
        this.scene.add(this.powerBox.group);
        continue;
      }
      if (it.effect.deployStrip) {
        this.spikeStrip = createSpikeStripVisual(it.pos);
        this.scene.add(this.spikeStrip.group);
        continue;
      }
      if (it.effect.jammer) {
        this.jammerVisual = createJammerVisual(it.pos);
        this.scene.add(this.jammerVisual.group);
        continue;
      }

      let visual: THREE.Object3D;
      if (it.id === 'keycard') {
        visual = createKeycardModel();
        let { x: cardX, y: cardY, z: cardZ } = it.pos;
        if (this.mission.id === 'm01-lindenhof') {
          if (it.pos.x > 5 && it.pos.z > -8) {
            // Schreibtisch im Büro (Platte bei y = 0.80)
            cardY = 0.802;
          } else if (it.pos.x > 11 && it.pos.z <= -8) {
            // Aktenschrank im Büro: Karte liegt auf den Akten der offenen Schublade (die zeichnet `createCabinet`)
            const cab = this.mission.blocks.find((k) => k.kind === 'prop' && k.pos.x === 14 && k.pos.z === -11);
            if (cab) {
              const top = openDrawerTop(cab.size, CARD_DRAWER);
              cardX = cab.pos.x + top.x;
              cardY = cab.pos.y + top.y + 0.006;
              cardZ = cab.pos.z + top.z;
            }
          } else if (it.pos.x < -5) {
            // Kassenschublade hinter dem Schaltertresen: aufgezogene Holz-Kassenschublade
            const cashDrawer = new THREE.Group();
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 0.52), getMaterial('prop-wood-dark'));
            const trayTop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.02, 0.44), getMaterial('prop-wood'));
            trayTop.position.y = 0.045;
            const slot = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.17, 0.02), getMaterial('prop-metal'));
            slot.position.z = -0.255;
            const front = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.022), getMaterial('prop-wood'));
            front.position.set(0, 0.005, 0.262);
            const pull = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.026), getMaterial('prop-metal'));
            pull.position.set(0, 0.02, 0.284);
            cashDrawer.add(box, trayTop, slot, front, pull);
            cashDrawer.position.set(it.pos.x, 0.83, 0.585); // schließt an die Rückseite des Tresens an
            this.scene.add(cashDrawer);
            cardY = 0.886;
          }
        }
        visual.position.set(cardX, cardY, cardZ);
      } else if (this.mission.id === 'm00-probelauf' && it.id === 'loot') {
        visual = createLootPileModel('cash');
        visual.position.set(it.pos.x, 0.91, it.pos.z);
      } else if (this.mission.id === 'm03-kronberg' && it.id === 'lot') {
        visual = createAuctionExhibitModel({ x: it.pos.x, y: 1.48, z: 10.6 });
      } else if (this.mission.id === 'm04-sektor4' && (it.id === 'contraband1' || it.id === 'contraband2')) {
        visual = createContrabandCrateModel(it.pos);
      } else if (this.mission.id === 'm05-vandenberg' && it.id === 'bioDoor') {
        this.bioScanner = createBiometryScannerModel(it.pos);
        visual = this.bioScanner.group;
      } else if (it.show === 'none') {
        continue; // das Möbelstück zeigt es schon
      } else if (it.show === 'terminal') {
        visual = createHackingTerminalModel(it.pos);
      } else if (it.show === 'cash' || it.show === 'gold') {
        visual = createLootPileModel(it.show);
        visual.position.set(it.pos.x, it.pos.y - 0.1, it.pos.z);
      } else if (it.show === 'bonds') {
        visual = createValuableBondsModel();
        visual.position.set(it.pos.x, it.pos.y - 0.2, it.pos.z);
      } else if (it.show === 'keyA' || it.show === 'keyB' || (this.mission.id === 'm05-vandenberg' && (it.id === 'keyA' || it.id === 'keyB'))) {
        const dk = createDualKeyTerminalModel(it.pos, it.show === 'keyA' || it.id === 'keyA' ? 'A' : 'B');
        this.dualKeyVisuals.set(it.id, dk);
        visual = dk.group;
      } else if (this.mission.id === 'm06-coldvault' && (it.id === 'serverTerminal' || it.id === 'vaultTerminal')) {
        visual = createHackingTerminalModel(it.pos);
      } else if (this.mission.id === 'm06-coldvault' && it.id === 'empSpot') {
        visual = createEmpJunctionModel(it.pos);
      } else if (this.mission.id === 'm07-mirage' && it.id === 'uniform') {
        visual = createUniformModel({ x: -17, y: 0.78, z: -12.5 }, 0x1e3a5f);
      } else if (this.mission.id === 'm07-mirage' && it.id === 'vip') {
        visual = createVipGuestProp(it.pos);
      } else if (this.mission.id === 'm07-mirage' && it.id === 'phone') {
        visual = createDeskPhoneModel({ x: it.pos.x, y: 0.8, z: it.pos.z });
      } else if (this.mission.id === 'm07-mirage' && (it.id === 'cash1' || it.id === 'cash2')) {
        visual = createLootPileModel('cash');
        visual.position.set(it.pos.x, 1.0, 12.4);
        visual.rotation.y = Math.PI; // Offener Deckel nach hinten, Geldscheine Richtung Spieler (-Z)
      } else if (this.mission.id === 'm07-mirage' && it.id === 'chips') {
        visual = createChipStackTrayModel({ x: it.pos.x, y: 0.9, z: 8.8 });
      } else if (this.mission.id === 'm08-belvedere' && it.id === 'forgery') {
        visual = createEaselForgeryModel(it.pos);
      } else if (this.mission.id === 'm08-belvedere' && it.id === 'painting') {
        this.mainPainting = createGalleryMainPaintingModel(it.pos);
        visual = this.mainPainting.group;
      } else if (this.mission.id === 'm08-belvedere' && it.id === 'irPanel') {
        continue; // Status-LED hängt bereits am IR-Schaltschrank-Modell (`irBypassCabinet`)
      } else if (this.mission.id === 'm09-muenzamt' && it.id === 'uniform') {
        visual = createUniformModel({ x: -18.8, y: 0, z: -11.5 }, 0x64748b, true);
      } else if (this.mission.id === 'm09-muenzamt' && (it.id === 'gold1' || it.id === 'gold2')) {
        continue; // Goldbarren-Palette liegt bereits an (16, 0.4, 11)
      } else if (this.mission.id === 'm09-muenzamt' && it.id === 'notes') {
        visual = createBanknoteStandModel(it.pos, 'notes');
      } else if (this.mission.id === 'm09-muenzamt' && it.id === 'plates') {
        visual = createPrintingPlateModel({ x: it.pos.x, y: 0.72, z: 13.35 });
      } else if (this.mission.id === 'm10-reserve' && it.id === 'uniform') {
        visual = createUniformModel({ x: -18, y: 0.8, z: 12.6 }, 0x1e3a5f);
      } else if (this.mission.id === 'm10-reserve' && it.id === 'server') {
        visual = createHackingTerminalModel(it.pos);
      } else if (this.mission.id === 'm10-reserve' && it.id === 'bonds') {
        visual = createBanknoteStandModel(it.pos, 'bonds');
      } else if (this.mission.id === 'm10-reserve' && it.id === 'roofHatch') {
        visual = createRoofHatchControlModel(it.pos);
      } else if (this.mission.id === 'm10-reserve' && it.id === 'sewer') {
        continue; // Kanaldeckel wird bereits über `createReserveEscapeRouteVisual` dargestellt
      } else if (it.effect.bagKind === 'painting' || it.id === 'painting') {
        visual = createPaintingModel('landscape', 1.25, 0.85);
        visual.position.set(14.845, 1.72, it.pos.z);
        visual.rotation.y = -Math.PI / 2;
      } else if (this.mission.id === 'm01-lindenhof' && it.effect.loot) {
        const kind = it.effect.bagKind ?? 'cash';
        if (kind === 'gold') {
          visual = createLootPileModel('gold');
          visual.position.set(it.pos.x, 0, it.pos.z);
        } else if (kind === 'bonds') {
          visual = createValuableBondsModel();
          visual.position.set(it.pos.x < 0 ? -4.42 : 4.42, 0.72, it.pos.z);
        } else if (kind === 'jewelry') {
          visual = createJewelryBoxModel();
          visual.position.set(it.pos.x < 0 ? -4.42 : 4.42, 0.72, it.pos.z);
        } else {
          visual = createLootPileModel('cash');
          const shelfX = it.pos.x < 0 ? -4.42 : 4.42;
          visual.position.set(shelfX, 0.72, it.pos.z);
          visual.rotation.y = it.pos.x < 0 ? Math.PI / 2 : -Math.PI / 2;
        }
      } else {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.055, 0.082, 18),
          new THREE.MeshBasicMaterial({
            color: it.effect.drill ? 0xf5b82e : 0x4fc3f7,
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          }),
        );
        ring.position.set(it.pos.x, it.pos.y, it.pos.z);
        if (it.effect.drill) ring.rotation.y = Math.PI / 2;
        visual = ring;
      }
      this.scene.add(visual);
      this.markers.set(it.id, visual);
    }
  }

  private mountGetawayVehicle(b: Block, vehicleId: VehicleId): void {
    const alongX = b.size.x > b.size.z;
    const ex = this.mission.extraction.pos;
    const targetRotY = alongX
      ? ex.x < b.pos.x
        ? Math.PI / 2
        : -Math.PI / 2
      : ex.z < b.pos.z
        ? 0
        : Math.PI;

    const vis = createHqGetawayVehicleVisual(vehicleId, b.size.y);
    this.getawayVan = vis;
    this.getawayVehicleId = vehicleId;
    vis.group.position.set(b.pos.x, b.pos.y, b.pos.z);
    vis.group.rotation.y = targetRotY;
    this.scene.add(vis.group);
    if (b.id) {
      this.blockMeshes.set(b.id, vis.group);
      this.blockMeta.set(b.id, b);
    }
  }

  private addBlock(b: Block, blockIndex = 0): void {
    // Blöcke mit `spawnOn` (z. B. Konvoi-Fahrzeuge, Kran-Container) NICHT statisch beim Start bauen –
    // Ausnahme: Lockdown-Rollgitter (`spawnOn === 'alarm'`) legen wir als hochgefahrenes Gitter an!
    if (b.spawnOn === 'alarm' && b.id) {
      const sh = createRollShutterModel(b.size);
      sh.group.position.set(b.pos.x, b.pos.y, b.pos.z);
      this.scene.add(sh.group);
      this.shutters.set(b.id, sh);
      this.blockMeshes.set(b.id, sh.group);
      return;
    }
    if (b.spawnOn || b.stair) return; // Stufen zeichnet `buildStairs`

    let custom: THREE.Object3D | null = null;
    const isProbelauf = this.mission.id === 'm00-probelauf';
    const isLindenhof = this.mission.id === 'm01-lindenhof';
    const isKonvoi = this.mission.id === 'm02-konvoi';
    const isKronberg = this.mission.id === 'm03-kronberg';
    const isSektor4 = this.mission.id === 'm04-sektor4';
    const isVandenberg = this.mission.id === 'm05-vandenberg';
    const isColdVault = this.mission.id === 'm06-coldvault';
    const isMirage = this.mission.id === 'm07-mirage';
    const isBelvedere = this.mission.id === 'm08-belvedere';
    const isMuenzamt = this.mission.id === 'm09-muenzamt';
    const isReserve = this.mission.id === 'm10-reserve';

    if (b.kind === 'vaultDoor') {
      const vd = createSafe(b.size);
      if (b.flip) vd.group.rotation.y = Math.PI; // Hauptgang liegt nördlich (+Z) vom Tresor!
      custom = vd.group;
      if (b.id) this.vaultDoors.set(b.id, vd);
    } else if (isReserve && (b.id === 'codeDoor' || b.id === 'thermiteDoor' || b.id === 'vaultGate')) {
      custom = createReserveLayerDoor(b.id, b.size);
    } else if ((isMuenzamt && b.id === 'vaultDoor') || b.id === 'hauptTresor' || b.id === 'devisenTresor' || b.id === 'barrenDoor') {
      custom = createReserveLayerDoor('thermiteDoor', b.size);
    } else if (b.model && hasModel(b.model)) {
      custom = createBlockModel(b, this.mission);
    } else if (b.id === 'getawayVan') {
      this.getawayBlock = b;
      const vid = resolveGetawayVehicleId(false);
      this.mountGetawayVehicle(b, vid);
      return;
    } else if (b.kind === 'prop' && isKonvoi) {
      if (b.size.y <= 1.1 && b.size.z >= 4) {
        custom = createGuardrailModel(b.size);
      } else if (b.size.y >= 2.0 && b.size.x <= 1.6) {
        custom = createTunnelCabinetModel(b.size);
      }
    } else if (b.kind === 'prop' && isProbelauf) {
      if (b.size.y <= 1.1 && b.size.z >= 6) {
        custom = createBunkerCratesModel(b.size);
      } else if (b.size.y <= 1.0 && b.size.x >= 1.2) {
        custom = createDesk(b.size);
      } else if (b.size.y >= 2.5 && b.size.x <= 1.2 && b.size.z <= 1.2) {
        custom = createColumn(b.size);
      }
    } else if (b.kind === 'prop' && isKronberg) {
      if (Math.abs(b.size.x - 1) < 0.1 && Math.abs(b.size.y - 1) < 0.1 && Math.abs(b.size.z - 1) < 0.1) {
        const gc = createGlassCaseModel(b.size);
        const match = this.mission.interactables.find(
          (it) => it.id.startsWith('case') && Math.hypot(it.pos.x - b.pos.x, it.pos.z - b.pos.z) < 0.5,
        );
        if (match) this.glassCases.set(match.id, gc);
        custom = gc.group;
      } else if (b.pos.x === -1 && b.pos.z < -9 && b.size.x >= 3.5) {
        custom = createTellerCounter(b.size);
      } else if (b.size.y >= 2.5 && b.size.x <= 1.0 && b.size.z <= 1.0) {
        custom = createColumn(b.size);
      } else if (b.pos.x > 8 && b.pos.z > 9 && b.size.x >= 3.5) {
        custom = createSecurityConsole(b.size);
      } else if (b.pos.x > 6 && b.pos.z > 0 && b.size.y <= 1.0) {
        custom = createDesk(b.size);
      } else if (b.pos.x > 5 && b.pos.z < -9 && b.size.y >= 1.8) {
        this.bypassCabinet = createBypassCabinetModel(b.size);
        custom = this.bypassCabinet.group;
      } else if (b.pos.x < -12 && b.pos.z > 4 && b.size.z >= 4) {
        custom = createVaultShelf(b.size);
      }
    } else if (b.kind === 'prop' && isSektor4) {
      if (b.id === 'goldContainer') {
        custom = createShippingContainerModel(b.size, 0, true);
      } else if (b.id === 'blocker' || (b.size.y >= 2.4 && (b.size.x >= 4 || b.size.z >= 4))) {
        custom = createShippingContainerModel(b.size, this.containerCounter++);
      } else if (Math.abs(b.pos.x + 10) < 1 && b.pos.z > 20) {
        this.harborCrane = createHarborCraneModel(b.size);
        custom = this.harborCrane.group;
      } else if (b.pos.x < -25 && b.pos.z < -20) {
        custom = createRadioMastModel(b.size);
      } else if (b.pos.x > 18 && b.pos.z < -12 && b.size.x >= 3.5) {
        custom = createSecurityConsole(b.size);
      } else if (b.pos.x > 18 && b.pos.z < -12 && b.size.y <= 1.0) {
        custom = createDesk(b.size);
      } else if (b.pos.x > 25 && b.size.y >= 1.8) {
        custom = createCabinet({ x: b.size.z, y: b.size.y, z: b.size.x - 0.04 });
        custom.rotation.y = -Math.PI / 2;
      }
    } else if (b.kind === 'prop' && isVandenberg) {
      if (b.pos.x > 10 && b.pos.z > 10 && b.size.x >= 3.5) {
        custom = createSecurityConsole(b.size);
      } else if (b.size.y <= 1.0 && b.size.x >= 1.4 && b.size.x <= 2.6) {
        custom = createDesk(b.size);
      } else if (b.pos.x < 0 && b.pos.z > 8 && b.size.z >= 3.5) {
        custom = createVaultShelf(b.size);
      } else if (b.pos.x > 8 && b.pos.z < -10 && b.size.x >= 3.5) {
        custom = createCabinet(b.size);
      }
    } else if (b.kind === 'prop' && isColdVault) {
      if (b.pos.z > 6 && b.size.x >= 6 && b.size.y >= 2.0) {
        custom = createBunkerServerRowModel(b.size);
      } else if (Math.abs(b.pos.x) < 1 && b.pos.z > 10 && b.size.y >= 1.8) {
        this.dataCoreVisual = createDataCoreModel(b.size);
        custom = this.dataCoreVisual.group;
      } else if (b.pos.x < 0 && b.pos.z < -9 && b.size.x >= 3.5) {
        custom = createWalletRackModel(b.size);
      } else if (b.pos.x > 0 && b.pos.z < -9 && b.size.x >= 2.0) {
        custom = createGoldPalletModel(b.size);
      } else if (b.pos.x > 15 && Math.abs(b.pos.z + 1) < 1.5 && b.size.x >= 3.5) {
        custom = createSecurityConsole(b.size);
      } else if (b.pos.x > 15 && b.pos.z < -7 && b.size.y <= 1.0) {
        custom = createDesk(b.size);
      } else if (b.pos.x > 18 && b.pos.z > 9 && b.size.x >= 2.5) {
        custom = createSecurityConsole(b.size);
      } else if (b.pos.x < -12 && b.pos.z > 4 && b.size.x >= 2.5) {
        custom = createTellerCounter(b.size);
      } else if (b.pos.x < -20 && b.size.y >= 1.8) {
        custom = createCabinet({ x: b.size.z, y: b.size.y, z: b.size.x - 0.04 });
        custom.rotation.y = Math.PI / 2;
      } else if (b.pos.x < -15 && b.pos.z < -6 && b.size.y >= 1.5) {
        custom = createBunkerCratesModel(b.size);
      }
    } else if (b.kind === 'prop' && isMirage) {
      if (Math.abs(b.size.x - 2.4) < 0.2 && Math.abs(b.size.z - 1.4) < 0.2 && b.pos.x < 8) {
        custom = createCasinoTableModel(b.size);
      } else if (b.pos.x < -10 && b.pos.z > 8 && b.size.x >= 3.5) {
        custom = createCasinoBarModel(b.size);
      } else if (b.pos.x > 0 && b.pos.z < -8 && b.size.x >= 3.5) {
        custom = createTellerCounter(b.size);
      } else if (b.pos.x > 12 && b.pos.z < -10 && b.size.x >= 3) {
        custom = createSecurityConsole(b.size);
      } else if (b.pos.x > 12 && b.pos.z < -8 && b.size.x <= 1.2) {
        custom = createCabinet(b.size);
      } else if (b.pos.x > 12 && Math.abs(b.pos.z + 2) < 2 && b.size.y <= 1.0) {
        custom = createDesk(b.size);
      } else if (b.pos.x > 12 && b.pos.z > 7) {
        custom = createCountingTableModel(b.size);
      }
    } else if (b.kind === 'prop' && isBelvedere) {
      if (Math.abs(b.size.x - 0.9) < 0.15 && Math.abs(b.size.z - 0.9) < 0.15) {
        const artKind = b.pos.x < 12 ? 'statuette' : b.pos.x < 15 ? 'vase' : 'bust';
        const ped = createPedestalModel(b.size, artKind);
        custom = ped.group;
        if (artKind !== 'bust') this.pedestals.set(artKind, ped);
      } else if (b.size.y <= 0.6 && b.size.x >= 2.5) {
        custom = createGalleryBenchModel(b.size);
      } else if (b.pos.x < -8 && b.pos.z > 8 && b.size.y <= 1.0) {
        custom = createDesk(b.size);
        custom.rotation.y = Math.PI;
      } else if (b.pos.x > -2 && b.pos.x < 6 && b.pos.z < -5 && b.size.x >= 2.0) {
        custom = createTellerCounter(b.size);
      } else if (b.pos.x < -10 && b.pos.z < -9 && b.size.x >= 4) {
        custom = createSafeDepositWallModel(b.size);
      } else if (b.pos.x > 16.5 && b.pos.z < -5 && b.size.y >= 1.8) {
        this.irBypassCabinet = createBypassCabinetModel({ x: b.size.z, y: b.size.y, z: Math.max(0.3, b.size.x - 0.14) });
        custom = this.irBypassCabinet.group;
        custom.rotation.y = -Math.PI / 2;
      } else if (b.pos.x > 12 && b.pos.z < -10 && b.size.x >= 3) {
        custom = createSecurityConsole(b.size);
      } else if (b.pos.x > 16 && b.size.y >= 1.8) {
        custom = createServerRack(b.size.z, b.size.y, b.size.x);
      }
    } else if (b.kind === 'prop' && isMuenzamt) {
      if (Math.abs(b.size.x - 2.2) < 0.2 && Math.abs(b.size.y - 2.5) < 0.2) {
        const sp = createStampPressModel(b.size);
        this.stampPresses.push(sp);
        custom = sp.group;
      } else if (b.size.x >= 8 && b.size.y <= 1.1) {
        this.conveyorBelt = createConveyorBeltModel(b.size);
        custom = this.conveyorBelt.group;
      } else if (b.pos.x > 12 && b.pos.z > 8 && b.size.x >= 3.5) {
        custom = createGoldPalletModel(b.size);
      } else if (b.pos.x > 10 && b.pos.z < -10 && b.size.x >= 4) {
        custom = createSecurityConsole(b.size);
      } else if (b.pos.x < -18 && b.pos.z < -4 && b.size.z >= 4) {
        custom = createCabinet({ x: b.size.z, y: b.size.y, z: b.size.x });
        custom.rotation.y = Math.PI / 2;
      } else if (b.pos.x < -13 && b.pos.z > 0 && b.pos.z < 5 && b.size.y <= 1.0) {
        custom = createDesk(b.size);
      } else if (b.pos.z > 12 && b.size.x >= 4) {
        custom = createVaultShelf({ x: b.size.z, y: b.size.y, z: b.size.x });
        custom.rotation.y = Math.PI / 2;
      }
    } else if (b.kind === 'prop' && isReserve) {
      if (b.pos.x < 0 && b.pos.z < -12 && b.size.y >= 2.2) {
        this.ventilation = createVentilationUnit(b.size);
        custom = this.ventilation.group;
      } else if (b.pos.x < 0 && b.pos.z > 12 && b.size.x >= 5) {
        // Reihe aus sechs Schränken; der Bausatz steht mit dem Ursprung auf dem Boden
        const row = new THREE.Group();
        const n = Math.round(b.size.x);
        for (let i = 0; i < n; i++) {
          const rack = createServerRack(b.size.x / n - 0.03, b.size.y, b.size.z - 0.04);
          rack.position.set(((i + 0.5) / n - 0.5) * b.size.x, -b.size.y / 2, 0);
          rack.rotation.y = Math.PI;
          row.add(rack);
        }
        custom = row;
      } else if (b.pos.x > 12 && b.pos.z < -12 && b.size.x >= 4) {
        custom = createSecurityConsole(b.size);
      } else if (b.pos.x > 22 && b.size.z >= 8) {
        custom = createReserveGoldRackModel(b.size);
      } else if (b.pos.x < -12 && b.pos.z > 10 && b.size.y <= 1.0) {
        custom = createDesk(b.size);
      } else if (b.pos.x < -12 && b.pos.z < -8 && b.size.x >= 3.5) {
        custom = createTellerCounter(b.size);
      } else if (b.size.y <= 0.6 && b.size.x >= 2.5) {
        custom = createGalleryBenchModel(b.size);
      }
    } else if (b.kind === 'prop' && isLindenhof) {
      if (b.pos.x > 9 && b.pos.z > 11 && b.size.x >= 3) {
        this.monitorWall = createMonitorWallModel(b.size);
        custom = this.monitorWall.group;
      } else if (b.pos.x > 9 && b.pos.z > 9.5 && b.size.x >= 3 && b.size.y <= 1.0) {
        custom = createSecurityConsole(b.size);
      } else if (b.pos.x > 8 && b.pos.z < 0 && b.size.y <= 1.0) {
        custom = createDesk(b.size);
      } else if (b.pos.x > 12 && b.pos.z < -8 && b.size.y >= 1.5) {
        const card = this.mission.interactables.find((i) => i.id === 'keycard');
        custom = createCabinet(b.size, card && card.pos.x > 11 && card.pos.z <= -8 ? CARD_DRAWER : undefined);
      } else if (b.pos.x < 0 && Math.abs(b.pos.z) < 1.5 && b.size.y <= 1.4) {
        custom = createTellerCounter(b.size);
      } else if (b.pos.x < -10 && b.pos.z < -2 && b.size.y <= 1.2) {
        custom = createWaitingBench(b.size);
      } else if (b.size.y >= 2.5 && b.size.x <= 1.1 && b.size.z <= 1.1) {
        custom = createColumn(b.size);
      } else if (Math.abs(b.pos.x) > 3.5 && b.pos.z > 4 && b.size.z >= 4) {
        custom = createVaultShelf(b.size);
      }
    }

    const isStaticBlock = (!b.id || b.id.startsWith('roadFloor')) && b.kind !== 'door' && b.kind !== 'vaultDoor';
    const isDynamicCustom =
      custom !== null &&
      (custom === this.getawayVan?.group ||
        custom === this.bypassCabinet?.group ||
        custom === this.irBypassCabinet?.group ||
        custom === this.harborCrane?.group ||
        custom === this.dataCoreVisual?.group ||
        custom === this.conveyorBelt?.group ||
        custom === this.ventilation?.group ||
        custom === this.monitorWall?.group ||
        this.stampPresses.some((sp) => sp.group === custom));

    if (custom) {
      custom.position.set(b.pos.x, b.pos.y, b.pos.z);
      if (isStaticBlock && !isDynamicCustom) {
        this.staticStageGroup.add(custom);
      } else {
        this.scene.add(custom);
      }
      if (b.id) {
        this.blockMeshes.set(b.id, custom);
        this.blockMeta.set(b.id, b);
      }
      return;
    }

    if (b.kind === 'wall' && (b.id?.startsWith('roadBoundary') || b.id?.startsWith('roadVoid'))) {
      return; // Unsichtbare Kollision am offenen Straßenrand (A60)
    }

    if (b.kind === 'door' && (b.id === 'mainDoor' || b.id === 'sideDoor')) {
      const way = this.mission.police?.ways?.find((w) => w.door === b.id);
      const out = b.size.x >= b.size.z ? Math.sign((way?.from.z ?? 1) - b.pos.z) : Math.sign((way?.from.x ?? 1) - b.pos.x);
      const vis = createEntranceDoor(b, out || 1, materialForBlock({ ...b, kind: 'wall' }, this.mission.id));
      vis.group.traverse((o) => (o.userData.noBatch = true));
      this.staticStageGroup.add(vis.frame);
      this.scene.add(vis.group);
      this.entranceDoors.set(b.id, vis);
      this.blockMeshes.set(b.id, vis.group);
      this.blockMeta.set(b.id, b);
      return;
    }

    if (b.kind === 'wall' && b.look === 'open') {
      const openGroup = buildOpenPerimeterMesh(b, this.mission.id);
      if (isStaticBlock) this.staticStageGroup.add(openGroup);
      else this.scene.add(openGroup);
      if (b.id) {
        this.blockMeshes.set(b.id, openGroup);
        this.blockMeta.set(b.id, b);
      }
      return;
    }

    if (b.kind === 'wall' && b.look === 'glass') {
      const glassGroup = buildGlassFacadeMesh(b, this.mission.id);
      if (isStaticBlock) this.staticStageGroup.add(glassGroup);
      else this.scene.add(glassGroup);
      if (b.id) {
        this.blockMeshes.set(b.id, glassGroup);
        this.blockMeta.set(b.id, b);
      }
      return;
    }

    let sx = b.kind === 'door' && b.size.x > b.size.z ? b.size.x - 0.02 : b.size.x;
    let sy = b.kind === 'door' ? b.size.y - 0.02 : b.size.y;
    let sz = b.kind === 'door' && b.size.z > b.size.x ? b.size.z - 0.02 : b.size.z;
    let py = b.pos.y;

    if (b.kind === 'wall') {
      if (sx >= sz) sx = Math.max(0.05, sx - 0.002);
      else sz = Math.max(0.05, sz - 0.002);
      const dh = (blockIndex % 7) * 0.0005 + Math.floor(blockIndex / 7) * 0.00017;
      sy += dh;
      py += dh / 2;
    } else if (b.kind === 'floor' && blockIndex > 0) {
      py -= 0.002;
    } else if (b.kind === 'prop') {
      sx = Math.max(0.05, sx - 0.01);
      sz = Math.max(0.05, sz - 0.01);
    }

    const geo = new THREE.BoxGeometry(sx, sy, sz);
    let mat: THREE.MeshStandardMaterial;
    if (isStaticBlock) {
      const { variant, rx, ry } = blockVariantAndRepeat(b, this.mission.id);
      scaleGeometryUv(geo, rx, ry);
      mat = getMaterial(variant, 1, 1);
    } else {
      mat = materialForBlock(b, this.mission.id);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.pos.x, py, b.pos.z);
    const keepShadow = b.kind === 'wall' || b.kind === 'door' || b.kind === 'vaultDoor' || (b.kind === 'prop' && b.size.y >= 1.5);
    mesh.castShadow = keepShadow;
    if (keepShadow) mesh.userData.keepShadow = true;
    mesh.receiveShadow = true;
    if (b.kind === 'door' && b.id !== 'vaultDoor' && b.id !== 'codeDoor' && b.id !== 'thermiteDoor' && b.id !== 'vaultGate') {
      // Heller Kontrast-Türrahmen beidseits außerhalb der lichten Öffnung (nie im Weg des Türblatts!)
      const alongX = b.size.x >= b.size.z;
      const span = alongX ? b.size.x : b.size.z;
      const thick = alongX ? b.size.z : b.size.x;
      const steel = b.id === 'secDoor' || b.surface === 'security';
      const frameColor = steel ? 0x8796aa : 0xa68560;
      const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.48, metalness: steel ? 0.55 : 0.12 });
      const jambGeo = new THREE.BoxGeometry(alongX ? 0.05 : thick + 0.16, b.size.y, alongX ? thick + 0.16 : 0.05);
      for (const sgn of [-1, 1] as const) {
        const jamb = new THREE.Mesh(jambGeo, frameMat);
        jamb.position.set(
          b.pos.x + (alongX ? sgn * (span / 2 + 0.025) : 0),
          b.pos.y,
          b.pos.z + (alongX ? 0 : sgn * (span / 2 + 0.025)),
        );
        this.staticStageGroup.add(jamb);
      }
      const header = new THREE.Mesh(
        new THREE.BoxGeometry(alongX ? span + 0.1 : thick + 0.16, 0.07, alongX ? thick + 0.16 : span + 0.1),
        frameMat,
      );
      header.position.set(b.pos.x, b.pos.y + b.size.y / 2 + 0.015, b.pos.z);
      this.staticStageGroup.add(header);
    }

    if (isStaticBlock) {
      this.staticStageGroup.add(mesh);
    } else {
      this.scene.add(mesh);
    }
    if (b.id) {
      this.blockMeshes.set(b.id, mesh);
      this.blockMeta.set(b.id, b);
    }
  }

  /** Aufgeschwenktes Tresortürblatt steht jetzt fest im Raum. */
  addVaultLeaf(b: Block): void {
    this.occlusion.addBlock(b);
    this.rest.add(b);
  }

  removeBlock(id: string): void {
    this.occlusion.removeBlock(id);
    const block = this.mission.blocks.find((b) => b.id === id);
    if (block) this.rest.open(block, block.kind === 'door' && !block.vault && !/slide|roll|shutter|gate|schieb|gitter/i.test(id));
    const obj = this.blockMeshes.get(id);
    if (!obj) return;
    const meta = this.blockMeta.get(id);
    const vaultVis = this.vaultDoors.get(id);
    this.blockMeshes.delete(id);
    this.blockMeta.delete(id);
    this.vaultDoors.delete(id);
    this.shutters.delete(id);

    const entrance = this.entranceDoors.get(id);
    if (entrance) {
      entrance.breach();
      return;
    }

    // Tresortür über VaultDoorVisual: 4 Bolzen fahren sequenziell ein, dann 3-s-Drehung um Scharnier!
    if (vaultVis) {
      this.doorLeaves.add(id, vaultVis.leaf, { opaque: true, knob: vaultVis.wheel });
      vaultVis.triggerOpen();
      this.openingVaults.add(vaultVis);
      return;
    }

    // Türen schwingen 0,5 s (easeOutCubic) auf, Schiebetüren gleiten, generische Tresortüren 3 s (A43)
    if (meta && (meta.kind === 'door' || meta.kind === 'vaultDoor')) {
      const alongX = meta.size.x >= meta.size.z;
      const lowerId = (meta.id ?? '').toLowerCase();
      const isSlide =
        lowerId.includes('slide') ||
        lowerId.includes('roll') ||
        lowerId.includes('shutter') ||
        lowerId.includes('gate') ||
        lowerId.includes('schieb') ||
        lowerId.includes('gitter');
      if (isSlide && obj instanceof THREE.Group) {
        const axis = alongX ? 'x' : 'z';
        const span = alongX ? meta.size.x : meta.size.z;
        const startCoord = axis === 'x' ? obj.position.x : obj.position.z;
        this.openingDoors.push({
          pivot: obj,
          targetAngle: 0,
          progress: 0,
          duration: 0.65,
          slideAxis: axis,
          startCoord,
          slideDelta: span * 0.98,
        });
        return;
      }
      if (isSlide) {
        const wrap = new THREE.Group();
        wrap.position.set(meta.pos.x, meta.pos.y, meta.pos.z);
        this.scene.remove(obj);
        obj.position.set(0, 0, 0);
        wrap.add(obj);
        this.scene.add(wrap);
        const axis = alongX ? 'x' : 'z';
        const span = alongX ? meta.size.x : meta.size.z;
        this.openingDoors.push({
          pivot: wrap,
          targetAngle: 0,
          progress: 0,
          duration: 0.65,
          slideAxis: axis,
          startCoord: axis === 'x' ? meta.pos.x : meta.pos.z,
          slideDelta: span * 0.98,
        });
        return;
      }
      const pivotX = alongX ? meta.pos.x - meta.size.x / 2 : meta.pos.x;
      const pivotZ = alongX ? meta.pos.z : meta.pos.z - meta.size.z / 2;
      const pivot = new THREE.Group();
      pivot.position.set(pivotX, meta.pos.y, pivotZ);
      this.scene.remove(obj);
      obj.position.set(meta.pos.x - pivotX, 0, meta.pos.z - pivotZ);
      pivot.add(obj);
      this.scene.add(pivot);
      this.doorLeaves.add(id, pivot, { opaque: meta.kind === 'vaultDoor' });
      this.openingDoors.push({
        pivot,
        targetAngle: meta.vault ? -Math.PI * 0.5 : -Math.PI * 0.52,
        progress: 0,
        duration: meta.vault ? 3.0 : 0.5,
      });
      return;
    }

    this.scene.remove(obj);
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) child.geometry.dispose();
    });
  }

  hideMarker(id: string): void {
    if (id === 'statuette' || id === 'vase') {
      this.pedestals.get(id)?.hideArtifact();
    }
    if (id === 'painting' && this.mainPainting) {
      // Rahmen bleibt hängen (mit Fälschung oder leer), nicht komplett ausblenden!
      return;
    }
    const m = this.markers.get(id);
    if (m) m.visible = false;
  }

  /** Marker wieder zeigen (Interaktion erst später verfügbar, z. B. nach dem Konvoi-Halt). */
  showMarker(id: string): void {
    const m = this.markers.get(id);
    if (m) m.visible = true;
  }

  syncGuards(guards: readonly Guard[], camera: THREE.Camera): void {
    activeCameraRef = camera;
    const now = performance.now();
    const isLoud = this.boundSession?.status === 'loud';
    const activePagerGuardId =
      this.boundSession?.pager && !this.boundSession.pager.answered ? this.boundSession.pager.guardId : null;

    const carriedBodyIds = new Set<string>();
    if (this.boundSession) {
      for (const op of this.boundSession.operatives) {
        if (op.carriedBody) carriedBodyIds.add(op.carriedBody);
      }
    }
    const aliveIds = new Set<string>();
    for (const g of guards) {
      aliveIds.add(g.id);
      let v = this.guardVisuals.get(g.id);
      if (!v) {
        const hasBadge = Boolean(this.mission.guards.find((x) => x.id === g.id)?.badge);
        v = createGuard(g, this.scene, hasBadge, {
          missionId: this.mission.id,
          index: this.guardSpawnIndex++,
          usedKeys: this.usedGuardKeys,
        });
        this.guardVisuals.set(g.id, v);
      }
      if (carriedBodyIds.has(g.id)) {
        v.setCarried(true);
      } else {
        v.setCarried(false);
        v.sync(g, camera, this.occlusion, g.id === activePagerGuardId, now, isLoud);
        if (!g.conscious) this.rest.apply(g.id, v.root);
        const marked = this.boundSession?.scouted.has(g.id) ?? false;
        if (marked) v.markScouted();
        v.root.visible = marked || this.wallCulling.visible(g.id, camera.position, g.pos, now / 1000);
      }
    }
    // Wachen, die beim Schichtwechsel die Mission verlassen haben, sauber abbauen
    for (const [id, v] of this.guardVisuals) {
      if (!aliveIds.has(id)) {
        v.dispose(this.scene);
        this.guardVisuals.delete(id);
      }
    }
  }

  syncSession(session: HeistSession, camera: THREE.Camera): void {
    this.boundSession = session;
    activeCameraRef = camera;
    const now = performance.now();
    const rawDtSec = (now - this.lastSyncMs) / 1000;
    const dt = Math.min(0.1, Math.max(0.001, rawDtSec));
    this.lastSyncMs = now;
    const autoNextQuality = evaluateFpsDowngrade(
      this.fpsDowngradeTracker,
      rawDtSec,
      this.quality.level,
      now,
      getLastManualQualityChangeMs(),
    );
    if (autoNextQuality) {
      setQualityLevel(autoNextQuality, { auto: true });
    }
    const isLoud = session.status === 'loud';

    // 1) Stromausfall-Beleuchtung & sanfter 0,6-s-Alarm-Übergang (Rundumleuchten + 65 % Hauptlicht + 1-Hz-Rotlicht)
    const alarmState = this.alarmBeacons.update(dt, isLoud, now / 1000);
    const alarmDim = 1 - 0.1 * alarmState.blend; // Raumlicht bleibt an, der Alarm setzt nur Akzente

    if (session.powerOn !== this.lastPowerOn) {
      this.lastPowerOn = session.powerOn;
      this.powerBox?.setPower(session.powerOn);
      this.tunnelDecor?.setPower(session.powerOn);
      this.lightCones.setPower(session.powerOn);
      setFurniturePower(session.powerOn);
      for (const z of this.zoneLights) {
        if (!z.powered) continue;
        const isLit = z.level >= 0.25;
        if (session.powerOn) {
          z.light.color.setHex(z.baseColor);
          this.setZoneDiffuserColor(z, isLit ? z.baseColor : 0x161c24, isLit ? z.baseEmissiveIntensity : 0);
          this.setZonePoolColor(z.poolIndex, z.baseColor, z.basePoolOpacity, isLit);
        } else if (z.emergencyRole) {
          z.light.color.setHex(0xef4444);
          z.light.visible = true;
          this.setZoneDiffuserColor(z, 0xef4444, 0.85);
          this.setZonePoolColor(z.poolIndex, 0xef4444, 0.075, true);
        } else {
          z.light.intensity = 0;
          this.setZoneDiffuserColor(z, 0x090c11, 0);
          this.setZonePoolColor(z.poolIndex, 0, 0, false);
        }
      }
    }
    if (session.powerOn) {
      for (let i = 0; i < this.zoneLights.length; i++) {
        const z = this.zoneLights[i];
        if (!z.powered) continue;
        if (i !== this.flickerZoneIdx) {
          z.light.intensity = z.baseIntensity * alarmDim;
          this.setZonePoolColor(z.poolIndex, z.baseColor, z.basePoolOpacity * alarmDim, z.level >= 0.25);
        }
      }
      for (const vf of this.visualFillLights) {
        vf.light.intensity = vf.baseIntensity * alarmDim;
      }
    } else {
      const deepBoost =
        this.mission.id === 'm05-vandenberg' ||
        this.mission.id === 'm10-reserve' ||
        this.mission.id === 'm06-coldvault' ||
        this.mission.id === 'm07-mirage';
      for (const z of this.zoneLights) {
        if (z.powered && z.emergencyRole) {
          z.light.intensity = Math.max(deepBoost ? 4.4 : 2.8, z.baseIntensity * 0.32);
        }
      }
      for (const vf of this.visualFillLights) {
        vf.light.intensity = vf.baseIntensity * (deepBoost ? 0.32 : 0.14);
      }
    }
    // Alarm-Grundlicht: im Erdgeschoss über der Halle, in anderen Etagen beim Spieler
    if (this.mission.storeys) {
      const y = groundAt(camera.position);
      this.alarmPulseLight.position.set(y ? camera.position.x : 0, y + 2.85, y ? camera.position.z : 0);
    }
    this.lightCones.update(dt, now / 1000, camera.position);
    this.livingEnv.update(dt, session.elapsed, session.powerOn);
    this.outsideWorld?.update(dt, now, session.police.active);
    this.tunnelDecor?.update(
      dt, now, session.powerOn,
      session.status !== 'loud' && !session.convoy?.stripDeployed,
      session.operatives.map((o) => o.pos),
    );
    updateAnimatedMonitors(now, session.powerOn);
    updateAnimatedServerLeds(now, session.powerOn);

    // 1x Leuchtstoffröhre pro Mission mit unregelmäßigen 2-3 Aus-Blitzen alle 8–20 s (A42)
    if (session.powerOn && this.flickerZoneIdx >= 0) {
      const fz = this.zoneLights[this.flickerZoneIdx];
      let mult = 1;
      if (this.flickerBurst > 0) {
        this.flickerBurst = Math.max(0, this.flickerBurst - dt);
        mult = Math.sin(now * 0.095) > 0.2 ? 0.14 : 1;
      } else if (session.elapsed >= this.flickerNextAt) {
        this.flickerBurst = 0.28 + (now % 140) * 0.001;
        this.flickerNextAt = session.elapsed + 8 + ((now % 12000) / 1000);
      }
      fz.light.intensity = fz.baseIntensity * mult * alarmDim;
      this.setZoneDiffuserColor(fz, fz.baseColor, fz.baseEmissiveIntensity * mult * (1 - 0.2 * alarmState.blend));
      this.setZonePoolColor(fz.poolIndex, fz.baseColor, fz.basePoolOpacity * mult * alarmDim, fz.level >= 0.25);
    }
    const emLevel = session.mission.emergencyLight ?? 0.08;
    const baseHemi = session.powerOn
      ? (2.4 + this.atmosphere.hemiBase * 1.15 + session.mission.ambientLight * 0.45) * alarmDim // immer heller als bei Stromausfall
      : 2.25 + emLevel * 1.0 + this.atmosphere.hemiBase * 0.42; // Notlicht: dunkel, aber Wände, Türen und Wege ≥ 28 lesbar
    // Sanfter rötlicher Füllicht-Anteil + 1-Hz-Puls (±15 %) im Alarm
    this.hemiLight.intensity = baseHemi + alarmState.blend * 0.05;
    this.hemiLight.color.setHex(session.powerOn ? this.atmosphere.hemiSky : 0x9db4d6).lerp(new THREE.Color(0xd94848), alarmState.blend * 0.1);
    this.hemiLight.groundColor.setHex(session.powerOn ? this.atmosphere.hemiGround : 0x2f394b);
    this.moonFill.intensity =
      (session.powerOn ? Math.max(0.92, this.atmosphere.moonIntensity * 1.35) : 0.85 + this.atmosphere.hemiBase * 0.28) *
        alarmDim +
      alarmState.blend * 0.12;
    this.scene.environmentIntensity = session.powerOn
      ? Math.max(0.85, this.atmosphere.envIntensity * 1.12) * alarmDim + alarmState.blend * 0.14
      : 0.86;

    // 1b) Flüssige Tür-, Schiebetür- & Tresortür-Öffnungsanimationen (A43)
    for (const d of this.openingDoors) {
      if (d.progress < 1) {
        d.progress = Math.min(1, d.progress + dt / d.duration);
        const t = d.progress;
        const ease = 1 - Math.pow(1 - t, 3);
        if (d.slideAxis && d.startCoord !== undefined && d.slideDelta !== undefined) {
          if (d.slideAxis === 'x') d.pivot.position.x = d.startCoord + d.slideDelta * ease;
          else d.pivot.position.z = d.startCoord + d.slideDelta * ease;
        } else {
          const overshoot = Math.sin(t * Math.PI) * (1 - t) * 0.05;
          d.pivot.rotation.y = d.targetAngle * (ease + overshoot);
        }
      }
    }
    for (const vd of this.openingVaults) {
      vd.updateOpen(dt);
    }

    // 2) Laser-Lichtschranken
    for (const l of session.lasers) {
      let lv = this.laserVisuals.get(l.id);
      if (!lv) {
        lv = createLaserVisual(l, this.scene);
        this.laserVisuals.set(l.id, lv);
      }
      lv.setActive(l.active, now);
    }

    // 3) Bohrer, Schneidbrenner, Thermit & aufgebohrte Schließfächer
    this.torchSparkTimer -= dt;
    for (const d of session.drills) {
      const isThermite = d.cfg.noiseRadius >= 14;
      const isTorch = !isThermite && d.cfg.jamMin > 1000;
      let dv = this.drillVisuals.get(d.id);
      if (!dv) {
        dv = new DrillVisual(d, this.scene);
        this.drillVisuals.set(d.id, dv);
      }
      dv.sync(d, camera, now);
      if ((isTorch || isThermite) && d.running && this.quality.enableSparks && this.torchSparkTimer <= 0) {
        this.torchSparkTimer = isThermite ? 0.032 : 0.045;
        const burst = isThermite ? 2 : 1;
        for (let i = 0; i < burst; i++) {
          const sp = this.sparkPool[this.sparkCursor];
          this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL_SIZE;
          sp.mesh.material = isThermite && i === 0 ? sparkMatHit : sparkMatWall;
          sp.mesh.position.set(
            d.pos.x + (Math.random() - 0.5) * 0.45,
            d.pos.y + (Math.random() - 0.5) * 0.55,
            d.pos.z + (Math.random() - 0.5) * 0.45,
          );
          sp.mesh.scale.setScalar(isThermite ? 1.85 : 1.35);
          sp.vx = (Math.random() - 0.5) * 3.2;
          sp.vy = 1.2 + Math.random() * 2.5;
          sp.vz = (Math.random() - 0.5) * 3.2;
          sp.mesh.visible = true;
          sp.life = isThermite ? 0.28 : 0.22;
          sp.maxLife = isThermite ? 0.28 : 0.22;
        }
      }
      if (d.done && !this.drilledSafes.has(d.id)) {
        this.drilledSafes.add(d.id);
        if (isThermite) this.scene.add(createThermiteBreachGlow(d.pos));
        else if (!isTorch) this.scene.add(createDrilledSafeOverlay(d.pos));
      }
    }

    // 3b) Konvoi-Fahrzeuge, Nagelband & Störsender (Mission 2)
    if (session.convoy) {
      this.spikeStrip?.setDeployed(session.convoy.stripDeployed);
      const rearCutDone = session.completed.has('cut');
      for (const v of session.convoy.vehicles) {
        let cv = this.convoyVehicles.get(v.id);
        if (!cv) {
          cv = createConvoyVehicleModel(v.spawn.kind, v.spawn.length);
          this.scene.add(cv.group);
          this.convoyVehicles.set(v.id, cv);
        }
        cv.sync(v, now, rearCutDone);
        // Reifenplatzer-Funken beim Abbremsen am Nagelband
        if (v.state === 'braking' && this.quality.enableSparks && Math.random() < 0.45) {
          const sp = this.sparkPool[this.sparkCursor];
          this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL_SIZE;
          sp.mesh.material = sparkMatWall;
          sp.mesh.position.set(
            v.pos.x + (Math.random() > 0.5 ? 0.95 : -0.95),
            0.14 + Math.random() * 0.25,
            v.pos.z + (Math.random() - 0.5) * 1.4,
          );
          sp.mesh.scale.setScalar(1.2);
          sp.vx = (Math.random() - 0.5) * 2.8;
          sp.vy = 1.1 + Math.random() * 1.8;
          sp.vz = -1.6 - Math.random() * 2.0;
          sp.mesh.visible = true;
          sp.life = 0.22;
          sp.maxLife = 0.22;
        }
      }
    }
    this.jammerVisual?.setActive(session.jamDelay > 0, now);

    // 3c) Universelle Sweeper (Suchscheinwerfer, Drohnen, Wärmesensoren, IR-Bewegungsmelder)
    for (const sw of session.sweepers) {
      let sv = this.sweeperVisuals.get(sw.id);
      if (!sv) {
        sv = createSweeperVisual(sw);
        this.scene.add(sv.group);
        this.sweeperVisuals.set(sw.id, sv);
      }
      sv.sync(sw, now);
    }

    // 3d) Lockdown-Rollgitter & Hauptgemälde-Alarmkontakt
    for (const sh of this.shutters.values()) {
      sh.setClosed(this.lockdownActive || isLoud, dt);
    }
    if (this.mainPainting) {
      const taken = session.completed.has('art');
      this.mainPainting.setSensorArmed(session.sensorsActive.has('rahmen'), this.forgerySwapped, taken);
    }

    // 3e) Münzamt Nord: stampfende Pressen & Förderband
    if (this.stampPresses.length > 0 || this.conveyorBelt) {
      const pressesOn = session.sensorsActive.has('pressen') && session.powerOn;
      for (let i = 0; i < this.stampPresses.length; i++) {
        this.stampPresses[i].update(pressesOn, now, i * 0.25);
      }
      this.conveyorBelt?.update(pressesOn, dt);
    }

    // 3f) Bundesreserve: Lüftungsspülung & freigeschaltete Zusatz-Fluchtwege (Kanal / Helikopter)
    this.ventilation?.sync(session.inventory.has('airflow'), now);
    if (this.escapeRouteVisuals.length > 0) {
      const activeIds = new Set(session.activeRoutes().map((r) => r.id));
      for (const rv of this.escapeRouteVisuals) {
        rv.sync(activeIds.has(rv.id), now);
      }
    }

    // 3g) Missionen 3–6: Vitrinen-Sensoren, Hafenboot & Kran, Biometrie & Zwei-Schlüssel, Datenkern
    if (this.glassCases.size > 0 || this.bypassCabinet) {
      const armed = session.sensorsActive.has('vitrinen');
      for (const gc of this.glassCases.values()) gc.setSensorArmed(armed, now);
      this.bypassCabinet?.setBypassed(!armed, now);
    }
    if (this.irBypassCabinet) {
      const irBypassed = session.completed.has('ir') || session.sweepers.every((sw) => !sw.active);
      this.irBypassCabinet.setBypassed(irBypassed, now);
    }
    this.sektor4Decor?.update(now);
    if (this.harborCrane) {
      const craneDone = session.completed.has('crane');
      this.harborCrane.setMoved(craneDone, dt);
      if (craneDone && !this.placedBoxSpawned) {
        this.placedBoxSpawned = true;
        const pb = this.mission.blocks.find((b) => b.id === 'placedBox');
        if (pb) {
          const placedMesh = createShippingContainerModel(pb.size, 3);
          placedMesh.position.set(pb.pos.x, pb.pos.y, pb.pos.z);
          this.scene.add(placedMesh);
          this.blockMeshes.set('placedBox', placedMesh);
        }
      }
    }
    if (this.bioScanner) {
      this.bioScanner.setUnlocked(!this.blockMeshes.has('bioDoor'), now);
    }
    if (this.dualKeyVisuals.size > 0) {
      const vaultOpen = !this.blockMeshes.has('vaultDoor');
      const dk = session.dualKeys.get('tresor');
      for (const [id, vis] of this.dualKeyVisuals) {
        if (vaultOpen) vis.setState('open', now);
        else if (dk && dk.turned.has(id)) vis.setState('turned', now);
        else if (dk && dk.remaining > 0) vis.setState('window', now);
        else vis.setState('idle', now);
      }
    }
    if (this.dataCoreVisual) {
      this.dataCoreVisual.update(now, session.completed.has('data'));
    }

    // 4) Polizei: Streifenwagen vor den Eingängen, dann die Einheiten
    this.policeCars.update(session, now);
    // Zuletzt, wenn alle Lichter dieses Bildes feststehen
    this.lightKeeper.update(camera.position, dt);
    for (const d of this.entranceDoors.values()) d.update(now);
    for (const u of session.police.units) {
      let pv = this.policeVisuals.get(u.id);
      if (!pv) {
        pv = createPoliceUnit(u, this.scene, {
          missionId: this.mission.id,
          index: this.policeSpawnIndex++,
        });
        this.policeVisuals.set(u.id, pv);
      }
      pv.sync(u, camera, now);
      if (u.state === 'down') this.rest.apply(u.id, pv.root);
      pv.root.visible = this.wallCulling.visible(u.id, camera.position, u.pos, now / 1000);
    }

    // 5) Zivilisten
    for (const c of session.civilians) {
      let cv = this.civilianVisuals.get(c.id);
      if (!cv) {
        cv = createCivilian(c, this.scene, {
          missionId: this.mission.id,
          index: this.civSpawnIndex++,
          usedKeys: this.usedCivKeys,
        });
        this.civilianVisuals.set(c.id, cv);
      }
      cv.sync(c, now, camera.position);
      if (c.state === 'down') this.rest.apply(c.id, cv.root);
      if (!this.wallCulling.visible(`civ:${c.id}`, camera.position, c.pos, now / 1000)) cv.root.visible = false;
    }

    // 5b) KI-Komplizin Mara (ab Mission 5)
    if (session.crew) {
      if (!this.companionVisual) {
        this.companionVisual = createCompanion(session.crew, this.scene);
      }
      this.companionVisual.sync(session.crew, camera, now);
    } else if (this.companionVisual) {
      this.companionVisual.dispose(this.scene);
      this.companionVisual = null;
    }

    // 5c) Koop-Mitspieler (A34: echte Crew-Modelle aus session.operatives ohne eigenen viewIndex)
    const activeOps = new Set<number>();
    if (session.operatives.length > 1) {
      for (const op of session.operatives) {
        if (op.index === session.viewIndex || op.gone) continue;
        activeOps.add(op.index);
        let ov = this.operativeVisuals.get(op.index);
        if (!ov) {
          ov = createOperativeVisual(op, this.scene);
          this.operativeVisuals.set(op.index, ov);
        }
        ov.sync(op, camera, now, resolveOperativeWeaponBuild(session, op.index));
      }
    }
    for (const [idx, ov] of this.operativeVisuals) {
      if (!activeOps.has(idx)) {
        ov.dispose(this.scene);
        this.operativeVisuals.delete(idx);
      }
    }

    // 6) Aktive Blendgranaten
    while (this.flashbangPool.length < session.flashbangs.length) {
      const m = createFlashbangModel();
      this.scene.add(m);
      this.flashbangPool.push(m);
    }
    for (let i = 0; i < this.flashbangPool.length; i++) {
      const m = this.flashbangPool[i];
      if (i < session.flashbangs.length) {
        const f = session.flashbangs[i];
        m.visible = true;
        m.position.set(f.pos.x, groundAt(f.pos) + 0.02, f.pos.z);
        m.rotation.y = now * 0.01;
      } else {
        m.visible = false;
      }
    }

    // 7) Kameras (Sichtkegel im Status 'loud' ausgeblendet → klare Sicht & bessere FPS!)
    let anyCamOnline = false;
    for (const c of session.cameras) {
      if (c.state !== 'off') anyCamOnline = true;
      let v = this.cameraVisuals.get(c.id);
      if (!v) {
        v = createSecurityCamera(c, this.scene);
        this.cameraVisuals.set(c.id, v);
      }
      v.sync(c, this.occlusion, now, isLoud, session.powerOn, camera);
      v.mark.visible = session.scouted.has(c.id);
    }
    const screensActive = anyCamOnline && session.powerOn;
    if (this.monitorWall && (screensActive !== this.monitorsOnline || session.powerOn !== this.monitorsPowered)) {
      this.monitorsOnline = screensActive;
      this.monitorsPowered = session.powerOn;
      this.monitorWall.setOnline(screensActive, session.powerOn);
    }

    // 8) Beutetaschen in der Welt
    const seen = new Set<string>();
    for (const b of session.bags) {
      seen.add(b.id);
      let m = this.bagMeshes.get(b.id);
      if (!m) {
        m = createLootBagModel(b.kind);
        this.bagMeshes.set(b.id, m);
        this.scene.add(m);
      }
      m.position.set(b.pos.x, groundAt(b.pos) + 0.01, b.pos.z);
    }
    for (const [id, m] of this.bagMeshes) {
      if (!seen.has(id)) {
        this.scene.remove(m);
        this.bagMeshes.delete(id);
      }
    }

    this.cartVisuals ??= new CartVisuals(this.scene, this.physics);
    this.cartVisuals.sync(session.carts, session.viewIndex, camera.position, dt);

    // 9) Bewegung, Tragetasche & Pistole
    let moveDist = 0;
    if (this.lastCamInit) {
      moveDist = Math.hypot(camera.position.x - this.lastCamX, camera.position.z - this.lastCamZ);
    }
    this.lastCamX = camera.position.x;
    this.lastCamZ = camera.position.z;
    this.lastCamInit = true;

    this.carriedRig?.sync(session.carried ? session.carried.kind : null, moveDist);
    this.carriedBodyRig?.sync(Boolean(session.carriedBody), moveDist);
    const eyeOver = camera.position.y - groundAt(camera.position);
    const isCrouching = eyeOver < 1.32;
    this.interactPulseTimer = Math.max(0, this.interactPulseTimer - dt);
    const localOp = session.operatives[session.viewIndex];
    const isInteracting = Boolean(
      this.interactPulseTimer > 0 || (localOp && localOp.hold.targetId !== null && localOp.hold.progress > 0),
    );
    if (this.pistol) this.pistol.group.visible = !this.menuOpen;
    this.pistol?.setBuild(resolveOperativeWeaponBuild(session, session.viewIndex));
    const held = session.player;
    this.pistol?.update(dt, {
      moveDist,
      ammo: held.ammo,
      magazine: held.magazine,
      reloading: held.reloading,
      reloadTime: held.weapon.reloadTime,
      interval: held.weapon.interval,
      bagCarried: Boolean(session.carried || session.carriedBody),
      holstered: session.blendedIn || held.unarmed || !!session.cartOf(session.viewIndex),
      gadget: held.unarmed && !session.cartOf(session.viewIndex) ? this.gadget() : null,
      crouching: isCrouching,
      interacting: isInteracting,
      aiming: held.aiming,
      zoom: held.weapon.zoom ?? 1,
    });

    // 10) Pager-Licht
    const pager = session.pager;
    if (pager && !pager.answered) {
      const g = session.guards.find((x) => x.id === pager.guardId);
      const blink = Math.sin(now / 110) > 0;
      if (g) {
        this.pagerPointLight.position.set(g.pos.x, groundAt(g.pos) + 0.65, g.pos.z);
        this.pagerPointLight.intensity = blink ? 7.0 : 0.8;
        this.pagerPointLight.color.setHex(pager.timeLeft < 3 ? 0xff3b30 : 0xff9f1c);
      }
    } else {
      this.pagerPointLight.intensity = 0;
    }

    // 11) Alarm- & Notbeleuchtung: 1-Hz-Rötlich-Füllicht (±15 %) + hellere Notlicht-Schilder über 0,6-s-Übergang
    const powerOff = !session.powerOn;
    const sharpFlash = Math.pow(Math.max(0, Math.sin(now / 260)), 4);
    for (const fixture of this.emergencyFixtures) {
      if (isLoud || alarmState.blend > 0.1) fixture.color.setHex(sharpFlash > 0.25 ? 0xff453a : 0x7a1c1c);
      else if (powerOff) fixture.color.setHex(0xff3b30);
      else fixture.color.setHex(0x3ecf6e);
    }
    if (this.exitFaceMat) {
      this.exitFaceMat.emissiveIntensity = 0.55 + alarmState.blend * 0.95 * alarmState.pulse;
    }
    if (alarmState.blend > 0.01) {
      this.alarmPulseLight.color.setHex(0xff2e24);
      this.alarmPulseLight.intensity = 1.6 * alarmState.blend * alarmState.pulse;
    } else if (powerOff && this.mission.id !== 'm02-konvoi') {
      this.alarmPulseLight.color.setHex(0xef4444);
      this.alarmPulseLight.intensity = 2.1 + 0.4 * Math.sin(now / 700);
    } else {
      this.alarmPulseLight.intensity = 0;
    }
    if (this.pistol && !session.blendedIn && !held.unarmed && this.pistol.weapon.cls !== 'melee') {
      const mPos = this.pistol.getWorldMuzzlePos(new THREE.Vector3());
      this.combatVfx.setLocalMuzzlePos({ x: mPos.x, y: mPos.y, z: mPos.z });
    }
    for (const [id, left] of this.stunned) {
      const root = (this.guardVisuals.get(id) ?? this.policeVisuals.get(id))?.root;
      if (root && Math.floor(left * 11) !== Math.floor((left - dt) * 11)) this.combatVfx.spawnStunned({ x: root.position.x, y: root.position.y + 0.3 + Math.max(0, left - 1.2), z: root.position.z });
      if (left - dt <= 0) this.stunned.delete(id);
      else this.stunned.set(id, left - dt);
    }
    this.combatVfx.update(dt, camera);

    // 12) 3D-Fokus-Indikator auf dem aktuellen `frame.focus.target` (klar lesbar bei nahen Objekten!)
    this.syncFocusHighlight(camera, now);

    // 13) Zeitschloss-Anzeige an Tresortüren, Hinterausgang & Fluchtwagen
    for (const [id, vd] of this.vaultDoors) {
      const tl = session.timelocks.find((t) => t.id === id);
      vd.setTimelock(tl ? tl.remaining : null, tl ? tl.duration : 0, now);
    }
    const bagCount = session.securedLoot > 0 ? Math.min(4, Math.max(1, Math.ceil(session.securedLoot / 3000))) : 0;
    if (this.getawayVan) {
      this.getawayVan.setSecuredCount(bagCount);
      this.getawayVan.setReadyState(
        session.getawayReady,
        session.getawayRemaining !== null && session.getawayRemaining > 0,
        now,
      );
    }
    this.backExit?.updateBlink(now, session.requiredDone() && session.getawayReady);

    // 14) Gepoolte Hilfs-VFX fortschreiben
    for (let i = 0; i < this.sparkPool.length; i++) {
      const sp = this.sparkPool[i];
      if (sp.life > 0) {
        sp.life -= dt;
        if (sp.life <= 0) {
          sp.mesh.visible = false;
        } else {
          // Ballistische Schwerkraft + Boden-Abpraller
          sp.vy -= 12 * dt;
          sp.mesh.position.x += sp.vx * dt;
          sp.mesh.position.y += sp.vy * dt;
          sp.mesh.position.z += sp.vz * dt;
          const ground = groundAt(sp.mesh.position) + 0.03;
          if (sp.mesh.position.y < ground) {
            sp.mesh.position.y = ground;
            sp.vy = Math.abs(sp.vy) * 0.42;
            sp.vx *= 0.7;
            sp.vz *= 0.7;
          }
          const frac = sp.life / sp.maxLife;
          sp.mesh.scale.setScalar(0.35 + frac * 0.95);
        }
      }
    }
    for (let i = 0; i < this.flashPool.length; i++) {
      const fl = this.flashPool[i];
      if (fl.life > 0) {
        fl.life -= dt;
        if (fl.life <= 0) fl.mesh.visible = false;
        else fl.mesh.scale.setScalar(1 + (1 - fl.life / fl.maxLife) * 2.5);
      }
    }

    // 14b) Münzwurf-Bogen mit 2× gedämpftem Boden-Abpraller & Schallwellen-Ring
    if (this.coinArc) {
      this.coinArc.t += dt;
      const u = Math.min(1, this.coinArc.t / this.coinArc.dur);
      this.coinMesh.position.lerpVectors(this.coinArc.from, this.coinArc.to, Math.min(1, u * 1.15));
      if (u < 0.72) {
        const arcU = u / 0.72;
        this.coinMesh.position.y += Math.sin(arcU * Math.PI) * 1.15;
      } else if (u < 0.9) {
        const b1 = (u - 0.72) / 0.18;
        this.coinMesh.position.y = groundAt(this.coinArc.to) + 0.03 + Math.sin(b1 * Math.PI) * 0.24;
      } else {
        const b2 = (u - 0.9) / 0.1;
        this.coinMesh.position.y = groundAt(this.coinArc.to) + 0.03 + Math.sin(b2 * Math.PI) * 0.08;
      }
      this.coinMesh.rotation.x += dt * 24;
      this.coinMesh.rotation.z += dt * 16;
      if (u >= 1) {
        this.coinWave.position.set(this.coinArc.to.x, groundAt(this.coinArc.to) + 0.03, this.coinArc.to.z);
        this.coinWave.scale.setScalar(0.5);
        this.coinWave.visible = true;
        this.coinWaveLife = this.coinWaveDur = 0.6;
        this.coinWaveSize = 4.5;
        this.coinWaveMat.color.setHex(0xfbbf24);
        this.coinMesh.visible = false;
        this.coinArc = null;
      }
    }
    if (this.coinWaveLife > 0) {
      this.coinWaveLife = Math.max(0, this.coinWaveLife - dt);
      const p = 1 - this.coinWaveLife / this.coinWaveDur;
      this.coinWave.scale.setScalar(0.5 + p * this.coinWaveSize);
      this.coinWaveMat.opacity = (1 - p) * 0.75;
      if (this.coinWaveLife <= 0) this.coinWave.visible = false;
    }
    if (isLoud && session.lastKnownPlayerPos) {
      this.lastKnownRing.visible = true;
      this.lastKnownRing.position.set(session.lastKnownPlayerPos.x, groundAt(session.lastKnownPlayerPos) + 0.03, session.lastKnownPlayerPos.z);
      this.lastKnownRing.scale.setScalar(0.95 + 0.1 * Math.sin(now / 260));
    } else {
      this.lastKnownRing.visible = false;
    }

    // 15) Schritt-Audio (beim Körpertragen spürbar schwerer & langsamer)
    if (moveDist > 0.0005 && moveDist < 1.0) {
      const stance = eyeOver < 1.3 ? 'crouch' : moveDist > 0.072 ? 'sprint' : 'stand';
      heistAudio.updateMovement(moveDist, stance, Boolean(session.carriedBody));
    }
  }

  /** Schreibtische bringen ihren Stuhl mit: steht der Tisch zu dicht an der Wand, bleibt der Stuhl weg, statt halb darin zu stecken. */
  private clearChairs(): void {
    this.staticStageGroup.updateMatrixWorld(true);
    const gone: THREE.Object3D[] = [];
    this.staticStageGroup.traverse((o) => {
      if (!o.userData.deskChair) return;
      const p = o.getWorldPosition(new THREE.Vector3());
      if (this.inWall(p.x, p.y + 0.5, p.z, 0.24)) gone.push(o);
    });
    for (const o of gone) o.removeFromParent();
  }

  private inWall(x: number, y: number, z: number, r: number): boolean {
    return this.mission.blocks.some((b) => b.kind === 'wall' && b.look !== 'open' && Math.abs(b.pos.x - x) < b.size.x / 2 + r && Math.abs(b.pos.z - z) < b.size.z / 2 + r && Math.abs(b.pos.y - y) < b.size.y / 2 + 0.2);
  }

  /** Deckenlüfter auf den nächsten Platz rücken, an dem die Flügel keine Wand streifen. */
  private fan(x: number, y: number, z: number, radius: number): void {
    for (let d = 0; d < 5; d += 0.4) for (let i = 0; i < 8; i++) {
      const [fx, fz] = [x + Math.cos((i * Math.PI) / 4) * d, z + Math.sin((i * Math.PI) / 4) * d];
      if (!this.inWall(fx, y, fz, radius + 0.08)) return void this.livingEnv.addCeilingFan(fx, y, fz, radius, 0.5);
    }
  }

  /** Alles, was kein Loch behalten soll: Figuren, Effekte, Ego-Waffe. */
  private softThings(): ReadonlySet<THREE.Object3D> {
    const out = new Set<THREE.Object3D>([this.combatVfx.group]);
    for (const m of [this.guardVisuals, this.policeVisuals, this.civilianVisuals, this.operativeVisuals]) for (const v of m.values()) out.add(v.root);
    return out;
  }

  /** Türblätter, Wagen usw. bewegen sich später: das Loch bleibt an ihnen. Der feste Raum braucht das nicht. */
  private rideOn(mesh: THREE.Object3D): THREE.Object3D | null {
    for (let o: THREE.Object3D | null = mesh; o; o = o.parent) if (o === this.staticStageGroup) return null;
    return mesh instanceof THREE.InstancedMesh ? null : mesh;
  }

  private resolveImpactSurface(hit: RaycastHit | null, pos: { x: number; y: number; z: number }): ImpactSurface {
    if (!hit) {
      for (const b of this.mission.blocks) {
        if (b.kind !== 'floor') continue;
        if (Math.abs(pos.x - b.pos.x) <= b.size.x * 0.5 && Math.abs(pos.z - b.pos.z) <= b.size.z * 0.5) {
          if (b.surface?.startsWith('carpet')) return 'wood';
          return 'concrete';
        }
      }
      return 'concrete';
    }
    if (hit.look === 'glass') return 'glass';
    const lowerId = (hit.id ?? '').toLowerCase();
    if (
      hit.kind === 'vaultDoor' ||
      hit.id === 'secDoor' ||
      hit.surface === 'security' ||
      lowerId.includes('shutter') ||
      lowerId.includes('gate')
    ) {
      return 'metal';
    }
    const { variant } = blockVariantAndRepeat(
      {
        kind: hit.kind,
        pos,
        size: { x: 2, y: 3, z: 0.3 },
        id: hit.id,
        look: hit.look,
        surface: hit.surface,
      },
      this.mission.id,
    );
    if (variant === 'wall-glass-blocks') return 'glass';
    if (variant === 'vault-steel' || variant === 'door-security' || variant === 'wall-vault' || variant === 'wall-tech' || variant === 'prop-metal') {
      return 'metal';
    }
    if (variant === 'door-wood' || variant === 'wall-woodpanels' || variant === 'prop-wood' || variant === 'prop-wood-dark') {
      return 'wood';
    }
    if (
      variant === 'wall-plaster' ||
      variant === 'wall-gallery' ||
      variant === 'wall-casino' ||
      variant === 'wall-office' ||
      variant === 'wall-shop' ||
      variant === 'wall-market' ||
      variant === 'wall-jewel' ||
      variant === 'wall-pawn' ||
      variant === 'wall-volt' ||
      variant === 'wall-post' ||
      variant === 'wall-bank' ||
      variant === 'wall-hotel'
    ) {
      return 'plaster';
    }
    return 'concrete';
  }

  private syncFocusHighlight(camera: THREE.Camera, nowMs: number): void {
    if (currentFocus.kind === 'none') {
      this.focusGroup.visible = false;
      this.focusFloorRing.visible = false;
      return;
    }
    const target = currentFocus.target;
    const locked = currentFocus.kind === 'locked';
    const color = locked ? 0xff9f1c : 0x38bdf8;
    const pulse = 1 + 0.12 * Math.sin(nowMs / 160);
    const bob = Math.sin(nowMs / 180) * 0.05;

    this.focusMat.color.setHex(color);
    (this.focusFloorRing.material as THREE.MeshBasicMaterial).color.setHex(color);

    // Zielring genau am Zielpunkt (zur Kamera ausgerichtet) + schwebender Pfeil darüber
    this.focusGroup.visible = true;
    this.focusGroup.position.set(target.pos.x, target.pos.y, target.pos.z);

    this.focusRing.quaternion.copy(camera.quaternion);
    this.focusRing.scale.setScalar(pulse);

    this.focusChevron.position.set(0, 0.36 + bob, 0);
    this.focusChevron.rotation.y = nowMs * 0.004;

    // Boden-Ankerring direkt unter dem Objekt (hilft enorm bei nahen Objekten wie Operator vs. Monitorpult!)
    this.focusFloorRing.visible = true;
    this.focusFloorRing.position.set(target.pos.x, groundAt(target.pos) + 0.032, target.pos.z);
    this.focusFloorRing.scale.setScalar(pulse);
  }

  /**
   * A54-Reihenbild-Bühne (nur bei URL `?lineup=a54` aktiv):
   * Eine einzige übersichtliche Reihe ohne Verdeckung mit neutralem, blendfreiem Studiolicht (#74 #2).
   */
  private buildA54LineupShowcase(): void {
    const bx = 120;
    const by = 0;
    const bz = -120;
    const stageGroup = new THREE.Group();
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x2b3340, roughness: 0.86, metalness: 0.04 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.08, 4.5), deckMat);
    deck.position.set(bx, by - 0.04, bz + 0.3);
    deck.receiveShadow = true;
    const backdrop = new THREE.Mesh(
      new THREE.BoxGeometry(17.5, 4.8, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x232a36, roughness: 0.94, metalness: 0.02 }),
    );
    backdrop.position.set(bx, by + 2.35, bz - 1.5);
    stageGroup.add(deck, backdrop);

    // Neutrales, nicht ausbrennendes Licht (moderates Richtungslicht + weiche Füllung aus Distanz)
    const studioKey = new THREE.DirectionalLight(0xf8fafc, 1.35);
    studioKey.position.set(bx + 2, by + 6, bz + 10);
    studioKey.target.position.set(bx, by + 1, bz);
    const studioFill = new THREE.HemisphereLight(0xdbeafe, 0x3b4454, 0.55);
    stageGroup.add(studioKey, studioKey.target, studioFill);

    const addLabelCard = (label: string, x: number, y: number, z: number): void => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 256, 64);
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, 250, 58);
      ctx.fillStyle = '#f8fafc';
      ctx.font = "bold 24px 'Barlow Condensed', sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 128, 33, 238);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const card = new THREE.Mesh(
        new THREE.PlaneGeometry(0.86, 0.22),
        new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2 }),
      );
      card.position.set(x, y + 0.03, z + 0.48);
      card.rotation.x = -Math.PI / 4;
      stageGroup.add(card);
    };

    // Alle 15 Typen in EINER sauberen Reihe (Abstand 0.96 m, x = -6.72 .. +6.72 -> keiner verdeckt wen)
    const rowX = (slot: number) => bx - 6.72 + slot * 0.96;
    for (let i = 0; i < CIV_ARCHETYPES.length; i++) {
      const arch = CIV_ARCHETYPES[i];
      const x = rowX(i);
      const cv = createCivilian(
        {
          id: `lineup_civ_${i}`,
          pos: { x, y: by, z: bz },
          facing: { x: 0, z: 1 },
          state: 'idle',
          speed: 1.4,
          anchor: { x, y: by, z: bz },
          waypoints: [],
          waypointIdx: 0,
          waitRemaining: 0,
          gone: false,
          escapeTimer: 0,
          greeted: false,
          alarmProgress: 0,
        } as unknown as Civilian,
        this.scene,
        { missionId: 'm07-mirage', index: i, overrideArchetype: arch },
      );
      cv.root.position.set(x, by, bz);
      addLabelCard(CIV_ARCHETYPE_LABELS[arch], x, by, bz);
    }

    GUARD_ARCHETYPES.forEach((gArch, k) => {
      const x = rowX(10 + k);
      const gv = createGuard(
        {
          id: `lineup_guard_${k}`,
          pos: { x, y: by, z: bz },
          facing: { x: 0, z: 1 },
          state: 'patrol',
          detection: 0,
          suspectLevel: 0,
          pagerActive: false,
          waypoints: [],
          waypointIdx: 0,
        } as unknown as Guard,
        this.scene,
        k === 2,
        { missionId: 'm01-lindenhof', index: k, overrideArchetype: gArch },
      );
      gv.root.position.set(x, by, bz);
      gv.coneMesh.visible = false;
      gv.coneMesh.parent?.children.forEach((ch) => {
        if (ch !== gv.root && (ch as THREE.Mesh).isMesh) ch.visible = false;
      });
      addLabelCard(GUARD_ARCHETYPE_LABELS[gArch], x, by, bz);
    });

    const policeRoles: readonly ('patrol' | 'swat')[] = ['patrol', 'swat'];
    policeRoles.forEach((role, k) => {
      const x = rowX(13 + k);
      createPoliceUnit(
        {
          id: `lineup_pol_${k}`,
          role,
          pos: { x, y: by, z: bz },
          facing: { x: 0, z: 1 },
          state: 'advance',
          health: 100,
          path: [],
          pathIdx: 0,
          pathAge: 0,
          fireCooldown: 0,
        } as unknown as PoliceUnit,
        this.scene,
        { missionId: 'm01-lindenhof', index: k },
      ).root.position.set(x, by, bz);
      addLabelCard(role === 'patrol' ? 'Polizei Streife' : 'Polizei SEK', x, by, bz);
    });

    this.scene.add(stageGroup);
  }
}
