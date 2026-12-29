// FAIL-CLOSED FIX (2026-12-28; reported at the end of d6dc5b29d): a coach thread is with an ACCOUNT. If the client's user
// record is missing, or reading it fails, the thread is closed, whatever consent is still on file.
//
// THE EDGE. lib/coach/threadConsent.ts asks the coach loop's teen gate (lib/coach/teenGateServer.ts readTeenGate), which
// reads a missing user row as "no birth year" and then takes the year an accepted guardian consent recorded. So a client
// whose account was gone, but whose accepted coach-training consent (carrying a birth year) remained, read as an OPEN
// teen thread: on the helper, on POST /api/coach/messages, on mark-read, and for every other door that asks the helper.
//
// The owner's rule is unchanged: a 13 to 17 account uses a coach thread only with an accepted, non-withdrawn
// coach-training parent consent. The retained cases below show an existing teen still opens with it and closes without.
// The coach-training wording is not live in the real module (null); this file stands AFTER go-live with the existing
// helper tests/helpers/coachConsent.ts, and sets nothing in source.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const GO_LIVE = new Date('2026-01-01T00:00:00Z');
const cc = vi.hoisted(() => ({ since: null as Date | null }));
vi.mock('@/lib/coach/coachConsent', async (orig) => (await import('@/tests/helpers/coachConsent')).coachConsentAt(await orig(), () => cc.since));

const h = vi.hoisted(() => ({ user: null as string | null, spy: null as any }));
vi.mock('@/lib/camp/server', () => ({
  currentUserId: async () => h.user,
  bad: (error: string, status = 400) => Response.json({ error }, { status }),
}));
vi.mock('@/lib/db', async () => {
  const { spyPrisma } = await import('@/tests/helpers/writeSpyDb');
  return { prisma: new Proxy({}, { get: (_t, k) => spyPrisma(h.spy)[k as string] }) };
});

import { NextRequest } from 'next/server';
import { POST as messagesPOST } from '@/app/api/coach/messages/route';
import { POST as readPOST } from '@/app/api/coach/messages/read/route';
import { COACH_TRAINING_CONSENT_SINCE } from '@/lib/coach/coachConsent';
import { coachReplyFor } from '@/lib/coach/coachReply';
import { QUEUE_PRESETS } from '@/lib/coach/queue';
import { COACH_THREAD_REFUSAL } from '@/lib/coach/teenGate';
import { readTeenGate } from '@/lib/coach/teenGateServer';
import { clientThreadOpen, clientThreadState, openClientIds, THREAD_CONSENT_REQUIRED, THREAD_PRESETS_ONLY } from '@/lib/coach/threadConsent';
import { todayBehindConsent } from '@/lib/coach/todayConsent';
import { openUnreadCounts } from '@/lib/coach/unreadOpen';
import type { TodayPayload } from '@/lib/coach/todayServer';
import { newSpyDb, seedAcceptedGuardian, seedUser, spyPrisma, writesOf, THIS_YEAR } from '@/tests/helpers/writeSpyDb';

const PRESET = QUEUE_PRESETS.message[0].text;
const db = () => spyPrisma(h.spy);

