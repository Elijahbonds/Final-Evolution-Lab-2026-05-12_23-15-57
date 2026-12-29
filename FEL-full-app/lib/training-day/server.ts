/**
 * lib/training-day/server.ts — the training-day reader and the day's one call (lane/rewards-a, bundle L1: R1, R2, R3).
 *
 * READ (R1). The stamps come from rows that already exist; no new table:
 *   the daily drill      WalletLedgerEntry DAILY_DRILL_COMPLETE (key daily_drill:<day>:<user>)   everyone the drill pays
 *   a movement screen    WalletLedgerEntry MOVEMENT_SCREEN_COMPLETED                              everyone the screen pays
 *   a coach's session    ClientSession.completedAt, clientId = the user                            adults; teens only ever have
 *                        one with an accepted guardian consent (app/api/coach/me/log: teenGateRefusal before any write)
 *   a Mirror set         MirrorSession                                                             VERIFIED ADULTS who opted in
 *   a FEL program        SignatureEnrollment.done (pending SQL, probed)                            ADULTS (teens: on the phone)
 * TEEN ROWS ARE NEVER READ for the adult-only sources: the age is read first (User.dobYear, youthRules: unknown = youth), and
 * for a youth the MirrorSession and SignatureEnrollment queries are not made at all. The Mirror query also carries the
 * scan-save gate as a relation filter (lib/profile-v2/gate.ts), so the database itself returns nothing for anyone else.
 *
 * WRITE (R2, R3): recordTrainingDay, called once by each training source after its own write succeeded:
 *   streak (R2, rewards.trainStreak)  a coach session or a Mirror set counts the play streak day the way a FEL program session
 *        does (lib/signature/server.ts rewardSession): streakStep 'creation', conditional on the lastStreakAt this call read, so
 *        any number of calls at once count ONE day; no Lab Credits (the day's first game still pays its streak LC: streakStep's
 *        `owed`). The drill claims its own streak day (lib/daily-drill/claim.ts) and a program session its own.
 *   XP (R3, rewards.trainDayXp)  TRAINING_DAY_XP once a Pacific day, inside the 50,000 daily XP cap: in one transaction the
 *        profile row is locked (the lock POST /api/sessions takes), a zero-delta WalletLedgerEntry is filed under
 *        training_day:<day>:<user> (unique: the loser of a race rolls back, XP with it) and the XP is added. A day with a FEL
 *        program session pays no training-day XP (the program pays its own 20; plan R3 "no double pay").
 * Best-effort from the callers: a failed tick never fails the save that made it.
 */
import { ptDay, ptDayBounds } from '@/lib/wallet/dailyKey';
import { REASON } from '@/lib/wallet/reward-rules';
import { youthRules } from '@/lib/coach/taxonomy';
import { scanSaveUserWhere } from '@/lib/profile-v2/gate';
import { streakStep, type StreakProfile } from '@/lib/session-payout';
import { DAILY_XP_CAP } from '@/lib/economy-caps';
import { trainDayXpOn, trainStreakOn, hoopsTrainDayOn } from '@/lib/rewards/switches';
import {
  TRAINING_DAY_XP, TRAINING_LOOKBACK_WEEKS, trainingDayKey, trainingView, weekStartOf, shiftWeek,
  type TrainingSource, type TrainingStamp, type TrainingView,
} from './core';

/** Structural: the calls this file makes, so the real client, a transaction and a test's stand-in all fit. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

/** The training-day ledger row's reason (a zero-delta record of the day's tick; the XP it paid is in its metadata). */
export const TRAINING_DAY_REASON = 'TRAINING_DAY';
const SOURCE_REASONS: Record<string, TrainingSource> = {
  [REASON.DAILY_DRILL_COMPLETE]: 'drill',
  [REASON.MOVEMENT_SCREEN_COMPLETED]: 'screen',
};
/** Rows read per source (a few weeks of training, not a history). */
const ROW_CAP = 400;

export interface ReadDeps {
  /** A FEL program's done stamps for an ADULT (lib/signature/store.ts readEnrollments → done values); null = not readable. */
  programDone?: (userId: string, since: Date, now: Date) => Promise<Date[] | null>;
}

/** The user's birth year, or null (unknown reads as youth). */
async function dobYearOf(db: Db, userId: string): Promise<number | null> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { dobYear: true } }).catch(() => null);
  return typeof u?.dobYear === 'number' ? u.dobYear : null;
}

