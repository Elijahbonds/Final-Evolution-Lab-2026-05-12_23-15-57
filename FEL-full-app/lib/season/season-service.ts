/**
 * lib/season/season-service.ts
 * ============================
 * M13 Step 2 — Season engine v1 (server-authoritative).
 *
 * The pure math lives in season-pass-core.ts (verified). This service is the
 * persistence + idempotency layer: it rehydrates the core from PassProgress,
 * applies session XP, writes the new snapshot, and books any tier-up rewards
 * ONCE via ledger-keyed PassGrant rows. Season XP can be earned from ANY mode
 * because it is driven off the shared /api/sessions pipeline.
 *
 * Rewards CONTENT is data (Season.rewards / the core reward table). The PRO
 * lane is unlocked by PassProgress.hasPro, which is only ever set through the
 * Stripe rails behind the SEASON_PASS_PURCHASE flag (see lib/flags.ts). This
 * service NEVER flips pricing or grants PRO for free.
 */

import { prisma } from '@/lib/db';
import type { Prisma } from '@/lib/generated/prisma';
import { recordServerEvent } from '@/lib/analytics-server';
import { postLc } from '@/lib/ledger';
import { settleRecoveryFor } from '@/lib/prq-recovery';
import { isArenaSession } from '@/lib/sessions/arenaScore';
import {
  SeasonPassCore,
  TIER_XP,
  type Lane,
  type PassState,
  type SeasonReward,
  type TierRewards,
  type TierUpEvent,
} from './season-pass-core';
import { getSeasonRewardTable } from './golden-hour';
import { dailyGoals, type DailyGoals, type GoalsDb } from '@/lib/goals/daily-goals-db';
import { DAILY_GOAL_COUNT } from '@/lib/goals/daily-goals';

export interface SeasonPublic {
  id: string;
  key: string;
  name: string;
  theme: string | null;
  tiers: number;
  startsAt: string;
  endsAt: string;
}

export interface AddSeasonXpResult {
  season: SeasonPublic;
  gained: number;
  tier: number;
  into: number;
  need: number;
  hasPro: boolean;
  events: TierUpEvent[];
  /** IMPROVE (2026-10-06): today's daily goals after this session, and the ones it completed (their season XP is in
   *  `gained`). */
  goals: DailyGoals;
}

/** The active season, if any (server-owned; one active at a time). */
/** The client the season writes go through: the app's, or (ECONOMY-SESSIONS-HARDEN) a session run's transaction. */
type SeasonDb = typeof prisma | Prisma.TransactionClient;

export async function getActiveSeason(db: SeasonDb = prisma) {
  return db.season.findFirst({ where: { active: true }, orderBy: { startsAt: 'desc' } });
}

function toPublic(s: NonNullable<Awaited<ReturnType<typeof getActiveSeason>>>): SeasonPublic {
  return {
    id: s.id,
    key: s.key,
    name: s.name,
    theme: s.theme ?? null,
    tiers: s.tiers,
    startsAt: s.startsAt.toISOString(),
    endsAt: s.endsAt.toISOString(),
  };
}

async function getOrCreateProgress(userId: string, seasonId: string, db: SeasonDb = prisma) {
  const existing = await db.passProgress.findUnique({
    where: { userId_seasonId: { userId, seasonId } },
  });
  if (existing) return existing;
  return db.passProgress.create({ data: { userId, seasonId, xp: 0, tier: 0, hasPro: false } });
}

function stateFrom(progress: { xp: number; tier: number; claimedFree: any; claimedPro: any }): Partial<PassState> {
  const free = Array.isArray(progress.claimedFree) ? (progress.claimedFree as number[]) : [];
  const pro = Array.isArray(progress.claimedPro) ? (progress.claimedPro as number[]) : [];
  return { xp: progress.xp, tier: progress.tier, claimed: { free, pro } };
}

/**
 * Was this the athlete's first session in this mode today? Season XP grants a
 * first-of-day bonus to reward variety without grinding one mode. Called AFTER
 * the GameSession row is written, so a count of exactly 1 means it was first.
 */
async function isFirstOfDayMode(userId: string, mode: string, db: SeasonDb = prisma): Promise<boolean> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const count = await db.gameSession.count({
    where: { userId, mode, createdAt: { gte: start } },
  });
  return count <= 1;
}

