// KIT SURFACES (venue pass, 2026-12-17) — the flat kit models get a surface.
//
// The nature and racing kits ship one flat colour per material: bark, needles, rock, canvas and steel were all the same plastic.
// Each material now carries a DETAIL map (Babylon's: albedo around neutral, a normal, roughness), so the kit's colour, tint and
// brightness stay what they were and only the grain is new. The grain is generated in code (no download), seamless and shared:
// one small texture per kind per scene. Its UVs go in the mesh's SECOND set, boxed off the model's own shape, so a kit that
// samples a palette through its first set is untouched. Knob venue.kitSurfaceV1 (0 = flat, as before).
import { PBRMaterial, RawTexture, Texture, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { encodeDetail } from './groundTextures';
import { modeIsLocked } from './lockedMode';

/** venue.kitSurfaceV1: 1 = the kit models carry a surface; 0 = flat colour, as before. */
export const KIT_SURFACE_V1 = 1;
export const kitSurfaceOn = (): boolean => feel('venue.kitSurfaceV1', KIT_SURFACE_V1) >= 0.5;

export const SURFACES = ['bark', 'leaf', 'needle', 'stone', 'wood', 'metal', 'canvas', 'concrete', 'brick', 'roofTile'] as const;
export type SurfaceKind = (typeof SURFACES)[number];
export const SURFACE_SIZE = 256;
/** Metres one repeat covers, how strongly its light and dark reads, and its relief. */
export const SURFACE: Record<SurfaceKind, { tileM: number; blend: number; bump: number; rough: number }> = {
  bark: { tileM: 1.4, blend: 0.7, bump: 0.8, rough: 0.3 }, leaf: { tileM: 1.6, blend: 0.8, bump: 0.8, rough: 0.3 },
  needle: { tileM: 1.3, blend: 0.8, bump: 0.8, rough: 0.3 }, stone: { tileM: 2.2, blend: 0.7, bump: 0.8, rough: 0.4 },
  wood: { tileM: 1.6, blend: 0.6, bump: 0.5, rough: 0.4 }, metal: { tileM: 1.5, blend: 0.4, bump: 0.25, rough: 0.6 },
  canvas: { tileM: 1.2, blend: 0.35, bump: 0.3, rough: 0.3 }, concrete: { tileM: 3, blend: 0.5, bump: 0.35, rough: 0.5 },
  brick: { tileM: 2, blend: 0.7, bump: 0.8, rough: 0.4 }, roofTile: { tileM: 1.6, blend: 0.7, bump: 0.9, rough: 0.4 },
};

const hash = (x: number, y: number, s: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const wrap = (i: number, n: number): number => ((i % n) + n) % n;
const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));
const fract = (n: number): number => n - Math.floor(n);

/** Value noise on a lattice of `nx` × `ny` cells that wraps at 1, so every tile is seamless. */
export function noise(u: number, v: number, nx: number, ny: number, seed: number): number {
  const x = u * nx, y = v * ny, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number): number => hash(wrap(i, nx), wrap(j, ny), seed);
  return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
}

/** Distance to the nearest point of a jittered wrapping lattice, in cells, and that point's own random value. */
export function cells(u: number, v: number, n: number, seed: number): [number, number] {
  const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y);
  let best = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = wrap(x0 + i, n), cy = wrap(y0 + j, n);
    const d = Math.hypot(x0 + i + hash(cx, cy, seed) - x, y0 + j + hash(cx, cy, seed + 1) - y);
    if (d < best) { best = d; id = hash(cx, cy, seed + 2); }
  }
  return [best, id];
}

