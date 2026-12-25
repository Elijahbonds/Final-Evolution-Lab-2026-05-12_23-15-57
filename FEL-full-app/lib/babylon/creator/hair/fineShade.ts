// THE INSIDE OF HANGING HAIR (lane/builder-bar, 2026-12-25). Every card of the hair library carries the normal of the hair it stands in and is lit by it from both sides (renderHair.ts):
// right for a tuft of coils, wrong for a curtain of long hair, whose far side, seen from within, drew as bright as the outside in the sun, as grey see-through strands. The shader tells
// them apart by where they are on the sheet: everything from the combed band on (fine.ts) is dark and dull where its hair faces away from the eye (by that normal, not by which side of the
// card is drawn: half the locks of a tail are turned over, and drew black beside the other half). Nothing is sampled and nothing is bound.

import { MaterialPluginBase, RegisterClass, ShaderLanguage, type Material, type Nullable, type UniformBuffer } from '@babylonjs/core';
import { FB, FINE_BANDS } from './fine';

/** How much light the inside gets, as a share of its colour. assumption: by eye in the 1v1's low sun. */
export const INSIDE = 0.22;
/** Black hair away from the sun drew as a hole with no shape. A broad, low light from above, as the sky's: once over the top of every head, on both tiers, broken only by the strands' own
 *  relief. Coils take a third of it. assumption: by eye in the 1v1. */
export const GLOSS = 0.07;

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
      CUSTOM_FRAGMENT_DEFINITIONS: 'float felInside = 0.0;',
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `felInside = smoothstep(0.02, -0.22, dot(normalize(vNormalW), normalize(vEyePosition.xyz - vPositionW))) * step(${(FB.comb / FINE_BANDS).toFixed(4)}, vAlbedoUV.x); surfaceAlbedo *= 1.0 - ${(1 - INSIDE).toFixed(2)} * felInside;`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #ifdef SPECULARTERM
        finalSpecularScaled *= 1.0 - 0.9 * felInside;
        { float nh = clamp(dot(normalW, normalize(viewDirectionW + vec3(0.0, 1.0, 0.0))), 0.0, 1.0); finalSpecularScaled += felHairGloss * nh * nh * nh * nh * nh * (1.0 - felInside) * mix(0.35, 1.0, step(${(FB.comb / FINE_BANDS).toFixed(4)}, vAlbedoUV.x)) * (0.6 + 2.0 * surfaceAlbedo); }
        #endif
      `,
    };
  }
}
RegisterClass('BABYLON.FineHairPlugin', FineHairPlugin);
