// OWNER'S ANSWERS, 2026-12-28 7:57 PM PT (docs/OWNER-DECISIONS.md; docs/SAFETY-FIX-COACH-THREAD-PARTY-TEXT.md):
//   (1) a 13 to 17 year old CAN message their coach once a parent has given consent;
//   (2) the consent that unlocks it is the existing COACH-TRAINING parent consent (lib/coach/coachConsent.ts).
//
// So a coach thread, and every other reader and writer of its words, now asks the coach loop's own teen gate
// (lib/coach/teenGate.ts) through lib/coach/threadConsent.ts. This file is the coverage for that rule. It supersedes the
// camp-consent cases in tests/camp/coach-thread-consent.test.ts, lib/coach/messageRoutes.test.ts and
// tests/camp/coach-thread-other-doors.test.ts, which were written for the first pass's assumption and were not edited.
//
// Two worlds are stood up: AFTER the coach-training wording goes live (a go-live day, tests/helpers/coachConsent.ts), and
// TODAY (COACH_TRAINING_CONSENT_SINCE is null: no consent covers coach training, every 13 to 17 thread is closed).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const GO_LIVE = new Date('2026-11-01T00:00:00Z');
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
import { GET as programGET } from '@/app/api/coach/programs/[id]/route';
import { COACH_TRAINING_CONSENT_SINCE } from '@/lib/coach/coachConsent';
import { coachReplyFor } from '@/lib/coach/coachReply';
import { QUEUE_PRESETS } from '@/lib/coach/queue';
import { COACH_THREAD_REFUSAL } from '@/lib/coach/teenGate';
import { clientThreadOpen, clientThreadState, openClientIds, THREAD_CONSENT_REQUIRED, THREAD_PRESETS_ONLY } from '@/lib/coach/threadConsent';
import { todayBehindConsent } from '@/lib/coach/todayConsent';
import { openUnreadCounts } from '@/lib/coach/unreadOpen';
import type { TodayPayload } from '@/lib/coach/todayServer';
import { newSpyDb, seedUser, spyPrisma, writesOf, THIS_YEAR } from '@/tests/helpers/writeSpyDb';

const PRESET = QUEUE_PRESETS.message[0].text;
const TYPED = 'Meet me after practice, just us';
const src = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../..', rel), 'utf8');
const CAMP_DAY = new Date('2026-09-01T00:00:00Z');     // before go-live: asked under the camp-plan wording
const COACH_DAY = new Date('2026-11-10T00:00:00Z');    // after go-live: asked under the coach-training wording

/** A guardian consent row. `accepted` false = still pending; `revoked` = withdrawn after it was accepted. */
function consent(menteeId: string, requestedAt: Date, o: { accepted?: boolean; revoked?: boolean; year?: number } = {}) {
  const accepted = o.accepted !== false;
  (h.spy.tables.guardianConsent ??= []).push({
    id: `gc-${menteeId}-${requestedAt.getTime()}`, menteeId, menteeBirthYear: o.year ?? THIS_YEAR - 15, requestedAt,
    acceptedAt: accepted ? new Date(requestedAt.getTime() + 86_400_000) : null,
    revokedAt: o.revoked ? new Date(requestedAt.getTime() + 2 * 86_400_000) : null,
  });
}

