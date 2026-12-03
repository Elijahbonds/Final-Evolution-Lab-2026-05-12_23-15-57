// lib/coach-business/feeCard.ts — PASSION-7 (BUILD-TICKETS.md, FE PM 2026-12-02): the published fee card, behind COACH_FEE_CARD_ENABLED
// (lib/flags.ts isCoachFeeCardEnabled, default OFF). The pure half: it reads the EXISTING coach-Connect policy and turns it into the
// numbers and sentences the page shows. The page is app/coach/business/fees/page.tsx.
//
// PUBLISH, DON'T INVENT. Every number comes from lib/coach-business/config.ts and fees.ts and nowhere else: FEL's share by plan
// (platformFeePolicy: 5% Free, 0% Pro, an optional monthly cap, env overrides included, so the card says what is in force), Stripe's
// processing line (STRIPE_CARD_RATE, the buyer pays it on top), and a worked example through saleSplit (felShareCents, stripeFeeCents,
// grossUpCents). Nothing is retyped as a literal. This is NOT lib/fees.ts (PLATFORM_FEE_RATE, a different fee) and no rate is changed.
//
// WHAT THIS DOES NOT DO. It enables no checkout, calls no Stripe API, reads no key, no Connect account status and no bank detail, and
// writes nothing. It makes no income claim; it never says "no fees" (Pro keeps 0% of the listed price, the buyer still pays Stripe's
// line). Refund terms are policy copy the owner has not asked to publish here, so they are left out (see NOTES).
//
// HONEST ABOUT TIMING. Payments are off by default (PAYMENTS_NOT_LIVE) and Coach Pro may not be on sale; the card says which.
//
// WHO (the same fail-closed bands as the other lanes): selling and payouts are for verified adults, 18 and older. A signed-in account
// that is not a verified adult, a session with no user id, or a browser with an age-block cookie sees one stop line and no numbers; a
// signed-in account with no birth year goes to the age step; a signed-out visitor sees the card.
//
// Pure, no network, no storage.
import { ageScreenOutcome } from '@/lib/privacy/ageScreen';
import {
  PAYMENTS_NOT_LIVE, STRIPE_CARD_FEE_BPS, STRIPE_CARD_FEE_FIXED_CENTS, coachProPriceCents, isCoachConnectLive, isCoachConnectPaymentsEnabled,
  isCoachProEnabled, platformFeePolicy, usdPlain,
} from './config';
import { bpsLabel, platformFee, platformFeeLabel, saleSplit, STRIPE_CARD_RATE } from './fees';

/** The page, as link data (lib/nav/reachability.test.ts reads `{ href: '…' }`). */
export const FEE_CARD_LINK = { href: '/coach/business/fees' } as const;
/** The store terms page, the one place the card sends a reader for the rest (it already exists). */
export const FEE_CARD_TERMS_LINK = { href: '/store-terms' } as const;

/** The worked example's listed price: $100.00. */
export const EXAMPLE_PRICE_CENTS = 10_000;

export type ViewerBand = 'adult' | 'anon' | 'minor' | 'age_required' | 'no_user' | 'flagged';

/** Fails closed: a clean birth year over 18 is 'adult'; 13 and under or 13–17 is 'minor'; anything unreadable is 'age_required'. */
export function bandForDobYear(dobYear: number | null | undefined, now: Date = new Date()): ViewerBand {
  const o = ageScreenOutcome(dobYear, now);
  if (o === 'adult') return 'adult';
  if (o === 'invalid') return 'age_required';
  return 'minor';
}

