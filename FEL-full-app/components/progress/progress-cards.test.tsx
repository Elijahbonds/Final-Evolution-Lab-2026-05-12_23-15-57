// quality pass 5: the five new surfaces as markup (no screen was seen: these check structure and words, not looks). With every
// switch at its shipped 0 the mounted pieces draw nothing.
import { describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FocusGradeCard, focusForCard } from './focus-grade-card';
import { ChallengesCard } from './challenges-card';
import { PlayerCard, PlayerCardView } from './player-card';
import { ConsistencyPanel, ConsistencyView, SHADE_COLORS } from './consistency-panel';
import { UnlockList } from './unlock-list';
import { buildPlayerCard } from '@/lib/progress/playerCard';
import { SHADE_LEVELS, addMinutes, emptyYearState, monthlyHours, logsOf, setTarget, yearGrid } from '@/lib/progress/consistency';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');

describe('#48 the focus grade card', () => {
  const run = { score: 21, opponentScore: 10, won: true, duration: 300, stats: { fga: 6, fgm: 3, threes: 0, assists: 4, steals: 2, blocks: 2, overdrives: 2 } };
  it('shows the letter, its name and exactly the top 2 reasons, and says it pays nothing', () => {
    const live = { perfPasses: 8, perfMateFga: 12 };
    const g = focusForCard('hoops3v3', run, live)!;
    const m = html(h(FocusGradeCard, { mode: 'hoops3v3', run, live }));
    expect(m).toContain(`data-focus-grade="${g.letter}"`);
    expect(m).toContain('data-focus-kind="teammate"');
    expect(m).toContain('Teammate grade');
    expect([...m.matchAll(/data-focus-reason="(\w+)"/g)].map((x) => x[1])).toEqual(g.reasons.map((r) => r.id));
    expect(g.reasons.length).toBe(2);
    for (const r of g.reasons) expect(m).toContain(r.text);
    expect(m).toContain('For you only. It pays nothing.');
  });
  it('a held-back part shows its next-time line; a mode with no focus grade draws nothing', () => {
    const cold = { score: 2, opponentScore: 21, won: false, duration: 300, stats: { fga: 12, fgm: 1, threes: 0, assists: 0, steals: 0, blocks: 0, overdrives: 0 } };
    const m = html(h(FocusGradeCard, { mode: 'hoops3v3', run: cold, live: { perfPasses: 0, perfMateFga: 2 } }));
    expect(m).toContain('data-focus-helped="0"');
    expect(m).toContain('Next time, pass to the open teammate when the defence collapses.');
    expect(html(h(FocusGradeCard, { mode: 'soccer', run, live: null }))).toBe('');
    expect(html(h(FocusGradeCard, { mode: 'hoops1v1', run: { score: 0, won: false, duration: 0 }, live: null }))).toBe('');
  });
});

describe('#51 the player card', () => {
  it('draws the build, the look this device holds and the results, and nothing personal', () => {
    const card = buildPlayerCard({
      build: { position: 'guard', heightIn: 73, ratings: { speed: 80, handle: 88, shooting: 70, finishing: 60, defense: 55 } },
      look: { face: { skinTone: '#C68642', hairColor: '#0B0B0B', hairStyle: 'Waves' }, equipped: { tops: 'top_lab', shoes: 'shoes_flight' }, jersey: { number: 7, name: 'MARISOL' } },
      bests: { hoops1v1: 11 }, grades: { hoops3v3: { letter: 'A-' } },
    });
    const m = html(h(PlayerCardView, { card }));
    expect(m).toContain('data-card-build');
    expect(m).toContain('Guard · Handle build');
    expect(m).toContain('data-card-worn="tops"'); expect(m).toContain('Lab Compression Tee'); expect(m).toContain('Flight Trainers');
    expect(m).toContain('#7'); expect(m).toContain('Waves');
    expect(m).toContain('background:#C68642');
    expect(m).toContain('1v1: best score 11'); expect(m).toContain('3v3: last grade A-');
    expect(m).not.toContain('MARISOL');
  });
  it('an empty card says how to fill it', () => {
    const m = html(h(PlayerCardView, { card: buildPlayerCard({}) }));
    expect(m).toContain('Make your build to fill this card.');
    expect(m).toContain('Play a game to add your best results.');
  });
});

