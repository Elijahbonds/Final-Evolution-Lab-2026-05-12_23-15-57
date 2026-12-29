// SAFETY FIX, second pass (2026-12-28, local; docs/SAFETY-FIX-COACH-THREAD-PARTY-TEXT.md "still open"): the other doors to
// the words a coach thread carries. The first pass closed the thread's own routes; these are the doors it listed as read but
// not changed: Today, one program by id, the unread count, the coach's typed words to a teen, and the writers that post into a
// thread from elsewhere. Through the real routes over the stand-in database (tests/helpers/writeSpyDb.ts) where a route can
// be driven here; the writers that need their own SQL stores are pinned by their source (named as such below).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const h = vi.hoisted(() => ({ user: null as string | null, spy: null as any }));

// OWNER'S ANSWERS (2026-12-28 7:57 PM PT; this update approved 9:02 PM PT): a 13 to 17 account's thread opens on the
// COACH-TRAINING parent consent only (lib/coach/coachConsent.ts). That wording is not live in the real module (null:
// every teen fails closed), so this suite stands AFTER go-live, the wording live from 2026-01-01: seedAcceptedGuardian's
// consent (requested 2026-09-01) is then a coach-training consent, and "consented" below means that. `cc.since` set
// later than the request makes the same row a CAMP-ONLY consent; null is today's state.
const cc = vi.hoisted(() => ({ since: new Date('2026-01-01') as Date | null }));
const CAMP_ONLY = new Date('2026-10-01');
vi.mock('@/lib/coach/coachConsent', async (orig) => (await import('@/tests/helpers/coachConsent')).coachConsentAt(await orig(), () => cc.since));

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
import { GET as programGET } from '@/app/api/coach/programs/[id]/route';
import { QUEUE_PRESETS } from '@/lib/coach/queue';
import { clientThreadState, coachWordsAllowed, openClientIds, THREAD_CONSENT_REQUIRED, THREAD_PRESETS_ONLY } from '@/lib/coach/threadConsent';
import { closedToday, todayBehindConsent } from '@/lib/coach/todayConsent';
import { openUnreadCounts } from '@/lib/coach/unreadOpen';
import type { TodayPayload } from '@/lib/coach/todayServer';
import { newSpyDb, seedAcceptedGuardian, seedUser, spyPrisma, writesOf, THIS_YEAR } from '@/tests/helpers/writeSpyDb';

const PRESET = QUEUE_PRESETS.message[0].text;
const TYPED = 'Meet me after practice, just us';
const src = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../..', rel), 'utf8');

function seed() {
  h.spy = newSpyDb();
  seedUser(h.spy, 'coach-1', 1985);
  seedUser(h.spy, 'adult', THIS_YEAR - 30);
  seedUser(h.spy, 'teen-ok', THIS_YEAR - 15); seedAcceptedGuardian(h.spy, 'teen-ok', THIS_YEAR - 15);
  seedUser(h.spy, 'teen-none', THIS_YEAR - 15);
  seedUser(h.spy, 'blank', null);
  // 18 by calendar year: may still be 17, so the teen gate treats it as a teen: it holds a coach-training consent here
  seedUser(h.spy, 'eighteen', THIS_YEAR - 18); seedAcceptedGuardian(h.spy, 'eighteen', THIS_YEAR - 18);
  h.spy.tables.coachingProgram = ['adult', 'teen-ok', 'teen-none', 'blank', 'eighteen'].map((c) => (
    { id: `p-${c}`, coachId: 'coach-1', clientId: c, name: `Goal words for ${c}`, isActive: true, startDate: new Date('2026-12-01'), durationWeeks: 6, blocks: [] }));
}
const db = () => spyPrisma(h.spy);
async function say(programId: string, body: string, as = 'coach-1') {
  h.user = as;
  const res = await messagesPOST(new NextRequest('http://fel.test/api/coach/messages', { method: 'POST', body: JSON.stringify({ programId, body }), headers: { 'content-type': 'application/json' } }));
  return { status: res.status, json: await res.json() as Record<string, any> };
}
async function loadOne(id: string, as: string) {
  h.user = as;
  const res = await programGET(new Request(`http://fel.test/api/coach/programs/${id}`), { params: Promise.resolve({ id }) });
  return { status: res.status, json: await res.json() as Record<string, any> };
}

