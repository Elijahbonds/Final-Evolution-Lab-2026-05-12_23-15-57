// stylizedShading — Quality Phase 2 item #11 (lane/fel-quality-phase2-shading):
// Option B stylized character shading behind ui.stylizedShading (default 0 = today's shading, byte-identical).
// Rides the existing PBR materials on builder bodies (+0 meshes, +0 materials, +0 draws, never touches surfaceAlbedo):
//   - Skin: smooth soft shadow shapes (wide 3-step smoothstep diffuse ramp + warm subsurface shadow-edge lift), soft matte skin roughness, subtle rim separation.
//   - Hair: soft specular highlight sheen and gentle rim separation so dark hair reads cleanly without turning flat black.
//   - Fabric: matte cloth response (no plastic shine on clothes, clearcoat off, high roughness floor, soft diffuse roll-off, subtle background-separation rim).
// Adapts rim tint to scene lighting (warm golden-hour rim vs clean neutral-cool gym rim).
import { Color3, MaterialPluginBase, RegisterClass, ShaderLanguage, Vector3 } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Light, Material, Nullable, Observer, PBRMaterial, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';
import { isBuilderBodyUrl } from './heightSilhouetteSwitch';
import { stylizedShadingOn } from './stylizedShadingSwitch';
import { phoneLightOn } from './phoneLight';
import { looksLocked } from './cleanRiggingSwitch';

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
  /** The rim is an amount of light, and the same amount shows far more on a deep skin than on a light one. Over this share of a surface's own brightness (0 = never) it is
   *  held back: a middle skin (the Closet's #C68642) and everything lighter keep the whole rim, #4A2C17 about a tenth of it. assumption: 3.5. */
  readonly rimOwn: number;
  readonly rimMask: readonly [number, number];
  readonly rimFadeNear: number;
  readonly rimFadeFar: number;
  /** The whole soft ramp's brightness. The ramp is lighter than plain light, so without this it changed the colour a player picked. */
  readonly level: number;
}

export const RIM_OWN = 3.5;
/** Pure: how much of the rim a surface of this brightness (linear, 0..1) gets. Mirrors GLSL/WGSL. */
export const rimShare = (luminance: number, own = RIM_OWN): number => (own > 0 ? Math.min(1, Math.max(0, luminance) * own) : 1);

