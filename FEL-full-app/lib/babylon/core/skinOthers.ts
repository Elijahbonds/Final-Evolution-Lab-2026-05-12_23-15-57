// skinOthers — ui.skinOthers: the coach and the people you play against get the player's new skin (lane/skin-true, 2026-12-30; the owner: "Yes to both").
//
// They wear their own photographs, so there is no tone to match. What the player's skin lost, theirs loses here:
//   the light through it takes the skin's own colour, not one red for everyone (skinThrough.ts)
//   the stage's floor of light glowed with 6 percent of WHITE on them (their photograph is multiplied by white); here with 6 percent of the skin itself
//   a deep face gets the same soft light at night as a deep player's, by the same rule and strength (skinForm.ts, ui.skinForm), from how light their own photograph is (DEEP_SKINS)
// Who: the coach as the body you play, everyone a mode spawns to play with or against you, and the people of the story (a partner who is a person, the Sanctuary's person; the owner saw them
// first and said yes, 2026-12-30. The trainer and the shadow rival wear a made look: applySkinMap and heroOneDress do theirs). NOT: a kit body (its own skin is applySkinMap's), the crowd and the
// onlookers, a Studio game's own characters, the Physics Arena and Karate Endless. In the Dunk Contest and the Dunk Duel the opponents follow through this same switch; no file of theirs is
// touched. Two bodies of one file share one material: an onlooker who is the same person as an opponent on that court has his skin.
import { MaterialPluginBase, PBRMaterial, RegisterClass } from '@babylonjs/core';
import type { AbstractMesh, Material, Nullable } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { looksLocked } from './cleanRiggingSwitch';
import { isKitBodyUrl } from './heroBody';
import { applySkinFormAt } from './skinForm';
import { SKIN_GLOW } from './skinTrue';
import { lightThroughSkin } from './skinThrough';

export const SKIN_OTHERS = 1;   // the owner, 2026-12-30, "Yes to both"
export const SKIN_GLOW_PLUGIN = 'FELSkinGlow';
/** The floor glows with what the photograph is multiplied by; take off what is more than the skin's own. A flash of a hit, or no floor at all, stays what it is. */
const CODE = `
        finalEmissive = max(finalEmissive - ${SKIN_GLOW.toFixed(3)} * vLightingIntensity.y * max(vAlbedoColor.rgb - surfaceAlbedo, vec3(0.0)), vec3(0.0));
`;
export class SkinGlowPlugin extends MaterialPluginBase {
  constructor(m: Material) { super(m, SKIN_GLOW_PLUGIN, 323, { FEL_SKIN_GLOW: false }); this._enable(true); }
  prepareDefines(d: Record<string, unknown>): void { d.FEL_SKIN_GLOW = true; }
  isCompatible(): boolean { return true; }
  getClassName(): string { return 'SkinGlowPlugin'; }
  /** GLSL only: on WebGPU nothing is added, the glow is as it was. */
  getCustomCode(type: string, shaderLanguage?: number): Nullable<Record<string, string>> { if (shaderLanguage === 1) return null; return type === 'fragment' ? { CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: CODE } : null; }
}
RegisterClass('BABYLON.SkinGlowPlugin', SkinGlowPlugin);   // Material.clone builds plugins by name

/** The people whose own photograph is deep enough for that light: its mean, as an amount of light (measured from the files; the test measures them again). Everyone else on the roster is over
 *  0.24, twice where the rule ends. The coach is a middle tone (0.107): he gets a tenth of it. */
export const DEEP_SKINS: Readonly<Record<string, number>> = { ace: 0.058, dash: 0.065, echo: 0.06, grit: 0.052, lux: 0.058, nyx: 0.06, tusk: 0.065, umber: 0.06, coach: 0.107 };
export const deepSkinOf = (url: string): number | null => { const k = /\/rivals\/([a-z]+)\./.exec(url)?.[1] ?? (/\/fel-elijah-coach\./.test(url) ? 'coach' : ''); return Object.prototype.hasOwnProperty.call(DEEP_SKINS, k) ? DEEP_SKINS[k] : null; };

export interface Other { url: string; onlooker?: boolean }
export function skinOthersOn(scene: { metadata?: unknown }, who: Other): boolean {
  let v = SKIN_OTHERS; try { v = feel('ui.skinOthers', SKIN_OTHERS); } catch { /* the default */ }
  return v >= 0.5 && !looksLocked(scene) && !who.onlooker && !isKitBodyUrl(who.url);
}
/** The two steps on one skin. Doing it twice changes nothing. */
export function otherSkin(mat: PBRMaterial): void { lightThroughSkin(mat); if (!mat.pluginManager?.getPlugin(SKIN_GLOW_PLUGIN)) new SkinGlowPlugin(mat); }
export function applySkinOthers(meshes: readonly AbstractMesh[], scene: { metadata?: unknown }, who: Other): number {
  if (!skinOthersOn(scene, who)) return 0; const seen = new Set<Material>(), deep = deepSkinOf(who.url);
  for (const m of meshes) if (m.material instanceof PBRMaterial && /^skin/i.test(m.material.name) && !seen.has(m.material)) { seen.add(m.material); otherSkin(m.material); if (deep !== null) applySkinFormAt(m.material, deep, scene); }
  return seen.size;
}
