import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import Stripe from 'stripe';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { connectGate } from '@/lib/coach-business/connect';
import { startGroupSpotCheckout, type SpotCheckoutDb, type SpotCheckoutLauncher } from '@/lib/group-sessions-8/checkout';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id ?? null;
  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const gate = connectGate(process.env);
  const stripe = gate.ok ? new Stripe(gate.key) : null;

  const launcher: SpotCheckoutLauncher = {
    async start(args) {
      if (!stripe || !gate.ok) return { ok: false, status: 503, error: 'payments_not_ready' };
      const label = args.kind === 'drop_in' ? 'Online Group Drop-In Spot' : args.kind === 'package' ? 'Online Group 8-Session Pack' : 'Online Group Full Cohort';
      const cs = await stripe.checkout.sessions.create({
        mode: 'payment',
        expires_at: args.expiresAtEpochSec,
        metadata: args.metadata,
        payment_intent_data: { metadata: args.metadata },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'usd',
              unit_amount: args.priceCents,
              product_data: { name: label },
            },
          },
        ],
        success_url: `${gate.origin}/groups?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${gate.origin}/groups?checkout=cancelled`,
      });
      if (!cs.id || !cs.url) return { ok: false, status: 502, error: 'checkout_session_missing_url' };
      return {
        ok: true,
        checkoutSessionId: cs.id,
        url: cs.url,
        saleId: null,
      };
    },
    async existingUrl(checkoutSessionId: string) {
      if (!stripe) return null;
      try {
        const cs = await stripe.checkout.sessions.retrieve(checkoutSessionId);
        return cs.status === 'open' ? (cs.url ?? null) : null;
      } catch {
        return null;
      }
    },
  };

  const r = await startGroupSpotCheckout(prisma as unknown as SpotCheckoutDb, userId, body, launcher);
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
}
