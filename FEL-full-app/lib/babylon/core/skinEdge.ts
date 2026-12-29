// THE SOFT EDGE OF LIT SKIN (lane/cast-one, 2026-12-24). Light that enters skin comes out a few millimetres away, red furthest: where a face
// turns out of the light it goes through a warm band, not straight to dark. The engine's own scattering is a full-screen blur (art.skinScatter,
// off, desktop only). This is the old cheap stand-in: each lamp's light wraps a little past the edge, red the most, and gives the same amount
// back on the lit side so nothing gets brighter overall. A few instructions a lamp; no map, no pass, no draw, so phones have it too.
// Only on finished bodies (heroOne.ts, castOne.ts): every other body's skin is as it was.
import { Color3, MaterialPluginBase, PBRMaterial, RegisterClass, ShaderLanguage } from '@babylonjs/core';
import type { AbstractMesh, Material, UniformBuffer } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';

/** art.skinEdge: how far the light wraps, 0 = none. `assumption:` 1, by eye. */
export const SKIN_EDGE = 1;
/** The wrap at 1: red, green and blue, as a share of the light's turn. `assumption:` from how far each colour travels in skin, by eye. */
export const SKIN_WRAP = new Color3(0.34, 0.13, 0.06);

/** Pure: what one lamp gives a point of skin, n = the cosine between the surface and the lamp. The same light in all, spread wider. */
export function wrapped(n: number, w: number): number { return Math.max(0, n + w) / ((1 + w) * (1 + w)); }

export class SkinEdgePlugin extends MaterialPluginBase {
  amount = SKIN_EDGE;
  constructor(m: Material) { super(m, 'FELSkinEdge', 320, { FEL_SKIN_EDGE: false }); this._enable(true); }
  isCompatible(): boolean { return true; }   // under WGSL it adds no code
  getClassName(): string { return 'SkinEdgePlugin'; }
  prepareDefines(d: Record<string, unknown>): void { d.FEL_SKIN_EDGE = this.amount > 0; }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment?: string } {
    const ubo = [{ name: 'felSkinWrap', size: 4, type: 'vec4' }];
    return lang === ShaderLanguage.WGSL ? { ubo } : { ubo, fragment: '#ifdef FEL_SKIN_EDGE\nuniform vec4 felSkinWrap;\n#endif' };
  }
  bindForSubMesh(ubo: UniformBuffer): void { ubo.updateFloat4('felSkinWrap', SKIN_WRAP.r * this.amount, SKIN_WRAP.g * this.amount, SKIN_WRAP.b * this.amount, 0); }
  getCustomCode(type: string, lang?: ShaderLanguage): Record<string, string> | null {
    if (type !== 'fragment' || lang === ShaderLanguage.WGSL) return null;
    // after a direct lamp's own diffuse term (a hemisphere light already wraps all the way round)
    return { [LAMP]: `$0
#ifdef FEL_SKIN_EDGE
{ vec3 felW = felSkinWrap.rgb; float felN = preInfo.NdotLUnclamped; info.diffuse += (max(vec3(0.), vec3(felN) + felW) / ((1. + felW) * (1. + felW)) - vec3(max(felN, 0.))) * preInfo.attenuation * diffuse$1.rgb * RECIPROCAL_PI; }
#endif` };
  }
}
RegisterClass('BABYLON.SkinEdgePlugin', SkinEdgePlugin);   // Material.clone builds plugins by name
/** The line of the engine's light loop it follows, in either of the engine's two forms with light through the skin on or off (9.23). */
const LAMP = '!info\\.diffuse=compute(?:DiffuseLighting|DiffuseTransmittedLighting)\\(preInfo,diffuse(\\d+)\\.rgb(?:,subSurfaceOut\\.transmittance)?\\)(?:\\*\\(1\\.0-subSurfaceOut\\.translucencyIntensity\\))?;';
export const lampPattern = (): RegExp => new RegExp(LAMP.slice(1), 'g');

/** Give a finished body's skin the soft edge. Returns how many materials took it. */
export function softenSkinEdge(meshes: readonly AbstractMesh[], amount: number = feel('art.skinEdge', SKIN_EDGE)): number {
  const seen = new Set<Material>();
  if (!(amount > 0)) return 0;
  for (const m of meshes) {
    const mat = m.material;
    if (!(mat instanceof PBRMaterial) || seen.has(mat) || !mat.name.toLowerCase().startsWith('skin') || mat.pluginManager?.getPlugin('FELSkinEdge')) continue;
    seen.add(mat); new SkinEdgePlugin(mat).amount = amount;
  }
  return seen.size;
}
