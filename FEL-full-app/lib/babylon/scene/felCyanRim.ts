// FEL LOOK slice 4 — Cyan #00E5FF shadow-side rim accent (look.felCyanRim, default 0 = today, byte-identical).
// On, in a first-wave mode (lookPolicy.ts) and not under ?look=legacy: a MaterialPluginBase rides the characters' EXISTING PBR
// materials (skinned meshes, found the way felCharRamp finds them) and adds a thin cyan fresnel rim on the side facing away from
// the key light, scaled by the mood (low in golden/day, moderate at night), faded with camera distance, added to the lit diffuse
// BEFORE tone mapping. Palette-locked to #00E5FF (zero purple). Coexists with FelCharRampPlugin (own define, uniforms, locals).
// Crowd skin-tint coexistence (§5.3.5): surfaceAlbedo is never read or written; _SKIN_MASK / _TINT_MASK / _PROP_MASK are never
// touched. +0 lights, +0 materials, +0 meshes, +0 draws.
import { Color3, MaterialPluginBase, RegisterClass, ShaderLanguage, Vector3 } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Light, Material, Node, Nullable, Observer, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { isLegacyLook } from './graphicsSetting';
import { felLookSliceOn } from './lookPolicy';
import { urlLook } from './QualityTier';
import type { VenueMood } from './moods';

/** look.felCyanRim default: 0 = off. */
export const FEL_CYAN_RIM = 1;
export const FEL_CYAN_RIM_HEX = '#00E5FF';

/** Is the cyan rim on for this mode? Knob (or ?look.felCyanRim=) on, not ?look=legacy, first-wave mode. */
export function felCyanRimOn(modeId?: string | null): boolean {
  const v = urlLook('look.felCyanRim') ?? feel('look.felCyanRim', FEL_CYAN_RIM);
  return felLookSliceOn(v, isLegacyLook(), modeId);
}

/** Look numbers (judged on the before/after frames). */
export const CYAN_RIM_PARAMS = {
  /** Per-mood strength: low where the sun already separates the silhouette, moderate at night. */
  strengthDay: 0.12,
  strengthNight: 0.34,
  nightMoods: ['nightGame', 'dusk', 'indoorArena'] as readonly VenueMood[],
  /** Fresnel exponent (high = thin), key-dot band over which the rim fades out toward the key, camera-distance fade (metres). */
  power: 4.0,
  mask: [-0.35, 0.1] as [number, number],
  fadeNear: 6,
  fadeFar: 22,
  color: FEL_CYAN_RIM_HEX,
};

/** Pure: rim strength for a mood. */
export function cyanRimStrengthForMood(mood: VenueMood | string | null | undefined): number {
  return mood && (CYAN_RIM_PARAMS.nightMoods as readonly string[]).includes(mood) ? CYAN_RIM_PARAMS.strengthNight : CYAN_RIM_PARAMS.strengthDay;
}

/** Pure: the rim weight (before strength) for a view dot, a key dot and a camera distance. Mirrors the GLSL/WGSL. */
export function cyanRimWeight(nDotV: number, nDotKey: number, dist: number, p = CYAN_RIM_PARAMS): number {
  const ss = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const fres = Math.pow(1 - Math.min(1, Math.max(0, nDotV)), p.power);
  return fres * (1 - ss(p.mask[0], p.mask[1], nDotKey)) * (1 - ss(p.fadeNear, p.fadeFar, dist));
}

export const CYAN_RIM_PLUGIN_NAME = 'FELCyanRim';

// cast-one (coordinator, 2026-12-27; finished bodies only, `art.heroOne`): on a finished body's bare skin the accent turned armpit, elbow and neck grey
// (cyan over orange), at full strength wherever the smoothed normal faces away from the camera; on its black hair cards it drew grey spikes.
// Its skin keeps the accent on open edges, fading by its own shade map and where the normal faces away; its hair takes none; its clothes are as before.
// Every other body: the same shader text, defines and uniforms as before. assumption: the two numbers, by eye.
export const FINISHED_RIM = { /** power of the shade map */ shade: 2, /** the normal's dot with the camera at which the accent is gone */ away: -0.2 } as const;
const md = (o: unknown): { felFinished?: boolean; felFinishedBody?: boolean } => ((o as { metadata?: object | null } | null)?.metadata ?? {}) as { felFinished?: boolean };
/** A finished body's own bare skin (heroOne.ts tags the materials). */
export const finishedSkin = (m: Material | null | undefined): boolean => !!m && md(m).felFinished === true && /^skin/i.test(m.name);
/** Hair worn by a finished body: its own, or a style put on it (told by the root it hangs from). */
export function finishedHair(mat: Material | null | undefined, mesh?: Node | null): boolean {
  if (!mat || !/hair/i.test(mat.name)) return false;
  if (md(mat).felFinished) return true;
  for (let n: Node | null | undefined = mesh; n; n = n.parent) if (md(n).felFinishedBody) return true;
  return false;
}