const CLIENTS = ['adult', 'teen-coach', 'teen-camp', 'teen-withdrawn', 'teen-pending', 'teen-none', 'thirteen', 'seventeen', 'eighteen', 'eighteen-ok', 'blank', 'blank-ok', 'kid'] as const;
function seed() {
  h.spy = newSpyDb();
  h.spy.tables.guardianConsent = [];
  seedUser(h.spy, 'coach-1', 1985);
  seedUser(h.spy, 'adult', THIS_YEAR - 30);
  seedUser(h.spy, 'teen-coach', THIS_YEAR - 15); consent('teen-coach', COACH_DAY);
  seedUser(h.spy, 'teen-camp', THIS_YEAR - 15); consent('teen-camp', CAMP_DAY);
  seedUser(h.spy, 'teen-withdrawn', THIS_YEAR - 15); consent('teen-withdrawn', COACH_DAY, { revoked: true });
  seedUser(h.spy, 'teen-pending', THIS_YEAR - 15); consent('teen-pending', COACH_DAY, { accepted: false });
  seedUser(h.spy, 'teen-none', THIS_YEAR - 15);
  seedUser(h.spy, 'thirteen', THIS_YEAR - 14); consent('thirteen', COACH_DAY, { year: THIS_YEAR - 14 });   // 13 or 14: over the under-13 line
  seedUser(h.spy, 'seventeen', THIS_YEAR - 17); consent('seventeen', COACH_DAY, { year: THIS_YEAR - 17 });
  seedUser(h.spy, 'eighteen', THIS_YEAR - 18);                                                             // 18 by year: may still be 17
  seedUser(h.spy, 'eighteen-ok', THIS_YEAR - 18); consent('eighteen-ok', COACH_DAY, { year: THIS_YEAR - 18 });
  seedUser(h.spy, 'blank', null);
  seedUser(h.spy, 'blank-ok', null); consent('blank-ok', COACH_DAY);                                       // the consent carries the birth year
  seedUser(h.spy, 'kid', THIS_YEAR - 12); consent('kid', COACH_DAY, { year: THIS_YEAR - 12 });
  h.spy.tables.coachingProgram = CLIENTS.map((c) => (
    { id: `p-${c}`, coachId: 'coach-1', clientId: c, name: `Goal words for ${c}`, isActive: true, startDate: new Date('2026-12-01'), durationWeeks: 6, blocks: [] }));
}
const db = () => spyPrisma(h.spy);
const states = async () => Object.fromEntries(await Promise.all(CLIENTS.map(async (c) => [c, await clientThreadState(db(), c)] as const)));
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
async function loadOne(id: string, as: string) {
  h.user = as;
  const res = await programGET(new Request(`http://fel.test/api/coach/programs/${id}`), { params: Promise.resolve({ id }) });
  return { status: res.status, json: await res.json() as Record<string, any> };
}
const today = (programId: string): TodayPayload => ({
  program: { id: programId, name: 'Goal words', coachName: 'Coach Dee' }, today: { session: { id: 's1', label: 'Coach label', exercises: [] } },
  open: null, recentComments: [], hardStopped: false, redFlagCopy: null,
} as unknown as TodayPayload);

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); cc.since = GO_LIVE; seed(); });