/** Pure: how light a surface is at (u, v), 0..1. Wraps in both directions. */
export function surfaceAt(kind: SurfaceKind, u: number, v: number): number {
  const grain = noise(u, v, 64, 64, 5), soft = noise(u, v, 5, 5, 9);
  switch (kind) {
    case 'bark': return clamp01(0.15 + noise(u + (noise(u, v, 4, 6, 3) - 0.5) * 0.06, v, 18, 5, 2) * 0.65 + grain * 0.2);
    case 'leaf': { const [d, id] = cells(u, v, 9, 21); return clamp01(0.25 + (1 - d) * 0.45 + id * 0.3 - (d > 0.62 ? 0.25 : 0)); }
    case 'needle': return clamp01(0.2 + fract(v * 8 + noise(u, v, 16, 8, 6) * 0.5) * 0.45 + noise(u, v, 60, 12, 8) * 0.35);
    case 'stone': { const [d, id] = cells(u, v, 4, 31); return clamp01(0.3 + id * 0.25 + soft * 0.25 + grain * 0.2 - (d > 0.68 ? 0.18 : 0)); }
    case 'wood': {
      const plank = wrap(Math.floor(v * 6), 6), edge = fract(v * 6);
      return clamp01(0.4 + hash(plank, 1, 4) * 0.2 + noise(u, v, 5, 90, 12) * 0.35 - (edge < 0.05 || edge > 0.97 ? 0.4 : 0));
    }
    case 'metal': return clamp01(0.45 + noise(u, v, 3, 128, 14) * 0.12 + soft * 0.2 - (fract(v * 2) < 0.015 || fract(u * 2) < 0.015 ? 0.35 : 0));
    case 'canvas': return clamp01(0.45 + (Math.sin(u * Math.PI * 96) + Math.sin(v * Math.PI * 96)) * 0.07 + noise(u, v, 4, 7, 16) * 0.22);
    case 'concrete': return clamp01(0.4 + soft * 0.3 + grain * 0.2 - (fract(u) < 0.008 || fract(v) < 0.008 ? 0.3 : 0) - (cells(u, v, 22, 41)[0] < 0.12 ? 0.25 : 0));
    case 'brick': {
      const row = wrap(Math.floor(v * 8), 8), x = u * 4 + (row % 2) * 0.5;
      if (fract(x) < 0.04 || fract(v * 8) < 0.09) return 0.2;
      return clamp01(0.5 + hash(wrap(Math.floor(x), 4), row, 17) * 0.3 + grain * 0.15);
    }
    case 'roofTile': return clamp01(0.15 + fract(v * 6) * 0.35 + (Math.sin(u * Math.PI * 20) * 0.5 + 0.5) * 0.35 + grain * 0.1);
  }
}

/** Pure: the detail map's pixels, RGBA (R light around neutral, G / A normal, B roughness). */
export function surfacePixels(kind: SurfaceKind, size = SURFACE_SIZE): Uint8Array {
  const d = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = (y * size + x) * 4;
    d[o] = d[o + 1] = d[o + 2] = Math.round(50 + surfaceAt(kind, x / size, y / size) * 150); d[o + 3] = 255;
  }
  encodeDetail(d, size, { normal: 2.2, rough: 0.5 });
  return new Uint8Array(d.buffer);
}

const cache = new WeakMap<Scene, Map<SurfaceKind, RawTexture>>();
/** The scene's one copy of a surface. */
export function surfaceTexture(scene: Scene, kind: SurfaceKind): RawTexture {
  let m = cache.get(scene);
  if (!m) { m = new Map(); cache.set(scene, m); const gone = m; scene.onDisposeObservable.addOnce(() => { gone.clear(); cache.delete(scene); }); }
  let t = m.get(kind);
  if (!t) {
    t = RawTexture.CreateRGBATexture(surfacePixels(kind), SURFACE_SIZE, SURFACE_SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.name = `fel_surface_${kind}`; t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.coordinatesIndex = 1; t.anisotropicFilteringLevel = 4;
    m.set(kind, t);
  }
  return t;
}

/** Put a surface on a material. The mesh must carry boxed second UVs (boxUv2). */
export function dressMaterial(scene: Scene, mat: PBRMaterial, kind: SurfaceKind): void {
  const s = SURFACE[kind];
  mat.detailMap.texture = surfaceTexture(scene, kind);
  mat.detailMap.diffuseBlendLevel = s.blend; mat.detailMap.bumpLevel = s.bump; mat.detailMap.roughnessBlendLevel = s.rough;
  mat.detailMap.isEnabled = true;
}

/** Pure: box-projected UVs from positions and normals, `scale` repeats per model unit. */
export function boxUvs(pos: ArrayLike<number>, nrm: ArrayLike<number>, scale = 1): Float32Array {
  const n = pos.length / 3, out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3] * scale, y = pos[i * 3 + 1] * scale, z = pos[i * 3 + 2] * scale;
    const ax = Math.abs(nrm[i * 3]), ay = Math.abs(nrm[i * 3 + 1]), az = Math.abs(nrm[i * 3 + 2]);
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
    out[i * 2] = u; out[i * 2 + 1] = v;
  }
  return out;
}

/** Give a mesh the second UV set a surface reads. `scale` = metres per model unit. */
export function boxUv2(mesh: AbstractMesh, kind: SurfaceKind, scale = 1): boolean {
  const p = mesh.getVerticesData(VertexBuffer.PositionKind), n = mesh.getVerticesData(VertexBuffer.NormalKind);
  if (!p || !n) return false;
  mesh.setVerticesData(VertexBuffer.UV2Kind, boxUvs(p, n, scale / SURFACE[kind].tileM), false);
  return true;
}

