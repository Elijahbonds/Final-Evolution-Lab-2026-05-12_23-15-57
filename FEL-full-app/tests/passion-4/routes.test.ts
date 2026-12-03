// PASSION-4: /api/coach/referral and the server half (lib/marketing/coachReferral.ts), with next-auth and prisma mocked.
// OFF (the default): a 404 before the session or the database is touched. ON: signed-in verified adults only; a read never
// writes; the one write makes the caller's own code once; every query names its columns; the answer holds no ids or emails.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  strict: false,
  session: null as null | { user: { id?: string } },
  dob: new Map<string, number | null>(),
  codes: new Map<string, { code: string; clicks: number; signups: number }>(),
  leads: 0,
  calls: [] as Array<{ model: string; op: string; args: Record<string, unknown> }>,
  failCreateWithP2002: 0,
  throwOnCodes: false,
}));
const guard = (what: string) => { if (h.strict) throw new Error(`must not touch ${what} while the switch is off`); };
vi.mock('next-auth', () => ({ getServerSession: async () => { guard('the session'); return h.session; } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => {
  const rec = (model: string, op: string, args: Record<string, unknown>) => { guard(`prisma.${model}`); h.calls.push({ model, op, args }); };
  return {
    prisma: {
      user: { findUnique: async (a: { where: { id: string } }) => { rec('user', 'findUnique', a); return h.dob.has(a.where.id) ? { dobYear: h.dob.get(a.where.id) } : null; } },
      referralCode: {
        findUnique: async (a: { where: { userId: string } }) => { rec('referralCode', 'findUnique', a); if (h.throwOnCodes) throw new Error('db host secret.internal:5432 down'); return h.codes.get(a.where.userId) ?? null; },
        create: async (a: { data: { userId: string; code: string } }) => {
          rec('referralCode', 'create', a);
          if (h.failCreateWithP2002 > 0) { h.failCreateWithP2002--; throw Object.assign(new Error('dup'), { code: 'P2002' }); }
          const row = { code: a.data.code, clicks: 0, signups: 0 }; h.codes.set(a.data.userId, row); return row;
        },
      },
      marketingLead: { count: async (a: Record<string, unknown>) => { rec('marketingLead', 'count', a); return h.leads; } },
    },
  };
});

import { GET, POST } from '@/app/api/coach/referral/route';
import { resetRateLimitMemory } from '@/lib/rate-limit';

const Y = new Date().getFullYear();
const ORIGINAL = process.env.COACH_REFERRAL_TRACKING_ENABLED;
const req = (method: string, headers: Record<string, string> = {}) => new Request('http://fel.test/api/coach/referral', { method, headers: { host: 'fel.test', ...headers } });
const dobSelects = () => h.calls.filter((c) => c.model === 'user');

beforeEach(() => {
  delete process.env.COACH_REFERRAL_TRACKING_ENABLED;
  h.strict = false; h.session = { user: { id: 'u1' } }; h.dob = new Map([['u1', Y - 30], ['teen', Y - 16], ['kid', Y - 10], ['nodob', null]]);
  h.codes = new Map(); h.leads = 0; h.calls = []; h.failCreateWithP2002 = 0; h.throwOnCodes = false; resetRateLimitMemory();
});
afterEach(() => { if (ORIGINAL === undefined) delete process.env.COACH_REFERRAL_TRACKING_ENABLED; else process.env.COACH_REFERRAL_TRACKING_ENABLED = ORIGINAL; });

describe('PASSION-4 route, switch OFF (the default)', () => {
  it.each([undefined, '', '0', 'false', 'off'])('COACH_REFERRAL_TRACKING_ENABLED=%j: 404 for GET and POST, no session or database read', async (v) => {
    if (v !== undefined) process.env.COACH_REFERRAL_TRACKING_ENABLED = v;
    h.strict = true;
    for (const r of [await GET(req('GET')), await POST(req('POST'))]) {
      expect(r.status).toBe(404);
      expect(await r.json()).toEqual({ error: 'not_found' });
    }
    h.session = null;
    expect((await GET(req('GET'))).status).toBe(404);
    expect(h.calls).toEqual([]);
  });
});

describe('PASSION-4 route, switch ON', () => {
  beforeEach(() => { process.env.COACH_REFERRAL_TRACKING_ENABLED = '1'; });

  it('signed out, or a session with no user id: 401 and nothing read', async () => {
    h.session = null;
    expect((await GET(req('GET'))).status).toBe(401);
    for (const s of [{ user: {} }, { user: { id: '' } }]) { h.session = s; expect((await POST(req('POST'))).status).toBe(401); }
    expect(h.calls).toEqual([]);
  });

  it.each(['teen', 'kid', 'nodob', 'ghost'])('%s: 403 adults_only, nothing created, nothing read after the age check', async (id) => {
    h.session = { user: { id } };
    for (const r of [await GET(req('GET')), await POST(req('POST'))]) {
      expect(r.status).toBe(403);
      expect(await r.json()).toEqual({ error: 'adults_only' });
    }
    expect(h.calls.every((c) => c.model === 'user')).toBe(true);
    expect(h.codes.size).toBe(0);
  });

  it('an exact-18-by-year account is refused (it may be 17)', async () => {
    h.dob.set('edge', Y - 18); h.session = { user: { id: 'edge' } };
    expect((await POST(req('POST'))).status).toBe(403);
    expect(h.codes.size).toBe(0);
  });

  it('GET reads only: no code yet gives null and creates nothing', async () => {
    const r = await GET(req('GET'));
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await r.json()).toEqual({ code: null, path: null, clicks: 0, signups: 0, pending: 0, windowDays: 30 });
    expect(h.calls.some((c) => c.op === 'create')).toBe(false);
  });

  it('POST makes the caller\'s own code once: 10 characters, well-formed, and a second POST returns the same one', async () => {
    const a = await (await POST(req('POST', { origin: 'http://fel.test' }))).json();
    expect(a.code).toMatch(/^[A-Z2-9]{10}$/);
    expect(a.path).toBe(`/?ref=${a.code}`);
    const b = await (await POST(req('POST'))).json();
    expect(b.code).toBe(a.code);
    expect(h.calls.filter((c) => c.op === 'create')).toHaveLength(1);
    expect((h.calls.find((c) => c.op === 'create')!.args as { data: unknown }).data).toEqual({ userId: 'u1', code: a.code });
  });

  it('a code collision is retried with a new code (P2002), then succeeds', async () => {
    h.failCreateWithP2002 = 2;
    const a = await (await POST(req('POST'))).json();
    expect(a.code).toMatch(/^[A-Z2-9]{10}$/);
    expect(h.calls.filter((c) => c.op === 'create')).toHaveLength(3);
  });

  it('codes are unguessable in practice: 200 codes, all distinct, all well-formed', async () => {
    const { generateReferralCode } = await import('@/lib/marketing/referral-core');
    const { cryptoRnd } = await import('@/lib/marketing/coachReferral');
    const set = new Set(Array.from({ length: 200 }, () => generateReferralCode(10, cryptoRnd)));
    expect(set.size).toBe(200);
    for (const c of set) expect(c).toMatch(/^[A-Z2-9]{10}$/);
  });

  it('a cross-site POST is refused before anything is read; a same-origin or header-less one is not', async () => {
    const r = await POST(req('POST', { origin: 'https://evil.test' }));
    expect(r.status).toBe(403);
    expect(h.calls).toEqual([]);
    expect((await POST(req('POST', { origin: 'http://fel.test' }))).status).toBe(200);
  });

  it('the write is rate limited per account: the 6th POST in a minute is a 429 with Retry-After', async () => {
    for (let i = 0; i < 5; i++) expect((await POST(req('POST'))).status).toBe(200);
    const r = await POST(req('POST'));
    expect(r.status).toBe(429);
    expect(Number(r.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('every query names its columns; the answer has only counts and the caller\'s own code', async () => {
    h.codes.set('u1', { code: 'ABCDEFGH23', clicks: 7, signups: 2 });
    h.leads = 3;
    const body = await (await GET(req('GET'))).json();
    expect(body).toEqual({ code: 'ABCDEFGH23', path: '/?ref=ABCDEFGH23', clicks: 7, signups: 2, pending: 3, windowDays: 30 });
    for (const c of h.calls.filter((x) => x.op === 'findUnique')) expect(c.args.select, `${c.model}.${c.op}`).toBeTruthy();
    expect(dobSelects()[0].args.select).toEqual({ dobYear: true });
    expect(h.calls.find((c) => c.model === 'referralCode')!.args.select).toEqual({ code: true, clicks: true, signups: true });
    const lead = h.calls.find((c) => c.model === 'marketingLead')!;
    expect(lead.op).toBe('count'); // a count: no lead row, email or name is ever read
    expect(JSON.stringify(lead.args.where)).toContain('"referredByCode":"ABCDEFGH23"');
    expect(JSON.stringify(body)).not.toMatch(/@|userId|"id"|email|name/);
  });

  it('a database failure is a bare 500 with no detail', async () => {
    h.throwOnCodes = true;
    const r = await GET(req('GET'));
    expect(r.status).toBe(500);
    expect(await r.json()).toEqual({ error: 'server_error' });
  });
});
