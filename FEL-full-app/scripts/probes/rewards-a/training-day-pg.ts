// lane/rewards-a, bundle L1 — the training day on a REAL Postgres (a throwaway cluster: scripts/probes/rewards-a/pg.sh), with the
// generated Prisma client and lib/training-day/server.ts exactly as the routes call it (the routes' deps, rebuilt over this
// client: getOrCreateWallet, lockPlayerForDailyCap, sumEarnedToday + trainingXpSince).
//
// What it proves (the brief's L1 proof):
//   1. 8 concurrent calls → ONE streak day, ONE tick, TRAINING_DAY_XP once.
//   2. teen rows are never read: the teen's read issues no query on "MirrorSession", though a planted row exists.
//   3. a day with 3 sources (drill, coach, Mirror) = 1 tick: one training day in the view, and three calls file one tick.
//   4. controls (mutation checks): the same 8 calls with the streak claim's condition removed count 8, and with the tick's unique
//      key bypassed pay 8 × XP — so the probe can see the race it says is closed.
// Run (inside a gate-run.sh hold): scripts/probes/rewards-a/pg.sh <dir> 3951 scripts/probes/rewards-a/training-day-pg.ts [out.json]
import { checker, NO_LOGIN, throwawayDb } from './_pg';
import { readTrainingStamps, recordTrainingDay, loadTrainingView, trainingXpSince, TRAINING_DAY_REASON, type RecordDeps } from '@/lib/training-day/server';
import { TRAINING_DAY_XP, trainingDayKey } from '@/lib/training-day/core';
import { REWARDS_TRAIN_DAY_XP, REWARDS_TRAIN_STREAK } from '@/lib/rewards/switches';
import { getOrCreateWallet } from '@/lib/wallet/wallet-service';
import { lockPlayerForDailyCap, sumEarnedToday } from '@/lib/economy-caps-db';
import { utcDayStart } from '@/lib/economy-caps';
import { streakStep } from '@/lib/session-payout';
import { ptDay } from '@/lib/wallet/dailyKey';
import { dailyDrillKey } from '@/lib/daily-drill/load';

const { db, queries } = throwawayDb(true);
const { check, done } = checker();
const YEAR = new Date().getFullYear();
const NOW = new Date();
const H = 3600_000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const deps = (): RecordDeps => ({
  readProfile: (userId) => db.playerProfile.findUnique({ where: { userId } }),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  wallet: (tx: any, userId) => getOrCreateWallet(tx, userId),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  earnedXpToday: async (tx: any, userId, now) => (await sumEarnedToday(tx, userId, now)).xp + (await trainingXpSince(tx, userId, utcDayStart(now))),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  lock: (tx: any, userId) => lockPlayerForDailyCap(tx, userId),
});

async function user(id: string, dobYear: number | null, optIn = false) {
  await db.user.create({ data: { id, email: `${id}@fel.test`, password: NO_LOGIN, ...(dobYear === null ? {} : { dobYear }) } });
  await db.playerProfile.create({
    data: {
      userId: id, strength: 50, speed: 50, endurance: 50, agility: 50, power: 50, flexibility: 50, recovery: 50, mental: 50,
      streakDays: 2, lastStreakAt: new Date(NOW.getTime() - 30 * H), lastActiveAt: new Date(NOW.getTime() - 30 * H),
    },
  });
  await db.wallet.create({ data: { playerId: id, lc: 500n } });
  if (optIn) await db.scanSaveOptIn.create({ data: { userId: id, scope: 'jump_numbers', granted: true, grantedAt: NOW, consentTextVersion: 'probe' } });
}

async function coachSession(clientId: string, completedAt: Date) {
  const p = await db.coachingProgram.create({ data: { coachId: 'ra-coach', clientId, name: 'probe', startDate: NOW, blocks: { create: [{ order: 1, label: 'Week 1', sessions: { create: [{ order: 1, label: 'Day 1' }] } }] } }, include: { blocks: { include: { sessions: true } } } });
  await db.clientSession.create({ data: { programId: p.id, sessionId: p.blocks[0].sessions[0].id, clientId, completedAt } });
}

