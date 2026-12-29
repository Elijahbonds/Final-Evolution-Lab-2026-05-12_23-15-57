// lib/group-sessions-8/spots.ts — Atomic per-spot capacity (1..8) and 30-minute checkout holds.
// Enforces C-7 (duplicate same-user check inside the advisory-locked transaction) and C-9 (stale hold sweep & conditional release).

import { randomUUID } from 'node:crypto';
import type { RawDb, TxDb, PassWant, SeatWant } from '@/lib/group-booking/store';
import { groupSessions8Failed, groupSessions8Ready } from './probe';

export const ONLINE_MAX_ATHLETES = 8;
export const HOLD_MINUTES = 30;
export const HOLD_MS = HOLD_MINUTES * 60_000;

export function clampOnlineCapacity(maxSeats: number): number {
  if (!Number.isFinite(maxSeats)) return ONLINE_MAX_ATHLETES;
  return Math.max(1, Math.min(Math.floor(maxSeats), ONLINE_MAX_ATHLETES));
}

type Row = Record<string, unknown>;
const str = (v: unknown) => String(v ?? '');

// (pg_advisory_xact_lock returns void, which Prisma cannot deserialize in $queryRaw: select a constant FROM it, as
// lib/group-booking/store.ts SQL.lockSlot does. A plain SELECT of it throws on a real database; a test double does not see it.)
export const SPOT_SQL = {
  lockSlot: `SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext($1))`,
  expireStaleSeats: `UPDATE "GroupSeat" s SET "status" = 'expired', "seat" = NULL FROM "GroupPass" p WHERE s."passId" = p."id" AND s."slotKey" = ANY($1::text[]) AND s."status" = 'held' AND p."holdExpiresAt" IS NOT NULL AND p."holdExpiresAt" < $2`,
  expireStalePasses: `UPDATE "GroupPass" SET "status" = 'expired' WHERE "status" = 'held' AND "holdExpiresAt" IS NOT NULL AND "holdExpiresAt" < $1 AND "id" IN (SELECT DISTINCT "passId" FROM "GroupSeat" WHERE "slotKey" = ANY($2::text[]))`,
  existingUserSeatInSlots: `SELECT s."passId", s."slotKey", s."status", p."holdExpiresAt", p."stripeCheckoutId" FROM "GroupSeat" s LEFT JOIN "GroupPass" p ON p."id" = s."passId" WHERE s."userId" = $1 AND s."slotKey" = ANY($2::text[]) AND (s."status" IN ('booked', 'present', 'missed') OR (s."status" = 'held' AND (p."holdExpiresAt" IS NULL OR p."holdExpiresAt" >= $3))) LIMIT 1`,
  liveSeatsInSlots: `SELECT s."slotKey", s."seat" FROM "GroupSeat" s LEFT JOIN "GroupPass" p ON p."id" = s."passId" WHERE s."slotKey" = ANY($1::text[]) AND s."seat" IS NOT NULL AND (s."status" IN ('booked', 'present', 'missed') OR (s."status" = 'held' AND (p."holdExpiresAt" IS NULL OR p."holdExpiresAt" >= $2)))`,
  insertHeldPass: `INSERT INTO "GroupPass" ("id", "groupId", "userId", "kind", "sessions", "startWeek", "windowEnd", "priceCents", "payMode", "status", "holdExpiresAt") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'held', $10)`,
  insertHeldSeat: `INSERT INTO "GroupSeat" ("id", "slotKey", "seat", "groupId", "gymId", "userId", "passId", "date", "startsAt", "kind", "makeupForId", "status") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'held')`,
  releaseHeldSeats: `UPDATE "GroupSeat" SET "status" = 'expired', "seat" = NULL WHERE "passId" = $1 AND "status" = 'held'`,
  expireHeldPass: `UPDATE "GroupPass" SET "status" = 'expired' WHERE "id" = $1 AND "status" = 'held'`,
  releasePassSeats: `UPDATE "GroupSeat" SET "status" = $2, "seat" = NULL WHERE "passId" = $1`,
  updatePassStatus: `UPDATE "GroupPass" SET "status" = $2 WHERE "id" = $1`,
} as const;

export type TakeHoldResult =
  | { ok: true; passId: string; seatIds: string[]; holdExpiresAt: Date; reused?: boolean; stripeCheckoutId?: string | null }
  | { ok: false; reason: 'full' | 'already_booked' | 'not_ready' | 'failed'; existingPassId?: string };