describe('the rule, once the coach-training wording is live', () => {
  it('who has an open thread: a verified adult, and a 13 to 17 account with the coach-training consent on record', async () => {
    expect(await states()).toEqual({
      adult: 'adult',
      'teen-coach': 'teen', thirteen: 'teen', seventeen: 'teen',
      'eighteen-ok': 'teen',           // 18 by calendar year may still be 17: the teen gate's line, so it needs the consent
      'blank-ok': 'teen',              // no birth year on the account: the year the accepted consent recorded
      'teen-camp': 'closed',           // a camp-only consent does NOT unlock it (owner's answer 2)
      'teen-withdrawn': 'closed',      // a withdrawn consent does not
      'teen-pending': 'closed',        // asked, not answered
      'teen-none': 'closed',
      eighteen: 'closed',
      blank: 'closed',                 // unknown age, no consent
      kid: 'closed',                   // under 13: never, whatever a guardian said (unchanged)
    });
  });

  it('clientThreadOpen is the same answer, and openClientIds keeps exactly the open ones', async () => {
    for (const c of CLIENTS) expect(await clientThreadOpen(db(), c), c).toBe((await clientThreadState(db(), c)) !== 'closed');
    expect([...(await openClientIds(db(), CLIENTS))].sort()).toEqual(['adult', 'blank-ok', 'eighteen-ok', 'seventeen', 'teen-coach', 'thirteen']);
  });

  it('the most recently REQUESTED consent decides: a camp yes followed by an unanswered coach-training ask is closed; answered, open', async () => {
    consent('teen-camp', COACH_DAY, { accepted: false });
    expect(await clientThreadState(db(), 'teen-camp')).toBe('closed');
    h.spy.tables.guardianConsent.find((g: any) => g.menteeId === 'teen-camp' && g.requestedAt === COACH_DAY).acceptedAt = new Date('2026-11-12');
    expect(await clientThreadState(db(), 'teen-camp')).toBe('teen');
  });

  it('a coach-training yes followed by a NEWER request that is not accepted is closed (the old yes does not carry over)', async () => {
    consent('teen-coach', new Date('2026-12-01T00:00:00Z'), { accepted: false });
    expect(await clientThreadState(db(), 'teen-coach')).toBe('closed');
  });

  it('withdrawing the coach-training consent closes the thread again', async () => {
    expect(await clientThreadState(db(), 'teen-coach')).toBe('teen');
    h.spy.tables.guardianConsent.find((g: any) => g.menteeId === 'teen-coach').revokedAt = new Date('2026-12-20');
    expect(await clientThreadState(db(), 'teen-coach')).toBe('closed');
  });

  it('a consent asked the very day the wording went live counts; one asked the day before does not', async () => {
    seedUser(h.spy, 'edge-on', THIS_YEAR - 15); consent('edge-on', GO_LIVE);
    seedUser(h.spy, 'edge-before', THIS_YEAR - 15); consent('edge-before', new Date(GO_LIVE.getTime() - 86_400_000));
    expect(await clientThreadState(db(), 'edge-on')).toBe('teen');
    expect(await clientThreadState(db(), 'edge-before')).toBe('closed');
  });

  it('fails closed: a failed age read, a failed consent read, no such account, no id', async () => {
    const down = () => { throw new Error('down'); };
    expect(await clientThreadState({ user: { findUnique: down }, guardianConsent: { findMany: async () => [] } }, 'adult')).toBe('closed');
    expect(await clientThreadState({ user: { findUnique: async () => ({ dobYear: THIS_YEAR - 15 }) }, guardianConsent: { findMany: down } }, 'teen-coach')).toBe('closed');
    expect(await clientThreadState({}, 'teen-coach')).toBe('closed');
    expect(await clientThreadState(db(), 'no-such-account')).toBe('closed');
    expect(await clientThreadState(db(), '')).toBe('closed');
    // CONTROL: the adult answers on the age read alone, with no consent read at all
    expect(await clientThreadState({ user: { findUnique: async () => ({ dobYear: THIS_YEAR - 30 }) }, guardianConsent: { findMany: down } }, 'adult')).toBe('adult');
  });
});

describe('TODAY: the coach-training wording is not live, so every 13 to 17 thread is closed', () => {
  it('the real date is still null (this file never sets it)', () => {
    expect(COACH_TRAINING_CONSENT_SINCE).toBeNull();
    expect(src('lib/coach/coachConsent.ts')).toMatch(/export const COACH_TRAINING_CONSENT_SINCE: Date \| null = null;/);
  });

  it('with the date null no consent covers coach training: every teen is closed, adults are open, under 13 is closed', async () => {
    cc.since = null;
    const s = await states();
    expect(s.adult).toBe('adult');
    for (const c of CLIENTS) if (c !== 'adult') expect(s[c], c).toBe('closed');
  });

  it('the teen who WOULD be open after go-live is refused on every route today, and nothing is written', async () => {
    cc.since = null;
    expect((await say('p-teen-coach', 'Can we move Thursday?', 'teen-coach')).json).toEqual({ error: THREAD_CONSENT_REQUIRED });
    expect((await say('p-teen-coach', PRESET)).json).toEqual(COACH_THREAD_REFUSAL);
    expect((await markRead('p-teen-coach', 'teen-coach')).json).toEqual({ error: THREAD_CONSENT_REQUIRED });
    expect((await loadOne('p-teen-coach', 'teen-coach')).json).toEqual({ error: THREAD_CONSENT_REQUIRED });
    expect((await todayBehindConsent(db(), 'teen-coach', today('p-teen-coach'))).closed).toBe(true);
    expect(writesOf(h.spy)).toEqual([]);
  });
});

