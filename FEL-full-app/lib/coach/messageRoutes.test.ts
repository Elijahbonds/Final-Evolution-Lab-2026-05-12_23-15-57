// COACH-AI Phase 8 (2026-10-07): the thread routes with the read markers, before and after the pending SQL.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const h = vi.hoisted(() => ({
  session: null as unknown,
  column: false,
  messages: [] as { id: string; programId: string; authorId: string; body: string; createdAt: Date; readAt?: Date | null }[],
  executed: [] as unknown[][],
  selects: [] as unknown[],
  // SAFETY FIX (owner 2026-12-28): the thread asks the client's age and guardian consent (lib/coach/threadConsent.ts).
  // This file's client has always been called 'teen', so that is what they are here: 15, with an accepted consent,
  // unless a test says otherwise. `user: 'offline'` is a read that throws.
  // OWNER'S ANSWERS (2026-12-28 7:57 PM PT; test update approved 9:02 PM PT): the consent that opens a teen's thread is
  // the COACH-TRAINING one, so each consent carries when it was requested (the only record of which wording was asked:
  // lib/coach/coachConsent.ts) and the birth year it recorded; the thread's rule reads every row (the teen gate).
  dobYear: null as number | null | 'offline' | 'no-row',
  consents: [] as { id: string; menteeId: string; requestedAt: Date; acceptedAt: Date | null; revokedAt: Date | null; menteeBirthYear?: number | null }[],
  creates: 0,
}));
// The coach-training wording is not live in the real module (null: every teen fails closed). This suite stands AFTER
// go-live, the wording live from 2026-01-01, as the other coach-loop suites do (tests/helpers/coachConsent.ts);
// `cc.since = null` in a test is today's state.
const cc = vi.hoisted(() => ({ since: new Date('2026-01-01') as Date | null }));
vi.mock('@/lib/coach/coachConsent', async (orig) => (await import('@/tests/helpers/coachConsent')).coachConsentAt(await orig(), () => cc.since));
vi.mock('next-auth', () => ({ getServerSession: async () => h.session }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({
  prisma: {
    coachingProgram: { findUnique: async ({ where }: any) => (where.id === 'p1' ? { id: 'p1', coachId: 'coach', clientId: 'teen' } : null) },
    user: {
      findUnique: async ({ where }: any) => {
        if (h.dobYear === 'offline') throw new Error('user is offline');
        return where.id === 'teen' && h.dobYear !== 'no-row' ? { dobYear: h.dobYear } : null;
      },
    },
    guardianConsent: {
      findFirst: async ({ where }: any) => h.consents.find((c) => c.menteeId === where.menteeId && c.acceptedAt !== null && c.revokedAt === null) ?? null,
      findMany: async ({ where }: any) => h.consents.filter((c) => c.menteeId === where.menteeId),
    },
    programMessage: {
      findMany: async ({ orderBy, take, select }: any) => {
        h.selects.push(select);
        const sorted = [...h.messages].sort((a, b) => +a.createdAt - +b.createdAt);
        if (orderBy.createdAt === 'desc') sorted.reverse();
        return sorted.slice(0, take).map(({ readAt: _r, ...m }) => m);
      },
      create: async ({ data, select }: any) => {
        h.creates++;
        h.selects.push(select);
        const m = { id: 'new', programId: data.programId, authorId: data.authorId, body: data.body, createdAt: new Date(Date.UTC(2026, 9, 1, 2, 0)), readAt: null };
        h.messages.push(m);
        const { readAt: _r, ...stable } = m;
        return stable;
      },
    },
    async $queryRawUnsafe(q: string, ...v: unknown[]) {
      if (q.includes('information_schema')) return h.column ? [{ ok: 1 }] : [];
      if (!h.column) throw new Error('column "readAt" does not exist');
      if (q.startsWith('SELECT "id", "readAt"')) return h.messages.filter((m) => m.programId === v[0]).map((m) => ({ id: m.id, readAt: m.readAt ?? null }));
      if (q.includes('COUNT(*)')) return [{ programId: 'p1', n: h.messages.filter((m) => m.authorId !== v[0] && !m.readAt).length }];
      throw new Error('unexpected');
    },
    async $executeRawUnsafe(_q: string, ...v: unknown[]) { h.executed.push(v); return 1; },
  },
}));

import { GET as threadGET } from '@/app/api/coach/messages/route';
import { POST as threadPOST } from '@/app/api/coach/messages/route';
import { POST as readPOST } from '@/app/api/coach/messages/read/route';
import { GET as unreadGET } from '@/app/api/coach/messages/unread/route';
import { resetReadMarkerProbe } from './messageReads';
import { QUEUE_PRESETS } from './queue';
import { COACH_THREAD_REFUSAL } from './teenGate';

/** A guardian consent asked under the coach-training wording (after the suite's go-live day) and accepted. */
const coachConsent = (o: Partial<{ id: string; menteeId: string; requestedAt: Date; acceptedAt: Date | null; revokedAt: Date | null }> = {}) =>
  ({ id: 'gc1', menteeId: 'teen', requestedAt: new Date('2026-09-01'), acceptedAt: new Date('2026-09-02') as Date | null, revokedAt: null as Date | null, menteeBirthYear: new Date().getFullYear() - 15, ...o });

const get = (programId: string) => new NextRequest(`http://x/api/coach/messages?programId=${programId}`);
const post = (body: unknown) => new NextRequest('http://x/api/coach/messages/read', { method: 'POST', body: JSON.stringify(body) });
const postThread = (body: unknown) => new NextRequest('http://x/api/coach/messages', { method: 'POST', body: JSON.stringify(body) });

beforeEach(() => {
  resetReadMarkerProbe();
  h.session = { user: { id: 'teen' } };
  h.column = false;
  h.executed = [];
  h.selects = [];
  h.creates = 0;
  h.dobYear = new Date().getFullYear() - 15;
  cc.since = new Date('2026-01-01');
  h.consents = [coachConsent()];
  h.messages = Array.from({ length: 105 }, (_, i) => ({ id: `m${i}`, programId: 'p1', authorId: i % 2 ? 'teen' : 'coach', body: `msg ${i}`, createdAt: new Date(Date.UTC(2026, 9, 1, 0, i)) }));
});

describe('GET /api/coach/messages', () => {
  it('the NEWEST 100, oldest first (it used to return the first 100, so message 101+ never showed)', async () => {
    const j = await (await threadGET(get('p1'))).json();
    expect(j.messages).toHaveLength(100);
    expect(j.messages[0].id).toBe('m5');
    expect(j.messages[99].id).toBe('m104');
  });

  it('without the column: 200, reads:false, no unread/readAt fields', async () => {
    const res = await threadGET(get('p1'));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.reads).toBe(false);
    expect(j.messages.some((m: object) => 'unread' in m)).toBe(false);
  });

  it('reads only stable columns until read markers are feature-detected', async () => {
    await threadGET(get('p1'));
    expect(h.selects[0]).toEqual({ id: true, programId: true, authorId: true, body: true, createdAt: true });
    expect(h.selects[0]).not.toHaveProperty('readAt');
  });

  it('with the column: unread flags for the other side\'s unread messages', async () => {
    h.column = true;
    h.messages[104].readAt = null; // m104 by coach
    const j = await (await threadGET(get('p1'))).json();
    expect(j.reads).toBe(true);
    expect(j.messages.at(-1)).toMatchObject({ id: 'm104', mine: false, unread: true });
    expect(j.messages.at(-2)).toMatchObject({ id: 'm103', mine: true, unread: false });
  });

  it('a stranger gets 403, signed out 401', async () => {
    h.session = { user: { id: 'stranger' } };
    expect((await threadGET(get('p1'))).status).toBe(403);
    h.session = null;
    expect((await threadGET(get('p1'))).status).toBe(401);
  });
});

