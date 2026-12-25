// The shipped value of `art.heroOne`, alone in a file so the profile's first paint can read it without loading anything (the kept picture's
// key, lib/profile-v2/athletePoster.ts). What the values mean: playerBody.ts and docs/HERO-CLOSET.md.

/** 0 = today's player; 1 = the finished body as made, 1v1 only, whoever plays; 2 = the finished body in every place checked with it, wherever the
 *  player's whole look shows on it; 3 = the same, and also in the places still being checked.
 *  0 to 2 on 2026-12-25 (owner: "Let's swap the good models in instead too", "All new bodies everywhere, no more weak models"). 0 brings every old body back. */
export const HERO_ONE = 2;
/** One more each time the finished body's file or the way it is dressed changes: every kept picture of it is taken again. */
export const HERO_ONE_BUILD = 2;
