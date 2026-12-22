/**
 * lib/rewards/friendsLadder.ts — the friends ladder (lane/rewards-a, L8; rewards plan R31; owner 2026-12-17). An earned-only look
 * at 1, 3, 5 and 10 friends who FINISH THEIR FIRST WEEK (lib/rewards/earnedLooks.ts FRIENDS_LADDER), after the Neon Visor the
 * sign-up already gives. Nothing for a share tap, a click or a sign-up alone.
 *
 * NO NEW TABLE. A friend is a ReferralConversion row naming this player as the referrer; "finished week one" is that friend's
 * week-one referrer payout on the ledger (`referral-week1:<friendId>:referrer`, lib/social/challenge-referral.ts), which is
 * paid only between two verified adults and once per friend, ever. So a friend counts once, and the count can only grow.
 * A rung's look is an OwnedWearable row (userId + itemId unique): granting it again is a no-op, whoever calls and how often.
 *
 * KIDS. The sharer's age is read FIRST (isVerifiedAdultAccount: unknown is not an adult). For anyone else nothing more is
 * read — not their referral rows, not their ledger — and nothing is granted.
 *
 * Off with rewards.friendsLadder at 0: nothing read, nothing written. The existing referral pay (REFERRAL_SIGNUP_PAYS_LC,
 * week one's Lab Credits) is not touched by this module.
 */
import { weekOneKey, isVerifiedAdultAccount, type ReferralDb } from '@/lib/social/challenge-referral';
import { FRIENDS_LADDER } from './earnedLooks';
import { friendsLadderOn } from './switches';

/** The most friends read for the ladder (its top rung is 10; the margin is for friends who never finish). */
export const FRIENDS_LADDER_READ_CAP = 200;

/** Pure: the looks a count of finished friends has earned. */
export function ladderLooks(finished: number): string[] {
  return FRIENDS_LADDER.filter((r) => finished >= r.friends).map((r) => r.look.itemId);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

/** How many of this player's referred friends finished week one (each counted once). Adults only; callers check first. */
export async function friendsFinishedWeekOne(db: Db, referrerId: string): Promise<number> {
  const friends: Array<{ referredUserId: string }> = await db.referralConversion.findMany({
    where: { referrerId }, select: { referredUserId: true }, orderBy: { createdAt: 'asc' }, take: FRIENDS_LADDER_READ_CAP,
  });
  const ids = [...new Set(friends.map((f) => f.referredUserId).filter(Boolean))];
  if (!ids.length) return 0;
  return db.walletLedgerEntry.count({ where: { idempotencyKey: { in: ids.map((id) => weekOneKey(id, 'referrer')) }, wallet: { playerId: referrerId } } });
}

export interface LadderResult { finished: number; looks: string[]; granted: number }

/** Grant every rung this player has reached. Safe to call on every page view, concurrently. */
export async function settleFriendsLadder(db: Db, userId: string, opts: { on?: () => boolean; isAdult?: (db: Db, id: string) => Promise<boolean> } = {}): Promise<LadderResult> {
  const none: LadderResult = { finished: 0, looks: [], granted: 0 };
  if (!(opts.on ?? friendsLadderOn)()) return none;
  if (!(await (opts.isAdult ?? ((d: Db, id: string) => isVerifiedAdultAccount(d as ReferralDb, id)))(db, userId))) return none;
  const finished = await friendsFinishedWeekOne(db, userId);
  const looks = ladderLooks(finished);
  if (!looks.length) return { finished, looks, granted: 0 };
  const res = await db.ownedWearable.createMany({ data: looks.map((itemId) => ({ userId, itemId })), skipDuplicates: true });
  return { finished, looks, granted: Number(res?.count ?? 0) };
}
