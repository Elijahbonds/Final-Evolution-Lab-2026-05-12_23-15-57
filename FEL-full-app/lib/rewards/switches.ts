/**
 * lib/rewards/switches.ts — the rewards lane's switches (lane/rewards-a, owner 2026-12-17: "Rewards, upgrades, fitness tie in",
 * and "yes to all 8 rewards calls as recommended"). The plan is the coordinator's rewards plan, Part 4 (R-items) and Part 5
 * (bundles L1, L4, L7, L8).
 *
 * One constant per switch, each registered as a `rewards.*` row in lib/feel-panel/knobs.ts (`def` = the constant). A switch ships 1
 * only when its proof passed (named beside it); otherwise 0, and the reason is beside it.
 *
 * THE SERVER READS THESE AS CONSTANTS. `feel()` returns the default on the server, in tests and on any page where the feel panel
 * is closed, so a device override can never move a payout: the readers below go through `feel()` only so the panel can show the
 * switch and a display behind it can be tried on the owner's phone. Every payout path decides on the server.
 *
 * Pure: no DOM, no database.
 */
import { feel } from '@/lib/feel-panel/feel';

const on = (v: number): boolean => v >= 1;

// ── L1 Training-day core (R1, R2, R3, R10) ───────────────────────────────────────────────────────────────────────────────────
/** R2: a finished coach session or a saved Mirror set counts the play streak day, as a FEL program session does (no Lab Credits).
 *  Proof: scripts/probes/rewards-a/training-day-pg.ts (8 concurrent calls, one streak day). */
export const REWARDS_TRAIN_STREAK = 1;
/** R3: a training day pays TRAINING_DAY_XP account XP once a Pacific day, inside the daily XP cap. Same proof. */
export const REWARDS_TRAIN_DAY_XP = 1;
/** R1 + R10: the Train tab's "Trained today" line and training weeks. The route and the line also need the server env
 *  TRAINING_DAYS_ENABLED (lib/flags.ts, off), which the owner holds. */
export const REWARDS_TRAIN_LINE = 1;

// ── L4 Honest counters (R9, R11, R14, R15) + rw3's daily cap on win Lab Credits ─────────────────────────────────────────────────
/** R9: the stored streak counter counts past 7; the streak's Lab Credits stay 5 × min(day, 7).
 *  Proof: lib/rewards/streakSim.test.ts (30-day sim, Lab Credits identical). */
export const REWARDS_STREAK_UNCAPPED = 1;
/** R11: the streak's day is the Pacific calendar day instead of a rolling 24 h. Built at 0: turning it on moves WHEN the streak's
 *  Lab Credits are paid, which is the owner's money call (plan Part 4, R11). */
export const REWARDS_STREAK_PT_DAY = 0;
/** R14: the profile shows PRQ in two parts, measured and from play (display only; PRQ maths unchanged). Built at 0: the split's
 *  wording and the place of manual and camera entries (counted as measured, an assumption) were not shown to the owner on a screen. */
export const REWARDS_PRQ_SPLIT = 0;
/** R15 / rw4: the end card shows the profile "+N shards" tile (1 = shown, as before; 0 = hidden). The owner said stop showing it.
 *  Proof: end card before/after screenshots (scratchpad evidence) and components/games/end-screen tests. */
export const REWARDS_END_CARD_PROFILE_SHARDS = 0;
/** rw3: Lab Credits from session WINS are capped at WIN_LC_DAILY_CAP a Pacific day. The streak's share is never capped.
 *  Proof: lib/rewards/winLcCap.test.ts. */
export const REWARDS_WIN_LC_CAP = 1;

// ── L7 Chapter pay pipe (R21, rw2's amounts) ─────────────────────────────────────────────────────────────────────────────────
/** R21: a finished Open Run chapter pays rw2's amounts once per account. The route also needs the server env
 *  ADVENTURE_CHAPTER_PAY_ENABLED (lib/flags.ts, off). Proof: scripts/probes/rewards-a/chapter-pay-pg.ts. */
export const REWARDS_CHAPTER_PAY = 1;

// ── L8 Share to earn (R31) ───────────────────────────────────────────────────────────────────────────────────────────────────
/** Every share sheet carries the sharer's ?ref= link, verified adults only. Proof: lib/rewards/shareRef.test.ts. */
export const REWARDS_SHARE_REF = 1;
/** The "Share FEL" button on the end card and the profile, and the end card's "Friends you brought: N". */
export const REWARDS_SHARE_BUTTON = 1;
/** The friends ladder: earned-only cosmetics at 1, 3, 5 and 10 friends who finish week one. Proof: lib/rewards/friendsLadder.test.ts
 *  and scripts/probes/rewards-a/friends-ladder-pg.ts. */
