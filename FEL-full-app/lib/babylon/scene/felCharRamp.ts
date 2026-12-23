// FEL LOOK slice 3 — Option B character shading (look.felCharRamp, default 0 = today's character shading, byte-identical).
// On, in a first-wave mode (lookPolicy.ts) and not under ?look=legacy: a MaterialPluginBase rides the characters' EXISTING
// PBR materials (skinned meshes, found the way KickerLight finds players) and
//   1. reshapes the DIFFUSE lighting term only into a soft 3-step ramp (smoothstep, wide transitions, no hard cel bands);
//      specular, environment reflection and emissive are untouched, so skin and cloth keep their texture detail;
//   2. adds a subtle view-dependent fresnel rim on the side facing away from the key light, key-light tinted, faded with camera
//      distance (far characters and the crowd do not glow), added to the lit diffuse BEFORE tone mapping so ACES rolls it off.
// Crowd skin-tint coexistence (§5.3.5): surfaceAlbedo is never read or written (TintMaterialPlugin and the _SKIN_MASK hue gate
// see the untouched base colour); _SKIN_MASK / _TINT_MASK / _PROP_MASK are never touched. +0 materials, +0 meshes, +0 draws.
import { Color3, MaterialPluginBase, RegisterClass, ShaderLanguage, Vector3 } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Light, Material, Nullable, Observer, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { isLegacyLook } from './graphicsSetting';
import { felLookSliceOn } from './lookPolicy';
import { urlLook } from './QualityTier';

/** look.felCharRamp default: 0 = off. */
export const FEL_CHAR_RAMP = 1;

/** Is the character ramp on for this mode? Knob (or ?look.felCharRamp=) on, not ?look=legacy, first-wave mode. */
export function felCharRampOn(modeId?: string | null): boolean {
  const v = urlLook('look.felCharRamp') ?? feel('look.felCharRamp', FEL_CHAR_RAMP);
  return felLookSliceOn(v, isLegacyLook(), modeId);
}

/** Option B numbers (look numbers; judged on the before/after frames). */
export const CHAR_RAMP_PARAMS = {
  /** The three diffuse tones (shadow, mid, lit) as multipliers of the light-wrapped diffuse, and where the two soft steps sit (wrap 0..1). */
  tones: [0.62, 0.86, 1.0] as [number, number, number],
  steps: [0.3, 0.62] as [number, number],
  /** Half-width of each smoothstep: wide, so the bands read as soft shading and never as cel edges. */
  softness: 0.2,
  /** How much of the ramp replaces the plain diffuse (1 = fully ramped). */
  strength: 0.85,
  /** Rim: strength, fresnel exponent, and the key-light dot band over which the rim fades out toward the key (full away from the key). */
  rimStrength: 0.22,
  rimPower: 3.0,
  rimMask: [-0.35, 0.15] as [number, number],
  /** Rim fades out between these camera distances (metres): full near, gone far, so the crowd does not glow. */
  rimFadeNear: 6,
  rimFadeFar: 22,
  /** Key-light tint when no key light is given. */
  rimColor: '#ffe2b8',
};

/** Pure: the soft 3-step ramp the shader applies, for a wrapped key dot w in 0..1. Mirrors the GLSL/WGSL. */
export function charRampTone(w: number, p = CHAR_RAMP_PARAMS): number {
  const ss = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const [t0, t1, t2] = p.tones, [s0, s1] = p.steps, h = p.softness;
  return t0 + (t1 - t0) * ss(s0 - h, s0 + h, w) + (t2 - t1) * ss(s1 - h, s1 + h, w);
}

/** Pure: the rim weight for a view/normal dot, a key dot and a camera distance. Mirrors the GLSL/WGSL. */
export function charRimWeight(nDotV: number, nDotKey: number, dist: number, p = CHAR_RAMP_PARAMS): number {
  const ss = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const fres = Math.pow(1 - Math.min(1, Math.max(0, nDotV)), p.rimPower);
  const away = 1 - ss(p.rimMask[0], p.rimMask[1], nDotKey);
  const fade = 1 - ss(p.rimFadeNear, p.rimFadeFar, dist);
  return p.rimStrength * fres * away * fade;
}

