// Every place that printed the old PRQ (docs/PRQ-REAL-PLAN.md section 9). At prq.realOn 1: an adult's own body rating or nothing; never the old
// number. Teens, children and anyone looking at someone else: nothing. At 0: as before. The live pages are held by scripts/probes/prq-places-probe.mts.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const on = vi.hoisted(() => ({ v: 1 }));
vi.mock('@/lib/prq-real/knob', () => ({ prqRealOn: () => on.v >= 0.5, get PRQ_REAL_ON() { return on.v; } }));
const m = vi.hoisted(() => ({ dobYear: null as number | null }));
vi.mock('next-auth', () => ({ getServerSession: vi.fn(async () => ({ user: { id: 'u1' } })) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/profile-service', () => ({ getOrCreateProfile: vi.fn(async () => ({ userId: 'u1', strength: 61, speed: 61, endurance: 61, agility: 61, power: 61, flexibility: 61, recovery: 61, mental: 61 })) }));
vi.mock('@/lib/wallet/wallet-service', () => ({ readWallet: vi.fn(async () => ({ coins: 0, shards: 0, lc: 0 })) }));
vi.mock('@/lib/prq-entries', async (real) => ({ ...(await real<object>()), computeTraceablePrq: vi.fn(async () => null) }));
vi.mock('@/lib/db', () => ({ prisma: {
  user: { findUnique: vi.fn(async () => ({ dobYear: m.dobYear })) }, facilitatorProfile: { findUnique: vi.fn(async () => null) }, coachClient: { findFirst: vi.fn(async () => null) },
  playerProfile: { findUnique: vi.fn(async () => null) },
} }));

import EditPage from '@/app/profile/edit/page';
import { GET } from '@/app/api/profile/route';
import { DEV_PEOPLE } from '@/app/dev/prq/people';
import { MenuGameTools } from '@/components/games/compact-header';
import { PrqFloatLayer } from '@/components/games/prq-float';
import { buildSteps } from '@/components/games/end-screen/reveal';
import { claimLines } from '@/components/games/end-screen/claim';
import { BodyMarkLine } from '@/components/prq-real/mark';
import { TestsWayIn } from '@/components/prq-real/tests-way-in';
import { PrqFoundation } from '@/components/profile-view';
import { CreatorCard } from '@/components/creator/creator-card';
import { flagsFor } from '@/lib/coach/triage';
import { accountBody } from '@/lib/prq-real/client';
import { loadBodyMark, markAsBadge, readBodyWho } from '@/lib/prq-real/mark';
import { oldPrqGain, oldPrqLine, oldPrqWord } from '@/lib/prq-real/play';

const YEAR = new Date().getFullYear();
beforeEach(() => { on.v = 1; m.dobYear = YEAR - 34; vi.unstubAllGlobals(); });

describe('the one number', () => {
  const answer = (d: unknown) => { const f = vi.fn(async () => ({ ok: d !== null, json: async () => d })); vi.stubGlobal('fetch', f); return f; };
  const adult = (owner: string) => ({ owner, who: 'adult' as const, dobYear: YEAR - 34 });
  const account = DEV_PEOPLE.find((p) => p.id === 'man')!.account;
  it('an adult: the account and this phone, the same number as the page; too few tests: the way in', async () => {
    answer({ ...account, results: [], movement: [] });
    expect(await loadBodyMark(adult('few'))).toEqual({ rating: null });
    const f = answer(account), a = await loadBodyMark(adult('one'));
    expect(a, 'the account answered').not.toBeNull();
    expect(a!.rating === null || (a!.rating >= 60 && a!.rating <= 99)).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    await accountBody('one');
    expect(f, 'several places at once ask once').toHaveBeenCalledTimes(1);
  });
  it('a teen, a child, nobody: nothing, and nothing is asked', async () => {
    const f = answer(account);
    expect(await loadBodyMark({ owner: 't', who: 'teen', dobYear: null })).toBeNull();
    expect(await loadBodyMark(null)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it('an account that does not answer: nothing, not a number from half the results', async () => {
    answer(null);
    expect(await loadBodyMark(adult('gone'))).toBeNull();
  });
  it('reads whose rating it is, and nothing from an older answer', () => {
    expect(readBodyWho({ prq: 52 })).toBeNull();
    expect(readBodyWho({ body: { owner: 'x', who: 'none' } })).toBeNull();
    expect(readBodyWho({ body: { owner: 'x', who: 'adult', dobYear: 1990 } })).toEqual({ owner: 'x', who: 'adult', dobYear: 1990 });
  });
});

describe('/api/profile', () => {
  const body = async () => ((await (await GET()).json()) as { body?: unknown }).body;
  it('hands an adult their own, and null to a teen, a child and an account with no birth year', async () => {
    expect(await body()).toMatchObject({ who: 'adult', dobYear: YEAR - 34 });
    expect(JSON.stringify(await body())).not.toContain('u1');
    for (const y of [YEAR - 15, YEAR - 9, null]) { m.dobYear = y; expect(await body()).toBeNull(); }
    on.v = 0; m.dobYear = YEAR - 34;
    expect(await body()).toBeUndefined();
  });
});

describe('the coach', () => {
  it('no line about an athlete is worked out from the old number', () => {
    const now = Date.now(), snap = (composite: number, days: number) => ({ at: new Date(now - days * 86_400_000).toISOString(), composite });
    const kinds = (a: number, b: number) => flagsFor({ clientId: 'c', name: 'C', lastActiveAt: new Date(now).toISOString(), sessions24h: 0, sessions7d: 3, hasProgram: true, daysSinceJoined: 60,
      profile: { prq: [snap(a, 20), snap(b, 1)] } } as unknown as Parameters<typeof flagsFor>[0], now).map((f) => f.kind);
    expect([kinds(70, 40), kinds(85, 90)].flat()).not.toEqual(expect.arrayContaining(['off-baseline']));
    expect(kinds(85, 90)).not.toContain('ready-to-progress');
    on.v = 0;
    expect(kinds(70, 40)).toContain('off-baseline'); expect(kinds(85, 90)).toContain('ready-to-progress');
  });
});

describe('Edit profile', () => {
  const has = (n: ReactNode, type: unknown): boolean => Array.isArray(n) ? n.some((x) => has(x, type)) : isValidElement<{ children?: ReactNode }>(n) && (n.type === type || has(n.props.children, type));
  it('at 1 an adult gets the way to the body tests and nobody the old form; at 0 the old form', async () => {
    const adult = await EditPage();
    expect([has(adult, TestsWayIn), has(adult, PrqFoundation)]).toEqual([true, false]);
    expect(renderToStaticMarkup(createElement(TestsWayIn))).toContain('/profile/body');
    for (const y of [YEAR - 15, YEAR - 9, null]) { m.dobYear = y; const p = await EditPage(); expect([has(p, TestsWayIn), has(p, PrqFoundation)]).toEqual([false, false]); }
    on.v = 0;
    const was = await EditPage();
    expect([has(was, TestsWayIn), has(was, PrqFoundation)]).toEqual([false, true]);
  });
});

describe('what each place draws', () => {
  const line = (rating: number | null | undefined, ask = false) => renderToStaticMarkup(createElement(BodyMarkLine, { mark: rating === undefined ? null : { rating }, ask }));
  it('the line: the rating, the way in only where it is asked for, else nothing', () => {
    expect(line(76)).toContain('76'); expect(line(76)).toContain('/profile/body');
    expect(line(null)).toBe(''); expect(line(null, true)).toContain('Get your rating'); expect(line(undefined, true)).toBe('');
  });
  it('a game’s menu: the rating, or no line at all; loading and today’s words are untouched', () => {
    const menu = (prq: Parameters<typeof MenuGameTools>[0]['prq']) => renderToStaticMarkup(createElement(MenuGameTools, { body: null, graphics: null, prq, fullscreen: null }));
    expect(menu(markAsBadge({ rating: 76 }))).toContain('Body rating 76');
    expect(markAsBadge({ rating: null })).toBeNull(); expect(markAsBadge(null)).toBeNull();
    expect(menu(null)).not.toMatch(/PRQ|menu-prq/);
    expect(menu(undefined)).toContain('PRQ · loading');
  });
  it('the older games: no corner line, no grade word, no floating gain; at 0 all three', () => {
    const pops = [{ id: 1, amt: 10, life: 1, x: 50, tone: 'x' }];
    expect([oldPrqLine(52.4, 'READY'), oldPrqWord('READY'), renderToStaticMarkup(createElement(PrqFloatLayer, { pops }))]).toEqual(['', '', '']);
    on.v = 0;
    expect([oldPrqLine(52.4, 'READY'), oldPrqWord('READY')]).toEqual(['PRQ 52 · READY', 'READY']);
    expect(renderToStaticMarkup(createElement(PrqFloatLayer, { pops }))).toContain('PRQ');
  });
  it('no older game prints the number past those two', () => {
    const dir = join(process.cwd(), 'components/games');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.tsx') && !x.includes('.test.'))) {
      const s = readFileSync(join(dir, f), 'utf8');
      expect(s, f).not.toMatch(/PRQ \$\{|PRQ \{prq/);
      if (/prqLabel: /.test(s.replace(/prqLabel: string/g, ''))) expect(s, f).toMatch(/prqLabel: oldPrqWord\(/);
    }
  });
  it('the end screen: what a run added to the old number is saved and not shown', () => {
    const recap = (d: number) => ({ xp: 100, shards: 0, credits: 0, prqDelta: oldPrqGain(d), prqAfter: 61 });
    const steps = (d: number) => buildSteps({ recap: recap(d), coins: null } as unknown as Parameters<typeof buildSteps>[0]);
    expect(steps(0.6)).not.toContain('prq'); expect(claimLines(recap(0.6), null).map((l) => l.id)).not.toContain('prq');
    on.v = 0;
    expect(steps(0.6)).toContain('prq');
  });
  it('the public card shows nobody a body number, old or new', () => {
    const card = { slug: 's', displayName: 'A', mode: 'dunk', rarity: 'common', accent: '#00E5FF', prq: 63, topScore: 900, wins: 4 };
    const stats = { prq: { strength: 61 }, mastery: [], records: [], verified: true } as unknown as Parameters<typeof CreatorCard>[0]['stats'];
    const html = () => renderToStaticMarkup(createElement(CreatorCard, { card, stats })).replace(/<[^>]*>/g, ' ');   // the words, not an icon's path
    expect(html()).not.toMatch(/PRQ|63|61|Body/); expect(html()).toContain('900');
    on.v = 0;
    expect(html()).toMatch(/63\s+PRQ/); expect(html()).toContain('PRQ profile');
  });
});