const NONE = new Color3(0, 0, 0);

export class FelCyanRimPlugin extends MaterialPluginBase {
  /** Direction TOWARD the key light (world). Set by the mount each frame. */
  keyToward = new Vector3(0.4, 0.8, -0.4);
  /** Rim colour pre-multiplied by the mood strength. */
  rimColor = Color3.FromHexString(CYAN_RIM_PARAMS.color);
  private _enabled = false;

  constructor(material: Material) {
    super(material, CYAN_RIM_PLUGIN_NAME, 285, { FEL_CYAN_RIM: false, FEL_CYAN_RIM_SKIN: false });
  }

  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(value: boolean) {
    if (this._enabled === value) return;
    this._enabled = value;
    this.markAllDefinesAsDirty();
    this._enable(value);
  }

  prepareDefines(defines: Record<string, unknown>): void {
    defines.FEL_CYAN_RIM = this._enabled;
    defines.FEL_CYAN_RIM_SKIN = this._enabled && finishedSkin(this._material);   // its own define: a finished skin never shares another body's program
  }

  getClassName(): string { return 'FelCyanRimPlugin'; }

  // Babylon's default accepts GLSL only and throws on a WGSL (WebGPU) material; both languages are emitted below.
  isCompatible(): boolean { return true; }

  getUniforms(shaderLanguage?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    const ubo = [
      { name: 'felCyanKey', size: 3, type: 'vec3' },
      { name: 'felCyanRim', size: 3, type: 'vec3' },
    ];
    // WGSL builds its uniform struct from `ubo`; declaring them again would define them twice.
    if (shaderLanguage === ShaderLanguage.WGSL) return { ubo, fragment: '' };
    return {
      ubo,
      fragment: `
        #ifdef FEL_CYAN_RIM
          uniform vec3 felCyanKey;
          uniform vec3 felCyanRim;
        #endif
      `,
    };
  }

  bindForSubMesh(uniformBuffer: UniformBuffer, _scene: Scene, _engine: AbstractEngine, subMesh: SubMesh): void {
    if (!this._enabled) return;
    uniformBuffer.updateFloat3('felCyanKey', this.keyToward.x, this.keyToward.y, this.keyToward.z);
    uniformBuffer.updateColor3('felCyanRim', finishedHair(this._material, subMesh?.getMesh?.()) ? NONE : this.rimColor);
  }

