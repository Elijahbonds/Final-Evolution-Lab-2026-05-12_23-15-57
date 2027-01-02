// PASSION-7: /coach/business/fees rendered for real, plus the two links on the coach business page and the coach settings page. The
// session, cookies, database and next/navigation are mocked; fetch and every other way out are spies that must never be called.
// OFF (the default): a 404 before any session, cookie or database read, and neither existing page shows a link. ON: visitors and
// verified adults get the card; a minor, a no-user session or a flagged browser gets one stop line with no numbers and no link; no
// birth year goes to the age step. The card calls nothing: no Stripe, no network, no storage.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const h = vi.hoisted(() => ({ strict: false, session: null as null | { user: { id?: string } }, dobYear: null as number | null, cookies: {} as Record<string, string>, reads: 0, selects: [] as unknown[] }));
const guard = (what: string) => { if (h.strict) throw new Error(`must not read ${what} while the switch is off`); h.reads++; };
vi.mock('next-auth', () => ({ getServerSession: async () => { guard('the session'); return h.session; } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/headers', () => ({ cookies: () => { guard('the cookies'); return { get: (n: string) => (n in h.cookies ? { value: h.cookies[n] } : undefined) }; } }));
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}));
vi.mock('@/lib/db', () => ({
  prisma: new Proxy({
    user: { findUnique: async (a: { select?: unknown }) => { guard('the user'); h.selects.push(a.select); return { dobYear: h.dobYear }; } },
    instructor: { findUnique: async () => { guard('the instructor'); return { weeklyHours: [], blackoutDates: [] }; } },
  }, { get: (t, k) => { if (k in t) return (t as Record<string | symbol, unknown>)[k]; throw new Error(`unexpected prisma.${String(k)}`); } }),
}));
vi.mock('@/lib/coach-store/gate', () => ({ isStoreCoach: async () => true, isMissingTable: () => false, logStoreUnavailable: () => {} }));
vi.mock('@/components/coach-store/hours-editor', () => ({ HoursEditor: () => null }));
vi.mock('@/components/coach-business/business-dashboard', () => ({ BusinessDashboard: () => null }));
vi.mock('@/components/seller/birth-year-prompt', () => ({ SellerBirthYearPrompt: () => null }));
vi.mock('@/lib/seller/server', () => ({ sellerNeedsBirthYear: async () => false }));

import FeePage, * as PageModule from '@/app/coach/business/fees/page';
import BusinessPage from '@/app/coach/business/page';
import SettingsPage from '@/app/coach/dashboard/settings/page';
import { feeCardModel, FEE_CARD_COPY } from '@/lib/coach-business/feeCard';

const Y = new Date().getFullYear();
const KEYS = ['COACH_FEE_CARD_ENABLED', 'COACH_STORE_ENABLED', 'PLATFORM_FEE_BPS_PRO', 'PLATFORM_FEE_BPS_FREE', 'COACH_CONNECT_PAYMENTS_ENABLED', 'COACH_PRO_ENABLED'] as const;
const ORIGINAL = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const spies = { fetch: vi.fn(), beacon: vi.fn(), xhr: vi.fn() };
const render = async () => renderToStaticMarkup(await FeePage());
const hrefsIn = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);

beforeEach(() => {
  for (const k of KEYS) delete process.env[k];
  h.strict = false; h.session = null; h.dobYear = Y - 30; h.cookies = {}; h.reads = 0; h.selects = [];
  Object.values(spies).forEach((s) => s.mockClear());
  vi.stubGlobal('fetch', spies.fetch); vi.stubGlobal('XMLHttpRequest', spies.xhr); vi.stubGlobal('navigator', { sendBeacon: spies.beacon });
});
afterEach(() => { vi.unstubAllGlobals(); for (const k of KEYS) { if (ORIGINAL[k] === undefined) delete process.env[k]; else process.env[k] = ORIGINAL[k]; } });
const noNetwork = () => { for (const [n, s] of Object.entries(spies)) expect(s, n).not.toHaveBeenCalled(); };

describe('PASSION-7 switch OFF (the default)', () => {
  it.each([undefined, '', '0', 'false', 'off', 'no'])('COACH_FEE_CARD_ENABLED=%j: 404 with no session, cookie or database read', async (v) => {
    if (v !== undefined) process.env.COACH_FEE_CARD_ENABLED = v;
    h.strict = true;
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
    noNetwork();
  });
  it('the coach business page and the settings page show no link', async () => {
    process.env.COACH_STORE_ENABLED = '1';
    h.session = { user: { id: 'u1' } };
    for (const html of [renderToStaticMarkup(await BusinessPage()), renderToStaticMarkup(await SettingsPage())]) {
      expect(html).not.toContain('data-fee-card-link');
      expect(html).not.toContain('/coach/business/fees');
    }
  });
});

