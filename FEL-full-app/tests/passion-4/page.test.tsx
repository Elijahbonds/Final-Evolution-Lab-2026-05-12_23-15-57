// PASSION-4: /profile/referrals rendered for real (next-auth, prisma and next/navigation mocked). OFF: a 404 before any read.
// ON: adults see the link card; everyone else one stop line with no links; robots index:false, follow:false; no generateMetadata.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const h = vi.hoisted(() => ({ strict: false, session: null as null | { user: { id?: string } }, dob: null as number | null, code: null as null | string, reads: 0, throwDb: false, throwCode: false }));
const guard = (what: string) => { if (h.strict) throw new Error(`must not read ${what} while the switch is off`); h.reads++; };
vi.mock('next-auth', () => ({ getServerSession: async () => { guard('the session'); return h.session; } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}));
vi.mock('@/lib/db', () => ({
  prisma: {
    user: { findUnique: async () => { guard('the user'); if (h.throwDb) throw new Error('down'); return { dobYear: h.dob }; } },
    referralCode: { findUnique: async () => { guard('the code'); if (h.throwCode) throw new Error('down'); return h.code ? { code: h.code, clicks: 4, signups: 1 } : null; }, create: async () => { throw new Error('a page view must not write'); } },
    marketingLead: { count: async () => { guard('the leads'); return 2; } },
  },
}));

import Page, * as PageModule from '@/app/profile/referrals/page';

const Y = new Date().getFullYear();
const ORIGINAL = process.env.COACH_REFERRAL_TRACKING_ENABLED;
const render = async () => renderToStaticMarkup(await Page());

beforeEach(() => { delete process.env.COACH_REFERRAL_TRACKING_ENABLED; h.strict = false; h.session = { user: { id: 'u1' } }; h.dob = Y - 30; h.code = null; h.reads = 0; h.throwDb = false; h.throwCode = false; });
afterEach(() => { if (ORIGINAL === undefined) delete process.env.COACH_REFERRAL_TRACKING_ENABLED; else process.env.COACH_REFERRAL_TRACKING_ENABLED = ORIGINAL; });

describe('PASSION-4 page, switch OFF (the default)', () => {
  it.each([undefined, '', '0', 'false', 'off'])('COACH_REFERRAL_TRACKING_ENABLED=%j: 404 before any session or database read', async (v) => {
    if (v !== undefined) process.env.COACH_REFERRAL_TRACKING_ENABLED = v;
    h.strict = true;
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
    h.session = null;
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
  });
});

describe('PASSION-4 page, switch ON', () => {
  beforeEach(() => { process.env.COACH_REFERRAL_TRACKING_ENABLED = '1'; });

  it('an adult with no link yet: the card with the create button, no link, and zero counts; the view wrote nothing', async () => {
    const html = await render();
    expect(html).toContain('data-coach-referral="open"');
    expect(html).toContain('data-referral-create');
    expect(html).not.toContain('data-referral-link');
    expect(html).toContain('An in-game thank-you of shards and Lab Credits may apply');
    expect(html).toContain('There is no cash payout');
    expect(html).not.toContain('does not pay anything');
  });

  it('an adult with a link: the path and the counts (visits 4, waiting 2, signed up 1)', async () => {
    h.code = 'ABCDEFGH23';
    const html = await render();
    expect(html).toContain('/?ref=ABCDEFGH23');
    expect(html).toContain('data-referral-copy');
    expect(html).toMatch(/>4<\/dd>.*>2<\/dd>.*>1<\/dd>/);
  });

  it.each([['a teen', Y - 16], ['under 13', Y - 10], ['exactly 18 by year', Y - 18], ['no birth year', null]])('%s: one stop line, no links, never the card', async (_n, y) => {
    h.dob = y as number | null;
    const html = await render();
    expect(html).toContain('data-coach-referral="adults-only"');
    expect(html).not.toContain('data-coach-referral="open"');
    expect(html).not.toMatch(/href=|data-referral-|ref=/);
  });

  it('a session with no user id: the stop card, nothing read after the session', async () => {
    for (const s of [{ user: {} }, { user: { id: '' } }]) { h.session = s; h.reads = 0; const html = await render(); expect(html).toContain('data-coach-referral="no-user"'); expect(h.reads).toBe(1); }
  });

  it('signed out goes to sign-in and back', async () => {
    h.session = null;
    await expect(render()).rejects.toThrow('REDIRECT /login?next=%2Fprofile%2Freferrals');
  });

  it('a failed birth-year read fails closed (adults-only line); a failed code read is the "unavailable" line, never an error page', async () => {
    h.throwDb = true;
    expect(await render()).toContain('data-coach-referral="adults-only"');
    h.throwDb = false; h.throwCode = true;
    expect(await render()).toContain('data-coach-referral="unavailable"');
  });
});

describe('PASSION-4 page metadata', () => {
  it('is not indexed and its links are not followed; rendered per request; no generateMetadata', () => {
    expect((PageModule as { metadata?: { robots?: unknown } }).metadata?.robots).toEqual({ index: false, follow: false });
    expect((PageModule as { dynamic?: string }).dynamic).toBe('force-dynamic');
    expect((PageModule as Record<string, unknown>).generateMetadata).toBeUndefined();
  });
});
