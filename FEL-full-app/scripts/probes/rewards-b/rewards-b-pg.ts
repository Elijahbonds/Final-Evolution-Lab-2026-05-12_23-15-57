// lane/rewards-b — bundles L3, L5 and L6 on a REAL Postgres (a throwaway cluster: scripts/probes/rewards-a/pg.sh, the same
// guard: a local fel_rewards_a_* database only), with the generated Prisma client and the real modules.
//
// What it proves (the brief's proofs, the database half; the pure halves are the vitest files named beside each switch):
//   L3  1. games + training never pass 10 hoops points a UTC day; a tick pays 3 inside it; 8 concurrent training writes file ONE
//          tick; 8 concurrent builder visits claim it once.
//       2. the "Train today" goal pays 100 season XP once under 8 concurrent calls, and the day's goals read it as done.
//   L5  3. the Training Kit: 8 concurrent settles grant each rung once (per week key); a teen's planted Mirror rows (an adult-only
//          source) never count.
//       4. the Lab Credits shelf: 8 concurrent buys charge ONCE; too few Lab Credits charges nothing; the house book matches.
//   L6  5. lifts: a teen's referral rows are never queried (query log, with an adult control that does query them); an adult's
//          friends who finished week one count; nothing pays.
//   6. no new table: every table or type queried is the schema's own.
// Run (inside a gate-run.sh hold): scripts/probes/rewards-a/pg.sh <dir> 3951 scripts/probes/rewards-b/rewards-b-pg.ts [out.json]
import { checker, NO_LOGIN, throwawayDb } from '../rewards-a/_pg';
import { recordTrainingDay } from '@/lib/training-day/server';
import { recordDeps } from '@/lib/training-day/deps';
import { loadHoops, type HoopsDb } from '@/lib/creator/hoops/hoopsBuild-server';
import { POINTS_DAY_CAP } from '@/lib/creator/hoops/hoopsBuild';
import { claimTrainGoal, TRAIN_GOAL_REASON } from '@/lib/rewards/trainGoal';
import { dailyGoals, type GoalsDb } from '@/lib/goals/daily-goals-db';
import { isTrainDay, utcDayKey } from '@/lib/goals/daily-goals';
import { settleTrainingKit } from '@/lib/rewards/trainingKit';
import { TRAINING_KIT } from '@/lib/rewards/earnedLooks';
import { buyLcLook, LC_CLOSET_REASON } from '@/lib/rewards/lcCloset';
import { lcClosetDeps, trainGoalDeps, trainingDaysReader } from '@/lib/rewards/rewardsBDeps';
import { readOwnLifts } from '@/lib/lift/lift';
import { weekOneKey } from '@/lib/social/challenge-referral';
import { REASON } from '@/lib/wallet/reward-rules';
import {
  REWARDS_GOAL_TRAIN, REWARDS_HOOPS_TRAIN_DAY, REWARDS_LC_CLOSET, REWARDS_LIFT, REWARDS_TRAINING_KIT,
} from '@/lib/rewards/switches';

const { db, queries } = throwawayDb(true);
const { check, done } = checker();
const YEAR = new Date().getFullYear();
const DAY = 86_400_000;
const NOW = new Date();

async function user(id: string, dobYear: number, lc = 0) {
  await db.user.create({ data: { id, email: `${id}@fel.test`, password: NO_LOGIN, dobYear, createdAt: new Date(NOW.getTime() - 400 * DAY) } });
  await db.playerProfile.create({ data: { userId: id, strength: 50, speed: 50, endurance: 50, agility: 50, power: 50, flexibility: 50, recovery: 50, mental: 50 } });
  await db.wallet.create({ data: { playerId: id, lc: BigInt(lc) } });
}
const lcOf = async (id: string) => Number((await db.wallet.findUnique({ where: { playerId: id } }))?.lc ?? 0);
const looks = async (id: string) => (await db.ownedWearable.findMany({ where: { userId: id }, orderBy: { itemId: 'asc' } })).map((w) => w.itemId);
const hoopsDb = db as unknown as HoopsDb;

/** A finished, paid, won hoops run `secAgo` seconds ago, 2 minutes long. */
async function hoopsRun(userId: string, secAgo: number, won = true) {
  const finishedAt = new Date(NOW.getTime() - secAgo * 1000);
  await db.sessionRun.create({ data: { userId, mode: 'hoops1v1', status: 'paid', payoutEligible: true, agentRun: false, expiresAt: new Date(NOW.getTime() + DAY), finishedAt, durationMs: 120_000, result: { status: 200, body: { won } } } });
}