beforeEach(() => { cc.since = new Date('2026-01-01'); seed(); });

describe('what a thread is, for its client', () => {
  it('a verified adult: open, the coach may type', async () => {
    expect(await clientThreadState(db(), 'adult')).toBe('adult');
  });
  it('a 15-year-old with an accepted COACH-TRAINING consent: open, presets only', async () => {
    expect(await clientThreadState(db(), 'teen-ok')).toBe('teen');
  });
  it('the same accepted consent as a CAMP-ONLY one, and today (the wording not live): closed; the adult is untouched', async () => {
    for (const since of [CAMP_ONLY, null]) {
      cc.since = since;
      expect(await clientThreadState(db(), 'teen-ok'), String(since)).toBe('closed');
      expect(await clientThreadState(db(), 'eighteen'), String(since)).toBe('closed');
      expect(await clientThreadState(db(), 'adult'), String(since)).toBe('adult');
    }
  });
  it('a 15-year-old with no consent, an account with no birth year, an unknown id: closed', async () => {
    expect(await clientThreadState(db(), 'teen-none')).toBe('closed');
    expect(await clientThreadState(db(), 'blank')).toBe('closed');
    expect(await clientThreadState(db(), 'no-such-account')).toBe('closed');
    expect(await clientThreadState(db(), '')).toBe('closed');
  });
  it('18 by calendar year (may still be 17): a teen for the thread: open with the coach-training consent (presets only), closed without', async () => {
    expect(await clientThreadState(db(), 'eighteen')).toBe('teen');
    h.spy.tables.guardianConsent = h.spy.tables.guardianConsent.filter((g: any) => g.menteeId !== 'eighteen');
    expect(await clientThreadState(db(), 'eighteen')).toBe('closed');
  });
  it('a read that throws closes it', async () => {
    expect(await clientThreadState({ user: { findUnique: async () => { throw new Error('down'); } } }, 'adult')).toBe('closed');
  });
  it('a withdrawn consent closes it again', async () => {
    h.spy.tables.guardianConsent.find((g: any) => g.menteeId === 'teen-ok').revokedAt = new Date();
    expect(await clientThreadState(db(), 'teen-ok')).toBe('closed');
  });
  it('the coach\'s words: anything to an adult, a preset line whole to a teen, nothing to a closed thread', () => {
    const presets = [PRESET];
    expect(coachWordsAllowed('adult', TYPED, presets)).toBe(true);
    expect(coachWordsAllowed('teen', PRESET, presets)).toBe(true);
    expect(coachWordsAllowed('teen', `  ${PRESET} `, presets)).toBe(true);
    expect(coachWordsAllowed('teen', TYPED, presets)).toBe(false);
    expect(coachWordsAllowed('teen', `${PRESET} ${TYPED}`, presets)).toBe(false);   // a preset with words added is not a preset
    expect(coachWordsAllowed('teen', '', presets)).toBe(false);
    expect(coachWordsAllowed('closed', PRESET, presets)).toBe(false);
  });
  it('openClientIds keeps the open ones', async () => {
    expect([...(await openClientIds(db(), ['adult', 'teen-ok', 'teen-none', 'blank', 'adult']))].sort()).toEqual(['adult', 'teen-ok']);
    cc.since = CAMP_ONLY;
    expect([...(await openClientIds(db(), ['adult', 'teen-ok', 'teen-none', 'blank', 'adult']))].sort()).toEqual(['adult']);
  });
});

