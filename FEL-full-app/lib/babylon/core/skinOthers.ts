// skinOthers — ui.skinOthers: the coach and the people you play against get the player's new skin (lane/skin-true, 2026-12-30; the owner: "Yes to both").
//
// They wear their own photographs, so there is no tone to match. What the player's skin lost, theirs loses here:
//   the light through it takes the skin's own colour, not one red for everyone (skinThrough.ts)
//   the stage's floor of light glowed with 6 percent of WHITE on them (their photograph is multiplied by white); here with 6 percent of the skin itself
// Who: the coach as the body you play, and everyone a mode spawns to play with or against you. NOT: a kit body (its own skin is applySkinMap's), the crowd and the onlookers, the people of the
// story (STORY_PLACES: the owner sees them first), the Physics Arena and Karate Endless. In the Dunk Contest and the Dunk Duel the opponents follow through this same switch; no file of theirs
// is touched. Two bodies of one file share one material: an onlooker who is the same person as an opponent on that court has his skin.
import { MaterialPluginBase, PBRMaterial, RegisterClass } from '@babylonjs/core';
import type { AbstractMesh, Material, Nullable } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { looksLocked } from './cleanRiggingSwitch';
import { KIT_BODY_MOBILE_URL, KIT_BODY_PHONE_KTX2_URL, KIT_BODY_URL } from './heroBody';
import { SKIN_GLOW } from './skinTrue';
import { lightThroughSkin } from './skinThrough';

export const SKIN_OTHERS = 1;   // the owner, 2026-12-30, "Yes to both"
/** Where the people are the story's, or live there. */
export const STORY_PLACES: readonly string[] = ['adventure', 'coast_zone', 'sanctuary', 'venice_hub'];
export const SKIN_GLOW_PLUGIN = 'FELSkinGlow';
/** The floor glows with what the photograph is multiplied by; take off what is more than the skin's own. A flash of a hit, or no floor at all, stays what it is. */
const CODE = `
        finalEmissive = max(finalEmissive - ${SKIN_GLOW.toFixed(3)} * vLightingIntensity.y * max(vAlbedoColor.rgb - surfaceAlbedo, vec3(0.0)), vec3(0.0));
`;
export class SkinGlowPlugin extends MaterialPluginBase {
  constructor(m: Material) { super(m, SKIN_GLOW_PLUGIN, 323, {}); this._enable(true); }
  isCompatible(): boolean { return true; }
  getClassName(): string { return 'SkinGlowPlugin'; }
  getCustomCode(type: string, language?: number): Nullable<Record<string, string>> { return type === 'fragment' && language !== 1 ? { CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: CODE } : null; }
}
RegisterClass('BABYLON.SkinGlowPlugin', SkinGlowPlugin);   // Material.clone builds plugins by name

const KIT = new Set([...Object.values(KIT_BODY_URL), ...Object.values(KIT_BODY_MOBILE_URL), ...Object.values(KIT_BODY_PHONE_KTX2_URL)].filter((u): u is string => !!u));
export interface Other { url: string; role: 'player' | 'opponent'; onlooker?: boolean }
export function skinOthersOn(scene: { metadata?: unknown }, who: Other): boolean {
  let v = SKIN_OTHERS; try { v = feel('ui.skinOthers', SKIN_OTHERS); } catch { /* the default */ }
  if (v < 0.5 || looksLocked(scene) || who.onlooker || KIT.has(who.url)) return false;
  return who.role === 'player' || !STORY_PLACES.includes(String((scene.metadata as { felModeId?: unknown } | null | undefined)?.felModeId ?? ''));
}
/** The two steps on one skin. Doing it twice changes nothing. */
export function otherSkin(mat: PBRMaterial): void { lightThroughSkin(mat); if (!mat.pluginManager?.getPlugin(SKIN_GLOW_PLUGIN)) new SkinGlowPlugin(mat); }
export function applySkinOthers(meshes: readonly AbstractMesh[], scene: { metadata?: unknown }, who: Other): number {
  if (!skinOthersOn(scene, who)) return 0; const seen = new Set<Material>();
  for (const m of meshes) if (m.material instanceof PBRMaterial && /^skin/i.test(m.material.name) && !seen.has(m.material)) { seen.add(m.material); otherSkin(m.material); }
  return seen.size;
}