/** Every training stamp since `since`. Youth (under 18, or an unknown age): the drill, the screen and coach sessions only. */
export async function readTrainingStamps(db: Db, userId: string, since: Date, now: Date, deps: ReadDeps = {}): Promise<{ stamps: TrainingStamp[]; youth: boolean }> {
  const youth = youthRules(await dobYearOf(db, userId), now);
  const soft = <T>(p: Promise<T>, empty: T): Promise<T> => p.catch(() => empty);
  const [ledger, coach, mirror, program] = await Promise.all([
    soft(db.walletLedgerEntry.findMany({
      where: { wallet: { playerId: userId }, reasonCode: { in: Object.keys(SOURCE_REASONS) }, createdAt: { gte: since } },
      select: { reasonCode: true, createdAt: true, metadata: true }, orderBy: { createdAt: 'desc' }, take: ROW_CAP,
    }), [] as Array<{ reasonCode: string; createdAt: Date; metadata: unknown }>),
    soft(db.clientSession.findMany({
      where: { clientId: userId, completedAt: { gte: since } }, select: { completedAt: true }, orderBy: { completedAt: 'desc' }, take: ROW_CAP,
    }), [] as Array<{ completedAt: Date }>),
    // adults who opted in only: never asked for a youth, and gated in the query for everyone else
    youth ? Promise.resolve([] as Array<{ createdAt: Date }>) : soft(db.mirrorSession.findMany({
      where: { userId, createdAt: { gte: since }, user: { is: scanSaveUserWhere(now) } }, select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: ROW_CAP,
    }), [] as Array<{ createdAt: Date }>),
    youth || !deps.programDone ? Promise.resolve(null) : soft(deps.programDone(userId, since, now), null),
  ]);
  const stamps: TrainingStamp[] = [];
  for (const r of ledger) {
    const meta = (r.metadata && typeof r.metadata === 'object' ? r.metadata : {}) as { focus?: unknown };
    stamps.push({ at: r.createdAt, source: SOURCE_REASONS[r.reasonCode], focus: typeof meta.focus === 'string' ? meta.focus : null });
  }
  for (const r of coach) if (r.completedAt) stamps.push({ at: r.completedAt, source: 'coach' });
  for (const r of mirror) stamps.push({ at: r.createdAt, source: 'mirror' });
  for (const at of program ?? []) if (at.getTime() >= since.getTime()) stamps.push({ at, source: 'program' });
  return { stamps, youth };
}

/** The window the view reads: the Monday TRAINING_LOOKBACK_WEEKS weeks back, Pacific, from its midnight. */
export function lookbackStart(now: Date): Date {
  const monday = shiftWeek(weekStartOf(ptDay(now)), -(TRAINING_LOOKBACK_WEEKS - 1));
  const [y, m, d] = monday.split('-').map(Number);
  // ptDayBounds at noon UTC of that date is that Pacific date (UTC−7/−8), so its start is that date's Pacific midnight
  return ptDayBounds(new Date(Date.UTC(y, m - 1, d, 12))).start;
}

/** The training view for GET /api/training-days and the Train line. */
export async function loadTrainingView(db: Db, userId: string, now: Date = new Date(), deps: ReadDeps = {}): Promise<TrainingView> {
  const { stamps } = await readTrainingStamps(db, userId, lookbackStart(now), now, deps);
  return trainingView(stamps, now);
}

export interface RecordResult {
  /** This call counted the play streak day (R2). */
  streakCounted: boolean;
  /** XP this call paid (R3): TRAINING_DAY_XP, less at the daily cap, 0 when the day's tick was already filed. */
  xp: number;
  /** The day's tick was filed by this call. */
  ticked: boolean;
}

export interface RecordDeps extends ReadDeps {
  /** The profile the streak step is decided from (the routes: getOrCreateProfile). */
  readProfile: (userId: string) => Promise<StreakProfile | null>;
  /** The wallet row for the tick's ledger entry (lib/wallet/wallet-service getOrCreateWallet). */
  wallet: (tx: Db, userId: string) => Promise<{ id: string; lc?: bigint | number | null } | null>;
  /** Today's earned XP for the daily cap (lib/economy-caps-db sumEarnedToday), plus the training ticks already paid today. */
  earnedXpToday: (tx: Db, userId: string, now: Date) => Promise<number>;
  lock: (tx: Db, userId: string) => Promise<void>;
  /** lane/rewards-b: what else a training write settles, after the tick (the "Train today" goal, the Training Kit). Best-effort:
   *  a failure here never changes the tick's answer. lib/training-day/deps.ts wires the real ones. */
  afterTraining?: (db: Db, userId: string, now: Date) => Promise<void>;
}

const NOTHING: RecordResult = { streakCounted: false, xp: 0, ticked: false };
const isUnique = (e: unknown) => (e as { code?: string } | null)?.code === 'P2002';

