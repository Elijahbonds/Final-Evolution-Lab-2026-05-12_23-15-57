// prq.realOn: at 0 the Profile is today's and the new pages are a 404; at 1 the old number, which starts from random numbers, is named by no
// door and reaches no coach.
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const on = vi.hoisted(() => ({ v: 0 }));
vi.mock('@/lib/prq-real/shipped', () => ({ get PRQ_REAL_ON() { return on.v; } }));
vi.mock('@/lib/prq-real/knob', () => ({ prqRealOn: () => on.v >= 0.5, get PRQ_REAL_ON() { return on.v; } }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('404'); }, redirect: (to: string) => { throw new Error(`to ${to}`); } }));
const m = vi.hoisted(() => ({ user: null as { id: string } | null, dobYear: null as number | null }));
vi.mock('next-auth', () => ({ getServerSession: vi.fn(async () => (m.user ? { user: m.user } : null)) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ prisma: { user: { findUnique: vi.fn(async () => ({ dobYear: m.dobYear })) } } }));

import BodyPage from '@/app/profile/body/page';
import BodyTestPage from '@/app/profile/body/[test]/page';
import { ProgressHeader } from '@/components/profile-v2/progress-header';
import { ProfileBody } from '@/components/profile-v2/profile-body';
import { learnerWithoutNumbers, namedAttributes } from '@/lib/coach/aiChatGuard';
import { buildSystemPrompt, type AthleteState } from '@/lib/coach-service';
import { assembleProfile, type ProfileRows } from '@/lib/profile-v2/assemble';
import { zoneUnlockLabel } from '@/lib/progression';
import { CAMPAIGN } from '@/lib/story-data';

const YEAR = new Date().getFullYear();
beforeEach(() => { on.v = 0; m.user = { id: 'u1' }; m.dobYear = YEAR - 34; });

describe('the pages', () => {
  const test = (slug: string) => BodyTestPage({ params: { test: slug } });
  it('at 0: a 404 for everyone, before anybody is looked up', async () => {
    m.user = null;
    await expect(BodyPage()).rejects.toThrow('404');
    await expect(test('sit-ups')).rejects.toThrow('404');
  });
  it('at 1: the person’s own, after a sign-in; nothing under 13 or without a birth year; an unknown test is a 404', async () => {
    on.v = 1;
    const props = async () => { const el = (await BodyPage()) as ReactElement<{ children: ReactElement<{ who: unknown }> }>; return el.props.children.props.who; };
    expect(await props()).toMatchObject({ who: 'adult', dobYear: YEAR - 34 });
    expect(JSON.stringify(await props())).not.toContain('u1');
    m.dobYear = YEAR - 15;
    expect(await props()).toMatchObject({ who: 'teen', dobYear: null });
    await expect(test('nope')).rejects.toThrow('404');
    await expect(test('sit-ups')).resolves.toBeTruthy();
    for (const y of [YEAR - 12, null]) { m.dobYear = y; await expect(BodyPage()).rejects.toThrow('404'); }
    m.user = null;
    await expect(BodyPage()).rejects.toThrow('to /login');
  });
});

describe('the Profile tab', () => {
  const rows: ProfileRows = {
    user: { name: 'New', dobYear: 1995, createdAt: new Date() }, profile: { xp: 0, streakDays: 0, avatarKey: null, cosmeticAssetId: null },
    optIn: null, prqEntries: [], mastery: [], jumpScans: [], mirrorSessions: [], bests: [], recentScores: [], playedAt: [], matches: [],
    links: { count: 0, opened: 0, attempted: 0, beaten: 0 }, card: null, coaches: [], credentials: [], triumphs: [],
  };
  const data = assembleProfile('u1', rows, new Date());
  const html = (body?: { owner: string; who: 'adult'; dobYear: number } | null) => renderToStaticMarkup(createElement(ProfileBody, { data, ...(body === undefined ? {} : { body }) }));
  it('today: the PRQ ring and Log a measurement; with the body rating: neither, and its own section', () => {
    const was = html(), now = html({ owner: 'o', who: 'adult', dobYear: 1995 });
    expect(was).toContain('PRQ grade'); expect(was).toContain('Log a measurement'); expect(was).not.toContain('id="body"');
    expect(now).not.toMatch(/PRQ grade|readiness score|Log a measurement/); expect(now).toContain('id="body"');
    expect(html(null)).not.toMatch(/PRQ grade|id="body"/);
  });
  it('someone else’s profile shows no body number and no old one', () => {
    expect(renderToStaticMarkup(createElement(ProgressHeader, { data, viewer: true, body: null }))).not.toMatch(/PRQ|Body rating/);
  });
});

describe('the story doors', () => {
  const gated = CAMPAIGN.zones.filter((z) => z.unlock.prqGate !== undefined);
  it('at 0 a door says its PRQ line; at 1 the number opens every door, so no door names it', () => {
    expect(gated.map((z) => z.unlock.prqGate)).toEqual([55, 60, 70, 75]);
    expect(gated.map(zoneUnlockLabel).every((l) => /PRQ \d\d\+/.test(l))).toBe(true);
    on.v = 1;
    for (const z of gated) { expect(zoneUnlockLabel(z)).not.toMatch(/PRQ/); expect(zoneUnlockLabel(z)).toMatch(/Clear |Open|lessons/); }
  });
});

describe('the AI coach', () => {
  it('at 1 its learner block has no number and no weakest attribute, and says so to the model', () => {
    expect(namedAttributes('how do I jump higher and get faster?')).toEqual(['speed', 'power']);
    expect(namedAttributes('hello')).toEqual([]);
    for (const q of ['how do I jump higher?', 'hello']) {
      const s = learnerWithoutNumbers(namedAttributes(q));
      expect(s).not.toMatch(/\d/); expect(s).not.toContain('weakest'); expect(s).toContain('no PRQ');
    }
  });
  it('the older coach prompt too', () => {
    const state: AthleteState = { displayName: 'A', prqAttributes: {}, prqOverall: 50, tier: 'x', recentSessions: [], lessonsCompleted: 0, lessonsInProgress: [], lcBalance: 0, readiness: 50, readinessNotes: [] } as unknown as AthleteState;
    expect(buildSystemPrompt('trainer', state)).toContain('PRQ overall: 50/100');
    on.v = 1;
    expect(buildSystemPrompt('trainer', state)).not.toMatch(/PRQ overall|50\/100 \(tier/);
  });
});
