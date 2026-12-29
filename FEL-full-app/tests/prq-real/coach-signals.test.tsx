// prq.coachSignals (docs/PRQ-REAL-PLAN.md section 10): the coach's test and session lines, "What to do next" on the Profile, and a card's colour.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const on = vi.hoisted(() => ({ v: 1 }));
vi.mock('@/lib/prq-real/knob', () => ({ prqRealOn: () => true, prqCoachSignalsOn: () => on.v >= 0.5, PRQ_REAL_ON: 1, get PRQ_COACH_SIGNALS() { return on.v; } }));
const shared = vi.hoisted(() => ({ profile: {} as object }));
vi.mock('@/lib/profile/profileServer', () => ({ loadSharedProfile: async () => shared.profile }));
vi.mock('@/lib/combine/store', () => ({ combineReady: async () => true }));
const who = vi.hoisted(() => ({ id: 'coach' as string | null, db: {} as object }));
vi.mock('@/lib/camp/server', () => ({ currentUserId: async () => who.id, bad: (error: string, status: number) => new Response(JSON.stringify({ error }), { status }) }));
vi.mock('@/lib/db', () => ({ prisma: new Proxy({}, { get: (_t, k) => (who.db as Record<string | symbol, unknown>)[k] }) }));

import { GET } from '@/app/api/coach/test-signals/route';
import { TestSignals } from '@/components/coach/test-signals';
import { rarityNow, withColour } from '@/lib/creator/cardColour';
import { progressionFor } from '@/lib/creator/cardProgression-server';
import { COACH_COMBINE_SQL, coachTestSignals, type TestSignalsDb } from '@/lib/coach/testSignalsServer';
import { MEDICAL_WORDS } from '@/lib/coach/weeklyDraft/copy';
import { LINES_EACH, SIGNAL_ROWS, signalRows, signalsFor, type SignalAthlete } from '@/lib/prq-real/coachSignals';
import { emptyProfile } from '@/lib/profile/sharedProfile';
import { PROFILE_NAV } from '@/lib/prq-real/nav';
import { NO_DOORS, nextMove, type Doors } from '@/lib/prq-real/nextMove';
import { bodyPrq, type BodyResult } from '@/lib/prq-real/score';
import { nextStep } from '@/lib/prq-real/screen';
import type { MovementResult } from '@/lib/prq-real/movement';

const NOW = new Date(2026, 11, 28, 12), YEAR = 2026;
const ago = (d: number) => new Date(NOW.getTime() - d * 86_400_000);
const r = (test: BodyResult['test'], value: number, d: number, how: BodyResult['how'] = 'coach'): BodyResult => ({ test, value, unit: ({ cmjHips: 'cm', longJump: 'cm', sideStep: 'reps', sitUps: 'reps', pushUps: 'reps', shuttle20m: 'reps' } as Record<string, string>)[test] ?? 's', how, at: ago(d).toISOString() });
const one = (results: BodyResult[], plan: SignalAthlete['plan'] = null): SignalAthlete => ({ clientId: 'a', name: 'A', results, plan });
beforeEach(() => { on.v = 1; who.id = 'coach'; });

describe('what a test did', () => {
  it('up past the normal error: the result, the one before, both days', () => {
    const [s, ...rest] = signalsFor(one([r('sprint40yd', 5.4, 27), r('sprint40yd', 5.0, 3)]), NOW);
    expect(s.kind).toBe('better');
    expect(s.line).toBe('40 yd sprint: 5.00 s on Dec 25, was 5.40 s on Dec 1. Better by more than the test’s normal error (coach timed).');
    expect(rest).toEqual([]);
  });
  it('down past it, and a time that went up is slower', () => {
    const [s] = signalsFor(one([r('sprint40yd', 5.0, 27), r('sprint40yd', 5.4, 3)]), NOW);
    expect([s.kind, s.line.includes('Slower by more')]).toEqual(['lower', true]);
  });
  it('inside the error, or news older than two weeks: nothing', () => {
    expect(signalsFor(one([r('sprint40yd', 5.4, 20), r('sprint40yd', 5.3, 3)]), NOW)).toEqual([]);
    expect(signalsFor(one([r('sprint40yd', 5.4, 40), r('sprint40yd', 5.0, 15)]), NOW)).toEqual([]);
  });
  it('a stopwatch is not set against a camera, and the best of a day stands for the day', () => {
    expect(signalsFor(one([r('sprint40yd', 5.4, 20), r('sprint40yd', 5.0, 3, 'video')]), NOW)).toEqual([]);
    expect(signalsFor(one([r('sprint40yd', 5.0, 20), r('sprint40yd', 5.6, 3), r('sprint40yd', 5.02, 3)]), NOW)).toEqual([]);
  });
  it('due: one line, the test that has waited longest, and not when a later try of any kind was made', () => {
    const s = signalsFor(one([r('proAgility', 4.7, 20), r('sprint40yd', 5.0, 90)]), NOW);
    expect(s.map((x) => x.kind)).toEqual(['due']);
    expect(s[0].line).toBe('40 yd sprint: last taken on Sep 29, 5.00 s.');
    expect(signalsFor(one([r('sprint40yd', 5.0, 90), r('sprint40yd', 5.0, 5, 'video')]), NOW)).toEqual([]);
  });
});

