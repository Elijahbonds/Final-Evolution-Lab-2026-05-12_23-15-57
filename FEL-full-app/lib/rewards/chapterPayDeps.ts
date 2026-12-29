/**
 * lib/rewards/chapterPayDeps.ts — the real reads and writes behind lib/rewards/chapterPay.ts (lane/rewards-a, L7). Kept apart
 * so the pay module and its Postgres probe run over any database handed to them.
 */
import 'server-only';
import { getOrCreateProfile } from '@/lib/profile-service';
import { applyLc, getOrCreateWallet } from '@/lib/wallet/wallet-service';
import { lockPlayerForDailyCap, sumEarnedToday } from '@/lib/economy-caps-db';
import { utcDayStart } from '@/lib/economy-caps';
import { addFlatSeasonXp, bookSeasonTierUps } from '@/lib/season/season-service';
import { TRAINING_DAY_REASON } from '@/lib/training-day/server';
import { CHAPTER_PAY_REASON, ledgerXpSince, type ChapterPayDeps } from './chapterPay';

/* eslint-disable @typescript-eslint/no-explicit-any */
export function chapterPayDeps(): ChapterPayDeps {
  return {
    readProfile: (userId) => getOrCreateProfile(userId),
    wallet: (tx: any, userId: string) => getOrCreateWallet(tx, userId),
    // the day's XP the cap counts: the games' (GameSession), plus what training days and chapters paid today
    earnedXpToday: async (tx: any, userId: string, now: Date) =>
      (await sumEarnedToday(tx, userId, now)).xp + (await ledgerXpSince(tx, userId, utcDayStart(now), [TRAINING_DAY_REASON, CHAPTER_PAY_REASON])),
    lock: (tx: any, userId: string) => lockPlayerForDailyCap(tx, userId),
    applyLc: (tx: any, a) => applyLc(tx, a),
    seasonXp: (tx: any, userId: string, xp: number) => addFlatSeasonXp(userId, xp, { db: tx }),
    bookTierUps: (userId: string, r: any) => bookSeasonTierUps(userId, 'adventure', r),
  };
}
