// lib/group-sessions-8/checkout.ts — Per-spot checkout route handler (B-1, C-8, C-9, C-10).
// Locks per passId against concurrent double-checkout, chooses package & exact price server-side,
// passes metadata (Checkout Session + payment_intent_data) and expires_at >= 30 min, and reuses existing live Checkout.

import type { RawDb, TxDb } from '@/lib/group-booking/store';
import { connectGate } from '@/lib/coach-business/connect';
import { groupConfig } from '@/lib/group-booking/config';
import { adultOnly, type AdultGateDb } from './adultGate';
import { groupOnlineSessionsOn, groupSpotCheckoutOn } from './flags';
import { groupSessions8Ready } from './probe';
import { HOLD_MS } from './spots';

export type SpotCheckoutDb = TxDb & AdultGateDb;

export interface GroupSpotPassRow {
  id: string;
  groupId: string;
  userId: string;
  kind: 'drop_in' | 'package' | 'full';
  priceCents: number;
  status: string;
  holdExpiresAt: Date | null;
  stripeCheckoutId: string | null;
  saleId: string | null;
}

export interface SpotCheckoutLauncher {
  start(args: {
    packageId: string;
    userId: string;
    priceCents: number;
    kind: GroupSpotPassRow['kind'];
    termsAccepted: boolean;
    termsVersion: string;
    expiresAtEpochSec: number;
    metadata: Record<string, string>;
  }): Promise<{ ok: true; checkoutSessionId: string; url: string; saleId: string | null } | { ok: false; status: number; error: string }>;
  existingUrl(checkoutSessionId: string): Promise<string | null>;
}

const CHECKOUT_SQL = {
  lockPass: `SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext('group_pass:' || $1))`,
  passById: `SELECT "id", "groupId", "userId", "kind", "priceCents", "status", "holdExpiresAt", "stripeCheckoutId", "saleId" FROM "GroupPass" WHERE "id" = $1 LIMIT 1`,
  saveCheckout: `UPDATE "GroupPass" SET "stripeCheckoutId" = $2, "saleId" = $3 WHERE "id" = $1 AND "status" = 'held' AND "stripeCheckoutId" IS NULL`,
} as const;

export function onlinePackageIdForKind(kind: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const clean = (k: string) => {
    const v = (env[k] ?? '').trim();
    return v ? v : null;
  };
  if (kind === 'drop_in') return clean('GROUP_ONLINE_DROP_IN_PACKAGE_ID');
  if (kind === 'package') return clean('GROUP_ONLINE_PACKAGE_PACKAGE_ID');
  if (kind === 'full') return clean('GROUP_ONLINE_FULL_PACKAGE_ID') ?? clean('GROUP_ONLINE_PACKAGE_PACKAGE_ID');
  return null;
}

export function expectedPriceCentsForKind(kind: string, env: NodeJS.ProcessEnv = process.env): number | null {
  const cfg = groupConfig(env);
  if (kind === 'drop_in') return cfg.dropInCents;
  if (kind === 'package') return cfg.packageCents;
  if (kind === 'full') return cfg.packageCents * 2;
  return null;
}

export interface CheckoutRes {
  status: number;
  body: Record<string, unknown>;
}

export async function startGroupSpotCheckout(
  db: SpotCheckoutDb,
  userId: string | null,
  body: unknown,
  launcher: SpotCheckoutLauncher,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<CheckoutRes> {
  if (!groupOnlineSessionsOn(env) || !groupSpotCheckoutOn(env)) {
    return { status: 404, body: { error: 'not_found' } };
  }
  if (!userId) return { status: 401, body: { error: 'unauthorized' } };
  if (!(await groupSessions8Ready(db, now.getTime()))) {
    return { status: 503, body: { error: 'group_booking_not_ready' } };
  }
  const age = await adultOnly(db, userId, now);
  if (!age.ok) return { status: age.status, body: { error: age.error, message: age.message } };

  const gate = connectGate(env);
  if (!gate.ok) return { status: 503, body: { error: 'payments_not_ready' } };

  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const passId = typeof b.passId === 'string' ? b.passId.trim() : '';
  const termsAccepted = b.termsAccepted === true;
  const termsVersion = typeof b.termsVersion === 'string' ? b.termsVersion.trim() : '';
  if (!passId) return { status: 400, body: { error: 'pass_id_required' } };
  if (!termsAccepted || !termsVersion) return { status: 400, body: { error: 'terms_required' } };

  // B-1: serialize checkout creation per passId with an advisory transaction lock so concurrent clicks never create two Stripe sessions.
  return await db.$transaction(async (tx: RawDb): Promise<CheckoutRes> => {
    await tx.$queryRawUnsafe(CHECKOUT_SQL.lockPass, passId);
    const rows = await tx.$queryRawUnsafe<Record<string, unknown>[]>(CHECKOUT_SQL.passById, passId);
    const raw = rows[0];
    if (!raw || String(raw.userId) !== userId) return { status: 404, body: { error: 'not_found' } };

    const pass: GroupSpotPassRow = {
      id: String(raw.id),
      groupId: String(raw.groupId),
      userId: String(raw.userId),
      kind: String(raw.kind) as GroupSpotPassRow['kind'],
      priceCents: Number(raw.priceCents),
      status: String(raw.status),
      holdExpiresAt: raw.holdExpiresAt ? new Date(String(raw.holdExpiresAt)) : null,
      stripeCheckoutId: raw.stripeCheckoutId ? String(raw.stripeCheckoutId) : null,
      saleId: raw.saleId ? String(raw.saleId) : null,
    };

    if (pass.status !== 'held' || !pass.holdExpiresAt || pass.holdExpiresAt.getTime() <= now.getTime()) {
      return { status: 409, body: { error: 'hold_expired' } };
    }

    if (pass.stripeCheckoutId) {
      const url = await launcher.existingUrl(pass.stripeCheckoutId);
      return {
        status: 200,
        body: { ok: true, reused: true, checkoutSessionId: pass.stripeCheckoutId, saleId: pass.saleId, ...(url ? { url } : {}) },
      };
    }

    const remainingMs = pass.holdExpiresAt.getTime() - now.getTime();
    if (remainingMs < HOLD_MS - 60_000) {
      return { status: 409, body: { error: 'hold_window_too_short' } };
    }

    const packageId = onlinePackageIdForKind(pass.kind, env);
    const expectedPrice = expectedPriceCentsForKind(pass.kind, env);
    if (!packageId || expectedPrice === null || pass.priceCents !== expectedPrice) {
      return { status: 409, body: { error: 'package_not_configured' } };
    }

    const expiresAtEpochSec = Math.floor(Math.max(pass.holdExpiresAt.getTime(), now.getTime() + HOLD_MS) / 1000);
    const started = await launcher.start({
      packageId,
      userId,
      priceCents: expectedPrice,
      kind: pass.kind,
      termsAccepted,
      termsVersion,
      expiresAtEpochSec,
      metadata: {
        kind: 'group_spot',
        groupPassId: pass.id,
        groupId: pass.groupId,
        userId,
        expectedCents: String(expectedPrice),
      },
    });
    if (!started.ok) return { status: started.status, body: { error: started.error } };

    await tx.$executeRawUnsafe(CHECKOUT_SQL.saveCheckout, pass.id, started.checkoutSessionId, started.saleId);
    return {
      status: 201,
      body: { ok: true, checkoutSessionId: started.checkoutSessionId, url: started.url, saleId: started.saleId },
    };
  });
}