describe('PASSION-7 switch ON', () => {
  beforeEach(() => { process.env.COACH_FEE_CARD_ENABLED = '1'; });

  it.each(['visitor', 'adult'])('a %s: the card with the table, the Stripe line, the worked example and the adults line, from the model', async (who) => {
    if (who === 'adult') h.session = { user: { id: 'u1' } };
    const html = await render();
    const m = feeCardModel();
    expect(html).toContain(who === 'adult' ? 'data-fee-card="adult"' : 'data-fee-card="anon"');
    expect(html).toContain('data-fee-card-table');
    expect(html).toMatch(/data-fee-share="free">5%</);
    expect(html).toMatch(/data-fee-share="pro">0%</);
    for (const col of m.example) for (const r of col.rows) expect(html).toContain(`data-line="${r.key}">${r.value}<`);
    expect(html).toContain('$103.30');
    expect(html).toContain('data-fee-card-status');
    expect(html).toContain("Payments aren&#x27;t live yet.");
    expect(html).toContain(FEE_CARD_COPY.adults);
    expect(html).toContain('not a promise of any income');
    expect(hrefsIn(html)).toEqual(['/store-terms']);
    expect(html).not.toMatch(/<form|<input|<button|<video|getUserMedia/);
    expect(h.reads).toBe(who === 'adult' ? 3 : 2); // session + cookies (+ the account's own birth year)
    noNetwork();
  });
  it('an owner override shows on the page: Pro at 5%, and no "0%" anywhere', async () => {
    process.env.PLATFORM_FEE_BPS_PRO = '500';
    const html = await render();
    expect(html).toMatch(/data-fee-share="pro">5%</);
    expect(html).not.toMatch(/(^|[^.\d])0%/);
  });
  it('payments on but not live says test mode; Pro on says taking payments is a Pro feature', async () => {
    process.env.COACH_CONNECT_PAYMENTS_ENABLED = '1'; process.env.COACH_PRO_ENABLED = '1';
    const html = await render();
    expect(html).toContain('test mode only');
    expect(html).toContain('Taking payments is a Coach Pro feature. Coach Pro is $39 a month.');
  });
  it.each([['minor', Y - 16], ['under 13', Y - 10], ['exactly 18 by year', Y - 18]])('a signed-in %s: one stop line, no numbers, no link', async (_l, dob) => {
    h.session = { user: { id: 'u1' } }; h.dobYear = dob;
    const html = await render();
    expect(html).toContain('data-fee-card="minor"');
    expect(html).toContain(FEE_CARD_COPY.stop);
    expect(html).not.toMatch(/href=|data-fee-card-table|\$|%/);
  });
  it('a session with no user id, or a browser with an age-block cookie: the stop line, no numbers', async () => {
    for (const session of [{ user: {} }, { user: { id: '' } }]) {
      h.session = session;
      const html = await render();
      expect(html).toContain('data-fee-card="no_user"');
      expect(html).not.toMatch(/href=|data-fee-card-table|\$|%/);
    }
    h.session = null; h.cookies = { fel_age_gate: '1' };
    expect(await render()).toContain('data-fee-card="flagged"');
    h.cookies = { fel_try_minor: '1' };
    expect(await render()).toContain('data-fee-card="flagged"');
  });
  it('no birth year: the age step first, returning here', async () => {
    h.session = { user: { id: 'u1' } }; h.dobYear = null;
    await expect(render()).rejects.toThrow('REDIRECT /age?next=%2Fcoach%2Fbusiness%2Ffees');
  });
  it('the only database read is the viewer\'s own birth year, with an explicit select', async () => {
    h.session = { user: { id: 'u1' } };
    await render();
    expect(h.selects).toEqual([{ dobYear: true }]);
  });
  it('is not indexed and has no generateMetadata', () => {
    expect((PageModule as { metadata?: { robots?: unknown } }).metadata?.robots).toEqual({ index: false, follow: false });
    expect('generateMetadata' in PageModule).toBe(false);
  });
  it('the coach business page and the settings page each gain one link to the card', async () => {
    process.env.COACH_STORE_ENABLED = '1';
    h.session = { user: { id: 'u1' } };
    for (const html of [renderToStaticMarkup(await BusinessPage()), renderToStaticMarkup(await SettingsPage())]) {
      expect(html.match(/data-fee-card-link/g)).toHaveLength(1);
      expect(hrefsIn(html)).toContain('/coach/business/fees');
      expect(html).toContain('What FEL keeps from a sale');
    }
    noNetwork();
  });
});

// Cyber F1: the page is never cached, and the flag-off 404 runs under a root layout that reads nothing of its own.
describe('PASSION-7 no-store and the root layout', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const nextConfig = require('../../next.config.js') as { headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]> };
  it('next.config sends Cache-Control: no-store for /coach/business/fees only', async () => {
    const rules = (await nextConfig.headers()).filter((r) => r.headers.some((x) => x.key === 'Cache-Control'));
    expect(rules.map((r) => r.source)).toEqual(['/coach/business/fees', '/coach/business/fees/', '/owner/problem-board', '/owner/problem-board/', '/owner/agent-yard/mini-control', '/owner/agent-yard/mini-control/', '/owner/change-queue', '/owner/change-queue/']);
    for (const r of rules) expect(r.headers).toEqual([{ key: 'Cache-Control', value: 'no-store' }]);
  });
  it('the root layout is dynamic and reads no session, cookie, header or database of its own, so the OFF 404 stays a 404 before any read', () => {
    const src = readFileSync(resolve(__dirname, '../../app/layout.tsx'), 'utf8');
    expect(src).toMatch(/export const dynamic = 'force-dynamic'/);
    expect(src).not.toMatch(/next-auth|next\/headers|@\/lib\/db|@\/lib\/auth|getServerSession|prisma|cookies\(|headers\(/);
  });
  it('the page itself is force-dynamic', () => {
    expect((PageModule as { dynamic?: string }).dynamic).toBe('force-dynamic');
  });
});