describe('POST /api/coach/messages: presets only to a teen\'s thread, on the server', () => {
  it('THE GAP: a coach\'s typed words to a consented 15-year-old are refused, and nothing is written', async () => {
    const r = await say('p-teen-ok', TYPED);
    expect(r.status).toBe(403);
    expect(r.json).toEqual({ error: THREAD_PRESETS_ONLY });
    expect(writesOf(h.spy)).toEqual([]);
  });
  it('every one of the queue\'s preset lines goes through to that thread', async () => {
    for (const p of Object.values(QUEUE_PRESETS).flat()) expect((await say('p-teen-ok', p.text)).status, p.id).toBe(200);
    expect(writesOf(h.spy).every((w) => w === 'programMessage.create')).toBe(true);
    expect(h.spy.tables.programMessage.map((m: any) => m.body)).toEqual(Object.values(QUEUE_PRESETS).flat().map((p) => p.text));
  });
  it('a preset with words added, or in other letters, is typed text', async () => {
    expect((await say('p-teen-ok', `${PRESET} ${TYPED}`)).json).toEqual({ error: THREAD_PRESETS_ONLY });
    expect((await say('p-teen-ok', PRESET.toUpperCase())).json).toEqual({ error: THREAD_PRESETS_ONLY });
    expect(writesOf(h.spy)).toEqual([]);
  });
  it('18 by calendar year, with the coach-training consent: presets only too (the queue\'s own line for "adult")', async () => {
    expect((await say('p-eighteen', TYPED)).json).toEqual({ error: THREAD_PRESETS_ONLY });
    expect((await say('p-eighteen', PRESET)).status).toBe(200);
  });
  it('a CAMP-ONLY consent: the thread is closed to a preset as to typed words, from the coach and from the teen', async () => {
    cc.since = CAMP_ONLY;
    for (const body of [PRESET, TYPED]) expect((await say('p-teen-ok', body)).json).toEqual({ error: THREAD_CONSENT_REQUIRED });
    expect((await say('p-teen-ok', 'Can we move Thursday?', 'teen-ok')).json).toEqual({ error: THREAD_CONSENT_REQUIRED });
    expect(writesOf(h.spy)).toEqual([]);
  });
  it('CONTROL: to a verified adult the coach types as before', async () => {
    const r = await say('p-adult', TYPED);
    expect(r.status).toBe(200);
    expect(r.json.message).toMatchObject({ body: TYPED, fromCoach: true });
  });
  it('the closed thread still answers guardian_consent_required, to a preset as to typed words', async () => {
    for (const p of ['p-teen-none', 'p-blank']) for (const body of [PRESET, TYPED]) expect((await say(p, body)).json).toEqual({ error: THREAD_CONSENT_REQUIRED });
    expect(writesOf(h.spy)).toEqual([]);
  });
  it('the rule is on the coach\'s words: the consented teen\'s own message is written (owner\'s answer 1: a consented teen can message their coach)', async () => {
    const r = await say('p-teen-ok', 'Can we move Thursday?', 'teen-ok');
    expect(r.status).toBe(200);
    expect(r.json.message).toMatchObject({ fromCoach: false });
  });
});

describe('GET /api/coach/programs/[id]: the client is sent the tree only when the thread is open', () => {
  it('THE GAP: a 15-year-old with no consent, and an account with no birth year, are refused the program', async () => {
    for (const c of ['teen-none', 'blank']) {
      const r = await loadOne(`p-${c}`, c);
      expect(r.status, c).toBe(403);
      expect(r.json).toEqual({ error: THREAD_CONSENT_REQUIRED });
      expect(JSON.stringify(r.json)).not.toContain('Goal words');
    }
  });
  it('with the accepted consent, and for an adult, the client loads it as before', async () => {
    for (const c of ['teen-ok', 'adult']) {
      const r = await loadOne(`p-${c}`, c);
      expect(r.status, c).toBe(200);
      expect(r.json.program.role).toBe('client');
      expect(r.json.program.tree.name).toBe(`Goal words for ${c}`);
    }
  });
  it('the coach reads their own words whatever the client\'s consent; a stranger still gets 404', async () => {
    expect((await loadOne('p-teen-none', 'coach-1')).status).toBe(200);
    expect((await loadOne('p-teen-none', 'adult')).status).toBe(404);
  });
});