  getCustomCode(shaderType: string, shaderLanguage?: ShaderLanguage): Nullable<Record<string, string>> {
    if (shaderType !== 'fragment') return null;
    const P = CYAN_RIM_PARAMS;
    const f = (n: number): string => n.toFixed(4);
    const skin = finishedSkin(this._material);

    if (shaderLanguage === ShaderLanguage.WGSL) {
      return {
        // Added to the lit diffuse (finalDiffuse) before the composition and before tone mapping; surfaceAlbedo is never touched.
        CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
          #if defined(FEL_CYAN_RIM) && !defined(UNLIT)
            var felCyN: vec3f = normalize(normalW);
            var felCyKeyDot: f32 = dot(felCyN, normalize(uniforms.felCyanKey));
            var felCyNV: f32 = clamp(dot(felCyN, viewDirectionW), 0.0, 1.0);
            var felCyDist: f32 = length(scene.vEyePosition.xyz - fragmentInputs.vPositionW);
            var felCyW: f32 = pow(1.0 - felCyNV, ${f(P.power)})
              * (1.0 - smoothstep(${f(P.mask[0])}, ${f(P.mask[1])}, felCyKeyDot))
              * (1.0 - smoothstep(${f(P.fadeNear)}, ${f(P.fadeFar)}, felCyDist));
${skin ? `            felCyW = felCyW * smoothstep(${f(FINISHED_RIM.away)}, 0.0, dot(felCyN, viewDirectionW)) * pow(clamp(aoOut.ambientOcclusionColor.r, 0.0, 1.0), ${f(FINISHED_RIM.shade)});\n` : ''}            finalDiffuse = finalDiffuse + uniforms.felCyanRim * felCyW;
          #endif
        `,
      };
    }

    return {
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #if defined(FEL_CYAN_RIM) && !defined(UNLIT)
          vec3 felCyN = normalize(normalW);
          float felCyKeyDot = dot(felCyN, normalize(felCyanKey));
          float felCyNV = clamp(dot(felCyN, viewDirectionW), 0.0, 1.0);
          float felCyDist = length(vEyePosition.xyz - vPositionW);
          float felCyW = pow(1.0 - felCyNV, ${f(P.power)})
            * (1.0 - smoothstep(${f(P.mask[0])}, ${f(P.mask[1])}, felCyKeyDot))
            * (1.0 - smoothstep(${f(P.fadeNear)}, ${f(P.fadeFar)}, felCyDist));
${skin ? `          felCyW *= smoothstep(${f(FINISHED_RIM.away)}, 0.0, dot(felCyN, viewDirectionW)) * pow(clamp(aoOut.ambientOcclusionColor.r, 0.0, 1.0), ${f(FINISHED_RIM.shade)});\n` : ''}          finalDiffuse += felCyanRim * felCyW;
        #endif
      `,
    };
  }
}

// models-q (2026-12-23): a material that carries the plugin may be CLONED later (a body spawned a second time in one scene: the identity
// clones the hair, a mirror copies everything). Babylon rebuilds a clone's plugins by class name; unregistered, the clone threw and the
// second body lost its look. Registered as clothSway, eyeLife and faceRig are.
RegisterClass('BABYLON.FelCyanRimPlugin', FelCyanRimPlugin);

export interface FelCyanRimHandle {
  /** The plugins attached (one per character PBR material). */
  readonly plugins: readonly FelCyanRimPlugin[];
  dispose(): void;
}

const isPbr = (m: Material | null | undefined): m is Material => !!m && !!m.getClassName?.().includes('PBR');

function materialsOf(m: AbstractMesh): Material[] {
  const mat = m.material as (Material & { subMaterials?: Array<Material | null> }) | null;
  if (!mat) return [];
  return mat.subMaterials ? mat.subMaterials.filter((x): x is Material => !!x) : [mat];
}

/**
 * Mount the rim on the characters' existing PBR materials (skinned meshes, checked a frame after a mesh is added). `key` is the
 * scene's key light; its direction is read each frame. Creates no light, mesh or material. Callers gate with felCyanRimOn():
 * when it is off this is never called, so nothing is attached.
 */
export function mountFelCyanRim(scene: Scene, key: Light & { direction?: Vector3 }, mood: VenueMood | string): FelCyanRimHandle {
  const plugins: FelCyanRimPlugin[] = [];
  const attached = new WeakSet<Material>();
  const seen = new WeakSet<AbstractMesh>();
  const strength = cyanRimStrengthForMood(mood);
  const consider = (m: AbstractMesh): void => {
    if (seen.has(m) || !m.skeleton) return;
    seen.add(m);
    for (const mat of materialsOf(m)) {
      if (attached.has(mat) || !isPbr(mat)) continue;
      attached.add(mat);
      const p = (mat.pluginManager?.getPlugin(CYAN_RIM_PLUGIN_NAME) as FelCyanRimPlugin | null | undefined) ?? new FelCyanRimPlugin(mat);   // a clone brings its own
      p.rimColor = Color3.FromHexString(FEL_CYAN_RIM_HEX).scale(strength);
      p.isEnabled = true;
      plugins.push(p);
    }
  };
  for (const m of scene.meshes) consider(m);
  const added = scene.onNewMeshAddedObservable.add((m) => { scene.onBeforeRenderObservable.addOnce(() => consider(m)); });
  const aim: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    const d = key.direction;
    if (!d) return;
    for (const p of plugins) p.keyToward.set(-d.x, -d.y, -d.z);
  });
  return {
    get plugins() { return plugins; },
    dispose() {
      scene.onNewMeshAddedObservable.remove(added);
      scene.onBeforeRenderObservable.remove(aim);
      for (const p of plugins) p.isEnabled = false;
      plugins.length = 0;
    },
  };
}