/**
 * Book ONE lane reward for one tier, atomically.
 *
 * The PassGrant row is the idempotency gate (unique dedupeKey). An `lc` reward
 * is not just logged — it is actually CREDITED here, moving PlayerProfile
 * .labCredits and the CreditLedger/double-entry in the same transaction as the
 * grant row, exactly like every other LC earn path. Because the grant row is
 * created FIRST inside the transaction, a redelivery throws P2002 and the whole
 * movement rolls back: the pass can never pay the same tier twice.
 *
 * Returns true when this call booked the grant, false when it was already
 * booked (the normal, harmless re-entry case).
 */
async function bookGrant(input: {
  userId: string;
  seasonId: string;
  seasonKey: string;
  tier: number;
  lane: Lane;
  reward: SeasonReward;
  dedupeKey: string;
}): Promise<boolean> {
  // MIRROR-COACH P9 fix (2026-09-30, code review): the LC credit below writes PlayerProfile, which moves its updatedAt —
  // the anchor PRQ recovery's half-life runs from (lib/prq-recovery.ts). Every other PlayerProfile writer settles first
  // (getOrCreateProfile); this one is also reached from the Stripe webhook and the season claim, which do not, so the
  // days since the last settle were skipped and recovery stayed HIGH (settled 80, a grant ten days later: the fall to
  // about 70.7 never happened). Settle first — outside the transaction, so a settle that cannot read can never abort the
  // grant (it never throws, and it writes only if the row has not moved since it read it).
  if (input.reward.kind === 'lc' && Number(input.reward.amt ?? 0) > 0) await settleRecoveryFor(prisma, input.userId);
  try {
    await prisma.$transaction(async (tx) => {
      await tx.passGrant.create({
        data: {
          userId: input.userId,
          seasonId: input.seasonId,
          tier: input.tier,
          lane: input.lane,
          reward: input.reward as any,
          dedupeKey: input.dedupeKey,
        },
      });

      // DELIVERY: a cosmetic reward becomes a wearable the athlete actually
      // owns. Without this the grant row is a receipt for nothing — the closet
      // equips out of OwnedWearable, so an unbridged cosmetic can never be worn.
      // upsert, not create: the grant row above is the idempotency gate, and
      // an item already owned (re-earned, or re-granted by a back-fill) must
      // not fail the transaction.
      if (input.reward.kind === 'cosmetic' && input.reward.id) {
        await tx.ownedWearable.upsert({
          where: { userId_itemId: { userId: input.userId, itemId: input.reward.id } },
          update: {},
          create: { userId: input.userId, itemId: input.reward.id },
        });
      }

      const amt = Number(input.reward.amt ?? 0);
      if (input.reward.kind === 'lc' && amt > 0) {
        // Authoritative balance + ledger stay in lockstep (see lib/arena.ts).
        const profile = await tx.playerProfile.update({
          where: { userId: input.userId },
          data: { labCredits: { increment: amt } },
          select: { labCredits: true },
        });
        await postLc(tx, {
          userId: input.userId,
          amount: amt,
          reason: `Season pass T${input.tier} (${input.lane})`,
          dedupeKey: `passgrant:${input.dedupeKey}`,
          balanceAfter: profile.labCredits,
          metadata: { seasonKey: input.seasonKey, tier: input.tier, lane: input.lane },
        });
      }
    });
    return true;
  } catch (err: any) {
    // P2002 on either unique key => already granted. Anything else is real.
    if (err?.code !== 'P2002') {
      console.warn(`[season] grant ${input.dedupeKey} failed:`, err?.message);
    }
    return false;
  }
}

/**
 * Re-assert ownership of cosmetics the athlete is entitled to.
 *
 * Entitlement is NOT the same thing as the grant log. The log is append-only
 * and single-write (its dedupeKey is what stops LC being paid twice), but
 * ownership is state that can legitimately be withdrawn and restored — a
 * refund takes the PRO items back, and re-purchasing must hand them over
 * again. Routing that through bookGrant would fail on the existing grant row
 * and silently deliver nothing, so entitlement gets its own idempotent path.
 */
