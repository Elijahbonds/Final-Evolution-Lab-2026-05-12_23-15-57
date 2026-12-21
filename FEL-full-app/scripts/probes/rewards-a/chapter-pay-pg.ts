// lane/rewards-a, bundle L7 — the story chapter pay pipe on a REAL Postgres (a throwaway cluster: scripts/probes/rewards-a/pg.sh),
// with the generated Prisma client and lib/rewards/chapterPay.ts over the route's real deps (applyLc, lockPlayerForDailyCap,
// sumEarnedToday, addFlatSeasonXp) rebuilt over this client.
//
// What it proves (the brief's L7 proof):
//   1. once per account per chapter: 8 concurrent claims pay once (100 LC, 2,000 XP, 300 season XP, one look); a later
//      claim pays nothing; the unique key is the record. A second account pays its own once.
//   2. plausibility refusal: a claim 5 minutes after the server start stamp is refused (too_fast) and writes nothing; one
//      never started is refused (not_started); Chapter 2 before Chapter 1 is refused (previous_chapter); an unknown chapter too.
//   3. switch at 0 pays nothing: with rewards.chapterPay off, a start and a claim write no row and move nothing.
//   4. the daily XP cap: a player 500 XP under the day cap gets 500 XP, not 2,000.
//   5. control (mutation check): the same 8 claims without the row lock and the key check pay more than once.
// Run (inside a gate-run.sh hold): scripts/probes/rewards-a/pg.sh <dir> 3951 scripts/probes/rewards-a/chapter-pay-pg.ts [out.json]
import { checker, NO_LOGIN, throwawayDb } from './_pg';
import { CHAPTER_PAY_REASON, CHAPTER_START_REASON, chapterPayKey, claimChapterPay, ledgerXpSince, markChapterStart, type ChapterPayDeps } from '@/lib/rewards/chapterPay';
import { CHAPTER_LOOKS } from '@/lib/rewards/earnedLooks';
import { REWARDS_CHAPTER_PAY } from '@/lib/rewards/switches';
import { applyLc, getOrCreateWallet } from '@/lib/wallet/wallet-service';
import { lockPlayerForDailyCap, sumEarnedToday } from '@/lib/economy-caps-db';
import { DAILY_XP_CAP, utcDayStart } from '@/lib/economy-caps';
import { addFlatSeasonXp } from '@/lib/season/season-service';
import { TRAINING_DAY_REASON } from '@/lib/training-day/server';

const { db } = throwawayDb(false);
const { check, done } = checker();
const NOW = new Date();
const MIN = 60_000;

/* eslint-disable @typescript-eslint/no-explicit-any */
const deps = (on = true): ChapterPayDeps => ({
  on: () => on,
  readProfile: (userId) => db.playerProfile.findUnique({ where: { userId } }),
  wallet: (tx: any, userId) => getOrCreateWallet(tx, userId),
  earnedXpToday: async (tx: any, userId, now) => (await sumEarnedToday(tx, userId, now)).xp + (await ledgerXpSince(tx, userId, utcDayStart(now), [TRAINING_DAY_REASON, CHAPTER_PAY_REASON])),
  lock: (tx: any, userId) => lockPlayerForDailyCap(tx, userId),
  applyLc: (tx: any, a) => applyLc(tx, a),
  seasonXp: (tx: any, userId, xp) => addFlatSeasonXp(userId, xp, { db: tx }),
});

async function user(id: string, createdAt = new Date(NOW.getTime() - 30 * 24 * 60 * MIN)) {
  await db.user.create({ data: { id, email: `${id}@fel.test`, password: NO_LOGIN, dobYear: 1990, createdAt } });
  await db.playerProfile.create({ data: { userId: id, strength: 50, speed: 50, endurance: 50, agility: 50, power: 50, flexibility: 50, recovery: 50, mental: 50 } });
  await db.wallet.create({ data: { playerId: id, lc: 500n } });
}

const state = async (id: string) => {
  const p = await db.playerProfile.findUnique({ where: { userId: id } });
  const w = await db.wallet.findUnique({ where: { playerId: id } });
  const rows = await db.walletLedgerEntry.findMany({ where: { wallet: { playerId: id } }, orderBy: { createdAt: 'asc' } });
  const looks = await db.ownedWearable.findMany({ where: { userId: id } });
  const pass = await db.passProgress.findFirst({ where: { userId: id } });
  return { xp: p?.xp ?? 0, lc: Number(w?.lc ?? 0), pay: rows.filter((r) => r.reasonCode === CHAPTER_PAY_REASON).length, start: rows.filter((r) => r.reasonCode === CHAPTER_START_REASON).length, looks: looks.map((l) => l.itemId), seasonXp: pass ? pass.xp + pass.tier * 0 : 0 };
};

