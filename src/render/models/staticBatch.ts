import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * A52 – Statisches Geometrie-Merging, InstancedMesh-Flattening & Vertex-Color-Batching:
 * 1) Fasst statische `THREE.Mesh`-Objekte pro kanonischem Material über `mergeGeometries` zusammen.
 * 2) Expandiert optional statische `InstancedMesh`-Objekte (z.B. Stuhlrollen, Bücherregale, Zaunpfosten),
 *    damit sie mit umgebenden Möbeln/Blöcken in denselben Draw Call wandern.
 * 3) Optional (`mergeVertexColors`): Backt die diffuse RGB-Farbe opaker, untexturierter, nicht-emissiver
 *    Standardmaterialien direkt in `geometry.attributes.color` und bündelt sie in 3 Glanzstufen
 *    (`matte`, `satin`, `metal`) – halbiert bzw. viertelt Draw Calls bei Figuren & Möbeln ohne Optikverlust.
 */

export interface BatchOptions {
  /** Objekte (inkl. ihrer Teilbäume), die NICHT zusammengefasst werden (z.B. animierte Gelenke/Objekte). */
  skipObjects?: ReadonlySet<THREE.Object3D>;
  /** Material-Cache zum Teilen identischer statischer Materialien über mehrere Meshes hinweg. */
  materialPool?: Map<string, THREE.Material>;
  /** Ziel-Container für die zusammengeführten Meshes (Standard: `root`). */
  targetParent?: THREE.Object3D;
  /** Transforms relativ zu `root` statt im World-Space backen (Pflicht bei bewegten Gelenkgruppen). */
  preserveLocalOrigin?: boolean;
  /** Statische InstancedMeshes innerhalb von `root` ebenfalls entrollen & zusammenfassen. */
  includeInstanced?: boolean;
  /** Opake untexturierte Nicht-Emissive-Meshes über Vertex-Colors zusammenfassen. */
  mergeVertexColors?: boolean;
  /** Für Figuren/Kleindeko: alle Glanzstufen (Matte/Satin/Metall) in einen Vertex-Color-Draw-Call bündeln. */
  mergeMetalIntoMatte?: boolean;
  /** Überschreibt `castShadow` für zusammengeführte Vertex-Color-/Material-Meshes innerhalb dieses Aufrufs. */
  forceCastShadow?: boolean;
  /** Einheitliches flatShading für Vertex-Color-Batches (spart zusätzliche Gruppen bei Box-Geometrien). */
  unifyFlatShading?: boolean;
  /** Maximaler Emissive-Anteil, der bei statischen Deko-Teilen noch in den Vertex-Color-Batch darf. */
  maxSubtleEmissive?: number;
}

const sharedVertexColorMats = new Map<string, THREE.MeshStandardMaterial>();
const sharedBasicVertexColorMats = new Map<string, THREE.MeshBasicMaterial>();

function getBasicVertexColorMaterial(
  side: THREE.Side,
  polygonOffset: boolean,
  factor: number,
  units: number,
): THREE.MeshBasicMaterial {
  const key = `basic:${side}:${polygonOffset ? `${factor}_${units}` : '0'}`;
  let m = sharedBasicVertexColorMats.get(key);
  if (m) return m;
  m = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    side,
    polygonOffset,
    polygonOffsetFactor: factor,
    polygonOffsetUnits: units,
  });
  sharedBasicVertexColorMats.set(key, m);
  return m;
}

function getVertexColorTierMaterial(
  metalness: number,
  flatShading: boolean,
  side: THREE.Side,
): THREE.MeshStandardMaterial {
  const tier = metalness >= 0.6 ? 'metal' : metalness >= 0.25 ? 'satin' : 'matte';
  const key = `${tier}:${flatShading ? 1 : 0}:${side}`;
  let m = sharedVertexColorMats.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: tier === 'metal' ? 0.34 : tier === 'satin' ? 0.5 : 0.78,
    metalness: tier === 'metal' ? 0.76 : tier === 'satin' ? 0.35 : 0.06,
    flatShading,
    side,
  });
  sharedVertexColorMats.set(key, m);
  return m;
}

function canUseVertexColorBatch(mat: THREE.Material, maxSubtleEmissive = 0): mat is THREE.MeshStandardMaterial {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return false;
  if (mat.userData?.dynamicMat || mat.userData?.noCanonicalize) return false;
  if (mat.transparent || mat.opacity < 0.99 || mat.alphaTest > 0) return false;
  if (mat.emissiveIntensity > maxSubtleEmissive && mat.emissive.getHex() !== 0) return false;
  if (mat.map || mat.normalMap || mat.roughnessMap || mat.metalnessMap || mat.alphaMap || mat.envMap) return false;
  if (mat.wireframe || mat.polygonOffset) return false;
  return true;
}

