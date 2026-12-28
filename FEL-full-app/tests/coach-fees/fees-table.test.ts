// The one coach-fee rule (lib/fees.ts), every plan × every product. Owner, 2026-12-26, the fees card:
// "0% on paid plans, 5% on free, retire 15%"; earlier the same day: "Coach pays a monthly fee, keeps client income".
// Payments are not live; this pins the arithmetic for the day they are.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  COACH_FEE_BPS, COACH_FEE_MAX_BPS, COACH_INCOME_PRODUCTS, MARKETPLACE_FEE_RATE, PLATFORM_FEE_RATE,
  coachFeeBps, coachFeeCents, feeBpsLabel, type CoachFeePlan, type CoachIncomeProduct,
} from '@/lib/fees';
import {
  CONNECT_FEE_BPS, PLATFORM_FEE_BPS_FREE_DEFAULT, PLATFORM_FEE_BPS_PRO_DEFAULT, platformFeePolicy,
} from '@/lib/coach-business/config';
import { platformFee } from '@/lib/coach-business/fees';
import { coachStoreFeeCents, coachStoreSplit, type CoachStoreProduct } from '@/lib/coach-store/money';
import { PLATFORM_TAKE_RATE } from '@/lib/stripe';
import { PLATFORM_TAKE } from '@/lib/marketing/referralTree';

