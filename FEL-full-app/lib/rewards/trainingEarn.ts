/**
 * lib/rewards/trainingEarn.ts — what a completed training session would earn in the game.
 *
 * Owner, 2026-12-26: "Yes, graded reps earn in-game progress" (honest grades only, no pay for unverified reps), then,
 * asked what it should pay and to whom: "XP per completed session, daily cap; teens by training day only".
 *
 * GROUNDWORK. WIRED TO NOTHING. No route, page or payout imports this file, and TRAINING_EARN_ON is 0, so even a
 * caller would get nothing. The plan and the numbers the owner must set are docs/PROPOSAL-TRAINING-EARNS.md. When it is
 * wired, the switch moves to lib/rewards/switches.ts as `rewards.trainingEarn` with its feel-panel row.
 *
 * WHAT "COMPLETED" MEANS, EXACTLY
 *   A session is the plan's GRADED SETS: the sets of a movement the camera can grade (squat, lunge, hip hinge,
 *   push-up today). Sets the camera cannot grade are not part of this rule: they neither help nor block.
 *     - A rep COUNTS when the camera's audit READ it in its view (RepWindow.read, lib/coach/formReview/reader.ts) and
 *       the camera saw the body clearly while it happened (`seen` at or over MIN_SEEN, the confidence floor's own
 *       line). A rep that was counted but not read, or seen under the line, or with no number, does not count.
 *       Only a set's first MAX_SET_REPS reps are looked at.
 *     - A set is DONE when its counted reps reach SET_DONE_SHARE of its planned reps, rounded up (8 of 10 at 0.8).
 *       The share is under 1 because the camera misses real reps; it is the owner's number.
 *     - The session is COMPLETED when it has at least one graded set and EVERY graded set is done.
 *   A rep's form never changes the answer: a rep with faults counts like a clean one. The score is "a sorting aid,
 *   not a measurement" (lib/coach/formReview/score.ts), and paying on it would pay people to argue with the camera.
 *
 * WHAT IT PAYS, AND TO WHOM
 *   - An ADULT: XP_PER_SESSION account XP and SEASON_XP_PER_SESSION season XP for a completed session, at most
 *     SESSIONS_PER_DAY times a day. A session that is not completed pays nothing: there is no part pay.
 *   - A TEEN: nothing from this rule, ever. A teen earns by the training day only, the rule that already exists
 *     (lib/training-day/server.ts: 20 XP once a day, no camera numbers kept). This file does not touch it.
 *   - UNKNOWN AGE: nothing.
 *
 * WHAT IT CAN NEVER DO
 *   - Pay anything but account XP and season XP: nothing that wins a game.
 *   - Take anything away. No streak, no multiplier for coming back, no decay, no loss. Yesterday is not an input.
 *   - Pay past the daily cap, whatever is claimed.
 *
 * EVERY NUMBER IS A PLACEHOLDER for the owner (assumption:, listed in the proposal).
 *
 * Pure: no DOM, no database, no clock.
 */

/** The switch. 0: nothing is earned. 1: the rule below applies. */
export const TRAINING_EARN_ON = 0;

/** assumption: account XP for one completed session. A training day already pays 20 once (lib/training-day/core.ts). */
export const XP_PER_SESSION = 50;
/** assumption: season-pass XP for one completed session. A daily goal pays 100. */
export const SEASON_XP_PER_SESSION = 50;
/** assumption: the most sessions that pay in one day. The daily cap. */
export const SESSIONS_PER_DAY = 1;
/** assumption: the share of a set's planned reps the camera must count for the set to be done. */
export const SET_DONE_SHARE = 0.8;
/** The most reps one set may hold: lib/coach/formReview/reader.ts MAX_SET_REPS (a test keeps the two equal). */
export const MAX_SET_REPS = 60;
/** How clearly the camera must have seen the body: lib/pose/confidenceFloor.ts CONFIDENCE_FLOOR (a test keeps them equal). */
export const MIN_SEEN = 0.5;

/** Who is training. */
export type EarnBand = 'adult' | 'teen' | 'unknown';

/** One rep, as the set reader closed it. */
export interface EarnRep {
  /** The audit could read this rep in its view. */
  read: boolean;
  /** How clearly the camera saw the body during the rep, 0 to 1. null: not known. */
  seen: number | null;
}

