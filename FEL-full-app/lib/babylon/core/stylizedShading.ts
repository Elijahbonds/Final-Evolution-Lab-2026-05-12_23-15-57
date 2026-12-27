// stylizedShading — Quality Phase 2 item #11 (lane/fel-quality-phase2-shading):
// Option B stylized character shading behind ui.stylizedShading (default 0 = today's shading, byte-identical).
// Rides the existing PBR materials on builder and coach bodies (+0 meshes, +0 materials, +0 draws, never touches surfaceAlbedo):
//   - Skin: smooth soft shadow shapes (wide 3-step smoothstep diffuse ramp + warm subsurface shadow-edge lift), soft matte skin roughness, subtle rim separation.
//   - Hair: soft specular highlight sheen and gentle rim separation so dark hair reads cleanly without turning flat black.
//   - Fabric: matte cloth response (no plastic shine on clothes, clearcoat off, high roughness floor, soft diffuse roll-off, subtle background-separation rim).
// Adapts rim tint to scene lighting (warm golden-hour rim vs clean neutral-cool gym rim).
import { Color3, MaterialPluginBase, RegisterClass, ShaderLanguage, Vector3 } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Light, Material, Nullable, Observer, PBRMaterial, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';
import { isBuilderBodyUrl, isCoachBodyUrl } from './heightSilhouetteSwitch';
import { stylizedShadingOn } from './stylizedShadingSwitch';

export type ShadingSurfaceKind = 'skin' | 'hair' | 'fabric' | 'other';
export type ShadingLightingMood = 'golden' | 'gym';

export interface SurfaceShadingProfile {
  readonly tones: readonly [number, number, number];
  readonly steps: readonly [number, number];
  readonly softness: number;
  readonly rampStrength: number;
  /** Warm shadow-edge lift (used for skin subsurface warmth; 0 on hair/fabric). */
  readonly warmShadowLift: number;
  /** Soft view-grazing specular sheen (used for hair highlights; 0 on skin/fabric). */
  readonly hairHighlight: number;
  readonly rimStrength: number;
  readonly rimPower: number;
  readonly rimMask: readonly [number, number];
  readonly rimFadeNear: number;
  readonly rimFadeFar: number;
  /** How much of its light a deep skin gives back (deepSkinHold; 0 on hair and fabric). */
  readonly deepHold: number;
}

export const STYLIZED_SHADING_PROFILES: Record<Exclude<ShadingSurfaceKind, 'other'>, SurfaceShadingProfile> = {
  skin: {
    tones: [0.66, 0.88, 1.0],
    steps: [0.28, 0.62],
    softness: 0.22,
    // lane/art-on: 0.78 -> 0.55. Measured on tone #C68642 (198 134 66), the median skin pixel: without shading 149-176 107-112, darker than the tone picked; at 0.78
    // the 1v1 was on it (203 138) but the workouts were over it (214 147, a tenth of the skin burnt out); 0.55 sits between
    rampStrength: 0.55,
    warmShadowLift: 0.085,
    hairHighlight: 0.0,
    rimStrength: 0.2,
    rimPower: 3.1,
    rimMask: [-0.35, 0.18],
    rimFadeNear: 6,
    rimFadeFar: 22,
    // lane/art-on (2026-12-27): on #4A2C17 (74 44 23) the cheek was 135 75 50 without the shading and 157 88 58 with it, further from the tone picked: the soft
    // ramp is lighter than plain light, which a medium or a light skin is short of and a deep one has too much of already. It keeps the soft shape, at today's level
    deepHold: 0.28,
  },
  hair: {
    tones: [0.58, 0.84, 1.0],
    steps: [0.26, 0.60],
    softness: 0.2,
    rampStrength: 0.65,
    warmShadowLift: 0.0,
    hairHighlight: 0.24,
    rimStrength: 0.24,
    rimPower: 2.6,
    rimMask: [-0.4, 0.2],
    rimFadeNear: 6,
    rimFadeFar: 22,
    deepHold: 0,
  },
  fabric: {
    tones: [0.64, 0.87, 1.0],
    steps: [0.28, 0.64],
    softness: 0.22,
    rampStrength: 0.72,
    warmShadowLift: 0.0,
    hairHighlight: 0.0,
    rimStrength: 0.075,
    rimPower: 4.6,
    rimMask: [-0.45, 0.05],
    rimFadeNear: 6,
    rimFadeFar: 22,
    deepHold: 0,
  },
};