/** The scale a kit is usually placed at: its models are about one unit tall. */
const KIT_SCALE: Record<string, number> = { nature: 4.6, racing: 2.6, 'city-suburban': 2.2, 'mini-arena': 2.5, 'mini-skate': 2.2 };

/** Pure: which surface one material of one kit model takes; null = leave it (glass, nets, flags' checks, the baked models). */
export function surfaceFor(kit: string, model: string, material: string): SurfaceKind | null {
  if (!(kit in KIT_SCALE)) return null;
  if (kit === 'nature') {
    if (/^leafs/.test(material)) return /pine/.test(model) ? 'needle' : 'leaf';
    if (/^woodBark/.test(material)) return 'bark';
    if (/^wood/.test(material)) return 'wood';
    if (/^rock/.test(model)) return 'stone';
    return material === 'grass' ? 'leaf' : null;
  }
  if (kit === 'racing') {
    if (/^(glass|net|checkers)$/.test(material)) return null;
    if (/^(tent|flag)/.test(model)) return material === 'grey' ? 'metal' : 'canvas';
    if (/^grandStand/.test(model)) return material === 'red' ? 'canvas' : 'concrete';
    return /^barrier/.test(model) ? 'concrete' : 'metal';
  }
  if (kit === 'mini-arena') return /^banner/.test(model) ? 'canvas' : /^tree/.test(model) ? 'leaf' : 'stone';
  if (kit === 'city-suburban') return /^fence/.test(model) ? 'wood' : 'stone';
  return /^rail/.test(model) ? 'metal' : 'concrete';
}

const done = new WeakSet<PBRMaterial>();
/** Give one imported kit mesh its surface. Does nothing with the knob off or for a baked model. */
export function surfaceKitMesh(scene: Scene, mesh: AbstractMesh, kit: string, model: string): SurfaceKind | null {
  const mat = mesh.material;
  if (!kitSurfaceOn() || !(mat instanceof PBRMaterial)) return null;
  const kind = surfaceFor(kit, model, mat.name);
  if (!kind || !boxUv2(mesh, kind, KIT_SCALE[kit])) return null;
  if (!done.has(mat)) { done.add(mat); dressMaterial(scene, mat, kind); }
  // lane/magic-fx repair (2026-12-28): Babylon's fragment shader takes the tangent frame (vTBN) for a detail map, its vertex shader sends one only for a bump map.
  // A model with tangents and no bump map (the mini-arena's walls, columns, banners, statue, tree) so had a shader that never compiled: it was not drawn at
  // all, and the scene was never ready. Nothing reads those tangents, so they go, and the shader works the frame out itself.
  // Karate Endless is locked and stays as it was (lockedMode.ts).
  if (!mat.bumpTexture && !modeIsLocked(mesh.getScene()) && mesh.isVerticesDataPresent(VertexBuffer.TangentKind)) (mesh as { removeVerticesData?: (kind: string) => void }).removeVerticesData?.(VertexBuffer.TangentKind);
  return kind;
}

/** A material cloned for a tint shares the surface instead of carrying a copy of its texture. */
export function shareSurface(scene: Scene, from: PBRMaterial, to: PBRMaterial): void {
  const t = from.detailMap.texture;
  const kind = t ? SURFACES.find((k) => cache.get(scene)?.get(k) === t) : undefined;
  if (!kind) return;
  const copy = to.detailMap.texture;
  dressMaterial(scene, to, kind);
  if (copy && copy !== t) copy.dispose();
}

// ── copies that differ ──────────────────────────────────────────────────────────────────────────────────────────────────

/** How much a planted copy may differ from its neighbour: its size, and how light it is. */
export const PLANT_VARY = { scale: 0.16, light: 0.14 } as const;
/** Pure: is this a plant? Rocks are not: a snow venue's rocks are obstacles and keep the size their collider has. */
export const isPlant = (kit: string, model: string): boolean => kit === 'nature' && /^(tree|plant|grass)_/.test(model);
/** Pure: copy `i`'s size, extra turn and light, seeded by where it stands: every build agrees. */
export function varyPlant(x: number, z: number, i: number): { scale: number; yaw: number; light: number } {
  const a = Math.round(x * 10), b = Math.round(z * 10);
  return {
    scale: 1 + (hash(a, b, i) * 2 - 1) * PLANT_VARY.scale,
    yaw: hash(a, b, i + 7) * Math.PI * 2,
    light: 1 + (hash(a, b, i + 13) * 2 - 1) * PLANT_VARY.light,
  };
}
