// FIGHT TALLY (lane/fight-perf, owner 2026-12-17: "The Performance Grade applies to ALL modes, the fight modes included"). What a
// fighting mode counts for the Performance Grade only: the blows it landed and took, the blows it guarded and parried, and the
// specials, finishers and ultimates that connected. The combat bars never counted hits; the grade's combat recipes
// (lib/performance-grade/specs.ts, "combat") read these keys from the mode's live tally (lib/performance-grade/live.ts). Pure: no
// Babylon, no DOM. Nothing here is sent to the server or changes the fight: the counts sit beside the mode's own numbers.
//
// What counts (the same rule in every fighting mode):
//   landed     one of MY blows connected (the mode's 'hit' outcome, a super's blow included)
//   taken      one of the rival's blows connected on me (a horde agent's blow, in the horde)
//   blocked    the rival's blow met my guard
//   parried    I parried the rival's blow (a perfect parry, where the mode has one)
//   specials   my special, finisher or ultimate CONNECTED ("used well": a super thrown into the air is not counted)

export interface FightTally { landed: number; taken: number; blocked: number; parried: number; specials: number; t0: number }

export function fightTally(now: number): FightTally {
  return { landed: 0, taken: 0, blocked: 0, parried: 0, specials: 0, t0: now };
}

/** A fresh match: every count back to 0 and the clock restarted. */
export function resetFightTally(t: FightTally, now: number): void {
  t.landed = 0; t.taken = 0; t.blocked = 0; t.parried = 0; t.specials = 0; t.t0 = now;
}

/** The outcomes counted, as the duels resolve a blow (FightCore.resolveStrike's words). Any other word a mode uses (a whiff, a guard
 *  break, Mixed Combat's side-step) counts nothing. */
export type BlowOutcome = 'hit' | 'blocked' | 'parried' | 'guardBreak' | 'whiff' | 'stepped';

/**
 * Count one resolved blow. `mine`: I threw it. `superBlow`: it was a special, finisher or ultimate (the mode's own DRAGON / RISING
 * DRAGON FLASH / CHI BURST included). A guard break is neither a block nor a hit: the guard gave way, nothing connected yet.
 */
export function countBlow(t: FightTally, mine: boolean, outcome: BlowOutcome | (string & {}), superBlow = false): void {
  if (outcome === 'hit') {
    if (mine) { t.landed++; if (superBlow) t.specials++; } else t.taken++;
  } else if (!mine && outcome === 'blocked') t.blocked++;
  else if (!mine && outcome === 'parried') t.parried++;
}

/** The grade's keys (live.ts: a mode's grade-only keys start with `perf`), with the seconds since the match began. */
export function fightTallyStats(t: FightTally, now: number): { perfLanded: number; perfTaken: number; perfBlocked: number; perfParried: number; perfSpecials: number; perfSec: number } {
  return { perfLanded: t.landed, perfTaken: t.taken, perfBlocked: t.blocked, perfParried: t.parried, perfSpecials: t.specials, perfSec: Math.max(0, (now - t.t0) / 1000) };
}
