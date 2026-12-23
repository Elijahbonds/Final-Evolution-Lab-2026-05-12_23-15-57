/**
 * lib/lift/lift.ts — LIFTS: moments another person trained or played because of you (lane/rewards-b, bundle L6; rewards plan R18,
 * R19; owner 2026-12-17, "lift others up", rw6). Lifts are COUNTED, never paid: no Lab Credits, coins, shards or XP, so nobody farms
 * friends (plan 3.6).
 *
 *   friends       a friend you brought finished week one (the existing REFERRAL_WEEK_ONE row: lib/rewards/friendsLadder.ts
 *                 friendsFinishedWeekOne). VERIFIED ADULTS ONLY: for anyone else nothing of theirs is read and the count is 0.
 *   squadDays     a day your squad's friend streak held (every member did the daily drill; two or more members), at most one a day
 *                 across your squads, in the squad streak's own read window (STREAK_LOOKBACK_DAYS). Teens' squads count for the
 *                 teen's OWN board only.
 *   clientWeeks   a client of yours (CoachingProgram.coachId) finished a training week (3 of their coach sessions on 3 Pacific days
 *                 in a Monday-to-Sunday week), each client-week once, in the last LIFT_CLIENT_WEEKS weeks. Only the sessions the coach
 *                 already sees (their own programs' ClientSession rows): no Mirror, drill or program row of a client is read.
 *
 * TWO AUDIENCES.
 *   'self'    the player's own board (GET /api/lift, the profile, the ship's wings).
 *   'public'  rw6: a coach's count on their public card, opt-in, behind rewards.liftPublicCoach (1: the owner approved the privacy
 *             sentence, 2026-12-22). A public read is clientWeeks only, NEVER a youth's: a lifter who is not a verified adult answers null, and a
 *             client who is not a verified adult (unknown age = youth) is left out of the count.
 * Counts only: no names, no days, no numbers from a row leave this file.
 */
import { verifiedAdult } from '@/lib/privacy/verifiedAdult';
import { isVerifiedAdultAccount, type ReferralDb } from '@/lib/social/challenge-referral';
import { friendsFinishedWeekOne } from '@/lib/rewards/friendsLadder';
import { ptDay } from '@/lib/wallet/dailyKey';
import { weekStartOf, TRAINING_WEEK_DAYS } from '@/lib/training-day/core';
import { liftOn, liftPublicCoachOn } from '@/lib/rewards/switches';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

/** Weeks back a coach's client weeks are counted. (new; the ship's top wing tier is 15 lifts) */
export const LIFT_CLIENT_WEEKS = 52;
/** Rows read for client weeks (a coach's sessions over a year; more is cut, which can only under-count). */
export const LIFT_CLIENT_ROWS = 3000;

export interface Lifts { friends: number; squadDays: number; clientWeeks: number; total: number }
export const NO_LIFTS: Lifts = { friends: 0, squadDays: 0, clientWeeks: 0, total: 0 };

const sum = (l: Omit<Lifts, 'total'>): Lifts => ({ ...l, total: l.friends + l.squadDays + l.clientWeeks });

// ── pure ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Client weeks: distinct (client, Monday) pairs with TRAINING_WEEK_DAYS or more Pacific days of finished sessions. */
export function clientWeekCount(rows: readonly { clientId: string; completedAt: Date | string | null }[], allowed?: ReadonlySet<string>): number {
  const per = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!r.completedAt || !r.clientId || (allowed && !allowed.has(r.clientId))) continue;
    const t = new Date(r.completedAt);
    if (!Number.isFinite(t.getTime())) continue;
    const day = ptDay(t);
    const k = `${r.clientId}|${weekStartOf(day)}`;
    (per.get(k) ?? per.set(k, new Set()).get(k)!).add(day);
  }
  let n = 0;
  for (const s of per.values()) if (s.size >= TRAINING_WEEK_DAYS) n += 1;
  return n;
}

export interface SquadFacts { createdAt: number; members: readonly { userId: string; joinedAt: number }[] }

/** Squad days: the Pacific days (of `days`) on which at least one of the squads had every member (joined by that day's end, two or
 *  more of them) do the drill. One a day however many squads held. `dayEnd(day)` is that Pacific day's end in ms. */
export function squadLiftDays(squads: readonly SquadFacts[], drillDays: Readonly<Record<string, readonly string[]>>, days: readonly string[], dayEnd: (day: string) => number): string[] {
  const did = (u: string, d: string) => (drillDays[u] ?? []).includes(d);
  return days.filter((d) => squads.some((s) => {
    if (dayEnd(d) <= s.createdAt) return false;
    const there = s.members.filter((m) => m.joinedAt < dayEnd(d));
    return there.length >= 2 && there.every((m) => did(m.userId, d));
  }));
}

// ── server ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function dobYearOf(db: Db, userId: string): Promise<number | null> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { dobYear: true } }).catch(() => null);
  return typeof u?.dobYear === 'number' ? u.dobYear : null;
}

/** Client weeks for a coach. `publicRead`: verified-adult clients only (the ages are read first; unknown = youth = left out). */
export async function readClientWeeks(db: Db, coachId: string, now: Date, publicRead: boolean): Promise<number> {
  const since = new Date(now.getTime() - LIFT_CLIENT_WEEKS * 7 * 86_400_000);
  const rows: Array<{ clientId: string; completedAt: Date | null }> = await db.clientSession.findMany({
    where: { program: { coachId }, completedAt: { gte: since, lte: now } },
    select: { clientId: true, completedAt: true }, orderBy: { completedAt: 'desc' }, take: LIFT_CLIENT_ROWS,
  }).catch(() => []);
  if (!rows.length) return 0;
  if (!publicRead) return clientWeekCount(rows);
  const ids = [...new Set(rows.map((r) => r.clientId))];
  const users: Array<{ id: string; dobYear: number | null }> = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, dobYear: true } }).catch(() => []);
  const adults = new Set(users.filter((u) => verifiedAdult(u.dobYear)).map((u) => u.id));
  return clientWeekCount(rows, adults);
}