export const REWARDS_FRIENDS_LADDER = 1;

// ── the reads (one per switch; see the header) ───────────────────────────────────────────────────────────────────────────────
export const trainStreakOn = (): boolean => on(feel('rewards.trainStreak', REWARDS_TRAIN_STREAK));
export const trainDayXpOn = (): boolean => on(feel('rewards.trainDayXp', REWARDS_TRAIN_DAY_XP));
export const trainLineOn = (): boolean => on(feel('rewards.trainLine', REWARDS_TRAIN_LINE));
export const streakUncappedOn = (): boolean => on(feel('rewards.streakUncapped', REWARDS_STREAK_UNCAPPED));
export const streakPtDayOn = (): boolean => on(feel('rewards.streakPtDay', REWARDS_STREAK_PT_DAY));
export const prqSplitOn = (): boolean => on(feel('rewards.prqSplit', REWARDS_PRQ_SPLIT));
export const endCardProfileShardsOn = (): boolean => on(feel('rewards.endCardProfileShards', REWARDS_END_CARD_PROFILE_SHARDS));
export const winLcCapOn = (): boolean => on(feel('rewards.winLcCap', REWARDS_WIN_LC_CAP));
export const chapterPayOn = (): boolean => on(feel('rewards.chapterPay', REWARDS_CHAPTER_PAY));
export const shareRefOn = (): boolean => on(feel('rewards.shareRef', REWARDS_SHARE_REF));
export const shareButtonOn = (): boolean => on(feel('rewards.shareButton', REWARDS_SHARE_BUTTON));
export const friendsLadderOn = (): boolean => on(feel('rewards.friendsLadder', REWARDS_FRIENDS_LADDER));

/** R15 / rw4: the profile shards the end card shows for a run (`n` = the session's answer). The one rule the shell and the rig use. */
export const endCardShards = (n: number): number => (endCardProfileShardsOn() ? n : 0);

// ── lane/rewards-b (owner 2026-12-17, the same calls): bundles L3, L5 and L6 of the rewards plan ────────────────────────────────
// ── L3 Player upgrades and goals (R6, R7, R17) ──
/** R6: a training day pays HOOPS_TRAIN_DAY_POINTS hoops upgrade points INSIDE the 10 a UTC day (lib/creator/hoops/hoopsBuild.ts
 *  accrue). Proof: lib/creator/hoops/hoopsTrainDay.test.ts (games + training never pass 10 a day; 0 = the old fold, bit for bit)
 *  and scripts/probes/rewards-b/rewards-b-pg.ts (real Postgres). */
export const REWARDS_HOOPS_TRAIN_DAY = 1;
/** R7: on 2 or 3 seeded UTC days a week one of the three daily goals is "Train today" (in place of the third goal, so a play goal
 *  and a win goal stay). Paid once a UTC day, 100 season XP like any goal (lib/rewards/trainGoal.ts). Proof:
 *  lib/goals/daily-goals-train.test.ts (rotation) and the Postgres probe (paid once under 8 concurrent calls). */
export const REWARDS_GOAL_TRAIN = 1;
/** R17 / rw5: a body scan can only raise a Creator ceiling, never put it under the no-scan line (lib/creator/schema/ceilings.ts).
 *  Built at 0 as the brief says (rw5 is another lane's to turn on). Proof at 0: lib/creator/schema/ceilings-scan.test.ts (bit for
 *  bit the old caps). */
export const REWARDS_SCAN_ONLY_RAISES = 0;

// ── L5 Training Kit, badges, the card frame (R12, R13, R28) and rw3's Lab Credits closet ──
/** R12: earned-only looks at 1, 2, 4 and 8 training weeks (lib/rewards/trainingKit.ts). Never priced, never listed. Proof:
 *  lib/rewards/trainingKit.test.ts (idempotent per week key) and the Postgres probe (8 concurrent settles, one grant each). */
export const REWARDS_TRAINING_KIT = 1;
/** R13: a badge per mode for each mastery tier reached, on the profile (display only, no currency). Built at 0: a new profile
 *  line with [PLACEHOLDER] badge names that the owner has not seen on a screen. */
