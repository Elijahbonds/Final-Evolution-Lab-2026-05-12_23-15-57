// PASSION-6-HARDEN: the real POST /api/marketing/b2b-demo handler (database, session and viewer mocked, the real limiter and the real
// origin and client-address code). B2: a same-origin POST succeeds, every cross-origin or originless POST is refused before anything
// is read or saved. B1: the per-client cap keys on the TRUSTED address (TRUSTED_PROXY_HOPS), never on a forged X-Forwarded-For.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ strict: false, band: 'anon' as string, saved: [] as unknown[], touched: 0 }));
const trip = (what: string) => { h.touched++; if (h.strict) throw new Error(`must not touch ${what}`); };
vi.mock('@/lib/db', () => ({ prisma: new Proxy({}, { get: (_t, k) => { trip(`prisma.${String(k)}`); throw new Error(`unexpected prisma.${String(k)}`); } }) }));
vi.mock('next-auth', () => ({ getServerSession: async () => { trip('the session'); return null; } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/headers', () => ({ cookies: () => { trip('the cookies'); return { get: () => undefined }; } }));
vi.mock('@/lib/marketing/b2bDemoViewer', () => ({ viewerBand: async () => { trip('the viewer'); return h.band; } }));
vi.mock('@/lib/creator/inquiryStore', () => ({ saveInquiry: async (_db: unknown, rec: unknown) => { trip('the store'); h.saved.push(rec); return { ok: true, id: 'row' }; } }));

import { POST } from '@/app/api/marketing/b2b-demo/route';
import { resetRateLimitMemory } from '@/lib/rate-limit';

const KEYS = ['B2B_MIRROR_DEMO_ENABLED', 'NEXTAUTH_URL', 'TRUSTED_PROXY_HOPS'] as const;
const ORIGINAL = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const SITE = 'https://fel.example';
const valid = { orgName: 'Iron Works Gym', orgType: 'gym', contactName: 'Sam Lee', email: 'sam@example.com', youngest: 'adults', runMirror: true, adultContact: true, consent: true };
const post = (headers: Record<string, string | undefined> = {}, body: unknown = valid) => {
  const hd: Record<string, string> = { 'content-type': 'application/json' };
  for (const [k, v] of Object.entries(headers)) if (v !== undefined) hd[k] = v;
  return POST(new Request(`${SITE}/api/marketing/b2b-demo`, { method: 'POST', headers: hd, body: JSON.stringify(body) }));
};
const same = { origin: SITE };

beforeEach(() => {
  for (const k of KEYS) delete process.env[k];
  process.env.B2B_MIRROR_DEMO_ENABLED = '1'; process.env.NEXTAUTH_URL = SITE;
  h.strict = false; h.band = 'anon'; h.saved = []; h.touched = 0; resetRateLimitMemory();
});
afterEach(() => { for (const k of KEYS) { if (ORIGINAL[k] === undefined) delete process.env[k]; else process.env[k] = ORIGINAL[k]; } });

describe('B2: the Origin must exactly equal the NEXTAUTH_URL origin', () => {
  it('a same-origin POST succeeds: 201, one row, no-store', async () => {
    const res = await post(same);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, youth: false, mirror: true });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(h.saved).toHaveLength(1);
  });
  it('the switch off is still a 404 first, before the origin is even read', async () => {
    delete process.env.B2B_MIRROR_DEMO_ENABLED; h.strict = true;
    const trap = new Proxy({}, { get: () => { throw new Error('the request must not be read while the switch is off'); } }) as unknown as Request;
    expect((await POST(trap)).status).toBe(404);
  });
  it.each([
    ['a cross-origin POST', { origin: 'https://evil.example' }],
    ['a look-alike host', { origin: 'https://fel.example.evil.example' }],
    ['http instead of https', { origin: 'http://fel.example' }],
    ['another port', { origin: 'https://fel.example:8443' }],
    ['no Origin header at all', {}],
    ['Origin: null (sandboxed frame, file page)', { origin: 'null' }],
    ['an unparseable Origin', { origin: 'not an origin' }],
    ['an Origin with a path', { origin: 'https://fel.example/x' }],
    ['a Referer that matches but no Origin', { referer: `${SITE}/work-with-us/demo` }],
  ])('%s is refused 403 bad_origin; nothing is read or saved', async (_l, headers) => {
    h.strict = true;
    const res = await post(headers as Record<string, string>);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'bad_origin' });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(h.saved).toEqual([]);
    expect(h.touched).toBe(0);
  });
  it.each([undefined, '', 'nonsense'])('NEXTAUTH_URL=%j: every POST is refused, even one whose Origin looks right', async (v) => {
    if (v === undefined) delete process.env.NEXTAUTH_URL; else process.env.NEXTAUTH_URL = v;
    h.strict = true;
    expect((await post(same)).status).toBe(403);
    expect(h.saved).toEqual([]);
  });
  it('the origin check is before the body is read: a cross-origin JSON post with a body the route would 413 is 403; a cross-origin form post is a 415 (header-only), nothing saved', async () => {
    const big = await post({ origin: 'https://evil.example' }, { ...valid, message: 'x'.repeat(25_000) });
    expect(big.status).toBe(403);
    const form = await POST(new Request(`${SITE}/api/marketing/b2b-demo`, { method: 'POST', headers: { 'content-type': 'text/plain', origin: 'https://evil.example' }, body: 'x' }));
    expect(form.status).toBe(415);
    expect(h.saved).toEqual([]);
  });
});

