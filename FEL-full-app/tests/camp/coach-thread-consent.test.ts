// SAFETY FIX (owner 2026-12-28; docs/SAFETY-FIX-COACH-THREAD-PARTY-TEXT.md), through the real routes over a stand-in
// database (tests/helpers/writeSpyDb.ts). docs/DESIGN-CREWS-SOCIAL.md §7 finding 1 read the code and reported that a
// certified facilitator could send ANY user id as `menteeId` and get a CoachingProgram (and so a message thread) with that
// account, and that the program's words reached the client through GET /api/coach/programs. This file is the measurement:
// run against the routes as they were, the stranger got a 200 and a program, and the teen was sent the goal text and the
// coach's name. The thread's own gate is lib/coach/messageRoutes.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ user: null as string | null, spy: null as any, paid: true }));

// OWNER'S ANSWERS (2026-12-28 7:57 PM PT; this update approved 9:02 PM PT): a 13 to 17 account's thread opens on the
// COACH-TRAINING parent consent only (lib/coach/coachConsent.ts), not the camp one this file was first written for.
// That wording is not live in the real module (null: every teen fails closed), so this suite stands AFTER go-live, the
// wording live from 2026-01-01: seedAcceptedGuardian's consent (requested 2026-09-01) is then a coach-training consent.
// A test sets `cc.since` later than that to make the same row a CAMP-ONLY consent, or to null for today's state.
const cc = vi.hoisted(() => ({ since: new Date('2026-01-01') as Date | null }));
const CAMP_ONLY = new Date('2026-10-01');   // a go-live day AFTER the seeded consent was requested
vi.mock('@/lib/coach/coachConsent', async (orig) => (await import('@/tests/helpers/coachConsent')).coachConsentAt(await orig(), () => cc.since));

vi.mock('@/lib/camp/server', () => ({
  currentUserId: async () => h.user,
  bad: (error: string, status = 400) => Response.json({ error }, { status }),
  requirePaidFacilitator: async () => (h.paid ? null : Response.json({ error: 'paywall' }, { status: 402 })),
}));
vi.mock('@/lib/db', async () => {
  const { spyPrisma } = await import('@/tests/helpers/writeSpyDb');
  // the stand-in's `where` has no OR: GET /api/coach/programs' one list query is answered here, the rest by the spy
  const programsOf = (a: any) => {
    const ids: string[] = (a.where?.OR ?? []).flatMap((c: any) => [c.coachId, c.clientId]).filter(Boolean);
    return (h.spy.tables.coachingProgram ?? []).filter((p: any) => ids.includes(p.coachId) || ids.includes(p.clientId))
      .map((p: any) => ({ blocks: [], clientSessions: [], ...p }));
  };
  return {
    prisma: new Proxy({}, {
      get: (_t, k) => {
        const real = spyPrisma(h.spy)[k as string];
        if (k !== 'coachingProgram') return real;
        return new Proxy(real, { get: (t, m) => (m === 'findMany' ? async (a: any) => (a?.where?.OR ? programsOf(a) : t.findMany(a)) : t[m as string]) });
      },
    }),
  };
});

import { NextRequest } from 'next/server';
import { POST as plansPOST } from '@/app/api/v1/camp/plans/route';
import { POST as templatesPOST } from '@/app/api/v1/camp/templates/route';
import { GET as programsGET } from '@/app/api/coach/programs/route';
import { coachReplyFor } from '@/lib/coach/coachReply';
import { clientThreadOpen } from '@/lib/coach/threadConsent';
import { NOT_ON_ROSTER } from '@/lib/coach/rosterLookup';
import { newSpyDb, seedAcceptedGuardian, seedUser, spyPrisma, writesOf, THIS_YEAR } from '@/tests/helpers/writeSpyDb';

const GOAL = 'Make varsity by spring and keep it between us';

function seed() {
  h.spy = newSpyDb();
  h.spy.tables.user = [{ id: 'coach-1', name: 'Coach Dee', email: 'dee@fel.test', dobYear: 1985 }];
  h.spy.tables.facilitatorProfile = [{ id: 'fac-1', userId: 'coach-1', certificationStatus: 'certified' }];
  h.spy.tables.campTemplate = [{ id: 'tpl-1', authorId: 'fac-1', name: 'Six weeks', published: true, curriculumVersion: 'never-matches', uses: 0,
    structure: { blocks: [{ label: 'Week 1', pacingDays: 7, sessions: [{ label: 'Day 1', moduleKeys: [], modeKey: null }] }] } }];
}
const onRoster = (clientId: string, endedAt: Date | null = null, coachId = 'coach-1') =>
  (h.spy.tables.coachClient ??= []).push({ id: `cc-${clientId}-${coachId}`, coachId, clientId, endedAt });