export const STYLIZED_RIM_COLORS: Record<ShadingLightingMood, string> = {
  golden: '#ffe0b2',
  gym: '#dcebff',
};

const SKIP_RE = /(?:^|[_.\-\s])(eye|eyes|iris|cornea|sclera|pupil|lash|teeth|tooth|mouth|tongue|gum|nail|shadow|disc|contact)(?:$|[_.\-\s0-9])/i;
const HAIR_RE = /(?:hair|brow|eyebrow|beard|mustache|locs|afro|braid|coily|cornrow|fade|ponytail|bun|buzz|scalp)/i;
const FABRIC_RE = /(?:^kit_(?:tops|shorts|shoes)_|top_compression|bottom_training_shorts|shoe_lowcut|hero_boots|shirt|tee|jersey|shorts|pants|hoodie|jogger|sock|shoe|sneaker|cloth|fabric|garment|uniform|jacket|vest|cap|hat)/i;
const SKIN_RE = /(?:skin|body|head|face|torso|arm|leg|hand|foot|neck|elijah|coach|fel[-_]?kit|wolf3d_avatar|base_body|character)/i;

/** Pure: classify a character mesh/material into skin, hair, fabric, or other (eyes/teeth/props left untouched). */
export function classifyShadingSurface(meshName: string, materialName = ''): ShadingSurfaceKind {
  const m = (meshName || '').trim();
  const mat = (materialName || '').trim();
  const both = `${m} ${mat}`;
  if (SKIP_RE.test(m) || SKIP_RE.test(mat)) return 'other';
  if (HAIR_RE.test(both)) return 'hair';
  if (FABRIC_RE.test(m) || FABRIC_RE.test(mat)) return 'fabric';
  if (SKIN_RE.test(both)) return 'skin';
  return 'other';
}

/** Pure: soft 3-step diffuse tone multiplier for a wrapped key-light dot w in 0..1. Mirrors GLSL/WGSL. */
export function stylizedRampTone(w: number, profile: SurfaceShadingProfile): number {
  const ss = (a: number, b: number, x: number): number => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const [t0, t1, t2] = profile.tones;
  const [s0, s1] = profile.steps;
  const h = profile.softness;
  return t0 + (t1 - t0) * ss(s0 - h, s0 + h, w) + (t2 - t1) * ss(s1 - h, s1 + h, w);
}

/** Pure: what a skin's light is multiplied by, for the brightness (linear) of its own colour: 1 from a medium skin up, 1 - `hold` on the deepest. Mirrors GLSL/WGSL. */
export const DEEP_SKIN_LUM: readonly [number, number] = [0.04, 0.26];
export function deepSkinHold(lum: number, hold: number): number {
  const t = Math.min(1, Math.max(0, (lum - DEEP_SKIN_LUM[0]) / (DEEP_SKIN_LUM[1] - DEEP_SKIN_LUM[0])));
  return 1 - hold * (1 - t * t * (3 - 2 * t));
}

/** Pure: shadow-side fresnel rim weight for view dot, key dot, and camera distance. Mirrors GLSL/WGSL. */
export function stylizedRimWeight(nDotV: number, nDotKey: number, dist: number, profile: SurfaceShadingProfile): number {
  const ss = (a: number, b: number, x: number): number => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const fres = Math.pow(1 - Math.min(1, Math.max(0, nDotV)), profile.rimPower);
  const away = 1 - ss(profile.rimMask[0], profile.rimMask[1], nDotKey);
  const fade = 1 - ss(profile.rimFadeNear, profile.rimFadeFar, dist);
  return profile.rimStrength * fres * away * fade;
}