/** `ghost`: NO user row, but an accepted, unwithdrawn coach-training consent with a birth year (15) is still on file. */
function seed() {
  h.spy = newSpyDb();
  seedUser(h.spy, 'coach-1', 1985);
  seedUser(h.spy, 'adult', THIS_YEAR - 30);
  seedUser(h.spy, 'teen-ok', THIS_YEAR - 15); seedAcceptedGuardian(h.spy, 'teen-ok', THIS_YEAR - 15);
  seedUser(h.spy, 'teen-none', THIS_YEAR - 15);
  seedUser(h.spy, 'blank-ok', null); seedAcceptedGuardian(h.spy, 'blank-ok', THIS_YEAR - 15);   // the row exists, with no birth year of its own
  seedAcceptedGuardian(h.spy, 'ghost', THIS_YEAR - 15);
  h.spy.tables.coachingProgram = ['adult', 'teen-ok', 'teen-none', 'blank-ok', 'ghost'].map((c) => ({ id: `p-${c}`, coachId: 'coach-1', clientId: c, name: `Goal words for ${c}` }));
}
async function say(programId: string, body: string, as = 'coach-1') {
  h.user = as;
  const res = await messagesPOST(new NextRequest('http://fel.test/api/coach/messages', { method: 'POST', body: JSON.stringify({ programId, body }), headers: { 'content-type': 'application/json' } }));
  return { status: res.status, json: await res.json() as Record<string, any> };
}
async function markRead(programId: string, as: string) {
  h.user = as;
  const res = await readPOST(new NextRequest('http://fel.test/api/coach/messages/read', { method: 'POST', body: JSON.stringify({ programId }), headers: { 'content-type': 'application/json' } }));
  return { status: res.status, json: await res.json() as Record<string, any> };
}
const today = (programId: string): TodayPayload => ({
  program: { id: programId, name: 'Goal words', coachName: 'Coach Dee' }, today: { session: { id: 's1', label: 'Coach label', exercises: [] } },
  open: null, recentComments: [], hardStopped: false, redFlagCopy: null,
} as unknown as TodayPayload);

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); cc.since = GO_LIVE; seed(); });

describe('THE EDGE: the client\'s user record is missing, an accepted coach-training consent with a birth year remains', () => {
  it('the fixture is the edge: no user row, and a consent the teen gate alone would accept', async () => {
    expect(h.spy.tables.user.some((u: any) => u.id === 'ghost')).toBe(false);
    const c = h.spy.tables.guardianConsent.find((g: any) => g.menteeId === 'ghost');
    expect(c).toMatchObject({ menteeBirthYear: THIS_YEAR - 15, revokedAt: null });
    expect(c.acceptedAt).toBeInstanceOf(Date);
    // CONTROL: the teen gate by itself still says "a consented teen" for this id. That is the read the fix stands in front of.
    expect(await readTeenGate(db(), 'ghost')).toEqual({ ok: true, band: 'teen' });
  });

  it('the thread is CLOSED (it read as an open teen thread before the fix)', async () => {
    expect(await clientThreadState(db(), 'ghost')).toBe('closed');
    expect(await clientThreadOpen(db(), 'ghost')).toBe(false);
    expect([...(await openClientIds(db(), ['ghost', 'teen-ok', 'adult']))].sort()).toEqual(['adult', 'teen-ok']);
  });

  it('POST /api/coach/messages and mark-read refuse the coach, a preset as typed words, and nothing is written', async () => {
    for (const body of [PRESET, 'Meet me after practice']) expect((await say('p-ghost', body)).json).toEqual(COACH_THREAD_REFUSAL);
    expect((await markRead('p-ghost', 'coach-1')).json).toEqual(COACH_THREAD_REFUSAL);
    expect(writesOf(h.spy)).toEqual([]);
  });

  it('a session still signed in as the missing account is refused too', async () => {
    expect((await say('p-ghost', 'hello coach', 'ghost')).json).toEqual({ error: THREAD_CONSENT_REQUIRED });
    expect((await markRead('p-ghost', 'ghost')).json).toEqual({ error: THREAD_CONSENT_REQUIRED });
    expect(writesOf(h.spy)).toEqual([]);
  });

  it('every other door that asks the helper is closed: Today, the coach\'s reply, the unread count', async () => {
    const t = await todayBehindConsent(db(), 'ghost', today('p-ghost'));
    expect(t.closed).toBe(true); expect(t.payload.program).toBeNull();
    h.spy.tables.programMessage = [{ id: 'm1', programId: 'p-ghost', authorId: 'coach-1', body: PRESET, createdAt: new Date() }];
    expect(await coachReplyFor(db(), 'ghost', { program: { id: 'p-ghost', coachName: 'Coach Dee' }, today: {}, recentComments: [] }, new Date(Date.now() + 1000))).toBeNull();
    expect(await openUnreadCounts(db(), { available: true, total: 5, byProgram: { 'p-ghost': 3, 'p-teen-ok': 2 } })).toEqual({ available: true, total: 2, byProgram: { 'p-teen-ok': 2 } });
  });

  it('a read of the user record that FAILS closes the thread, for a teen and for an adult, before any consent is read', async () => {
    const down = () => { throw new Error('user is offline'); };
    let consentReads = 0;
    const off = { user: { findUnique: down }, guardianConsent: { findMany: async () => { consentReads++; return h.spy.tables.guardianConsent; } } };
    for (const id of ['ghost', 'teen-ok', 'adult']) expect(await clientThreadState(off, id), id).toBe('closed');
    expect(consentReads).toBe(0);
    // and a store that has no user table at all
    expect(await clientThreadState({ guardianConsent: { findMany: async () => h.spy.tables.guardianConsent } }, 'ghost')).toBe('closed');
  });

  it('the account comes back: the same consent opens the thread again (nothing was deleted)', async () => {
    seedUser(h.spy, 'ghost', THIS_YEAR - 15);
    expect(await clientThreadState(db(), 'ghost')).toBe('teen');
  });
});

