/**
 * lib/stripe.ts — Stripe SDK singleton + helpers.
 * Keys come from ENV only, never hardcoded.
 */

import Stripe from 'stripe';
import { coachProPriceCents } from './coach-business/config';

let _stripe: Stripe | null = null;

export function getStripe(): Stripe {
  if (_stripe) return _stripe;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY not set');
  _stripe = new Stripe(key, { apiVersion: '2025-04-30.basil' as any });
  return _stripe;
}

// -----------------------------------------------------------------------
// Product / price config — kept in code, not DB.  TUNE(elijah)
// -----------------------------------------------------------------------

export const STRIPE_PRODUCTS = {
  // FEL PRO — TWO CADENCES, ONE ENTITLEMENT (owner, 2026-09-12: "keep both price models and
  // combine them"). Weekly is the low-commitment door; monthly is the committed price. Both grant
  // exactly the same thing, so nothing in the gate or the entitlement check has to know which one
  // a player bought — `product` stays FEL_PRO for both.
  //
  // The description is what the subscription actually DOES. It previously read "premium modes,
  // exclusive drills, 2x LC earn", none of which is what is being sold now.
  FEL_PRO: {
    name: 'FEL Pro — Weekly',
    // LANG-PASS B13 (owner 2026-12-17): say exactly what Pro adds, never imply a free player loses what they earn
    // (lib/progression/upgradeGate.ts: without Pro the upgrades are paused and saved, never deleted). Was "Keep the attribute upgrades you earn."
    description: 'Turns on the attribute upgrades your training adds on top of your scan. Without Pro they stay saved, never lost. Playing and PRQ scanning stay free, and your scanned base is always yours.',
    priceUsd: 600,                 // $6.00/week — FEL_PRO_WEEKLY_USD is the source of truth for copy
    interval: 'week' as const,
    product: 'FEL_PRO' as const,
  },
  FEL_PRO_MONTHLY: {
    name: 'FEL Pro — Monthly',
    description: 'Turns on the attribute upgrades your training adds, billed monthly. Without Pro they stay saved, never lost. Playing and PRQ scanning stay free.',
    priceUsd: 999,                 // $9.99/month — the original FEL Pro price, kept
    interval: 'month' as const,
    product: 'FEL_PRO' as const,   // SAME entitlement: one Pro, two ways to pay
  },
  // ── THE B2B LANE (2026-09-12) ────────────────────────────────────────────────────────────────
  // Camp, mentees, assessments, credentialed facilitators, guardian consent and a CRM have all
  // existed and been free. This is a coaching business running on the platform, priced per the
  // thing it replaces — a spreadsheet plus a booking tool plus a CRM — not per player.
  FEL_COACH: {
    name: 'FEL Coach',
    description: 'Run mentees, plans, assessments and session logging as a credentialed facilitator.',
    // One price for FEL Coach / Coach Pro wherever it is charged or shown: COACH_PRO_PRICE_USD_CENTS, default $39/month
    // (owner, 2026-10-25). Read on each use, so the env drives /api/stripe/checkout, the upgrade and the paywall alike.
    get priceUsd(): number { return coachProPriceCents(); },
    interval: 'month' as const,
    product: 'FEL_COACH' as const,
  },
  FEL_FACILITY: {
    name: 'FEL Facility',
    description: 'Everything in Coach, plus CRM, camp templates and multiple facilitators.',
    priceUsd: 19900,                // $199/month, the organisation
    interval: 'month' as const,
    product: 'FEL_FACILITY' as const,
  },
  STUDIO_CREATOR: {
    name: 'Studio Creator',
    description: 'NEXUS Studio unlimited builds, marketplace publishing, partner API.',
    priceUsd: 2999, // $29.99/mo in cents  // TUNE(elijah)
    interval: 'month' as const,
    product: 'STUDIO_CREATOR' as const,
  },
} as const;

// Cosmetic SKU for one-time purchase
export const COSMETIC_SKUS: Record<string, { name: string; priceUsd: number; description: string }> = {
  'cosm-chrome-visor': {
    name: 'Chrome Visor',
    priceUsd: 499, // $4.99
    description: 'Reflective cyberpunk visor overlay for your athlete avatar.',
  },
};

// Platform take rate on CREATOR MARKETPLACE sales (not coach income). Same 0.15 as lib/fees.ts MARKETPLACE_FEE_RATE.
// The referral tree's PLATFORM_TAKE stays 0.30. Coach income reads lib/fees.ts coachFeeCents (0% paid plan, 5% free).
export { PLATFORM_FEE_RATE as PLATFORM_TAKE_RATE } from './fees';
