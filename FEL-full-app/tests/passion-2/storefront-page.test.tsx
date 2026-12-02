// PASSION-2: /coach/[slug]/storefront, rendered with next-auth, prisma and the coach stores mocked (the switches are the real
// ones, driven by env). OFF (the default): a 404 before any session or database read, and /coach/[slug] is unchanged. ON: the
// shell shows brand, profile, offers (adults, words only) and check-in forms; never a price, a button or checkout.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const h = vi.hoisted(() => ({
  strict: false,
  session: null as null | { user: { id: string } },
  dobYear: null as number | null,
  instructor: null as null | Record<string, unknown>,
  reads: 0,
  instructorArgs: [] as unknown[],
}));
const guard = (what: string) => { if (h.strict) throw new Error(`storefront must not read ${what} while the switch is off`); h.reads++; };

vi.mock('next-auth', () => ({ getServerSession: async () => { guard('the session'); return h.session; } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
}));
vi.mock('@/lib/db', () => ({
  prisma: {
    user: { findUnique: async () => { guard('the user'); return { dobYear: h.dobYear }; } },
    instructor: { findUnique: async (args: unknown) => { guard('the instructor'); h.instructorArgs.push(args); return h.instructor; } },
  },
}));
vi.mock('@/lib/coach-business/server', () => ({ rawDb: () => { guard('the raw db'); return {}; } }));
vi.mock('@/lib/coach/brandingServer', () => ({
  brandingFor: async (_db: unknown, ids: string[]) => new Map([[ids[0], { name: 'Bonds Lab', accent: '#00E5FF', logoUrl: null }]]),
}));
vi.mock('@/lib/coach-business/store', () => ({
  businessReady: async () => true,
  activePackagesFor: async () => [
    { id: 'p1', coachId: 'c1', kind: 'monthly', title: 'Monthly coaching', summary: 'A plan for you.', priceCents: 12345, includes: ['Weekly updates'], capacity: 3, sessions: null, active: true, sortOrder: 0 },
    { id: 'p2', coachId: 'c1', kind: 'team_fee', title: 'Team fee', summary: '', priceCents: 5000, includes: ['x'], capacity: null, sessions: null, active: true, sortOrder: 1 },
  ],
}));
vi.mock('@/lib/coach/checkins/store', () => ({
  formsForCoach: async () => [
    { id: 'f1', coachId: 'c1', title: 'Sunday review', cadence: 'weekly', painCheck: false, questions: [{}, {}, {}], archivedAt: null },
    { id: 'f2', coachId: 'c1', title: 'Body check', cadence: 'weekly', painCheck: true, questions: [{}], archivedAt: null },
  ],
}));

import StorefrontPage, { metadata } from '@/app/coach/[slug]/storefront/page';
import CoachStorePage from '@/app/coach/[slug]/page';

const ADULT = new Date().getFullYear() - 30;
const TEEN = new Date().getFullYear() - 16;
const U13 = new Date().getFullYear() - 10;
const KEYS = ['COACH_STOREFRONT_ENABLED', 'COACH_STORE_ENABLED', 'COACH_MARKETPLACE_ENABLED', 'COACH_STORE_PAYMENTS_ENABLED'] as const;
const ORIGINAL = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const COACH = { slug: 'jane', userId: 'c1', published: true, displayName: 'Jane Coach', headline: 'Jump coach', bio: 'Ten years on the court.', specialties: ['Vertical jump'], certifications: [] };

const render = async (slug = 'jane') => renderToStaticMarkup(await StorefrontPage({ params: { slug } }));

beforeEach(() => {
  for (const k of KEYS) delete process.env[k];
  h.strict = false; h.session = { user: { id: 'u1' } }; h.dobYear = ADULT; h.instructor = { ...COACH }; h.reads = 0; h.instructorArgs = [];
});
afterEach(() => { for (const k of KEYS) { if (ORIGINAL[k] === undefined) delete process.env[k]; else process.env[k] = ORIGINAL[k]; } });