export interface SquadReader {
  /** The player's squads with their members (lib/groups/store myGroups + members); null when the group tables are not there. */
  squads: (userId: string, now: Date) => Promise<SquadFacts[] | null>;
  /** userId → the Pacific days of `days` they did the daily drill (the drill's ledger keys). */
  drillDays: (userIds: string[], days: string[]) => Promise<Record<string, string[]>>;
  /** The last n Pacific days, today included, and a day's end in ms (lib/groups/week). */
  lastDays: (now: Date, n: number) => string[];
  dayEnd: (day: string) => number;
  lookbackDays: number;
}

export async function readSquadDays(userId: string, now: Date, r: SquadReader): Promise<number> {
  const squads = await r.squads(userId, now).catch(() => null);
  if (!squads?.length) return 0;
  const days = r.lastDays(now, r.lookbackDays);
  const ids = [...new Set(squads.flatMap((s) => s.members.map((m) => m.userId)))];
  const drill = await r.drillDays(ids, days).catch(() => ({}));
  return squadLiftDays(squads, drill, days, r.dayEnd).length;
}

/** The player's OWN Lifted board (rewards.lift). Off: nothing read, all zero. */
export async function readOwnLifts(db: Db, userId: string, now: Date, opts: { on?: () => boolean; squads?: SquadReader } = {}): Promise<Lifts> {
  if (!(opts.on ?? liftOn)()) return NO_LIFTS;
  // the referral half is a verified adult's only: the age is read first, and for anyone else no referral row is read
  const adult = await isVerifiedAdultAccount(db as ReferralDb, userId);
  const [friends, squadDays, clientWeeks] = await Promise.all([
    adult ? friendsFinishedWeekOne(db, userId).catch(() => 0) : Promise.resolve(0),
    opts.squads ? readSquadDays(userId, now, opts.squads) : Promise.resolve(0),
    readClientWeeks(db, userId, now, false),
  ]);
  return sum({ friends, squadDays, clientWeeks });
}

// ── rw6: a coach's public count, opt-in ──────────────────────────────────────────────────────────────────────────────────

/** The coach's opt-in record: one zero-delta ledger row (no new table), its metadata { on } the current choice. */
export const LIFT_PUBLIC_REASON = 'LIFT_PUBLIC_OPTIN';
export const liftPublicKey = (coachId: string): string => `lift-public:${coachId}`;

export async function coachOptedIn(db: Db, coachId: string): Promise<boolean> {
  const row = await db.walletLedgerEntry.findUnique({ where: { idempotencyKey: liftPublicKey(coachId) }, select: { metadata: true } }).catch(() => null);
  return (row?.metadata as { on?: unknown } | null)?.on === true;
}

/** Set the coach's choice. Refused while rewards.liftPublicCoach is 0, and for anyone who is not a verified adult. */
export async function setCoachOptIn(
  db: Db, coachId: string, choice: boolean, now: Date,
  deps: { on?: () => boolean; wallet: (db: Db, userId: string) => Promise<{ id: string; lc?: bigint | number | null } | null> },
): Promise<{ ok: boolean; on: boolean; reason?: 'off' | 'not_adult' }> {
  if (!(deps.on ?? liftPublicCoachOn)()) return { ok: false, on: false, reason: 'off' };
  if (!verifiedAdult(await dobYearOf(db, coachId))) return { ok: false, on: false, reason: 'not_adult' };
  const key = liftPublicKey(coachId);
  const prior = await db.walletLedgerEntry.findUnique({ where: { idempotencyKey: key }, select: { id: true } });
  if (prior) {
    await db.walletLedgerEntry.update({ where: { idempotencyKey: key }, data: { metadata: { on: choice, at: now.toISOString() } } });
    return { ok: true, on: choice };
  }
  const wallet = await deps.wallet(db, coachId);
  if (!wallet) return { ok: false, on: false };
  try {
    await db.walletLedgerEntry.create({
      data: {
        walletId: wallet.id, currency: 'lc', delta: BigInt(0), balanceAfter: BigInt(Number(wallet.lc ?? 0)),
        reasonCode: LIFT_PUBLIC_REASON, source: 'gameplay', idempotencyKey: key, metadata: { on: choice, at: now.toISOString() },
      },
    });
  } catch (e) {
    if ((e as { code?: string })?.code !== 'P2002') throw e;
    await db.walletLedgerEntry.update({ where: { idempotencyKey: key }, data: { metadata: { on: choice, at: now.toISOString() } } });
  }
  return { ok: true, on: choice };
}

/**
 * rw6: the number a coach's public card may show, or null (show nothing). Null while rewards.liftPublicCoach is 0, unless the coach
 * opted in, and for a coach who is not a verified adult. Verified-adult clients only; a count, never a name.
 */
export async function publicCoachLifts(db: Db, coachId: string, now: Date, opts: { on?: () => boolean } = {}): Promise<number | null> {
  if (!(opts.on ?? liftPublicCoachOn)()) return null;
  if (!verifiedAdult(await dobYearOf(db, coachId))) return null;
  if (!(await coachOptedIn(db, coachId))) return null;
  return readClientWeeks(db, coachId, now, true);
}
