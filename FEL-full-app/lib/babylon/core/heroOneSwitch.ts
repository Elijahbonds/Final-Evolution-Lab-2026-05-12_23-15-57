// The shipped value of `art.heroOne`, alone in a file so the profile's first paint can read it without loading anything (the kept picture's
// key, lib/profile-v2/athletePoster.ts). What the values mean: playerBody.ts and docs/HERO-CLOSET.md.

/** 0 = today's player; 1 = the finished body as made, 1v1 only, whoever plays; 2 = the finished body in every place checked with it, wherever the
 *  player's whole look shows on it; 3 = the same, and also in the places still being checked. Waits for the owner. */
export const HERO_ONE = 0;
/** One more each time the finished body's file or the way it is dressed changes: every kept picture of it is taken again. */
export const HERO_ONE_BUILD = 4;
/** The shipped value of `art.ownerOne` (ownerOne.ts): 1 = the owner's account wears his finished body; 0 = the scan, as before. Waits for the owner. */
export const OWNER_ONE = 0;