export const REWARDS_MASTERY_BADGES = 0;
/** R28: the Creator Card frame steps up with real progress (training weeks, measured gains, mastery). Built at 0: the plan holds
 *  it for the owner's answer on world spec #12 ("cards that evolve"). */
export const REWARDS_CARD_FRAME = 0;
/** rw3: a small closet of earned-only looks priced in Lab Credits (lib/rewards/lcCloset.ts, POST /api/v1/closet/lc). Never sold for
 *  coins or money. Proof: lib/rewards/lcCloset.test.ts (never listed for coins or money) and the Postgres probe (8 concurrent
 *  buys charge once; too few Lab Credits charges nothing). */
export const REWARDS_LC_CLOSET = 1;

// ── L6 Lift (R18, R25, rw6) ──
/** R18: the Lifted board, the player's OWN counts (friends who finished week one: verified adults only; squad days; clients'
 *  training weeks). Counts only. Proof: lib/lift/lift.test.ts and the Postgres probe (teen rows never queried). */
export const REWARDS_LIFT = 1;
/** rw6 / R19: a coach's Lifted count on their public card, opt-in. Built at 0: it needs the owner's privacy sentence ([OWNER COPY]
 *  slot in components/lift/coach-lifted-optin.tsx). */
export const REWARDS_LIFT_PUBLIC_COACH = 0;
/** R25: the ship's hull, engine and wings tiers written into the story save (flags ship.hull / ship.engine / ship.wings). Built at
 *  0: nothing reads them until the ship is built (R26, after Chapter 2), so on it would cost a request per story load for nothing seen. */
export const REWARDS_SHIP_SLOT = 0;

export const hoopsTrainDayOn = (): boolean => on(feel('rewards.hoopsTrainDay', REWARDS_HOOPS_TRAIN_DAY));
export const goalTrainOn = (): boolean => on(feel('rewards.goalTrain', REWARDS_GOAL_TRAIN));
export const scanOnlyRaisesOn = (): boolean => on(feel('rewards.scanOnlyRaises', REWARDS_SCAN_ONLY_RAISES));
export const trainingKitOn = (): boolean => on(feel('rewards.trainingKit', REWARDS_TRAINING_KIT));
export const masteryBadgesOn = (): boolean => on(feel('rewards.masteryBadges', REWARDS_MASTERY_BADGES));
export const cardFrameOn = (): boolean => on(feel('rewards.cardFrame', REWARDS_CARD_FRAME));
export const lcClosetOn = (): boolean => on(feel('rewards.lcCloset', REWARDS_LC_CLOSET));
export const liftOn = (): boolean => on(feel('rewards.lift', REWARDS_LIFT));
export const liftPublicCoachOn = (): boolean => on(feel('rewards.liftPublicCoach', REWARDS_LIFT_PUBLIC_COACH));
export const shipSlotOn = (): boolean => on(feel('rewards.shipSlot', REWARDS_SHIP_SLOT));

// ── lane/rewards-c (owner 2026-12-17, the same calls): bundle L2 of the rewards plan (R4, R5, R30) ──────────────────────────────
// Both need the server env TRAINING_DAYS_ENABLED too (GET /api/training-days answers 404 without it, and then nothing happens).
/** R4 + R30 (plan name sanctuary.trainDayOn): on a Sanctuary visit each training day not yet credited (today and the 2 days before)
 *  gives the partner 4 training XP and 1 bond INSIDE care's 7 XP and 2 bond a day, leaning by the kind trained, and a "trained with
 *  you" heart plays (lib/sanctuary/trainDay.ts). R30: a teen's phone-only FEL program sessions count on the phone (never sent).
 *  Proof: lib/sanctuary/trainDay.test.ts (the headless sim) and lib/rewards/trainDayClient.test.ts. */
export const REWARDS_TRAIN_DAY_PARTNER = 1;
/** R5 (plan name story.trainDayCharge): the first Open Run session on a training day starts with 1 special charged and 60 Adventure
 *  training XP, inside the Mirror's session caps (3 specials, 300 XP), once a Pacific day, story only
 *  (lib/babylon/adventure/stats/trainDay.ts). Proof: lib/babylon/adventure/stats/trainDay.test.ts. */
export const REWARDS_TRAIN_DAY_CHARGE = 1;

export const trainDayPartnerOn = (): boolean => on(feel('rewards.trainDayPartner', REWARDS_TRAIN_DAY_PARTNER));
export const trainDayChargeOn = (): boolean => on(feel('rewards.trainDayCharge', REWARDS_TRAIN_DAY_CHARGE));