describe('Today: the client is sent none of the coach\'s words while the thread is closed', () => {
  const full = (programId: string): TodayPayload => ({
    program: { id: programId, name: 'Goal words', coachName: 'Coach Dee' },
    today: { session: { id: 's1', label: 'Coach label', exercises: [] } } as unknown as TodayPayload['today'],
    open: null, recentComments: [{ exercise: 'Squat', comment: 'Coach comment', at: new Date() }] as unknown as TodayPayload['recentComments'],
    hardStopped: true, redFlagCopy: 'your own safety line',
  } as unknown as TodayPayload);

  it('THE GAP: no consent or no birth year: the "no program" shape, with the athlete\'s own safety lines kept', async () => {
    for (const c of ['teen-none', 'blank']) {
      const r = await todayBehindConsent(db(), c, full(`p-${c}`));
      expect(r.closed, c).toBe(true);
      expect(r.payload).toEqual({ program: null, today: null, open: null, recentComments: [], hardStopped: true, redFlagCopy: 'your own safety line' });
      const sent = JSON.stringify(r.payload);
      for (const word of ['Goal words', 'Coach Dee', 'Coach label', 'Coach comment']) expect(sent).not.toContain(word);
    }
  });
  it('with the consent, and for an adult, Today is what it was', async () => {
    for (const c of ['teen-ok', 'adult']) { const p = full(`p-${c}`); const r = await todayBehindConsent(db(), c, p); expect(r.closed).toBe(false); expect(r.payload).toBe(p); }
  });
  it('a plan the athlete built for themself is their own words: not closed', async () => {
    h.spy.tables.coachingProgram.push({ id: 'p-self', coachId: 'teen-none', clientId: 'teen-none', name: 'My plan' });
    expect((await todayBehindConsent(db(), 'teen-none', full('p-self'))).closed).toBe(false);
  });
  it('no program: nothing of a coach\'s to close, and no read is made', async () => {
    const none = { program: null, today: null, open: null, recentComments: [], hardStopped: false, redFlagCopy: null } as unknown as TodayPayload;
    const r = await todayBehindConsent({ user: { findUnique: async () => { throw new Error('must not be read'); } } }, 'teen-none', none);
    expect(r).toEqual({ payload: none, closed: false });
    expect(closedToday(none)).toEqual(none);
  });
  it('the route asks before it sends, and a closed Today reads nothing more', () => {
    const route = src('app/api/coach/me/today/route.ts');
    expect(route).toMatch(/const gated = await todayBehindConsent\(prisma, userId, loaded, now\);\s*\n\s*if \(gated\.closed\) return NextResponse\.json\(gated\.payload\);/);
    expect(route.indexOf('todayBehindConsent(prisma')).toBeLessThan(route.indexOf('todayExtras(prisma'));
  });
});

describe('the unread count never names a closed thread', () => {
  const counts = { available: true as const, total: 9, byProgram: { 'p-adult': 2, 'p-teen-ok': 3, 'p-teen-none': 4 } };
  it('THE GAP: the unconsented teen\'s thread is dropped from the count and the total', async () => {
    expect(await openUnreadCounts(db(), counts)).toEqual({ available: true, total: 5, byProgram: { 'p-adult': 2, 'p-teen-ok': 3 } });
  });
  it('the consent arrives: it is counted again (nothing was deleted)', async () => {
    seedAcceptedGuardian(h.spy, 'teen-none', THIS_YEAR - 15);
    expect(await openUnreadCounts(db(), counts)).toEqual(counts);
  });
  it('markers not available stays not available; nothing unread stays as it is; a read that throws shows no count', async () => {
    expect(await openUnreadCounts(db(), { available: false })).toEqual({ available: false });
    expect(await openUnreadCounts(db(), { available: true, total: 0, byProgram: {} })).toEqual({ available: true, total: 0, byProgram: {} });
    expect(await openUnreadCounts({ coachingProgram: { findUnique: async () => { throw new Error('down'); } } }, counts)).toEqual({ available: false });
  });
  it('a count for a program that is gone is dropped', async () => {
    expect(await openUnreadCounts(db(), { available: true, total: 1, byProgram: { 'p-gone': 1 } })).toEqual({ available: true, total: 0, byProgram: {} });
  });
  it('the route serves the filtered count', () => {
    expect(src('app/api/coach/messages/unread/route.ts')).toContain('openUnreadCounts(prisma, await unreadCounts(');
  });
});