async function ensureCosmeticsOwned(userId: string, itemIds: string[]): Promise<number> {
  let restored = 0;
  for (const itemId of itemIds) {
    const existing = await prisma.ownedWearable.findUnique({
      where: { userId_itemId: { userId, itemId } },
    });
    if (existing) continue;
    await prisma.ownedWearable.create({ data: { userId, itemId } });
    restored++;
  }
  return restored;
}

/** The cosmetic item ids on a set of rewards. */
function cosmeticIds(rewards: SeasonReward[]): string[] {
  return rewards.filter((r) => r.kind === 'cosmetic' && r.id).map((r) => r.id!);
}

/** Book every reward a tier-up produced, across both lanes. */
async function bookTierRewards(opts: {
  userId: string;
  seasonId: string;
  seasonKey: string;
  tier: number;
  rewards: TierRewards;
}): Promise<void> {
  const lanes: Array<[Lane, SeasonReward[]]> = [
    ['free', opts.rewards.free],
    ['pro', opts.rewards.pro],
  ];
  for (const [lane, rewards] of lanes) {
    for (let i = 0; i < rewards.length; i++) {
      await bookGrant({
        userId: opts.userId,
        seasonId: opts.seasonId,
        seasonKey: opts.seasonKey,
        tier: opts.tier,
        lane,
        reward: rewards[i],
        dedupeKey: `${opts.userId}:${opts.seasonId}:${opts.tier}:${lane}:${i}`,
      });
    }
  }
}

export interface AddSeasonXpInput {
  userId: string;
  mode: string;
  score: number;
  won: boolean;
  /** IMPROVE (2026-10-06): this session's GameSession row, already written in `db` — the daily goals it completes feed
   *  questsDone. Without it no goal is credited (the goals are still read for the card). */
  sessionId?: string | null;
}

/**
 * Apply season XP for a completed session. Idempotent tier rewards: each tier's
 * lane reward is booked once via a unique dedupeKey. Best-effort at the call
 * site — never let this break the core session write.
 */
export async function addSeasonXp(
  input: AddSeasonXpInput,
  // ECONOMY-SESSIONS-HARDEN (2026-09-28): a session run writes its season XP inside the run's transaction (`db`), filed
  // in the run's grant ledger, so a retried run cannot add it twice. Its tier rewards are booked after the commit
  // (`deferTierRewards`, then bookSeasonTierUps): they are idempotent on their own keys and open their own transaction.
  opts: { db?: SeasonDb; deferTierRewards?: boolean } = {},
): Promise<AddSeasonXpResult | null> {
  // lane/owner-calls (2026-12-01): an arena run never adds season XP, so it can never reach a tier-up that books Lab Credits (the
  // owner's "XP and progress only, no LC" for the arena). The route already skips this call for arena runs (arenaScore
  // seasonXpAllowed); this is the same rule at the source, fail closed, before anything is read or written.
  if (isArenaSession(input.mode)) return null;
  const db = opts.db ?? prisma;
  const season = await getActiveSeason(db);
  if (!season) return null;

  const progress = await getOrCreateProgress(input.userId, season.id, db);
  const firstOfDayMode = await isFirstOfDayMode(input.userId, input.mode, db);
  // IMPROVE (2026-10-06): the daily goals this session completed — derived from the day's rows, this one included, so a
  // goal is credited on exactly the run that takes it over its target, once (a retried run is refused by its ledger
  // before it gets here). At most DAILY_GOAL_COUNT, the most a day holds.
  const goals = await dailyGoals(db as unknown as GoalsDb, input.userId, new Date(), input.sessionId ?? null);
  const questsDone = Math.min(DAILY_GOAL_COUNT, goals.completedNow.length);

  const core = new SeasonPassCore({
    tiers: season.tiers,
    hasPro: progress.hasPro,
    state: stateFrom(progress),
    rewardTable: getSeasonRewardTable(season.key),
  });

  const gained = SeasonPassCore.sessionXp({
    score: input.score,
    won: input.won,
    firstOfDayMode,
    questsDone,
  });
  const res = core.addXp(gained);

  await db.passProgress.update({
    where: { userId_seasonId: { userId: input.userId, seasonId: season.id } },
    data: { xp: core.state.xp, tier: core.state.tier, updatedAt: new Date() },
  });

  const out: AddSeasonXpResult = {
    season: toPublic(season),
    gained,
    tier: res.tier,
    into: res.into,
    need: res.need,
    hasPro: progress.hasPro,
    events: res.events,
    goals,
  };
  if (!opts.deferTierRewards) await bookSeasonTierUps(input.userId, input.mode, out);
  return out;
}

