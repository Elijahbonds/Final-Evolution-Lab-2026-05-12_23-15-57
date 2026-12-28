/**
 * #30 Living arenas & mid-ground depth (bleachers, benches, fence/banner framing, crowd)
 * (behind `venue.p5LivingArena`, default 0).
 * Q-4: mounts actual thin-instanced procedural crowd figures (`p5_crowd`, 36 desktop / 16 mobile)
 * at planned bleacher seats, and returns null on Venice when `opts.location`, scene metadata
 * (`felLocation`/`location`), or `venice_boardwalk` mesh indicates Venice.
 * N-2: disposes all newly created materials with meshes (`dispose(false, true)`).
 */
import { Color3, Matrix, Mesh, StandardMaterial, VertexData } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import type { QualityTier } from '../scene/QualityTier';
import { sceneModeId } from '../scene/lookPolicy';
import { phase5Allowed } from '../scene/phase5Guard';

export const P5_LIVING_ARENA = 0;
export const LIVING_ARENA_PALETTE = ['#FFD700', '#00E5FF', '#1d2430'] as const;

export function p5LivingArenaOn(modeId: string | null | undefined): boolean {
  if (!phase5Allowed(modeId)) return false;
  try {
    return feel('venue.p5LivingArena', P5_LIVING_ARENA) >= 0.5;
  } catch {
    return P5_LIVING_ARENA >= 0.5;
  }
}

export interface LivingArenaOpts {
  readonly location?: string | null;
  readonly cameraZ?: number;
  readonly minX?: number;
  readonly maxX?: number;
  readonly minZ?: number;
  readonly maxZ?: number;
}

