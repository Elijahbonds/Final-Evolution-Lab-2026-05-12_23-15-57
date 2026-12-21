// lane/rewards-a, bundle L8 — the friends ladder on a REAL Postgres (a throwaway cluster: scripts/probes/rewards-a/pg.sh), with
// the generated Prisma client, the real week-one payout (lib/social/challenge-referral.ts grantWeekOne, unchanged) and
// lib/rewards/friendsLadder.ts.
//
// What it proves (the brief's L8 proof, the database half; the link and tap halves are lib/rewards/shareRef.test.ts):
//   1. the existing referral pay is unchanged: week one pays 100 LC to the referrer and to the friend, once, ladder or not.
//   2. ladder grants are idempotent per friend: 3 finished friends → the 1 and 3 rungs; 8 concurrent settles and a re-run
//      grant nothing more; a friend who signed up but did not finish week one does not count.
//   3. a teen referrer: no ReferralConversion or ledger query is issued for them, nothing granted (rows planted anyway).
//   4. no new table: every table the ladder touches is one the schema already had (the query log is checked).
// Run (inside a gate-run.sh hold): scripts/probes/rewards-a/pg.sh <dir> 3951 scripts/probes/rewards-a/friends-ladder-pg.ts [out.json]
import { checker, NO_LOGIN, throwawayDb } from './_pg';
import { grantWeekOne, weekOneKey, type ReferralDb } from '@/lib/social/challenge-referral';
import { settleFriendsLadder } from '@/lib/rewards/friendsLadder';
import { FRIENDS_LADDER } from '@/lib/rewards/earnedLooks';
import { REWARDS_FRIENDS_LADDER } from '@/lib/rewards/switches';

const { db, queries } = throwawayDb(true);
const { check, done } = checker();
const YEAR = new Date().getFullYear();
const DAY = 86_400_000;
const NOW = Date.now();
const [L1, L3] = FRIENDS_LADDER.map((r) => r.look.itemId);

async function user(id: string, dobYear: number, createdAt = new Date(NOW - 30 * DAY)) {
  await db.user.create({ data: { id, email: `${id}@fel.test`, password: NO_LOGIN, dobYear, createdAt } });
  await db.playerProfile.create({ data: { userId: id, strength: 50, speed: 50, endurance: 50, agility: 50, power: 50, flexibility: 50, recovery: 50, mental: 50 } });
  await db.wallet.create({ data: { playerId: id, lc: 0n } });
}

/** A friend referred by `referrerId` who signed up 10 days ago and played on `days` days of their first week. */
async function friend(id: string, referrerId: string, codeId: string, days: number) {
  const createdAt = new Date(NOW - 10 * DAY);
  await user(id, 1995, createdAt);
  await db.referralConversion.create({ data: { codeId, referrerId, referredUserId: id } });
  for (let d = 0; d < days; d++) await db.gameSession.create({ data: { userId: id, mode: 'probe', score: 1, createdAt: new Date(createdAt.getTime() + d * DAY + 3_600_000) } });
}

const lc = async (id: string) => Number((await db.wallet.findUnique({ where: { playerId: id } }))?.lc ?? 0);
const looks = async (id: string) => (await db.ownedWearable.findMany({ where: { userId: id }, orderBy: { itemId: 'asc' } })).map((w) => w.itemId);