/**
 * lane/rewards-a (owner 2026-12-17, rw2: a story chapter pays 300 season XP once): a FIXED amount of season XP, not one
 * worked out from a session's score. Same write as addSeasonXp (the core's addXp, one PassProgress update) and the same
 * idempotent tier-up booking, deferred so the caller books it after its own transaction commits. Paying it once is the
 * caller's job (lib/rewards/chapterPay.ts keys it on the chapter). Null when no season is active, or for a 0.
 */
export async function addFlatSeasonXp(
  userId: string,
  xp: number,
  opts: { db?: SeasonDb } = {},
): Promise<Pick<AddSeasonXpResult, 'season' | 'gained' | 'tier' | 'events'> | null> {
  const gained = Math.max(0, Math.floor(xp));
  if (gained === 0) return null;
  const db = opts.db ?? prisma;
  const season = await getActiveSeason(db);
  if (!season) return null;
  const progress = await getOrCreateProgress(userId, season.id, db);
  const core = new SeasonPassCore({ tiers: season.tiers, hasPro: progress.hasPro, state: stateFrom(progress), rewardTable: getSeasonRewardTable(season.key) });
  const res = core.addXp(gained);
  await db.passProgress.update({
    where: { userId_seasonId: { userId, seasonId: season.id } },
    data: { xp: core.state.xp, tier: core.state.tier, updatedAt: new Date() },
  });
  return { season: toPublic(season), gained, tier: res.tier, events: res.events };
}

/** Book every tier-up an addSeasonXp result carries (idempotent per tier and lane: PassGrant.dedupeKey). */
export async function bookSeasonTierUps(userId: string, mode: string, r: Pick<AddSeasonXpResult, 'season' | 'events'>): Promise<void> {
  // Book tier-up rewards idempotently (server owns all grants).
  for (const ev of r.events) {
    await bookTierRewards({
      userId,
      seasonId: r.season.id,
      seasonKey: r.season.key,
      tier: ev.tier,
      rewards: ev.rewards,
    });
    await recordServerEvent({
      name: 'season_tier_up',
      userId,
      props: { seasonKey: r.season.key, tier: ev.tier, mode },
    });
  }
}

/** Read the athlete's current pass state for the active season (HUB + API). */
export async function getPassState(userId: string) {
  const season = await getActiveSeason();
  if (!season) return null;
  const progress = await getOrCreateProgress(userId, season.id);
  const core = new SeasonPassCore({
    tiers: season.tiers,
    hasPro: progress.hasPro,
    state: stateFrom(progress),
    rewardTable: getSeasonRewardTable(season.key),
  });
  const grants = await prisma.passGrant.findMany({
    where: { userId, seasonId: season.id },
    orderBy: { tier: 'asc' },
  });
  // IMPROVE (2026-10-06): today's daily goals beside the track (a read for display: a failure shows no goals, never a 500)
  let goals: DailyGoals | null = null;
  try {
    goals = await dailyGoals(prisma as unknown as GoalsDb, userId);
  } catch (e) {
    console.warn('[season] daily goals read failed:', (e as Error)?.message ?? e);
  }
  return {
    season: toPublic(season),
    tier: core.state.tier,
    into: core.state.xp,
    // TIER_XP is the single source of truth for the curve — never re-derive it
    // here, or a tuning change silently desyncs the HUB bar from the engine.
    need: TIER_XP(core.state.tier),
    hasPro: progress.hasPro,
    grants: grants.map((g) => ({ tier: g.tier, lane: g.lane, reward: g.reward })),
    claimed: { free: core.state.claimed.free, pro: core.state.claimed.pro },
    claimable: { free: core.claimable('free'), pro: core.claimable('pro') },
    goals,
  };
}

// ---------------------------------------------------------------------------
// Collection (claim)
// ---------------------------------------------------------------------------

export interface ClaimedReward {
  tier: number;
  lane: Lane;
  rewards: SeasonReward[];
}

