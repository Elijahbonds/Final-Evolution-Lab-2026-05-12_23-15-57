/**
 * lib/wallet/reward-rules.ts — PURE reward configuration + grant math.
 *
 * The server is the ONLY authority on how much a performance event is worth.
 * Rules live in the RewardRule DB table (editable at runtime, no deploy).
 * These defaults seed that table and act as an in-memory fallback so the
 * system is safe even before seeding.
 *
 * No THREE / DOM / React / network imports here — unit-testable in isolation.
 */

export type WalletCurrency = 'coins' | 'shards' | 'lc';   // lc = lab credits, folded into the wallet 2026-09-04
export type RewardFormula = 'flat' | 'scoreLinear';

export interface RewardRuleConfig {
  reasonCode: string;
  currency: WalletCurrency;
  formula: RewardFormula;
  baseAmount: number;
  scaleNum: number;
  minGrant: number;
  maxGrant: number;
  /** max earn EVENTS for this reason inside a rolling 60s window; 0 = uncapped */
  perMinuteCap: number;
  /** max currency of this type granted inside a rolling 24h window; 0 = uncapped */
  perDayCurrencyCap: number;
  active: boolean;
}

// ---------------------------------------------------------------------------
// Reason codes (v1) — §4 of the spec.
// ---------------------------------------------------------------------------
export const REASON = {
  // coins
  DUNK_ATTEMPT_SCORED: 'DUNK_ATTEMPT_SCORED',
  DUNK_ROUTINE_COMPLETED: 'DUNK_ROUTINE_COMPLETED',
  DAILY_FIRST_SESSION: 'DAILY_FIRST_SESSION',
  PURCHASE_COIN_PACK: 'PURCHASE_COIN_PACK',
  PURCHASE_SHARD_PACK: 'PURCHASE_SHARD_PACK', // M25 — real-money shard packs
  // shards
  DUNK_CONTEST_PLACED: 'DUNK_CONTEST_PLACED',
  DUNK_STREAK_MILESTONE: 'DUNK_STREAK_MILESTONE',
  DUNK_FIRST_CLEAR: 'DUNK_FIRST_CLEAR',
  // Phase 2 — cross-mode earn (board sports, football, soccer, snowboard, etc.)
  // A single completion/win pair covers EVERY mode via the shared game shell.
  MODE_SESSION_COMPLETED: 'MODE_SESSION_COMPLETED', // coins
  MODE_SESSION_WON: 'MODE_SESSION_WON',             // shards
  // Phase 2 — Scene It free-use (public-domain / expired-copyright characters).
  SCENEIT_FREEUSE_IDENTIFIED: 'SCENEIT_FREEUSE_IDENTIFIED', // shards
  // Phase 5 — referral loop (viral). Referrer earns shards when a lead they
  // referred converts to a registered athlete. Server-granted, never client.
  REFERRAL_BONUS: 'REFERRAL_BONUS', // shards
  // CHALLENGES-2 (owner, 2026-10-22: "both players get Lab Credits on a referral"): paid to BOTH the referrer and the
  // friend, once, when the friend finishes their first week (lib/social/challenge-referral.ts). Server-granted only,
  // never an event a client can name; keyed per referred account, so it pays once per friend, ever.
  REFERRAL_WEEK_ONE: 'REFERRAL_WEEK_ONE', // lc
  // LANG-PASS B14 (owner 2026-10-20, confirmed 2026-12-17 "take every recommendation"): the ?ref= sign-up referral pays the
  // referrer Lab Credits plus a cosmetic, not shards (lib/marketing/referral.ts REFERRAL_SIGNUP_PAYS_LC). Server-granted only:
  // NOT in EVENT_REASON, so no client can name it. REFERRAL_BONUS (shards) stays for the switch back and for old ledger rows.
  REFERRAL_SIGNUP_LC: 'REFERRAL_SIGNUP_LC', // lc
  // The movement course (lib/education/course.ts). Finishing a chapter of the Playbook is a milestone, which is
  // what shards are for -- earned, never purchasable.
  EDU_CHAPTER_COMPLETE: 'EDU_CHAPTER_COMPLETE', // shards
  // EDU-LINKS (2026-10-07): the course bonus for finishing the whole book (COURSE_BONUS_SHARDS), once per account
  // (lib/education/rewards.ts keys it playbook:course:<userId>). Server-granted only, never an event a client can name.
  EDU_COURSE_COMPLETE: 'EDU_COURSE_COMPLETE', // shards
  MOVEMENT_SCREEN_COMPLETED: 'MOVEMENT_SCREEN_COMPLETED', // shards — one graded screen
  // Phase 6 — async multiplayer settlement. Both players earn coins for
  // playing a resolved match; the winner earns shards. Server-granted only.
  MP_MATCH_PLAYED: 'MP_MATCH_PLAYED', // coins
  MP_MATCH_WON: 'MP_MATCH_WON',       // shards
  // Phase 11-14 (M28) — creative-card publish faucet + remix royalty (coins).
  CREATIVE_CARD_PUBLISH: 'CREATIVE_CARD_PUBLISH',             // coins
  CREATIVE_CARD_REMIX_ROYALTY: 'CREATIVE_CARD_REMIX_ROYALTY', // coins
  // spend / admin
  SPEND_CATALOG_ITEM: 'SPEND_CATALOG_ITEM',
  ADMIN_ADJUST: 'ADMIN_ADJUST',
  PURCHASE_REFUND: 'PURCHASE_REFUND',
  // Owner decision 2026-09-24: a purchase that took a balance and delivered nothing is paid back, in its own currency,
  // the next time the wallet is read (lib/wallet/dead-buys.ts). Not an earn: it never counts against a daily cap.
  DEAD_BUY_REFUND: 'DEAD_BUY_REFUND',
  // MUSIC-SUITE P6 (2026-09-25), owner decision #23: a Music Room kit the room handed out for free before the shards seam
  // was closed (4b766804, 2026-09-20) is granted to the account once, on a zero-delta row under this reason
  // (lib/wallet/kit-grandfather.ts). Not a purchase and not an earn: no balance moves, the dead-buy sweep never reads it
  // (dead-buys.ts DEAD_BUY_REASONS), and the owned-kits read counts it as backing the kit (dead-buys.ts backedEntitlements).
  KIT_GRANDFATHER_2026_09: 'KIT_GRANDFATHER_2026_09',
  // DAILY-DRILL (value round item 3, 2026-10-24): finishing the day's drill on the camera (lib/daily-drill/claim.ts), once
  // per player per America/Los_Angeles day (the wallet's daily day, dailyKey.ts ptDay). Server-granted only: it is NOT in
  // EVENT_REASON, so no client can name it to POST /v1/wallet/earn; the claim route checks the drill is today's first.
  DAILY_DRILL_COMPLETE: 'DAILY_DRILL_COMPLETE', // lc
} as const;

