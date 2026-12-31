/**
 * THE WATER BETWEEN THE CITY AND THE COAST (lane/travel, world.seams): the Coast's own water, from the city's shore and its harbour out. The city's sea was
 * a flat sheet that the haze painted the colour of sand. Made while the city loads, seen from your first flight; one mesh, one draw; it fades in, and at the
 * shore it thins out into Venice's surf, which stays as it is. Only with world.seams: off = today's city, nothing made.
 */
import { Color3, Mesh, PBRMaterial, VertexBuffer, VertexData, type Scene, type TransformNode } from '@babylonjs/core';
import { CITY_RECT } from '@/lib/adventure/city/cityLayout';
import { waveNormals, WAVE_TILE_M } from '@/lib/adventure/coast/zoneView';
import { oceanShade, type OceanLight } from '@/lib/babylon/visual/OceanSurface';
import { OCEAN_LOOK } from '@/lib/adventure/coast/shoreFoam';

/** The surf's end, where this water is whole, and how far out it runs (m, x). It fades into the haze between `fade`. [TUNE] */
export const STRAIT = { surfX: -158, wholeX: -190, farM: 2400, y: -0.36, fade: [220, 1500] as const, fadeInSec: 1.5 };

/** The harbour's cells (cityLayout edge.harbour), as two blocks. */
const HARBOUR_Z = CITY_RECT.minZ + 11 * 64;
const EDGE_WATER = [{ x0: -160, x1: 160, z0: HARBOUR_Z, z1: HARBOUR_Z + 3 * 64 }, { x0: -160, x1: -32, z0: HARBOUR_Z + 3 * 64, z1: CITY_RECT.maxZ }];

/** Corners: x, z, how whole. The open sea in strips (so the thinning at the shore is only there), then the harbour under Venice. Pure. */
export function straitGeometry(): { positions: number[]; indices: number[]; colors: number[]; uvs: number[] } {
  const positions: number[] = [], indices: number[] = [], colors: number[] = [], uvs: number[] = [];
  const quad = (x0: number, x1: number, z0: number, z1: number, a0: number, a1: number): void => {
    const n = positions.length / 3;
    for (const [x, z, a] of [[x0, z0, a0], [x1, z0, a1], [x1, z1, a1], [x0, z1, a0]]) { positions.push(x, STRAIT.y, z); colors.push(1, 1, 1, a); uvs.push(x / WAVE_TILE_M, z / WAVE_TILE_M); }
    indices.push(n, n + 2, n + 1, n, n + 3, n + 2);
  };
  const z0 = CITY_RECT.minZ - STRAIT.farM, z1 = CITY_RECT.maxZ + STRAIT.farM;
  quad(CITY_RECT.minX - STRAIT.farM, STRAIT.wholeX, z0, z1, 1, 1);
  quad(STRAIT.wholeX, STRAIT.surfX, z0, HARBOUR_Z, 1, 0);
  // from the harbour south there is no beach: whole right up to the quay, and past the city's south side
  quad(STRAIT.wholeX, CITY_RECT.minX, HARBOUR_Z, z1, 1, 1);
  for (const c of EDGE_WATER) quad(c.x0, c.x1, c.z0, c.z1, 1, 1);
  quad(CITY_RECT.minX, CITY_RECT.maxX + STRAIT.farM, CITY_RECT.maxZ, z1, 1, 1);
  return { positions, indices, colors, uvs };
}

export interface StraitSea { /** out of sight until `show` */ mesh: Mesh; show(): void; frame(dt: number): void; dispose(): void }

/** The water round the Sanctuary's island: one sheet to the horizon. Pure. */
export function isleSeaGeometry(half = 1600): ReturnType<typeof straitGeometry> {
  const u = half / WAVE_TILE_M, at = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  return { positions: at.flatMap(([x, z]) => [x * half, STRAIT.y, z * half]), indices: [0, 2, 1, 0, 3, 2], colors: at.flatMap(() => [1, 1, 1, 1]), uvs: at.flatMap(([x, z]) => [x * u, z * u]) };
}

/** The build, a step at a time. */
export function* straitSteps(scene: Scene, parent: TransformNode, light: OceanLight | undefined, g: ReturnType<typeof straitGeometry> = straitGeometry()): Generator<void, StraitSea> {
  const waves = yield* waveNormals(scene);
  yield;
  const mat = new PBRMaterial('strait_sea_mat', scene);
  mat.albedoColor = Color3.FromHexString('#1C6F88').toLinearSpace(); mat.metallic = 0; mat.roughness = 0.12; mat.environmentIntensity = 0.9;
  mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND; mat.bumpTexture = waves; mat.backFaceCulling = false; mat.alpha = 0;
  mat.fogEnabled = false;   // it has its own far end, in the haze's own colour, further out than the haze over the streets
  const shade = oceanShade(mat, { foam: OCEAN_LOOK.foam, horizon: scene.fogColor.toHexString(), shoreZ: 1e6, fade: [...STRAIT.fade], ...(light ? { light } : {}) });
  const m = new Mesh('strait_sea', scene), d = new VertexData();
  d.positions = g.positions; d.indices = g.indices; d.uvs = g.uvs; d.normals = g.positions.map((_, i) => (i % 3 === 1 ? 1 : 0)); d.applyToMesh(m);
  m.setVerticesData(VertexBuffer.ColorKind, g.colors); m.hasVertexAlpha = true;
  m.material = mat; m.parent = parent; m.isPickable = false; m.alphaIndex = 11; m.metadata = { felNoFade: true, felNoInk: true }; m.freezeWorldMatrix(); m.setEnabled(false);
  let t = 0, k = 0;
  return {
    mesh: m, show() { m.setEnabled(true); },
    frame(dt) {
      if (!m.isEnabled(false)) return;
      t += dt; k = Math.min(1, k + dt / STRAIT.fadeInSec);
      mat.alpha = 0.97 * k;
      waves.uOffset = (t * 0.012) % 1; waves.vOffset = (t * 0.007) % 1; shade.setTime(t);
    },
    dispose() { m.dispose(); waves.dispose(); mat.dispose(); },
  };
}
