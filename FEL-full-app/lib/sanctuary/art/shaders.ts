/**
 * THE SANCTUARY'S LOOK PASS — two small material plugins (lane/env-sanctuary, 2026-12-05). GLSL only (WebGL2); under WGSL they add no
 * code, so a WebGPU trial keeps the still look (the WetSurface rule).
 *
 *   SwayPlugin   the breeze: anything that grows leans with the wind, more toward its top. Vertex only, after the world position
 *                (CUSTOM_VERTEX_UPDATE_WORLDPOS), so thin instances sway each by where it stands. The same sum as plan.ts swayAt.
 *   GroundVary   the lawn's large-scale colour: two greens and a little brightness, by a slow noise over the ground, so the tiled
 *                CC0 grass never repeats in a visible grid. Fragment only (PBR's surfaceAlbedo before the lights).
 *
 * Both are switched by the look pass's setOn (isEnabled), and a disabled plugin compiles to nothing (its define is off).
 */

import { MaterialPluginBase, ShaderLanguage } from '@babylonjs/core';
import type { AbstractEngine, Material, Nullable, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';
import { WIND } from './plan';

const SWAY = 'FelSanctSway';
const VARY = 'FelSanctVary';

export interface SwayParams {
  /** How far the top leans at full sway (m). */
  amp: number;
  /** Local height (the mesh's own units) where the lean starts, and the height over which it grows to full. */
  y0: number; h: number;
  /** A steady lean with the wind (0..1 of amp). */
  lean: number;
}

export class SwayPlugin extends MaterialPluginBase {
  t = 0;
  p: SwayParams = { amp: 0.1, y0: 0, h: 1, lean: 0.2 };
  /** 1 = swaying; 0 = still, exactly as the mesh was (the look pass's off, with no shader recompile). */
  gain = 1;
  private _on = false;
  constructor(material: Material) { super(material, SWAY, 210, { FEL_SANCT_SWAY: false }); }
  isCompatible(): boolean { return true; }
  get isEnabled(): boolean { return this._on; }
  set isEnabled(v: boolean) { if (this._on === v) return; this._on = v; this.markAllDefinesAsDirty(); this._enable(v); }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_SANCT_SWAY = this._on; }
  getClassName(): string { return 'FelSanctSwayPlugin'; }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; vertex?: string } {
    const ubo = [{ name: 'felSwayA', size: 4, type: 'vec4' }, { name: 'felSwayB', size: 4, type: 'vec4' }];
    if (lang === ShaderLanguage.WGSL) return { ubo };
    return { ubo, vertex: '#ifdef FEL_SANCT_SWAY\n uniform vec4 felSwayA;\n uniform vec4 felSwayB;\n#endif' };
  }
  bindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, _subMesh: SubMesh): void {
    if (!this._on) return;
    ubo.updateFloat4('felSwayA', this.t, this.p.amp * this.gain, this.p.y0, 1 / Math.max(1e-3, this.p.h));
    ubo.updateFloat4('felSwayB', WIND.x, WIND.z, WIND.freq, this.p.lean * this.gain);
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'vertex') return null;
    return {
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
        #ifdef FEL_SANCT_SWAY
        {
          float felH = clamp((position.y - felSwayA.z) * felSwayA.w, 0.0, 1.0);
          felH *= felH;
          float felPh = worldPos.x * 0.37 + worldPos.z * 0.23;
          float felW = sin(felSwayA.x * felSwayB.z + felPh) * 0.7 + sin(felSwayA.x * felSwayB.z * 2.31 + felPh * 1.7) * 0.3;
          float felG = 0.75 + 0.25 * sin(felSwayA.x * 0.31 + worldPos.x * 0.05);
          worldPos.xz += felSwayB.xy * (felW * felG + felSwayB.w) * felSwayA.y * felH;
        }
        #endif`,
    };
  }
}

/** Attach (or find) the sway on a material, with these params, switched on. */
export function swayOn(mat: Material, p: SwayParams): SwayPlugin {
  const s = (mat.pluginManager?.getPlugin(SWAY) as SwayPlugin | null) ?? new SwayPlugin(mat);
  s.p = p;
  s.isEnabled = true;
  return s;
}

export class GroundVaryPlugin extends MaterialPluginBase {
  /** The two greens the lawn wanders between (linear multipliers on the photographed grass), and the noise's scale (1/m). */
  a = [0.86, 1.0, 0.7]; b = [1.06, 1.08, 0.82]; scale = 0.045;
  private _on = false;
  constructor(material: Material) { super(material, VARY, 220, { FEL_SANCT_VARY: false }); }
  isCompatible(): boolean { return true; }
  get isEnabled(): boolean { return this._on; }
  set isEnabled(v: boolean) { if (this._on === v) return; this._on = v; this.markAllDefinesAsDirty(); this._enable(v); }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_SANCT_VARY = this._on; }
  getClassName(): string { return 'FelSanctVaryPlugin'; }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment?: string } {
    const ubo = [{ name: 'felVaryA', size: 4, type: 'vec4' }, { name: 'felVaryB', size: 4, type: 'vec4' }];
    if (lang === ShaderLanguage.WGSL) return { ubo };
    return { ubo, fragment: '#ifdef FEL_SANCT_VARY\n uniform vec4 felVaryA;\n uniform vec4 felVaryB;\n#endif' };
  }
  bindForSubMesh(ubo: UniformBuffer): void {
    if (!this._on) return;
    ubo.updateFloat4('felVaryA', this.a[0], this.a[1], this.a[2], this.scale);
    ubo.updateFloat4('felVaryB', this.b[0], this.b[1], this.b[2], 0);
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef FEL_SANCT_VARY
          float felVHash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
          float felVNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(felVHash(i), felVHash(i + vec2(1.0, 0.0)), f.x), mix(felVHash(i + vec2(0.0, 1.0)), felVHash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
        #endif`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #ifdef FEL_SANCT_VARY
        {
          vec2 felQ = vPositionW.xz * felVaryA.w;
          float felN = felVNoise(felQ) * 0.6 + felVNoise(felQ * 3.1 + 4.0) * 0.3 + felVNoise(felQ * 9.7 + 9.0) * 0.1;
          surfaceAlbedo *= mix(felVaryA.rgb, felVaryB.rgb, smoothstep(0.25, 0.75, felN));
        }
        #endif`,
    };
  }
}

export function groundVaryOn(mat: Material): GroundVaryPlugin {
  const g = (mat.pluginManager?.getPlugin(VARY) as GroundVaryPlugin | null) ?? new GroundVaryPlugin(mat);
  g.isEnabled = true;
  return g;
}
