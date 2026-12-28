// The outfit pass's switches (2026-12-26), where the feel catalogue reads them (lib/feel-panel/knobs.ts). Each ships at the old
// behaviour unless its line says otherwise.
import { feel } from '@/lib/feel-panel/feel';

/** closet.outfits: 1 = the Closet's Wearables tab opens with whole outfits by style family; 0 = the per-slot item lists only, as before. */
export const CLOSET_OUTFITS = 0;
/** closet.wearEarned: 1 = a look you earned or bought with Lab Credits is listed with your items so you can put it on; 0 = store
 *  items only, as before (an earned look could be owned and never worn). SHIPS 1: it is the fix for a dead end, not a new look. */
export const CLOSET_WEAR_EARNED = 1;
/** closet.stageV2: 1 = the Closet's stage has a soft shadow under the feet and the fabric light (stageRig.ts STUDIO_LIGHT_V2); 0 = as before. */
export const CLOSET_STAGE_V2 = 0;
/** closet.outfitSwing: 1 = an outfit's swinging pieces (coat tails, a sash) are put on with it; 0 = left off. */
export const CLOSET_OUTFIT_SWING = 0;
/** closet.tailored: 1 = an outfit that has a tailored file (types.ts `art`) is drawn from it; 0 = its code-built stand-in, as before.
 *  SHIPS 1 (2026-12-26): only an outfit can ask for it, and outfits are behind closet.outfits (0) until the owner's look. */
export const CLOSET_TAILORED = 1;

const on = (read: () => number, def: number): boolean => { try { return read() >= 0.5; } catch { return def >= 0.5; } };
export const closetOutfitsOn = (): boolean => on(() => feel('closet.outfits', CLOSET_OUTFITS), CLOSET_OUTFITS);
export const closetWearEarnedOn = (): boolean => on(() => feel('closet.wearEarned', CLOSET_WEAR_EARNED), CLOSET_WEAR_EARNED);
export const closetStageV2On = (): boolean => on(() => feel('closet.stageV2', CLOSET_STAGE_V2), CLOSET_STAGE_V2);
export const closetOutfitSwingOn = (): boolean => on(() => feel('closet.outfitSwing', CLOSET_OUTFIT_SWING), CLOSET_OUTFIT_SWING);
export const closetTailoredOn = (): boolean => on(() => feel('closet.tailored', CLOSET_TAILORED), CLOSET_TAILORED);
