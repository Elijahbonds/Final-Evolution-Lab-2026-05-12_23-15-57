// PASSION-6: POST /api/marketing/b2b-demo, the real handler with the database, the viewer and the session mocked. OFF (the default): a 404
// before the body, the viewer, the limiter or the database is touched. ON: JSON only, small bodies, then the order in submitB2bDemo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ strict: false, band: 'anon' as string, saved: [] as unknown[], saveResult: { ok: true, id: 'row' } as unknown }));
const trip = (what: string) => { if (h.strict) throw new Error(`the route must not touch ${what} while the switch is off`); };
vi.mock('@/lib/db', () => ({ prisma: new Proxy({}, { get: (_t, k) => { trip(`prisma.${String(k)}`); throw new Error(`unexpected prisma.${String(k)}`); } }) }));
vi.mock('next-auth', () => ({ getServerSession: async () => { trip('the session'); return null; } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/headers', () => ({ cookies: () => { trip('the cookies'); return { get: () => undefined }; } }));
vi.mock('@/lib/marketing/b2bDemoViewer', () => ({ viewerBand: async () => { trip('the viewer'); return h.band; } }));
vi.mock('@/lib/creator/inquiryStore', () => ({ saveInquiry: async (_db: unknown, rec: unknown) => { trip('the store'); h.saved.push(rec); return h.saveResult; } }));

import { POST } from '@/app/api/marketing/b2b-demo/route';
import { resetRateLimitMemory } from '@/lib/rate-limit';

const ORIGINAL = process.env.B2B_MIRROR_DEMO_ENABLED;
const ORIGINAL_SITE = process.env.NEXTAUTH_URL;
const valid = { orgName: 'Iron Works Gym', orgType: 'gym', contactName: 'Sam Lee', email: 'sam@example.com', youngest: 'adults', runMirror: true, adultContact: true, consent: true };
const req = (body: unknown, headers: Record<string, string> = { 'content-type': 'application/json', origin: 'http://127.0.0.1' }) =>
  new Request('http://127.0.0.1/api/marketing/b2b-demo', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });

beforeEach(() => { process.env.NEXTAUTH_URL = 'http://127.0.0.1'; delete process.env.B2B_MIRROR_DEMO_ENABLED; h.strict = false; h.band = 'anon'; h.saved = []; h.saveResult = { ok: true, id: 'row' }; resetRateLimitMemory(); });
afterEach(() => { if (ORIGINAL_SITE === undefined) delete process.env.NEXTAUTH_URL; else process.env.NEXTAUTH_URL = ORIGINAL_SITE; if (ORIGINAL === undefined) delete process.env.B2B_MIRROR_DEMO_ENABLED; else process.env.B2B_MIRROR_DEMO_ENABLED = ORIGINAL; });

describe('PASSION-6 route, switch OFF (the default)', () => {
  it.each([undefined, '', '0', 'false', 'off', 'no'])('B2B_MIRROR_DEMO_ENABLED=%j: 404 closed, the request is never read, nothing is touched', async (v) => {
    if (v !== undefined) process.env.B2B_MIRROR_DEMO_ENABLED = v;
    h.strict = true;
    const trap = new Proxy({}, { get: () => { throw new Error('the request must not be read while the switch is off'); } }) as unknown as Request;
    const res = await POST(trap);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'closed' });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(h.saved).toEqual([]);
  });
});

describe('PASSION-6 route, switch ON', () => {
  beforeEach(() => { process.env.B2B_MIRROR_DEMO_ENABLED = '1'; });

  it('a signed-out visitor with a good request: 201, one row in the existing table shape, no-store, nothing about the caller kept', async () => {
    const res = await POST(req(valid));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true, youth: false, mirror: true });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(h.saved).toHaveLength(1);
    expect(h.saved[0]).toMatchObject({ source: 'b2b-demo', brand: 'Iron Works Gym', email: 'sam@example.com' });
    expect(JSON.stringify(h.saved[0])).not.toMatch(/127\.0\.0\.1|x-forwarded/i);
  });
  it('JSON only: a form post is 415 and nothing is saved', async () => {
    for (const ct of ['application/x-www-form-urlencoded', 'text/plain', 'multipart/form-data; boundary=x']) {
      expect((await POST(req('orgName=x', { 'content-type': ct }))).status, ct).toBe(415);
    }
    expect((await POST(req('{}', {}))).status).toBe(415);
    expect(h.saved).toEqual([]);
  });
  it('a big body is 413 and a broken one is a 400, neither saved', async () => {
    expect((await POST(req(JSON.stringify({ ...valid, message: 'x'.repeat(25_000) })))).status).toBe(413);
    expect((await POST(req('{not json'))).status).toBe(400);
    expect(h.saved).toEqual([]);
  });
  it.each(['minor', 'no_user', 'flagged'])('a %s viewer is refused 403 and nothing is saved', async (band) => {
    h.band = band;
    const res = await POST(req(valid));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('adults_only');
    expect(h.saved).toEqual([]);
  });
  it('no birth year: 403 age_required; a verified adult: 201', async () => {
    h.band = 'age_required';
    expect((await (await POST(req(valid))).json()).error).toBe('age_required');
    h.band = 'adult';
    expect((await POST(req({ ...valid, email: 'adult@example.com' }))).status).toBe(201);
  });
  it('under 13 in the program is a 400 and is not saved', async () => {
    const res = await POST(req({ ...valid, youngest: 'under-13' }));
    expect(res.status).toBe(400);
    expect(h.saved).toEqual([]);
  });
  it('the same email more than 3 times in the window is a 429 with Retry-After (real limiter)', async () => {
    for (let i = 0; i < 3; i++) expect((await POST(req(valid))).status).toBe(201);
    const res = await POST(req(valid));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(h.saved).toHaveLength(3);
  });
  it('the shared limit stops a rotating-email flood at 40 (real limiter)', async () => {
    let last = 0;
    for (let i = 0; i < 41; i++) last = (await POST(req({ ...valid, email: `a${i}@example.com` }))).status;
    expect(last).toBe(429);
    expect(h.saved).toHaveLength(40);
  });
  it('the existing table not applied yet: an honest 503, and a failure is a 500 without detail', async () => {
    h.saveResult = { ok: false, reason: 'unavailable' };
    const res = await POST(req(valid));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('demo_unavailable');
    h.saveResult = { ok: false, reason: 'failed' };
    expect((await POST(req({ ...valid, email: 'b@example.com' }))).status).toBe(500);
  });
});