describe('POST /api/coach/messages', () => {
  it('creates with the stable projection so missing readAt SQL cannot 500 the thread', async () => {
    const res = await threadPOST(postThread({ programId: 'p1', body: 'Ready after school.' }));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.message).toMatchObject({ id: 'new', mine: true, fromCoach: false });
    expect(j.message).not.toHaveProperty('readAt');
    expect(h.selects[0]).toEqual({ id: true, programId: true, authorId: true, body: true, createdAt: true });
  });
});

describe('POST /api/coach/messages/read', () => {
  it('without the column: 200 { available:false }, nothing executed', async () => {
    const res = await readPOST(post({ programId: 'p1' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ available: false, marked: 0 });
    expect(h.executed).toEqual([]);
  });

  it('with the column: marks as the signed-in member', async () => {
    h.column = true;
    expect(await (await readPOST(post({ programId: 'p1' }))).json()).toEqual({ available: true, marked: 1 });
    expect(h.executed).toEqual([['p1', 'teen']]);
  });

  it('a stranger cannot mark someone else\'s thread read (403); a missing program is 404; no id is 400', async () => {
    h.column = true;
    h.session = { user: { id: 'stranger' } };
    expect((await readPOST(post({ programId: 'p1' }))).status).toBe(403);
    expect((await readPOST(post({ programId: 'nope' }))).status).toBe(404);
    expect((await readPOST(post({}))).status).toBe(400);
    expect(h.executed).toEqual([]);
  });
});

describe('GET /api/coach/messages/unread', () => {
  it('without the column: { available:false } (the UI shows no count, not 0)', async () => {
    expect(await (await unreadGET()).json()).toEqual({ available: false });
  });
  it('with the column: counts', async () => {
    h.column = true;
    expect(await (await unreadGET()).json()).toMatchObject({ available: true, byProgram: { p1: 53 } });
  });
  it('signed out: 401', async () => {
    h.session = null;
    expect((await unreadGET()).status).toBe(401);
  });
});

// SAFETY FIX (owner 2026-12-28; docs/SAFETY-FIX-COACH-THREAD-PARTY-TEXT.md): the thread asked only "coach or client of
// this program". Run against the routes as they were, every 403 below was a 200: a 15-year-old with no guardian consent
// read and wrote the thread, and so did the adult on the other side.
describe('the thread before guardian consent (client under 18, or age unknown)', () => {
  const THIS_YEAR = new Date().getFullYear();
  const closed = async (as: 'teen' | 'coach') => {
    h.session = { user: { id: as } };
    const read = await threadGET(get('p1'));
    expect(read.status, `${as} read`).toBe(403);
    const body = await read.json();
    const expected = as === 'coach' ? COACH_THREAD_REFUSAL : { error: 'guardian_consent_required' };
    expect(body).toEqual(expected);
    expect(JSON.stringify(body)).not.toMatch(/msg \d/);
    const write = await threadPOST(postThread({ programId: 'p1', body: 'Meet me after practice.' }));
    expect(write.status, `${as} write`).toBe(403);
    const written = await write.json();
    expect(written.error).toBe(expected.error);
    expect(written).toEqual(expected);
    const mark = await readPOST(post({ programId: 'p1' }));
    expect(mark.status, `${as} mark read`).toBe(403);
    const marked = await mark.json();
    expect(marked).toEqual(expected);
    if (as === 'coach') {
      for (const refusal of [body, written, marked]) expect(JSON.stringify(refusal)).not.toMatch(/guardian|parent|\bage\b|year|13/i);
    }
    expect(h.creates).toBe(0);
    expect(h.executed).toEqual([]);
  };

  it('a camp plan drafted a program for a 15-year-old: the coach cannot write, and is not told why', async () => {
    const year = new Date().getUTCFullYear();
    const as = (id: string) => { h.session = { user: { id } }; };
    const say = async () => { const n = h.messages.length; const r = await threadPOST(postThread({ programId: 'p1', body: 'hi' })); return { status: r.status, json: await r.json(), written: h.messages.length - n }; };
    h.consents = [];
    h.dobYear = year - 15; as('coach');
    const r = await say();
    expect(r).toMatchObject({ status: 403, written: 0, json: { error: 'thread_not_open' } });
    expect(JSON.stringify(r.json)).not.toMatch(/guardian|parent|\bage\b|year|13/i);
  });

  it('a 15-year-old client with no consent: neither the teen nor the coach reads, writes or marks read', async () => {
    h.consents = [];
    await closed('teen');
    await closed('coach');
  });

  it('a consent that was asked but never accepted does not open it', async () => {
    h.consents = [coachConsent({ acceptedAt: null })];
    await closed('teen');
    await closed('coach');
  });

  it('a withdrawn consent closes it again', async () => {
    h.consents = [coachConsent({ revokedAt: new Date('2026-10-01') })];
    await closed('teen');
    await closed('coach');
  });

  it('no birth year on file reads as a minor: closed without consent', async () => {
    h.dobYear = null;
    h.consents = [];
    await closed('teen');
    await closed('coach');
  });

  it('17 by the calendar year is still a minor; a consent for someone else does not count', async () => {
    h.dobYear = THIS_YEAR - 17;
    h.consents = [coachConsent({ id: 'gc2', menteeId: 'someone-else' })];
    await closed('teen');
  });

  it('a read that fails, or a client row that is gone, closes it (never open by default)', async () => {
    h.consents = [];
    h.dobYear = 'offline';
    await closed('coach');
    h.dobYear = 'no-row';
    await closed('coach');
  });

  it('with the accepted COACH-TRAINING consent both sides read; the teen writes their own words, the coach a preset line', async () => {
    for (const as of ['teen', 'coach'] as const) {
      h.session = { user: { id: as } };
      expect((await threadGET(get('p1'))).status, as).toBe(200);
      const body = as === 'teen' ? 'See you Thursday.' : QUEUE_PRESETS.message[0].text;
      expect((await threadPOST(postThread({ programId: 'p1', body }))).status, as).toBe(200);
    }
    expect(h.creates).toBe(2);
  });

  it('the coach\'s TYPED words to that consented teen are refused (presets only, on the server), and nothing is written', async () => {
    h.session = { user: { id: 'coach' } };
    const write = await threadPOST(postThread({ programId: 'p1', body: 'See you Thursday.' }));
    expect(write.status).toBe(403);
    expect(await write.json()).toEqual({ error: 'presets_only' });
    expect(h.creates).toBe(0);
  });

  it('a CAMP-ONLY consent (asked before the coach-training wording went live) does not open it', async () => {
    h.consents = [coachConsent({ requestedAt: new Date('2025-12-01'), acceptedAt: new Date('2025-12-02') })];
    await closed('teen');
    await closed('coach');
  });

  it('TODAY (the coach-training wording not live): the same accepted consent opens nothing', async () => {
    cc.since = null;
    await closed('teen');
    await closed('coach');
  });

  it('the newest request decides: an accepted consent followed by a newer unanswered one is closed', async () => {
    h.consents = [coachConsent(), coachConsent({ id: 'gc3', requestedAt: new Date('2026-11-01'), acceptedAt: null })];
    await closed('teen');
  });

  it('an adult client needs no consent: both sides read and write, and no consent row is looked for', async () => {
    h.dobYear = THIS_YEAR - 30;
    h.consents = [];
    for (const as of ['teen', 'coach'] as const) {
      h.session = { user: { id: as } };
      const read = await threadGET(get('p1'));
      expect(read.status, as).toBe(200);
      expect((await read.json()).messages).toHaveLength(100);
      expect((await threadPOST(postThread({ programId: 'p1', body: 'See you Thursday.' }))).status, as).toBe(200);
    }
  });

  it('someone outside the program is still told forbidden, not the consent state', async () => {
    h.consents = [];
    h.session = { user: { id: 'intruder' } };
    const r = await threadGET(get('p1'));
    expect(r.status).toBe(403);
    expect((await r.json()).error).toBe('forbidden');
  });
});