describe('B1: the per-client cap keys on the trusted address', () => {
  const xff = (list: string) => ({ ...same, 'x-forwarded-for': list });
  const unique = (i: number) => ({ ...valid, email: `u${i}@example.com` });

  it('TRUSTED_PROXY_HOPS=2: the 11th request from one trusted client is 429 even when each one forges a new first X-Forwarded-For entry', async () => {
    process.env.TRUSTED_PROXY_HOPS = '2';
    for (let i = 0; i < 10; i++) expect((await post(xff(`10.9.${i}.1, 203.0.113.9, 35.191.0.7`), unique(i))).status, `request ${i}`).toBe(201);
    const res = await post(xff('10.9.99.1, 203.0.113.9, 35.191.0.7'), unique(99));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(h.saved).toHaveLength(10);
  });
  it('a different trusted client still gets through while the first is capped', async () => {
    process.env.TRUSTED_PROXY_HOPS = '2';
    for (let i = 0; i < 11; i++) await post(xff('1.1.1.1, 203.0.113.9, 35.191.0.7'), unique(i));
    expect((await post(xff('1.1.1.1, 203.0.113.9, 35.191.0.7'), unique(50))).status).toBe(429);
    expect((await post(xff('1.1.1.1, 198.51.100.4, 35.191.0.7'), unique(51))).status).toBe(201);
  });
  it('a cap hit by one client leaves the shared allowance and other clients alone (the client check runs first)', async () => {
    process.env.TRUSTED_PROXY_HOPS = '2';
    for (let i = 0; i < 30; i++) await post(xff('1.1.1.1, 203.0.113.9, 35.191.0.7'), unique(i)); // 10 saved, 20 turned away before the shared counter
    for (let i = 0; i < 30; i++) expect((await post(xff('1.1.1.1, 198.51.100.5, 35.191.0.7'), unique(100 + i))).status, `other ${i}`).toBe(i < 10 ? 201 : 429);
    expect(h.saved).toHaveLength(20);
  });
  it('TRUSTED_PROXY_HOPS unset: no per-client key at all (the email and shared caps still apply), and X-Forwarded-For is never trusted', async () => {
    for (let i = 0; i < 12; i++) expect((await post(xff(`10.0.0.${i}, 203.0.113.9, 35.191.0.7`), unique(i))).status).toBe(201);
    expect(h.saved).toHaveLength(12);
  });
  it('the per-email cap (3) and the shared cap (40) are still the backstops with a trusted address present', async () => {
    process.env.TRUSTED_PROXY_HOPS = '2';
    for (let i = 0; i < 3; i++) expect((await post(xff('2.2.2.2, 203.0.113.9, 35.191.0.7'))).status).toBe(201);
    expect((await post(xff('2.2.2.2, 203.0.113.9, 35.191.0.7'))).status).toBe(429);
  });
  it('a list shorter than the hop count (not from our chain) gives no per-client key, so it is not capped by an address', async () => {
    process.env.TRUSTED_PROXY_HOPS = '2';
    for (let i = 0; i < 12; i++) expect((await post(xff('203.0.113.9'), unique(i))).status).toBe(201);
  });
  it('the address is never on the saved row', async () => {
    process.env.TRUSTED_PROXY_HOPS = '2';
    await post(xff('1.1.1.1, 203.0.113.9, 35.191.0.7'));
    expect(h.saved).toHaveLength(1);
    expect(JSON.stringify(h.saved[0])).not.toMatch(/203\.0\.113\.9|35\.191|1\.1\.1\.1|forwarded/i);
  });
});