describe('the week’s sessions', () => {
  const plan = (doneLast7: number, over = {}) => ({ expectedPerWeek: 3, doneLast7, programAgeDays: 30, ...over });
  it('all done is said; missed ones are the board’s own line already; a new plan or none says nothing', () => {
    expect(signalsFor(one([], plan(3)), NOW)[0].line).toBe('All 3 planned sessions of the last 7 days are done.');
    expect(signalsFor(one([], plan(4)), NOW)[0].line).toBe('4 sessions done in the last 7 days, 3 planned.');
    for (const p of [plan(2), plan(3, { programAgeDays: 3 }), plan(3, { expectedPerWeek: null }), null]) expect(signalsFor(one([], p), NOW)).toEqual([]);
  });
});

describe('the list', () => {
  const fell = [r('sprint40yd', 5.0, 27), r('sprint40yd', 5.4, 3)], rose = [r('sprint40yd', 5.4, 27), r('sprint40yd', 5.0, 3)];
  it('one row an athlete, two lines at most, a fall first, and says how many are left out', () => {
    const many = Array.from({ length: SIGNAL_ROWS + 2 }, (_, i) => ({ ...one(rose), clientId: `${i}`, name: `R${i}` }));
    const { rows, more } = signalRows([...many, { ...one([...fell, ...rose.map((x) => ({ ...x, test: 'sprint10yd' as const, value: x.value / 3 })), r('proAgility', 4.7, 40)], { expectedPerWeek: 1, doneLast7: 1, programAgeDays: 9 }), clientId: 'f', name: 'Fell' }], NOW);
    expect(rows[0].name).toBe('Fell');
    expect(rows[0].signals).toHaveLength(LINES_EACH);
    expect([rows.length, more]).toEqual([SIGNAL_ROWS, 3]);
  });
  it('no rating, no comparison and no health word in any line', () => {
    const all = [one(fell), one(rose), one([r('proAgility', 4.7, 40)]), one([], { expectedPerWeek: 1, doneLast7: 1, programAgeDays: 9 })].flatMap((a) => signalsFor(a, NOW)).map((s) => `${s.line} ${s.action}`).join(' ');
    expect(all).not.toMatch(MEDICAL_WORDS);
    expect(all).not.toMatch(/rating|better than|percent|readiness|pain|tired|recover|risk|weight/i);
  });
});

// ── the reader ─────────────────────────────────────────────────────────────────────────────────────────────────────
const asked: { sql: string; args: unknown[] }[] = [], calls: string[] = [];
function db(o: { dob?: number | null; links?: string[]; grants?: string[]; optIn?: boolean; consents?: unknown[] } = {}): TestSignalsDb {
  asked.length = 0; calls.length = 0;
  const hit = (athleteId: string, method: string, value: number, d: number) => ({ athleteId, eventId: `e${d}`, stationId: 'sprint:40yd', value, method, recordedAt: ago(d) });
  const many = (name: string, rows: unknown[]) => ({ findMany: async () => { calls.push(name); return rows; } });
  return {
    $queryRawUnsafe: async (sql: string, ...args: unknown[]) => { asked.push({ sql, args }); return [hit('a', 'hand', 5.4, 27), hit('a', 'hand', 5.0, 3), hit('a', 'video', 5.0, 27), hit('a', 'video', 5.6, 2)].filter((x) => (args[1] as string[]).includes(x.athleteId)); },
    $executeRawUnsafe: async () => { throw new Error('a write'); },
    coachClient: many('links', (o.links ?? ['a']).map((clientId) => ({ clientId }))),
    user: many('users', [{ id: 'a', name: 'A', email: null, dobYear: o.dob === undefined ? 1995 : o.dob }]),
    healthConsent: many('grants', (o.grants ?? ['a']).map((userId) => ({ userId }))),
    scanSaveOptIn: many('optIns', o.optIn ? [{ userId: 'a', scope: 'jump_numbers', granted: true, revokedAt: null }] : []),
    guardianConsent: many('consents', o.consents ?? []),
    coachingProgram: many('programs', [{ id: 'p', clientId: 'a', startDate: ago(30), durationWeeks: 1, blocks: [{ sessions: [{ kind: 'training' }, { kind: 'recovery' }] }] }]),
    clientSession: many('sessions', [{ clientId: 'a', completedAt: ago(2) }]),
    exerciseLog: many('logs', []), workoutScan: many('scans', []),
  } as unknown as TestSignalsDb;
}
const kinds = async (d: TestSignalsDb) => (await coachTestSignals(d, 'coach', NOW)).rows.flatMap((x) => x.signals.map((s) => s.kind));

