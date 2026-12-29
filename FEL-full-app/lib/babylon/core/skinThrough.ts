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

export class SkinThroughPlugin extends MaterialPluginBase {
  constructor(m: Material) { super(m, SKIN_THROUGH_PLUGIN, 321, {}); this._enable(true); }
  isCompatible(): boolean { return true; }
  getClassName(): string { return 'SkinThroughPlugin'; }
  /** One line for both languages: the engine's line is the same text in its GLSL and its WGSL shader, and so is what replaces it. */
  getCustomCode(type: string, shaderLanguage?: number): Record<string, string> | null {
    const read = shaderLanguage === undefined || shaderLanguage === 0 || shaderLanguage === 1;   // 0 GLSL, 1 WGSL: never a language it was not read in
    return read && type === 'fragment' ? { [`!${LINE}`]: 'finalDiffuse+=diffuseTransmissionBase*surfaceAlbedo;' } : null;
  }
}
RegisterClass('BABYLON.SkinThroughPlugin', SkinThroughPlugin);   // Material.clone builds plugins by name

/** Give one skin material its own colour for the light that comes through it. */
export function lightThroughSkin(mat: PBRMaterial): void {
  mat.subSurface.useAlbedoToTintTranslucency = true;
  if (!mat.pluginManager?.getPlugin(SKIN_THROUGH_PLUGIN)) new SkinThroughPlugin(mat);
}