async function main() {
  check('switch under test is ON (rewards.friendsLadder)', 1, REWARDS_FRIENDS_LADDER);
  await user('ra-ref', 1985);
  await user('ra-teen', YEAR - 15);
  const code = await db.referralCode.create({ data: { userId: 'ra-ref', code: 'RAREF22' } });
  const teenCode = await db.referralCode.create({ data: { userId: 'ra-teen', code: 'RATEEN2' } });
  for (const f of ['ra-f1', 'ra-f2', 'ra-f3']) await friend(f, 'ra-ref', code.id, 3);
  await friend('ra-f4', 'ra-ref', code.id, 1);   // signed up, played one day: did not finish week one
  for (const f of ['ra-t1', 'ra-t2']) await friend(f, 'ra-teen', teenCode.id, 3);

  // 1. week one pays exactly as before
  const paid = [];
  for (const f of ['ra-f1', 'ra-f2', 'ra-f3', 'ra-f4']) paid.push((await grantWeekOne(db as unknown as ReferralDb, f)).status);
  check('week one: three friends paid, the one-day friend missed', ['granted', 'granted', 'granted', 'missed'], paid);
  check('week one: 100 LC to the referrer per friend (300), 100 to each friend', [300, 100, 100, 100, 0], [await lc('ra-ref'), await lc('ra-f1'), await lc('ra-f2'), await lc('ra-f3'), await lc('ra-f4')]);
  check('week one for a teen referrer pays nobody (unchanged rule)', ['no_referral', 'no_referral'], [(await grantWeekOne(db as unknown as ReferralDb, 'ra-t1')).status, (await grantWeekOne(db as unknown as ReferralDb, 'ra-t2')).status]);
  // plant the teen's week-one rows anyway, so a ladder that read them would find something
  const teenWallet = await db.wallet.findUnique({ where: { playerId: 'ra-teen' } });
  for (const f of ['ra-t1', 'ra-t2']) await db.walletLedgerEntry.create({ data: { walletId: teenWallet!.id, currency: 'lc', delta: 0n, balanceAfter: 0n, reasonCode: 'REFERRAL_WEEK_ONE', source: 'milestone', idempotencyKey: weekOneKey(f, 'referrer') } });

  // 2. the ladder, idempotent per friend
  const lcBefore = await lc('ra-ref');
  const first = await settleFriendsLadder(db, 'ra-ref');
  check('3 finished friends: the 1 and 3 rungs granted', { finished: 3, looks: [L1, L3], granted: 2 }, first);
  const again = await Promise.all(Array.from({ length: 8 }, () => settleFriendsLadder(db, 'ra-ref')));
  check('8 concurrent settles after: nothing more granted', 0, again.reduce((n, r) => n + r.granted, 0));
  check('the referrer owns exactly the two looks', [L1, L3].sort(), await looks('ra-ref'));
  check('the ladder moved no Lab Credits', lcBefore, await lc('ra-ref'));
  check('a second week-one check pays nothing more (already)', 'already', (await grantWeekOne(db as unknown as ReferralDb, 'ra-f1')).status);
  check('referrer balance still 300 after the ladder and the re-check', 300, await lc('ra-ref'));

  // 3. the teen's rows are never read
  const mark = queries.length;
  const teen = await settleFriendsLadder(db, 'ra-teen');
  const teenQ = queries.slice(mark);
  check('teen referrer: nothing granted', { finished: 0, looks: [], granted: 0 }, teen);
  check('teen referrer: no ReferralConversion query and no ledger query', [false, false], [teenQ.some((q) => q.includes('"ReferralConversion"')), teenQ.some((q) => q.includes('"WalletLedgerEntry"'))]);
  check('teen referrer: owns no look', [], await looks('ra-teen'));
  // control: the adult's settle does read ReferralConversion (the check above can see the query it says is absent)
  const mark2 = queries.length;
  await settleFriendsLadder(db, 'ra-ref');
  check('control: an adult settle queries ReferralConversion', true, queries.slice(mark2).some((q) => q.includes('"ReferralConversion"')));

  // 4. no new table
  const tables = new Set<string>();
  for (const q of queries) for (const m of q.matchAll(/"public"\."(\w+)"/g)) tables.add(m[1]);
  // a query names tables and, in casts, the schema's enum types (::"public"."WalletCurrency"): both come from prisma/schema.prisma
  const schemaNames = new Set((await db.$queryRawUnsafe<Array<{ name: string }>>(
    `SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' UNION SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype = 'e'`,
  )).map((r) => r.name));
  check('every table or type queried is the schema\'s own (no new table)', [], [...tables].filter((t) => !schemaNames.has(t)));
  check('the ladder settle itself queried only existing tables: ReferralConversion, WalletLedgerEntry, OwnedWearable, User',
    true, ['ReferralConversion', 'WalletLedgerEntry', 'OwnedWearable', 'User'].every((t) => schemaNames.has(t)));

  await db.$disconnect();
  process.exit(done(process.argv[2]) ? 1 : 0);
}

main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
