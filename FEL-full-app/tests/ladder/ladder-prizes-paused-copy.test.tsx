// LADDER-FINALIZE-BLOCK-1 (owner 2026-11-09: "pay no prizes until it's fixed"): the ladder no longer advertises a prize.
// Proven: while LADDER_ENTRIES_TIED_TO_RUNS is false, /ladder renders no prize pool, no "500", no "LC pool", no "+N LC"
// prize and no Lab Credit amount — from the real GET /api/ladder/enter and /api/ladder/results output, and even if an
// old response still carried the amounts — and it renders the paused line instead. The APIs send no pool or prize.
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const h = vi.hoisted(() => ({
  season: () => ({
    id: 's1', weekStart: new Date('2026-11-09T00:00:00Z'), weekEnd: new Date('2026-11-16T00:00:00Z'), mode: 'dunk',
    prizePool: 500, finalized: false,
    entries: [{ userId: 'u-me', bestScore: 220, attempts: 2 }, { userId: 'u-b', bestScore: 210, attempts: 1 }],
  }),
  past: () => [{
    id: 'p1', weekStart: new Date('2026-11-02T00:00:00Z'), mode: 'dunk', prizePool: 500, finalized: true,
    entries: [{ userId: 'u-a', bestScore: 230, user: { name: 'Ace' } }, { userId: 'u-b', bestScore: 210, user: { name: null } }],
  }],
}));
vi.mock('next-auth', () => ({ getServerSession: vi.fn(async () => ({ user: { id: 'u-me' } })) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/wallet/wallet-service', () => ({ applyLc: vi.fn() }));
vi.mock('@/lib/stripe-helpers', () => ({ ledgerLadderPrize: vi.fn() }));
vi.mock('@/lib/db', () => ({
  prisma: { ladderSeason: { findUnique: vi.fn(async () => h.season()), findMany: vi.fn(async () => h.past()) } },
}));

import { GET as getCurrent } from '@/app/api/ladder/enter/route';
import { GET as getResults } from '@/app/api/ladder/results/route';
import { LadderBoard, LadderView } from '@/components/ladder-view';
import { LADDER_ENTRIES_TIED_TO_RUNS, LADDER_PRIZES_PAUSED_LINE, ladderPrizesShown } from '@/lib/ladder-payouts';

const PAUSED = 'Prizes paused while we upgrade the ladder';
/** Every way the pool or a prize could show on the page. */
function expectNoPrizeCopy(html: string) {
  expect(html).not.toMatch(/\b500\b/);
  expect(html).not.toMatch(/\bLC\b/);
  expect(html).not.toMatch(/LC pool|prize pool|Lab Credit/i);
  expect(html).not.toMatch(/\+\d+/);   // "+250 LC", "+150 LC", ...
  for (const amount of ['250', '150', '100']) expect(html).not.toContain(amount);
}
async function apiProps() {
  const cur = await (await getCurrent()).json();
  const res = await (await getResults()).json();
  return { current: { season: cur.season, entries: cur.entries }, past: res.seasons };
}
const render = (props: Parameters<typeof LadderBoard>[0]) => renderToStaticMarkup(createElement(LadderBoard, props));

describe('the ladder page while prizes are paused', () => {
  it('prizes are paused by the same constant as the payout', () => {
    expect(LADDER_ENTRIES_TIED_TO_RUNS).toBe(false);
    expect(ladderPrizesShown()).toBe(false);
    expect(LADDER_PRIZES_PAUSED_LINE).toBe(PAUSED);
  });

  it('the APIs send no prize pool and no prize amount, only prizesPaused', async () => {
    const cur = await (await getCurrent()).json();
    expect(cur.season).not.toHaveProperty('prizePool');
    expect(cur.season.prizesPaused).toBe(true);
    const res = await (await getResults()).json();
    expect(res.prizesPaused).toBe(true);
    expect(res.seasons).toHaveLength(1);
    expect(res.seasons[0]).not.toHaveProperty('prizePool');
    for (const w of res.seasons[0].winners) expect(w).not.toHaveProperty('prize');
    expect(JSON.stringify([cur, res])).not.toMatch(/\b500\b|"prize"/);
  });

  it('rendered from the real API output: no 500 LC pool, no +N LC prize; the paused line is shown', async () => {
    const html = render(await apiProps());
    expect(html).toContain(PAUSED);
    expect(html).toContain('data-ladder-prizes="paused"');
    expectNoPrizeCopy(html);
    expect(html).toContain('This week · dunk');   // the board itself still shows
    expect(html).toContain('220');
    expect(html).toContain('Player · you');
    expect(html).toContain('#1 Player');
    expect(html).not.toContain('Ace');   // L2: no winner's real name
  });

  it('even an old response that still carries the pool and prizes renders none of them', () => {
    const html = render({
      current: { season: { id: 's1', weekStart: '2026-11-09', mode: 'dunk', prizePool: 500 }, entries: [{ name: 'Player', bestScore: 220, isMe: true }] },
      past: [{ id: 'p1', weekStart: '2026-11-02', mode: 'dunk', prizePool: 500, winners: [{ rank: 1, name: 'Ace', bestScore: 230, prize: 250 }, { rank: 2, name: 'Bo', bestScore: 210, prize: 150 }] }],
    });
    expect(html).toContain(PAUSED);
    expectNoPrizeCopy(html);
  });

  it('the paused line shows with no season open too', () => {
    const html = render({ current: { season: null, entries: [] }, past: [] });
    expect(html).toContain(PAUSED);
    expectNoPrizeCopy(html);
  });

  it('control: with prizes shown the same data does draw the pool and the prizes (so the checks above can fail)', () => {
    const html = render({
      prizesShown: true,
      current: { season: { id: 's1', weekStart: '2026-11-09', mode: 'dunk', prizePool: 500 }, entries: [] },
      past: [{ id: 'p1', weekStart: '2026-11-02', mode: 'dunk', prizePool: 500, winners: [{ rank: 1, name: 'Ace', bestScore: 230, prize: 250 }] }],
    });
    expect(html).toContain('500 LC pool');
    expect(html).toContain('+250 LC');
    expect(html).not.toContain(PAUSED);
  });

  it('the page shell (before the data loads) carries no prize copy', () => {
    const html = renderToStaticMarkup(createElement(LadderView));
    expect(html).toContain('MASTERY LADDER');
    expectNoPrizeCopy(html);
  });
});
