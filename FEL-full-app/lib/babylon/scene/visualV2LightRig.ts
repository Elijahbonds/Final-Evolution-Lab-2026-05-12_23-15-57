/**
 * Visual Upgrade V2 P1 — Lighting, Prefiltered IBL, Single ACES Grade Owner & Contact Shadows.
 *
 * Strictly gated behind `look.v2LightRig` (default 0) and `visualV2Allowed(modeId)`.
 * Never mounts in Venice dunk, dunkduel, dunk contest, or Karate Endless.
 */
import {
  Color3,
  ColorCurves,
  CubeTexture,
  ImageProcessingConfiguration,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { AbstractMesh, DefaultRenderingPipeline } from '@babylonjs/core';
import type { MoodDef, VenueMood } from './moods';
import { v2ArenaLookOn, v2LightRigOn, v2SceneAllowed, v2TierProfileForScene, type V2TierProfile } from './visualV2Switches';
import { sceneModeId } from './lookPolicy';

export interface V2MoodLightPreset {
  envKind: 'golden' | 'night' | 'dojo';
  sunColor: string;
  sunIntensity: number;
  sunDir: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  shadowDarkness: number;
  exposure: number;
  contrast: number;
  /** Split-tone ColorCurves parameters: gold/teal for golden hour, cool/deep-blue for night, warm balanced for dojo. */
  curves: {
    globalSaturation: number;
    highlightsHue: number;
    highlightsDensity: number;
    highlightsSaturation: number;
    shadowsHue: number;
    shadowsDensity: number;
    shadowsSaturation: number;
  };
}

export const V2_MOOD_PRESETS: Record<'goldenHour' | 'nightGame' | 'dojoWarm' | 'daylight', V2MoodLightPreset> = {
  goldenHour: {
    envKind: 'golden',
    sunColor: '#ffbe76',
    sunIntensity: 2.85,
    sunDir: [-0.66, -0.44, -0.61],
    hemiSky: '#b7d7e8',
    hemiGround: '#876749',
    hemiIntensity: 0.58,
    shadowDarkness: 0.30,
    exposure: 1.08, // within 1.05 - 1.12
    contrast: 1.12,
    curves: {
      globalSaturation: 6, // +4 to +8 sat
      highlightsHue: 38, // warm gold
      highlightsDensity: 24,
      highlightsSaturation: 18,
      shadowsHue: 194, // cool teal
      shadowsDensity: 22,
      shadowsSaturation: 16,
    },
  },
  nightGame: {
    envKind: 'night',
    sunColor: '#e9f1ff',
    sunIntensity: 2.35,
    sunDir: [-0.54, -0.70, -0.46],
    hemiSky: '#8fb4ff',
    hemiGround: '#0a0f1a',
    hemiIntensity: 0.46,
    shadowDarkness: 0.36,
    exposure: 1.00, // within 0.95 - 1.05
    contrast: 1.16,
    curves: {
      globalSaturation: 5, // +4 to +8 sat
      highlightsHue: 198, // cool cyan-white
      highlightsDensity: 20,
      highlightsSaturation: 14,
      shadowsHue: 220, // deep navy-blue (zero purple)
      shadowsDensity: 28,
      shadowsSaturation: 18,
    },
  },
  dojoWarm: {
    envKind: 'dojo',
    sunColor: '#ffb578',
    sunIntensity: 2.50,
    sunDir: [-0.56, -0.58, -0.59],
    hemiSky: '#e8d2b2',
    hemiGround: '#4e3b2e',
    hemiIntensity: 0.52,
    shadowDarkness: 0.30,
    exposure: 1.08, // within 1.05 - 1.10
    contrast: 1.10,
    curves: {
      globalSaturation: 5,
      highlightsHue: 36,
      highlightsDensity: 18,
      highlightsSaturation: 14,
      shadowsHue: 205,
      shadowsDensity: 16,
      shadowsSaturation: 10,
    },
  },
  daylight: {
    envKind: 'golden',
    sunColor: '#fff1d6',
    sunIntensity: 2.95,
    sunDir: [-0.62, -0.74, -0.48],
    hemiSky: '#b6d8f2',
    hemiGround: '#6f6959',
    hemiIntensity: 0.56,
    shadowDarkness: 0.32,
    exposure: 1.06,
    contrast: 1.10,
    curves: {
      globalSaturation: 4,
      highlightsHue: 42,
      highlightsDensity: 14,
      highlightsSaturation: 10,
      shadowsHue: 200,
      shadowsDensity: 14,
      shadowsSaturation: 10,
    },
  },
};

export function v2PresetForMood(mood: VenueMood): V2MoodLightPreset {
  if (mood === 'nightGame' || mood === 'neonNight') return V2_MOOD_PRESETS.nightGame;
  if (mood === 'dojoWarm') return V2_MOOD_PRESETS.dojoWarm;
  if (mood === 'daylight') return V2_MOOD_PRESETS.daylight;
  return V2_MOOD_PRESETS.goldenHour;
}

export function v2EnvUrl(mood: VenueMood, profile: V2TierProfile): string {
  const kind = v2PresetForMood(mood).envKind;
  return profile.envSize === 64
    ? `/env/fel_v2_${kind}_ibl_64_phone.env`
    : `/env/fel_v2_${kind}_ibl_128.env`;
}

export function v2LightMood(mood: VenueMood, base: MoodDef): MoodDef {
  const p = v2PresetForMood(mood);
  return {
    ...base,
    sun: p.sunColor,
    sunIntensity: p.sunIntensity,
    sunDir: [...p.sunDir] as [number, number, number],
    sky: p.hemiSky,
    ground: p.hemiGround,
    hemiIntensity: p.hemiIntensity,
    exposure: p.exposure,
    contrast: p.contrast,
  };
}

export function v2ColorCurvesForMood(mood: VenueMood): ColorCurves {
  const c = v2PresetForMood(mood).curves;
  const curves = new ColorCurves();
  curves.globalSaturation = c.globalSaturation;
  curves.highlightsHue = c.highlightsHue;
  curves.highlightsDensity = c.highlightsDensity;
  curves.highlightsSaturation = c.highlightsSaturation;
  curves.shadowsHue = c.shadowsHue;
  curves.shadowsDensity = c.shadowsDensity;
  curves.shadowsSaturation = c.shadowsSaturation;
  return curves;
}

/**
 * Guarantees ONE ACES tone-mapping pass and ONE grade owner (`felGradeOwner = 'rig'`).
 * Prevents double tone mapping between scene.imageProcessingConfiguration and pipeline.imageProcessing.
 */
export function enforceSingleAcesGradeOwner(
  scene: Scene,
  pipeline: Pick<DefaultRenderingPipeline, 'imageProcessingEnabled' | 'imageProcessing'> | null,
  mood: VenueMood,
): { owner: 'rig' | 'unchanged'; toneMappingPasses: number; exposure: number } {
  if (!v2LightRigOn(sceneModeId(scene))) {
    // Guarded here, not only by the caller: blocked modes (dunk, dunkduel, Karate Endless) and switch off change nothing.
    return { owner: 'unchanged', toneMappingPasses: 0, exposure: pipeline?.imageProcessing?.exposure ?? 1 };
  }
  const preset = v2PresetForMood(mood);
  const meta = (scene.metadata ??= {}) as Record<string, unknown>;
  meta.felGradeOwner = 'rig';
  meta.felV2SingleAces = true;

  if (pipeline && pipeline.imageProcessing) {
    pipeline.imageProcessingEnabled = true;
    const ip = pipeline.imageProcessing;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = preset.exposure;
    ip.contrast = preset.contrast;
    ip.colorCurvesEnabled = true;
    ip.colorCurves = v2ColorCurvesForMood(mood);

    // Prevent double tone-mapping if scene.imageProcessingConfiguration is distinct from pipeline.imageProcessing
    const sceneIp = (scene as unknown as { imageProcessingConfiguration?: ImageProcessingConfiguration }).imageProcessingConfiguration;
    if (sceneIp && sceneIp !== (ip as unknown as ImageProcessingConfiguration)) {
      sceneIp.toneMappingEnabled = false;
    }
    return { owner: 'rig', toneMappingPasses: 1, exposure: preset.exposure };
  }

  // Fallback when no DefaultRenderingPipeline exists: configure scene imageProcessing once
  const sceneIp = (scene as unknown as { imageProcessingConfiguration?: ImageProcessingConfiguration }).imageProcessingConfiguration;
  if (sceneIp) {
    sceneIp.toneMappingEnabled = true;
    sceneIp.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    sceneIp.exposure = preset.exposure;
    sceneIp.contrast = preset.contrast;
    sceneIp.colorCurvesEnabled = true;
    sceneIp.colorCurves = v2ColorCurvesForMood(mood);
  }
  return { owner: 'rig', toneMappingPasses: 1, exposure: preset.exposure };
}

/**
 * Loads the verified Visual V2 prefiltered .env cube texture for the given mood & tier.
 * Restores previous environmentTexture on dispose.
 */
export function mountV2EnvironmentIBL(scene: Scene, mood: VenueMood, profile?: V2TierProfile): () => void {
  const modeId = sceneModeId(scene);
  // Guarded here: allowed mode, and either the light rig switch or (for the dojo) the arena look switch is exactly 1.
  if (!v2SceneAllowed(scene) || !(v2LightRigOn(modeId) || v2ArenaLookOn(modeId))) return () => {};
  const tier = profile ?? v2TierProfileForScene(scene);
  const url = v2EnvUrl(mood, tier);
  const prev = scene.environmentTexture;
  const prevIntensity = scene.environmentIntensity;
  let envTex: CubeTexture | null = null;
  try {
    envTex = CubeTexture.CreateFromPrefilteredData(url, scene);
    scene.environmentTexture = envTex;
    scene.environmentIntensity = mood === 'nightGame' ? 0.85 : 1.0;
  } catch {
    // Headless/NullEngine without loader keeps fallback gracefully
  }
  return () => {
    if (scene.environmentTexture === envTex) {
      scene.environmentTexture = prev;
      scene.environmentIntensity = prevIntensity;
    }
    envTex?.dispose();
  };
}

// ── V2 Contact Shadows (feet + round props, +4 mm above ground, alpha blend, no depth write) ──

export const CONTACT_SHADOW_LIFT_M = 0.004; // 4 mm above ground per HANDOFF.md

export function v2ContactShadowUrl(kind: 'feet' | 'round', profile: V2TierProfile): string {
  return profile.contactShadowSize === 128
    ? `/textures/fx/contact_shadow_${kind}_128_phone.png`
    : `/textures/fx/contact_shadow_${kind}_256.png`;
}

export interface V2ContactShadowRig {
  attachCharacter(target: TransformNode | AbstractMesh, radiusM?: number): Mesh;
  attachProp(position: Vector3, radiusM?: number, name?: string): Mesh;
  dispose(): void;
}

export function createV2ContactShadowRig(scene: Scene, profile?: V2TierProfile): V2ContactShadowRig {
  if (!v2LightRigOn(sceneModeId(scene))) {
    // Guarded here: blocked or switch off gives an inert rig that adds nothing.
    return { attachCharacter: () => null as unknown as Mesh, attachProp: () => null as unknown as Mesh, dispose: () => {} };
  }
  const tier = profile ?? v2TierProfileForScene(scene);
  const root = new TransformNode('fel_v2_contact_shadows', scene);
  const owned: { dispose(): void }[] = [root];

  const makeMat = (kind: 'feet' | 'round'): StandardMaterial => {
    const tex = new Texture(v2ContactShadowUrl(kind, tier), scene, false, true);
    tex.hasAlpha = true;
    const mat = new StandardMaterial(`fel_v2_cs_${kind}_m`, scene);
    mat.diffuseTexture = tex;
    mat.useAlphaFromDiffuseTexture = true;
    mat.diffuseColor = Color3.Black();
    mat.emissiveColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.disableLighting = true;
    mat.disableDepthWrite = true; // HANDOFF.md: alpha blend, no depth write
    mat.alpha = kind === 'feet' ? 0.78 : 0.70;
    mat.backFaceCulling = false;
    owned.push(tex, mat);
    return mat;
  };

  let feetMat: StandardMaterial | null = null;
  let roundMat: StandardMaterial | null = null;
  let count = 0;

  return {
    attachCharacter(target, radiusM = 0.65) {
      feetMat ??= makeMat('feet');
      const disc = MeshBuilder.CreateGround(`fel_v2_cs_feet_${count++}`, { width: radiusM * 2, height: radiusM * 2 }, scene);
      disc.material = feetMat;
      disc.parent = target;
      disc.position.set(0, CONTACT_SHADOW_LIFT_M, 0);
      disc.isPickable = false;
      disc.receiveShadows = false;
      owned.push(disc);
      return disc;
    },
    attachProp(position, radiusM = 1.2, name) {
      roundMat ??= makeMat('round');
      const disc = MeshBuilder.CreateGround(name ?? `fel_v2_cs_round_${count++}`, { width: radiusM * 2, height: radiusM * 2 }, scene);
      disc.material = roundMat;
      disc.parent = root;
      disc.position.set(position.x, position.y + CONTACT_SHADOW_LIFT_M, position.z);
      disc.isPickable = false;
      disc.receiveShadows = false;
      owned.push(disc);
      return disc;
    },
    dispose() {
      for (const o of owned.reverse()) {
        try { o.dispose(); } catch { /* already disposed */ }
      }
      owned.length = 0;
    },
  };
}
