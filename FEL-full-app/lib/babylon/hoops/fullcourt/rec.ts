// EVOLUTION REC — the 5-on-5 place's name and what a game there is worth (five-on-five foundations, owner 2026-12-25). Pure, and a
// LEAF on purpose: it imports nothing but the court's team type, so nothing that pays out can be reached from a 5-on-5 result.
//
// The owner: the 5-on-5 place is called "Evolution Rec" (the indoor gym is its home). Its online games count for "XP only until the
// game server exists": XP and a win-loss record. No rank, no credits, no stakes — the page that runs the game is a player's own
// device until the server that runs it exists, and a result a device can make up must not move anything others compare or spend.
import type { Team } from './court';

/** The place's name, as a player reads it. */
export const EVOLUTION_REC = 'Evolution Rec';

/** What a finished Evolution Rec game gives. The two `true`s are the whole list. */
export const REC_REWARDS = Object.freeze({ xp: true, record: true, rank: false, credits: false, stakes: false } as const);
export type RecRewardKind = 'xp' | 'record';
/** The kinds a 5-on-5 result may carry, derived from REC_REWARDS. */
export const REC_REWARD_KINDS: readonly RecRewardKind[] = Object.freeze(
  (Object.keys(REC_REWARDS) as (keyof typeof REC_REWARDS)[]).filter((k) => REC_REWARDS[k]) as RecRewardKind[]);

/** A finished game, for one team: where it was, who won, and the only two things it is worth. No amount of XP is set here (the
 *  mode's slice takes the game's existing XP grant for a finished casual game); `xp` says only which grant: a win's or a loss's. */
export interface RecResult {
  place: typeof EVOLUTION_REC;
  won: boolean;
  score: { mine: number; theirs: number };
  xp: 'win' | 'loss';
  record: { wins: 0 | 1; losses: 0 | 1 };
}

/** What `team` takes from a finished game, or null when there is no winner (the game did not finish). A timed game cannot end level
 *  (overtime), so there is no draw. */
export function recResult(score: readonly [number, number], winner: Team | null, team: Team): RecResult | null {
  if (winner !== 0 && winner !== 1) return null;
  const won = winner === team;
  return {
    place: EVOLUTION_REC, won, score: { mine: score[team], theirs: score[1 - team] },
    xp: won ? 'win' : 'loss', record: { wins: won ? 1 : 0, losses: won ? 0 : 1 },
  };
}
