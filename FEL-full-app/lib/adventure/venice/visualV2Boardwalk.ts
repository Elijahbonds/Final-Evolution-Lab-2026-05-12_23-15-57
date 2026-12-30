/**
 * Visual Upgrade V2 P1 — Coast / Venice Boardwalk Asphalt PBR Detail & Hero Palm v2 LOD1.
 *
 * Strictly gated behind `coast.v2BoardwalkLook` (default 0) and `visualV2Allowed(modeId)`.
 * Never runs in Venice dunk, dunkduel, dunk contest, or Karate Endless, and never modifies
 * `public/models/props/venice/env2/palm_hero_lod1.glb` or `veniceBoardwalk.ts`.
 */
import { Color3, PBRMaterial, Scene, Texture } from '@babylonjs/core';
import type { AbstractMesh } from '@babylonjs/core';
import { v2BoardwalkLookOn, v2TierProfileForScene, type V2TierProfile } from '@/lib/babylon/scene/visualV2Switches';
import { sceneModeId } from '@/lib/babylon/scene/lookPolicy';

/**
 * The Venice hub keeps its shipped palms: the hero palm v2 file is not loaded there (hub memory headroom).
 * It stays in the pack for the Coast boardwalk look outside the hub.
 */
export const V2_HUB_LOADS_HERO_PALM = false;

/** Confirmed P1 hero palm LOD1 asset (sha1 daa10d00), separate from dunk's palm_hero_lod1.glb. */
export const V2_HERO_PALM_LOD1_URL = '/models/props/venice/env2/fel-palm-hero-v2-lod1-256t.glb';

/** Asphalt detail tile size in metres (HANDOFF.md: Tile ≈ 3 m). */
export const V2_ASPHALT_TILE_M = 3.0;
/** Hub asphalt roughness when the ORM map is not loaded (about the ORM green-channel average). */
export const V2_HUB_ASPHALT_ROUGHNESS = 0.85;

export interface V2AsphaltAssetUrls {
  albedo: string;
  normalGL: string;
  orm: string;
  variant: '256_phone' | '512' | '1024';
}

/**
 * Resolves Venice asphalt PBR texture URLs.
 * In the Venice hub on phones (or when `hubBudget` is true), strictly selects `256_phone`
 * to hold the Venice hub phone texture budget at or under 53 MB.
 */
export function v2AsphaltUrls(profile: V2TierProfile, hubBudget = true): V2AsphaltAssetUrls {
  const variant: '256_phone' | '512' | '1024' =
    profile.isPhone || hubBudget ? '256_phone' : profile.asphaltVariant;
  return {
    albedo: `/textures/venice/venice_asphalt_albedo_${variant}.jpg`,
    normalGL: `/textures/venice/venice_asphalt_normalGL_${variant}.jpg`,
    orm: `/textures/venice/venice_asphalt_orm_${variant}.jpg`,
    variant,
  };
}

export interface V2AsphaltApplyOptions {
  /** World-space width (U) and length (V) of the ground/apron mesh in metres. */
  widthM: number;
  lengthM: number;
  /** Keep existing painted court albedo & lines (true for Venice court/apron). */
  preservePaintedAlbedo?: boolean;
  /** Enforce 256_phone maps for Venice hub budget (default true). */
  hubBudget?: boolean;
  /**
   * Load the ORM (occlusion/roughness/metal) map. Default: not in the hub (hubBudget), yes elsewhere.
   * The hub keeps the normal detail only, which leaves at least 0.5 MB under the 53 MB phone cap.
   */
  loadOrm?: boolean;
  profile?: V2TierProfile;
}

/**
 * Applies Venice asphalt OpenGL normal + ORM detail maps to a PBR ground/apron material.
 * Material wiring per HANDOFF.md:
 * - albedo sRGB (preserved when `preservePaintedAlbedo` is true)
 * - normalGL and ORM linear (`gammaSpace = false`)
 * - ORM: R = AO, G = roughness, B = metallic (0)
 * - OpenGL normal convention (`invertNormalMapX = false, invertNormalMapY = false`)
 * - Uniform UV tiling at ≈ 3 m per tile
 */