/**
 * Collect earned rewards. Grants are normally already booked at tier-up (and LC
 * already credited), so this is primarily the COLLECT beat the HUB badge points
 * at — but it also RE-BOOKS through the same dedupeKey path first, which
 * self-heals the one case that used to lose a reward for good: a tier-up whose
 * grant write failed on a transient DB error and was never retried. Because
 * claimable tiers are derived from tier state rather than from the grant log,
 * the athlete still sees what they earned, and collecting it books what is
 * missing. Re-booking an existing grant hits the unique dedupeKey and no-ops,
 * so no amount of calling this can pay the same tier twice.
 *
 * Pass a tier+lane to collect one, or nothing to collect everything earned.
 */
export async function claimSeasonRewards(
  userId: string,
  opts: { tier?: number; lane?: Lane } = {},
): Promise<{ claimed: ClaimedReward[]; claimable: { free: number[]; pro: number[] } } | null> {
  const season = await getActiveSeason();
  if (!season) return null;
  const progress = await getOrCreateProgress(userId, season.id);
  const core = new SeasonPassCore({
    tiers: season.tiers,
    hasPro: progress.hasPro,
    state: stateFrom(progress),
    rewardTable: getSeasonRewardTable(season.key),
  });

  const lanes: Lane[] = opts.lane ? [opts.lane] : ['free', 'pro'];
  const claimed: ClaimedReward[] = [];
  for (const lane of lanes) {
    // claimable() already filters to EARNED tiers that carry a reward in this
    // lane, so an explicit tier that is unearned, empty, or PRO-without-pro
    // simply is not in the list and collects nothing.
    const tiers = core.claimable(lane).filter((t) => opts.tier === undefined || t === opts.tier);
    for (const tier of tiers) {
      if (!core.markClaimed(tier, lane)) continue;
      const rewards = core.rewardsAt(tier)[lane];
      // Self-heal: no-ops when the tier-up already booked these (dedupeKey).
      for (let i = 0; i < rewards.length; i++) {
        await bookGrant({
          userId,
          seasonId: season.id,
          seasonKey: season.key,
          tier,
          lane,
          reward: rewards[i],
          dedupeKey: `${userId}:${season.id}:${tier}:${lane}:${i}`,
        });
      }
      // Entitlement too, not just the ledger row: collecting is the moment the
      // athlete expects to have the thing, so re-assert ownership of anything
      // an earlier failure left undelivered.
      await ensureCosmeticsOwned(userId, cosmeticIds(rewards));
      claimed.push({ tier, lane, rewards });
    }
  }

  if (claimed.length > 0) {
    await prisma.passProgress.update({
      where: { userId_seasonId: { userId, seasonId: season.id } },
      data: {
        claimedFree: core.state.claimed.free,
        claimedPro: core.state.claimed.pro,
        updatedAt: new Date(),
      },
    });
    await recordServerEvent({
      name: 'season_rewards_claimed',
      userId,
      props: { seasonKey: season.key, count: claimed.length, tiers: claimed.map((c) => c.tier) },
    });
  }

  return {
    claimed,
    claimable: { free: core.claimable('free'), pro: core.claimable('pro') },
  };
}

// ---------------------------------------------------------------------------
// PRO lane (paid, cosmetic-only)
// ---------------------------------------------------------------------------

/**
 * Unlock the PRO lane for a season. The ONLY caller is the Stripe webhook after
 * a verified `checkout.session.completed` — nothing in gameplay may call this,
 * and it never decides or reads a price.
 *
 * Back-fills retroactively: an athlete who buys at tier 20 immediately receives
 * the PRO rewards for tiers 1-20, booked through the same idempotent dedupeKey
 * path as a live tier-up, so a redelivered webhook grants nothing twice.
 */