async function post(handler: (r: NextRequest) => Promise<Response>, body: unknown, as: string | null = 'coach-1') {
  h.user = as;
  const res = await handler(new NextRequest('http://fel.test/api', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));
  return { status: res.status, json: await res.json() as Record<string, any> };
}
const draft = (menteeId: string, as: string | null = 'coach-1') => post(plansPOST, { menteeId, goalText: GOAL, milestones: [{ label: 'Base', sessions: [{ label: 'Day 1' }] }] }, as);
const importTpl = (menteeId: string) => post(templatesPOST, { action: 'import', templateId: 'tpl-1', menteeId, goalText: GOAL, reconcile: true });

beforeEach(() => { h.paid = true; cc.since = new Date('2026-01-01'); seed(); });

describe('POST /api/v1/camp/plans: a plan (and its thread) only for an athlete on the live roster', () => {
  it('an account that is not on the roster is refused, and nothing is written', async () => {
    seedUser(h.spy, 'stranger-teen', THIS_YEAR - 15);
    const r = await draft('stranger-teen');
    expect(r.status).toBe(404);
    expect(r.json).toEqual({ error: NOT_ON_ROSTER });
    expect(writesOf(h.spy)).toEqual([]);
  });

  it('an adult stranger is refused too: the rule is the roster, not the age', async () => {
    seedUser(h.spy, 'stranger-adult', THIS_YEAR - 30);
    expect((await draft('stranger-adult')).json).toEqual({ error: NOT_ON_ROSTER });
    expect(writesOf(h.spy)).toEqual([]);
  });

  it('an id with no account behind it gets the same answer as a real account that is not on the roster', async () => {
    seedUser(h.spy, 'stranger-teen', THIS_YEAR - 15);
    const real = await draft('stranger-teen');
    const none = await draft('no-such-account');
    expect(none.status).toBe(real.status);
    expect(none.json).toEqual(real.json);
  });

  it('an ended roster link, and another coach\'s roster, do not count', async () => {
    seedUser(h.spy, 'left', THIS_YEAR - 30); onRoster('left', new Date('2026-11-01'));
    seedUser(h.spy, 'theirs', THIS_YEAR - 30); onRoster('theirs', null, 'coach-2');
    expect((await draft('left')).json).toEqual({ error: NOT_ON_ROSTER });
    expect((await draft('theirs')).json).toEqual({ error: NOT_ON_ROSTER });
    expect(writesOf(h.spy)).toEqual([]);
  });

  it('an athlete on the live roster: the plan and its program are drafted, as before', async () => {
    seedUser(h.spy, 'athlete', THIS_YEAR - 30); onRoster('athlete');
    const r = await draft('athlete');
    expect(r.status).toBe(200);
    expect(r.json.plan).toMatchObject({ menteeId: 'athlete', facilitatorUserId: 'coach-1', status: 'draft', goalText: GOAL });
    expect(r.json.program).toMatchObject({ coachId: 'coach-1', clientId: 'athlete' });
    expect(writesOf(h.spy)).toEqual(['coachingProgram.create', 'goalPlan.create']);
  });

  it('the checks that were there still answer first: not certified, no goal, yourself', async () => {
    seedUser(h.spy, 'athlete', THIS_YEAR - 30); onRoster('athlete');
    expect((await post(plansPOST, { menteeId: 'athlete' })).json.error).toBe('mentee_and_goal_required');
    expect((await draft('coach-1')).json.error).toBe('cannot_mentor_self');
    h.spy.tables.facilitatorProfile[0].certificationStatus = 'in_progress';
    expect((await draft('athlete')).status).toBe(403);
    expect((await draft('athlete', null)).status).toBe(401);
    expect(writesOf(h.spy)).toEqual([]);
  });
});

