/**
 * NATURE SET: the batches. Everything of one kind at one distance is ONE draw (thin instances of one shape), whatever
 * the count: five kinds of tree are at most ten draws for a whole district, bushes and stones six, grass two.
 *
 *   near / far   a tree nearer than the tier's line is the near shape; beyond it, the far one. Leaving the near ring
 *                takes 12 % further than entering it, so a tree on the line does not flicker
 *   grass        drawn inside its own ring only; a phone keeps under half of what was placed
 *   cost         placements are sorted into their batches only when the eye has moved 1.5 m, never per frame
 *
 * A field is one box for culling. A world wider than a few hundred metres mounts one field per district.
 */
import { BoundingInfo, Matrix, Mesh, Quaternion, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { hash2 } from './natureMath';
import { KIND_CLASS, NATURE_KINDS, natureGeo, type GeoData, type NatureKind, type NatureLod } from './natureGeo';
import { natureMaterialFor, type NatureMaterial } from './natureMaterial';
import { LATE_SUN, LOD_HYSTERESIS, NATURE_BUDGET, natureOneOn, natureTierOf, type NatureLook, type NatureTier } from './natureOne';
import type { ShadeCaster } from './naturePixels';

export interface NaturePlacement {
  kind: NatureKind; x: number; z: number;
  /** The ground's height there (m); 0 if not given. */
  y?: number;
  /** Turn about the upright (radians), overall size, and extra height on top of the size (1 = as built). */
  yaw?: number; scale?: number; tall?: number;
}
export interface NatureStats {
  /** Draw calls this field costs right now, and the triangles in them. */
  draws: number; triangles: number;
  near: number; far: number; grass: number;
  /** Per kind: how many stand near, how many far. */
  kinds: Partial<Record<NatureKind, { near: number; far: number }>>;
}
export interface NatureField {
  root: TransformNode; tier: NatureTier;
  /** Sort the placements for where the eye is. Cheap to call every frame: it works only when the eye has moved. */
  update(eye: { x: number; y: number; z: number }, force?: boolean): void;
  stats(): NatureStats;
  /** What throws shade, for the ground (natureGround.ts). */
  casters(): ShadeCaster[];
  /** Give what stands low the shade that lies on the ground: pass the ground's `shade`. Every field in the scene shares it. */
  takeShade(shade: Parameters<NatureMaterial['setShade']>[0]): void;
  dispose(): void;
}
export interface NatureFieldOptions { tier?: NatureTier; look?: NatureLook; /** Build it whatever the switch says (tests and the picture sheet). */ force?: boolean }

/** What throws shade among these placements (everything but grass), for the ground's control picture. Pure. */
export function castersOf(placements: readonly NaturePlacement[]): ShadeCaster[] {
  return placements.filter((p) => KIND_CLASS[p.kind] !== 'grass').map((p) => {
    const g = natureGeo(p.kind, 'near'), sc = p.scale ?? 1;
    return { x: p.x, z: p.z, crownY: g.crownY * sc * (p.tall ?? 1), crownR: g.crownR * sc, trunkR: g.trunkR * sc, fronds: g.fronds };
  });
}

/** How far the eye moves before the batches are sorted again (m). */
export const RESORT_M = 1.5;

export function geoMesh(scene: Scene, name: string, g: GeoData): Mesh {
  const mesh = new Mesh(name, scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.uvs = g.uvs; vd.uvs2 = g.uvs2; vd.colors = g.colors; vd.indices = g.indices;
  vd.applyToMesh(mesh); mesh.hasVertexAlpha = false; return mesh;
}

interface Batch { kind: NatureKind; items: { p: NaturePlacement; m: Float32Array; near: boolean }[]; near: Mesh; far: Mesh | null; nearBuf: Float32Array; farBuf: Float32Array | null; nNear: number; nFar: number; nearM: number; cullM: number }

/** Is this grass placement one a tier keeps? The same ones every time. */
export function keepsGrass(p: NaturePlacement, keep: number): boolean { return keep >= 1 || hash2(Math.round(p.x * 8), Math.round(p.z * 8), 3) < keep; }

/**
 * Stand the placements in the scene. Null while art.natureOne is 0 (unless forced), so a caller keeps what it draws today.
 * Call `update(camera.globalPosition)` each frame, or once for a still.
 */
export function mountNature(scene: Scene, placements: readonly NaturePlacement[], opts: NatureFieldOptions = {}): NatureField | null {
  if (!opts.force && !natureOneOn()) return null;
  const tier = opts.tier ?? natureTierOf(scene), budget = NATURE_BUDGET[tier], look = opts.look ?? LATE_SUN;
  const mat: NatureMaterial = natureMaterialFor(scene, tier, look), root = new TransformNode('felNature', scene), batches: Batch[] = [];
  const q = new Quaternion(), s = new Vector3(), t = new Vector3(), mx = new Matrix();
  for (const kind of NATURE_KINDS) {
    const cls = KIND_CLASS[kind], mine = placements.filter((p) => p.kind === kind && (cls !== 'grass' || keepsGrass(p, budget.grassKeep)));
    if (!mine.length) continue;
    const gn = natureGeo(kind, 'near'), min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity);
    const items = mine.map((p) => {
      const sc = p.scale ?? 1, m = new Float32Array(16), reach = gn.halfWidth * sc + 1, y = p.y ?? 0;
      Quaternion.RotationYawPitchRollToRef(p.yaw ?? 0, 0, 0, q); s.set(sc, sc * (p.tall ?? 1), sc); t.set(p.x, y, p.z); Matrix.ComposeToRef(s, q, t, mx); mx.copyToArray(m);
      min.minimizeInPlaceFromFloats(p.x - reach, y - 0.5, p.z - reach); max.maximizeInPlaceFromFloats(p.x + reach, y + gn.height * sc * (p.tall ?? 1) + 1, p.z + reach);
      return { p, m, near: false };
    });
    const make = (lod: NatureLod): Mesh => {
      const mesh = geoMesh(scene, `felNature_${kind}_${lod}`, natureGeo(kind, lod)); mesh.material = mat.material; mesh.parent = root; mesh.isPickable = false; mesh.doNotSyncBoundingInfo = true;
      mesh.setBoundingInfo(new BoundingInfo(min, max)); mesh.setEnabled(false); return mesh;
    };
    const near = make('near'), far = cls === 'grass' ? null : make('far'), nearBuf = new Float32Array(items.length * 16), farBuf = far ? new Float32Array(items.length * 16) : null;
    near.thinInstanceSetBuffer('matrix', nearBuf, 16, false); if (far && farBuf) far.thinInstanceSetBuffer('matrix', farBuf, 16, false);
    near.setBoundingInfo(new BoundingInfo(min, max)); far?.setBoundingInfo(new BoundingInfo(min, max));
    batches.push({ kind, items, near, far, nearBuf, farBuf, nNear: 0, nFar: 0, nearM: cls === 'tree' ? budget.treeNearM : cls === 'small' ? budget.smallNearM : budget.grassM, cullM: cls === 'grass' ? budget.grassM : Infinity });
  }
  let last: { x: number; z: number } | null = null;
  const show = (mesh: Mesh | null, n: number): void => { if (!mesh) return; mesh.setEnabled(n > 0); if (n > 0) { mesh.thinInstanceCount = n; mesh.thinInstanceBufferUpdated('matrix'); } };
  const field: NatureField = {
    root, tier,
    update(eye, force = false) {
      if (!force && last && Math.hypot(eye.x - last.x, eye.z - last.z) < RESORT_M) return;
      last = { x: eye.x, z: eye.z };
      for (const b of batches) {
        b.nNear = b.nFar = 0;
        for (const it of b.items) {
          const d = Math.hypot(it.p.x - eye.x, it.p.z - eye.z);
          it.near = d < b.nearM * (it.near ? LOD_HYSTERESIS : 1);
          if (it.near) b.nearBuf.set(it.m, 16 * b.nNear++); else if (b.farBuf && d < b.cullM) b.farBuf.set(it.m, 16 * b.nFar++);
        }
        show(b.near, b.nNear); show(b.far, b.nFar);
      }
    },
    stats() {
      const out: NatureStats = { draws: 0, triangles: 0, near: 0, far: 0, grass: 0, kinds: {} };
      for (const b of batches) {
        const tn = natureGeo(b.kind, 'near').tris, tf = natureGeo(b.kind, 'far').tris, grass = KIND_CLASS[b.kind] === 'grass';
        out.draws += (b.nNear ? 1 : 0) + (b.nFar ? 1 : 0); out.triangles += tn * b.nNear + tf * b.nFar;
        if (grass) out.grass += b.nNear; else { out.near += b.nNear; out.far += b.nFar; }
        out.kinds[b.kind] = { near: b.nNear, far: b.nFar };
      }
      return out;
    },
    takeShade: (sh) => mat.setShade(sh),
    casters: () => castersOf(batches.flatMap((b) => b.items.map((i) => i.p))),
    dispose() { for (const b of batches) { b.near.dispose(); b.far?.dispose(); } root.dispose(); mat.release(); },
  };
  const cam = scene.activeCamera; field.update(cam ? cam.globalPosition : { x: 0, y: 0, z: 0 }, true);
  return field;
}
