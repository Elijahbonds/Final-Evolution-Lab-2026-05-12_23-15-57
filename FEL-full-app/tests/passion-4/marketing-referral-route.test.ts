// PASSION-4 C1: the hunk in the EXISTING GET /api/marketing/referral (app/api/marketing/referral/route.ts).
// Flag off (the default): the route behaves exactly as today — a signed-in caller of any age gets a code made for them,
// and neither isVerifiedAdult nor User.dobYear is read. Flag on: a minor, an unknown age and an exact-18-by-year account
// get { code: null, clicks: 0, signups: 0, conversions: 0, shardsEarned: 0 } and no code is made.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  strict: false,
  session: null as null | { user: { id?: string } },
  dob: new Map<string, number | null>(),
  codes: new Map<string, { code: string; clicks: number; signups: number }>(),
  calls: [] as Array<{ model: string; op: string }>,
}));
const guard = (model: string, op: string) => {
  h.calls.push({ model, op });
  if (h.strict && model === 'user') throw new Error('must not read User.dobYear (isVerifiedAdult) while the switch is off');
};
vi.mock('next-auth', () => ({ getServerSession: async () => h.session }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({
  prisma: {
    user: { findUnique: async (a: { where: { id: string } }) => { guard('user', 'findUnique'); return h.dob.has(a.where.id) ? { dobYear: h.dob.get(a.where.id) } : null; } },
    referralCode: {
      findUnique: async (a: { where: { userId?: string; code?: string } }) => {
        guard('referralCode', 'findUnique');
        const row = a.where.userId ? h.codes.get(a.where.userId) : [...h.codes.values()].find((r) => r.code === a.where.code);
        return row ? { ...row, _count: { conversions: 0 } } : null;
      },
      create: async (a: { data: { userId: string; code: string } }) => {
        guard('referralCode', 'create');
        const row = { code: a.data.code, clicks: 0, signups: 0 };
        h.codes.set(a.data.userId, row);
        return { id: 'rc', userId: a.data.userId, ...row };
      },
    },
    referralConversion: {
      aggregate: async () => { guard('referralConversion', 'aggregate'); return { _sum: { shardsAwarded: 0 } }; },
    },
  },
}));

import { GET } from '@/app/api/marketing/referral/route';

const Y = new Date().getFullYear();
const ORIGINAL = process.env.COACH_REFERRAL_TRACKING_ENABLED;
const EMPTY = { code: null, clicks: 0, signups: 0, conversions: 0, shardsEarned: 0 };

beforeEach(() => {
  delete process.env.COACH_REFERRAL_TRACKING_ENABLED;
  h.strict = false;
  h.session = { user: { id: 'u1' } };
  h.dob = new Map([['u1', Y - 30], ['teen', Y - 16], ['kid', Y - 10], ['edge', Y - 18], ['nodob', null]]);
  h.codes = new Map();
  h.calls = [];
});
afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.COACH_REFERRAL_TRACKING_ENABLED;
  else process.env.COACH_REFERRAL_TRACKING_ENABLED = ORIGINAL;
});

describe('PASSION-4 C1: GET /api/marketing/referral, switch OFF (the default)', () => {
  it.each([undefined, '', '0', 'false', 'off'])('COACH_REFERRAL_TRACKING_ENABLED=%j: a signed-in adult still gets a code, and User.dobYear is never read', async (v) => {
    if (v !== undefined) process.env.COACH_REFERRAL_TRACKING_ENABLED = v;
    h.strict = true;
    const r = await GET();
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.code).toMatch(/^[A-Z2-9]{5,12}$/);
    expect(h.codes.has('u1')).toBe(true);
    expect(h.calls.every((c) => c.model !== 'user')).toBe(true);
  });

  it.each(['teen', 'kid', 'edge', 'nodob'])('flag off: %s still gets a code made (the old behaviour; the switch is what adds the rule)', async (id) => {
    process.env.COACH_REFERRAL_TRACKING_ENABLED = '0';
    h.strict = true;
    h.session = { user: { id } };
    const r = await GET();
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.code).toMatch(/^[A-Z2-9]{5,12}$/);
    expect(h.codes.has(id)).toBe(true);
    expect(h.calls.every((c) => c.model !== 'user')).toBe(true);
  });
});

describe('PASSION-4 C1: GET /api/marketing/referral, switch ON', () => {
  beforeEach(() => { process.env.COACH_REFERRAL_TRACKING_ENABLED = '1'; });

  it.each([
    ['a teen (13–17)', 'teen'],
    ['under 13', 'kid'],
    ['exactly 18 by year (may be 17)', 'edge'],
    ['no birth year', 'nodob'],
    ['a missing user row', 'ghost'],
  ])('%s: {code:null,...} and no code is made', async (_n, id) => {
    h.session = { user: { id } };
    const r = await GET();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual(EMPTY);
    expect(h.codes.size).toBe(0);
    expect(h.calls.some((c) => c.op === 'create')).toBe(false);
    expect(h.calls.every((c) => c.model === 'user')).toBe(true); // the age check only
  });

  it('a verified adult still gets a code made once', async () => {
    const a = await (await GET()).json();
    expect(a.code).toMatch(/^[A-Z2-9]{5,12}$/);
    expect(h.codes.has('u1')).toBe(true);
    const created = h.calls.filter((c) => c.op === 'create').length;
    const b = await (await GET()).json();
    expect(b.code).toBe(a.code);
    expect(h.calls.filter((c) => c.op === 'create')).toHaveLength(created);
  });
});
