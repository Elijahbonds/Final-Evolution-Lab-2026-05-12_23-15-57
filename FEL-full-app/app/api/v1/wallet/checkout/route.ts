export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { getStripe } from '@/lib/stripe';
import { purchasesEnabledFromEnv } from '@/lib/wallet/purchases';
import { allowlistPermits } from '@/lib/payments/allowlist';
import { getCoinStorePack, coinStorePackTotal } from '@/lib/wallet/catalog';
import { storeClosed } from '@/lib/coach-store/gate';
import { siteOrigin } from '@/lib/stripe/site-origin';
import { adultBuyerGate } from '@/lib/stripe/adult-gate';

/**
 * POST /api/v1/wallet/checkout
 * Body: { pack_id }
 * Returns: { url } — redirect to Stripe Checkout for a COIN pack.
 *
 * Monetization entry point. Coins ONLY here; shards are bought through /api/v1/wallet/shard-checkout
 * (Elijah, Dec 16 2026, 10:27 AM PT), behind VIRTUAL_PURCHASES_ENABLED + PURCHASES_ALLOWLIST. The pack price
 * is SERVER-OWNED (from the catalog); a client-supplied price is ignored. The
 * granted coin amount travels in session metadata so the webhook can mint them
 * WITHOUT needing a pre-registered Stripe price id.
 *
 * STORE-READY B10: while the live-key fence is off, this route refuses with 409
 * store_closed (never 503) BEFORE any body read, Stripe call or DB write; the
 * store UI shows "purchases coming soon" while earned-coin spending still works.
 */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const playerId = (session?.user as any)?.id as string | undefined;
  if (!playerId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  // STORE-READY B10: no key -> payments_not_set_up; key but VIRTUAL_PURCHASES_ENABLED off ->
  // virtual_purchases_off. Both are 409 store_closed, never 503, before anything else runs.
  if (!(process.env.STRIPE_SECRET_KEY ?? '').trim()) return storeClosed('payments_not_set_up');
  if (!purchasesEnabledFromEnv() || !allowlistPermits('coins')) return storeClosed('virtual_purchases_off'); // + PURCHASES_ALLOWLIST (payments-ready)

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const pack = getCoinStorePack(typeof body?.pack_id === 'string' ? body.pack_id : '');
  if (!pack) return NextResponse.json({ error: 'unknown_pack' }, { status: 404 });

  const totalCoins = coinStorePackTotal(pack);
  // STORE-READY B3/B10: Stripe URLs come from the server constant NEXTAUTH_URL, never the Origin header.
  const origin = siteOrigin();
  if (!origin) return storeClosed('site_url_not_set');
  // LAUNCH-SALES: real money — verified adults only (403 adults_only with a reason), before any Stripe call.
  const refused = await adultBuyerGate(prisma, playerId);
  if (refused) return refused;
  const stripe = getStripe();

  try {
    // Reuse an existing Stripe customer if the app already tracks one.
    let customerId: string | undefined;
    const existing = await prisma.stripeCustomer.findUnique({ where: { userId: playerId } });
    if (existing) {
      customerId = existing.stripeCustomerId;
    } else {
      const user = await prisma.user.findUnique({ where: { id: playerId }, select: { email: true } });
      const cust = await stripe.customers.create({ email: user?.email ?? undefined, metadata: { userId: playerId } });
      await prisma.stripeCustomer.create({ data: { userId: playerId, stripeCustomerId: cust.id } });
      customerId = cust.id;
    }

    const checkoutSession = await stripe.checkout.sessions.create({
      customer: customerId,
      client_reference_id: playerId,
      mode: 'payment',
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: { name: `${pack.label} — ${totalCoins.toLocaleString()} coins`, description: pack.blurb },
          unit_amount: pack.priceUsdCents,
        },
        quantity: 1,
      }],
      // The webhook mints coins from this metadata (product COIN_PACK).
      metadata: { playerId, product: 'COIN_PACK', packId: pack.id, coins: String(totalCoins) },
      payment_intent_data: { metadata: { playerId, coins: String(totalCoins) } },
      // session_id lets /store fulfil through POST /api/stripe/verify-session even when
      // no webhook is configured (SEC-F4 NO-WEBHOOK follow-up).
      success_url: `${origin}/store?purchase=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/store?purchase=cancel`,
    });
    return NextResponse.json({ url: checkoutSession.url });
  } catch (e) {
    console.error('[v1/wallet/checkout] stripe error', e);
    return NextResponse.json({ error: 'checkout_failed' }, { status: 500 });
  }
}