describe('POST /api/v1/camp/templates { action: "import" }: the same roster rule', () => {
  it('an account that is not on the roster is refused, and nothing is written', async () => {
    seedUser(h.spy, 'stranger-teen', THIS_YEAR - 15);
    const r = await importTpl('stranger-teen');
    expect(r.status).toBe(404);
    expect(r.json).toEqual({ error: NOT_ON_ROSTER });
    expect(writesOf(h.spy)).toEqual([]);
  });

  it('an athlete on the live roster: imported as before', async () => {
    seedUser(h.spy, 'athlete', THIS_YEAR - 30); onRoster('athlete');
    const r = await importTpl('athlete');
    expect(r.status).toBe(200);
    expect(r.json.program).toMatchObject({ coachId: 'coach-1', clientId: 'athlete' });
    expect(writesOf(h.spy)).toEqual(['coachingProgram.create', 'goalPlan.create', 'campTemplate.update']);
  });
});

describe('GET /api/coach/programs: a client under 18 is not sent a program before guardian consent', () => {
  function program(clientId: string) {
    (h.spy.tables.coachingProgram ??= []).push({ id: `prog-${clientId}`, coachId: 'coach-1', clientId, name: GOAL.slice(0, 80), isActive: true, startDate: new Date(), updatedAt: new Date() });
    (h.spy.tables.goalPlan ??= []).push({ id: `plan-${clientId}`, programId: `prog-${clientId}`, status: 'draft', goalText: GOAL, menteeId: clientId, facilitatorUserId: 'coach-1' });
  }
  async function list(as: string) {
    h.user = as;
    const res = await programsGET();
    expect(res.status).toBe(200);
    const text = await res.text();
    return { text, programs: JSON.parse(text).programs as Record<string, any>[] };
  }

  it('a 15-year-old with no consent: no program, no goal text, no coach name', async () => {
    seedUser(h.spy, 'teen', THIS_YEAR - 15); program('teen');
    const r = await list('teen');
    expect(r.programs).toEqual([]);
    expect(r.text).not.toContain('varsity');
    expect(r.text).not.toContain('Coach Dee');
  });

  it('no birth year on file: the same', async () => {
    seedUser(h.spy, 'blank', null); program('blank');
    expect((await list('blank')).programs).toEqual([]);
  });

  it('with the accepted COACH-TRAINING consent the teen is sent it', async () => {
    seedUser(h.spy, 'teen', THIS_YEAR - 15); seedAcceptedGuardian(h.spy, 'teen', THIS_YEAR - 15); program('teen');
    const r = await list('teen');
    expect(r.programs).toHaveLength(1);
    expect(r.programs[0]).toMatchObject({ role: 'client', coachName: 'Coach Dee', plan: { goalText: GOAL } });
  });

  it('a CAMP-ONLY consent does not send it; nor does any consent today, while the coach-training wording is not live', async () => {
    seedUser(h.spy, 'teen', THIS_YEAR - 15); seedAcceptedGuardian(h.spy, 'teen', THIS_YEAR - 15); program('teen');
    for (const since of [CAMP_ONLY, null]) {
      cc.since = since;
      const r = await list('teen');
      expect(r.programs, String(since)).toEqual([]);
      expect(r.text).not.toContain('varsity');
      expect(r.text).not.toContain('Coach Dee');
    }
  });

  it('an adult client is sent it with no consent on file', async () => {
    seedUser(h.spy, 'adult', THIS_YEAR - 30); program('adult');
    const r = await list('adult');
    expect(r.programs).toHaveLength(1);
    expect(r.programs[0].role).toBe('client');
  });

  it('the coach still lists every program they wrote, consent or not (their own words)', async () => {
    seedUser(h.spy, 'teen', THIS_YEAR - 15); program('teen');
    seedUser(h.spy, 'adult', THIS_YEAR - 30); program('adult');
    const r = await list('coach-1');
    expect(r.programs.map((p) => p.clientId).sort()).toEqual(['adult', 'teen']);
    expect(r.programs.every((p) => p.role === 'coach')).toBe(true);
  });
});

