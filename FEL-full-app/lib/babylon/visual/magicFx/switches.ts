/**
 * THE MAGIC PASS'S SWITCHES (lane/magic-fx, 2026-12-28; owner: "Do a magic pass/ special effects pass"). Group "Magic · effects". 0 = as before.
 * The first five ship 1: the owner approved spells and strikes on 2026-12-28 (docs/OWNER-DECISIONS.md) and the four fight modes on 2026-12-29, and the clearer wind and dodge and the aura the same day ("Yes to the picks", item 8). They are read each frame, so a slider moves them live; nothing is built while they are 0.
 */
import { feel } from '@/lib/feel-panel/feel';
import { isLockedMode } from '../../scene/lookPolicy';

/** Spells and mind powers in the Adventure and the Battle Royale: the charge in the hand, the flight, the landing, the mark it leaves. */
export const FX_MAGIC_ONE = 1;
/** Strikes there: hits, blocks, parries, broken guards, dodges, knock-outs, the streak behind a fist or a foot, and what monsters throw. */
export const FX_HITS_ONE = 1;
/** The fighting modes' hits, slams, smoke and weapon streaks (combat/combatFx.ts, combat/weaponTrail.ts). */
export const FX_FIGHT_ONE = 1;
/** The three the films could hardly show (wind in flight, wind's ring, the dodge), with a dark edge. */
export const FX_CLEAR_ONE = 1;
/** The fight modes' aura as a meter one can read, drawn by the kit. */
export const FX_AURA_ONE = 1;
/** A strike's streak follows the fist or foot that lands it. On since 2026-12-29 (owner: "Switch on what's built"). */
export const FX_LIMB_ONE = 1;
/** Hot air over fire magic, computers only. Not seen by the owner yet. */
export const FX_HEAT_ONE = 0;
/** How much of it: 1 = as filmed. Fewer sparks and a softer glow below it. */
export const FX_AMOUNT = 1;

export const magicOneOn = (): boolean => feel('fx.magicOne', FX_MAGIC_ONE) >= 0.5;
export const hitsOneOn = (): boolean => feel('fx.hitsOne', FX_HITS_ONE) >= 0.5;
/** `modeId` is the scene's own (`metadata.felModeId`): a locked mode (Karate Endless, owner, 2026-12-29: scene/lookPolicy.ts) never has them, whatever the switch says. */
export const fightOneOn = (modeId?: string): boolean => !isLockedMode(modeId) && feel('fx.fightOne', FX_FIGHT_ONE) >= 0.5;
export const clearOneOn = (): boolean => feel('fx.clearOne', FX_CLEAR_ONE) >= 0.5;
/** Never in a locked mode, as above. */
export const auraOneOn = (modeId?: string): boolean => !isLockedMode(modeId) && feel('fx.auraOne', FX_AURA_ONE) >= 0.5;
/** Never in a locked mode, as above (the view that draws it is only in the Adventure and the Battle Royale as it is). */
export const limbOneOn = (modeId?: string | null): boolean => !isLockedMode(modeId) && feel('fx.limbOne', FX_LIMB_ONE) >= 0.5;
export const heatOneOn = (): boolean => feel('fx.heatOne', FX_HEAT_ONE) >= 0.5;
export const fxAmount = (): number => feel('fx.amount', FX_AMOUNT);
