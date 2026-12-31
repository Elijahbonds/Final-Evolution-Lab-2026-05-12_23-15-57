// LIGHT THROUGH SKIN, IN THE SKIN'S OWN COLOUR (lane/owner-one, 2026-12-25). The engine adds the light that comes through a body from behind
// without the skin's colour: on top of a beard, a brow or a lip it adds as much as on a bare cheek. With the sun behind a player, as in 1v1, an
// even orange film lay over the whole face, the dark parts washed out most, and deep skin most of all. Here that light takes the colour of the
// place it leaves by: whatever the shader ended up with there, so a player's own tone, ink and paint count too. The sky's share has a setting in
// the engine (useAlbedoToTintTranslucency); a lamp's share has none, so one line of the shader is followed.
// Only on finished bodies (heroOne.ts): every other body's skin is as it was. No map, no pass, no draw.
import { MaterialPluginBase, RegisterClass } from '@babylonjs/core';
import type { Material, PBRMaterial } from '@babylonjs/core';

export const SKIN_THROUGH_PLUGIN = 'FELSkinThrough';
/** The engine's line that adds the lamps' light through a body (9.23, the same in both shader languages). */
const LINE = 'finalDiffuse\\+=diffuseTransmissionBase;';
export const throughPattern = (): RegExp => new RegExp(LINE, 'g');

/**
 * lane/cast-one (2026-12-29): the character ramp's edge light (scene/felCharRamp.ts) is one cream for everything it lands on: at a deep skin's outline it was
 * brighter than the skin itself and stood round neck, shoulder and armpit as a grey line (found by turning each light off in the Dunk Contest). On a finished
 * body's skin that edge now takes the skin's colour too: all of it from this skin up (the tan every account starts with, so that look is as it was), less
 * below it. The look's cool accent (scene/felCyanRim.ts) keeps its own colour and gives up to RIM_COOL of itself on the deepest. `assumption:` that starting colour
 * and that share, by eye. The plugin runs after both of theirs (its place, 321, is behind them).
 */
export const RIM_FULL_AT: readonly [number, number, number] = [0.54, 0.24, 0.11];
export const RIM_COOL = 0.6;
/** Pure: how much of the edge light a skin colour gives back. */
export function rimOnSkin(albedo: readonly [number, number, number]): [number, number, number] { return albedo.map((v, i) => Math.min(1, Math.max(0, v / RIM_FULL_AT[i]))) as [number, number, number]; }
const RIM = `
        #if defined(FEL_CHAR_RAMP) && !defined(UNLIT)
        finalDiffuse -= felRampRim * felRim * (1.0 - clamp(surfaceAlbedo / vec3(${RIM_FULL_AT.map((v) => v.toFixed(3)).join(', ')}), 0.0, 1.0));
        #endif
        #if defined(FEL_CYAN_RIM) && !defined(UNLIT)
        finalDiffuse -= felCyanRim * felCyW * ${RIM_COOL.toFixed(2)} * (1.0 - clamp(surfaceAlbedo.g / ${RIM_FULL_AT[1].toFixed(3)}, 0.0, 1.0));
        #endif
`;

export class SkinThroughPlugin extends MaterialPluginBase {
  constructor(m: Material) { super(m, SKIN_THROUGH_PLUGIN, 321, { FEL_SKIN_THROUGH: false }); this._enable(true); }
  prepareDefines(d: Record<string, unknown>): void { d.FEL_SKIN_THROUGH = true; }
  isCompatible(): boolean { return true; }
  getClassName(): string { return 'SkinThroughPlugin'; }
  /** The first, one line for both languages: the engine's line is the same text in its GLSL and its WGSL shader, and so is what replaces it. */
  getCustomCode(type: string, shaderLanguage?: number): Record<string, string> | null {
    const read = shaderLanguage === undefined || shaderLanguage === 0 || shaderLanguage === 1;   // 0 GLSL, 1 WGSL: never a language it was not read in
    return read && type === 'fragment' ? { [`!${LINE}`]: 'finalDiffuse+=diffuseTransmissionBase*surfaceAlbedo;', ...(shaderLanguage === 1 ? {} : { CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: RIM }) } : null;
  }
}
RegisterClass('BABYLON.SkinThroughPlugin', SkinThroughPlugin);   // Material.clone builds plugins by name

/** Give one skin material its own colour for the light that comes through it. */
export function lightThroughSkin(mat: PBRMaterial): void {
  mat.subSurface.useAlbedoToTintTranslucency = true;
  if (!mat.pluginManager?.getPlugin(SKIN_THROUGH_PLUGIN)) new SkinThroughPlugin(mat);
}
