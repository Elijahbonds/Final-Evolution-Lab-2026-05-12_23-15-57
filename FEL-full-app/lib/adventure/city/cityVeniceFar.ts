/**
 * VENICE FROM THE CITY, ITS SMALL STILL THINGS AS ONE MESH (lane/homes-cities, 2026-12-29; knob `city.veniceFar`; rides cityVeniceCull).
 *
 * WHY. The dearest frame of a phone's city is the Commons' stop looking back over Venice: 76 draws of 76 and 55 meshes of 56, and nothing new
 * could go on in the city. Venice is 180 to 300 m off there. Its posts, light poles, benches, bushes, low palms and the pier are plain
 * painted shapes, each its own mesh with its own material: seven draws for things a pixel or two wide.
 *
 * WHAT. From the city, once all of them are further than VENICE_FAR_M from the camera, they are drawn as one mesh: the same triangles at the
 * same places, each keeping its material's colour as vertex colour, under one material made from theirs. The members go to the cull's hidden
 * layer, and come back the moment you are nearer, or in the park. Anything with a texture, glass, water, light of its own or movement is
 * never a member. Venice's watchers and its gulls, a metre and a half tall, are not drawn past VENICE_CROWD_M: three pixels on a phone, with a sixth
 * of their colour left by the haze.
 */
import { Color3, Matrix, Mesh, PBRMaterial, Vector3, VertexBuffer, VertexData, type AbstractMesh, type InstancedMesh, type Scene, type TransformNode } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';

/** city.veniceFar: 1 = as above; 0 = each its own mesh, and the watchers drawn to the hide distance, as before. Needs city.veniceCull. */
export const CITY_VENICE_FAR = 1;
export const cityVeniceFarOn = (): boolean => feel('city.veniceFar', CITY_VENICE_FAR) >= 0.5;
/** One mesh once every member is this far (m); each its own again this much nearer. Watchers are drawn to VENICE_CROWD_M. [TUNE] */
export const VENICE_FAR_M = 80, VENICE_FAR_HYST_M = 10, VENICE_CROWD_M = 230;

/** Pure: a still, solid, plainly painted thing (no texture, no glass or water, no light of its own, nothing that moves). */
export interface FarTraits { pbr: boolean; textured: boolean; alpha: number; roughness: number; glow: number; skinned: boolean; still: boolean; observed: boolean; visibility: number; tris: number }
export const farBakeable = (t: FarTraits): boolean => t.pbr && !t.textured && t.alpha >= 1 && t.roughness >= 0.3 && t.glow < 0.06 && !t.skinned && t.still && !t.observed && t.visibility === 1 && t.tris > 0 && t.tris < 6000;
const store = (m: Mesh): { matrixData?: Float32Array | null; instancesCount?: number } | undefined => (m as unknown as { _thinInstanceDataStorage?: { matrixData?: Float32Array | null; instancesCount?: number } })._thinInstanceDataStorage;
export function farTraits(m: AbstractMesh): FarTraits {
  const src = ((m as InstancedMesh).sourceMesh ?? m) as Mesh, t = m.material, pbr = t instanceof PBRMaterial, p = t as PBRMaterial;
  return { pbr, textured: pbr && !!(p.albedoTexture || p.bumpTexture || p.emissiveTexture || p.metallicTexture || p.opacityTexture), alpha: t?.alpha ?? 0, roughness: pbr ? p.roughness ?? 1 : 0, glow: pbr ? Math.max(p.emissiveColor.r, p.emissiveColor.g, p.emissiveColor.b) : 1,
    skinned: !!m.skeleton || !!src.morphTargetManager || m.billboardMode !== 0, still: m.isWorldMatrixFrozen && !m.animations.length, observed: !!(m as Mesh).onBeforeRenderObservable?.hasObservers(), visibility: m.visibility, tris: (src.getTotalIndices() / 3) * Math.max(1, src.thinInstanceCount ?? 0) };
}

