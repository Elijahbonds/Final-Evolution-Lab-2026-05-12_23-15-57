// PASSION-7: the switch, the card's numbers (all read from the existing fee helpers, and checked against an independent hand sum), the
// honest status lines, the copy bans, the source bans, and the proof that nothing else reads the switch.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isCoachFeeCardEnabled } from '@/lib/flags';
import { felShareCents, grossUpCents, saleSplit, stripeFeeCents } from '@/lib/coach-business/fees';
import { PAYMENTS_NOT_LIVE } from '@/lib/coach-business/config';
import { EXAMPLE_PRICE_CENTS, FEE_CARD_COPY, FEE_CARD_LINK, FEE_CARD_TERMS_LINK, bandForDobYear, feeCardModel } from '@/lib/coach-business/feeCard';

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const NEW_SRC = ['lib/coach-business/feeCard.ts', 'lib/coach-business/feeCardViewer.ts', 'app/coach/business/fees/page.tsx'];
const Y = new Date().getFullYear();
const ORIGINAL = process.env.COACH_FEE_CARD_ENABLED;
afterEach(() => { if (ORIGINAL === undefined) delete process.env.COACH_FEE_CARD_ENABLED; else process.env.COACH_FEE_CARD_ENABLED = ORIGINAL; });
const env = (e: Record<string, string> = {}) => e as unknown as NodeJS.ProcessEnv;
const cell = (m: ReturnType<typeof feeCardModel>, plan: 'free' | 'pro', key: string) => m.example.find((c) => c.plan === plan)!.rows.find((r) => r.key === key)!.value;