export type ReasonCode = (typeof REASON)[keyof typeof REASON];

// event_type (client-reported) -> reason_code (server-owned). The client names
// WHAT HAPPENED; it can never name a reward amount or a reason not listed here.
export const EVENT_REASON: Record<string, ReasonCode> = {
  dunk_attempt_scored: REASON.DUNK_ATTEMPT_SCORED,
  dunk_routine_completed: REASON.DUNK_ROUTINE_COMPLETED,
  daily_first_session: REASON.DAILY_FIRST_SESSION,
  dunk_contest_placed: REASON.DUNK_CONTEST_PLACED,
  dunk_streak_milestone: REASON.DUNK_STREAK_MILESTONE,
  dunk_first_clear: REASON.DUNK_FIRST_CLEAR,
  // Phase 2 cross-mode (fired once per session from the shared game shell).
  mode_session_completed: REASON.MODE_SESSION_COMPLETED,
  mode_session_won: REASON.MODE_SESSION_WON,
  // Phase 2 Scene It free-use identification.
  sceneit_freeuse_identified: REASON.SCENEIT_FREEUSE_IDENTIFIED,
};

// DAILY-KEY-HOTFIX (2026-09-28): the event types paid at most once per player per America/Los_Angeles calendar day.
// earn() keys them itself (lib/wallet/dailyKey.ts dailyKey) and ignores the client's idempotency_key: the client built
// that key, and any new string paid the daily reward again (eye a1a1c5f9 5b; production at 3a0f4edf).
// DERIVED from EVENT_REASON, not listed: an event type named daily_* or paying a DAILY_* reason is one, so a daily
// added to EVENT_REASON later is keyed per day without anyone remembering this set.
export const DAILY_EVENT_TYPES: ReadonlySet<string> = new Set(
  Object.entries(EVENT_REASON)
    .filter(([eventType, reasonCode]) => eventType.startsWith('daily_') || reasonCode.startsWith('DAILY_'))
    .map(([eventType]) => eventType),
);

