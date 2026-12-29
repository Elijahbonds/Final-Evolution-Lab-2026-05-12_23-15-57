// THE HOOPS BUILD, READ AND WRITTEN (lane/hoops-builder, owner 2026-11-12). The decisions are in hoopsBuild.ts (pure); this file
// only reads the athlete's row and runs, and writes `build.hoops` back.
//
// IT WRITES ONE KEY. `AthleteBuild.build.hoops`, merged into whatever the build already holds, and nothing else: never the prq
// column (a movement snapshot, gated by lib/privacy/scanSaveGate.ts), never `finalizedAt`, never the rest of the build. A player who
// has never opened the Creator gets a row holding only `hoops`, which every reader of the build already tolerates (saveBuild.ts
// fromStorage, the hero-body route, the palette read).
//
// TWO WRITERS, ONE ROW. Points are claimed on a read and spent on a save, and two tabs can do either at once. So a write only lands
// on the row it read (`updatedAt` unchanged), and on a miss it reads again and re-applies — up to WRITE_TRIES times. The points
// ledger is folded from the runs every time, so a retry can never pay a run twice: a run after `through` is either in the ledger
// the retry read, or it is counted now.

import type { PrqAxisId } from '../schema/types';
import { hoopsTrainDayOn } from '@/lib/rewards/switches';   // lane/rewards-b (R6)
import {
  HOOPS_POINT_MODES, accrue, applyChoice, countFrom, readHoopsBuild,
  type HoopsBuild, type HoopsChoice, type HoopsIssue, type HoopsRun,
} from './hoopsBuild';

/** The few Prisma calls this needs. Structural, so a test can hand in a fake. */
export interface HoopsDb {
  athleteBuild: {
    findUnique(args: { where: { userId: string }; select: { build: true; updatedAt: true } }): Promise<{ build: unknown; updatedAt: Date } | null>;
    updateMany(args: { where: { userId: string; updatedAt: Date }; data: { build: object } }): Promise<{ count: number }>;
    create(args: { data: { userId: string; build: object } }): Promise<unknown>;
  };
  sessionRun: {
    findMany(args: {
      where: Record<string, unknown>;
      orderBy: { finishedAt: 'asc' };
      take: number;
      select: { finishedAt: true; durationMs: true; result: true };
    }): Promise<Array<{ finishedAt: Date | null; durationMs: number | null; result: unknown }>>;
  };
  /** lane/rewards-b (R6): the training-day ticks (lib/training-day/server.ts TRAINING_DAY rows). Optional: a database without it
   *  (an older test's fake) reads no ticks. */
  walletLedgerEntry?: {
    findMany(args: {
      where: { wallet: { playerId: string }; reasonCode: string; createdAt: { gt: Date } };
      orderBy: { createdAt: 'asc' };
      take: number;
      select: { createdAt: true };
    }): Promise<Array<{ createdAt: Date }>>;
  };
}

/** lane/rewards-b (R6): the training-day tick's ledger reason (lib/training-day/server.ts TRAINING_DAY_REASON; a string here so the
 *  hoops build does not import the training-day server module). One row a Pacific day, unique, so a day is one tick. */
export const TRAINING_TICK_REASON = 'TRAINING_DAY';
/** Ticks read per claim: one a day, so two months of them. */
export const TICKS_PER_CLAIM = 62;

/** lane/rewards-b (R6): the moments of the player's training-day ticks after `from`. None while rewards.hoopsTrainDay is 0, so the
 *  fold is then the games-only fold it always was. */
export async function trainTicksSince(db: HoopsDb, userId: string, from: Date, on: () => boolean = hoopsTrainDayOn): Promise<Date[]> {
  if (!on() || !db.walletLedgerEntry) return [];
  const rows = await db.walletLedgerEntry.findMany({
    where: { wallet: { playerId: userId }, reasonCode: TRAINING_TICK_REASON, createdAt: { gt: from } },
    orderBy: { createdAt: 'asc' }, take: TICKS_PER_CLAIM, select: { createdAt: true },
  });
  return rows.map((r) => new Date(r.createdAt)).filter((d) => Number.isFinite(d.getTime()));
}

/** lane/rewards-b (R6): runs and ticks are read with a cap each, oldest first. When one list is cut, nothing of the other past the
 *  cut is folded this time (the cursor would otherwise jump over what was not read). With no ticks this returns the runs as read. */
export function foldable(runs: HoopsRun[], ticks: Date[]): { runs: HoopsRun[]; ticks: Date[] } {
  if (!ticks.length) return { runs, ticks };
  let horizon = Infinity;
  if (runs.length >= RUNS_PER_CLAIM) horizon = Math.min(horizon, runs[runs.length - 1].finishedAt.getTime());
  if (ticks.length >= TICKS_PER_CLAIM) horizon = Math.min(horizon, ticks[ticks.length - 1].getTime());
  if (horizon === Infinity) return { runs, ticks };
  return { runs: runs.filter((r) => r.finishedAt.getTime() <= horizon), ticks: ticks.filter((t) => t.getTime() <= horizon) };
}