/** A drill-done ledger row on a Pacific day (the training-day reader's drill source), at that day's 18:00 UTC. */
async function drillDay(userId: string, day: string) {
  const w = await db.wallet.findUnique({ where: { playerId: userId } });
  await db.walletLedgerEntry.create({ data: { walletId: w!.id, currency: 'lc', delta: 0n, balanceAfter: 0n, reasonCode: REASON.DAILY_DRILL_COMPLETE, source: 'gameplay', idempotencyKey: `daily_drill:${day}:${userId}`, createdAt: new Date(`${day}T18:00:00Z`) } });
}
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** Monday (as a date) `weeksAgo` weeks before this week. */
function mondayWeeksAgo(weeksAgo: number): number {
  const t = Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate());
  const dow = new Date(t).getUTCDay();
  return t - ((dow + 6) % 7) * DAY - weeksAgo * 7 * DAY;
}

async function main() {
  check('switches under test are ON as shipped (hoopsTrainDay, goalTrain, trainingKit, lcCloset, lift)', [1, 1, 1, 1, 1],
    [REWARDS_HOOPS_TRAIN_DAY, REWARDS_GOAL_TRAIN, REWARDS_TRAINING_KIT, REWARDS_LC_CLOSET, REWARDS_LIFT]);
  // the probe adds runs a few minutes back in the current UTC day; refuse to run in the first 10 minutes of one
  if (NOW.getTime() - Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate()) < 10 * 60_000) { console.error('too close to UTC midnight; run again in 10 minutes'); process.exit(3); }

  // ── L3 1. hoops points: games + training inside 10 a day ──────────────────────────────────────────────────────────
  await user('rb-cap', 1985);
  await user('rb-one', 1985);
  await user('rb-tick', 1985);
  for (const s of [300, 240, 180, 120]) await hoopsRun('rb-cap', s);    // 3 + 3 + 3 + 1 = 10
  await hoopsRun('rb-one', 300);                                          // 3
  const deps = recordDeps(db);
  for (const u of ['rb-cap', 'rb-one']) await recordTrainingDay(db, u, 'drill', new Date(), deps);
  const ticks8 = await Promise.all(Array.from({ length: 8 }, () => recordTrainingDay(db, 'rb-tick', 'drill', new Date(), deps)));
  check('8 concurrent training writes: one tick filed', 1, ticks8.filter((r) => r.ticked).length);
  check('one TRAINING_DAY row for rb-tick', 1, await db.walletLedgerEntry.count({ where: { wallet: { playerId: 'rb-tick' }, reasonCode: 'TRAINING_DAY' } }));
  const cap = await loadHoops(hoopsDb, 'rb-cap', new Date());
  check('4 won games + a training day: 10 points, the day cap (never 13)', { gained: 10, dayEarned: 10 }, { gained: cap.gained, dayEarned: cap.build.points.dayEarned });
  check('the cap is 10 (never raised)', 10, POINTS_DAY_CAP);
  const one = await loadHoops(hoopsDb, 'rb-one', new Date());
  check('1 won game + a training day: 3 + 3 = 6', 6, one.gained);
  const visits = await Promise.all(Array.from({ length: 8 }, () => loadHoops(hoopsDb, 'rb-tick', new Date()).catch(() => null)));
  const stored = (await db.athleteBuild.findUnique({ where: { userId: 'rb-tick' } }))?.build as { hoops?: { points?: { earned?: number } } } | null;
  check('8 concurrent builder visits: the tick paid 3 once (stored earned)', 3, stored?.hoops?.points?.earned);
  check('8 concurrent visits: claimed 3 in all', 3, visits.reduce((n, v) => n + (v?.gained ?? 0), 0));
  check('a later visit claims nothing more', 0, (await loadHoops(hoopsDb, 'rb-tick', new Date())).gained);

  // ── L3 2. the "Train today" goal, once ────────────────────────────────────────────────────────────────────────────
  await db.season.create({ data: { key: 'RBPROBE', name: 'probe', tiers: 50, startsAt: new Date(NOW.getTime() - 30 * DAY), endsAt: new Date(NOW.getTime() + 30 * DAY), active: true } });
  let d = Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate());
  while (!isTrainDay(utcDayKey(d))) d += DAY;
  const goalNow = new Date(d + 12 * 3_600_000);
  await user('rb-goal', 2001);
  const goals8 = await Promise.all(Array.from({ length: 8 }, () => claimTrainGoal(db, 'rb-goal', goalNow, trainGoalDeps())));
  check(`a train day (${utcDayKey(d)}): 8 concurrent claims, one paid`, 1, goals8.filter((g) => g.paid).length);
  check('one goal row, zero Lab Credits moved', { rows: 1, lc: 0 }, { rows: await db.walletLedgerEntry.count({ where: { reasonCode: TRAIN_GOAL_REASON, wallet: { playerId: 'rb-goal' } } }), lc: await lcOf('rb-goal') });
  check('season XP +100 once', 100, (await db.passProgress.findFirst({ where: { userId: 'rb-goal' } }))?.xp);
  const view = await dailyGoals(db as unknown as GoalsDb, 'rb-goal', goalNow);
  check('the day\'s goals: Train today done, still three goals with a play goal', { train: true, n: 3, play: true },
    { train: view.goals.find((g) => g.kind === 'train')?.done, n: view.goals.length, play: view.goals.some((g) => g.kind === 'runs' || g.kind === 'modes') });
  let p = d + DAY; while (isTrainDay(utcDayKey(p))) p += DAY;
  check('a day that is not a train day pays nothing', { paid: false, reason: 'not_today' }, await claimTrainGoal(db, 'rb-goal', new Date(p + 12 * 3_600_000), trainGoalDeps()).then((r) => ({ paid: r.paid, reason: (r as { reason?: string }).reason })));

  // ── L5 3. the Training Kit, per week key ──────────────────────────────────────────────────────────────────────────
  await user('rb-kit', 1985);
  await user('rb-teen', YEAR - 15);
  for (let w = 1; w <= 4; w++) for (let i = 0; i < 3; i++) await drillDay('rb-kit', isoDay(mondayWeeksAgo(w) + i * DAY));
  await drillDay('rb-kit', isoDay(mondayWeeksAgo(1) + 4 * DAY));   // a 4th day in a week adds no week
  await user('rb-mirror', 1985);   // the control: an opted-in adult whose Mirror rows DO count
  await db.scanSaveOptIn.create({ data: { userId: 'rb-mirror', scope: 'jump_numbers', granted: true, grantedAt: new Date(NOW.getTime() - 300 * DAY), consentTextVersion: 'probe' } });
  for (const who of ['rb-teen', 'rb-mirror']) for (let w = 1; w <= 2; w++) for (let i = 0; i < 3; i++) {
    const at = new Date(mondayWeeksAgo(w) + i * DAY + 18 * 3_600_000);
    await db.mirrorSession.create({ data: { userId: who, patternId: 'squat', startedAt: at, durationMs: 60_000, timeInStableMs: {}, faultCounts: {}, createdAt: at } });
  }
  const today = isoDay(NOW.getTime() - 8 * 3_600_000);
  const kit8 = await Promise.all(Array.from({ length: 8 }, () => settleTrainingKit(db, 'rb-kit', today, { trainingDays: trainingDaysReader(db, new Date()) })));
  check('4 training weeks: 8 concurrent settles grant the 1, 2 and 4 rungs once', { weeks: 4, granted: 3 }, { weeks: kit8[0].weeks, granted: kit8.reduce((n, r) => n + r.granted, 0) });
  check('rb-kit owns exactly three kit looks', TRAINING_KIT.slice(0, 3).map((r) => r.look.itemId).sort(), await looks('rb-kit'));
  const teenKit = await settleTrainingKit(db, 'rb-teen', today, { trainingDays: trainingDaysReader(db, new Date()) });
  check('a teen\'s planted Mirror rows never count (an adult-only source): 0 weeks, no look', { weeks: 0, granted: 0, looks: [] }, { weeks: teenKit.weeks, granted: teenKit.granted, looks: await looks('rb-teen') });
  const ctrl = await settleTrainingKit(db, 'rb-mirror', today, { trainingDays: trainingDaysReader(db, new Date()) });
  check('control: the same Mirror rows for an opted-in adult count (2 weeks, the 1 and 2 rungs)', { weeks: 2, granted: 2 }, { weeks: ctrl.weeks, granted: ctrl.granted });

  // ── L5 4. the Lab Credits shelf ───────────────────────────────────────────────────────────────────────────────────
  await user('rb-buy', 1985, 400);
  const buys = await Promise.all(Array.from({ length: 8 }, () => buyLcLook(db, 'rb-buy', 'lc_band_lab', lcClosetDeps()).catch((e) => ({ ok: false, reason: String(e) }))));
  check('8 concurrent buys of a 150 look: one ok, seven owned', { ok: 1, owned: 7 }, { ok: buys.filter((b) => b.ok).length, owned: buys.filter((b) => !b.ok && (b as { reason?: string }).reason === 'owned').length });
  check('charged once: 400 → 250 Lab Credits, one LC_CLOSET row of -150', { lc: 250, rows: [-150] },
    { lc: await lcOf('rb-buy'), rows: (await db.walletLedgerEntry.findMany({ where: { reasonCode: LC_CLOSET_REASON, wallet: { playerId: 'rb-buy' } } })).map((r) => Number(r.delta)) });
  const poor = await buyLcLook(db, 'rb-buy', 'lc_top_lab', lcClosetDeps());
  check('a 500 look with 250 Lab Credits: refused, nothing charged, nothing granted', { reason: 'insufficient_funds', lc: 250, owned: false },
    { reason: (poor as { reason?: string }).reason, lc: await lcOf('rb-buy'), owned: (await looks('rb-buy')).includes('lc_top_lab') });
  const kitBuy = await buyLcLook(db, 'rb-buy', TRAINING_KIT[0].look.itemId, lcClosetDeps());
  check('an earned-only Training Kit look is not for sale for Lab Credits', 'not_for_sale', (kitBuy as { reason?: string }).reason);
  const book = await db.creditLedger.findMany({ where: { userId: 'rb-buy' } }).catch(() => null);
  check('the house book has the one -150 posting', [-150], book ? book.map((r: { amount: number }) => Number(r.amount)) : 'no creditLedger');

  // ── L6 5. lifts ──────────────────────────────────────────────────────────────────────────────────────────────────
  await user('rb-ref', 1985);
  const code = await db.referralCode.create({ data: { userId: 'rb-ref', code: 'RBREF22' } });
  const teenCode = await db.referralCode.create({ data: { userId: 'rb-teen', code: 'RBTEEN2' } });
  for (const [f, ref, c] of [['rb-f1', 'rb-ref', code.id], ['rb-f2', 'rb-ref', code.id], ['rb-f3', 'rb-teen', teenCode.id]] as const) {
    await user(f, 1995);
    await db.referralConversion.create({ data: { codeId: c, referrerId: ref, referredUserId: f } });
    const w = await db.wallet.findUnique({ where: { playerId: ref } });
    await db.walletLedgerEntry.create({ data: { walletId: w!.id, currency: 'lc', delta: 0n, balanceAfter: 0n, reasonCode: 'REFERRAL_WEEK_ONE', source: 'milestone', idempotencyKey: weekOneKey(f, 'referrer') } });
  }
  const lcRef = await lcOf('rb-ref');
  const adult = await readOwnLifts(db, 'rb-ref', new Date());
  check('an adult: 2 friends who finished week one = 2 lifts', { friends: 2, total: 2 }, { friends: adult.friends, total: adult.total });
  check('lifts pay nothing (Lab Credits unchanged)', lcRef, await lcOf('rb-ref'));
  const mark = queries.length;
  const teen = await readOwnLifts(db, 'rb-teen', new Date());
  const teenQ = queries.slice(mark);
  check('a teen: 0 friends, and no ReferralConversion query at all', { friends: 0, queried: false }, { friends: teen.friends, queried: teenQ.some((q) => q.includes('"ReferralConversion"')) });
  const mark2 = queries.length;
  await readOwnLifts(db, 'rb-ref', new Date());
  check('control: an adult read does query ReferralConversion', true, queries.slice(mark2).some((q) => q.includes('"ReferralConversion"')));

  // ── 6. no new table ───────────────────────────────────────────────────────────────────────────────────────────────
  const tables = new Set<string>();
  for (const q of queries) for (const m of q.matchAll(/"public"\."(\w+)"/g)) tables.add(m[1]);
  const schemaNames = new Set((await db.$queryRawUnsafe<Array<{ name: string }>>(
    `SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' UNION SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype = 'e'`,
  )).map((r) => r.name));
  check('every table or type queried is the schema\'s own (no new table)', [], [...tables].filter((t) => !schemaNames.has(t)));

  await db.$disconnect();
  process.exit(done(process.argv[2]) ? 1 : 0);
}

main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