// Reasons whose currency is shards — asserted at multiple layers so a purchase
// path can NEVER mint shards (permanent design constraint, §1).
export const SHARD_REASONS: ReadonlySet<string> = new Set([
  REASON.DUNK_CONTEST_PLACED,
  REASON.DUNK_STREAK_MILESTONE,
  REASON.DUNK_FIRST_CLEAR,
  REASON.MODE_SESSION_WON,
  REASON.SCENEIT_FREEUSE_IDENTIFIED,
  REASON.REFERRAL_BONUS,
  REASON.MP_MATCH_WON,
  REASON.EDU_CHAPTER_COMPLETE,
  REASON.EDU_COURSE_COMPLETE,
]);

// ---------------------------------------------------------------------------
// Default rules (seed + fallback). All feel numbers // TUNE(elijah).
// ---------------------------------------------------------------------------
export const DEFAULT_REWARD_RULES: Record<string, RewardRuleConfig> = {
  [REASON.DUNK_ATTEMPT_SCORED]: {
    reasonCode: REASON.DUNK_ATTEMPT_SCORED, currency: 'coins', formula: 'scoreLinear',
    baseAmount: 5, scaleNum: 1.4, minGrant: 5, maxGrant: 150, // TUNE(elijah)
    perMinuteCap: 40, perDayCurrencyCap: 20000, active: true,
  },
  [REASON.DUNK_ROUTINE_COMPLETED]: {
    reasonCode: REASON.DUNK_ROUTINE_COMPLETED, currency: 'coins', formula: 'flat',
    baseAmount: 60, scaleNum: 0, minGrant: 60, maxGrant: 60, // TUNE(elijah)
    perMinuteCap: 6, perDayCurrencyCap: 0, active: true,
  },
  [REASON.DAILY_FIRST_SESSION]: {
    reasonCode: REASON.DAILY_FIRST_SESSION, currency: 'coins', formula: 'flat',
    baseAmount: 100, scaleNum: 0, minGrant: 100, maxGrant: 100, // TUNE(elijah)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  [REASON.DUNK_CONTEST_PLACED]: {
    reasonCode: REASON.DUNK_CONTEST_PLACED, currency: 'shards', formula: 'flat',
    baseAmount: 5, scaleNum: 0, minGrant: 1, maxGrant: 10, // TUNE(elijah)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  [REASON.DUNK_STREAK_MILESTONE]: {
    reasonCode: REASON.DUNK_STREAK_MILESTONE, currency: 'shards', formula: 'flat',
    baseAmount: 3, scaleNum: 0, minGrant: 1, maxGrant: 10, // TUNE(elijah)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  [REASON.DUNK_FIRST_CLEAR]: {
    reasonCode: REASON.DUNK_FIRST_CLEAR, currency: 'shards', formula: 'flat',
    baseAmount: 5, scaleNum: 0, minGrant: 1, maxGrant: 10, // TUNE(elijah)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  // Phase 2 — every mode grants a modest completion coin reward via the shell.
  // perMinuteCap:2 blocks scripted session farming (a real session takes time).
  [REASON.MODE_SESSION_COMPLETED]: {
    reasonCode: REASON.MODE_SESSION_COMPLETED, currency: 'coins', formula: 'scoreLinear',
    baseAmount: 40, scaleNum: 0.5, minGrant: 40, maxGrant: 400, // TUNE(elijah)
    perMinuteCap: 2, perDayCurrencyCap: 30000, active: true,
  },
  [REASON.MODE_SESSION_WON]: {
    reasonCode: REASON.MODE_SESSION_WON, currency: 'shards', formula: 'flat',
    baseAmount: 2, scaleNum: 0, minGrant: 1, maxGrant: 5, // TUNE(elijah)
    perMinuteCap: 2, perDayCurrencyCap: 0, active: true,
  },
  // Phase 2 — Scene It free-use: identifying a public-domain / expired-copyright
  // character rewards shards (never purchasable). Flat, lightly rate-limited.
  [REASON.SCENEIT_FREEUSE_IDENTIFIED]: {
    reasonCode: REASON.SCENEIT_FREEUSE_IDENTIFIED, currency: 'shards', formula: 'flat',
    baseAmount: 1, scaleNum: 0, minGrant: 1, maxGrant: 3, // TUNE(elijah)
    perMinuteCap: 10, perDayCurrencyCap: 0, active: true,
  },
  // Phase 5 — referral conversion reward (shards). Server-granted, idempotent
  // per referred user, so it can never be farmed by replay.
  [REASON.REFERRAL_BONUS]: {
    reasonCode: REASON.REFERRAL_BONUS, currency: 'shards', formula: 'flat',
    baseAmount: 10, scaleNum: 0, minGrant: 1, maxGrant: 50, // TUNE(elijah)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  // CHALLENGES-2: the week-one referral Lab Credits, each player. (new) 100 LC — the owner's number to set. For scale: the
  // welcome grant is 500 LC, a hero-mode win pays 15. Editable live in the RewardRule table like every rule here.
  [REASON.REFERRAL_WEEK_ONE]: {
    reasonCode: REASON.REFERRAL_WEEK_ONE, currency: 'lc', formula: 'flat',
    baseAmount: 100, scaleNum: 0, minGrant: 100, maxGrant: 100, // TUNE(elijah) (new)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  // LANG-PASS B14: the sign-up referral's Lab Credits, referrer only (the friend's are the week-one rule's). (new) 50 LC:
  // assumption, the owner's number to set — half the week-one reward, five times a hero-mode win. Editable live in the
  // RewardRule table like every rule here; the daily limit (REFERRAL_SIGNUP_DAILY_MAX paid sign-ups a rolling day) is
  // lib/marketing/referral.ts's, because perDayCurrencyCap counts every LC earn of the day, not this reason's.
  [REASON.REFERRAL_SIGNUP_LC]: {
    reasonCode: REASON.REFERRAL_SIGNUP_LC, currency: 'lc', formula: 'flat',
    baseAmount: 50, scaleNum: 0, minGrant: 50, maxGrant: 50, // TUNE(elijah) (new)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  [REASON.EDU_CHAPTER_COMPLETE]: {
    reasonCode: REASON.EDU_CHAPTER_COMPLETE, currency: 'shards', formula: 'flat',
    // Matches CHAPTER_SHARDS in lib/education/course.ts, which a test keeps in step. The AMOUNT LIVES HERE, not
    // in the request -- a client saying it finished a chapter is a claim, and the server prices it.
    baseAmount: 15, scaleNum: 0, minGrant: 15, maxGrant: 15, // TUNE(elijah)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  // EDU-LINKS (2026-10-07), Mirror & coaching plan Phase 5: finishing the whole Playbook. Matches COURSE_BONUS_SHARDS in
  // lib/education/course.ts (course.test.ts keeps them in step). ITS CAP: maxGrant is one bonus, and the idempotency key
  // names only the account (playbook:course:<userId>), so it pays once per account, ever. grantServerReward does not
  // read the per-minute or per-day caps (only earn() does), so they stay 0 rather than promise a limit nothing enforces;
  // a day cap here would also count the tenth chapter's own 15 shards paid in the same request and trim the bonus.
  [REASON.EDU_COURSE_COMPLETE]: {
    reasonCode: REASON.EDU_COURSE_COMPLETE, currency: 'shards', formula: 'flat',
    baseAmount: 50, scaleNum: 0, minGrant: 50, maxGrant: 50, // TUNE(elijah) — COURSE_BONUS_SHARDS, priced 2026-09-20
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  // THE MOVEMENT SCREEN (owner, 2026-09-19: shards for a completed scan, body scan first). Server-granted and
  // idempotent per screen, capped hard per day: the point is that an athlete screens themselves regularly, not that
  // they discover squatting at a phone is a shard faucet. A screen the camera could not grade pays nothing, because
  // the reward is for the measurement, not for standing near a camera — that gate lives at the call site, where the
  // confidence is known.
  [REASON.MOVEMENT_SCREEN_COMPLETED]: {
    reasonCode: REASON.MOVEMENT_SCREEN_COMPLETED, currency: 'shards', formula: 'flat',
    baseAmount: 5, scaleNum: 0, minGrant: 1, maxGrant: 10, // TUNE(elijah)
    perMinuteCap: 0, perDayCurrencyCap: 10, active: true,
  },
  // Phase 6 — async multiplayer settlement. Coins for playing a resolved
  // match, shards for winning. Idempotent per match (keyed by match id).
  [REASON.MP_MATCH_PLAYED]: {
    reasonCode: REASON.MP_MATCH_PLAYED, currency: 'coins', formula: 'flat',
    baseAmount: 50, scaleNum: 0, minGrant: 25, maxGrant: 200, // TUNE(elijah)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  [REASON.MP_MATCH_WON]: {
    reasonCode: REASON.MP_MATCH_WON, currency: 'shards', formula: 'flat',
    baseAmount: 5, scaleNum: 0, minGrant: 1, maxGrant: 25, // TUNE(elijah)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  // M28 creative-card faucets (coins). Flat amounts; server is sole authority.
  [REASON.CREATIVE_CARD_PUBLISH]: {
    reasonCode: REASON.CREATIVE_CARD_PUBLISH, currency: 'coins', formula: 'flat',
    baseAmount: 50, scaleNum: 0, minGrant: 50, maxGrant: 50, // TUNE(elijah)
    perMinuteCap: 12, perDayCurrencyCap: 0, active: true,
  },
  [REASON.CREATIVE_CARD_REMIX_ROYALTY]: {
    reasonCode: REASON.CREATIVE_CARD_REMIX_ROYALTY, currency: 'coins', formula: 'flat',
    baseAmount: 25, scaleNum: 0, minGrant: 25, maxGrant: 25, // TUNE(elijah)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
  // DAILY-DRILL: the day's drill done. (new) 10 LC — the owner's number to set. For scale: a streak day pays 5 LC × the day
  // (5..35, session-payout STREAK_LC_PER_DAY), a hero-mode win 15, the welcome grant 500. The streak day's own LC, when the
  // drill is what opens the day, rides on the same ledger row (claim.ts). Editable live in the RewardRule table. The caps
  // stay 0 because the claim's per-day key is the cap (daily_drill:<PT day>:<user>), as EDU_COURSE_COMPLETE's is.
  [REASON.DAILY_DRILL_COMPLETE]: {
    reasonCode: REASON.DAILY_DRILL_COMPLETE, currency: 'lc', formula: 'flat',
    baseAmount: 10, scaleNum: 0, minGrant: 10, maxGrant: 10, // TUNE(elijah) (new)
    perMinuteCap: 0, perDayCurrencyCap: 0, active: true,
  },
};

/** Pure grant computation. Never returns a negative value. */
export function computeGrant(rule: RewardRuleConfig, payload: Record<string, unknown>): number {
  let raw: number;
  if (rule.formula === 'scoreLinear') {
    const score = Number((payload?.score as number) ?? 0);
    raw = rule.baseAmount + rule.scaleNum * (Number.isFinite(score) ? score : 0);
  } else {
    raw = rule.baseAmount;
  }
  raw = Math.round(raw);
  if (rule.maxGrant > 0) raw = Math.min(raw, rule.maxGrant);
  raw = Math.max(raw, rule.minGrant);
  return Math.max(0, raw);
}