async function main() {
  check('switch under test is ON (rewards.chapterPay)', 1, REWARDS_CHAPTER_PAY);
  // one active season, so the 300 season XP has somewhere to land (its first tier needs more than 300: no tier-up here)
  await db.season.create({ data: { key: 'S1', name: 'probe season', tiers: 50, startsAt: new Date(NOW.getTime() - 86_400_000), endsAt: new Date(NOW.getTime() + 30 * 86_400_000), active: true } });
  for (const id of ['ra-a', 'ra-b', 'ra-fast', 'ra-never', 'ra-off', 'ra-cap', 'ra-ctl']) await user(id);
  await db.user.update({ where: { id: 'ra-never' }, data: { createdAt: new Date(NOW.getTime() - 2 * MIN) } });   // a new account

  // 1. once per account per chapter
  const started = await markChapterStart(db, 'ra-a', 'ch01', new Date(NOW.getTime() - 40 * MIN), deps());
  check('start stamp filed on the server', true, started.started);
  check('a second start keeps the first stamp', false, (await markChapterStart(db, 'ra-a', 'ch01', NOW, deps())).started);
  const rs = await Promise.all(Array.from({ length: 8 }, () => claimChapterPay(db, 'ra-a', 'ch01', NOW, deps())));
  check('8 concurrent claims: exactly one paid', 1, rs.filter((r) => r.paid).length);
  check('8 concurrent claims: the other 7 say already', 7, rs.filter((r) => !r.paid && r.reason === 'already').length);
  const a = await state('ra-a');
  check('paid once: +2,000 XP, +100 LC (500 → 600), one pay row, one start row, the chapter look',
    { xp: 2000, lc: 600, pay: 1, start: 1, looks: [CHAPTER_LOOKS.ch01.itemId] }, { xp: a.xp, lc: a.lc, pay: a.pay, start: a.start, looks: a.looks });
  check('300 season XP into the active season', 300, a.seasonXp);
  check('the pay row carries the unique key', [chapterPayKey('ch01', 'ra-a')],
    (await db.walletLedgerEntry.findMany({ where: { reasonCode: CHAPTER_PAY_REASON, wallet: { playerId: 'ra-a' } } })).map((r) => r.idempotencyKey));
  const later = await claimChapterPay(db, 'ra-a', 'ch01', new Date(NOW.getTime() + 86_400_000), deps());
  check('a claim the next day pays nothing', { paid: false, reason: 'already' }, { paid: later.paid, reason: (later as { reason?: string }).reason });
  check('nothing moved after the second claim', { xp: 2000, lc: 600 }, { xp: (await state('ra-a')).xp, lc: (await state('ra-a')).lc });
  // Chapter 1 retroactive: no start stamp, an account older than the floor
  const b = await claimChapterPay(db, 'ra-b', 'ch01', NOW, deps());
  check('Chapter 1 without a start stamp pays on an account older than the floor (retroactive)', true, b.paid);
  check('another account pays its own once', { xp: 2000, lc: 600, pay: 1 }, (({ xp, lc, pay }) => ({ xp, lc, pay }))(await state('ra-b')));

  // 2. plausibility refusals
  await markChapterStart(db, 'ra-fast', 'ch01', new Date(NOW.getTime() - 5 * MIN), deps());
  const fast = await claimChapterPay(db, 'ra-fast', 'ch01', NOW, deps());
  check('5 minutes after the start: refused too_fast', { paid: false, reason: 'too_fast' }, { paid: fast.paid, reason: (fast as { reason?: string }).reason });
  check('the refusal wrote nothing and paid nothing', { xp: 0, lc: 500, pay: 0, looks: [] }, (({ xp, lc, pay, looks }) => ({ xp, lc, pay, looks }))(await state('ra-fast')));
  const never = await claimChapterPay(db, 'ra-never', 'ch01', NOW, deps());
  check('a 2-minute-old account with no start: refused too_fast', 'too_fast', (never as { reason?: string }).reason);
  const ch2 = await claimChapterPay(db, 'ra-fast', 'ch02', NOW, deps());
  check('Chapter 2 before Chapter 1 is paid: refused previous_chapter', 'previous_chapter', (ch2 as { reason?: string }).reason);
  const ch2b = await claimChapterPay(db, 'ra-a', 'ch02', NOW, deps());
  check('Chapter 2 with Chapter 1 paid but never started: refused not_started', 'not_started', (ch2b as { reason?: string }).reason);
  check('an unknown chapter: refused', 'unknown_chapter', ((await claimChapterPay(db, 'ra-a', 'ch99', NOW, deps())) as { reason?: string }).reason);

  // 3. switch at 0
  const s0 = await markChapterStart(db, 'ra-off', 'ch01', new Date(NOW.getTime() - 60 * MIN), deps(false));
  const c0 = await claimChapterPay(db, 'ra-off', 'ch01', NOW, deps(false));
  check('switch at 0: start and claim both say off', ['off', 'off'], [s0.reason, (c0 as { reason?: string }).reason]);
  check('switch at 0: no row, no XP, no LC, no look, no season XP', { xp: 0, lc: 500, pay: 0, start: 0, looks: [], seasonXp: 0 }, await state('ra-off'));

  // 4. the daily cap
  await db.gameSession.create({ data: { userId: 'ra-cap', mode: 'probe', score: 0, xp: DAILY_XP_CAP - 500, durationS: 60 } as any }).catch(async (e: unknown) => { console.error('gameSession fixture', e); throw e; });
  const cap = await claimChapterPay(db, 'ra-cap', 'ch01', NOW, deps());
  check('500 XP under the day cap: pays 500 XP, the rest of the bundle in full', { paid: true, xp: 500, lc: 100 }, { paid: cap.paid, xp: (cap as { xp?: number }).xp, lc: (cap as { lc?: number }).lc });

  // 5. control: no lock, no key check — the same 8 claims pay more than once (the probe can see the race it says is closed)
  const naive = async () => {
    const seen = await db.walletLedgerEntry.findUnique({ where: { idempotencyKey: chapterPayKey('ch01', 'ra-ctl') } });
    if (seen) return false;
    await db.playerProfile.update({ where: { userId: 'ra-ctl' }, data: { xp: { increment: 2000 } } });
    return true;
  };
  const ctl = await Promise.all(Array.from({ length: 8 }, naive));
  check('control: without the lock and key, 8 claims pay 8 times', 8, ctl.filter(Boolean).length);

  await db.$disconnect();
  process.exit(done(process.argv[2]) ? 1 : 0);
}

main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