export const STYLIZED_SHADING_PROFILES: Record<Exclude<ShadingSurfaceKind, 'other'>, SurfaceShadingProfile> = {
  skin: {
    tones: [0.66, 0.88, 1.0],
    steps: [0.28, 0.62],
    softness: 0.22,
    // lane/art-on: 0.78 -> 0.55, part plain light, part the soft ramp
    rampStrength: 0.55,
    warmShadowLift: 0.015,   // lane/art-on: 0.085 -> 0.04 -> 0.015: of the 2.3 to 3.1 % a light or middle skin still gained at sunset, 1.5 to 2.6 were this (art-on/tones.py; limit 2)
    hairHighlight: 0.0,
    rimStrength: 0.2,
    rimPower: 3.1,
    rimOwn: RIM_OWN,
    rimMask: [-0.35, 0.18],
    rimFadeNear: 6,
    rimFadeFar: 22,
    // lane/art-on (2026-12-28), the coordinator: the shading may change the shape of the light, never the tone picked. One frozen frame of the 1v1, the
    // shading off and on: a middle skin was 15 % lighter and turned 3 degrees, hair 30 %, cloth 12 % (scripts/probes/art-on/tone.py)
    level: 0.55,
  },
  hair: {
    tones: [0.58, 0.84, 1.0],
    steps: [0.26, 0.60],
    softness: 0.2,
    rampStrength: 0.65,
    warmShadowLift: 0.0,
    hairHighlight: 0.0,     // lane/art-on: 0.24 -> 0, light added to black hair turned it grey
    rimStrength: 0.05,     // lane/art-on: 0.24 -> 0.05, the same
    rimPower: 2.6,
    rimOwn: RIM_OWN,
    rimMask: [-0.4, 0.2],
    rimFadeNear: 6,
    rimFadeFar: 22,
    level: 0.6,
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
    rimOwn: RIM_OWN,
    rimMask: [-0.45, 0.05],
    rimFadeNear: 6,
    rimFadeFar: 22,
    level: 0.6,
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
    super(material, STYLIZED_SHADING_PLUGIN_NAME, 285, { FEL_STYLIZED_SHADING: false, FEL_STYLE_HIGHLIGHT: false });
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
    defines.FEL_STYLE_HIGHLIGHT = this._enabled && this.profile.hairHighlight > 0;   // 0 on every surface since the tones were set: a power a pixel for nothing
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
    uniformBuffer.updateFloat4('felStyleTones', P.tones[0] * P.level, P.tones[1] * P.level, P.tones[2] * P.level, P.rampStrength);
    uniformBuffer.updateFloat4('felStyleSteps', P.steps[0], P.steps[1], P.softness, P.warmShadowLift);
    uniformBuffer.updateFloat4('felStyleRimCfg', P.rimStrength, P.rimPower, P.hairHighlight, P.rimOwn);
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
            #ifdef FEL_STYLE_HIGHLIGHT
            var felHalf: vec3f = normalize(normalize(uniforms.felStyleKey) + viewDirectionW);
            var felHSpec: f32 = pow(clamp(dot(felSN, felHalf), 0.0, 1.0), 18.0) * smoothstep(0.0, 0.35, felSKeyDot);
            finalDiffuse = finalDiffuse + uniforms.felStyleRim * (surfaceAlbedo.rgb * 2.0 + 0.05) * (uniforms.felStyleRimCfg.z * felHSpec);
            #endif
            var felSNV: f32 = clamp(dot(felSN, viewDirectionW), 0.0, 1.0);
            var felSDist: f32 = length(scene.vEyePosition.xyz - fragmentInputs.vPositionW);
            var felSRim: f32 = uniforms.felStyleRimCfg.x * pow(1.0 - felSNV, uniforms.felStyleRimCfg.y)
              * (1.0 - smoothstep(uniforms.felStyleMask.x, uniforms.felStyleMask.y, felSKeyDot))
              * (1.0 - smoothstep(uniforms.felStyleMask.z, uniforms.felStyleMask.w, felSDist));
            let felSOwn: f32 = select(1.0, min(1.0, dot(surfaceAlbedo.rgb, vec3f(0.2126, 0.7152, 0.0722)) * uniforms.felStyleRimCfg.w), uniforms.felStyleRimCfg.w > 0.0);
            finalDiffuse = finalDiffuse + uniforms.felStyleRim * (felSRim * felSOwn);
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
          #ifdef FEL_STYLE_HIGHLIGHT
          vec3 felHalf = normalize(normalize(felStyleKey) + viewDirectionW);
          float felHSpec = pow(clamp(dot(felSN, felHalf), 0.0, 1.0), 18.0) * smoothstep(0.0, 0.35, felSKeyDot);
          finalDiffuse += felStyleRim * (surfaceAlbedo.rgb * 2.0 + 0.05) * (felStyleRimCfg.z * felHSpec);
          #endif
          float felSNV = clamp(dot(felSN, viewDirectionW), 0.0, 1.0);
          float felSDist = length(vEyePosition.xyz - vPositionW);
          float felSRim = felStyleRimCfg.x * pow(1.0 - felSNV, felStyleRimCfg.y)
            * (1.0 - smoothstep(felStyleMask.x, felStyleMask.y, felSKeyDot))
            * (1.0 - smoothstep(felStyleMask.z, felStyleMask.w, felSDist));
          float felSOwn = felStyleRimCfg.w > 0.0 ? min(1.0, dot(surfaceAlbedo.rgb, vec3(0.2126, 0.7152, 0.0722)) * felStyleRimCfg.w) : 1.0;
          finalDiffuse += felStyleRim * (felSRim * felSOwn);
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
 * Mount Option B stylized shading on a spawned builder body when ui.stylizedShading is on.
 * Returns null without touching any material when the switch is off or the body is not a builder body.
 */
export function mountStylizedShading(
  scene: Scene,
  meshes: readonly AbstractMesh[],
  bodyUrl: string,
  onPhone = phoneLightOn(),
): StylizedShadingHandle | null {
  if (!stylizedShadingOn() || looksLocked(scene)) return null;   // the Physics Arena and Karate Endless keep their look (the owner)
  // Computers only (ui.phoneLight 0; phoneLight.ts): its script costs a phone next to nothing (3v3: 0.7 percent of a frame, between -0.9 and 3.0; swap-in/flip.sh), but its price for every pixel is paid on the graphics chip, which only a real phone can tell
  if ((scene.metadata as { felTier?: string } | null)?.felTier === 'mobile' && !onPhone) return null;
  // Never the coach (2026-12-29): he is a scan of a real man, his own colours and light are in the picture he wears. This one made his cheek 8 percent and his neck 15 percent
  // lighter and drew a bright edge round his locs; a skin's tone is not ours to change
  if (!isBuilderBodyUrl(bodyUrl)) return null;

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
