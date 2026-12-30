/**
 * Visual Upgrade V2 P1 — Storm Duel / Dojo PBR Floor & Walls + Sky/IBL Backdrop.
 *
 * Strictly gated behind `combat.v2ArenaLook` (default 0) and `visualV2Allowed(modeId)`.
 * Never mounts in KarateEndlessMode (/play/karate) or Venice dunk modes.
 */
import { PBRMaterial, Scene, Texture } from '@babylonjs/core';
import { v2ArenaLookOn, v2TierProfileForScene, type V2TierProfile } from '../scene/visualV2Switches';
import { sceneModeId } from '../scene/lookPolicy';
import { mountV2EnvironmentIBL } from '../scene/visualV2LightRig';
import { mountV2SkyHaze } from '../scene/visualV2SkyHaze';

/** HANDOFF.md: Storm Duel floor 1 tile ≈ 2.0 m (planks along U); walls 1 tile ≈ 2.5 m uniform. */
export const DOJO_FLOOR_TILE_M = 2.0;
export const DOJO_WALL_TILE_M = 2.5;

export interface V2DojoTextureSet {
  albedo: string;
  normalGL: string;
  orm: string;
  size: '512' | '1024';
}

export function v2DojoFloorUrls(profile: V2TierProfile): V2DojoTextureSet {
  const size = profile.dojoVariant;
  return {
    albedo: `/textures/dojo/dojo_floor_albedo_${size}.jpg`,
    normalGL: `/textures/dojo/dojo_floor_normalGL_${size}.jpg`,
    orm: `/textures/dojo/dojo_floor_orm_${size}.jpg`,
    size,
  };
}

export function v2DojoWallUrls(profile: V2TierProfile): V2DojoTextureSet {
  const size = profile.dojoVariant;
  return {
    albedo: `/textures/dojo/dojo_wall_albedo_${size}.jpg`,
    normalGL: `/textures/dojo/dojo_wall_normalGL_${size}.jpg`,
    orm: `/textures/dojo/dojo_wall_orm_${size}.jpg`,
    size,
  };
}

export function computeDojoFloorUvScale(widthM: number, depthM: number): { uScale: number; vScale: number } {
  // Uniform world-space tiling: 1 tile ≈ 2 m on BOTH axes so planks are never stretched
  return {
    uScale: Math.max(1, widthM / DOJO_FLOOR_TILE_M),
    vScale: Math.max(1, depthM / DOJO_FLOOR_TILE_M),
  };
}

export function computeDojoWallUvScale(widthM: number, heightM: number): { uScale: number; vScale: number } {
  // Uniform world-space tiling: 1 tile ≈ 2.5 m on BOTH axes
  return {
    uScale: Math.max(1, widthM / DOJO_WALL_TILE_M),
    vScale: Math.max(1, heightM / DOJO_WALL_TILE_M),
  };
}

function wirePbrSet(
  scene: Scene,
  mat: PBRMaterial,
  urls: V2DojoTextureSet,
  uScale: number,
  vScale: number,
): Texture[] {
  const albedo = new Texture(urls.albedo, scene, true, true);
  albedo.uScale = uScale;
  albedo.vScale = vScale;
  albedo.gammaSpace = true; // sRGB

  const normal = new Texture(urls.normalGL, scene, true, true);
  normal.uScale = uScale;
  normal.vScale = vScale;
  normal.gammaSpace = false; // linear

  const orm = new Texture(urls.orm, scene, true, true);
  orm.uScale = uScale;
  orm.vScale = vScale;
  orm.gammaSpace = false; // linear

  mat.albedoTexture = albedo;
  mat.bumpTexture = normal;
  mat.invertNormalMapX = false;
  mat.invertNormalMapY = false; // OpenGL normal
  mat.metallicTexture = orm;
  mat.useAmbientOcclusionFromMetallicTextureRed = true;
  mat.useRoughnessFromMetallicTextureGreen = true;
  mat.useMetallnessFromMetallicTextureBlue = true;
  mat.useRoughnessFromMetallicTextureAlpha = false;
  mat.metallic = 0; // non-metallic wood/plaster
  mat.roughness = 1; // driven by ORM G channel
  mat.environmentIntensity = 0.85;

  return [albedo, normal, orm];
}

export function applyV2DojoFloorPbr(
  scene: Scene,
  mat: PBRMaterial,
  widthM: number,
  depthM: number,
  profile?: V2TierProfile,
): { dispose(): void; uScale: number; vScale: number; urls: V2DojoTextureSet; applied: boolean } {
  const tier = profile ?? v2TierProfileForScene(scene);
  const urls = v2DojoFloorUrls(tier);
  // Guarded here: allowed mode and combat.v2ArenaLook exactly 1.
  if (!v2ArenaLookOn(sceneModeId(scene))) return { dispose() {}, uScale: 1, vScale: 1, urls, applied: false };
  const { uScale, vScale } = computeDojoFloorUvScale(widthM, depthM);
  const owned = wirePbrSet(scene, mat, urls, uScale, vScale);
  return {
    uScale,
    vScale,
    urls,
    applied: true,
    dispose() {
      for (const t of owned) {
        try { t.dispose(); } catch { /* already disposed */ }
      }
      owned.length = 0;
    },
  };
}

export function applyV2DojoWallPbr(
  scene: Scene,
  mat: PBRMaterial,
  widthM: number,
  heightM: number,
  profile?: V2TierProfile,
): { dispose(): void; uScale: number; vScale: number; urls: V2DojoTextureSet; applied: boolean } {
  const tier = profile ?? v2TierProfileForScene(scene);
  const urls = v2DojoWallUrls(tier);
  // Guarded here: allowed mode and combat.v2ArenaLook exactly 1.
  if (!v2ArenaLookOn(sceneModeId(scene))) return { dispose() {}, uScale: 1, vScale: 1, urls, applied: false };
  const { uScale, vScale } = computeDojoWallUvScale(widthM, heightM);
  const owned = wirePbrSet(scene, mat, urls, uScale, vScale);
  return {
    uScale,
    vScale,
    urls,
    applied: true,
    dispose() {
      for (const t of owned) {
        try { t.dispose(); } catch { /* already disposed */ }
      }
      owned.length = 0;
    },
  };
}

/**
 * Mounts the cohesive Dojo sky panorama (replacing blurry forest photo backdrop),
 * Dojo prefiltered IBL, and EXP2 haze.
 */
export function mountV2DojoAtmosphere(scene: Scene, profile?: V2TierProfile): () => void {
  // Guarded here: allowed mode and combat.v2ArenaLook exactly 1.
  if (!v2ArenaLookOn(sceneModeId(scene))) return () => {};
  const tier = profile ?? v2TierProfileForScene(scene);
  const disposeIbl = mountV2EnvironmentIBL(scene, 'dojoWarm', tier);
  const skyHandle = mountV2SkyHaze(scene, 'dojoWarm', { usePanoramaFallback: true, profile: tier });
  return () => {
    skyHandle.dispose();
    disposeIbl();
  };
}