describe('whose results a coach may read', () => {
  it('a sharing adult: hand-timed results from this coach’s combines, and the week; a camera number only with the opt-in', async () => {
    expect(await kinds(db())).toEqual(['better', 'done']);
    expect(calls).not.toContain('scans');
    expect(asked[0]).toMatchObject({ sql: COACH_COMBINE_SQL, args: ['coach', ['a'], expect.any(Date)] });
    expect(COACH_COMBINE_SQL).toContain('e."coachId" = $1');
    expect(await kinds(db({ optIn: true }))).toEqual(['lower', 'better']);
    expect(calls).toContain('scans');
  });
  it('no coach_view, or withdrawn: no test is asked for; the coach’s own plan still is', async () => {
    expect(await kinds(db({ grants: [] }))).toEqual(['done']);
    expect(asked).toEqual([]);
    expect(calls).not.toContain('logs');
  });
  it('a teen, an unknown age and a child: nothing at all, even with a grant and an old guardian yes', async () => {
    const consents = [{ menteeId: 'a', requestedAt: ago(9), acceptedAt: ago(8), revokedAt: null, menteeBirthYear: null }];
    for (const dob of [YEAR - 16, YEAR - 18, YEAR - 12, null]) {
      expect(await kinds(db({ dob, optIn: true, consents })), String(dob)).toEqual([]);
      expect(asked).toEqual([]);
      for (const c of ['logs', 'scans', 'programs', 'sessions']) expect(calls).not.toContain(c);
    }
  });
  it('off this coach’s roster: nobody is even looked up', async () => {
    expect(await kinds(db({ links: [] }))).toEqual([]);
    expect(calls).toEqual(['links']);
  });
  it('a gate that cannot be read is closed', async () => {
    const d = db(); d.healthConsent.findMany = async () => { throw new Error('down'); };
    expect(await kinds(d)).toEqual(['done']);
  });
});

describe('the route', () => {
  it('at 0: an empty list and no read; signed out: 401; at 1: the rows', async () => {
    on.v = 0; who.db = db();
    expect(await (await GET()).json()).toEqual({ rows: [], more: 0 });
    expect(calls).toEqual([]);
    on.v = 1;
    expect((await (await GET()).json()).rows).toHaveLength(1);
    who.id = null;
    expect((await GET()).status).toBe(401);
  });
  it('the board draws the lines, and nothing without them', () => {
    expect(renderToStaticMarkup(createElement(TestSignals, { signals: { rows: [], more: 0 } }))).toBe('');
    const h = renderToStaticMarkup(createElement(TestSignals, { signals: signalRows([one([r('sprint40yd', 5.4, 27), r('sprint40yd', 5.0, 3)])], NOW) }));
    expect(h).toContain('Tests and planned sessions');
    expect(h).toContain('data-signal="better"');
  });
});

