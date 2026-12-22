/**
 * lib/training-day/deps.ts — the real reads behind lib/training-day/server.ts (lane/rewards-a, L1). Kept apart so the server
 * module and its probe run over any database handed to them.
 */
import 'server-only';
import { getOrCreateProfile } from '@/lib/profile-service';
import { getOrCreateWallet } from '@/lib/wallet/wallet-service';
import { lockPlayerForDailyCap, sumEarnedToday } from '@/lib/economy-caps-db';
import { utcDayStart } from '@/lib/economy-caps';
import { readEnrollments, type RawDb } from '@/lib/signature/store';
import { TRAINING_DAY_REASON, type RecordDeps } from './server';
import { CHAPTER_PAY_REASON, ledgerXpSince } from '@/lib/rewards/chapterPay';
import { afterTraining } from '@/lib/rewards/rewardsBDeps';   // lane/rewards-b: the "Train today" goal and the Training Kit

/** A FEL program's done stamps since `since` (an adult's enrollment rows; null when the pending table is not there). */
export function programDoneFrom(db: unknown) {
  return async (userId: string, since: Date, now: Date): Promise<Date[] | null> => {
    const rows = await readEnrollments(db as RawDb, userId, now.getTime());
    if (!rows) return null;
    const out: Date[] = [];
    for (const e of rows) for (const at of Object.values(e.done ?? {})) {
      const d = new Date(at);
      if (Number.isFinite(d.getTime()) && d.getTime() >= since.getTime()) out.push(d);
    }
    return out;
  };
}

export function recordDeps(db: unknown): RecordDeps {
  return {
    readProfile: (userId) => getOrCreateProfile(userId),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    wallet: (tx: any, userId: string) => getOrCreateWallet(tx, userId),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    // the day's XP the cap counts: the games', plus what training days and story chapters paid today (lib/rewards/chapterPay.ts)
    earnedXpToday: async (tx: any, userId: string, now: Date) => (await sumEarnedToday(tx, userId, now)).xp + (await ledgerXpSince(tx, userId, utcDayStart(now), [TRAINING_DAY_REASON, CHAPTER_PAY_REASON])),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    lock: (tx: any, userId: string) => lockPlayerForDailyCap(tx, userId),
    programDone: programDoneFrom(db),
    afterTraining: afterTraining({ programDone: programDoneFrom(db) }),
  };
}