function canUseBasicVertexColorBatch(mat: THREE.Material): mat is THREE.MeshBasicMaterial {
  if (!(mat instanceof THREE.MeshBasicMaterial)) return false;
  if (mat.userData?.dynamicMat || mat.userData?.noCanonicalize) return false;
  if (mat.transparent || mat.opacity < 0.99 || mat.alphaTest > 0) return false;
  if (mat.map || mat.alphaMap) return false;
  if (mat.wireframe) return false;
  return true;
}

function pruneEmptyGroups(node: THREE.Object3D): void {
  for (let i = node.children.length - 1; i >= 0; i--) {
    const ch = node.children[i];
    if (ch.type === 'Group' && ch.userData?.noBatch !== true) {
      pruneEmptyGroups(ch);
      if (ch.children.length === 0) node.remove(ch);
    }
  }
}

function texKey(tex: THREE.Texture | null | undefined): string {
  if (!tex) return '';
  return `${tex.uuid}:${tex.repeat.x.toFixed(3)},${tex.repeat.y.toFixed(3)}:${tex.offset.x.toFixed(3)},${tex.offset.y.toFixed(3)}:${tex.rotation.toFixed(3)}`;
}

export function buildMaterialCacheKey(mat: THREE.Material): string | null {
  if (mat.userData?.dynamicMat || mat.userData?.noCanonicalize) return null;
  if (mat instanceof THREE.MeshStandardMaterial) {
    return [
      'std',
      mat.color.getHexString(),
      mat.roughness.toFixed(3),
      mat.metalness.toFixed(3),
      mat.emissive.getHexString(),
      mat.emissiveIntensity.toFixed(3),
      texKey(mat.map),
      texKey(mat.normalMap),
      texKey(mat.roughnessMap),
      texKey(mat.alphaMap),
      texKey(mat.envMap),
      mat.transparent ? 1 : 0,
      mat.opacity.toFixed(3),
      mat.depthWrite ? 1 : 0,
      mat.depthTest ? 1 : 0,
      mat.alphaTest.toFixed(3),
      mat.side,
      mat.blending,
      mat.flatShading ? 1 : 0,
      mat.wireframe ? 1 : 0,
      mat.envMapIntensity.toFixed(2),
      mat.polygonOffset ? `${mat.polygonOffsetFactor}_${mat.polygonOffsetUnits}` : '0',
      mat.vertexColors ? 1 : 0,
    ].join('|');
  }
  if (mat instanceof THREE.MeshBasicMaterial) {
    return [
      'bas',
      mat.color.getHexString(),
      texKey(mat.map),
      texKey(mat.alphaMap),
      mat.transparent ? 1 : 0,
      mat.opacity.toFixed(3),
      mat.depthWrite ? 1 : 0,
      mat.depthTest ? 1 : 0,
      mat.alphaTest.toFixed(3),
      mat.side,
      mat.blending,
      mat.wireframe ? 1 : 0,
      mat.polygonOffset ? `${mat.polygonOffsetFactor}_${mat.polygonOffsetUnits}` : '0',
      mat.vertexColors ? 1 : 0,
    ].join('|');
  }
  return null;
}

