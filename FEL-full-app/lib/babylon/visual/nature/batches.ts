/**
 * THE BATCHES, shared by the code-made sets (nature, street, and the sets after them). Everything of one kind at one
 * distance is ONE draw (thin instances of one shape), whatever the count.
 *
 *   near / far   nearer than a kind's line it is the near shape; beyond, the far one. Leaving the near ring takes 12 %
 *                further than entering it, so a thing on the line does not flicker
 *   cull         a kind may be dropped past a distance (grass, small street things on a phone)
 *   cost         placements are sorted into their batches only when the eye has moved 1.5 m, never per frame
 *
 * A set of batches is one box for culling. A world wider than a few hundred metres mounts one per district.
 */
import { BoundingInfo, Matrix, Mesh, Quaternion, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import type { Material, Scene } from '@babylonjs/core';
import { LOD_HYSTERESIS } from './natureOne';

/** A shape as plain arrays (natureGeo.ts makes them; any set may). */
export interface BatchGeo { positions: Float32Array; normals: Float32Array; uvs: Float32Array; colors: Float32Array; uvs2: Float32Array; indices: Uint32Array; tris: number; height: number; halfWidth: number }
export interface BatchPlacement<K extends string = string> {
  kind: K; x: number; z: number;
  /** The ground's height there (m); 0 if not given. */
  y?: number;
  /** Turn about the upright (radians), overall size, and extra height on top of the size (1 = as built). */
  yaw?: number; scale?: number; tall?: number;
}
export interface BatchSpec<K extends string> {
  /** Names the meshes: `<name>_<kind>_<near|far>`. */
  name: string; kinds: readonly K[]; material: Material;
  geo(kind: K, lod: 'near' | 'far'): BatchGeo;
  /** Near inside this (m). No far shape: nothing is drawn beyond it. Dropped altogether past `cullM` (default: never). */
  nearM(kind: K): number; hasFar(kind: K): boolean; cullM?(kind: K): number;
}
export interface BatchCounts<K extends string> { draws: number; triangles: number; kinds: Partial<Record<K, { near: number; far: number }>> }
export interface Batches<K extends string> {
  root: TransformNode;
  /** Sort the placements for where the eye is. Cheap to call every frame: it works only when the eye has moved. */
  update(eye: { x: number; y: number; z: number }, force?: boolean): void;
  counts(): BatchCounts<K>;
  dispose(): void;
}

/** How far the eye moves before the batches are sorted again (m). */
export const RESORT_M = 1.5;

export function geoMesh(scene: Scene, name: string, g: BatchGeo): Mesh {
  const mesh = new Mesh(name, scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.uvs = g.uvs; vd.uvs2 = g.uvs2; vd.colors = g.colors; vd.indices = g.indices;
  vd.applyToMesh(mesh); mesh.hasVertexAlpha = false; return mesh;
}

interface Batch<K extends string> { kind: K; items: { p: BatchPlacement<K>; m: Float32Array; near: boolean }[]; near: Mesh; far: Mesh | null; nearBuf: Float32Array; farBuf: Float32Array | null; nNear: number; nFar: number; nearM: number; cullM: number }

export function mountBatches<K extends string>(scene: Scene, spec: BatchSpec<K>, placements: readonly BatchPlacement<K>[]): Batches<K> {
  const root = new TransformNode(spec.name, scene), batches: Batch<K>[] = [];
  const q = new Quaternion(), s = new Vector3(), t = new Vector3(), mx = new Matrix();
  for (const kind of spec.kinds) {
    const mine = placements.filter((p) => p.kind === kind); if (!mine.length) continue;
    const gn = spec.geo(kind, 'near'), min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity);
    const items = mine.map((p) => {
      const sc = p.scale ?? 1, m = new Float32Array(16), reach = gn.halfWidth * sc + 1, y = p.y ?? 0;
      Quaternion.RotationYawPitchRollToRef(p.yaw ?? 0, 0, 0, q); s.set(sc, sc * (p.tall ?? 1), sc); t.set(p.x, y, p.z); Matrix.ComposeToRef(s, q, t, mx); mx.copyToArray(m);
      min.minimizeInPlaceFromFloats(p.x - reach, y - 0.5, p.z - reach); max.maximizeInPlaceFromFloats(p.x + reach, y + gn.height * sc * (p.tall ?? 1) + 1, p.z + reach);
      return { p, m, near: false };
    });
    const make = (lod: 'near' | 'far'): Mesh => {
      const mesh = geoMesh(scene, `${spec.name}_${kind}_${lod}`, spec.geo(kind, lod)); mesh.material = spec.material; mesh.parent = root; mesh.isPickable = false; mesh.doNotSyncBoundingInfo = true;
      mesh.setEnabled(false); return mesh;
    };
    const near = make('near'), far = spec.hasFar(kind) ? make('far') : null, nearBuf = new Float32Array(items.length * 16), farBuf = far ? new Float32Array(items.length * 16) : null;
    near.thinInstanceSetBuffer('matrix', nearBuf, 16, false); if (far && farBuf) far.thinInstanceSetBuffer('matrix', farBuf, 16, false);
    near.setBoundingInfo(new BoundingInfo(min, max)); far?.setBoundingInfo(new BoundingInfo(min, max));
    batches.push({ kind, items, near, far, nearBuf, farBuf, nNear: 0, nFar: 0, nearM: spec.nearM(kind), cullM: spec.cullM?.(kind) ?? Infinity });
  }
  let last: { x: number; z: number } | null = null;
  const show = (mesh: Mesh | null, n: number): void => { if (!mesh) return; mesh.setEnabled(n > 0); if (n > 0) { mesh.thinInstanceCount = n; mesh.thinInstanceBufferUpdated('matrix'); } };
  return {
    root,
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
    counts() {
      const out: BatchCounts<K> = { draws: 0, triangles: 0, kinds: {} };
      for (const b of batches) {
        out.draws += (b.nNear ? 1 : 0) + (b.nFar ? 1 : 0); out.triangles += spec.geo(b.kind, 'near').tris * b.nNear + (b.nFar ? spec.geo(b.kind, 'far').tris * b.nFar : 0);
        out.kinds[b.kind] = { near: b.nNear, far: b.nFar };
      }
      return out;
    },
    dispose() { for (const b of batches) { b.near.dispose(); b.far?.dispose(); } root.dispose(); },
  };
}