describe('the coach\'s reply on top of Today (lib/coach/coachReply.ts) reads the thread, so it asks the same question', () => {
  const NOW = new Date('2026-12-28T12:00:00Z');
  function thread(clientId: string) {
    h.spy.tables.coachingProgram = [{ id: 'prog-1', coachId: 'coach-1', clientId }];
    h.spy.tables.programMessage = [{ id: 'm1', programId: 'prog-1', authorId: 'coach-1', body: 'Text me when you are home.', createdAt: new Date('2026-12-27T12:00:00Z') }];
  }
  const reply = (as: string) => coachReplyFor(spyPrisma(h.spy), as, { program: { id: 'prog-1', coachName: 'Coach Dee' }, today: {}, recentComments: [] }, NOW);

  it('a teen with no consent gets no reply; with the coach-training consent, the reply; camp-only, none; an adult, the reply', async () => {
    seedUser(h.spy, 'teen', THIS_YEAR - 15); thread('teen');
    expect(await reply('teen')).toBeNull();
    seedAcceptedGuardian(h.spy, 'teen', THIS_YEAR - 15);
    expect((await reply('teen'))?.body).toBe('Text me when you are home.');
    cc.since = CAMP_ONLY;
    expect(await reply('teen')).toBeNull();
    cc.since = null;
    expect(await reply('teen')).toBeNull();
    cc.since = new Date('2026-01-01');
    seedUser(h.spy, 'adult', THIS_YEAR - 30); thread('adult');
    expect((await reply('adult'))?.body).toBe('Text me when you are home.');
  });
});

// (This block was "clientThreadOpen is the rule a camp plan's activate already uses": the first pass's assumption. The
// owner's answer replaced it: the thread reads the coach loop's teen gate. A camp plan going live still reads its own.)
describe('clientThreadOpen is the coach loop\'s teen gate; a camp plan\'s "activate" keeps its own consent read', () => {
  it('the thread reads the teen gate, and no longer the camp route\'s consent row; the camp route still reads its own', async () => {
    const { readFileSync } = await import('node:fs');
    const helper = readFileSync('lib/coach/threadConsent.ts', 'utf8');
    const plans = readFileSync('app/api/v1/camp/plans/route.ts', 'utf8');
    expect(helper).toContain("import { readTeenGate } from './teenGateServer';");
    expect(helper).toMatch(/const gate = await readTeenGate\(db, clientId, now\);/);
    expect(helper).not.toContain("from '@/lib/camp/certification'");
    expect(helper).not.toMatch(/acceptedAt: \{ not: null \}, revokedAt: null \}/);
    expect(plans).toMatch(/needsGuardianConsent\(/);
    expect(plans).toMatch(/acceptedAt: \{ not: null \}, revokedAt: null \}/);
  });

  it('the cases, on the helper itself', async () => {
    const open = (id: string) => clientThreadOpen(spyPrisma(h.spy), id);
    seedUser(h.spy, 'a30', THIS_YEAR - 30);
    seedUser(h.spy, 'a18', THIS_YEAR - 18);
    seedUser(h.spy, 't17', THIS_YEAR - 17);
    seedUser(h.spy, 't13', THIS_YEAR - 13);
    seedUser(h.spy, 'blank', null);
    seedUser(h.spy, 't15ok', THIS_YEAR - 15); seedAcceptedGuardian(h.spy, 't15ok', THIS_YEAR - 15);
    seedUser(h.spy, 't15revoked', THIS_YEAR - 15); seedAcceptedGuardian(h.spy, 't15revoked', THIS_YEAR - 15);
    h.spy.tables.guardianConsent.find((g: any) => g.menteeId === 't15revoked').revokedAt = new Date();
    seedUser(h.spy, 'a18ok', THIS_YEAR - 18); seedAcceptedGuardian(h.spy, 'a18ok', THIS_YEAR - 18);
    seedUser(h.spy, 'kid12ok', THIS_YEAR - 12); seedAcceptedGuardian(h.spy, 'kid12ok', THIS_YEAR - 12);
    expect(await open('a30')).toBe(true);
    expect(await open('a18')).toBe(false);  // the teen gate's line: 18 by the calendar year may still be 17, so it needs the consent
    expect(await open('a18ok')).toBe(true);
    expect(await open('t17')).toBe(false);
    expect(await open('t13')).toBe(false);
    expect(await open('blank')).toBe(false);
    expect(await open('t15ok')).toBe(true);  // the coach-training consent (the suite stands after go-live)
    expect(await open('t15revoked')).toBe(false);
    expect(await open('kid12ok')).toBe(false);   // under 13: never, whatever a guardian said
    expect(await open('no-such-account')).toBe(false);
    expect(await open('')).toBe(false);
    // the SAME accepted row as a camp-only consent, and today (the wording not live): closed. The adult is untouched.
    for (const since of [CAMP_ONLY, null]) {
      cc.since = since;
      expect(await open('t15ok'), String(since)).toBe(false);
      expect(await open('a18ok'), String(since)).toBe(false);
      expect(await open('a30'), String(since)).toBe(true);
    }
    expect(writesOf(h.spy)).toEqual([]);
  });
});