export interface CrowdSeat {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Phase5LivingArenaHandle {
  readonly benches: Mesh;
  readonly fence: Mesh;
  readonly signs: Mesh;
  readonly crowdMesh: Mesh;
  readonly crowdSeats: readonly CrowdSeat[];
  readonly signPalette: readonly string[];
  dispose(): void;
}

function addBox(
  positions: number[],
  normals: number[],
  colors: number[],
  indices: number[],
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  col: Color3,
): void {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const faces: Array<{ n: [number, number, number]; v: [number, number, number][] }> = [
    { n: [0, 1, 0], v: [[-hx, hy, -hz], [hx, hy, -hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, -1, 0], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, -hy, -hz], [-hx, -hy, -hz]] },
    { n: [1, 0, 0], v: [[hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], [hx, -hy, hz]] },
    { n: [-1, 0, 0], v: [[-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz], [-hx, -hy, -hz]] },
    { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
  ];
  for (const f of faces) {
    const base = positions.length / 3;
    for (const [vx, vy, vz] of f.v) {
      positions.push(cx + vx, cy + vy, cz + vz);
      normals.push(f.n[0], f.n[1], f.n[2]);
      colors.push(col.r, col.g, col.b, 1);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function makeMesh(
  scene: Scene,
  name: string,
  positions: number[],
  normals: number[],
  colors: number[],
  indices: number[],
): Mesh {
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.colors = colors;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  const mat = new StandardMaterial(`${name}_mat`, scene);
  mat.specularColor = Color3.Black();
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.metadata = { felMidgroundFootprint: true };
  return mesh;
}

function isVeniceNodeName(name: string): boolean {
  const n = name.toLowerCase();
  return n === 'venice_boardwalk' || n.includes('venice_boardwalk') || n.startsWith('vb_');
}

export function isVeniceScene(scene: Scene, location?: string | null): boolean {
  if (typeof location === 'string' && location.toLowerCase().includes('venice')) return true;
  const meta = (scene.metadata ?? {}) as Record<string, unknown>;
  const metaLoc = meta.felLocation ?? meta.location;
  if (typeof metaLoc === 'string' && metaLoc.toLowerCase().includes('venice')) return true;
  if ((scene.transformNodes ?? []).some((tn) => isVeniceNodeName(tn.name))) return true;
  return (scene.meshes ?? []).some((m) => isVeniceNodeName(m.name));
}

export function mountPhase5LivingArena(
  scene: Scene,
  tier: QualityTier,
  opts: LivingArenaOpts = {},
): Phase5LivingArenaHandle | null {
  const modeId = sceneModeId(scene);
  if (!p5LivingArenaOn(modeId)) return null;
  if (isVeniceScene(scene, opts.location)) return null;

  const minX = opts.minX ?? -14;
  const maxX = opts.maxX ?? 14;
  const minZ = opts.minZ ?? -10;
  const maxZ = opts.maxZ ?? 10;
  const spanX = Math.max(8, maxX - minX);
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const camZ = opts.cameraZ ?? 16;

  // 1. Benches + bleachers
  const bPos: number[] = [], bNorm: number[] = [], bCol: number[] = [], bIdx: number[] = [];
  const benchC = Color3.FromHexString('#6b4f3a');
  const bleacherC = Color3.FromHexString('#5c6370');
  for (const side of [-1, 1]) {
    const bx = side < 0 ? minX - 2.2 : maxX + 2.2;
    addBox(bPos, bNorm, bCol, bIdx, bx, 0.45, cz, 0.65, 0.12, 4.2, benchC);
  }
  const farZ = minZ - 3.6;
  for (let row = 0; row < 2; row++) {
    addBox(bPos, bNorm, bCol, bIdx, cx, 0.55 + row * 0.55, farZ - row * 0.9, spanX * 0.85, 0.18, 0.72, bleacherC);
  }
  const benches = makeMesh(scene, 'p5_benches', bPos, bNorm, bCol, bIdx);

  // 2. Perimeter fence
  const fPos: number[] = [], fNorm: number[] = [], fCol: number[] = [], fIdx: number[] = [];
  const postC = Color3.FromHexString('#1d2430');
  const fenceZ = farZ - 2.4;
  for (let k = -2; k <= 2; k++) {
    addBox(fPos, fNorm, fCol, fIdx, cx + k * (spanX * 0.24), 1.4, fenceZ, 0.14, 2.8, 0.14, postC);
  }
  const fence = makeMesh(scene, 'p5_fence', fPos, fNorm, fCol, fIdx);

  // 3. Signs/banners in strict palette (#FFD700, #00E5FF, #1d2430)
  const sPos: number[] = [], sNorm: number[] = [], sCol: number[] = [], sIdx: number[] = [];
  addBox(sPos, sNorm, sCol, sIdx, cx, 2.35, fenceZ + 0.12, spanX * 0.92, 0.42, 0.08, Color3.FromHexString('#1d2430'));
  addBox(sPos, sNorm, sCol, sIdx, cx - spanX * 0.22, 2.35, fenceZ + 0.18, spanX * 0.36, 0.22, 0.05, Color3.FromHexString('#00E5FF'));
  addBox(sPos, sNorm, sCol, sIdx, cx + spanX * 0.22, 2.35, fenceZ + 0.18, spanX * 0.36, 0.22, 0.05, Color3.FromHexString('#FFD700'));
  const signs = makeMesh(scene, 'p5_signs', sPos, sNorm, sCol, sIdx);

  // 4. Crowd seats (strictly kept behind far sideline, never in camera line z >= camZ - 4)
  const seatCount = tier === 'mobile' ? 16 : 36;
  const perRow = Math.ceil(seatCount / 2);
  const crowdSeats: CrowdSeat[] = [];
  for (let i = 0; i < seatCount; i++) {
    const row = i < perRow ? 0 : 1;
    const colIdx = i % perRow;
    const frac = perRow > 1 ? colIdx / (perRow - 1) - 0.5 : 0;
    const sx = cx + frac * spanX * 0.78;
    const sz = Math.min(camZ - 6, farZ - row * 0.9);
    const sy = 0.64 + row * 0.55;
    crowdSeats.push({ x: sx, y: sy, z: sz });
  }

  // Q-4: Mount actual thin-instanced crowd meshes at every planned seat
  const cPos: number[] = [], cNorm: number[] = [], cCol: number[] = [], cIdx: number[] = [];
  addBox(cPos, cNorm, cCol, cIdx, 0, 0.35, 0, 0.42, 0.62, 0.24, Color3.FromHexString('#1d2430'));
  addBox(cPos, cNorm, cCol, cIdx, 0, 0.80, 0, 0.24, 0.24, 0.24, Color3.FromHexString('#c99d7c'));
  const crowdMesh = makeMesh(scene, 'p5_crowd', cPos, cNorm, cCol, cIdx);
  const matBuf = new Float32Array(crowdSeats.length * 16);
  crowdSeats.forEach((s, idx) => {
    Matrix.Translation(s.x, s.y, s.z).copyToArray(matBuf, idx * 16);
  });
  crowdMesh.thinInstanceSetBuffer('matrix', matBuf, 16, true);

  return {
    benches,
    fence,
    signs,
    crowdMesh,
    crowdSeats,
    signPalette: [...LIVING_ARENA_PALETTE],
    dispose() {
      if (!benches.isDisposed()) benches.dispose(false, true);
      if (!fence.isDisposed()) fence.dispose(false, true);
      if (!signs.isDisposed()) signs.dispose(false, true);
      if (!crowdMesh.isDisposed()) crowdMesh.dispose(false, true);
    },
  };
}