/** Pure: detect warm golden-hour vs neutral/cool gym lighting from a key light's diffuse RGB. */
export function detectLightingMood(diffuse?: { r: number; g: number; b: number } | null): ShadingLightingMood {
  if (!diffuse) return 'golden';
  return diffuse.r - diffuse.b >= 0.08 ? 'golden' : 'gym';
}

// lane/art-on (2026-12-26): the warm lift and the hair highlight take the surface's OWN colour. They were fixed amounts of light, so the deeper a skin or
// the blacker the hair, the more they paled it: a black cut came out streaked white. A medium brown skin gets the same lift as before, less grey.
export const STYLIZED_SHADING_PLUGIN_NAME = 'FELStylizedShading';

export class FelStylizedShadingPlugin extends MaterialPluginBase {
  surface: Exclude<ShadingSurfaceKind, 'other'>;
  profile: SurfaceShadingProfile;
  /** Direction TOWARD the scene's key light (world space). */
  keyToward = new Vector3(0.45, 0.78, 0.42);
  rimColor = Color3.FromHexString(STYLIZED_RIM_COLORS.golden);
  private _enabled = false;

  constructor(material: Material, surface: Exclude<ShadingSurfaceKind, 'other'> = 'skin') {
    super(material, STYLIZED_SHADING_PLUGIN_NAME, 285, { FEL_STYLIZED_SHADING: false });
    this.surface = surface;
    this.profile = STYLIZED_SHADING_PROFILES[surface];
  }

  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(value: boolean) {
    if (this._enabled === value) return;
    this._enabled = value;
    this.markAllDefinesAsDirty();
    this._enable(value);
  }

  /** A copied material (the player's look is put on copies, after the spawn: characterPipeline.ts) is shaded as its source is: the same surface,
   *  the same key light (one vector, so whoever aims the source aims the copy) and the same rim. */
  copyTo(to: MaterialPluginBase): void {
    super.copyTo(to);
    const t = to as FelStylizedShadingPlugin;
    t.surface = this.surface; t.profile = this.profile; t.keyToward = this.keyToward; t.rimColor = this.rimColor; t.isEnabled = this._enabled;
  }

  prepareDefines(defines: Record<string, unknown>): void {
    defines.FEL_STYLIZED_SHADING = this._enabled;
  }

  getClassName(): string { return 'FelStylizedShadingPlugin'; }
  isCompatible(): boolean { return true; }

  getUniforms(shaderLanguage?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    const ubo = [
      { name: 'felStyleKey', size: 3, type: 'vec3' },
      { name: 'felStyleRim', size: 3, type: 'vec3' },
      { name: 'felStyleTones', size: 4, type: 'vec4' },
      { name: 'felStyleSteps', size: 4, type: 'vec4' },
      { name: 'felStyleRimCfg', size: 4, type: 'vec4' },
      { name: 'felStyleMask', size: 4, type: 'vec4' },
    ];
    if (shaderLanguage === ShaderLanguage.WGSL) return { ubo, fragment: '' };
    return {
      ubo,
      fragment: `
        #ifdef FEL_STYLIZED_SHADING
          uniform vec3 felStyleKey;
          uniform vec3 felStyleRim;
          uniform vec4 felStyleTones;
          uniform vec4 felStyleSteps;
          uniform vec4 felStyleRimCfg;
          uniform vec4 felStyleMask;
        #endif
      `,
    };
  }

  bindForSubMesh(uniformBuffer: UniformBuffer, _scene: Scene, _engine: AbstractEngine, _subMesh: SubMesh): void {
    if (!this._enabled) return;
    const P = this.profile;
    uniformBuffer.updateFloat3('felStyleKey', this.keyToward.x, this.keyToward.y, this.keyToward.z);
    uniformBuffer.updateColor3('felStyleRim', this.rimColor);
    uniformBuffer.updateFloat4('felStyleTones', P.tones[0], P.tones[1], P.tones[2], P.rampStrength);
    uniformBuffer.updateFloat4('felStyleSteps', P.steps[0], P.steps[1], P.softness, P.warmShadowLift);
    uniformBuffer.updateFloat4('felStyleRimCfg', P.rimStrength, P.rimPower, P.hairHighlight, P.deepHold);
    uniformBuffer.updateFloat4('felStyleMask', P.rimMask[0], P.rimMask[1], P.rimFadeNear, P.rimFadeFar);
  }

