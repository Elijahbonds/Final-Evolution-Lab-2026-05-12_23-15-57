// THE INSIDE OF HANGING HAIR (lane/builder-bar, 2026-12-25). Every card of the hair library carries the normal of the hair it stands in and is lit by it from both sides (renderHair.ts):
// right for a tuft of coils, wrong for a curtain of long hair, whose far side, seen from within, drew as bright as the outside in the sun, as grey see-through strands. The shader tells
// them apart by where they are on the sheet: everything from the combed band on (fine.ts) is dark and dull where its hair faces away from the eye (by that normal, not by which side of the
// card is drawn: half the locks of a tail are turned over, and drew black beside the other half). Nothing is sampled and nothing is bound.

import { MaterialPluginBase, RegisterClass, ShaderLanguage, type Material, type Nullable, type UniformBuffer } from '@babylonjs/core';
import { FB, FINE_BANDS } from './fine';

/** How much light the inside gets, as a share of its colour. assumption: by eye in the 1v1's low sun. */
export const INSIDE = 0.22;
/** The same in light hair, which lets light through: at black hair's share the far side of a grey head drew black. assumption: by eye. */
const INSIDE_LIGHT = 0.5;
/** The sheet's lines are drawn for dark hair, where they are all one sees of a strand. On blond, grey or dyed hair the same lines are as dark as wood grain and every lock's end is a step:
 *  there the combed bands and the locks keep this share of them. assumption: by eye, on the phone's sheet. */
export const LIGHT_LINES = 0.4;
/** How light the sheet is where hair is, on average (linear; measured on the phone's file, 2026-12-26: 0.81 to 0.90 as painted). */
const SHEET_MEAN = 0.68;
/** Black hair away from the sun drew as a hole with no shape. A broad, low light from above, as the sky's: once over the top of every head, on both tiers, broken only by the strands' own
 *  relief. Coils take a third of it. assumption: by eye in the 1v1. */
export const GLOSS = 0.07;
/** THE EDGE OF A COMBED SHEET: hairs, not a cut. Where a net of combed hair thins out over skin (its coverage falls to nothing over a centimetre and more) it was cut along one line, a step with
 *  square corners at a temple and round a beard, plain to see in red and grey. Now every hair of it stops at a place of its own and comes to a point: this many hairs across one repeat of the
 *  sheet, the longest to the very edge, the shortest where the net is this full. From afar, where a hair is under a pixel, it is one line again. assumption: by eye. */
const HAIRS = 40, FULL = 0.7;

export class FineHairPlugin extends MaterialPluginBase {
  /** The soft light along the top of combed hair. */
  gloss = GLOSS;
  constructor(material: Material) { super(material, 'FelFineHair', 206); this._enable(true); }
  getUniforms(): { ubo: { name: string; size: number; type: string }[]; fragment: string } { return { ubo: [{ name: 'felHairGloss', size: 1, type: 'float' }], fragment: 'uniform float felHairGloss;' }; }
  bindForSubMesh(ubo: UniformBuffer): void { ubo.updateFloat('felHairGloss', this.gloss); }
  getClassName(): string { return 'FineHairPlugin'; }
  isCompatible(lang: ShaderLanguage): boolean { return lang === ShaderLanguage.GLSL; }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (shaderType !== 'fragment' || lang === ShaderLanguage.WGSL) return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'float felInside = 0.0; float felFull = 1.0;',
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
        #if defined(ALBEDO) && defined(VERTEXCOLOR)
        { float band = floor(vAlbedoUV.x * ${FINE_BANDS.toFixed(1)}), lines = step(${(FB.comb - 0.5).toFixed(1)}, band) * (1.0 - step(${(FB.plait - 0.5).toFixed(1)}, band) * step(band, ${(FB.plain + 0.5).toFixed(1)})) * step(band, ${(FB.wisp + 0.5).toFixed(1)});
          float own = max(vColor.r, max(vColor.g, vColor.b)), sheet = clamp(max(surfaceAlbedo.r, max(surfaceAlbedo.g, surfaceAlbedo.b)) / max(own, 1e-4), 0.05, 1.0);
          surfaceAlbedo *= mix(1.0, pow(${SHEET_MEAN.toFixed(2)} / sheet, ${(1 - LIGHT_LINES).toFixed(2)}), lines * smoothstep(0.08, 0.4, own)); }
        #endif
        #ifdef VERTEXALPHA
        if (abs(vAlbedoUV.x * ${FINE_BANDS.toFixed(1)} - ${(FB.comb + 0.5).toFixed(1)}) < 0.5) {
          float across = fract(vAlbedoUV.x * ${FINE_BANDS.toFixed(1)}) * ${HAIRS.toFixed(1)}, own = fract(sin(floor(across) * 12.9898 + 4.1) * 43758.5453), side = abs(fract(across) * 2.0 - 1.0);
          float stop = mix(clamp(own * own + 0.25 * side, 0.0, 1.0), 0.2, smoothstep(0.5, 1.4, fwidth(across))) * ${FULL.toFixed(2)};
          felFull = clamp((vColor.a - 0.4) / 0.6, 0.0, 1.0); if (felFull < stop) alpha = 0.0;
        }
        #endif
        felInside = smoothstep(0.02, -0.22, dot(normalize(vNormalW), normalize(vEyePosition.xyz - vPositionW))) * step(${(FB.comb / FINE_BANDS).toFixed(4)}, vAlbedoUV.x); 
        #ifdef VERTEXCOLOR
        felInside *= mix(1.0, ${((1 - INSIDE_LIGHT) / (1 - INSIDE)).toFixed(2)}, smoothstep(0.08, 0.4, max(vColor.r, max(vColor.g, vColor.b))));
        #endif
        surfaceAlbedo *= 1.0 - ${(1 - INSIDE).toFixed(2)} * felInside;`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #ifdef SPECULARTERM
        finalSpecularScaled *= 1.0 - 0.9 * felInside;
        { float nh = clamp(dot(normalW, normalize(viewDirectionW + vec3(0.0, 1.0, 0.0))), 0.0, 1.0); finalSpecularScaled += felHairGloss * smoothstep(0.0, 0.8, felFull) * nh * nh * nh * nh * nh * (1.0 - felInside) * mix(0.35, 1.0, step(${(FB.comb / FINE_BANDS).toFixed(4)}, vAlbedoUV.x)) * (0.6 + 2.0 * surfaceAlbedo); }
        #endif
      `,
    };
  }
}
RegisterClass('BABYLON.FineHairPlugin', FineHairPlugin);