describe('RETAINED: existing accounts are judged exactly as before', () => {
  it('an existing teen WITH the accepted coach-training consent still opens: they write, the coach sends a preset, typed words are refused', async () => {
    expect(await clientThreadState(db(), 'teen-ok')).toBe('teen');
    expect((await say('p-teen-ok', 'Can we move Thursday?', 'teen-ok')).status).toBe(200);
    expect((await say('p-teen-ok', PRESET)).status).toBe(200);
    expect((await say('p-teen-ok', 'Meet me after practice')).json).toEqual({ error: THREAD_PRESETS_ONLY });
    expect(writesOf(h.spy)).toEqual(['programMessage.create', 'programMessage.create']);
  });

  it('the same teen WITHOUT valid consent is closed: none, withdrawn, camp-only, and today (the wording not live)', async () => {
    expect(await clientThreadState(db(), 'teen-none')).toBe('closed');
    expect((await say('p-teen-none', 'hello coach', 'teen-none')).json).toEqual({ error: THREAD_CONSENT_REQUIRED });
    const consent = h.spy.tables.guardianConsent.find((g: any) => g.menteeId === 'teen-ok');
    consent.revokedAt = new Date();
    expect(await clientThreadState(db(), 'teen-ok')).toBe('closed');
    consent.revokedAt = null;
    cc.since = new Date('2026-10-01');   // the wording went live after this consent was asked: a camp-only consent
    expect(await clientThreadState(db(), 'teen-ok')).toBe('closed');
    cc.since = null;
    expect(await clientThreadState(db(), 'teen-ok')).toBe('closed');
    expect((await say('p-teen-ok', PRESET)).json).toEqual(COACH_THREAD_REFUSAL);
  });

  it('an EXISTING account with no birth year of its own still takes the year from its accepted consent (not the edge: the row exists)', async () => {
    expect(await clientThreadState(db(), 'blank-ok')).toBe('teen');
  });

  it('an existing adult is open with no consent, and an unknown id and an empty id are closed', async () => {
    expect(await clientThreadState(db(), 'adult')).toBe('adult');
    expect((await say('p-adult', 'See you Thursday.')).status).toBe(200);
    expect(await clientThreadState(db(), 'no-such-account')).toBe('closed');
    expect(await clientThreadState(db(), '')).toBe('closed');
  });
});

describe('where the fix is, and what was left alone', () => {
  const src = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../..', rel), 'utf8');
  it('threadConsent reads the account before it asks the gate', () => {
    const s = src('lib/coach/threadConsent.ts');
    const account = s.indexOf("const account = await db.user.findUnique({ where: { id: clientId }, select: { id: true } });");
    expect(account).toBeGreaterThan(-1);
    expect(s.indexOf("if (!account) return 'closed';")).toBeGreaterThan(account);
    expect(s.indexOf('await readTeenGate(db, clientId, now)')).toBeGreaterThan(s.indexOf("if (!account) return 'closed';"));
  });
  it('the coach-training go-live date is still unset in source', () => {
    expect(COACH_TRAINING_CONSENT_SINCE).toBeNull();
  });
});