/** One graded set of the plan, with what the camera read. */
export interface EarnSet {
  /** Reps the plan asked for in this set. A whole number from 1 to MAX_SET_REPS. */
  planned: number;
  /** The reps the set reader closed, in order. */
  reps: readonly EarnRep[];
}

export interface EarnInput {
  /** The plan's graded sets. Sets the camera cannot grade are left out by the caller. */
  sets: readonly EarnSet[];
  band: EarnBand;
  /** Sessions this rule has already paid this person today. */
  paidToday: number;
  /** Defaults to TRAINING_EARN_ON. */
  on?: number;
  table?: Partial<EarnTable>;
}

export interface EarnTable { xpPerSession: number; seasonXpPerSession: number; sessionsPerDay: number; setDoneShare: number }

export const DEFAULT_EARN_TABLE: EarnTable = {
  xpPerSession: XP_PER_SESSION, seasonXpPerSession: SEASON_XP_PER_SESSION, sessionsPerDay: SESSIONS_PER_DAY, setDoneShare: SET_DONE_SHARE,
};

export type EarnWhy = 'paid' | 'off' | 'age' | 'teen_training_day' | 'no_graded_work' | 'not_completed' | 'daily_cap';

/** What a session earns. Two numbers that pay, and what explains them. Nothing else, on purpose. */
export interface EarnResult {
  xp: number;
  seasonXp: number;
  completed: boolean;
  setsDone: number;
  setsPlanned: number;
  why: EarnWhy;
}

const whole = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/** Does this rep count? Read, and seen clearly. */
export function repCounts(r: EarnRep | null | undefined): boolean {
  return !!r && r.read === true && typeof r.seen === 'number' && Number.isFinite(r.seen) && r.seen >= MIN_SEEN && r.seen <= 1;
}

/** Reps a set needs counted to be done: the share of the planned reps, rounded up. 0 means the set can never be done. */
export function repsNeeded(planned: unknown, share: number = SET_DONE_SHARE): number {
  if (typeof planned !== 'number' || !Number.isInteger(planned) || planned < 1 || planned > MAX_SET_REPS) return 0;
  if (typeof share !== 'number' || !Number.isFinite(share) || share <= 0 || share > 1) return 0;
  // The small subtraction keeps 0.8 x 10 at 8 rather than 9 (floating point).
  return Math.max(1, Math.ceil(planned * share - 1e-9));
}

/** Is this set done? See the header. */
export function setDone(s: EarnSet | null | undefined, share: number = SET_DONE_SHARE): boolean {
  if (!s || !Array.isArray(s.reps)) return false;
  const need = repsNeeded(s.planned, share);
  if (need === 0) return false;
  return s.reps.slice(0, MAX_SET_REPS).filter(repCounts).length >= need;
}

/** Is the session completed? At least one graded set, and every graded set done. */
export function sessionCompleted(sets: readonly EarnSet[] | null | undefined, share: number = SET_DONE_SHARE): { completed: boolean; setsDone: number; setsPlanned: number } {
  const list = Array.isArray(sets) ? sets : [];
  const setsDone = list.filter((s) => setDone(s, share)).length;
  return { completed: list.length > 0 && setsDone === list.length, setsDone, setsPlanned: list.length };
}

/** The whole rule. See the header. */
export function trainingEarn(i: EarnInput): EarnResult {
  const none = (why: EarnWhy, c = { completed: false, setsDone: 0, setsPlanned: 0 }): EarnResult => ({ xp: 0, seasonXp: 0, ...c, why });
  if (!((i.on ?? TRAINING_EARN_ON) >= 1)) return none('off');
  if (i.band === 'teen') return none('teen_training_day');
  if (i.band !== 'adult') return none('age');

  const t: EarnTable = { ...DEFAULT_EARN_TABLE, ...(i.table ?? {}) };
  const c = sessionCompleted(i.sets, t.setDoneShare);
  if (c.setsPlanned === 0) return none('no_graded_work', c);
  if (!c.completed) return none('not_completed', c);

  // A count of what was already paid that cannot be trusted reads as "the cap is reached".
  const paid = i.paidToday;
  if (typeof paid !== 'number' || !Number.isInteger(paid) || paid < 0 || paid >= whole(t.sessionsPerDay)) return none('daily_cap', c);

  const xp = whole(t.xpPerSession), seasonXp = whole(t.seasonXpPerSession);
  return { xp, seasonXp, ...c, why: 'paid' };
}