/** Every member's triangles where they stand in the world, with their materials' colours. */
export function farGeometryOf(members: readonly AbstractMesh[]): VertexData {
  const pos: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [], w = new Matrix(), v = new Vector3(), q = new Vector3();
  for (const m of members) {
    const src = ((m as InstancedMesh).sourceMesh ?? m) as Mesh, P = src.getVerticesData(VertexBuffer.PositionKind), N = src.getVerticesData(VertexBuffer.NormalKind), C = src.getVerticesData(VertexBuffer.ColorKind), I = src.getIndices(); if (!P || !I) continue;
    const c = (m.material as PBRMaterial).albedoColor ?? Color3.White(), thin = (m as Mesh).thinInstanceCount ?? 0, data = thin ? store(m as Mesh)?.matrixData : null, own = m.computeWorldMatrix(true), stride = C ? C.length / (P.length / 3) : 0;
    for (let k = 0; k < Math.max(1, thin); k++) {
      if (thin && !data) break;
      if (data) Matrix.FromArrayToRef(data, k * 16, w); else Matrix.IdentityToRef(w); w.multiplyToRef(own, w);
      const base = pos.length / 3, flip = w.determinant() < 0;
      for (let i = 0; i < P.length / 3; i++) {
        Vector3.TransformCoordinatesFromFloatsToRef(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], w, v); pos.push(v.x, v.y, v.z);
        if (N) { Vector3.TransformNormalFromFloatsToRef(N[i * 3], N[i * 3 + 1], N[i * 3 + 2], w, q); q.normalize(); nrm.push(q.x, q.y, q.z); } else nrm.push(0, 1, 0);
        col.push(c.r * (C ? C[i * stride] : 1), c.g * (C ? C[i * stride + 1] : 1), c.b * (C ? C[i * stride + 2] : 1), 1);
      }
      for (let i = 0; i < I.length; i += 3) idx.push(base + I[i], base + I[i + (flip ? 2 : 1)], base + I[i + (flip ? 1 : 2)]);
    }
  }
  const d = new VertexData(); d.positions = pos; d.normals = nrm; d.colors = col; d.indices = idx; return d;
}

export interface VeniceFar {
  /** The pieces of Venice as last scanned (their own meshes, never someone else's hidden ones). */
  scan(pieces: readonly AbstractMesh[]): void;
  /** This look: `nearM(m)` is a piece's nearest distance. True for a member: the one mesh draws it, so its owner hides it. */
  look(nearM: (m: AbstractMesh) => number, hideM: number): void;
  has(m: AbstractMesh): boolean;
  readonly mesh: Mesh | null;
  off(): void;
  dispose(): void;
}
export function mountVeniceFar(scene: Scene, root: TransformNode): VeniceFar {
  let members = new Set<AbstractMesh>(), key = '', mesh: Mesh | null = null, mat: PBRMaterial | null = null, on = false;
  const drop = (): void => { mesh?.dispose(); mesh = null; mat?.dispose(); mat = null; };
  return {
    scan(pieces) {
      const list = pieces.filter((m) => m.isEnabled() && m.isVisible && farBakeable(farTraits(m))), k = list.map((m) => `${m.uniqueId}.${(m as Mesh).thinInstanceCount ?? 0}`).join();
      if (k === key) return;
      key = k; drop(); members = new Set(list.length > 1 ? list : []); on = false;
    },
    look(nearM, hideM) {
      if (!members.size) return;
      let lo = Infinity; for (const m of members) if (!m.isDisposed()) lo = Math.min(lo, nearM(m));
      on = lo > (on ? VENICE_FAR_M - VENICE_FAR_HYST_M : VENICE_FAR_M);
      if (on && !mesh) {   // made once, the first time it is needed
        const from = [...members][0].material as PBRMaterial; mesh = new Mesh('venice_far_still', scene); farGeometryOf([...members]).applyToMesh(mesh, false);
        mat = from.clone('venice_far_mat') as PBRMaterial; mat.albedoColor = Color3.White(); mat.emissiveColor = Color3.Black(); mat.metallic = 0; mat.roughness = 0.9; mat.backFaceCulling = false;   // their windings differ: all shapes are closed or thin
        mesh.material = mat; mesh.isPickable = false; mesh.setParent(root); mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true;
      }
      if (mesh) mesh.isVisible = on && lo < hideM;
    },
    has: (m) => on && members.has(m),
    get mesh() { return mesh; },
    off() { on = false; if (mesh) mesh.isVisible = false; },
    dispose() { on = false; members = new Set(); key = ''; drop(); },
  };
}