export const CHAR_RAMP_PLUGIN_NAME = 'FELCharRamp';

export class FelCharRampPlugin extends MaterialPluginBase {
  /** Direction TOWARD the key light (world). Set by the mount each frame. */
  keyToward = new Vector3(0.4, 0.8, -0.4);
  rimColor = Color3.FromHexString(CHAR_RAMP_PARAMS.rimColor);
  private _enabled = false;

  constructor(material: Material) {
    super(material, CHAR_RAMP_PLUGIN_NAME, 280, { FEL_CHAR_RAMP: false });
  }

  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(value: boolean) {
    if (this._enabled === value) return;
    this._enabled = value;
    this.markAllDefinesAsDirty();
    this._enable(value);
  }

  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_CHAR_RAMP = this._enabled; }

  getClassName(): string { return 'FelCharRampPlugin'; }

  // Babylon's default accepts GLSL only and throws on a WGSL (WebGPU) material; both languages are emitted below.
  isCompatible(): boolean { return true; }

  getUniforms(shaderLanguage?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    const ubo = [
      { name: 'felRampKey', size: 3, type: 'vec3' },
      { name: 'felRampRim', size: 3, type: 'vec3' },
    ];
    // WGSL builds its uniform struct from `ubo` and exposes the members as uniforms.*; declaring them again would define them twice.
    if (shaderLanguage === ShaderLanguage.WGSL) return { ubo, fragment: '' };
    return {
      ubo,
      fragment: `
        #ifdef FEL_CHAR_RAMP
          uniform vec3 felRampKey;
          uniform vec3 felRampRim;
        #endif
      `,
    };
  }

  bindForSubMesh(uniformBuffer: UniformBuffer, _scene: Scene, _engine: AbstractEngine, _subMesh: SubMesh): void {
    if (!this._enabled) return;
    uniformBuffer.updateFloat3('felRampKey', this.keyToward.x, this.keyToward.y, this.keyToward.z);
    uniformBuffer.updateColor3('felRampRim', this.rimColor);
  }

  getCustomCode(shaderType: string, shaderLanguage?: ShaderLanguage): Nullable<Record<string, string>> {
    if (shaderType !== 'fragment') return null;
    const P = CHAR_RAMP_PARAMS;
    const f = (n: number): string => n.toFixed(4);
    const [t0, t1, t2] = P.tones, [s0, s1] = P.steps, h = P.softness;
    const ramp = (ss: string): string =>
      `${f(t0)} + ${f(t1 - t0)} * ${ss}(${f(s0 - h)}, ${f(s0 + h)}, felW) + ${f(t2 - t1)} * ${ss}(${f(s1 - h)}, ${f(s1 + h)}, felW)`;

    if (shaderLanguage === ShaderLanguage.WGSL) {
      return {
        // Runs on the lit diffuse only (finalDiffuse), before the composition adds specular/environment and before tone mapping.
        CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
          #if defined(FEL_CHAR_RAMP) && !defined(UNLIT)
            var felN: vec3f = normalize(normalW);
            var felKeyDot: f32 = dot(felN, normalize(uniforms.felRampKey));
            var felW: f32 = clamp(felKeyDot * 0.5 + 0.5, 0.0, 1.0);
            var felTone: f32 = ${ramp('smoothstep')};
            finalDiffuse = finalDiffuse * mix(1.0, felTone / max(felW, 0.35), ${f(P.strength)});
            var felNV: f32 = clamp(dot(felN, viewDirectionW), 0.0, 1.0);
            var felDist: f32 = length(scene.vEyePosition.xyz - fragmentInputs.vPositionW);
            var felRim: f32 = ${f(P.rimStrength)} * pow(1.0 - felNV, ${f(P.rimPower)})
              * (1.0 - smoothstep(${f(P.rimMask[0])}, ${f(P.rimMask[1])}, felKeyDot))
              * (1.0 - smoothstep(${f(P.rimFadeNear)}, ${f(P.rimFadeFar)}, felDist));
            finalDiffuse = finalDiffuse + uniforms.felRampRim * felRim;
          #endif
        `,
      };
    }

    return {
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #if defined(FEL_CHAR_RAMP) && !defined(UNLIT)
          vec3 felN = normalize(normalW);
          float felKeyDot = dot(felN, normalize(felRampKey));
          float felW = clamp(felKeyDot * 0.5 + 0.5, 0.0, 1.0);
          float felTone = ${ramp('smoothstep')};
          finalDiffuse *= mix(1.0, felTone / max(felW, 0.35), ${f(P.strength)});
          float felNV = clamp(dot(felN, viewDirectionW), 0.0, 1.0);
          float felDist = length(vEyePosition.xyz - vPositionW);
          float felRim = ${f(P.rimStrength)} * pow(1.0 - felNV, ${f(P.rimPower)})
            * (1.0 - smoothstep(${f(P.rimMask[0])}, ${f(P.rimMask[1])}, felKeyDot))
            * (1.0 - smoothstep(${f(P.rimFadeNear)}, ${f(P.rimFadeFar)}, felDist));
          finalDiffuse += felRampRim * felRim;
        #endif
      `,
    };
  }
}

