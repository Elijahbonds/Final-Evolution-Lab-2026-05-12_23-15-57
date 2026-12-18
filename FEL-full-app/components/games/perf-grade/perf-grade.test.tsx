// lane/perf-grade: the grade's two pieces, rendered — the end card (letter, the parts that counted, one tip, last time) and the live
// chip's pure reads (the letter's tone, the run read from a tally, the letter now).
import { afterEach, describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PerfGradeCard, gradeForCard } from './grade-card';
import { letterTone, liveLetter, liveRun, CHIP_READ_MS, CHIP_MIN_SEC, CHIP_FROM_SHARE } from './grade-chip';
import { PERF_GRADE_STORE_KEY, type GradeStorage } from '@/lib/performance-grade/store';
import { perfLiveSource, resetPerfLiveForTests } from '@/lib/performance-grade/live';
import { botMatch } from '@/lib/performance-grade/bots';
import { TIPS } from '@/lib/performance-grade/specs';

const mem = (init: Record<string, string> = {}): GradeStorage => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/&amp;/g, '&').replace(/&#x27;/g, "'");

afterEach(() => resetPerfLiveForTests());

describe('the end card', () => {
  const good = botMatch('hoops1v1', 'good', 3)!;
  const run = { ...good.run, stats: good.stats };

  it('shows the letter, one tip and the two or three parts that counted most', () => {
    const g = gradeForCard('hoops1v1', run, null)!;
    const m = html(h(PerfGradeCard, { mode: 'hoops1v1', run, live: null, store: null }));
    expect(m).toContain(`data-perf-grade="${g.letter}"`);
    expect(m).toContain(`data-perf-mode="hoops1v1"`);
    expect(m).toContain(g.tips[0]);
    const parts = [...m.matchAll(/data-perf-part="(\w+)"/g)].map((x) => x[1]);
    expect(parts).toEqual(g.top.map((p) => p.id));
    expect(parts.length).toBeGreaterThanOrEqual(2); expect(parts.length).toBeLessThanOrEqual(3);
    expect(m).toContain('Performance grade');
    expect(m).not.toContain('data-perf-last');   // no grade kept yet on this device
  });

  it('says what the last grade on this device was', () => {
    const store = mem({ [PERF_GRADE_STORE_KEY]: JSON.stringify({ hoops1v1: { letter: 'C+', score: 66, at: 1 } }) });
    const m = html(h(PerfGradeCard, { mode: 'hoops1v1', run, live: null, store }));
    expect(m).toContain('data-perf-last="C+"');
    expect(m).toContain('Last time: C+');
  });

  it('reads the live tally the mode kept at the end (release timing) without letting it overwrite the reported stats', () => {
    const reported = Object.fromEntries(Object.entries(good.stats).filter(([k]) => k !== 'perfTimed' && k !== 'perfGreens'));
    const noTiming = { ...run, stats: reported };
    const without = gradeForCard('hoops1v1', noTiming, null)!;
    const withLive = gradeForCard('hoops1v1', noTiming, { perfTimed: 10, perfGreens: 9, fga: 999 })!;
    expect(without.components.find((p) => p.id === 'timing')).toBeUndefined();   // a part the run cannot read is left out
    expect(withLive.components.find((p) => p.id === 'timing')!.value).toBe(1);
    expect(withLive.components.find((p) => p.id === 'shooting')!.saw).toBe(without.components.find((p) => p.id === 'shooting')!.saw);
  });

  it('draws nothing for a run with nothing to grade', () => {
    expect(html(h(PerfGradeCard, { mode: 'hoops1v1', run: { score: 0, won: false, duration: 2, stats: { fga: 0 } }, live: null, store: null }))).toBe('');
    expect(html(h(PerfGradeCard, { mode: 'storyMode', run: { score: 10, won: true, duration: 200, stats: {} }, live: null, store: null }))).toBe('');
  });

  it('every tip it can show is a coach line from the tip list', () => {
    const tips = new Set<string>(Object.values(TIPS));
    for (const seed of [1, 2, 3, 4, 5]) for (const prof of ['good', 'passive'] as const) {
      const m = botMatch('hoops3v3', prof, seed)!;
      const g = gradeForCard('hoops3v3', { ...m.run, stats: m.stats }, null)!;
      for (const t of g.tips) expect(tips.has(t) || t.startsWith('Next time, '), t).toBe(true);
    }
  });
});

describe('the live chip', () => {
  it('reads A green, B the player colour, C plain, D and F warm (never the danger red)', () => {
    expect(letterTone('A+')).toBe('good'); expect(letterTone('B-')).toBe('you'); expect(letterTone('C')).toBe('text');
    expect(letterTone('D')).toBe('heat'); expect(letterTone('F')).toBe('heat');
  });
  it('reads the run from the tally: score, rival, clock', () => {
    expect(liveRun({ perfScore: 7, perfOpp: 4, perfSec: 95 })).toEqual({ score: 7, opponentScore: 4, won: true, duration: 95 });
    expect(liveRun({})).toEqual({ score: 0, opponentScore: 0, won: false, duration: 0 });
  });
  it('has a letter only once the mode has a tally with enough in it, and reads about once a second', () => {
    expect(liveLetter('hoops1v1')).toBeNull();
    const m = botMatch('hoops1v1', 'good', 5)!;
    const drop = perfLiveSource('hoops1v1', () => ({ ...m.stats, perfScore: m.run.score, perfOpp: m.run.opponentScore, perfSec: m.run.duration }));
    expect(liveLetter('hoops1v1')).toBe(gradeForCard('hoops1v1', { ...m.run, stats: m.stats }, null)!.letter);
    drop();
    expect(liveLetter('hoops1v1')).toBeNull();
    expect(CHIP_READ_MS).toBe(1000);
  });
  it('waits CHIP_MIN_SEC of play before it shows any letter', () => {
    const m = botMatch('hoops1v1', 'good', 5)!;
    let sec = CHIP_MIN_SEC - 1;
    perfLiveSource('hoops1v1', () => ({ ...m.stats, perfScore: m.run.score, perfOpp: m.run.opponentScore, perfSec: sec }));
    expect(liveLetter('hoops1v1')).toBeNull();
    sec = CHIP_MIN_SEC;
    expect(liveLetter('hoops1v1')).not.toBeNull();
  });
  it('where the mode tallies its target, waits until one side is half way there', () => {
    const m = botMatch('hoops1v1', 'good', 5)!;
    let score = 0;
    perfLiveSource('hoops1v1', () => ({ ...m.stats, perfScore: score, perfOpp: 2, perfTarget: 11, perfSec: 120 }));
    expect(liveLetter('hoops1v1')).toBeNull();
    score = Math.ceil(CHIP_FROM_SHARE * 11);
    expect(liveLetter('hoops1v1')).not.toBeNull();
  });
});