export const FEE_CARD_COPY = {
  heading: 'What FEL keeps and what Stripe keeps',
  lede: 'When a coach sells a package through FEL, this is how the money splits. This card is about fees only.',
  tableCaption: 'FEL\'s share of a coach\'s sale, by plan',
  planFree: 'Coach Free',
  planPro: 'Coach Pro',
  shareColumn: 'FEL keeps from your listed price',
  stripeHeading: 'Stripe\'s processing fee',
  exampleHeading: 'A worked example',
  exampleIntro: 'A package listed at',
  rowPrice: 'Your listed price',
  rowFel: 'FEL keeps',
  rowStripe: 'Stripe processing fee, added to the buyer\'s total',
  rowTotal: 'The buyer pays',
  rowCoach: 'You keep',
  adults: 'Selling and payouts are for verified adults, 18 and older. Bank details are entered with Stripe, not with FEL.',
  noPromise: 'This card says what the fees are. It is not a promise of any income.',
  termsLead: 'The rest is in the',
  termsLabel: 'store terms',
  stop: 'This page is for adults who sell through FEL. It is not available on this account.',
  businessLink: 'What FEL keeps from a sale',
  proNotSold: 'Coach Pro is not on sale yet, so the Coach Free terms apply to every coach.',
} as const;

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export interface ExampleColumn { plan: 'free' | 'pro'; title: string; rows: Array<{ label: string; value: string; key: 'price' | 'fel' | 'stripe' | 'total' | 'coach' }> }
export interface FeeCardModel {
  /** The honest status line while payments are not fully open; null when they are live. */
  status: string | null;
  rows: Array<{ plan: 'free' | 'pro'; title: string; fel: string }>;
  stripeLine: string;
  proLine: string;
  exampleTitle: string;
  example: ExampleColumn[];
}

/** The card, from the policy in force. Every figure comes from config.ts / fees.ts. */
export function feeCardModel(env: NodeJS.ProcessEnv = process.env): FeeCardModel {
  const policy = platformFeePolicy(env);
  const status = !isCoachConnectPaymentsEnabled(env) ? PAYMENTS_NOT_LIVE
    : !isCoachConnectLive(env) ? 'Payments are in test mode only. No real charges are being made.' : null;
  const rate = `${bpsLabel(STRIPE_CARD_FEE_BPS)} + ${STRIPE_CARD_FEE_FIXED_CENTS}¢`;
  const proOn = isCoachProEnabled(env);
  const column = (plan: 'free' | 'pro'): ExampleColumn => {
    const share = platformFee(policy, plan, EXAMPLE_PRICE_CENTS, 0).felShareCents;
    const s = saleSplit(EXAMPLE_PRICE_CENTS, STRIPE_CARD_RATE, share);
    return {
      plan, title: plan === 'free' ? FEE_CARD_COPY.planFree : FEE_CARD_COPY.planPro,
      rows: [
        { key: 'price', label: FEE_CARD_COPY.rowPrice, value: usd(s.priceCents) },
        { key: 'fel', label: FEE_CARD_COPY.rowFel, value: usd(s.felShareCents) },
        { key: 'stripe', label: FEE_CARD_COPY.rowStripe, value: usd(s.processingFeeCents) },
        { key: 'total', label: FEE_CARD_COPY.rowTotal, value: usd(s.totalCents) },
        { key: 'coach', label: FEE_CARD_COPY.rowCoach, value: usd(s.coachNetCents) },
      ],
    };
  };
  return {
    status,
    rows: [
      { plan: 'free', title: FEE_CARD_COPY.planFree, fel: platformFeeLabel(policy, 'free') },
      { plan: 'pro', title: FEE_CARD_COPY.planPro, fel: platformFeeLabel(policy, 'pro') },
    ],
    stripeLine: `Stripe's processing fee is added to the buyer's total. It is sized to Stripe's standard US card rate, ${rate}. Stripe's real fee depends on the card; your amount does not change with it.`,
    proLine: proOn
      ? `Taking payments is a Coach Pro feature. Coach Pro is ${usdPlain(coachProPriceCents(env))} a month.`
      : FEE_CARD_COPY.proNotSold,
    exampleTitle: `${FEE_CARD_COPY.exampleIntro} ${usd(EXAMPLE_PRICE_CENTS)}`,
    example: [column('free'), column('pro')],
  };
}