async function main() {
  check('switches under test are ON (rewards.trainStreak, rewards.trainDayXp)', [1, 1], [REWARDS_TRAIN_STREAK, REWARDS_TRAIN_DAY_XP]);
  await db.user.create({ data: { id: 'ra-coach', email: 'ra-coach@fel.test', password: NO_LOGIN, dobYear: 1980 } });
  await user('ra-adult', 1990, true);
  await user('ra-teen', YEAR - 15);
  await user('ra-three', 1988, true);
  await user('ra-ctl', 1991, true);

  // 1. eight at once
  const rs = await Promise.all(Array.from({ length: 8 }, (_, i) => recordTrainingDay(db, 'ra-adult', i % 2 ? 'coach' : 'mirror', NOW, deps())));
  const adult = await db.playerProfile.findUnique({ where: { userId: 'ra-adult' } });
  check('8 concurrent calls: the streak was counted by exactly one', 1, rs.filter((r) => r.streakCounted).length);
  check('8 concurrent calls: streakDays 2 → 3 (one day)', 3, adult?.streakDays);
  check('8 concurrent calls: one tick filed', 1, rs.filter((r) => r.ticked).length);
  check('8 concurrent calls: XP = TRAINING_DAY_XP once', TRAINING_DAY_XP, adult?.xp);
  check('one TRAINING_DAY ledger row, zero delta, balance unchanged', [{ delta: 0, balanceAfter: 500, key: trainingDayKey('ra-adult', ptDay(NOW)) }],
    (await db.walletLedgerEntry.findMany({ where: { reasonCode: TRAINING_DAY_REASON, wallet: { playerId: 'ra-adult' } } })).map((r) => ({ delta: Number(r.delta), balanceAfter: Number(r.balanceAfter), key: r.idempotencyKey })));
  check('no Lab Credits moved (wallet still 500)', 500, Number((await db.wallet.findUnique({ where: { playerId: 'ra-adult' } }))?.lc));
  const again = await recordTrainingDay(db, 'ra-adult', 'coach', new Date(NOW.getTime() + H), deps());
  check('a later call the same day: nothing more', { streakCounted: false, xp: 0, ticked: false }, again);

  // 2. the teen's rows are never read
  await db.mirrorSession.create({ data: { userId: 'ra-teen', patternId: 'squat', startedAt: NOW, durationMs: 9000, timeInStableMs: {}, faultCounts: {} } });
  await coachSession('ra-teen', NOW);
  queries.length = 0;
  const teen = await readTrainingStamps(db, 'ra-teen', new Date(NOW.getTime() - 48 * H), NOW, { programDone: async () => { throw new Error('a youth program read'); } });
  check('teen: read as a youth', true, teen.youth);
  check('teen: no query touched "MirrorSession"', [], queries.filter((q) => q.includes('"MirrorSession"')));
  check('teen: the coach session (guardian-consented write path) counts; the planted Mirror row does not', ['coach'], teen.stamps.map((s) => s.source));
  const teenRs = await Promise.all(Array.from({ length: 8 }, () => recordTrainingDay(db, 'ra-teen', 'coach', NOW, deps())));
  check('teen: 8 concurrent coach calls → one streak day', [1, 3], [teenRs.filter((r) => r.streakCounted).length, (await db.playerProfile.findUnique({ where: { userId: 'ra-teen' } }))?.streakDays]);
  // the control: an adult's Mirror row IS read through the same query (so "no query" above is the gate, not a broken reader)
  await db.mirrorSession.create({ data: { userId: 'ra-three', patternId: 'squat', startedAt: NOW, durationMs: 9000, timeInStableMs: {}, faultCounts: {} } });
  queries.length = 0;
  const adultRead = await readTrainingStamps(db, 'ra-three', new Date(NOW.getTime() - 48 * H), NOW);
  check('control: an opted-in adult\'s read does query "MirrorSession" and finds the row', [true, ['mirror']], [queries.some((q) => q.includes('"MirrorSession"')), adultRead.stamps.map((s) => s.source)]);

  // 3. a day with three sources is one tick
  const wallet = await getOrCreateWallet(db, 'ra-three');
  await db.walletLedgerEntry.create({ data: { walletId: wallet.id, currency: 'lc', delta: 10n, balanceAfter: 510n, reasonCode: 'DAILY_DRILL_COMPLETE', source: 'gameplay', idempotencyKey: dailyDrillKey('ra-three', ptDay(NOW)), metadata: { focus: 'jump' } } });
  await coachSession('ra-three', NOW);
  const view = await loadTrainingView(db, 'ra-three', NOW);
  check('3 sources today: one training day, its three kinds', [{ day: ptDay(NOW), kinds: ['jump', 'form', 'strength'] }], view.days);
  check('3 sources today: trained today, this week 1', [true, 1], [view.trainedToday, view.weeks.thisWeek]);
  const three = [] as Awaited<ReturnType<typeof recordTrainingDay>>[];
  for (const s of ['drill', 'coach', 'mirror'] as const) three.push(await recordTrainingDay(db, 'ra-three', s, NOW, deps()));
  check('3 sources today: three calls file one tick and pay XP once', [1, TRAINING_DAY_XP], [three.filter((r) => r.ticked).length, (await db.playerProfile.findUnique({ where: { userId: 'ra-three' } }))?.xp]);
  check('3 sources today: the drill call claimed no streak (its own claim does); one of coach/Mirror did', [false, 1], [three[0].streakCounted, three.filter((r) => r.streakCounted).length]);

  // 4. controls: the race is real without the guards
  const seen = await db.playerProfile.findUnique({ where: { userId: 'ra-ctl' } });
  const step = streakStep(seen, NOW.getTime(), 'creation');
  const unguarded = await Promise.all(Array.from({ length: 8 }, () => db.playerProfile.updateMany({ where: { userId: 'ra-ctl' }, data: { streakDays: step.streakDays, lastStreakAt: NOW } })));
  check('control: without the lastStreakAt condition all 8 writes "count"', 8, unguarded.filter((r) => r.count > 0).length);
  await Promise.all(Array.from({ length: 8 }, (_, i) => db.$transaction(async (tx) => {
    await lockPlayerForDailyCap(tx, 'ra-ctl');
    await tx.playerProfile.update({ where: { userId: 'ra-ctl' }, data: { xp: { increment: TRAINING_DAY_XP } } });
    return i;
  })));
  check('control: without the unique tick key 8 calls pay 8 × XP', 8 * TRAINING_DAY_XP, (await db.playerProfile.findUnique({ where: { userId: 'ra-ctl' } }))?.xp);
}

main()
  .catch((e) => { console.error(e); check('probe ran without an error', true, String(e)); })
  .finally(async () => { const failed = done(process.argv[2]); await db.$disconnect(); process.exit(failed ? 1 : 0); });
