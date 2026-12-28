// lib/group-sessions-8/webhook.ts — Signed Stripe webhook fulfillment for group_spot passes (B-1, B-2, C-8, C-9, C-10).
// Strict currency === 'usd', session id & amount match, guarded expired/full-refund release, and in-transaction pass re-read under slot locks.

import type Stripe from 'stripe';
import type { RawDb, TxDb } from '@/lib/group-booking/store';
import { adultOnly, type AdultGateDb } from './adultGate';
import { clampOnlineCapacity, releaseHeldPassSeats, releasePassSeats, SPOT_SQL } from './spots';

export type GroupSpotWebhookDb = TxDb & AdultGateDb;

export type GroupSpotWebhookOutcome =
  | 'confirmed'
  | 'already'
  | 'refund_due'
  | 'expired'
  | 'refunded'
  | 'pending'
  | 'rejected'
  | 'noop';

type Meta = Record<string, string>;

function readMeta(obj: unknown): Meta {
  if (!obj || typeof obj !== 'object') return {};
  const m = (obj as { metadata?: unknown }).metadata;
  if (!m || typeof m !== 'object') return {};
  const out: Meta = {};
  for (const [k, v] of Object.entries(m as Record<string, unknown>)) {
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

export function isGroupSpotMeta(obj: unknown): { groupPassId: string; meta: Meta } | null {
  const meta = readMeta(obj);
  if (meta.kind !== 'group_spot' || !meta.groupPassId) return null;
  return { groupPassId: meta.groupPassId, meta };
}

const WH_SQL = {
  passForWebhook: `SELECT p."id", p."groupId", p."userId", p."priceCents", p."status", p."paidAt", p."holdExpiresAt", p."stripeCheckoutId", g."maxSeats" FROM "GroupPass" p JOIN "GroupClass" g ON g."id" = p."groupId" WHERE p."id" = $1 LIMIT 1`,
  seatsForPass: `SELECT "id", "slotKey", "seat", "status" FROM "GroupSeat" WHERE "passId" = $1 ORDER BY "slotKey" ASC`,
  confirmPass: `UPDATE "GroupPass" SET "status" = 'active', "paidAt" = $2 WHERE "id" = $1 AND "status" = 'held'`,
  confirmSeats: `UPDATE "GroupSeat" SET "status" = 'booked' WHERE "passId" = $1 AND "status" = 'held'`,
  reallocateSeat: `UPDATE "GroupSeat" SET "seat" = $2, "status" = 'booked' WHERE "id" = $1`,
  confirmLatePass: `UPDATE "GroupPass" SET "status" = 'active', "paidAt" = $2 WHERE "id" = $1 AND "status" IN ('held', 'expired')`,
  markRefundDuePass: `UPDATE "GroupPass" SET "status" = 'refund_due', "paidAt" = $2 WHERE "id" = $1 AND "status" IN ('held', 'expired')`,
  markRefundDueSeats: `UPDATE "GroupSeat" SET "status" = 'refund_due', "seat" = NULL WHERE "passId" = $1`,
} as const;

type Row = Record<string, unknown>;

export async function handleGroupSpotWebhook(
  db: GroupSpotWebhookDb,
  event: Stripe.Event,
  now: Date = new Date(),
): Promise<GroupSpotWebhookOutcome> {
  const obj = event.data.object;
  const hit = isGroupSpotMeta(obj);
  if (!hit) return 'noop';

  // B-2: guard checkout.session.expired with session.id === storedCheckoutId AND conditional status === 'held'
  if (event.type === 'checkout.session.expired') {
    const session = obj as Stripe.Checkout.Session;
    const rows = await db.$queryRawUnsafe<Row[]>(WH_SQL.passForWebhook, hit.groupPassId);
    const raw = rows[0];
    if (!raw) return 'noop';
    const storedCheckoutId = raw.stripeCheckoutId ? String(raw.stripeCheckoutId) : null;
    if (!storedCheckoutId || session.id !== storedCheckoutId) return 'rejected';
    if (String(raw.status) !== 'held') return 'noop';
    const released = await releaseHeldPassSeats(db, hit.groupPassId, now);
    return released ? 'expired' : 'noop';
  }

  // B-2: charge.refunded releases seats ONLY on a full refund (never revokes enrollment on a partial refund)
  if (event.type === 'charge.refunded') {
    const charge = obj as Stripe.Charge;
    const isFullRefund =
      charge.refunded === true ||
      (typeof charge.amount === 'number' &&
        charge.amount > 0 &&
        typeof charge.amount_refunded === 'number' &&
        charge.amount_refunded >= charge.amount);
    if (!isFullRefund) return 'noop';
    await releasePassSeats(db, hit.groupPassId, 'refunded', now);
    return 'refunded';
  }

  if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') {
    return 'noop';
  }

  const session = obj as Stripe.Checkout.Session;
  if (session.payment_status !== 'paid') return 'pending';

  // B-1: fail closed on missing or non-USD currency
  const currency = String(session.currency ?? '').toLowerCase();
  if (currency !== 'usd') return 'rejected';

  const preRows = await db.$queryRawUnsafe<Row[]>(WH_SQL.passForWebhook, hit.groupPassId);
  const pre = preRows[0];
  if (!pre) return 'rejected';

  const passId = String(pre.id);
  const userId = String(pre.userId);
  const priceCents = Number(pre.priceCents);
  const storedCheckoutId = pre.stripeCheckoutId ? String(pre.stripeCheckoutId) : null;
  if (!storedCheckoutId || session.id !== storedCheckoutId) return 'rejected';
  if (typeof session.amount_total !== 'number' || session.amount_total !== priceCents) return 'rejected';

  const age = await adultOnly(db, userId, now);
  if (!age.ok) {
    await db.$transaction(async (tx: RawDb) => {
      await tx.$executeRawUnsafe(WH_SQL.markRefundDuePass, passId, now);
      await tx.$executeRawUnsafe(WH_SQL.markRefundDueSeats, passId);
    });
    return 'refund_due';
  }

  // B-2: acquire slot advisory locks first, then re-read GroupPass inside the transaction to eliminate concurrent webhook races.
  return await db.$transaction(async (tx: RawDb) => {
    const passSeats = await tx.$queryRawUnsafe<Row[]>(WH_SQL.seatsForPass, passId);
    const keys = [...new Set(passSeats.map((s) => String(s.slotKey)))].sort();
    for (const k of keys) await tx.$queryRawUnsafe(SPOT_SQL.lockSlot, k);

    const lockedRows = await tx.$queryRawUnsafe<Row[]>(WH_SQL.passForWebhook, passId);
    const raw = lockedRows[0];
    if (!raw) return 'rejected' as const;

    const status = String(raw.status);
    const paidAt = raw.paidAt ? new Date(String(raw.paidAt)) : null;
    const holdExpiresAt = raw.holdExpiresAt ? new Date(String(raw.holdExpiresAt)) : null;
    const maxSeats = clampOnlineCapacity(Number(raw.maxSeats ?? 8));

    if (status === 'active' && paidAt) return 'already' as const;

    const holdStillLive = status === 'held' && (!holdExpiresAt || holdExpiresAt.getTime() >= now.getTime());
    if (holdStillLive) {
      const updated = await tx.$executeRawUnsafe(WH_SQL.confirmPass, passId, now);
      if (Number(updated) === 0) return 'already' as const;
      await tx.$executeRawUnsafe(WH_SQL.confirmSeats, passId);
      return 'confirmed' as const;
    }

    await tx.$executeRawUnsafe(SPOT_SQL.expireStaleSeats, keys, now);
    const used = new Map<string, Set<number>>();
    for (const r of await tx.$queryRawUnsafe<Row[]>(SPOT_SQL.liveSeatsInSlots, keys, now)) {
      const k = String(r.slotKey);
      (used.get(k) ?? used.set(k, new Set()).get(k)!).add(Number(r.seat));
    }

    const allocations: { id: string; seat: number }[] = [];
    for (const s of passSeats) {
      const k = String(s.slotKey);
      const taken = used.get(k) ?? new Set<number>();
      let n = 1;
      while (taken.has(n)) n++;
      if (n > maxSeats) {
        await tx.$executeRawUnsafe(WH_SQL.markRefundDuePass, passId, now);
        await tx.$executeRawUnsafe(WH_SQL.markRefundDueSeats, passId);
        return 'refund_due' as const;
      }
      taken.add(n);
      used.set(k, taken);
      allocations.push({ id: String(s.id), seat: n });
    }

    for (const a of allocations) {
      await tx.$executeRawUnsafe(WH_SQL.reallocateSeat, a.id, a.seat);
    }
    await tx.$executeRawUnsafe(WH_SQL.confirmLatePass, passId, now);
    return 'confirmed' as const;
  });
}