  getCustomCode(shaderType: string, shaderLanguage?: ShaderLanguage): Nullable<Record<string, string>> {
    if (shaderType !== 'fragment') return null;

    if (shaderLanguage === ShaderLanguage.WGSL) {
      return {
        CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
          #if defined(FEL_STYLIZED_SHADING) && !defined(UNLIT)
            var felSN: vec3f = normalize(normalW);
            var felSKeyDot: f32 = dot(felSN, normalize(uniforms.felStyleKey));
            var felSW: f32 = clamp(felSKeyDot * 0.5 + 0.5, 0.0, 1.0);
            var felSTone: f32 = uniforms.felStyleTones.x
              + (uniforms.felStyleTones.y - uniforms.felStyleTones.x) * smoothstep(uniforms.felStyleSteps.x - uniforms.felStyleSteps.z, uniforms.felStyleSteps.x + uniforms.felStyleSteps.z, felSW)
              + (uniforms.felStyleTones.z - uniforms.felStyleTones.y) * smoothstep(uniforms.felStyleSteps.y - uniforms.felStyleSteps.z, uniforms.felStyleSteps.y + uniforms.felStyleSteps.z, felSW);
            finalDiffuse = finalDiffuse * mix(1.0, felSTone / max(felSW, 0.36), uniforms.felStyleTones.w);
            var felWarmBand: f32 = smoothstep(0.18, 0.48, felSW) * (1.0 - smoothstep(0.48, 0.78, felSW));
            finalDiffuse = finalDiffuse + surfaceAlbedo.rgb * vec3f(1.7, 1.5, 1.3) * (uniforms.felStyleSteps.w * felWarmBand);
            finalDiffuse = finalDiffuse * (1.0 - uniforms.felStyleRimCfg.w * (1.0 - smoothstep(${DEEP_SKIN_LUM[0]}, ${DEEP_SKIN_LUM[1]}, dot(surfaceAlbedo.rgb, vec3f(0.2126, 0.7152, 0.0722)))));
            var felHalf: vec3f = normalize(normalize(uniforms.felStyleKey) + viewDirectionW);
            var felHSpec: f32 = pow(clamp(dot(felSN, felHalf), 0.0, 1.0), 18.0) * smoothstep(0.0, 0.35, felSKeyDot);
            finalDiffuse = finalDiffuse + uniforms.felStyleRim * (surfaceAlbedo.rgb * 2.0 + 0.05) * (uniforms.felStyleRimCfg.z * felHSpec);
            var felSNV: f32 = clamp(dot(felSN, viewDirectionW), 0.0, 1.0);
            var felSDist: f32 = length(scene.vEyePosition.xyz - fragmentInputs.vPositionW);
            var felSRim: f32 = uniforms.felStyleRimCfg.x * pow(1.0 - felSNV, uniforms.felStyleRimCfg.y)
              * (1.0 - smoothstep(uniforms.felStyleMask.x, uniforms.felStyleMask.y, felSKeyDot))
              * (1.0 - smoothstep(uniforms.felStyleMask.z, uniforms.felStyleMask.w, felSDist));
            finalDiffuse = finalDiffuse + uniforms.felStyleRim * felSRim;
          #endif
        `,
      };
    }

    return {
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #if defined(FEL_STYLIZED_SHADING) && !defined(UNLIT)
          vec3 felSN = normalize(normalW);
          float felSKeyDot = dot(felSN, normalize(felStyleKey));
          float felSW = clamp(felSKeyDot * 0.5 + 0.5, 0.0, 1.0);
          float felSTone = felStyleTones.x
            + (felStyleTones.y - felStyleTones.x) * smoothstep(felStyleSteps.x - felStyleSteps.z, felStyleSteps.x + felStyleSteps.z, felSW)
            + (felStyleTones.z - felStyleTones.y) * smoothstep(felStyleSteps.y - felStyleSteps.z, felStyleSteps.y + felStyleSteps.z, felSW);
          finalDiffuse *= mix(1.0, felSTone / max(felSW, 0.36), felStyleTones.w);
          float felWarmBand = smoothstep(0.18, 0.48, felSW) * (1.0 - smoothstep(0.48, 0.78, felSW));
          finalDiffuse += surfaceAlbedo.rgb * vec3(1.7, 1.5, 1.3) * (felStyleSteps.w * felWarmBand);
          finalDiffuse *= 1.0 - felStyleRimCfg.w * (1.0 - smoothstep(${DEEP_SKIN_LUM[0]}, ${DEEP_SKIN_LUM[1]}, dot(surfaceAlbedo.rgb, vec3(0.2126, 0.7152, 0.0722))));
          vec3 felHalf = normalize(normalize(felStyleKey) + viewDirectionW);
          float felHSpec = pow(clamp(dot(felSN, felHalf), 0.0, 1.0), 18.0) * smoothstep(0.0, 0.35, felSKeyDot);
          finalDiffuse += felStyleRim * (surfaceAlbedo.rgb * 2.0 + 0.05) * (felStyleRimCfg.z * felHSpec);
          float felSNV = clamp(dot(felSN, viewDirectionW), 0.0, 1.0);
          float felSDist = length(vEyePosition.xyz - vPositionW);
          float felSRim = felStyleRimCfg.x * pow(1.0 - felSNV, felStyleRimCfg.y)
            * (1.0 - smoothstep(felStyleMask.x, felStyleMask.y, felSKeyDot))
            * (1.0 - smoothstep(felStyleMask.z, felStyleMask.w, felSDist));
          finalDiffuse += felStyleRim * felSRim;
        #endif
      `,
    };
  }
}

RegisterClass('BABYLON.FelStylizedShadingPlugin', FelStylizedShadingPlugin);   // Material.clone builds plugins by this name: without it the player's own look was lost (lane/art-on)

interface SavedPbrState {
  mat: PBRMaterial;
  roughness: number | null;
  metallic: number | null;
  clearCoatEnabled?: boolean;
  directIntensity: number;
}

export interface StylizedShadingHandle {
  readonly plugins: readonly FelStylizedShadingPlugin[];
  readonly mood: ShadingLightingMood;
  dispose(): void;
}

const isPbr = (m: Material | null | undefined): m is PBRMaterial => !!m && !!m.getClassName?.().includes('PBR');

function materialsOf(mesh: AbstractMesh): Material[] {
  const mat = mesh.material as (Material & { subMaterials?: Array<Material | null> }) | null;
  if (!mat) return [];
  return mat.subMaterials ? mat.subMaterials.filter((x): x is Material => !!x) : [mat];
}

function findKeyLight(scene: Scene): (Light & { direction?: Vector3; diffuse?: Color3 }) | null {
  for (const light of scene.lights ?? []) {
    const l = light as Light & { direction?: Vector3; diffuse?: Color3 };
    if (l.isEnabled?.() !== false && l.direction) return l;
  }
  return null;
}

interface SharedPbrEntry {
  saved: SavedPbrState;
  plugin: FelStylizedShadingPlugin;
  refCount: number;
}
// Cyber L-1: ref-count shared materials so original PBR state is captured once and restored only when the last live handle disposes.
const sharedPbrState = new WeakMap<PBRMaterial, SharedPbrEntry>();

function applyPbrTuning(mat: PBRMaterial, surface: Exclude<ShadingSurfaceKind, 'other'>): void {
  if (surface === 'skin') {
    mat.roughness = Math.max(mat.roughness ?? 0.6, 0.56);
    if (mat.metallic == null || mat.metallic > 0.04) mat.metallic = 0.02;
    if (mat.clearCoat) mat.clearCoat.isEnabled = false;
  } else if (surface === 'hair') {
    const cur = mat.roughness ?? 0.48;
    mat.roughness = Math.min(0.54, Math.max(0.38, cur));
    if (mat.metallic == null || mat.metallic > 0.08) mat.metallic = 0.04;
  } else if (surface === 'fabric') {
    // Matte cloth response: remove plastic shine while preserving metallic ORM channels (e.g. gold print on fabric copies).
    mat.roughness = Math.max(mat.roughness ?? 0.85, 0.82);
    if (!mat.metallicTexture && (mat.metallic == null || mat.metallic > 0.05)) mat.metallic = 0.0;
    if (mat.clearCoat) mat.clearCoat.isEnabled = false;
    mat.directIntensity = Math.min(mat.directIntensity ?? 1.0, 0.96);
  }
}

/**
 * Mount Option B stylized shading on a spawned builder or coach body when ui.stylizedShading is on.
 * Returns null without touching any material when the switch is off or the body is not a builder/coach body.
 */
export function mountStylizedShading(
  scene: Scene,
  meshes: readonly AbstractMesh[],
  bodyUrl: string,
): StylizedShadingHandle | null {
  if (!stylizedShadingOn()) return null;
  if (!isBuilderBodyUrl(bodyUrl) && !isCoachBodyUrl(bodyUrl)) return null;

  const key = findKeyLight(scene);
  const mood = detectLightingMood(key?.diffuse ?? null);
  const rimColor = Color3.FromHexString(STYLIZED_RIM_COLORS[mood]);

  const plugins: FelStylizedShadingPlugin[] = [];
  const mats: PBRMaterial[] = [];
  const seen = new WeakSet<Material>();

  for (const mesh of meshes) {
    for (const mat of materialsOf(mesh)) {
      if (seen.has(mat) || !isPbr(mat)) continue;
      const surface = classifyShadingSurface(mesh.name, mat.name);
      if (surface === 'other') continue;
      seen.add(mat);

      let entry = sharedPbrState.get(mat);
      if (entry) {
        entry.refCount += 1;
      } else {
        const saved: SavedPbrState = {
          mat,
          roughness: mat.roughness,
          metallic: mat.metallic,
          clearCoatEnabled: mat.clearCoat?.isEnabled,
          directIntensity: mat.directIntensity,
        };
        applyPbrTuning(mat, surface);
        const existing = mat.pluginManager?.getPlugin(STYLIZED_SHADING_PLUGIN_NAME) as FelStylizedShadingPlugin | null;
        const plugin = existing ?? new FelStylizedShadingPlugin(mat, surface);
        entry = { saved, plugin, refCount: 1 };
        sharedPbrState.set(mat, entry);
      }

      entry.plugin.rimColor.copyFrom(rimColor);
      if (key?.direction) entry.plugin.keyToward.set(-key.direction.x, -key.direction.y, -key.direction.z);
      entry.plugin.isEnabled = true;
      plugins.push(entry.plugin);
      mats.push(mat);
    }
  }

  const aim: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    const activeKey = key ?? findKeyLight(scene);
    const d = activeKey?.direction;
    if (!d) return;
    for (const p of plugins) p.keyToward.set(-d.x, -d.y, -d.z);
  });

  let disposed = false;
  return {
    get plugins() { return plugins; },
    mood,
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.onBeforeRenderObservable.remove(aim);
      for (const mat of mats) {
        const entry = sharedPbrState.get(mat);
        if (!entry) continue;
        entry.refCount -= 1;
        if (entry.refCount <= 0) {
          entry.plugin.isEnabled = false;
          const s = entry.saved;
          s.mat.roughness = s.roughness;
          s.mat.metallic = s.metallic;
          if (s.mat.clearCoat && s.clearCoatEnabled !== undefined) s.mat.clearCoat.isEnabled = s.clearCoatEnabled;
          s.mat.directIntensity = s.directIntensity;
          sharedPbrState.delete(mat);
        }
      }
      plugins.length = 0;
      mats.length = 0;
    },
  };
}
