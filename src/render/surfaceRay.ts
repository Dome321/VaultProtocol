import * as THREE from 'three';

/** Dreiecke je Päckchen: klein genug zum schnellen Aussortieren, groß genug für wenige Kästen. */
const PACK = 48;

export interface SurfaceHit {
  dist: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  mesh: THREE.Mesh;
  metal: boolean;
}

/**
 * Strahl gegen alles Sichtbare im Raum (Möbel, Decken, Obergeschosse, Autos, Türen) für Einschusslöcher. Die Netze sind zusammengefasst und haben
 * bis zu 100 000 Dreiecke: je Netz einmal kleine Kästen über aufeinanderfolgende Dreiecke, dann prüft ein Schuss nur wenige davon.
 */
export class SurfaceRay {
  private readonly packs = new WeakMap<THREE.BufferGeometry, Float32Array>();
  private readonly ray = new THREE.Ray();
  private readonly local = new THREE.Ray();
  private readonly inv = new THREE.Matrix4();
  private readonly mat = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();
  private readonly tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  private readonly tmp = new THREE.Vector3();
  private best = Infinity;
  private readonly point = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private hitMesh: THREE.Mesh | null = null;

  /** Kästen schon beim Laden berechnen, damit der erste Schuss nicht ruckelt. */
  prepare(root: THREE.Object3D): void {
    root.traverse((o) => {
      if (o instanceof THREE.Mesh && this.solid(o)) this.packsOf(o.geometry);
    });
  }

  cast(root: THREE.Object3D, skip: ReadonlySet<THREE.Object3D>, from: THREE.Vector3Like, dir: THREE.Vector3Like, max: number): SurfaceHit | null {
    this.ray.origin.copy(from);
    this.ray.direction.copy(dir).normalize();
    this.best = max;
    this.hitMesh = null;
    this.walk(root, skip);
    const mesh = this.hitMesh as THREE.Mesh | null;
    if (!mesh) return null;
    if (this.normal.dot(this.ray.direction) > 0) this.normal.negate();
    const m = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    return { dist: this.best, point: this.point.clone(), normal: this.normal.clone().normalize(), mesh, metal: (m.metalness ?? 0) > 0.45 };
  }

  private walk(o: THREE.Object3D, skip: ReadonlySet<THREE.Object3D>): void {
    if (!o.visible || skip.has(o) || o instanceof THREE.Camera) return;
    if (o instanceof THREE.Mesh && this.solid(o)) {
      if (o instanceof THREE.InstancedMesh) {
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, this.mat);
          this.test(o, this.mat.premultiply(o.matrixWorld));
        }
      } else this.test(o, o.matrixWorld);
    }
    for (const c of o.children) this.walk(c, skip);
  }

  private solid(o: THREE.Mesh): boolean {
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    return !!m && !m.transparent && m.side !== THREE.BackSide && m.depthWrite && !(o instanceof THREE.SkinnedMesh) && !(m instanceof THREE.ShaderMaterial) && !!o.geometry.getAttribute('position');
  }

  private packsOf(g: THREE.BufferGeometry): Float32Array {
    let p = this.packs.get(g);
    if (p) return p;
    const pos = g.getAttribute('position');
    const n = g.index ? g.index.count : pos.count;
    p = new Float32Array(Math.ceil(n / (PACK * 3)) * 6);
    for (let k = 0, i = 0; i < n; k += 6, i += PACK * 3) {
      p.fill(Infinity, k, k + 3);
      p.fill(-Infinity, k + 3, k + 6);
      for (let j = i; j < Math.min(n, i + PACK * 3); j++) {
        const v = g.index ? g.index.getX(j) : j;
        const [x, y, z] = [pos.getX(v), pos.getY(v), pos.getZ(v)];
        if (x < p[k]) p[k] = x;
        if (y < p[k + 1]) p[k + 1] = y;
        if (z < p[k + 2]) p[k + 2] = z;
        if (x > p[k + 3]) p[k + 3] = x;
        if (y > p[k + 4]) p[k + 4] = y;
        if (z > p[k + 5]) p[k + 5] = z;
      }
    }
    this.packs.set(g, p);
    return p;
  }

  private test(o: THREE.Mesh, world: THREE.Matrix4): void {
    const g = o.geometry as THREE.BufferGeometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    this.sphere.copy(g.boundingSphere!).applyMatrix4(world);
    const along = this.tmp.copy(this.sphere.center).sub(this.ray.origin).dot(this.ray.direction);
    if (along + this.sphere.radius < 0 || along - this.sphere.radius > this.best || !this.ray.intersectsSphere(this.sphere)) return;
    if (Math.abs(world.determinant()) < 1e-12) return;
    this.local.copy(this.ray).applyMatrix4(this.inv.copy(world).invert());
    const { origin: q, direction: d } = this.local;
    const box = this.packsOf(g);
    const pos = g.getAttribute('position');
    const n = g.index ? g.index.count : pos.count;
    for (let k = 0, i = 0; k < box.length; k += 6, i += PACK * 3) {
      // Strahl gegen Kasten, 1 mm Luft für flache Flächen
      let lo = 0;
      let hi = Infinity;
      for (const [a, qa, da] of [[0, q.x, d.x], [1, q.y, d.y], [2, q.z, d.z]] as const) {
        const [s, e] = [box[k + a] - 0.001, box[k + a + 3] + 0.001];
        if (Math.abs(da) < 1e-9) {
          if (qa < s || qa > e) hi = -1;
          continue;
        }
        const [t0, t1] = [(s - qa) / da, (e - qa) / da];
        lo = Math.max(lo, Math.min(t0, t1));
        hi = Math.min(hi, Math.max(t0, t1));
      }
      if (lo > hi) continue;
      for (let j = i; j < Math.min(n, i + PACK * 3); j += 3) {
        for (let c = 0; c < 3; c++) this.tri[c].fromBufferAttribute(pos, g.index ? g.index.getX(j + c) : j + c);
        const at = this.local.intersectTriangle(this.tri[0], this.tri[1], this.tri[2], false, this.tmp);
        if (!at) continue;
        at.applyMatrix4(world);
        const dist = at.distanceTo(this.ray.origin);
        if (dist >= this.best || dist < 0.05) continue;
        this.best = dist;
        this.point.copy(at);
        this.hitMesh = o;
        this.normal.copy(this.tri[1]).sub(this.tri[0]).cross(this.tri[2].sub(this.tri[0])).applyMatrix3(new THREE.Matrix3().getNormalMatrix(world));
      }
    }
  }
}
