/**
 * #29 Night arena lighting: floodlight floor pools, soft floor sheen, and cyan backboard edge
 * (behind `look.p5NightArena`, default 0).
 */
import { Color3, Mesh, StandardMaterial, VertexData } from '@babylonjs/core';
import type { PBRMaterial, Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import type { VenueMood } from './moods';
import type { QualityTier } from './QualityTier';
import { sceneModeId } from './lookPolicy';
import { phase5Allowed } from './phase5Guard';
import { fixtureRole } from './FixtureLights';
import { isHoopScanMesh } from '../visual/glassBackboard';

export const P5_NIGHT_ARENA = 0;
export const P5_BOARD_EDGE_COLOR = '#00E5FF';
export const P5_BOARD_EDGE_INTENSITY = 0.6;
export const P5_BOARD_EDGE_WIDTH_M = 0.025;

export function p5NightArenaOn(modeId: string | null | undefined): boolean {
  if (!phase5Allowed(modeId)) return false;
  try {
    return feel('look.p5NightArena', P5_NIGHT_ARENA) >= 0.5;
  } catch {
    return P5_NIGHT_ARENA >= 0.5;
  }
}

export interface Phase5NightArenaHandle {
  readonly poolsMesh: Mesh | null;
  readonly poolCount: number;
  readonly boardEdgeMesh: Mesh | null;
  dispose(): void;
}

function buildPoolsMesh(scene: Scene, pools: Array<{ x: number; z: number; radius: number }>): Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const warm = Color3.FromHexString('#fff1d0');
  const SEGS = 16;

  for (const p of pools) {
    const base = positions.length / 3;
    const y = 0.015;
    positions.push(p.x, y, p.z);
    normals.push(0, 1, 0);
    colors.push(warm.r, warm.g, warm.b, 0.22);
    for (let i = 0; i < SEGS; i++) {
      const a = (i / SEGS) * Math.PI * 2;
      positions.push(p.x + Math.cos(a) * p.radius, y, p.z + Math.sin(a) * p.radius);
      normals.push(0, 1, 0);
      colors.push(warm.r, warm.g, warm.b, 0);
    }
    for (let i = 0; i < SEGS; i++) {
      const next = (i + 1) % SEGS;
      indices.push(base, base + 1 + i, base + 1 + next);
    }
  }

  const mesh = new Mesh('p5_night_pools', scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.colors = colors;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  const mat = new StandardMaterial('p5_night_pools_mat', scene);
  mat.disableLighting = true;
  mat.emissiveColor = Color3.White();
  mat.zOffset = -2;
  mat.backFaceCulling = false;
  mesh.material = mat;
  mesh.hasVertexAlpha = true;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  return mesh;
}

function buildBoardEdgeMesh(scene: Scene, hoops: Array<{ x: number; y: number; z: number; w: number; h: number }>): Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const t = P5_BOARD_EDGE_WIDTH_M;

  const pushQuad = (x0: number, y0: number, x1: number, y1: number, z: number) => {
    const base = positions.length / 3;
    positions.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z);
    normals.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (const h of hoops) {
    const hw = h.w * 0.5;
    const hh = h.h * 0.5;
    pushQuad(h.x - hw, h.y + hh - t, h.x + hw, h.y + hh, h.z);
    pushQuad(h.x - hw, h.y - hh, h.x + hw, h.y - hh + t, h.z);
    pushQuad(h.x - hw, h.y - hh, h.x - hw + t, h.y + hh, h.z);
    pushQuad(h.x + hw - t, h.y - hh, h.x + hw, h.y + hh, h.z);
  }

  const mesh = new Mesh('p5_board_edge', scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  const mat = new StandardMaterial('p5_board_edge_mat', scene);
  mat.disableLighting = true;
  mat.emissiveColor = Color3.FromHexString(P5_BOARD_EDGE_COLOR).scale(P5_BOARD_EDGE_INTENSITY);
  mat.backFaceCulling = false;
  mesh.material = mat;
  mesh.metadata = { edgeColor: P5_BOARD_EDGE_COLOR, edgeIntensity: P5_BOARD_EDGE_INTENSITY };
  mesh.isPickable = false;
  return mesh;
}

export function mountPhase5NightArena(
  scene: Scene,
  mood: VenueMood,
  tier: QualityTier,
): Phase5NightArenaHandle | null {
  const modeId = sceneModeId(scene);
  if (!p5NightArenaOn(modeId)) return null;
  const isNightLocation = Boolean((scene.metadata as { felNightLocation?: unknown } | null | undefined)?.felNightLocation);
  if (mood !== 'nightGame' && !isNightLocation) return null;

  const pools: Array<{ x: number; z: number; radius: number }> = [];
  const hoops: Array<{ x: number; y: number; z: number; w: number; h: number }> = [];

  for (const m of scene.meshes) {
    if (!m.isEnabled()) continue;
    const role = fixtureRole(m.name, m.material?.name ?? null);
    if (role === 'flood' || role === 'lamp') {
      m.computeWorldMatrix(true);
      const pos = m.getAbsolutePosition();
      pools.push({ x: pos.x, z: pos.z, radius: role === 'flood' ? 4.5 : 2.6 });
    }
    if (isHoopScanMesh(m)) {
      m.computeWorldMatrix(true);
      const bb = m.getBoundingInfo().boundingBox;
      const cx = (bb.minimumWorld.x + bb.maximumWorld.x) * 0.5;
      const cy = (bb.minimumWorld.y + bb.maximumWorld.y) * 0.5;
      const cz = (bb.minimumWorld.z + bb.maximumWorld.z) * 0.5;
      const w = Math.max(1.2, bb.maximumWorld.x - bb.minimumWorld.x);
      const h = Math.max(0.9, bb.maximumWorld.y - bb.minimumWorld.y);
      hoops.push({ x: cx, y: cy, z: cz, w, h });
    }
  }

  const poolsMesh = pools.length > 0 ? buildPoolsMesh(scene, pools) : null;
  const boardEdgeMesh = hoops.length > 0 ? buildBoardEdgeMesh(scene, hoops) : null;

  const savedFloors: Array<{ mat: PBRMaterial; roughness: number }> = [];
  if (tier !== 'mobile') {
    for (const mat of scene.materials) {
      const pbr = mat as unknown as Partial<PBRMaterial>;
      if (typeof pbr.roughness === 'number' && /court|floor/i.test(mat.name)) {
        savedFloors.push({ mat: mat as PBRMaterial, roughness: pbr.roughness });
        (mat as PBRMaterial).roughness = 0.48;
      }
    }
  }

  return {
    poolsMesh,
    poolCount: pools.length,
    boardEdgeMesh,
    dispose() {
      if (poolsMesh && !poolsMesh.isDisposed()) poolsMesh.dispose(false, true);
      if (boardEdgeMesh && !boardEdgeMesh.isDisposed()) boardEdgeMesh.dispose(false, true);
      for (const s of savedFloors) s.mat.roughness = s.roughness;
    },
  };
}