/** R2: the streak day as a creation counts it (no Lab Credits). True only for the call whose conditional write landed. */
export async function claimTrainingStreak(db: Db, userId: string, seen: StreakProfile | null, now: Date): Promise<boolean> {
  const step = streakStep(seen, now.getTime(), 'creation');
  if (!step.due) return false;
  const lastStreakAt = seen?.lastStreakAt == null ? null : new Date(seen.lastStreakAt);
  // the column is NOT NULL (@default(now())): a read without it is no row state to claim against
  if (!lastStreakAt || !Number.isFinite(lastStreakAt.getTime())) return false;
  const r = await db.playerProfile.updateMany({ where: { userId, lastStreakAt }, data: { streakDays: step.streakDays, lastStreakAt: now } });
  return r.count > 0;
}

/**
 * The day's one call from a training source, after its own write. `source` 'drill' never claims the streak here (the drill's claim
 * did). Both halves are switches; with both off this reads nothing and writes nothing.
 */
export async function recordTrainingDay(db: Db, userId: string, source: TrainingSource, now: Date, deps: RecordDeps): Promise<RecordResult> {
  const out = await recordTick(db, userId, source, now, deps);
  // lane/rewards-b: the day's goal and the kit, on every training write (the goal's day is the UTC day, the tick's the Pacific day)
  if (deps.afterTraining) await deps.afterTraining(db, userId, now).catch((e) => console.warn('[training-day] after-training step failed', e));
  return out;
}

async function recordTick(db: Db, userId: string, source: TrainingSource, now: Date, deps: RecordDeps): Promise<RecordResult> {
  const out: RecordResult = { ...NOTHING };
  if (trainStreakOn() && (source === 'coach' || source === 'mirror')) {
    out.streakCounted = await claimTrainingStreak(db, userId, await deps.readProfile(userId), now);
  }
  // lane/rewards-b (R6): the tick is also what the hoops points read, so it is filed while either switch is on; XP only with its own
  const payXp = trainDayXpOn();
  if (!payXp && !hoopsTrainDayOn()) return out;
  const day = ptDay(now);
  const key = trainingDayKey(userId, day);
  if (await db.walletLedgerEntry.findUnique({ where: { idempotencyKey: key }, select: { id: true } }).catch(() => null)) return out;
  // a day with a FEL program session: the program paid its own SESSION_XP (no double pay); the tick is still filed
  let programToday = source === 'program';
  if (!programToday && deps.programDone) {
    const { stamps } = await readTrainingStamps(db, userId, ptDayBounds(now).start, now, { programDone: deps.programDone });
    programToday = stamps.some((s) => s.source === 'program');
  }
  try {
    return await db.$transaction(async (tx: Db) => {
      await deps.lock(tx, userId);
      if (await tx.walletLedgerEntry.findUnique({ where: { idempotencyKey: key }, select: { id: true } })) return out;
      const headroom = Math.max(0, DAILY_XP_CAP - (await deps.earnedXpToday(tx, userId, now)));
      const xp = programToday || !payXp ? 0 : Math.min(TRAINING_DAY_XP, headroom);
      const wallet = await deps.wallet(tx, userId);
      if (!wallet) return out;
      await tx.walletLedgerEntry.create({
        data: {
          walletId: wallet.id, currency: 'lc', delta: BigInt(0), balanceAfter: BigInt(Number(wallet.lc ?? 0)),
          reasonCode: TRAINING_DAY_REASON, source: 'gameplay', idempotencyKey: key,
          // no `source`: which kind of training (a Mirror set, a coach session) stays in its own rows, never copied to the ledger
          metadata: { day, xp, ...(programToday ? { programDay: true } : {}) },
        },
      });
      if (xp > 0) await tx.playerProfile.update({ where: { userId }, data: { xp: { increment: xp } } });
      return { ...out, xp, ticked: true };
    });
  } catch (e) {
    if (isUnique(e)) return out;   // another call filed today's tick a moment ago: its XP is the day's
    throw e;
  }
}

/** Training-day XP already paid today (UTC day, the cap's day), for the cap's sum. */
export async function trainingXpSince(db: Db, userId: string, since: Date): Promise<number> {
  const rows: Array<{ metadata: unknown }> = await db.walletLedgerEntry.findMany({
    where: { wallet: { playerId: userId }, reasonCode: TRAINING_DAY_REASON, createdAt: { gte: since } }, select: { metadata: true }, take: 8,
  }).catch(() => []);
  let xp = 0;
  for (const r of rows) {
    const v = (r.metadata && typeof r.metadata === 'object' ? (r.metadata as { xp?: unknown }).xp : 0);
    if (typeof v === 'number' && Number.isFinite(v)) xp += v;
  }
  return xp;
}