describe('POST /api/coach/messages (owner\'s answer 1: a consented teen can message their coach)', () => {
  it('the teen with the coach-training consent writes their own words to their coach', async () => {
    const r = await say('p-teen-coach', 'Can we move Thursday?', 'teen-coach');
    expect(r.status).toBe(200);
    expect(r.json.message).toMatchObject({ body: 'Can we move Thursday?', fromCoach: false, mine: true });
    expect(writesOf(h.spy)).toEqual(['programMessage.create']);
  });

  it('the coach answers that teen with a preset line; typed words are still refused (presets only, kept)', async () => {
    expect((await say('p-teen-coach', TYPED)).json).toEqual({ error: THREAD_PRESETS_ONLY });
    expect((await say('p-teen-coach', `${PRESET} ${TYPED}`)).json).toEqual({ error: THREAD_PRESETS_ONLY });
    expect(writesOf(h.spy)).toEqual([]);
    for (const p of Object.values(QUEUE_PRESETS).flat()) expect((await say('p-teen-coach', p.text)).status, p.id).toBe(200);
    expect(h.spy.tables.programMessage.map((m: any) => m.body)).toEqual(Object.values(QUEUE_PRESETS).flat().map((p) => p.text));
  });

  it('a camp-only consent, a withdrawn one, a pending one, none, no birth year, under 13: closed to BOTH sides', async () => {
    for (const c of ['teen-camp', 'teen-withdrawn', 'teen-pending', 'teen-none', 'eighteen', 'blank', 'kid']) {
      expect((await say(`p-${c}`, 'hello coach', c)).json, `${c} as the client`).toEqual({ error: THREAD_CONSENT_REQUIRED });
      expect((await say(`p-${c}`, PRESET)).json, `${c} as the coach, a preset`).toEqual(COACH_THREAD_REFUSAL);
      expect((await say(`p-${c}`, TYPED)).json, `${c} as the coach, typed`).toEqual(COACH_THREAD_REFUSAL);
      expect((await markRead(`p-${c}`, c)).status, `${c} mark read`).toBe(403);
    }
    expect(writesOf(h.spy)).toEqual([]);
  });

  it('CONTROL: an adult\'s thread is as it always was, typed words both ways', async () => {
    expect((await say('p-adult', TYPED)).status).toBe(200);
    expect((await say('p-adult', 'See you then', 'adult')).status).toBe(200);
  });

  it('someone who is neither the coach nor the client is refused before any age is read', async () => {
    expect((await say('p-teen-coach', PRESET, 'adult')).status).toBe(403);
    expect((await say('p-nope', PRESET)).status).toBe(404);
  });
});