export async function takeSeatsHold(
  db: TxDb,
  want: { pass: PassWant; userId: string; seats: SeatWant[]; max: number },
  now: Date = new Date(),
): Promise<TakeHoldResult> {
  const nowMs = now.getTime();
  if (!(await groupSessions8Ready(db, nowMs))) return { ok: false, reason: 'not_ready' };
  const cap = clampOnlineCapacity(want.max);
  const holdExpiresAt = new Date(nowMs + HOLD_MS);
  try {
    return await db.$transaction(async (tx: RawDb) => {
      const keys = [...new Set(want.seats.map((s) => s.slotKey))].sort();
      for (const k of keys) await tx.$queryRawUnsafe(SPOT_SQL.lockSlot, k);

      await tx.$executeRawUnsafe(SPOT_SQL.expireStaleSeats, keys, now);
      await tx.$executeRawUnsafe(SPOT_SQL.expireStalePasses, now, keys);

      const dupRows = await tx.$queryRawUnsafe<Row[]>(SPOT_SQL.existingUserSeatInSlots, want.userId, keys, now);
      if (dupRows.length > 0) {
        const dup = dupRows[0];
        const dupStatus = str(dup.status);
        const dupPassId = str(dup.passId);
        if (dupStatus === 'held') {
          const exp = dup.holdExpiresAt ? new Date(String(dup.holdExpiresAt)) : holdExpiresAt;
          return {
            ok: true as const,
            passId: dupPassId,
            seatIds: [],
            holdExpiresAt: exp,
            reused: true,
            stripeCheckoutId: dup.stripeCheckoutId ? str(dup.stripeCheckoutId) : null,
          };
        }
        return { ok: false as const, reason: 'already_booked' as const, existingPassId: dupPassId };
      }

      const used = new Map<string, Set<number>>();
      for (const r of await tx.$queryRawUnsafe<Row[]>(SPOT_SQL.liveSeatsInSlots, keys, now)) {
        const k = str(r.slotKey);
        (used.get(k) ?? used.set(k, new Set()).get(k)!).add(Number(r.seat));
      }

      const numbers: number[] = [];
      for (const s of want.seats) {
        const taken = used.get(s.slotKey) ?? new Set<number>();
        let n = 1;
        while (taken.has(n)) n++;
        if (n > cap) return { ok: false as const, reason: 'full' as const };
        taken.add(n);
        used.set(s.slotKey, taken);
        numbers.push(n);
      }

      const passId = randomUUID();
      const p = want.pass;
      await tx.$executeRawUnsafe(
        SPOT_SQL.insertHeldPass,
        passId,
        p.groupId,
        p.userId,
        p.kind,
        p.sessions,
        p.startWeek,
        p.windowEnd,
        p.priceCents,
        p.payMode,
        holdExpiresAt,
      );

      const seatIds: string[] = [];
      for (let i = 0; i < want.seats.length; i++) {
        const s = want.seats[i];
        const id = randomUUID();
        await tx.$executeRawUnsafe(
          SPOT_SQL.insertHeldSeat,
          id,
          s.slotKey,
          numbers[i],
          s.groupId,
          s.gymId,
          want.userId,
          passId,
          s.date,
          s.startsAt,
          s.kind,
          s.makeupForId,
        );
        seatIds.push(id);
      }
      return { ok: true as const, passId, seatIds, holdExpiresAt };
    });
  } catch (e) {
    groupSessions8Failed('group_spot_hold_failed', e, nowMs);
    return { ok: false, reason: 'failed' };
  }
}

/** Conditionally expire ONLY a still-held pass (B-2: never wipes an already-paid active pass). */
export async function releaseHeldPassSeats(db: TxDb, passId: string, now: Date = new Date()): Promise<boolean> {
  const nowMs = now.getTime();
  if (!(await groupSessions8Ready(db, nowMs))) return false;
  try {
    return await db.$transaction(async (tx: RawDb) => {
      const updated = await tx.$executeRawUnsafe(SPOT_SQL.expireHeldPass, passId);
      if (Number(updated) === 0) return false;
      await tx.$executeRawUnsafe(SPOT_SQL.releaseHeldSeats, passId);
      return true;
    });
  } catch (e) {
    groupSessions8Failed('group_spot_expire_failed', e, nowMs);
    return false;
  }
}

/** Release seats (seat = NULL) and update pass status on cancel or verified full refund (C-9). */
export async function releasePassSeats(
  db: TxDb,
  passId: string,
  nextStatus: 'cancelled' | 'refunded',
  now: Date = new Date(),
): Promise<boolean> {
  const nowMs = now.getTime();
  if (!(await groupSessions8Ready(db, nowMs))) return false;
  try {
    await db.$transaction(async (tx: RawDb) => {
      await tx.$executeRawUnsafe(SPOT_SQL.releasePassSeats, passId, nextStatus);
      await tx.$executeRawUnsafe(SPOT_SQL.updatePassStatus, passId, nextStatus);
    });
    return true;
  } catch (e) {
    groupSessions8Failed('group_spot_release_failed', e, nowMs);
    return false;
  }
}
