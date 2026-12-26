/**
 * THE STORM'S WATER AND ITS EMBER (lane/monster-bar): the one shader term the storm-born bodies wear. A body is one mesh with one material, and
 * three stuffs that must read apart: wet stone (the baked maps), running water, and a warm light inside. This adds the last two to the
 * material the file came with, in the same draw:
 *
 *   water   the points flagged 1 carry their place in the flow (metres across, metres down, how thin). A pattern is scrolled down it; where
 *           it is too thin the pixel is not drawn, so a sheet frays and breaks as it falls instead of ending in an edge. White where it is
 *           fast and at every torn edge. The sums are scripts/creatures/storm/water.py's own (`density`, `wetness`), so the bake's previews
 *           and the game agree: change both or neither.
 *   ember   the baked glow is turned up and down by the clip (the ball burning brighter when the body is open), the eyes apart from it.
 *
 * TEXCOORD_1 = across, down; TEXCOORD_2 = thin, what the point is (0 stone, 1 water, 2 the ball, 3 an eye; +4 a body in a pack). No texture, no draw, no
 * transparency (a cut-out writes depth, so nothing is sorted). WebGPU (WGSL): nothing is added, the water stays a plain pale film.
 */
import { MaterialPluginBase, RegisterClass, ShaderLanguage } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Material, Nullable, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';

/** What a body's clip and mood hand its material each frame. */
export interface StormGlow {
  /** Seconds of running water (wraps, so a phone's floats keep their fractions). */
  time: number;
  /** 1 = the ball as baked; 2 = burning; 0 = out. */
  ball: number;
  /** 1 = the eyes as baked; 0 = dark. */
  eyes: number;
  /** Added to how thin the water is: below 0 it pours, above 1 it has stopped. */
  thin: number;
}
export const STORM_TIME_WRAP = 512;
/** The storm's light along a wet edge, close by and from the play camera, and how much more the water shows from there. Without it a dark body on
 * the dark court is lost behind the storm's wall. Looks only. [new, this lane] */
const STORM_RIM_NEAR = 0.22, STORM_RIM_FAR = 0.9, STORM_WATER_FAR = 4;
/** The red court's light on what looks down at it: raised hands went black over the player. Looks only. [new, this lane] */
const STORM_BOUNCE = 0.42;

/** From a computer's play camera the body is smaller on the screen than on a phone and its light is lost sooner. What gives it the phone's look: the
 * eyes' and the ball's light (times this), a cool fill on the stone (added), the rim (times this). Looks only. [new, this lane] */
export interface StormLook { eyes: number; fill: number; rim: number }
export const LOOK_PHONE: StormLook = { eyes: 1, fill: 0, rim: 1 }, LOOK_COMPUTER: StormLook = { eyes: 1.35, fill: 0.10, rim: 1.35 };

const REST: StormGlow = { time: 0, ball: 1, eyes: 1, thin: 0 };
/** Each body's own light and water, by its mesh: bodies of one kind share one material (three of a swarm are one set of maps). */
const GLOW = new WeakMap<AbstractMesh, StormGlow>();
/** A pack (monsterPack.ts) is one mesh with several bodies: a light for each. */
const PACK = new WeakMap<AbstractMesh, StormGlow[]>();

/** The (up to three) bodies' lights a mesh is drawn with, for the phone's own material (stormLean.ts). */
export function stormLights(mesh: AbstractMesh): readonly [StormGlow, StormGlow, StormGlow] { const k = PACK.get(mesh); return [k?.[0] ?? GLOW.get(mesh) ?? REST, k?.[1] ?? REST, k?.[2] ?? REST]; }
/** This body's own light and water, to be written each frame. */
export function stormGlowOf(mesh: AbstractMesh): StormGlow { const g = GLOW.get(mesh) ?? { ...REST }; GLOW.set(mesh, g); return g; }