describe('the other readers follow the same rule', () => {
  it('GET /api/coach/programs/[id]: the consented teen loads their program; the camp-only teen does not; the coach always does', async () => {
    const ok = await loadOne('p-teen-coach', 'teen-coach');
    expect(ok.status).toBe(200); expect(ok.json.program.tree.name).toBe('Goal words for teen-coach');
    for (const c of ['teen-camp', 'teen-withdrawn', 'teen-none', 'blank', 'kid']) {
      const r = await loadOne(`p-${c}`, c);
      expect(r.status, c).toBe(403); expect(r.json).toEqual({ error: THREAD_CONSENT_REQUIRED });
      expect((await loadOne(`p-${c}`, 'coach-1')).status, `${c}, the coach`).toBe(200);
    }
  });

  it('Today: full for the consented teen and the adult; the "no program" shape for the camp-only and the withdrawn', async () => {
    for (const c of ['teen-coach', 'adult', 'blank-ok']) expect((await todayBehindConsent(db(), c, today(`p-${c}`))).closed, c).toBe(false);
    for (const c of ['teen-camp', 'teen-withdrawn', 'teen-pending', 'teen-none', 'blank', 'kid']) {
      const r = await todayBehindConsent(db(), c, today(`p-${c}`));
      expect(r.closed, c).toBe(true);
      expect(r.payload.program).toBeNull(); expect(JSON.stringify(r.payload)).not.toContain('Coach');
    }
  });

  it('the coach\'s reply on top of Today: read for the consented teen, not for the camp-only one', async () => {
    const at = new Date();
    for (const c of ['teen-coach', 'teen-camp']) h.spy.tables.programMessage = [...(h.spy.tables.programMessage ?? []), { id: `m-${c}`, programId: `p-${c}`, authorId: 'coach-1', body: PRESET, createdAt: at }];
    const payload = (c: string) => ({ program: { id: `p-${c}`, coachName: 'Coach Dee' }, today: {}, recentComments: [] });
    expect(await coachReplyFor(db(), 'teen-coach', payload('teen-coach'), new Date(at.getTime() + 1000))).toMatchObject({ body: PRESET, from: 'Coach Dee' });
    expect(await coachReplyFor(db(), 'teen-camp', payload('teen-camp'), new Date(at.getTime() + 1000))).toBeNull();
  });

  it('the unread count: the consented teen\'s thread is counted, the camp-only and the withdrawn are not', async () => {
    const counts = { available: true as const, total: 10, byProgram: { 'p-adult': 1, 'p-teen-coach': 2, 'p-teen-camp': 3, 'p-teen-withdrawn': 4 } };
    expect(await openUnreadCounts(db(), counts)).toEqual({ available: true, total: 3, byProgram: { 'p-adult': 1, 'p-teen-coach': 2 } });
  });
});

describe('one rule, one place: every door asks lib/coach/threadConsent.ts, and that asks the teen gate', () => {
  it('threadConsent reads the coach loop\'s teen gate and nothing else about age or consent', () => {
    const s = src('lib/coach/threadConsent.ts');
    expect(s).toContain("import { readTeenGate } from './teenGateServer';");
    expect(s).toMatch(/const gate = await readTeenGate\(db, clientId, now\);[^\n]*\n\s*return gate\.ok \? gate\.band : 'closed';/);
    expect(s).not.toMatch(/^import .*certification/m);      // the camp plan's consent read is gone from here
    expect(s).not.toContain('guardianConsent.findFirst');
  });

  it('every reader and writer closed in 54de9e937 still goes through it', () => {
    const doors: Array<[string, RegExp]> = [
      ['app/api/coach/messages/route.ts', /clientThreadOpen\(prisma, p\.clientId\)/],
      ['app/api/coach/messages/route.ts', /clientThreadState\(prisma, r\.program\.clientId\)/],
      ['app/api/coach/messages/read/route.ts', /clientThreadOpen\(prisma, p\.clientId\)/],
      ['app/api/coach/programs/route.ts', /clientThreadOpen\(prisma, userId\)/],
      ['app/api/coach/programs/[id]/route.ts', /clientThreadOpen\(prisma, userId\)/],
      ['app/api/coach/me/today/route.ts', /todayBehindConsent\(prisma, userId, loaded, now\)/],
      ['lib/coach/todayConsent.ts', /clientThreadOpen\(db, userId, now\)/],
      ['lib/coach/coachReply.ts', /clientThreadOpen\(db, userId, now\)/],
      ['lib/coach/unreadOpen.ts', /openClientIds\(db, /],
      ['lib/group-booking/server.ts', /clientThreadState\(db, m, new Date\(nowMs\)\)\) !== 'adult'/],
      ['lib/coach/weeklyDraft/approve.ts', /clientThreadState\(db, program\.clientId\)\) !== 'adult'/],
      ['lib/coach/formReview/server.ts', /clientThreadState\(db, row\.clientId, new Date\(now\)\)/],
      ['lib/coach/live/server.ts', /clientThreadState\(db, door\.clientId, now\)\) === 'closed'/],
      ['lib/coach/automations/server.ts', /if \(!gate\.ok \|\| \(gate\.band === 'teen' && !!a\.text\)\)/],
    ];
    for (const [file, pattern] of doors) expect(src(file), file).toMatch(pattern);
  });
});