// ── what to do next ────────────────────────────────────────────────────────────────────────────────────────────────
describe('what to do next', () => {
  const OPEN: Doors = { programs: [{ id: 'vertical-jump', title: 'Vertical Jump' }, { id: 'athletic-foundation', title: 'Athletic Foundation' }], plan: false };
  const moves = (d: number): MovementResult[] => (['singleLeg', 'landing', 'ankle'] as const).map((check) => ({ check, ...(check === 'landing' ? { both: 'meets' } : { left: 'meets', right: 'meets' }), how: 'self', at: ago(d).toISOString() }) as MovementResult);
  const move = (results: BodyResult[], movement: MovementResult[] = [], over: { doors?: Doors; planHere?: boolean; teen?: boolean; dob?: number | null } = {}) => {
    const dobYear = over.dob === undefined ? YEAR - 29 : over.dob, age = dobYear === null ? null : YEAR - dobYear;
    const prq = bodyPrq({ dobYear, sex: 'male', teen: over.teen }, results, movement, NOW);
    return nextMove({ prq, next: nextStep({ prq, age, sex: 'male', camera: false, now: NOW }), doors: over.doors ?? OPEN, planHere: over.planHere ?? false, nav: PROFILE_NAV, now: NOW });
  };
  const three = (d = 4, side = 40) => [r('longJump', 240, d, 'self'), r('sitUps', 30, d, 'self'), r('sideStep', side, d, 'self')];
  it('nothing yet: the first test, and how many make the rating', () => {
    expect(move([])).toMatchObject({ kind: 'test', rating: 'jump', title: 'Standing long jump', line: '3 more ratings make your body rating.', href: '/profile/body/standing-long-jump' });
    expect(move(three().slice(0, 2))?.line).toBe('One more rating makes your body rating.');
  });
  it('a retest that came: that one, before any workout', () => {
    expect(move(three(20))).toMatchObject({ kind: 'test', rating: 'jump', line: 'You last took it on Dec 8. Take it again to see what moved.' });
  });
  it('all fresh: the program for the lowest rating', () => {
    expect(move(three())).toMatchObject({ kind: 'workout', rating: 'agility', title: 'Train your agility', line: 'Agility is the lowest of your 3 ratings. The Athletic Foundation program trains it.', href: '/train/programs/athletic-foundation' });
  });
  it('no program open: the builder, but never over a plan the person already has', () => {
    const closed = { programs: [], plan: false };
    expect(move(three(), [], { doors: closed })?.href).toBe('/train/build?q=I%20want%20better%20agility');
    for (const o of [{ doors: closed, planHere: true }, { doors: NO_DOORS }]) expect(move(three(), [], o)).toMatchObject({ kind: 'test', line: 'It adds Movement to your body rating.' });
  });
  it('endurance lowest: no workout is offered, and with every other test done, nothing', () => {
    const all = [...three(4, 60), r('shuttle20m', 20, 4, 'self'), r('sprint40yd', 5, 4, 'self')];
    const low = bodyPrq({ dobYear: YEAR - 29, sex: 'male' }, all, moves(4), NOW).ratings.filter((x) => x.rating !== null).sort((a, b) => a.rating! - b.rating!)[0];
    expect(low.id, 'the made-up person’s lowest').toBe('endurance');
    expect(move(all, moves(4))).toBeNull();
  });
  it('a teen: a test, never a program or a rating; under 13 nothing', () => {
    const t = move(three(), [], { teen: true, dob: null });
    expect(t?.kind).toBe('test');
    expect(t?.line).toBe('You have not taken this one yet.');
    expect(move(three(), [], { dob: YEAR - 12 })).toBeNull();
  });
});

describe('a card’s colour', () => {
  it('at 1 the old PRQ has no part in it, on a card stored before too; at 0 it is as it was', () => {
    const s = { prq: 90, wins: 1, topScore: 100 };
    expect(rarityNow(s)).toBe('common');
    expect(withColour({ ...s, rarity: 'legendary' }).rarity).toBe('common');
    expect(rarityNow({ prq: 0, wins: 25, topScore: 500 })).toBe('epic');
    on.v = 0;
    expect(rarityNow(s)).toBe('legendary');
    expect(withColour({ ...s, rarity: 'epic' }).rarity).toBe('epic');
  });
});

describe('the public card’s progression panel', () => {
  it('carries no old number, change or shield; with nothing earned there is no panel', async () => {
    const at = new Date().toISOString(), base = emptyProfile('a', 'A');
    shared.profile = { ...base, prq: [{ composite: 71, axes: { power: 71 }, at, sourceScanAt: at }] };
    const adult = { user: { findUnique: async () => ({ dobYear: 1990 }) } } as never;
    expect(await progressionFor(adult, 'a')).toBeNull();
    shared.profile = { ...(shared.profile as object), academy: [{ trackKey: 'blueprint', moduleKey: 'm1', passed: true, completedAt: at, curriculumVersion: 'x' }] };
    const p = (await progressionFor(adult, 'a'))!;
    expect([p.standing, p.trajectory, p.unlocks, p.credentials.length]).toEqual([null, null, [], 1]);
  });
});