// The writers below post into a thread from elsewhere. Each needs its own SQL store to drive, which this file does not
// stand up: these pin that the consent read sits in front of the write in the source. They prove where the check is, not
// that the whole path behaves; that is listed as unproven in the commit.
describe('the coach-side writers that post into a thread from elsewhere (pinned by source)', () => {
  const before = (file: string, check: RegExp, write = 'programMessage.create(') => {
    const s = src(file), at = s.search(check);
    expect(at, `${file}: the check`).toBeGreaterThan(-1);
    expect(s.indexOf(write, at), `${file}: the write comes after the check`).toBeGreaterThan(at);
  };
  it('the group class message: typed words reach a verified adult\'s thread only', () => {
    before('lib/group-booking/server.ts', /if \(\(await clientThreadState\(db, m, new Date\(nowMs\)\)\) !== 'adult'\) \{ out\.skippedMinor/);
  });
  it('the weekly draft\'s note: a verified adult\'s thread only', () => {
    before('lib/coach/weeklyDraft/approve.ts', /\(await clientThreadState\(db, program\.clientId\)\) !== 'adult'\) \{/);
  });
  it('the form-review reply: nothing to a closed thread; the typed note only to a verified adult', () => {
    before('lib/coach/formReview/server.ts', /if \(state === 'closed'\) return fail\(403, THREAD_CONSENT_REQUIRED\);\s*\n\s*if \(state !== 'adult' && note\) return fail\(403, THREAD_PRESETS_ONLY\);/);
    const s = src('lib/coach/formReview/server.ts');
    expect(s.indexOf("if (state === 'closed')")).toBeLessThan(s.indexOf('claimReview(db, id, coachId, now)'));   // refused before the review is claimed
  });
  it('the live session summary: not stored while the thread is closed', () => {
    before('lib/coach/live/server.ts', /\(await clientThreadState\(db, door\.clientId, now\)\) === 'closed'\) return \{ ok: true, posted: false/);
  });
  it('an automation with the coach\'s own text skips a teen, as a closed gate does', () => {
    before('lib/coach/automations/server.ts', /if \(!gate\.ok \|\| \(gate\.band === 'teen' && !!a\.text\)\) \{/);
  });
  it('the team fee was already adults only (unchanged), and these six are every writer there is', () => {
    expect(src('lib/coach-business/teamFee.ts')).toMatch(/if \(!a\.adult\) \{ out\.skippedMinor\+\+; continue; \}/);
    const writers: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(path.resolve(__dirname, '../..', dir), { withFileTypes: true })) {
        const rel = `${dir}/${e.name}`;
        if (e.isDirectory()) { if (e.name !== 'generated' && e.name !== 'node_modules') walk(rel); continue; }
        if (!/\.(ts|tsx)$/.test(e.name) || /\.test\./.test(e.name)) continue;
        if (/programMessage\.(create|createMany|upsert)\(/.test(src(rel))) writers.push(rel);
      }
    };
    walk('app'); walk('lib'); walk('server');
    expect(writers.sort()).toEqual([
      'app/api/coach/messages/route.ts', 'lib/coach-business/teamFee.ts', 'lib/coach/automations/server.ts', 'lib/coach/formReview/server.ts',
      'lib/coach/live/server.ts', 'lib/coach/weeklyDraft/approve.ts', 'lib/group-booking/server.ts',
    ]);
  });
});