describe('PASSION-7 the switch', () => {
  it('is off unless set to a truthy word, trimmed and case-insensitive', () => {
    delete process.env.COACH_FEE_CARD_ENABLED;
    expect(isCoachFeeCardEnabled()).toBe(false);
    for (const v of ['', '0', 'false', 'off', 'no', 'maybe', ' ']) { process.env.COACH_FEE_CARD_ENABLED = v; expect(isCoachFeeCardEnabled(), v).toBe(false); }
    for (const v of ['1', 'true', 'ON', ' Yes ']) { process.env.COACH_FEE_CARD_ENABLED = v; expect(isCoachFeeCardEnabled(), v).toBe(true); }
  });
  it('is documented in .env.example with an empty value (off)', () => { expect(read('.env.example')).toMatch(/^COACH_FEE_CARD_ENABLED=""$/m); });
  it('the page address is link data and is not the team-fee checkout page', () => {
    expect(FEE_CARD_LINK).toEqual({ href: '/coach/business/fees' });
    expect(FEE_CARD_TERMS_LINK).toEqual({ href: '/store-terms' });
    expect(FEE_CARD_LINK.href).not.toMatch(/\[|packageId|\/fee\//);
  });
});

describe('PASSION-7 the viewer band fails closed', () => {
  const now = new Date(Y, 5, 1);
  it('adult past 18 by year; 13 and under and 13–17 are minors; anything unclean needs the age step', () => {
    expect(bandForDobYear(Y - 19, now)).toBe('adult');
    for (const gap of [0, 5, 13, 14, 17, 18]) expect(bandForDobYear(Y - gap, now), String(gap)).toBe('minor');
    for (const bad of [null, undefined, NaN, Y + 1, 1700, 2000.5, '2000' as unknown as number]) expect(bandForDobYear(bad, now), String(bad)).toBe('age_required');
  });
});

describe('PASSION-7 the numbers are the existing policy, not retyped', () => {
  it('defaults: Free keeps 5%, Pro 0%, no cap; the example matches the helpers and an independent hand sum', () => {
    const m = feeCardModel(env());
    expect(m.rows).toEqual([{ plan: 'free', title: 'Coach Free', fel: '5%' }, { plan: 'pro', title: 'Coach Pro', fel: '0%' }]);
    // helpers
    const free = saleSplit(EXAMPLE_PRICE_CENTS, undefined, felShareCents(EXAMPLE_PRICE_CENTS, 500));
    const pro = saleSplit(EXAMPLE_PRICE_CENTS, undefined, 0);
    const usd = (c: number) => `$${(c / 100).toFixed(2)}`;
    expect(cell(m, 'free', 'fel')).toBe(usd(free.felShareCents));
    expect(cell(m, 'free', 'stripe')).toBe(usd(free.processingFeeCents));
    expect(cell(m, 'free', 'total')).toBe(usd(free.totalCents));
    expect(cell(m, 'free', 'coach')).toBe(usd(free.coachNetCents));
    expect(cell(m, 'pro', 'fel')).toBe(usd(pro.felShareCents));
    expect(cell(m, 'pro', 'coach')).toBe(usd(pro.coachNetCents));
    expect(grossUpCents(10_000)).toBe(free.totalCents);
    expect(stripeFeeCents(free.totalCents)).toBeLessThanOrEqual(free.processingFeeCents);
    // independent: $100.00 at 2.9% + 30¢, grossed up so the coach's price is whole: the buyer pays $103.30, Stripe's line is $3.30
    expect([cell(m, 'free', 'price'), cell(m, 'free', 'fel'), cell(m, 'free', 'stripe'), cell(m, 'free', 'total'), cell(m, 'free', 'coach')]).toEqual(['$100.00', '$5.00', '$3.30', '$103.30', '$95.00']);
    expect([cell(m, 'pro', 'fel'), cell(m, 'pro', 'stripe'), cell(m, 'pro', 'total'), cell(m, 'pro', 'coach')]).toEqual(['$0.00', '$3.30', '$103.30', '$100.00']);
  });
  it('every example column adds up: the buyer pays the price plus the processing fee, and the coach keeps the price less FEL\'s share', () => {
    for (const e of [env(), env({ PLATFORM_FEE_BPS_FREE: '1000', PLATFORM_FEE_BPS_PRO: '250' })]) {
      const m = feeCardModel(e);
      const n = (plan: 'free' | 'pro', k: string) => Math.round(Number(cell(m, plan, k).slice(1)) * 100);
      for (const plan of ['free', 'pro'] as const) {
        expect(n(plan, 'total')).toBe(n(plan, 'price') + n(plan, 'stripe'));
        expect(n(plan, 'coach')).toBe(n(plan, 'price') - n(plan, 'fel'));
      }
    }
  });
  it('an owner override shows what is in force: Pro at 5%, a cap in the label and in the example', () => {
    const m = feeCardModel(env({ PLATFORM_FEE_BPS_PRO: '500', PLATFORM_FEE_CAP_CENTS_MONTHLY: '300' }));
    expect(m.rows[1].fel).toBe('5%, at most $3.00 a month');
    expect(m.rows[0].fel).toBe('5%, at most $3.00 a month');
    expect(cell(m, 'pro', 'fel')).toBe('$3.00'); // the cap lowers the example's share
    expect(JSON.stringify(m)).not.toMatch(/"0%"/);
  });
  it('a value that is not understood falls back to the default, like the checkout does', () => {
    const m = feeCardModel(env({ PLATFORM_FEE_BPS_FREE: 'five', PLATFORM_FEE_BPS_PRO: '99999', PLATFORM_FEE_CAP_CENTS_MONTHLY: '-1' }));
    expect(m.rows.map((r) => r.fel)).toEqual(['5%', '0%']);
  });
  it('Stripe\'s line states the assumed rate from the constants and that your amount does not change with the card', () => {
    const m = feeCardModel(env());
    expect(m.stripeLine).toContain('2.9% + 30¢');
    expect(m.stripeLine).toContain('standard US card rate');
    expect(m.stripeLine).toContain('your amount does not change');
  });
});

describe('PASSION-7 honest status', () => {
  it('payments off (default): "Payments aren\'t live yet."; on but not live: test mode only; live: no status line', () => {
    expect(feeCardModel(env()).status).toBe(PAYMENTS_NOT_LIVE);
    expect(feeCardModel(env({ COACH_CONNECT_PAYMENTS_ENABLED: '1' })).status).toBe('Payments are in test mode only. No real charges are being made.');
    expect(feeCardModel(env({ COACH_CONNECT_PAYMENTS_ENABLED: '1', COACH_CONNECT_LIVE: '1' })).status).toBeNull();
    expect(feeCardModel(env({ COACH_CONNECT_LIVE: '1' })).status).toBe(PAYMENTS_NOT_LIVE); // live without the payments switch is still closed
  });
  it('Pro: not on sale by default, so Free terms apply to everyone; when the gates are on, taking payments is a Pro feature at its price', () => {
    expect(feeCardModel(env()).proLine).toBe(FEE_CARD_COPY.proNotSold);
    expect(feeCardModel(env({ COACH_PRO_ENABLED: '1' })).proLine).toBe('Taking payments is a Coach Pro feature. Coach Pro is $39 a month.');
    expect(feeCardModel(env({ COACH_PRO_ENABLED: '1', COACH_PRO_PRICE_USD_CENTS: '4950' })).proLine).toContain('$49.50 a month');
  });
});

const BARRED_BRANDS = ['SMF', 'AMFS', 'MSAN', 'SOXE'].map((x) => [...x].reverse().join(''));
const BANS = [
  /\b(earn|earnings|income|profit|passive|guarantee|guaranteed|revenue|commission|upsell|limited time|hurry|don't miss|save more|keep more)\b/i,
  /\bno fees\b|\bzero fees\b|\bfee-free\b|\bfree of fees\b|\b0% fees\b|\bwithout fees\b/i,
  /\bcash\b|\bwallet\b|\bcredits?\b|\bshards?\b/i,
  /diagnos|clinical|treat|cure|injur|rehab|patient/i,
  /\$[0-9]{3,}\s*(a|per)\s*(month|week|day|year)/i,
];
describe('PASSION-7 copy', () => {
  const texts = (): string[] => {
    const out: string[] = [...Object.values(FEE_CARD_COPY)];
    for (const e of [env(), env({ COACH_CONNECT_PAYMENTS_ENABLED: '1' }), env({ COACH_PRO_ENABLED: '1' }), env({ PLATFORM_FEE_CAP_CENTS_MONTHLY: '5000' })]) {
      const m = feeCardModel(e);
      out.push(m.proLine, m.stripeLine, m.exampleTitle, ...(m.status ? [m.status] : []), ...m.rows.flatMap((r) => [r.title, r.fel]), ...m.example.flatMap((c) => [c.title, ...c.rows.map((r) => r.label)]));
    }
    return out;
  };
  it.each(texts().map((t) => [t.slice(0, 50), t] as const))('has no income, "no fees", cash or clinical wording: %s', (_l, t) => {
    const checked = t.replace('not a promise of any income', ''); // the one disclaimer that names income, to deny it
    for (const re of BANS) expect(checked, String(re)).not.toMatch(re);
    for (const b of BARRED_BRANDS) expect(t.toUpperCase()).not.toContain(b);
  });
  it('income is named only in the disclaimer that denies it', () => {
    for (const t of texts()) if (/income/i.test(t)) expect(t).toBe(FEE_CARD_COPY.noPromise);
  });
  it('a 0% is only ever the Pro row, and only while the policy says Pro keeps 0%', () => {
    const m = feeCardModel(env());
    const withZero = texts().filter((t) => /(^|[^.\d])0%/.test(t));
    expect(withZero.length).toBeGreaterThan(0);
    for (const t of withZero) expect(t.startsWith('0%'), t).toBe(true); // only a Pro row label, never a sentence
    expect(m.rows[1].fel).toBe('0%');
  });
  it('says payouts are for verified adults, 18 and older, and that it is not a promise of income', () => {
    expect(FEE_CARD_COPY.adults).toContain('verified adults, 18 and older');
    expect(FEE_CARD_COPY.adults).toContain('payouts');
    expect(FEE_CARD_COPY.noPromise).toContain('not a promise of any income');
  });
  it('mentions payouts only in the adults line', () => {
    for (const t of texts()) if (/payout/i.test(t)) expect(t).toBe(FEE_CARD_COPY.adults);
  });
});

describe('PASSION-7 source bans on the new files', () => {
  it.each(NEW_SRC)('%s: no randomness, IP, tracker, storage, request, Stripe call, database write or external url', (f) => {
    const src = read(f).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const bans: Array<[string, RegExp]> = [
      ['Math.random', /Math\.random/],
      ['ip, forwarded headers or ip hashing', /x-forwarded|x-real-ip|ipHash|hashIp|remoteAddress|clientKeyFromHeaders|req\.ip\b|headers\(\)/i],
      ['trackers', /gtag|fbq|pixel|segment|mixpanel|amplitude|hotjar|facebook|doubleclick|googletagmanager|analytics/i],
      ['storage', /localStorage|sessionStorage|indexedDB|document\.cookie/],
      ['a request', /\bfetch\(|sendBeacon|XMLHttpRequest|WebSocket|new Image\(/],
      ['the stripe sdk, keys or account status', /from ['"]stripe['"]|lib\/stripe|sk_live|sk_test|rk_live|STRIPE_SECRET|connect\.ts|readAccountStatus|accounts\.|checkout\.sessions/i],
      ['the other fee (lib/fees.ts)', /@\/lib\/fees['"]|PLATFORM_FEE_RATE/],
      ['a database write, raw sql or a broad read', /\.(create|createMany|update|updateMany|upsert|delete|deleteMany|findMany|findFirst|findUnique|count|aggregate|groupBy)\(|\$executeRaw|\$queryRaw/],
      ['an external url', /https?:\/\//], ['raw html', /dangerouslySetInnerHTML/], ['a client component', /^'use client'/m],
    ];
    for (const [label, re] of bans) expect(src, label).not.toMatch(re);
  });
  it('the page has no generateMetadata, no POST, and is not indexable', () => {
    const src = read('app/coach/business/fees/page.tsx');
    expect(src).not.toMatch(/generateMetadata|export (async )?function (POST|PUT|PATCH|DELETE)/);
    expect(src).toMatch(/robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/);
  });
  it('no route was added: the card has no API of its own', () => {
    const walk = (d: string): string[] => readdirSync(join(ROOT, d)).flatMap((n) => { const p = join(d, n); return statSync(join(ROOT, p)).isDirectory() ? walk(p) : [p]; });
    expect(walk('app/api').filter((p) => /fee-?card/i.test(p))).toEqual([]);
  });
});

describe('PASSION-7 nothing reads the switch except the card and its two links', () => {
  const walk = (d: string): string[] => readdirSync(join(ROOT, d)).flatMap((n) => { const p = join(d, n); return statSync(join(ROOT, p)).isDirectory() ? walk(p) : [p]; });
  it('the money code, the checkout, connect and webhook routes, and the dashboard do not', () => {
    const files = [...walk('lib/coach-business'), ...walk('app/api/coach/business'), ...walk('app/api/stripe'), ...walk('components/coach-business'), 'lib/payments/terms.ts', 'lib/stripe/adult-gate.ts', 'lib/coach-store/adult.ts']
      .filter((f) => /\.tsx?$/.test(f) && !/feeCard/.test(f) && !/\.test\./.test(f));
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) expect(read(f), f).not.toMatch(/COACH_FEE_CARD|isCoachFeeCardEnabled|feeCard|coach\/business\/fees/);
  });
  it('the business page and the settings page read it once each, only to add the link', () => {
    for (const f of ['app/coach/business/page.tsx', 'app/coach/dashboard/settings/page.tsx']) {
      const src = read(f);
      expect(src.match(/isCoachFeeCardEnabled\(\)/g), f).toHaveLength(1);
      expect(src).toContain('{isCoachFeeCardEnabled() ? (');
      expect(src).toContain('data-fee-card-link');
    }
  });
});
