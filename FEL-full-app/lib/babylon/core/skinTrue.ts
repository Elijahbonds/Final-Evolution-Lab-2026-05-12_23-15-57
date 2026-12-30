// skinTrue — ui.skinTrue: the skin a player picks is the skin the body has (lane/skin-true, 2026-12-29; the owner: "every body welcome").
//
// The skin's photograph is tinted by tone / the photograph's own mean. That share was taken between two screen colours, used as an amount of light, and never went under
// 0.35: #6F4321 (lightness 33) came out at 50, #8D5524 (42) at 55, the deepest swatch #241509 (8) at 16, and the four lightest nearly alike (76, 75, 73, 70). Here the
// share is one of light, with room at both ends, so the mean of the skin is the swatch (the deepest four a little over it: skinOwn).
// The finished bodies wear the same colour. The new builder's `skin.tone 2` (playerIdentity.ts) did this for a look saved with it; this does it for every look.
// The Physics Arena and Karate Endless keep the skin of before. The Dunk Contest and the Dunk Duel follow, colour only (the owner, 2026-12-30).
import { Color3 } from '@babylonjs/core';
import { light, SKIN_TRUE, skinOwn, skinOwnFinished, skinOwnOf, skinTrueAsked } from '../../closet/skinColour';
import { looksLocked } from './cleanRiggingSwitch';

export { SKIN_TRUE, skinOwn, skinOwnFinished, skinOwnOf };
export const skinTrueOn = (scene: { metadata?: unknown }): boolean => skinTrueAsked() && !looksLocked(scene);
/** A body that wears a made look but is not a player: a Studio game's own characters among the onlookers, the story's trainer. The owner has not been asked about people other than the player, so they keep today's skin. */
const today = new WeakSet<object>();
export const keepTodaysSkin = (root: object): void => { today.add(root); };
export const keepsTodaysSkin = (root: object): boolean => today.has(root);
/** assumption: a photograph's own detail may be lit up to three times over (the palest swatch asks 2.7 of its blue) before it washes out. */
export const SKIN_TRUE_MOST = 3;
/** Pure: what the photograph is multiplied by, a channel at a time, for its mean to be the tone (its light; the mean is a screen colour). */
export const skinTrueShare = (own: number, mean: number): number => Math.min(SKIN_TRUE_MOST, Math.max(0, own) / light(Math.max(0.03, mean)));

/** The stage's floor of light (LightRig.liftBlackMaterials) glows with 6 percent of the number a photograph is multiplied by, whatever the photograph: 0.054 on #5A351A, 0.015
 *  on the lighter #6F4321, and with room at the top 0.17 of blue on the palest, which went to chalk. A true skin glows with 6 percent of itself. */
export const SKIN_GLOW = 0.06;
type Glowing = { emissiveColor?: Color3 | null; metadata?: unknown };
const own = new WeakMap<object, Color3>();
/** Remember a skin's own colour (a screen colour) and, if the floor has been over it already, set its glow to it. Null: today's match, forget it. */
export function markSkinTrue(mat: Glowing, tone: Color3 | null): void {
  if (!tone) { own.delete(mat); return; }
  const c = new Color3(...skinOwnOf(tone)); own.set(mat, c);
  const e = mat.emissiveColor; if (e && e.r + e.g + e.b > 0) e.copyFrom(c).scaleInPlace(SKIN_GLOW);
}
/** What the floor takes 6 percent of: a true skin's own colour; null = the material's tint, as before. */
export const skinTrueColour = (mat: object): Color3 | null => own.get(mat) ?? null;