function normalizeGeometry(
  source: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  needsVertexColors: boolean,
  bakeRgb?: THREE.Color,
): THREE.BufferGeometry | null {
  const nonIndexed = source.index ? source.toNonIndexed() : source.clone();
  const posAttr = nonIndexed.getAttribute('position');
  if (!posAttr || posAttr.count === 0) {
    nonIndexed.dispose();
    return null;
  }

  nonIndexed.applyMatrix4(matrix);

  if (matrix.determinant() < 0) {
    const flipAttr = (name: string) => {
      const a = nonIndexed.getAttribute(name);
      if (!a) return;
      const itemSize = a.itemSize;
      const arr = a.array as Float32Array;
      for (let i = 0; i + 2 < a.count; i += 3) {
        for (let k = 0; k < itemSize; k++) {
          const i1 = (i + 1) * itemSize + k;
          const i2 = (i + 2) * itemSize + k;
          const tmp = arr[i1];
          arr[i1] = arr[i2];
          arr[i2] = tmp;
        }
      }
      a.needsUpdate = true;
    };
    flipAttr('position');
    flipAttr('normal');
    flipAttr('uv');
    if (needsVertexColors) flipAttr('color');
  }

  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  if (!nonIndexed.getAttribute('uv')) {
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2));
  }
  if (needsVertexColors) {
    const existingColor = nonIndexed.getAttribute('color');
    if (bakeRgb) {
      const cols = new Float32Array(posAttr.count * 3);
      if (existingColor && existingColor.itemSize >= 3) {
        const src = existingColor.array as Float32Array;
        const stride = existingColor.itemSize;
        for (let i = 0; i < posAttr.count; i++) {
          cols[i * 3] = src[i * stride] * bakeRgb.r;
          cols[i * 3 + 1] = src[i * stride + 1] * bakeRgb.g;
          cols[i * 3 + 2] = src[i * stride + 2] * bakeRgb.b;
        }
      } else {
        for (let i = 0; i < posAttr.count; i++) {
          cols[i * 3] = bakeRgb.r;
          cols[i * 3 + 1] = bakeRgb.g;
          cols[i * 3 + 2] = bakeRgb.b;
        }
      }
      nonIndexed.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    } else if (!existingColor) {
      const cols = new Float32Array(posAttr.count * 3);
      cols.fill(1);
      nonIndexed.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    }
  }

  for (const attrName of Object.keys(nonIndexed.attributes)) {
    if (
      attrName !== 'position' &&
      attrName !== 'normal' &&
      attrName !== 'uv' &&
      (!needsVertexColors || attrName !== 'color')
    ) {
      nonIndexed.deleteAttribute(attrName);
    }
  }
  nonIndexed.clearGroups();
  return nonIndexed;
}

function hasSkipAncestor(obj: THREE.Object3D, stopAt: THREE.Object3D, skip?: ReadonlySet<THREE.Object3D>): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.userData?.noBatch === true || skip?.has(cur)) return true;
    if (cur === stopAt) break;
    cur = cur.parent;
  }
  return false;
}

interface DrawEntry {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  bakeRgb?: THREE.Color;
}

