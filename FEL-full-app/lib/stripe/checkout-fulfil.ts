/**
 * lib/stripe/checkout-fulfil.ts — the fulfilment half of app/api/stripe/webhook/route.ts,
 * extracted unchanged so a second, server-verified path can run it (SEC-F4 NO-WEBHOOK):
 *
 *   - the signature-verified webhook calls fulfilCheckoutSession for
 *     `checkout.session.completed`, exactly as before;
 *   - POST /api/stripe/verify-session retrieves the session from Stripe itself
 *     (no webhook needed) and calls the same function once Stripe reports it paid.
 *
 * Idempotency is the schema's, not the caller's: Order.stripeSessionId is unique
 * (upserted), LedgerTransaction.idempotencyKey is unique (postTransaction returns the
 * prior row), and MarketplacePurchase is unique on (buyerId, listingId). BOTH the
 * webhook and the verify path fulfil under the session key `stripe-session:<id>`
 * (SEC-F4 follow-up 1 — the webhook used to key on the Stripe event id, which a
 * redelivery does not keep and the verify path never writes, so the same payment
 * could be booked twice), so webhook + verify = one grant.
 */

import type Stripe from 'stripe';
import { getStripe } from '@/lib/stripe';
import { PLATFORM_TAKE_RATE } from '@/lib/stripe';
import { coachFeeCents } from '@/lib/fees';
import { assertConserved } from '@/lib/store/split';
import { readCoachPlan } from '@/lib/coach-business/planServer';
import { platformFeePolicy } from '@/lib/coach-business/config';
import { prisma } from '@/lib/db';
import {
  ledgerCosmeticPurchase,
  ledgerMarketplaceSale,
} from '@/lib/stripe-helpers';
import { ledgerStudioCreditsGrant } from '@/lib/studio-credits';
import { isSubscriptionProduct, subscriptionEnded, subscriptionPeriodEnd } from '@/lib/stripe/basil-shapes';

/**
 * The grants a fulfilled checkout can produce. Mirrors the product branches below;
 * `subscription` also covers the FEL_COACH / FEL_FACILITY checkout keys, which all
 * write the entitlement under cfg.product. Nothing here is read from the client —
 * the caller passes the Stripe-retrieved session.
 */
export type CheckoutFulfilment =
  | { kind: 'subscription'; userId: string; product: string }
  | { kind: 'cosmetic'; userId: string; itemKey: string }
  | { kind: 'studio_credits'; userId: string; itemKey: string; credits: number }
  | { kind: 'coach_program'; userId: string; listingId: string }
  | { kind: 'marketplace'; userId: string; listingId: string }
  | { kind: 'none' };

/**
 * Fulfil a PAID checkout session: Order + ledger + entitlement, per metadata.product.
 * Idempotent per session — a second call (reload, verify-after-webhook) upserts the
 * same Order, dedupes the ledger rows, and upserts the same entitlement.
 *
 * The CALLER decides the session is paid and belongs to the user (the webhook: a
 * signature-verified checkout.session.completed; verify-session: a Stripe retrieve
 * reporting payment_status 'paid'). Callers pass `meta` only when they retrieved
 * the session with metadata expansion explicitly disabled; normally it is read off
 * the session itself.
 */