export const WRITE_TRIES = 3;
/** Runs read per claim. A day pays at most POINTS_DAY_CAP, so this is far more than one claim can ever use. */
export const RUNS_PER_CLAIM = 200;

/** Was the run won? The finish stored its own response (SessionRun.result: { status, body: { won } }). */
export function runWon(result: unknown): boolean {
  const body = (result as { body?: { won?: unknown } } | null)?.body;
  return body?.won === true;
}

/** The finished, payout-eligible hoops runs after `from`. */
export async function hoopsRunsSince(db: HoopsDb, userId: string, from: Date): Promise<HoopsRun[]> {
  const rows = await db.sessionRun.findMany({
    where: {
      userId,
      mode: { in: [...HOOPS_POINT_MODES] },
      status: { in: ['paid', 'recorded'] },
      payoutEligible: true,
      agentRun: false,
      finishedAt: { gt: from },
    },
    orderBy: { finishedAt: 'asc' },
    take: RUNS_PER_CLAIM,
    select: { finishedAt: true, durationMs: true, result: true },
  });
  return rows.filter((r) => r.finishedAt).map((r) => ({ finishedAt: r.finishedAt as Date, durationMs: r.durationMs, won: runWon(r.result) }));
}

const asObject = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? { ...(v as Record<string, unknown>) } : {});

/** Write `hoops` into the row as read. False when somebody else wrote the row first. */
async function writeHoops(db: HoopsDb, userId: string, row: { build: unknown; updatedAt: Date } | null, hoops: HoopsBuild): Promise<boolean> {
  if (row) {
    const r = await db.athleteBuild.updateMany({ where: { userId, updatedAt: row.updatedAt }, data: { build: { ...asObject(row.build), hoops } } });
    return r.count === 1;
  }
  try {
    await db.athleteBuild.create({ data: { userId, build: { hoops } } });
    return true;
  } catch (e) {
    if ((e as { code?: unknown })?.code === 'P2002') return false;   // a row appeared since the read: read again
    throw e;
  }
}

export interface HoopsLoad {
  build: HoopsBuild;
  /** Points claimed by this read. */
  gained: number;
  /** The stored part is from a newer version: shown, never written over. */
  fromFuture: boolean;
}

/** Read the hoops build and claim the points every finished game since the last claim earned. */
export async function loadHoops(db: HoopsDb, userId: string, now: Date = new Date()): Promise<HoopsLoad> {
  for (let i = 0; i < WRITE_TRIES; i++) {
    const row = await db.athleteBuild.findUnique({ where: { userId }, select: { build: true, updatedAt: true } });
    const { build, fromFuture } = readHoopsBuild(asObject(row?.build).hoops);
    const from = countFrom(build.points, now);
    const [runs, ticks] = await Promise.all([hoopsRunsSince(db, userId, from), trainTicksSince(db, userId, from)]);
    const f = foldable(runs, ticks);
    const { points, gained } = accrue(build.points, f.runs, now, f.ticks);
    const next = { ...build, points };
    // nothing new (and a ledger already started): no write, so a plain visit does not touch the row
    if (fromFuture || (gained === 0 && build.points.through !== null && points.through === build.points.through)) return { build: next, gained: 0, fromFuture };
    if (await writeHoops(db, userId, row, next)) return { build: next, gained, fromFuture };
  }
  throw new Error('hoops_build_busy');
}

export type SaveResult =
  | { ok: true; build: HoopsBuild }
  | { ok: false; status: 409 | 422; issues: HoopsIssue[] };

/** Claim what is owed, then apply the player's choice (position, height, steps) if the server agrees it is legal. */
export async function saveHoops(db: HoopsDb, userId: string, choice: HoopsChoice, prq: Partial<Record<PrqAxisId, number>> | null, now: Date = new Date()): Promise<SaveResult> {
  for (let i = 0; i < WRITE_TRIES; i++) {
    const row = await db.athleteBuild.findUnique({ where: { userId }, select: { build: true, updatedAt: true } });
    const { build, fromFuture } = readHoopsBuild(asObject(row?.build).hoops);
    if (fromFuture) return { ok: false, status: 409, issues: [{ field: 'points', message: 'Your ratings were saved by a newer version of the app. Reload to change them.' }] };
    const from = countFrom(build.points, now);
    // the same fold as loadHoops, ticks included: a save that moved `through` past a tick without paying it would lose it
    const [runs, ticks] = await Promise.all([hoopsRunsSince(db, userId, from), trainTicksSince(db, userId, from)]);
    const f = foldable(runs, ticks);
    const claimed = { ...build, points: accrue(build.points, f.runs, now, f.ticks).points };
    const r = applyChoice(claimed, choice, prq);
    if (!r.ok) return { ok: false, status: 422, issues: r.issues };
    if (await writeHoops(db, userId, row, r.build)) return { ok: true, build: r.build };
  }
  throw new Error('hoops_build_busy');
}
