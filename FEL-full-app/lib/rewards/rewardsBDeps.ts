/**
 * lib/rewards/rewardsBDeps.ts — the real reads and writes behind lane/rewards-b's modules (L3 the "Train today" goal, L5 the
 * Training Kit and the Lab Credits closet, L6 lifts). Kept apart so each module and its Postgres probe run over any database handed
 * to them (the chapterPayDeps.ts precedent).
 */
import 'server-only';
import { getOrCreateWallet, applyLc } from '@/lib/wallet/wallet-service';
import { lockPlayerForDailyCap } from '@/lib/economy-caps-db';
import { getOrCreateProfile } from '@/lib/profile-service';
import { addFlatSeasonXp, bookSeasonTierUps } from '@/lib/season/season-service';
import { ptDay } from '@/lib/wallet/dailyKey';
import { readTrainingStamps, type ReadDeps } from '@/lib/training-day/server';
import { trainingDays, trainingWeeks, shiftWeek, weekStartOf } from '@/lib/training-day/core';
import * as groupsStore from '@/lib/groups/store';
import { STREAK_LOOKBACK_DAYS } from '@/lib/groups/activity';
import { addDays, dayStart, lastDays } from '@/lib/groups/week';
import { dailyDrillKey } from '@/lib/daily-drill/load';
import { claimTrainGoal, type TrainGoalDeps } from './trainGoal';
import { settleTrainingKit, nextKitRung, KIT_LOOKBACK_WEEKS } from './trainingKit';
import type { LcClosetDeps } from './lcCloset';
import { readOwnLifts, type Lifts, type SquadReader, type SquadFacts } from '@/lib/lift/lift';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function trainGoalDeps(): TrainGoalDeps {
  return {
    wallet: (tx: any, userId: string) => getOrCreateWallet(tx, userId),
    seasonXp: (tx: any, userId: string, xp: number) => addFlatSeasonXp(userId, xp, { db: tx }),
    bookTierUps: (userId: string, r: any) => bookSeasonTierUps(userId, 'training', r),
  };
}

export function lcClosetDeps(): LcClosetDeps {
  return {
    readProfile: (userId) => getOrCreateProfile(userId),
    lock: (tx: any, userId: string) => lockPlayerForDailyCap(tx, userId),
    // a spend: funds required (applyLc's conditional decrement), the key unique per look per account
    spendLc: (tx: any, a) => applyLc(tx, a),
  };
}

/** The window the kit and the ship read: the Monday KIT_LOOKBACK_WEEKS weeks back, Pacific midnight. */
export function longLookbackStart(now: Date): Date {
  return dayStart(shiftWeek(weekStartOf(ptDay(now)), -(KIT_LOOKBACK_WEEKS - 1)));
}

/** The player's Pacific training days over the long lookback (the training-day reader: a youth's Mirror and program rows unread). */
export function trainingDaysReader(db: any, now: Date, deps: ReadDeps = {}) {
  return async (userId: string): Promise<string[]> => {
    const { stamps } = await readTrainingStamps(db, userId, longLookbackStart(now), now, deps);
    return trainingDays(stamps).map((d) => d.day);
  };
}

/** What a training write settles after its tick (lib/training-day/server.ts afterTraining): the day's goal, then the kit. */
export function afterTraining(deps: ReadDeps = {}) {
  return async (db: any, userId: string, now: Date): Promise<void> => {
    await claimTrainGoal(db, userId, now, trainGoalDeps()).catch((e) => console.warn('[rewards-b] train goal not settled', e));
    await settleTrainingKit(db, userId, ptDay(now), { trainingDays: trainingDaysReader(db, now, deps) }).catch((e) => console.warn('[rewards-b] training kit not settled', e));
  };
}

/** The squads half of the Lifted board: the player's squads (not teams) and the drill's ledger keys, over the squad streak window. */
export function squadReader(db: any): SquadReader {
  return {
    squads: async (userId: string, now: Date): Promise<SquadFacts[] | null> => {
      const mine = await groupsStore.myGroups(db, userId, now.getTime());
      if (!mine) return null;
      const out: SquadFacts[] = [];
      for (const g of mine.filter((x) => x.kind === 'squad')) {
        const m = await groupsStore.members(db, g.id, now.getTime());
        if (m?.length) out.push({ createdAt: g.createdAt, members: m.map((r) => ({ userId: r.userId, joinedAt: r.joinedAt })) });
      }
      return out;
    },
    drillDays: async (ids: string[], days: string[]): Promise<Record<string, string[]>> => {
      const rows: Array<{ idempotencyKey: string }> = await db.walletLedgerEntry.findMany({
        where: { idempotencyKey: { in: ids.flatMap((id) => days.map((d) => dailyDrillKey(id, d))) } }, select: { idempotencyKey: true },
      });
      const out: Record<string, string[]> = {};
      for (const r of rows) { const [, day, u] = r.idempotencyKey.split(':'); if (u && day) (out[u] ??= []).push(day); }
      return out;
    },
    lastDays: (now: Date, n: number) => lastDays(now, n),
    dayEnd: (day: string) => dayStart(addDays(day, 1)).getTime(),
    lookbackDays: STREAK_LOOKBACK_DAYS,
  };
}

export interface LiftView {
  lifts: Lifts;
  /** Training weeks over the long lookback (the ship's engine; the kit's count). */
  trainingWeeks: number;
  kit: { weeks: number; next: { weeks: number; left: number } | null };
  /** The Pacific training days read (server only: the route settles the kit from them and never sends them). */
  days: string[];
}

/** GET /api/lift: the player's own lifts, training weeks and the kit's next rung. Counts only. */
export async function loadLiftView(db: any, userId: string, now: Date, deps: ReadDeps = {}): Promise<LiftView> {
  const [lifts, days] = await Promise.all([
    readOwnLifts(db, userId, now, { squads: squadReader(db) }),
    trainingDaysReader(db, now, deps)(userId),
  ]);
  const weeks = trainingWeeks(days, ptDay(now)).weeksDone;
  const next = nextKitRung(weeks);
  return { lifts, trainingWeeks: weeks, kit: { weeks, next: next ? { weeks: next.weeks, left: next.left } : null }, days };
}
