/**
 * FEL's platform fees. Pure constants and pure functions, so client components never import the Stripe SDK.
 *
 * TWO DIFFERENT THINGS LIVE HERE, AND THEY MUST NOT BE MIXED UP:
 *
 * 1. COACH INCOME (owner, 2026-12-26, "Coach pays a monthly fee, keeps client income"; then, on the fees card:
 *    "0% on paid plans, 5% on free, retire 15%"). What a coach earns from a client, through any door, pays FEL by the
 *    coach's PLAN and nothing else: 0% on a paid coach plan, 5% on the free coach plan. The table is COACH_FEE_BPS, the
 *    rule is coachFeeBps / coachFeeCents, and every coach-income path reads it:
 *      · Stripe Connect packages and monthly coaching   lib/coach-business (config.ts defaults → fees.ts platformFee)
 *      · the coach store (sessions, reviews, programs, memberships)   lib/coach-store/money.ts, webhook.ts
 *      · the legacy coach block (/api/stripe/checkout COACH_PROGRAM)   lib/stripe/checkout-fulfil.ts
 *    The coach store took 15% and the legacy block took 30% until this change; both are retired FOR COACHES.
 *
 * 2. THE CREATOR MARKETPLACE (cosmetics and other creator listings; NOT coach income): 15%, unchanged.
 *    MARKETPLACE_FEE_RATE, which lib/stripe.ts re-exports as PLATFORM_TAKE_RATE. PLATFORM_FEE_RATE is the same number
 *    under its old name, kept so nothing outside coach income changes.
 *
 * The referral tree's PLATFORM_TAKE (0.30, lib/marketing/referralTree.ts) is a third constant and is not a coach fee.
 *
 * PAYMENTS ARE NOT LIVE. Nothing here opens a sale; it only decides the arithmetic for the day the owner does.
 */

/** A coach's plan, as lib/coach-business/plan.ts decides it ('pro' = any paid coach plan, or the store allowlist). */
export type CoachFeePlan = 'free' | 'pro';

/** Every way a coach is paid by a client on FEL. A new door is added here, and so gets a rate by plan, or it does not build. */
export const COACH_INCOME_PRODUCTS = [
  'connect_package',      // a one-time package through Stripe Connect (lib/coach-business)
  'connect_monthly',      // monthly coaching through Stripe Connect
  'store_live_1on1',      // coach store: a booked live 1:1 session
  'store_video_review',   // coach store: a video review
  'store_program',        // coach store: a one-time program
  'store_membership',     // coach store: a membership invoice
  'coach_program_block',  // the legacy coach block (/api/stripe/checkout COACH_PROGRAM)
] as const;
export type CoachIncomeProduct = (typeof COACH_INCOME_PRODUCTS)[number];

/** FEL's share of coach income, in basis points, by plan (owner, 2026-12-26). The only two numbers. */
export const COACH_FEE_BPS: Readonly<Record<CoachFeePlan, number>> = Object.freeze({ free: 500, pro: 0 });

/** The most FEL takes from any coach's sale: what a buyer-facing line may say without naming the coach's plan. */
export const COACH_FEE_MAX_BPS = Math.max(COACH_FEE_BPS.free, COACH_FEE_BPS.pro);

/** The rates in force when the environment overrides the table (lib/coach-business/config.ts platformFeePolicy). */
export interface CoachFeeRates { bpsFree: number; bpsPro: number }
const TABLE_RATES: CoachFeeRates = Object.freeze({ bpsFree: COACH_FEE_BPS.free, bpsPro: COACH_FEE_BPS.pro });

/**
 * FEL's rate on one coach-income sale, in basis points. The plan decides; the product does not change the rate today,
 * and is an argument so that no path can ask for a rate without saying what it is selling.
 */
export function coachFeeBps(plan: CoachFeePlan, product: CoachIncomeProduct, rates: CoachFeeRates = TABLE_RATES): number {
  if (!(COACH_INCOME_PRODUCTS as readonly string[]).includes(product)) throw new Error('not a coach-income product');
  if (plan !== 'free' && plan !== 'pro') throw new Error('coach plan');
  const bps = plan === 'pro' ? rates.bpsPro : rates.bpsFree;
  if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) throw new Error('fee bps');
  return bps;
}

/** FEL's share of a coach-income sale at `priceCents`, in whole cents, rounded down (the coach keeps the fraction). */
export function coachFeeCents(plan: CoachFeePlan, product: CoachIncomeProduct, priceCents: number, rates: CoachFeeRates = TABLE_RATES): number {
  if (!Number.isSafeInteger(priceCents) || priceCents < 0) throw new Error('price must be whole, non-negative cents');
  return Math.floor((priceCents * coachFeeBps(plan, product, rates)) / 10_000);
}

/** `500` → "5%", `250` → "2.5%", `0` → "0%". */
export function feeBpsLabel(bps: number): string {
  return `${Number((bps / 100).toFixed(2))}%`;
}

/** FEL's share of a CREATOR MARKETPLACE sale (cosmetics, creator listings). Not coach income; unchanged at 15%. */
export const MARKETPLACE_FEE_RATE = 0.15;

/** The marketplace rate under its old name. Coach income does not read this any more (see the top of the file). */
export const PLATFORM_FEE_RATE = MARKETPLACE_FEE_RATE;
