/**
 * lib/rewards/trainGoal.ts — the "Train today" daily goal's pay (lane/rewards-b, bundle L3; rewards plan R7; owner 2026-12-17 rw1:
 * "training fills the same daily limits as play").
 *
 * WHEN. On 2 or 3 seeded UTC days a week one of the day's three goals is "Train today" (lib/goals/daily-goals.ts goalsFor). It is
 * completed by a training write (the daily drill, a coach session, a Mirror set: every caller of recordTrainingDay, through
 * lib/training-day/deps.ts afterTraining), never by a run.
 *
 * WHAT. Exactly what any goal pays: QUEST_SEASON_XP season XP, once. The day still holds three goals, so a day still pays at most
 * 3 × 100 = 300 season XP from goals. No Lab Credits, no coins, no shards, no account XP.
 *
 * ONCE A UTC DAY. The record is a zero-delta WalletLedgerEntry under `goal_train:<UTC day>:<user>` (unique: the training day's and the
 * drill's precedent, "the ledger row is the record"; no new table). The row and the season XP are written in one transaction, so the
 * loser of a race rolls back with its season XP. The season's tier rewards are booked after the commit (idempotent on their keys).
 *
 * Off with rewards.goalTrain at 0: nothing read, nothing written.
 */
import { GOAL_POOL, goalsFor, utcDayKey } from '@/lib/goals/daily-goals';
import { trainGoalKey } from '@/lib/goals/daily-goals-db';
import { QUEST_SEASON_XP } from '@/lib/season/season-pass-core';
import { goalTrainOn } from './switches';

export const TRAIN_GOAL_REASON = 'DAILY_GOAL_TRAIN';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export interface TrainGoalDeps {
  on?: () => boolean;
  wallet: (tx: Db, userId: string) => Promise<{ id: string; lc?: bigint | number | null } | null>;
  /** Season XP inside the transaction (lib/season/season-service addFlatSeasonXp with { db: tx }); null when no season is active. */
  seasonXp: (tx: Db, userId: string, xp: number) => Promise<{ events?: unknown[] } | null>;
  bookTierUps?: (userId: string, r: unknown) => Promise<void>;
}

export type TrainGoalResult =
  | { paid: true; day: string; seasonXp: number }
  | { paid: false; day: string; reason: 'off' | 'not_today' | 'already' | 'no_wallet' };

/** Pure: is "Train today" one of this UTC day's goals (with the switch on)? */
export const trainGoalToday = (day: string): boolean => goalsFor(day, GOAL_POOL, true).some((g) => g.kind === 'train');

export async function claimTrainGoal(db: Db, userId: string, now: Date, deps: TrainGoalDeps): Promise<TrainGoalResult> {
  const day = utcDayKey(now.getTime());
  if (!(deps.on ?? goalTrainOn)()) return { paid: false, day, reason: 'off' };
  if (!trainGoalToday(day)) return { paid: false, day, reason: 'not_today' };
  const key = trainGoalKey(userId, day);
  if (await db.walletLedgerEntry.findUnique({ where: { idempotencyKey: key }, select: { id: true } })) return { paid: false, day, reason: 'already' };
  let season: { events?: unknown[] } | null = null;
  let out: TrainGoalResult;
  try {
    out = await db.$transaction(async (tx: Db) => {
      const wallet = await deps.wallet(tx, userId);
      if (!wallet) return { paid: false, day, reason: 'no_wallet' } as const;
      // the row first: a second writer fails here on the unique key, before any season XP moves
      await tx.walletLedgerEntry.create({
        data: {
          walletId: wallet.id, currency: 'lc', delta: BigInt(0), balanceAfter: BigInt(Number(wallet.lc ?? 0)),
          reasonCode: TRAIN_GOAL_REASON, source: 'gameplay', idempotencyKey: key, metadata: { day, seasonXp: QUEST_SEASON_XP },
        },
      });
      season = await deps.seasonXp(tx, userId, QUEST_SEASON_XP);
      return { paid: true, day, seasonXp: season ? QUEST_SEASON_XP : 0 } as const;
    });
  } catch (e) {
    if ((e as { code?: string })?.code === 'P2002') return { paid: false, day, reason: 'already' };
    throw e;
  }
  if (out.paid && season && deps.bookTierUps) await deps.bookTierUps(userId, season).catch((e) => console.warn('[train-goal] TIER_UP_BOOK_FAILED', e));
  return out;
}