export async function unlockProLane(input: {
  userId: string;
  seasonId?: string;
  stripeEventId?: string;
}): Promise<{ seasonKey: string; tier: number; backfilled: number; delivered: number } | null> {
  const season = input.seasonId
    ? await prisma.season.findUnique({ where: { id: input.seasonId } })
    : await getActiveSeason();
  if (!season) return null;

  const progress = await getOrCreateProgress(input.userId, season.id);
  if (!progress.hasPro) {
    await prisma.passProgress.update({
      where: { userId_seasonId: { userId: input.userId, seasonId: season.id } },
      data: { hasPro: true, updatedAt: new Date() },
    });
  }

  // hasPro: true so the core resolves the PRO lane for the back-fill.
  const core = new SeasonPassCore({
    tiers: season.tiers,
    hasPro: true,
    state: stateFrom(progress),
    rewardTable: getSeasonRewardTable(season.key),
  });

  let backfilled = 0;
  const entitled: string[] = [];
  for (let tier = 1; tier <= core.state.tier; tier++) {
    const rewards = core.rewardsAt(tier).pro;
    entitled.push(...cosmeticIds(rewards));
    for (let i = 0; i < rewards.length; i++) {
      const booked = await bookGrant({
        userId: input.userId,
        seasonId: season.id,
        seasonKey: season.key,
        tier,
        lane: 'pro',
        reward: rewards[i],
        dedupeKey: `${input.userId}:${season.id}:${tier}:pro:${i}`,
      });
      if (booked) backfilled++;
    }
  }

  // Buying entitles you to the items, whether or not the grant log already
  // carries them. This is what makes a re-purchase after a refund actually
  // hand the cosmetics back: bookGrant alone would hit the existing row and
  // deliver nothing.
  const restored = await ensureCosmeticsOwned(input.userId, entitled);

  await recordServerEvent({
    name: 'season_pro_unlocked',
    userId: input.userId,
    props: {
      seasonKey: season.key,
      tier: core.state.tier,
      backfilled,
      wearablesDelivered: restored,
      stripeEventId: input.stripeEventId ?? null,
    },
  });

  return { seasonKey: season.key, tier: core.state.tier, backfilled, delivered: restored };
}

/**
 * Reverse a PRO purchase (refund/chargeback). Closes the lane so no further PRO
 * rewards are booked, AND takes back the PRO cosmetics the purchase delivered.
 *
 * Taking the items back matters: unlocking back-fills every earned tier at
 * once, so without this a player could buy at tier 40, collect forty PRO
 * cosmetics including four legendaries, refund, and keep the entire product.
 * "Cosmetic-only" is not a reason to let that stand here — the cosmetics ARE
 * the product.
 *
 * The PassGrant rows stay: that log is the append-only audit trail of what was
 * granted and when. Entitlement lives in OwnedWearable, which is state, so that
 * is what is withdrawn. FREE-lane items are untouched — they were earned by
 * playing, not bought. Re-purchasing re-books through the same dedupeKeys and
 * restores ownership.
 */
export async function revokeProLane(input: {
  userId: string;
  seasonId?: string;
  stripeEventId?: string;
}): Promise<boolean> {
  const season = input.seasonId
    ? await prisma.season.findUnique({ where: { id: input.seasonId } })
    : await getActiveSeason();
  if (!season) return false;

  const existing = await prisma.passProgress.findUnique({
    where: { userId_seasonId: { userId: input.userId, seasonId: season.id } },
  });
  if (!existing?.hasPro) return false;

  await prisma.passProgress.update({
    where: { userId_seasonId: { userId: input.userId, seasonId: season.id } },
    data: { hasPro: false, updatedAt: new Date() },
  });

  // Withdraw exactly what the PRO lane delivered for THIS season: the cosmetic
  // ids on its pro-lane grants. An item the athlete also owns from the free
  // lane or the coin store keeps its own row, because ids never overlap across
  // those sources (asserted in the season suite).
  const proGrants = await prisma.passGrant.findMany({
    where: { userId: input.userId, seasonId: season.id, lane: 'pro' },
    select: { reward: true },
  });
  const itemIds = proGrants
    .map((g) => (g.reward as any)?.id)
    .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0);

  let removed = 0;
  if (itemIds.length > 0) {
    const res = await prisma.ownedWearable.deleteMany({
      where: { userId: input.userId, itemId: { in: itemIds } },
    });
    removed = res.count;
  }

  await recordServerEvent({
    name: 'season_pro_revoked',
    userId: input.userId,
    props: {
      seasonKey: season.key,
      stripeEventId: input.stripeEventId ?? null,
      wearablesWithdrawn: removed,
    },
  });
  return true;
}
