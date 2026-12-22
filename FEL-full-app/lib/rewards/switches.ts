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