describe('PASSION-2 switch OFF (the default): exactly as today', () => {
  it.each([undefined, '', '0', 'false', 'off'])('COACH_STOREFRONT_ENABLED=%j: 404, no session or database read', async (v) => {
    if (v !== undefined) process.env.COACH_STOREFRONT_ENABLED = v;
    h.strict = true;
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
    h.session = null;
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('/coach/[slug] is still a 404 with the store and marketplace off, whether or not the storefront switch is on', async () => {
    h.strict = true;
    await expect(CoachStorePage({ params: { slug: 'jane' } })).rejects.toThrow('NEXT_NOT_FOUND');
    process.env.COACH_STOREFRONT_ENABLED = '1';
    await expect(CoachStorePage({ params: { slug: 'jane' } })).rejects.toThrow('NEXT_NOT_FOUND');
  });
});

describe('PASSION-2 switch ON', () => {
  beforeEach(() => { process.env.COACH_STOREFRONT_ENABLED = '1'; });

  it('a verified adult: brand, profile, offers in words, every check-in; no price, no button, no checkout', async () => {
    const html = await render();
    expect(html).toContain('data-storefront="adult"');
    expect(html).toContain('Bonds Lab');
    expect(html).toContain('Jane Coach');
    expect(html).toContain('data-storefront-offer="p1"');
    expect(html).not.toContain('data-storefront-offer="p2"');
    expect(html).toContain('For adults 18 and over.');
    expect(html).toContain('data-storefront-checkin="f1"');
    expect(html).toContain('data-storefront-checkin="f2"');
    expect(html).not.toMatch(/\$\s?\d|123\.45|<button|<form|checkout|stripe|\/book\/|Book now|Apply/i);
  });

  it('a teen, a signed-out visitor, or no birth year: free information only (no offers, no pain-check form)', async () => {
    for (const set of [() => { h.dobYear = TEEN; }, () => { h.session = null; }, () => { h.dobYear = null; }]) {
      set();
      const html = await render();
      expect(html).toContain('data-storefront="free"');
      expect(html).toContain('Jane Coach');
      expect(html).not.toContain('data-storefront-offers');
      expect(html).toContain('data-storefront-checkin="f1"');
      expect(html).not.toContain('data-storefront-checkin="f2"');
      h.session = { user: { id: 'u1' } }; h.dobYear = ADULT;
    }
  });

  it('under 13: blocked, and nothing about the coach is read', async () => {
    h.dobYear = U13;
    const before = h.reads;
    const html = await render();
    expect(html).toContain('data-storefront-blocked');
    expect(html).not.toContain('Jane Coach');
    expect(h.reads - before).toBe(2); // the session and the viewer's own birth year, nothing else
  });

  it('an unknown or unpublished coach is a 404', async () => {
    h.instructor = null;
    await expect(render('nobody')).rejects.toThrow('NEXT_NOT_FOUND');
    h.instructor = { ...COACH, published: false };
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('turning the storefront on leaves every payments and store switch off', async () => {
    const { isCoachStoreEnabled, isCoachStorePaymentsEnabled } = await import('@/lib/flags');
    expect(isCoachStoreEnabled()).toBe(false);
    expect(isCoachStorePaymentsEnabled()).toBe(false);
  });
});

// Cyber C1 / C2 / F3 (2026-12-02): the instructor read is an allowlist, nothing sensitive reaches the page, the page stays out of
// search, and a junk slug never reaches the database.
const SENTINELS = ['SENTINEL_HOURS_0900', 'SENTINEL_TZ_ZONE', 'SENTINEL_ADDRESS_12_SECRET_ST', 'SENTINEL_CARD_ID_77', 'SENTINEL_BLACKOUT', 'SENTINEL_AFFILIATION'];
const SENSITIVE_ROW = {
  ...COACH,
  weeklyHours: [{ day: 1, start: 'SENTINEL_HOURS_0900' }],
  blackoutDates: ['SENTINEL_BLACKOUT'],
  timeZone: 'SENTINEL_TZ_ZONE',
  businessMailingAddress: 'SENTINEL_ADDRESS_12_SECRET_ST',
  creatorCardId: 'SENTINEL_CARD_ID_77',
  affiliationLine: 'SENTINEL_AFFILIATION',
};

describe('PASSION-2 Cyber C1: the instructor read is an explicit allowlist', () => {
  beforeEach(() => { process.env.COACH_STOREFRONT_ENABLED = '1'; });

  it('findUnique is called with exactly the slug and exactly the public select keys, and nothing else', async () => {
    await render();
    expect(h.instructorArgs).toHaveLength(1);
    const args = h.instructorArgs[0] as { where: unknown; select?: Record<string, unknown>; include?: unknown };
    expect(args.where).toEqual({ slug: 'jane' });
    expect(args.include).toBeUndefined();
    expect(Object.keys(args).sort()).toEqual(['select', 'where']);
    expect(Object.keys(args.select ?? {}).sort()).toEqual(['bio', 'displayName', 'headline', 'published', 'specialties', 'userId']);
    expect(Object.values(args.select ?? {}).every((v) => v === true)).toBe(true);
    for (const banned of ['weeklyHours', 'blackoutDates', 'timeZone', 'businessMailingAddress', 'creatorCardId', 'affiliationLine']) {
      expect(args.select).not.toHaveProperty(banned);
    }
  });

  it('sentinel hours, time zone, address and card id planted in the row never appear in the markup (adult, teen, signed out, no year)', async () => {
    const viewers: Array<[string, () => void]> = [
      ['adult', () => {}],
      ['teen', () => { h.dobYear = TEEN; }],
      ['signed out', () => { h.session = null; }],
      ['no birth year', () => { h.dobYear = null; }],
    ];
    for (const [who, set] of viewers) {
      h.session = { user: { id: 'u1' } }; h.dobYear = ADULT; h.instructor = { ...SENSITIVE_ROW };
      set();
      const html = await render();
      expect(html, who).toContain('Jane Coach');
      for (const s of SENTINELS) expect(html, `${who}: ${s}`).not.toContain(s);
    }
  });
});

describe('PASSION-2 Cyber C2: not indexed', () => {
  it('metadata.robots is exactly noindex, nofollow', () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});

describe('PASSION-2 Cyber F3: the slug is checked before any read', () => {
  beforeEach(() => { process.env.COACH_STOREFRONT_ENABLED = '1'; });

  it.each(['', 'a', 'ab', 'Jane', 'jane_x', 'jane x', '-jane', 'jane-', 'a--b', '../etc/passwd', 'jane%20', 'jane/storefront', `a${'b'.repeat(40)}`, 'admin', 'programs', "x' OR '1'='1"])(
    'slug %j: 404 with no session, user or instructor read',
    async (slug) => {
      await expect(render(slug)).rejects.toThrow('NEXT_NOT_FOUND');
      expect(h.reads).toBe(0);
      expect(h.instructorArgs).toHaveLength(0);
    },
  );

  it('a non-string slug is a 404 with no read', async () => {
    await expect(StorefrontPage({ params: { slug: undefined as unknown as string } })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(h.reads).toBe(0);
  });

  it.each(['jane', 'jane-doe', 'coach-2', 'abc', `a${'b'.repeat(38)}c`])('a valid slug %j goes on to the read', async (slug) => {
    h.instructor = { ...COACH, slug };
    const html = await render(slug);
    expect(html).toContain('Jane Coach');
    expect(h.instructorArgs).toHaveLength(1);
  });
});
