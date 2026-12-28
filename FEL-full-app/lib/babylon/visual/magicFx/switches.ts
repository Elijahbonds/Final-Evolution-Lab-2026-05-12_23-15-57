/**
 * THE MAGIC PASS'S SWITCHES (lane/magic-fx, 2026-12-28; owner: "Do a magic pass/ special effects pass"). Group "Magic · effects". 0 = as before.
 * Spells and strikes ship 1: the owner approved them from the films (docs/OWNER-DECISIONS.md, 2026-12-28). The fight modes stay 0 until the owner has seen theirs. They are read each frame, so a slider moves them live; nothing is built while the three are 0.
 */
import { feel } from '@/lib/feel-panel/feel';

/** Spells and mind powers in the Adventure and the Battle Royale: the charge in the hand, the flight, the landing, the mark it leaves. */
export const FX_MAGIC_ONE = 1;
/** Strikes there: hits, blocks, parries, broken guards, dodges, knock-outs, the streak behind a fist or a foot, and what monsters throw. */
export const FX_HITS_ONE = 1;
/** The fighting modes' hits, slams, smoke and weapon streaks (combat/combatFx.ts, combat/weaponTrail.ts). */
export const FX_FIGHT_ONE = 0;
/** How much of it: 1 = as filmed. Fewer sparks and a softer glow below it. */
export const FX_AMOUNT = 1;

export const magicOneOn = (): boolean => feel('fx.magicOne', FX_MAGIC_ONE) >= 0.5;
export const hitsOneOn = (): boolean => feel('fx.hitsOne', FX_HITS_ONE) >= 0.5;
export const fightOneOn = (): boolean => feel('fx.fightOne', FX_FIGHT_ONE) >= 0.5;
export const fxAmount = (): number => feel('fx.amount', FX_AMOUNT);