// models-q (2026-12-23): a material that carries the plugin may be CLONED later (a body spawned a second time in one scene: the identity
// clones the hair, a mirror copies everything). Babylon rebuilds a clone's plugins by class name; unregistered, the clone threw and the
// second body lost its look. Registered as clothSway, eyeLife and faceRig are.
RegisterClass('BABYLON.FelCharRampPlugin', FelCharRampPlugin);

export interface FelCharRampHandle {
  /** The plugins attached (one per character PBR material). */
  readonly plugins: readonly FelCharRampPlugin[];
  dispose(): void;
}

const isPbr = (m: Material | null | undefined): m is Material => !!m && !!m.getClassName?.().includes('PBR');

/** Every material a mesh draws with (a multi-material's sub-materials included). */
function materialsOf(m: AbstractMesh): Material[] {
  const mat = m.material as (Material & { subMaterials?: Array<Material | null> }) | null;
  if (!mat) return [];
  return mat.subMaterials ? mat.subMaterials.filter((x): x is Material => !!x) : [mat];
}

/**
 * Mount the ramp on the characters' existing PBR materials (skinned meshes, found the way KickerLight finds players: checked a
 * frame after a mesh is added). `key` is the scene's key light; its direction is read each frame to aim the rim mask and ramp.
 * Creates no mesh and no material. Callers gate with felCharRampOn(): when it is off this is never called, so nothing is attached.
 */
export function mountFelCharRamp(scene: Scene, key: Light & { direction?: Vector3 }): FelCharRampHandle {
  const plugins: FelCharRampPlugin[] = [];
  const attached = new WeakSet<Material>();
  const seen = new WeakSet<AbstractMesh>();
  const consider = (m: AbstractMesh): void => {
    if (seen.has(m) || !m.skeleton) return;
    seen.add(m);
    for (const mat of materialsOf(m)) {
      if (attached.has(mat) || !isPbr(mat)) continue;
      attached.add(mat);
      const p = (mat.pluginManager?.getPlugin(CHAR_RAMP_PLUGIN_NAME) as FelCharRampPlugin | null | undefined) ?? new FelCharRampPlugin(mat);   // a clone brings its own
      p.rimColor = key.diffuse ? key.diffuse.clone() : p.rimColor;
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
      for (const p of plugins) p.isEnabled = false;   // Babylon has no plugin removal: off drops the define, so the shader is the stock one again
      plugins.length = 0;
    },
  };
}
