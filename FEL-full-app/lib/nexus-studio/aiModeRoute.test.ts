// finish-p10 (NEX-07, roadmap §2.7): POST /api/cell/mode, run for real with the session, the database and the model as stand-ins
// (the venue route's own test pattern, aiVenueRoute.test.ts). Its own flag first (off = the 404 the Studio gives, before anything);
// then the switch, signed in, the Studio's audience, a rate limit, teens and adults only, a capped body. What the model is sent is
// the description and the mode's data and NOTHING else (checked to the byte); what comes back is sanitised, never returned as text.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ session: { user: { id: 'adult-1', email: 'owner@example.com', name: 'Owner Name' } } as unknown, dobYear: 1980 as number | null | undefined, role: 'admin' as string | null }));
const getServerSession = vi.hoisted(() => ({ spy: vi.fn(async () => m.session) }));
const prisma = vi.hoisted(() => ({ models: { user: { findUnique: vi.fn(async () => (m.dobYear === undefined ? (m.role ? { role: m.role } : null) : { dobYear: m.dobYear, role: m.role })) } } }));

vi.mock('next-auth', () => ({ getServerSession: getServerSession.spy }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({
  prisma: new Proxy(prisma.models, {
    get: (t, prop) => {
      if (prop === 'then') return undefined;
      if (!(prop in t)) throw new Error(`the route touched prisma.${String(prop)}`);
      return (t as Record<string | symbol, unknown>)[prop];
    },
  }),
}));

import { POST } from '@/app/api/cell/mode/route';
import { aiModeSystem, aiModeUser, sanitizeAiModeEdits } from './aiModeEdits';
import { newModeDef, sanitizeModeDef } from './modeDef';
import { MODE_DESCRIPTIONS, OFFLINE_DRAFTS, modeCompletionBody } from '@/tests/helpers/aiMode';

const ENV = ['ABACUS_ENABLED', 'ABACUSAI_API_KEY', 'NEXUS_STUDIO_ENABLED', 'STUDIO_MODES_ENABLED'] as const;
const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
let fetchSpy: ReturnType<typeof vi.fn>;
let answer = OFFLINE_DRAFTS[0];
let users = 0;
let bodyReads = 0;

function req(body: unknown, raw?: string): Request {
  const r = new Request('http://localhost/api/cell/mode', { method: 'POST', body: raw ?? JSON.stringify(body), headers: { 'content-type': 'application/json' } });
  const text = r.text.bind(r);
  (r as unknown as { text: () => Promise<string> }).text = () => { bodyReads++; return text(); };
  return r;
}
const sent = () => JSON.parse(((fetchSpy.mock.calls[0] as unknown[])[1] as { body: string }).body) as { messages: Array<{ role: string; content: string }>; [k: string]: unknown };

beforeEach(() => {
  process.env.ABACUS_ENABLED = 'true';
  process.env.ABACUSAI_API_KEY = 'test-key-not-real';
  process.env.NEXUS_STUDIO_ENABLED = '1';
  process.env.STUDIO_MODES_ENABLED = '1';
  m.session = { user: { id: `adult-${++users}`, email: 'owner@example.com', name: 'Owner Name' } };
  m.dobYear = 1980;
  m.role = 'admin';
  bodyReads = 0;
  answer = OFFLINE_DRAFTS[0];
  fetchSpy = vi.fn(async () => modeCompletionBody(answer));
  vi.stubGlobal('fetch', fetchSpy);
  getServerSession.spy.mockClear();
  prisma.models.user.findUnique.mockClear();
});
afterEach(() => {
  for (const k of ENV) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  vi.unstubAllGlobals();
});

describe('the flag: off is today', () => {
  it('STUDIO_MODES_ENABLED unset: a 404 before the switch, the session, the database or the body; nothing leaves', async () => {
    delete process.env.STUDIO_MODES_ENABLED;
    const res = await POST(req({ description: 'x', mode: null }));
    expect(res.status).toBe(404);
    expect(getServerSession.spy).not.toHaveBeenCalled();
    expect(prisma.models.user.findUnique).not.toHaveBeenCalled();
    expect(bodyReads).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it('on, but the Studio itself off: still a 404', async () => {
    delete process.env.NEXUS_STUDIO_ENABLED;
    expect((await POST(req({ description: 'x', mode: null }))).status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it('the ABACUS switch off: 503 coming soon, before the session or the body', async () => {
    delete process.env.ABACUS_ENABLED;
    const res = await POST(req({ description: 'x', mode: null }));
    expect(res.status).toBe(503);
    expect(getServerSession.spy).not.toHaveBeenCalled();
    expect(bodyReads).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('who may ask (the venue builder\'s gates, in its order)', () => {
  it('signed out 401; outside the Studio audience 404; under 13 or an unknown age 403 — each before the body is read or anything is sent', async () => {
    m.session = null;
    expect((await POST(req({ description: 'x', mode: null }))).status).toBe(401);
    m.session = { user: { id: `u-${++users}` } };
    m.role = 'user';
    expect((await POST(req({ description: 'x', mode: null }))).status).toBe(404);
    m.role = 'admin';
    const y = new Date().getFullYear();
    for (const year of [y - 13, y - 5, null, undefined]) {
      m.session = { user: { id: `kid-${++users}` } };
      m.dobYear = year as number | null;
      const res = await POST(req({ description: 'x', mode: null }));
      expect(res.status, `dobYear ${year}`).toBe(403);
      expect(await res.json()).toEqual({ error: 'ai_builder_unavailable' });
    }
    expect(bodyReads).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it('a teen (13–17) may ask', async () => {
    m.dobYear = new Date().getFullYear() - 15;
    expect((await POST(req({ description: MODE_DESCRIPTIONS[0], mode: null }))).status).toBe(200);
  });
  it('a rate limit per account: the 7th in a minute is 429', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 7; i++) codes.push((await POST(req({ description: 'x', mode: null }))).status);
    expect(codes).toEqual([200, 200, 200, 200, 200, 200, 429]);
  });
  it('a body that is not a request: 400s and a 413, and the model is never called', async () => {
    expect((await POST(req({ mode: null }))).status).toBe(400);
    expect((await POST(req({ description: 'x'.repeat(601), mode: null }))).status).toBe(400);
    expect((await POST(req({ description: 'x', mode: { archetype: 'kart' } }))).status).toBe(400);
    expect((await POST(req(null, 'x'.repeat(64_001)))).status).toBe(413);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('what the model is sent: the description and the mode data, nothing else', () => {
  it('a new mode: the messages are exactly the system words and aiModeUser(description, the default mode)', async () => {
    const res = await POST(req({ description: MODE_DESCRIPTIONS[0], mode: null }));
    expect(res.status).toBe(200);
    const body = sent();
    expect(Object.keys(body).sort()).toEqual(['max_tokens', 'messages', 'model', 'response_format', 'stream']);
    expect(body.messages).toEqual([
      { role: 'system', content: aiModeSystem() },
      { role: 'user', content: aiModeUser(MODE_DESCRIPTIONS[0], newModeDef('Target Attack', undefined, 'mode_draft')) },
    ]);
  });

  it('an existing mode: its sanitised data and the description — and no account id, email, name, venue id or mode id', async () => {
    const mode = { ...newModeDef('Mine', 'venue_secret_7', 'mode_secret_9'), targets: [{ id: 't0', kind: 'still', at: [0, 1], size: 0.5, points: 10 }], extra: 'drop me' };
    await POST(req({ description: 'make it harder', mode, account: { email: 'x@y.z' }, characters: ['c1'] }));
    const words = JSON.stringify(sent().messages);
    expect(sent().messages[1].content).toBe(aiModeUser('make it harder', sanitizeModeDef(mode)!));
    for (const secret of [(m.session as { user: { id: string } }).user.id, 'owner@example.com', 'Owner Name', 'venue_secret_7', 'mode_secret_9', 'drop me', 'x@y.z', 'c1']) {
      expect(words, secret).not.toContain(secret);
    }
  });

  it('the answer comes back sanitised (the same as the browser would get from the sanitiser), never as the model\'s text', async () => {
    answer = OFFLINE_DRAFTS[1];   // fenced, with prose, an unknown op and a code string
    const body = await (await POST(req({ description: MODE_DESCRIPTIONS[1], mode: null }))).json();
    expect(body).toEqual(JSON.parse(JSON.stringify(sanitizeAiModeEdits(OFFLINE_DRAFTS[1]))));
    expect(body.dropped).toBe(2);
    expect(JSON.stringify(body)).not.toMatch(/Have fun|airhorn|wallet/);
  });

  it('a model failure is a 502 with no detail', async () => {
    fetchSpy.mockImplementationOnce(async () => new Response('boom', { status: 500 }));
    const res = await POST(req({ description: 'x', mode: null }));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'ai_failed' });
  });
});
