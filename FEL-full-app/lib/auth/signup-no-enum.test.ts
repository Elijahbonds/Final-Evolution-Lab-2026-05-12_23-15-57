// SIGNUP-NO-ENUM: POST /api/signup gives a taken email the same status and the same body as a new one, so the route
// cannot be used to find out who has an account. The new email still gets a real account; the taken one gets nothing.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  taken: new Set<string>(),
  creates: [] as string[],
  profiles: [] as unknown[],
  events: [] as unknown[],
  emails: [] as unknown[],
  grants: [] as unknown[],
  referrals: [] as unknown[],
  guestUpdates: [] as unknown[],
}));
vi.mock('@/lib/db', () => ({
  prisma: {
    user: {
      // The unique index on User.email, as Prisma reports it: P2002 on a second create.
      create: async ({ data }: { data: { email: string } }) => {
        h.creates.push(data.email);
        if (data.email === 'boom@fel.test') throw Object.assign(new Error('Foreign key constraint failed'), { code: 'P2003' });
        if (h.taken.has(data.email)) throw Object.assign(new Error('Unique constraint failed on the fields: (`email`)'), { code: 'P2002' });
        h.taken.add(data.email);
        return { id: `u-${data.email}`, ...data };
      },
    },
    playerProfile: { create: async (a: unknown) => { h.profiles.push(a); return a; } },
    guestSession: { findUnique: async () => null, update: async (a: unknown) => { h.guestUpdates.push(a); return null; } },
  },
}));
vi.mock('next/headers', () => ({ cookies: () => ({ get: () => undefined }) }));
vi.mock('bcryptjs', () => ({ default: { hash: async () => 'hashed' } }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: () => ({ ok: true, retryAfterSec: 0 }), clientKeyFromHeaders: () => '203.0.113.9' }));
vi.mock('@/lib/rate-limits/policy', () => ({ checkRateLimits: async () => ({ ok: true }), retryAfterHeaders: () => ({}) }));
vi.mock('@/lib/analytics-server', () => ({ recordServerEvent: async (e: unknown) => { h.events.push(e); } }));
vi.mock('@/lib/marketing/email', () => ({ sendWelcomeEmail: (...a: unknown[]) => { h.emails.push(a); } }));
vi.mock('@/lib/marketing/referral', () => ({ convertReferralOnSignup: async (_db: unknown, a: unknown) => { h.referrals.push(a); } }));
vi.mock('@/lib/wallet/wallet-service', () => ({ applyLc: async (_db: unknown, a: unknown) => { h.grants.push(a); return { balanceAfter: 500 }; } }));

import { POST } from '@/app/api/signup/route';

async function signup(email: string) {
  const res = await POST(new Request('http://fel.test/api/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'secret1', name: 'A', birthYear: 1990 }),
  }));
  return { status: res.status, body: await res.text(), headers: [...res.headers.entries()] };
}

describe('POST /api/signup does not reveal whether an email is taken (SIGNUP-NO-ENUM)', () => {
  beforeEach(() => {
    h.taken = new Set(['taken@fel.test']);
    h.creates = [];
    h.profiles = [];
    h.events = [];
    h.emails = [];
    h.grants = [];
    h.referrals = [];
    h.guestUpdates = [];
  });

  it('a taken email and a new email get the identical status, body and headers (never 409)', async () => {
    const fresh = await signup('new@fel.test');
    const taken = await signup('taken@fel.test');
    expect(h.creates).toEqual(['new@fel.test', 'taken@fel.test']);
    expect(fresh.status).toBe(200);
    expect(taken.status).toBe(fresh.status);
    expect(taken.status).not.toBe(409);
    expect(taken.body).toBe(fresh.body);
    expect(taken.headers).toEqual(fresh.headers);
    expect(JSON.parse(taken.body)).toEqual({ ok: true });
    expect(taken.body).not.toMatch(/exist|taken|already|in use/i);
  });

  it('the new email still gets a real account; the taken one gets no profile, grant, event, referral or email', async () => {
    await signup('new@fel.test');
    expect(h.profiles).toHaveLength(1);
    expect(h.grants).toEqual([expect.objectContaining({ delta: 500, reasonCode: 'WELCOME_GRANT' })]);
    expect(h.emails).toEqual([['new@fel.test', 'A']]);
    const count = () => ({
      profiles: h.profiles.length, grants: h.grants.length, events: h.events.length,
      emails: h.emails.length, referrals: h.referrals.length, guestUpdates: h.guestUpdates.length,
    });
    const after = count();
    await signup('taken@fel.test');
    expect(count()).toEqual(after);
  });

  it('the same email signed up twice: the second reply matches the first', async () => {
    const first = await signup('twice@fel.test');
    const second = await signup('twice@fel.test');
    expect(second).toEqual(first);
    expect(h.profiles).toHaveLength(1);
  });

  it('only the unique-email collision is answered as accepted: any other create error is still a 500', async () => {
    const vErr = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boom = await signup('boom@fel.test');
    vErr.mockRestore();
    expect(boom.status).toBe(500);
    expect(JSON.parse(boom.body)).not.toEqual({ ok: true });
    expect(h.profiles).toHaveLength(0);
  });
});