export function batchStaticGroup(root: THREE.Object3D, options: BatchOptions = {}): { before: number; after: number } {
  root.updateWorldMatrix(true, true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const targetParent = options.targetParent ?? root;
  const pool = options.materialPool;

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder: number;
    entries: DrawEntry[];
    sourceObjects: THREE.Object3D[];
    useVertexColorBake: boolean;
  }

  const buckets = new Map<string, Bucket>();
  const collectedMeshes: THREE.Mesh[] = [];
  const collectedInstanced: THREE.InstancedMesh[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!obj.visible || !obj.geometry || Array.isArray(obj.material)) return;
    if (hasSkipAncestor(obj, root, options.skipObjects)) return;
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      if (options.includeInstanced) collectedInstanced.push(obj as THREE.InstancedMesh);
      return;
    }
    collectedMeshes.push(obj);
  });

  const addEntryToBucket = (
    rawMat: THREE.Material,
    srcObj: THREE.Object3D,
    rawCastShadow: boolean,
    receiveShadow: boolean,
    renderOrder: number,
    entry: DrawEntry,
    instanceColor?: THREE.Color,
  ) => {
    const castShadow = options.forceCastShadow !== undefined ? options.forceCastShadow : rawCastShadow;
    let targetMat = rawMat;
    let bucketKey: string;
    let useVertexColorBake = false;
    let finalBakeRgb: THREE.Color | undefined;

    if (options.mergeVertexColors && canUseVertexColorBatch(rawMat, options.maxSubtleEmissive ?? 0)) {
      const effectiveMetal = options.mergeMetalIntoMatte ? 0.08 : rawMat.metalness;
      const flat = options.unifyFlatShading ? false : rawMat.flatShading;
      const vcMat = getVertexColorTierMaterial(effectiveMetal, flat, rawMat.side);
      const rgb = rawMat.color.clone();
      if (instanceColor) rgb.multiply(instanceColor);
      targetMat = vcMat;
      useVertexColorBake = true;
      finalBakeRgb = rgb;
      const tier = effectiveMetal >= 0.6 ? 'metal' : effectiveMetal >= 0.25 ? 'satin' : 'matte';
      bucketKey = `vc:${tier}:${flat ? 1 : 0}:${rawMat.side}#${castShadow ? 1 : 0}#${renderOrder}`;
    } else if (options.mergeVertexColors && canUseBasicVertexColorBatch(rawMat)) {
      const vcMat = getBasicVertexColorMaterial(
        rawMat.side,
        rawMat.polygonOffset,
        rawMat.polygonOffsetFactor,
        rawMat.polygonOffsetUnits,
      );
      const rgb = rawMat.color.clone();
      if (instanceColor) rgb.multiply(instanceColor);
      targetMat = vcMat;
      useVertexColorBake = true;
      finalBakeRgb = rgb;
      bucketKey = `vcb:${rawMat.side}:${rawMat.polygonOffset ? `${rawMat.polygonOffsetFactor}_${rawMat.polygonOffsetUnits}` : '0'}#${castShadow ? 1 : 0}#${renderOrder}`;
    } else if (instanceColor) {
      // InstancedMesh mit per-instance color + eigenem Material bleibt erhalten, wenn kein VC-Batching möglich ist
      bucketKey = `keep_${srcObj.uuid}`;
    } else {
      const matKey = buildMaterialCacheKey(rawMat);
      if (matKey && pool) {
        const existing = pool.get(matKey);
        if (existing) targetMat = existing;
        else pool.set(matKey, rawMat);
      }
      bucketKey = `${matKey ?? targetMat.uuid}#${castShadow ? 1 : 0}#${renderOrder}`;
    }

    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = {
        material: targetMat,
        castShadow,
        receiveShadow,
        renderOrder,
        entries: [],
        sourceObjects: [],
        useVertexColorBake,
      };
      buckets.set(bucketKey, bucket);
    } else {
      bucket.receiveShadow = bucket.receiveShadow || receiveShadow;
    }
    bucket.entries.push({ ...entry, bakeRgb: finalBakeRgb });
    if (!bucket.sourceObjects.includes(srcObj)) bucket.sourceObjects.push(srcObj);
  };

  for (const mesh of collectedMeshes) {
    const localMat = options.preserveLocalOrigin
      ? new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld)
      : mesh.matrixWorld.clone();
    addEntryToBucket(
      mesh.material as THREE.Material,
      mesh,
      mesh.castShadow,
      mesh.receiveShadow,
      mesh.renderOrder,
      { geometry: mesh.geometry, matrix: localMat },
    );
  }

  const instMat = new THREE.Matrix4();
  const instCol = new THREE.Color();
  for (const inst of collectedInstanced) {
    const rawMat = inst.material as THREE.Material;
    const baseMat = options.preserveLocalOrigin
      ? new THREE.Matrix4().multiplyMatrices(invRoot, inst.matrixWorld)
      : inst.matrixWorld.clone();
    const hasInstColor = Boolean(inst.instanceColor);
    for (let i = 0; i < inst.count; i++) {
      inst.getMatrixAt(i, instMat);
      const worldInst = new THREE.Matrix4().multiplyMatrices(baseMat, instMat);
      if (hasInstColor) {
        inst.getColorAt(i, instCol);
      }
      addEntryToBucket(
        rawMat,
        inst,
        inst.castShadow,
        inst.receiveShadow,
        inst.renderOrder,
        { geometry: inst.geometry, matrix: worldInst },
        hasInstColor ? instCol.clone() : undefined,
      );
    }
  }

  let afterCount = 0;
  for (const bucket of buckets.values()) {
    if (!bucket.useVertexColorBake && bucket.sourceObjects.length === 1 && bucket.entries.length === 1) {
      const only = bucket.sourceObjects[0];
      if (only instanceof THREE.Mesh && !(only as THREE.InstancedMesh).isInstancedMesh) {
        only.material = bucket.material;
      }
      afterCount += 1;
      continue;
    }

    const needsColor = bucket.useVertexColorBake || Boolean((bucket.material as THREE.MeshStandardMaterial).vertexColors);
    const prepared: THREE.BufferGeometry[] = [];
    for (const entry of bucket.entries) {
      const g = normalizeGeometry(entry.geometry, entry.matrix, needsColor, entry.bakeRgb);
      if (g) prepared.push(g);
    }
    if (prepared.length === 0) continue;

    const merged = mergeGeometries(prepared, false);
    for (const g of prepared) g.dispose();
    if (!merged) {
      afterCount += bucket.sourceObjects.length;
      continue;
    }

    for (const src of bucket.sourceObjects) {
      src.parent?.remove(src);
    }
    const combined = new THREE.Mesh(merged, bucket.material);
    combined.castShadow = bucket.castShadow;
    combined.receiveShadow = bucket.receiveShadow;
    combined.renderOrder = bucket.renderOrder;
    targetParent.add(combined);
    afterCount += 1;
  }

  pruneEmptyGroups(root);
  return { before: collectedMeshes.length + collectedInstanced.length, after: afterCount };
}
