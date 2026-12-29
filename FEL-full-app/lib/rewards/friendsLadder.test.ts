// lane/rewards-a (L8, R31): the friends ladder. Grants are idempotent per friend and per rung, a teen's rows are never read,
// a share or a sign-up alone earns nothing, and at 0 nothing is read. The real-Postgres run is scripts/probes/rewards-a/
// friends-ladder-pg.ts.
import { describe, expect, it } from 'vitest';
import { FRIENDS_LADDER_READ_CAP, ladderLooks, settleFriendsLadder } from './friendsLadder';
import { FRIENDS_LADDER } from './earnedLooks';
import { weekOneKey } from '@/lib/social/challenge-referral';

const [L1, L3, L5, L10] = FRIENDS_LADDER.map((r) => r.look.itemId);

function fakeDb(o: { friends: string[]; finished: string[] }) {
  const reads: string[] = [];
  const owned = new Set<string>();
  const db = {
    reads, owned,
    referralConversion: {
      findMany: async (a: { where: { referrerId: string }; take: number }) => {
        reads.push(`referralConversion:${a.where.referrerId}:${a.take}`);
        return o.friends.map((referredUserId) => ({ referredUserId }));
      },
    },
    walletLedgerEntry: {
      count: async (a: { where: { idempotencyKey: { in: string[] } } }) => {
        reads.push('walletLedgerEntry');
        const keys = new Set(o.finished.map((f) => weekOneKey(f, 'referrer')));
        return a.where.idempotencyKey.in.filter((k) => keys.has(k)).length;
      },
    },
    ownedWearable: {
      createMany: async (a: { data: Array<{ userId: string; itemId: string }>; skipDuplicates: boolean }) => {
        let count = 0;
        for (const d of a.data) { const k = `${d.userId}:${d.itemId}`; if (!owned.has(k)) { owned.add(k); count++; } else if (!a.skipDuplicates) throw Object.assign(new Error('dup'), { code: 'P2002' }); }
        return { count };
      },
    },
  };
  return db;
}
const adult = async () => true;
const minor = async () => false;
const on = () => true;

describe('friends ladder', () => {
  it('rungs at 1, 3, 5 and 10 friends who finish week one', () => {
    expect(ladderLooks(0)).toEqual([]);
    expect(ladderLooks(1)).toEqual([L1]);
    expect(ladderLooks(4)).toEqual([L1, L3]);
    expect(ladderLooks(10)).toEqual([L1, L3, L5, L10]);
  });
  it('a sign-up alone earns nothing: only friends who finished week one count', async () => {
    const db = fakeDb({ friends: ['f1', 'f2', 'f3'], finished: [] });
    expect(await settleFriendsLadder(db, 'me', { on, isAdult: adult })).toEqual({ finished: 0, looks: [], granted: 0 });
    expect(db.owned.size).toBe(0);
  });
  it('3 finished: the 1 and 3 rungs, once — a second and a tenth call grant nothing more', async () => {
    const db = fakeDb({ friends: ['f1', 'f2', 'f3', 'f4'], finished: ['f1', 'f2', 'f3'] });
    const first = await settleFriendsLadder(db, 'me', { on, isAdult: adult });
    expect(first).toEqual({ finished: 3, looks: [L1, L3], granted: 2 });
    const again = await Promise.all(Array.from({ length: 9 }, () => settleFriendsLadder(db, 'me', { on, isAdult: adult })));
    expect(again.map((r) => r.granted)).toEqual(Array(9).fill(0));
    expect([...db.owned].sort()).toEqual([`me:${L1}`, `me:${L3}`].sort());
  });
  it('a friend counts once, however many referral rows name them', async () => {
    const db = fakeDb({ friends: ['f1', 'f1', 'f1'], finished: ['f1'] });
    expect((await settleFriendsLadder(db, 'me', { on, isAdult: adult })).finished).toBe(1);
  });
  it('a teen or unknown-age sharer: their referral rows and ledger are never read, nothing granted', async () => {
    const db = fakeDb({ friends: ['f1', 'f2', 'f3'], finished: ['f1', 'f2', 'f3'] });
    expect(await settleFriendsLadder(db, 'teen', { on, isAdult: minor })).toEqual({ finished: 0, looks: [], granted: 0 });
    expect(db.reads).toEqual([]);
    expect(db.owned.size).toBe(0);
  });
  it('rewards.friendsLadder at 0: nothing read, nothing written', async () => {
    const db = fakeDb({ friends: ['f1'], finished: ['f1'] });
    let asked = false;
    expect(await settleFriendsLadder(db, 'me', { on: () => false, isAdult: async () => { asked = true; return true; } })).toEqual({ finished: 0, looks: [], granted: 0 });
    expect([asked, db.reads, db.owned.size]).toEqual([false, [], 0]);
  });
  it('reads a bounded number of friends', async () => {
    const db = fakeDb({ friends: ['f1'], finished: ['f1'] });
    await settleFriendsLadder(db, 'me', { on, isAdult: adult });
    expect(db.reads[0]).toBe(`referralConversion:me:${FRIENDS_LADDER_READ_CAP}`);
  });
});

describe('the existing referral pay is unchanged by the ladder', async () => {
  const { REFERRAL_SIGNUP_PAYS_LC, REFERRAL_SIGNUP_LC_AMOUNT } = await import('@/lib/marketing/referral-core');
  const { DEFAULT_REWARD_RULES, REASON } = await import('@/lib/wallet/reward-rules');
  it('sign-up: Lab Credits plus the Neon Visor (REFERRAL_SIGNUP_PAYS_LC 1, 50 LC); week one: 100 LC each', () => {
    expect(REFERRAL_SIGNUP_PAYS_LC).toBe(1);
    expect(REFERRAL_SIGNUP_LC_AMOUNT).toBe(50);
    expect(DEFAULT_REWARD_RULES[REASON.REFERRAL_WEEK_ONE]).toMatchObject({ currency: 'lc', baseAmount: 100, minGrant: 100, maxGrant: 100, active: true });
  });
  it('the ladder grants looks only: its module never touches a wallet', async () => {
    const src = (await import('node:fs')).readFileSync(new URL('./friendsLadder.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/applyLc|wallet\.update|lc:\s*\{\s*increment/);
  });
});