export async function fulfilCheckoutSession(
  session: Stripe.Checkout.Session,
  idempotencyKey: string,
  metaOverride?: Record<string, string>,
): Promise<CheckoutFulfilment> {
  const meta = metaOverride ?? session.metadata ?? {};
  const userId = meta.userId;
  if (!userId) { console.warn('[webhook] checkout.session.completed missing userId'); return { kind: 'none' }; }

  const product = meta.product;

  // LAUNCH-SALES B-W2: FEL_COACH and FEL_FACILITY are subscriptions too. They used to fall through this branch, so
  // their checkout wrote no Order and no Subscription row, and isCoachUser/isFacilityUser never saw the purchase.
  if (isSubscriptionProduct(product)) {
    // Subscription — the subscription object is created by Stripe.
    // We'll get details from invoice.paid for the ledger entry.
    // Here we just create the Order record.
    await prisma.order.upsert({
      where: { stripeSessionId: session.id },
      update: await paidUnlessRefunded(prisma, session.id),
      create: {
        userId,
        stripeSessionId: session.id,
        type: 'SUBSCRIPTION',
        amount: session.amount_total ?? 0,
        status: 'PAID',
        metadata: meta,
      },
    });

    // Create Subscription record from the stripe subscription
    if (session.subscription) {
      const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription.id;
      const stripe = getStripe();
      const stripeSub = await stripe.subscriptions.retrieve(subId);
      // LAUNCH-SALES B-W3: basil moved current_period_end onto the subscription ITEMS. The old top-level read gave
      // `new Date(NaN)`, which Prisma refuses ("Provided Date object is invalid"), so the upsert threw after the
      // Order was written: the webhook 500'd on every retry and the buyer never got FEL Pro. Unknown -> not written.
      const periodEnd = subscriptionPeriodEnd(stripeSub);
      // Stripe's own status decides: a subscription Stripe has ended (a refund cancels it, lib/stripe/refund-revoke.ts)
      // is never re-opened by a replayed checkout event or a reloaded success page.
      const status = subscriptionEnded(stripeSub) ? 'CANCELED' as const : 'ACTIVE' as const;
      await prisma.subscription.upsert({
        where: { stripeSubscriptionId: subId },
        update: {
          status,
          stripePriceId: stripeSub.items.data[0]?.price?.id ?? '',
          ...(periodEnd ? { currentPeriodEnd: periodEnd } : {}),
        },
        create: {
          userId,
          stripeSubscriptionId: subId,
          stripePriceId: stripeSub.items.data[0]?.price?.id ?? '',
          product,
          status,
          currentPeriodEnd: periodEnd,
        },
      });
    }
    return { kind: 'subscription', userId, product };
  }

  if (product === 'COSMETIC') {
    const itemKey = meta.itemKey ?? '';
    await prisma.$transaction(async (tx: any) => {
      await tx.order.upsert({
        where: { stripeSessionId: session.id },
        update: await paidUnlessRefunded(tx, session.id),
        create: {
          userId,
          stripeSessionId: session.id,
          type: 'COSMETIC',
          amount: session.amount_total ?? 0,
          status: 'PAID',
          itemKey,
          metadata: meta,
        },
      });
      // Ledger: EXTERNAL → PLATFORM_REVENUE
      await ledgerCosmeticPurchase(tx, {
        userId,
        amountCents: session.amount_total ?? 0,
        idempotencyKey,
        metadata: { stripeSessionId: session.id, itemKey },
      });
    });
    return { kind: 'cosmetic', userId, itemKey };
  }

  if (product === 'STUDIO_CREDITS') {
    const itemKey = meta.itemKey ?? '';
    const credits = Number(meta.credits ?? 0) || 0;
    const totalCents = session.amount_total ?? 0;
    await prisma.$transaction(async (tx: any) => {
      await tx.order.upsert({
        where: { stripeSessionId: session.id },
        update: await paidUnlessRefunded(tx, session.id),
        create: {
          userId,
          stripeSessionId: session.id,
          type: 'COSMETIC', // one-time purchase family
          amount: totalCents,
          status: 'PAID',
          itemKey,
          metadata: meta,
        },
      });
      // Real USD revenue recognized now (EXTERNAL → PLATFORM_REVENUE).
      await ledgerCosmeticPurchase(tx, {
        userId,
        amountCents: totalCents,
        idempotencyKey,
        metadata: { stripeSessionId: session.id, itemKey, kind: 'STUDIO_CREDITS' },
      });
      // Grant the prepaid virtual credits on the isolated STUDIO_CREDIT book.
      if (credits > 0) {
        await ledgerStudioCreditsGrant(tx, {
          userId,
          credits,
          idempotencyKey: `${idempotencyKey}:grant`,
          metadata: { stripeSessionId: session.id, itemKey, credits },
        });
      }
    });
    return { kind: 'studio_credits', userId, itemKey, credits };
  }

  // A coach's training block. Separate from MARKETPLACE because the rate is different: this is COACH INCOME, so FEL's
  // share follows the coach's plan (lib/fees.ts; owner 2026-12-26: 0% on a paid coach plan, 5% on the free plan), where
  // cosmetics take PLATFORM_TAKE_RATE (15%, lib/stripe.ts). Until 2026-12-26 this branch took PLATFORM_TAKE (30%,
  // lib/marketing/referralTree.ts) through splitPayment; a one-off block never paid the referral tree (it is not a
  // QUALIFYING_KIND), so no commission is lost by leaving that path.
  if (product === 'COACH_PROGRAM') {
    const listingId = meta.listingId ?? '';
    const coachId = meta.coachId ?? '';
    const totalCents = session.amount_total ?? 0;
    if (!listingId || !coachId || totalCents <= 0) {
      console.error('coach program webhook missing metadata', { listingId, coachId, totalCents });
      return { kind: 'none' };
    }

    if (!Number.isSafeInteger(totalCents)) {
      console.error('coach program webhook: amount is not whole cents', session.id);
      return { kind: 'none' };
    }
    // FEL's share, floored (the odd cent stays with the coach). A replay re-reads the plan, but the ledger's
    // idempotency key keeps the first delivery's postings, so one payment is one split.
    const felCents = coachFeeCents(await readCoachPlan(prisma, coachId), 'coach_program_block', totalCents, platformFeePolicy());
    // coach + platform === gross, re-checked by the split module before the ledger is touched (it throws otherwise).
    // No commissions: a one-off block was never a QUALIFYING_KIND of the referral tree.
    assertConserved({ grossCents: totalCents, coachCents: totalCents - felCents, platformCents: felCents, commissions: [], commissionCents: 0, commissionsRejected: null });

    await prisma.$transaction(async (tx: any) => {
      const order = await tx.order.upsert({
        where: { stripeSessionId: session.id },
        update: await paidUnlessRefunded(tx, session.id),
        create: {
          userId,
          stripeSessionId: session.id,
          type: 'MARKETPLACE',
          amount: totalCents,
          status: 'PAID',
          itemKey: listingId,
          metadata: meta,
        },
      });
      const { transactionId } = await ledgerMarketplaceSale(tx, {
        buyerId: userId,
        creatorId: coachId,
        totalCents,
        platformCutCents: felCents,                 // the coach receives totalCents - felCents
        idempotencyKey,
        metadata: { stripeSessionId: session.id, listingId, coachId, kind: 'coach_program' },
      });
      // the entitlement. Unique on (buyer, listing), so a replayed webhook updates rather than duplicates.
      await tx.marketplacePurchase.upsert({
        where: { buyerId_listingId: { buyerId: userId, listingId } },
        update: { orderId: order.id, ledgerTxId: transactionId },
        create: { buyerId: userId, listingId, orderId: order.id, ledgerTxId: transactionId },
      });
    });
    return { kind: 'coach_program', userId, listingId };
  }

  if (product === 'MARKETPLACE') {
    const listingId = meta.listingId ?? '';
    const creatorId = meta.creatorId ?? '';
    const itemKey = meta.itemKey ?? '';
    const totalCents = session.amount_total ?? 0;
    const platformCutCents = Math.round(totalCents * PLATFORM_TAKE_RATE);

    await prisma.$transaction(async (tx: any) => {
      const order = await tx.order.upsert({
        where: { stripeSessionId: session.id },
        update: await paidUnlessRefunded(tx, session.id),
        create: {
          userId,
          stripeSessionId: session.id,
          type: 'MARKETPLACE',
          amount: totalCents,
          status: 'PAID',
          itemKey,
          metadata: meta,
        },
      });
      // Ledger: EXTERNAL → PLATFORM_REVENUE + CREATOR_ACCRUAL
      const { transactionId } = await ledgerMarketplaceSale(tx, {
        buyerId: userId,
        creatorId,
        totalCents,
        platformCutCents,
        idempotencyKey,
        metadata: { stripeSessionId: session.id, listingId, creatorId },
      });
      // Record the purchase unlock
      await tx.marketplacePurchase.upsert({
        where: { buyerId_listingId: { buyerId: userId, listingId } },
        update: { orderId: order.id, ledgerTxId: transactionId },
        create: {
          buyerId: userId,
          listingId,
          orderId: order.id,
          ledgerTxId: transactionId,
        },
      });
    });
    return { kind: 'marketplace', userId, listingId };
  }

  return { kind: 'none' };
}

/**
 * LAUNCH-SALES: a replayed fulfilment (a redelivered webhook, a reloaded success page running verify-session) must
 * never turn a REFUNDED Order back into PAID. The refund path (lib/stripe/refund-revoke.ts) is the only writer of
 * REFUNDED; every other status moves to PAID as before.
 */
async function paidUnlessRefunded(db: any, stripeSessionId: string): Promise<{ status?: 'PAID' }> {
  const row = await db.order.findUnique({ where: { stripeSessionId }, select: { status: true } });
  return row?.status === 'REFUNDED' ? {} : { status: 'PAID' };
}