export function applyV2VeniceAsphaltDetail(
  scene: Scene,
  mat: PBRMaterial,
  opts: V2AsphaltApplyOptions,
): { dispose(): void; uScale: number; vScale: number; urls: V2AsphaltAssetUrls; applied: boolean } {
  // Guarded here: allowed mode and coast.v2BoardwalkLook exactly 1; otherwise the material is left as it was.
  if (!v2BoardwalkLookOn(sceneModeId(scene))) {
    return { uScale: 1, vScale: 1, urls: v2AsphaltUrls(opts.profile ?? v2TierProfileForScene(scene), opts.hubBudget ?? true), applied: false, dispose() {} };
  }
  const profile = opts.profile ?? v2TierProfileForScene(scene);
  const urls = v2AsphaltUrls(profile, opts.hubBudget ?? true);
  const uScale = Math.max(1, opts.widthM / V2_ASPHALT_TILE_M);
  const vScale = Math.max(1, opts.lengthM / V2_ASPHALT_TILE_M);

  const owned: Texture[] = [];

  if (!opts.preservePaintedAlbedo) {
    const albedo = new Texture(urls.albedo, scene, true, true);
    albedo.uScale = uScale;
    albedo.vScale = vScale;
    albedo.gammaSpace = true; // sRGB
    mat.albedoTexture = albedo;
    owned.push(albedo);
  }

  const normal = new Texture(urls.normalGL, scene, true, true);
  normal.uScale = uScale;
  normal.vScale = vScale;
  normal.gammaSpace = false; // linear
  normal.level = 0.65;
  mat.bumpTexture = normal;
  mat.invertNormalMapX = false;
  mat.invertNormalMapY = false; // OpenGL normal
  owned.push(normal);

  const loadOrm = opts.loadOrm ?? !(opts.hubBudget ?? true);
  if (loadOrm) {
    const orm = new Texture(urls.orm, scene, true, true);
    orm.uScale = uScale;
    orm.vScale = vScale;
    orm.gammaSpace = false; // linear
    mat.metallicTexture = orm;
    mat.useAmbientOcclusionFromMetallicTextureRed = true;
    mat.useRoughnessFromMetallicTextureGreen = true;
    mat.useMetallnessFromMetallicTextureBlue = true;
    mat.useRoughnessFromMetallicTextureAlpha = false;
    mat.roughness = 1; // driven by ORM green channel
    mat.ambientTextureStrength = 0.75;
    owned.push(orm);
  } else {
    // Hub: no ORM map. Matte asphalt from a constant roughness.
    mat.roughness = V2_HUB_ASPHALT_ROUGHNESS;
  }
  mat.metallic = 0; // matte asphalt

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
 * Enables warm subsurface frond translucency on hero palm v2 foliage sub-meshes.
 */
export function applyV2PalmFrondTranslucency(meshes: readonly AbstractMesh[]): number {
  let updated = 0;
  // Guarded here: the meshes' scene must be an allowed mode with coast.v2BoardwalkLook exactly 1.
  const scene = meshes.find((m) => !!m)?.getScene?.() ?? null;
  if (!scene || !v2BoardwalkLookOn(sceneModeId(scene))) return 0;
  for (const mesh of meshes) {
    const mat = mesh.material;
    if (!(mat instanceof PBRMaterial)) continue;
    const n = `${mesh.name} ${mat.name}`.toLowerCase();
    if (n.includes('frond') || n.includes('leaf') || n.includes('crown') || n.includes('canopy')) {
      mat.subSurface.isTranslucencyEnabled = true;
      mat.subSurface.translucencyIntensity = 0.42;
      mat.subSurface.tintColor = Color3.FromHexString('#88b848');
      mat.metallic = 0;
      updated++;
    }
  }
  return updated;
}