const PLUGIN = 'FELStormWater';
export class StormWaterPlugin extends MaterialPluginBase {
  private on = false;
  look: StormLook = LOOK_PHONE;
  constructor(material: Material) { super(material, PLUGIN, 280, { FEL_STORM_WATER: false }); this.registerForExtraEvents = true; }   // without it hardBindForSubMesh is never called: no light, no time
  get isEnabled(): boolean { return this.on; }
  set isEnabled(v: boolean) { if (this.on === v) return; this.on = v; this.markAllDefinesAsDirty(); this._enable(v); }
  getClassName(): string { return 'StormWaterPlugin'; }
  isCompatible(): boolean { return true; }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_STORM_WATER = this.on; }
  getUniforms(shaderLanguage?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    const ubo = [{ name: 'felStorm', size: 4, type: 'vec4' }, { name: 'felLook', size: 4, type: 'vec4' }, { name: 'felStormB', size: 4, type: 'vec4' }, { name: 'felStormC', size: 4, type: 'vec4' }];
    return { ubo, fragment: shaderLanguage === ShaderLanguage.WGSL ? '' : '#ifdef FEL_STORM_WATER\nuniform vec4 felStorm;\nuniform vec4 felLook;\nuniform vec4 felStormB;\nuniform vec4 felStormC;\n#endif\n' };
  }
  getCustomCode(shaderType: string, shaderLanguage?: ShaderLanguage): Nullable<Record<string, string>> {
    if (shaderLanguage === ShaderLanguage.WGSL) return null;
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: '#if defined(FEL_STORM_WATER) && defined(UV2) && defined(UV3)\nvarying vec4 vFelFlow;\n#endif\n',
        CUSTOM_VERTEX_MAIN_END: '#if defined(FEL_STORM_WATER) && defined(UV2) && defined(UV3)\nvFelFlow = vec4(uv2, uv3);\n#endif\n',
      };
    }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #if defined(FEL_STORM_WATER) && defined(UV2) && defined(UV3)
        varying vec4 vFelFlow;
        float felWet = 0.0; float felFoam = 0.0; float felKind = 0.0; vec4 felS = vec4(0.0);
        float felH(vec2 p) { vec3 q = fract(vec3(p.x, p.y, p.x) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float felN(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(felH(i), felH(i + vec2(1.0, 0.0)), f.x), mix(felH(i + vec2(0.0, 1.0)), felH(i + vec2(1.0, 1.0)), f.x), f.y); }
        #endif
      `,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
        #if defined(FEL_STORM_WATER) && defined(UV2) && defined(UV3)
        float felWho = floor((vFelFlow.w + 0.5) / 4.0); felKind = vFelFlow.w - 4.0 * felWho; felS = felWho < 0.5 ? felStorm : (felWho < 1.5 ? felStormB : felStormC);   // which body of a pack
        if (felKind > 0.5 && felKind < 1.5) {
          vec2 felP = vFelFlow.xy; float felT = felS.x; float felThin = max(vFelFlow.z + felS.w, 0.0);
          float felFar = clamp(fwidth(felP.x) * 40.0, 0.0, 1.0);   // from far off the finest threads are smaller than a pixel: their average instead
          float felD = 0.52 * felN(vec2(felP.x * 26.0 + 40.0, felP.y * 2.2 - felT * 5.5 + 90.0))
            + 0.33 * mix(felN(vec2(felP.x * 61.0 + 9.0, felP.y * 5.0 - felT * 9.5 + 90.0)), 0.5, felFar)
            + 0.15 * mix(felN(vec2(felP.x * 120.0, felP.y * 16.0 - felT * 24.0 + 90.0)), 0.5, felFar);
          float felKeep = felD - (felThin * 0.86 - 0.06);
          if (felKeep < 0.0) discard;
          felWet = 1.0; felFoam = clamp((felD - 0.5) / 0.22, 0.0, 1.0);
          if (felThin > 0.06) felFoam = max(felFoam, 0.45 * (1.0 - clamp(felKeep / 0.13, 0.0, 1.0)));
        }
        #endif
      `,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: '#if defined(FEL_STORM_WATER) && defined(UV2) && defined(UV3)\nif (felWet > 0.5) surfaceAlbedo = vec3(0.055, 0.185, 0.270) + felFoam * vec3(0.62, 0.62, 0.57);\n#endif\n',
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: '#if defined(FEL_STORM_WATER) && defined(UV2) && defined(UV3)\nif (felWet > 0.5) metallicRoughness = vec2(0.0, 0.10 + 0.30 * felFoam);\n#endif\n',
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #if defined(FEL_STORM_WATER) && defined(UV2) && defined(UV3)
        float felOff = smoothstep(5.0, 14.0, distance(vEyePosition.xyz, vPositionW));   // the storm's wall stands between a far camera and the body
        if (felWet > 0.5) finalEmissive = (vec3(0.010, 0.025, 0.035) + felFoam * vec3(0.03, 0.04, 0.05)) * (1.0 + ${STORM_WATER_FAR.toFixed(2)} * felOff);
        else finalEmissive *= felLook.x * (felKind > 2.5 ? felS.z : mix(felS.y, felS.z, felKind < 0.5 ? clamp(vFelFlow.z, 0.0, 1.0) : 0.0));
        if (felKind < 0.5) finalEmissive += surfaceAlbedo * (vec3(0.72, 0.88, 1.0) * felLook.y + vec3(1.0, 0.34, 0.30) * (${STORM_BOUNCE.toFixed(2)} * clamp(-normalW.y, 0.0, 1.0)));   // the red court throws some light back up
        if (felKind < 1.5) { float felRim = 1.0 - clamp(abs(dot(normalW, viewDirectionW)), 0.0, 1.0);
          finalEmissive += vec3(0.42, 0.62, 0.80) * felRim * felRim * felRim * (0.35 + 0.65 * clamp(normalW.y * 0.5 + 0.5, 0.0, 1.0)) * mix(${STORM_RIM_NEAR.toFixed(2)}, ${STORM_RIM_FAR.toFixed(2)}, felOff) * felLook.z; }
        #endif
      `,
    };
  }
  hardBindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, subMesh: SubMesh): void {
    if (!this.on) return;
    const m = subMesh.getMesh(), k = PACK.get(m), g = k?.[0] ?? GLOW.get(m) ?? REST, b = k?.[1] ?? REST, c = k?.[2] ?? REST;
    ubo.updateFloat4('felStorm', g.time, g.ball, g.eyes, g.thin); ubo.updateFloat4('felStormB', b.time, b.ball, b.eyes, b.thin); ubo.updateFloat4('felStormC', c.time, c.ball, c.eyes, c.thin); ubo.updateFloat4('felLook', this.look.eyes, this.look.fill, this.look.rim, 0);
  }
}
RegisterClass('BABYLON.StormWaterPlugin', StormWaterPlugin);   // a clone of the material builds its plugins again by name (clothSway.ts says why)

/** The term on this body's material (once), switched on; returns the body's own light and water, to be written each frame. */
export function stormWaterOn(mesh: AbstractMesh, mat: Material, look?: StormLook): StormGlow {
  const p = (mat.pluginManager?.getPlugin(PLUGIN) as StormWaterPlugin | null) ?? new StormWaterPlugin(mat);
  p.isEnabled = true; if (look) p.look = look;
  return stormGlowOf(mesh);
}
/** The lights of a pack's bodies, body k's at k: to be set to each body's own. */
export function stormWaterPack(mesh: AbstractMesh, n: number): StormGlow[] { const k = Array.from({ length: n }, () => ({ ...REST })); PACK.set(mesh, k); return k; }