const PLANS: readonly CoachFeePlan[] = ['free', 'pro'];
const PRICES = [0, 1, 19, 20, 99, 100, 999, 1000, 2999, 10_000, 123_457, 1_000_000];
// plan → [bps, FEL's cents at each of PRICES]. Written out, not computed, so the table is the spec.
const EXPECTED: Record<CoachFeePlan, { bps: number; cents: number[] }> = {
  free: { bps: 500, cents: [0, 0, 0, 1, 4, 5, 49, 50, 149, 500, 6172, 50_000] },
  pro: { bps: 0, cents: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
};

describe('coach fees: one table, every plan × product', () => {
  it('the table is 5% on the free plan and 0% on a paid plan, and nothing else', () => {
    expect(COACH_FEE_BPS).toEqual({ free: 500, pro: 0 });
    expect(Object.isFrozen(COACH_FEE_BPS)).toBe(true);
    expect(COACH_FEE_MAX_BPS).toBe(500);
    expect(feeBpsLabel(COACH_FEE_BPS.free)).toBe('5%');
    expect(feeBpsLabel(COACH_FEE_BPS.pro)).toBe('0%');
  });

  it('the products are the seven doors a coach is paid through', () => {
    expect([...COACH_INCOME_PRODUCTS]).toEqual([
      'connect_package', 'connect_monthly', 'store_live_1on1', 'store_video_review', 'store_program', 'store_membership', 'coach_program_block',
    ]);
  });

  for (const plan of PLANS) {
    for (const product of COACH_INCOME_PRODUCTS) {
      it(`${plan} × ${product}: ${EXPECTED[plan].bps} bps at every price`, () => {
        expect(coachFeeBps(plan, product)).toBe(EXPECTED[plan].bps);
        PRICES.forEach((price, i) => {
          const fee = coachFeeCents(plan, product, price);
          expect(fee, `${price}c`).toBe(EXPECTED[plan].cents[i]);
          expect(Number.isInteger(fee)).toBe(true);
          expect(fee).toBeGreaterThanOrEqual(0);
          expect(fee).toBeLessThanOrEqual(price);
        });
      });
    }
  }

  it('no plan × product is anywhere near the retired 15% or 30%', () => {
    for (const plan of PLANS) for (const product of COACH_INCOME_PRODUCTS) {
      expect(coachFeeBps(plan, product)).toBeLessThanOrEqual(500);
      expect(coachFeeCents(plan, product, 10_000)).not.toBe(1500);
      expect(coachFeeCents(plan, product, 10_000)).not.toBe(3000);
    }
  });

  it('refuses what is not a coach plan, a coach product, or whole cents', () => {
    expect(() => coachFeeBps('team' as CoachFeePlan, 'store_program')).toThrow();
    expect(() => coachFeeBps('free', 'cosmetic' as CoachIncomeProduct)).toThrow();
    for (const bad of [-1, 10.5, NaN, Infinity]) expect(() => coachFeeCents('free', 'store_program', bad)).toThrow();
    expect(() => coachFeeBps('free', 'store_program', { bpsFree: 10_001, bpsPro: 0 })).toThrow();
    expect(() => coachFeeBps('free', 'store_program', { bpsFree: 2.5, bpsPro: 0 })).toThrow();
  });

  it('an env override moves every door together (the same policy Connect reads)', () => {
    const policy = platformFeePolicy({ PLATFORM_FEE_BPS_FREE: '300', PLATFORM_FEE_BPS_PRO: '100' } as unknown as NodeJS.ProcessEnv);
    for (const product of COACH_INCOME_PRODUCTS) {
      expect(coachFeeCents('free', product, 10_000, policy)).toBe(300);
      expect(coachFeeCents('pro', product, 10_000, policy)).toBe(100);
    }
  });
});

describe('every coach-income path reads the table', () => {
  it('Connect: the defaults ARE the table, and platformFee agrees with coachFeeCents at every price', () => {
    expect(CONNECT_FEE_BPS).toBe(COACH_FEE_BPS.free);
    expect(PLATFORM_FEE_BPS_FREE_DEFAULT).toBe(COACH_FEE_BPS.free);
    expect(PLATFORM_FEE_BPS_PRO_DEFAULT).toBe(COACH_FEE_BPS.pro);
    const policy = platformFeePolicy({} as NodeJS.ProcessEnv);
    expect(policy).toEqual({ bpsFree: 500, bpsPro: 0, capCentsMonthly: null });
    for (const plan of PLANS) for (const price of PRICES) {
      expect(platformFee(policy, plan, price).felShareCents).toBe(coachFeeCents(plan, 'connect_package', price));
      expect(platformFee(policy, plan, price).felShareCents).toBe(coachFeeCents(plan, 'connect_monthly', price));
    }
  });

  it('the coach store: every door × plan, and the coach is paid price − FEL − Stripe', () => {
    const doors: CoachStoreProduct[] = ['store_live_1on1', 'store_video_review', 'store_program', 'store_membership'];
    for (const door of doors) {
      expect(coachStoreFeeCents('free', door, 10_000)).toBe(500);
      expect(coachStoreFeeCents('pro', door, 10_000)).toBe(0);
      expect(coachStoreSplit(10_000, 320, coachStoreFeeCents('free', door, 10_000)).coachCents).toBe(9180);
      expect(coachStoreSplit(10_000, 320, coachStoreFeeCents('pro', door, 10_000)).coachCents).toBe(9680);
    }
  });

  it('no coach-income file computes a rate of its own', () => {
    const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
    const code = (p: string) => read(p).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
    for (const p of ['lib/coach-store/webhook.ts', 'lib/coach-store/money.ts', 'lib/coach-store/receipt.ts']) {
      expect(code(p), p).not.toMatch(/PLATFORM_FEE_RATE|PLATFORM_TAKE\b|MARKETPLACE_FEE_RATE|0\.15|0\.3\b|15%/);
    }
    const fulfil = code('lib/stripe/checkout-fulfil.ts');
    const block = fulfil.slice(fulfil.indexOf("product === 'COACH_PROGRAM'"), fulfil.indexOf("product === 'MARKETPLACE'"));
    expect(block.length).toBeGreaterThan(200);
    expect(block).toMatch(/coachFeeCents\(await readCoachPlan\(prisma, coachId\), 'coach_program_block'/);
    expect(block).not.toMatch(/PLATFORM_TAKE|splitPayment/);
    expect(code('lib/coach-store/webhook.ts')).toMatch(/coachStoreFeeCents\(plan, product, priceCents, platformFeePolicy\(\)\)/);
  });
});

describe('what is NOT coach income is unchanged', () => {
  it('the creator marketplace stays 15% and the referral tree constant stays 30%', () => {
    expect(MARKETPLACE_FEE_RATE).toBe(0.15);
    expect(PLATFORM_FEE_RATE).toBe(0.15);
    expect(PLATFORM_TAKE_RATE).toBe(0.15);
    expect(PLATFORM_TAKE).toBe(0.3);
  });
});
