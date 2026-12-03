// REFERRAL-AGE-GATE-2: GET /api/marketing/referral (the Invite card on /profile/edit) mints a ReferralCode for a verified
// adult only. Anyone else gets the same empty 200 the card already handles (code null, zeros): no code is created, and a code
// they already hold (from before this gate) is not shown. New file; PASSION-4's flag-on gate is a separate lane's.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  session: null as null | { user: { id?: string } },
  dob: new Map<string, number | null | 'THROW'>(),
  codes: new Map<string, { code: string; clicks: number; signups: number }>(),
  calls: [] as string[],
  fail: false,
}));
vi.mock('next-auth', () => ({ getServerSession: async () => h.session }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({
  prisma: {
    user: {
      findUnique: async (a: { where: { id: string }; select: unknown }) => {
        h.calls.push(`user.findUnique:${JSON.stringify(a.select)}`);
        const v = h.dob.get(a.where.id);
        if (v === 'THROW') throw new Error('db down');
        return h.dob.has(a.where.id) ? { dobYear: v } : null;
      },
    },
    referralCode: {
      findUnique: async (a: { where: { userId?: string } }) => {
        h.calls.push('referralCode.findUnique');
        if (h.fail) throw new Error('boom');
        const row = a.where.userId ? h.codes.get(a.where.userId) : undefined;
        return row ? { ...row, _count: { conversions: 2 } } : null;
      },
      create: async (a: { data: { userId: string; code: string } }) => {
        h.calls.push('referralCode.create');
        const row = { code: a.data.code, clicks: 0, signups: 0 };
        h.codes.set(a.data.userId, row);
        return { id: 'rc', userId: a.data.userId, ...row };
      },
    },
    referralConversion: { aggregate: async () => { h.calls.push('referralConversion.aggregate'); return { _sum: { shardsAwarded: 50 } }; } },
  },
}));

import { GET } from '@/app/api/marketing/referral/route';

const Y = new Date().getFullYear();
const EMPTY = { code: null, clicks: 0, signups: 0, conversions: 0, shardsEarned: 0 };

beforeEach(() => {
  h.session = { user: { id: 'adult' } };
  h.dob = new Map<string, number | null | 'THROW'>([['adult', Y - 30], ['teen', Y - 16], ['kid', Y - 10], ['edge', Y - 18], ['nodob', null], ['err', 'THROW']]);
  h.codes = new Map();
  h.calls = [];
  h.fail = false;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('GET /api/marketing/referral', () => {
  it('no session: 401, and nothing is read', async () => {
    h.session = null;
    const res = await GET();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthorized' });
    expect(h.calls).toEqual([]);
  });

  it('a verified adult gets a code made and real stats (unchanged)', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.code).toMatch(/^[A-Z0-9]{6,12}$/);
    expect(body).toMatchObject({ clicks: 0, signups: 0, conversions: 2, shardsEarned: 50 });
    expect(h.calls).toContain('referralCode.create');
    expect(h.codes.has('adult')).toBe(true);
  });

  it.each(['teen', 'kid', 'edge', 'nodob', 'err', 'no-such-user'])('%s: 200 with the empty shape and no code is created', async (who) => {
    h.session = { user: { id: who } };
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(EMPTY);
    expect(h.calls).not.toContain('referralCode.create');
    expect(h.calls).not.toContain('referralCode.findUnique');
    expect(h.calls).not.toContain('referralConversion.aggregate');
    expect(h.codes.size).toBe(0);
  });

  it('a minor who already holds a code from before the gate is not shown it', async () => {
    h.codes.set('teen', { code: 'OLDCODE1', clicks: 4, signups: 1 });
    h.session = { user: { id: 'teen' } };
    expect(await (await GET()).json()).toEqual(EMPTY);
    expect(h.codes.get('teen')).toEqual({ code: 'OLDCODE1', clicks: 4, signups: 1 });
  });

  it('only User.dobYear is read for the age (explicit select)', async () => {
    await GET();
    expect(h.calls[0]).toBe('user.findUnique:{"dobYear":true}');
  });

  it('a server failure for an adult is still a 500 server_error', async () => {
    h.fail = true;
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'server_error' });
  });
});