describe('#61 the year of training', () => {
  const TODAY = '2026-12-22';
  let state = emptyYearState();
  for (const [day, min] of [['2026-12-22', 50], ['2026-12-01', 1], ['2026-11-30', 120], ['2026-06-16', 40], ['2026-01-05', 75]] as const) state = addMinutes(state, day, min);
  state = setTarget(state, { date: '2027-01-21', kind: 'tryout' }, TODAY);
  const m = html(h(ConsistencyView, { state, today: TODAY, trainedDays: ['2026-10-10'] }));

  it('one square per day, each carrying that day\'s shade', () => {
    const squares = [...m.matchAll(/data-day="(\d{4}-\d{2}-\d{2})" data-level="(\d)"/g)].map((x) => [x[1], Number(x[2])] as const);
    const grid = yearGrid(logsOf(state), TODAY, ['2026-10-10']);
    expect(squares.length).toBe(365);
    expect(squares).toEqual(grid.days.map((d) => [d.day, d.level]));
    const at = (day: string) => squares.find(([d]) => d === day)![1];
    expect([at('2026-12-22'), at('2026-12-01'), at('2026-11-30'), at('2026-06-16'), at('2026-01-05'), at('2026-10-10'), at('2026-08-08')]).toEqual([3, 1, 4, 3, 4, 1, 0]);
    expect(m).toContain('title="2026-11-30: 120 minutes"'); expect(m).toContain('title="2026-10-10: trained"');
    expect(m).toContain('6 training days in the last year');
    expect(SHADE_COLORS.length).toBe(SHADE_LEVELS + 1);
    expect(new Set(SHADE_COLORS).size).toBe(SHADE_COLORS.length);
  });
  it('twelve month bars carrying the logged hours', () => {
    const bars = [...m.matchAll(/data-month="(\d{4}-\d{2})" data-hours="([\d.]+)"/g)].map((x) => [x[1], Number(x[2])] as const);
    expect(bars).toEqual(monthlyHours(logsOf(state), TODAY).map((b) => [b.month, b.hours]));
    expect(bars.length).toBe(12);
    expect(Object.fromEntries(bars)['2026-11']).toBe(2); expect(Object.fromEntries(bars)['2026-12']).toBe(0.9); expect(Object.fromEntries(bars)['2026-01']).toBe(1.3);
  });
  it('the countdown and its blocks', () => {
    expect(m).toContain('data-days-left="30"');
    expect(m).toContain('30 days to your tryout');
    expect([...m.matchAll(/data-block="(\w+)" data-current="(\d)"/g)].map((x) => [x[1], x[2]])).toEqual([['build', '1'], ['sharpen', '0'], ['rest', '0']]);
    const none = html(h(ConsistencyView, { state: setTarget(state, null, TODAY), today: TODAY, trainedDays: [] }));
    expect(none).not.toContain('data-year-target');
  });
  it('built for a 390 px screen: the two half-year rows are 27 columns of 12 px (324 px), no fixed width wider than the phone', () => {
    const rows = m.split('role="presentation"').slice(1).map((r) => (r.split('</div></div>')[0].match(/class="grid gap-\[2px\]"/g) ?? []).length);
    expect(rows.length).toBe(2);
    for (const cols of rows) { expect(cols).toBeLessThanOrEqual(27); expect(cols * 12).toBeLessThanOrEqual(390 - 32 - 32); }
    expect(m).not.toMatch(/w-\[(3[6-9]\d|[4-9]\d\d|\d{4,})px\]|min-w-\[\d{3,}px\]/);
  });
});

describe('at 0 the mounted pieces draw nothing', () => {
  it('the closet list, the player card, the year panel and the challenges card are empty markup', () => {
    setFeelUser(true); setFeelSession(null); for (const id of ['unlockWords', 'playerCard', 'yearGrid', 'challenges']) setFeelOverride(`progress.${id}`, 0);
    expect(html(h(UnlockList))).toBe('');
    expect(html(h(PlayerCard, { adult: true }))).toBe('');
    expect(html(h(ConsistencyPanel, { trainedDays: ['2026-12-22'] }))).toBe('');
    // the challenges card reads the device after mount, so a server render (and a first paint) is empty too
    expect(html(h(ChallengesCard, { mode: 'hoops1v1', run: { score: 11, stats: { fgm: 5 } }, live: null, recap: { sessionId: 's1' }, store: null }))).toBe('');
    resetFeelForTests();
  });
});
