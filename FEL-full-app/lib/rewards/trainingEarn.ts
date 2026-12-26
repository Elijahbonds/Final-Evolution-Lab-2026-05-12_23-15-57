/**
 * lib/rewards/trainingEarn.ts — what a set of camera-read reps would earn in the game (owner, 2026-12-26: "Yes, graded
 * reps earn in-game progress"; honest grades only, no pay for unverified reps).
 *
 * GROUNDWORK. WIRED TO NOTHING. No route, page or payout imports this file, and TRAINING_EARN_ON is 0, so even a
 * caller would get nothing. The plan, the options and the numbers the owner must set are docs/PROPOSAL-TRAINING-EARNS.md.
 * When it is wired, the switch moves to lib/rewards/switches.ts as `rewards.trainingEarn` with its feel-panel row, the
 * way every other reward switch is held.
 *
 * WHAT PAYS
 *   A rep pays only when ALL of these hold:
 *     - the camera's audit READ it in its view (RepWindow.read, lib/coach/formReview/reader.ts). A rep that was counted
 *       but not read is never paid, exactly as it is never scored and never called clean (./score.ts);
 *     - the camera saw the body clearly while it happened: `seen` at or over MIN_SEEN (the confidence floor's own
 *       line, lib/pose/confidenceFloor.ts CONFIDENCE_FLOOR). No number, or a low one, pays nothing;
 *     - it is inside the set's first MAX_SET_REPS reps (a capture that counts more is not a set).
 *   Every paid rep pays the same. A rep's form score does not change its pay by default (CLEAN_BONUS_XP is 0): the
 *   score is "a sorting aid, not a measurement", and paying for it would pay people to argue with the camera.
 *
 * WHAT IT CAN NEVER DO
 *   - Pay anything but account XP and season XP. The result has those two numbers and no other, so it cannot touch
 *     Lab Credits, shards, a ladder, a rating, a stat or a hoops upgrade point: nothing that wins a game.
 *   - Take anything away. There is no streak in it, no multiplier for coming back, no decay and no loss: a day off
 *     costs nothing. That holds for everyone, and it is the whole of the teen rule here.
 *   - Pay past the day's caps (reps and XP), whatever is claimed.
 *   - Pay an under-18 or an unknown age, until the owner says so (`teenPays`, false). Nothing read by the camera is
 *     saved for a teen today, so there is no honest record to pay from; the proposal explains the choice.
 *
 * EVERY NUMBER IS A PLACEHOLDER for the owner (assumption:, listed in the proposal).
 *
 * Pure: no DOM, no database, no clock.
 */

/** The switch. 0: nothing is earned. 1: the table below applies. */
export const TRAINING_EARN_ON = 0;

/** assumption: account XP for one paid rep. A training day already pays 20 XP once (lib/training-day/core.ts). */
export const XP_PER_REP = 1;
/** assumption: season-pass XP for one paid rep. */
export const SEASON_XP_PER_REP = 1;
/** assumption: extra account XP for a paid rep the audit read with no fault. 0: form does not change pay. */
export const CLEAN_BONUS_XP = 0;
/** assumption: the most reps that pay in one day. */
export const DAILY_REP_CAP = 100;
/** assumption: the most account XP training reps pay in one day (and the same again of season XP). */
export const DAILY_XP_CAP_TRAINING = 100;
/** The most reps one set may hold: lib/coach/formReview/reader.ts MAX_SET_REPS (a test keeps the two equal). */
export const MAX_SET_REPS = 60;
/** How clearly the camera must have seen the body: lib/pose/confidenceFloor.ts CONFIDENCE_FLOOR (a test keeps them equal). */
export const MIN_SEEN = 0.5;

/** Who is training. Unknown is treated as a teen everywhere. */
export type EarnBand = 'adult' | 'teen' | 'unknown';

/** One rep, as the set reader closed it. */
export interface EarnRep {
  /** The audit could read this rep in its view. */
  read: boolean;
  /** How clearly the camera saw the body during the rep, 0 to 1. null: not known. */
  seen: number | null;
  /** The audit's faults on the rep. Only its length is used, and only for the clean bonus. */
  faults?: readonly string[];
}

export interface EarnInput {
  reps: readonly EarnRep[];
  band: EarnBand;
  /** What training reps have already paid this person today. */
  today: { reps: number; xp: number; seasonXp: number };
  /** Defaults to TRAINING_EARN_ON. */
  on?: number;
  /** The owner's call, default false: do under-18s earn from camera reps at all? Unknown age never does. */
  teenPays?: boolean;
  table?: Partial<EarnTable>;
}

export interface EarnTable {
  xpPerRep: number; seasonXpPerRep: number; cleanBonusXp: number; dailyRepCap: number; dailyXpCap: number;
}

export const DEFAULT_EARN_TABLE: EarnTable = {
  xpPerRep: XP_PER_REP, seasonXpPerRep: SEASON_XP_PER_REP, cleanBonusXp: CLEAN_BONUS_XP,
  dailyRepCap: DAILY_REP_CAP, dailyXpCap: DAILY_XP_CAP_TRAINING,
};

export type EarnWhy = 'paid' | 'off' | 'age' | 'nothing_read' | 'daily_cap';

/** What a set earns. Two numbers that pay, and the counts that explain them. Nothing else, on purpose. */
export interface EarnResult {
  xp: number;
  seasonXp: number;
  /** Reps that paid. */
  paidReps: number;
  /** Reps that did not pay because the camera did not read them or did not see clearly. */
  unreadReps: number;
  /** Reps that would have paid but for a cap (the set's or the day's). */
  cappedReps: number;
  why: EarnWhy;
}

const whole = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/** Does this rep count for pay? Read, and seen clearly. */
export function repPays(r: EarnRep | null | undefined): boolean {
  return !!r && r.read === true && typeof r.seen === 'number' && Number.isFinite(r.seen) && r.seen >= MIN_SEEN && r.seen <= 1;
}

/** The whole rule. See the header. */
export function trainingEarn(i: EarnInput): EarnResult {
  const reps = Array.isArray(i.reps) ? i.reps : [];
  const nothing = (why: EarnWhy, unreadReps = 0, cappedReps = 0): EarnResult => ({ xp: 0, seasonXp: 0, paidReps: 0, unreadReps, cappedReps, why });
  if (!((i.on ?? TRAINING_EARN_ON) >= 1)) return nothing('off');
  if (i.band !== 'adult' && !(i.band === 'teen' && i.teenPays === true)) return nothing('age');

  const t: EarnTable = { ...DEFAULT_EARN_TABLE, ...(i.table ?? {}) };
  const xpPerRep = whole(t.xpPerRep), seasonPerRep = whole(t.seasonXpPerRep), bonus = whole(t.cleanBonusXp);
  const repCap = whole(t.dailyRepCap), xpCap = whole(t.dailyXpCap);

  const inSet = reps.slice(0, MAX_SET_REPS);
  const good = inSet.filter(repPays);
  const unreadReps = inSet.length - good.length;
  const overSet = reps.length - inSet.length;
  if (good.length === 0) return nothing('nothing_read', unreadReps, overSet);

  // A count of what was already paid that cannot be trusted reads as "the cap is reached".
  const had = i.today ?? { reps: NaN, xp: NaN, seasonXp: NaN };
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;
  if (!ok(had.reps) || !ok(had.xp) || !ok(had.seasonXp)) return nothing('daily_cap', unreadReps, overSet + good.length);

  let xpLeft = Math.max(0, xpCap - had.xp);
  let seasonLeft = Math.max(0, xpCap - had.seasonXp);
  let repsLeft = Math.max(0, repCap - had.reps);
  let xp = 0, seasonXp = 0, paidReps = 0;
  for (const r of good) {
    if (repsLeft <= 0) break;
    const wantXp = xpPerRep + ((r.faults?.length ?? 1) === 0 ? bonus : 0);
    const giveXp = Math.min(wantXp, xpLeft);
    const giveSeason = Math.min(seasonPerRep, seasonLeft);
    if (giveXp <= 0 && giveSeason <= 0) break;
    xp += giveXp; seasonXp += giveSeason; xpLeft -= giveXp; seasonLeft -= giveSeason;
    paidReps += 1; repsLeft -= 1;
  }
  const cappedReps = overSet + (good.length - paidReps);
  if (paidReps === 0) return nothing('daily_cap', unreadReps, cappedReps);
  return { xp, seasonXp, paidReps, unreadReps, cappedReps, why: 'paid' };
}
