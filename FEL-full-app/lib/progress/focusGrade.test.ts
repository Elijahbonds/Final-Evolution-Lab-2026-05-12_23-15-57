// quality pass 5, item #48: the Teammate grade and the Form grade. The letter at each band edge, fixed run logs with their expected
// letters and top 2 reasons, and that the grade is feedback only: the run's stats and its payout are the same with it on or off.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GRADE_CUTS, GRADE_LETTERS } from '@/lib/performance-grade/scale';
import { gradeRun } from '@/lib/performance-grade';
import type { ComponentScore, StatBag } from '@/lib/performance-grade/types';
import { sessionPayout } from '@/lib/session-payout';
import { FOCUS_PARTS, FOCUS_REASONS, focusFromParts, focusGrade } from './focusGrade';
import { PROGRESS_FOCUS_GRADE, focusGradeOn } from './switches';

const one = (value: number): ComponentScore[] => [{ id: 'p', label: 'Part', weight: 1, value, saw: 'seen', tip: 'Next time, try.' }];
const freeze = <T extends object>(o: T): T => Object.freeze(o);

describe('the letter at each band edge', () => {
  it('a score on a cut line earns that letter; one tenth under it earns the next one down', () => {
    for (let i = 0; i < GRADE_CUTS.length - 1; i++) {
      const [letter, cut] = GRADE_CUTS[i];
      const below = GRADE_CUTS[i + 1][0];
      expect(focusFromParts('x', 'form', one(cut / 100))!.letter, `${cut}`).toBe(letter);
      expect(focusFromParts('x', 'form', one(cut / 100))!.score, `${cut}`).toBe(cut);
      expect(focusFromParts('x', 'form', one((cut - 0.1) / 100))!.letter, `${cut} - 0.1`).toBe(below);
    }
    expect(focusFromParts('x', 'form', one(1))!.letter).toBe('A+');
    expect(focusFromParts('x', 'form', one(0))!.letter).toBe('F');
    expect(focusFromParts('x', 'form', one(0.449))!.letter).toBe('F');   // under D's line
  });
  it('the score is rounded to one decimal before the letter is read, as the Performance Grade does', () => {
    expect(focusFromParts('x', 'form', one(0.9494))!.letter).toBe('A');
    expect(focusFromParts('x', 'form', one(0.9496))!.letter).toBe('A+');
  });
  it('the same scale as the Performance Grade: A+ to F, eleven letters', () => {
    expect(GRADE_LETTERS[0]).toBe('A+'); expect(GRADE_LETTERS[GRADE_LETTERS.length - 1]).toBe('F');
    for (const [, cut] of GRADE_CUTS) expect(GRADE_LETTERS).toContain(focusFromParts('x', 'teammate', one(cut / 100))!.letter);
  });
  it('nothing to read is no grade', () => {
    expect(focusFromParts('x', 'form', [])).toBeNull();
    expect(focusFromParts('x', 'form', [{ id: 'p', label: 'P', weight: 1, value: null, saw: '', tip: '' }])).toBeNull();
  });
});

describe('fixed run logs', () => {
  const team = freeze({ fga: 6, fgm: 3, threes: 0, assists: 4, steals: 2, blocks: 2, overdrives: 2, perfPasses: 8, perfMateFga: 12 });
  const selfish = freeze({ fga: 20, fgm: 12, threes: 0, assists: 0, steals: 0, blocks: 0, overdrives: 0, perfPasses: 0, perfMateFga: 1 });

  it('3v3, a sharing game: Teammate grade A+, and the two reasons are the passing and the help defence', () => {
    const g = focusGrade('hoops3v3', team, { score: 21, opponentScore: 10, won: true, duration: 300 })!;
    expect([g.kind, g.title, g.letter, g.score]).toEqual(['teammate', 'Teammate grade', 'A+', 100]);
    expect(g.reasons.map((r) => [r.id, r.helped])).toEqual([['teammate', true], ['defence', true]]);
    expect(g.reasons[0].text).toBe('Helped: Teammate, 4 assists, 8 passes');
    expect(g.reasons[1].text).toBe('Helped: Help defence, 4 stops, they scored 10');
    expect(g.reasons.every((r) => r.tip === null)).toBe(true);
  });
  it('3v3, a hot hand that never passes: Teammate grade F (own shooting does not lift it), though the whole-run grade is higher', () => {
    const run = { score: 21, opponentScore: 20, won: true, duration: 300 };
    const g = focusGrade('hoops3v3', selfish, run)!;
    // teammate 0 (no assists, no passes), help defence 0.5 x ramp(1 - 20/21, 0, 0.5) = 0.0476, overdrive 0: 20 x 0.0476 / 60 = 1.6
    expect([g.letter, g.score]).toEqual(['F', 1.6]);
    expect(g.reasons.map((r) => r.id)).toEqual(['teammate', 'defence']);
    expect(g.reasons[0].text).toBe('To work on: Teammate, 0 assists, 0 passes');
    expect(g.reasons[0].tip).toBe('Next time, pass to the open teammate when the defence collapses.');
    expect(gradeRun('hoops3v3', selfish, run)!.score).toBeGreaterThan(g.score + 20);
  });
  it('1v1: the Form grade leaves the scoreboard out, so the same play reads the same whatever the player scored', () => {
    const s = freeze({ fga: 10, fgm: 5, threes: 1, steals: 2, blocks: 1, ankles: 1, foeScore: 8, perfTimed: 10, perfGreens: 6 });
    const lost = focusGrade('hoops1v1', s, { score: 5, opponentScore: 8, won: false, duration: 240 })!;
    const led = focusGrade('hoops1v1', s, { score: 10, opponentScore: 8, won: false, duration: 240 })!;
    expect(lost.kind).toBe('form'); expect(lost.title).toBe('Form grade');
    expect([led.letter, led.score]).toEqual([lost.letter, lost.score]);
    expect(lost.reasons.some((r) => r.id === 'scoreboard')).toBe(false);
    // while the whole-run Performance Grade does move with the scoreboard
    expect(gradeRun('hoops1v1', s, { score: 10, opponentScore: 8, won: false, duration: 240 })!.score)
      .toBeGreaterThan(gradeRun('hoops1v1', s, { score: 5, opponentScore: 8, won: false, duration: 240 })!.score);
  });
  it('3-point contest: 18 points and a run of 7 is A+ even behind the top rival; 15 and 5 is C+; 12 and 2 is F', () => {
    const run = (score: number) => ({ score, won: false, duration: 120 });
    expect(focusGrade('threePoint', { points: 18, bestStreak: 7, rivalScore: 25 }, run(18))).toMatchObject({ kind: 'form', letter: 'A+', score: 100 });
    // rack (15/30 - 0.25) / 0.35 = 0.7143, streak (5 - 2) / 5 = 0.6: (45 x 0.7143 + 25 x 0.6) / 70 = 67.3
    expect(focusGrade('threePoint', { points: 15, bestStreak: 5, rivalScore: 25 }, run(15))).toMatchObject({ letter: 'C+', score: 67.3 });
    // rack (12/30 - 0.25) / 0.35 = 0.4286, streak 0: 45 x 0.4286 / 70 = 27.6
    const low = focusGrade('threePoint', { points: 12, bestStreak: 2, rivalScore: 25 }, run(12))!;
    expect([low.letter, low.score]).toEqual(['F', 27.6]);
    expect(low.reasons.map((r) => [r.id, r.helped])).toEqual([['streak', false], ['rack', false]]);
    expect(low.reasons.some((r) => r.id === 'versus')).toBe(false);
  });
  it('dunk contest: 3 of 4 landed with a chain of 3 is B-', () => {
    // finishing (0.75 - 0.35) / 0.5 = 0.8, consistency (3 - 1) / 3 = 0.667: (40 x 0.8 + 25 x 0.667) / 65 = 74.9
    const g = focusGrade('dunkContest', { makes: 3, misses: 1, bestChain: 3, rivalTotal: 90 }, { score: 60, won: false, duration: 90 })!;
    expect([g.kind, g.letter, g.score]).toEqual(['form', 'B-', 74.9]);
    expect(g.reasons.map((r) => r.id)).toEqual(['dunkMake', 'dunkChain']);
  });
  it('exactly the plan modes are graded, at most 2 reasons each, and a run with too little to read has no grade', () => {
    expect(Object.keys(FOCUS_PARTS).sort()).toEqual(['dunkContest', 'hoops1v1', 'hoops3v3', 'threePoint']);
    expect(FOCUS_PARTS.hoops3v3.kind).toBe('teammate');
    for (const m of ['hoops1v1', 'threePoint', 'dunkContest']) expect(FOCUS_PARTS[m].kind).toBe('form');
    expect(FOCUS_REASONS).toBe(2);
    expect(focusGrade('soccer', { fga: 3 }, { score: 3, won: true, duration: 100 })).toBeNull();
    expect(focusGrade('hoops1v1', {}, { score: 0, won: false, duration: 100 })).toBeNull();
    expect(focusGrade('hoops1v1', undefined, { score: 0, won: false, duration: 0 })).toBeNull();
  });
});

describe('feedback only: the grade pays nothing and changes nothing', () => {
  it('reads the stats without changing them (a frozen run grades, and is the same object after)', () => {
    const s: StatBag = freeze({ fga: 6, fgm: 3, assists: 4, steals: 2, blocks: 2, overdrives: 2, perfPasses: 8, perfMateFga: 12 });
    const before = JSON.stringify(s);
    expect(focusGrade('hoops3v3', s, freeze({ score: 21, opponentScore: 10, won: true, duration: 300 }))).not.toBeNull();
    expect(JSON.stringify(s)).toBe(before);
  });
  it('the payout of a run is identical with the grade computed or not, and the switch is read by no payout', () => {
    const run = { score: 21, won: true, endless: false, durationSec: 300 };
    const off = sessionPayout(run);
    focusGrade('hoops3v3', { fga: 6, fgm: 3, assists: 4 }, { score: 21, opponentScore: 10, won: true, duration: 300 });
    expect(sessionPayout(run)).toEqual(off);
    for (const f of ['lib/session-payout.ts', 'app/api/sessions/route.ts', 'lib/arena-score-integrity.ts', 'lib/goals/daily-goals.ts', 'lib/season/season-service.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/progress\/(focusGrade|switches|challenges)|focusGrade|FocusGrade/);
    }
  });
  it('the grade module and its card post nothing and store nothing', () => {
    for (const f of ['lib/progress/focusGrade.ts', 'components/progress/focus-grade-card.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/fetch\(|localStorage|sessionStorage|sendBeacon|XMLHttpRequest/);
    }
  });
  it('the game shell sends the same body either way: the card sits only in the side-card slot, behind its switch', () => {
    const shell = readFileSync('components/games/game-shell.tsx', 'utf8');
    expect(shell.match(/<FocusGradeCard /g)?.length).toBe(1);
    expect(shell).toContain('{focusGradeOn() && !keptEnd && !arenaRefused && <FocusGradeCard mode={mode} run={result} live={perfLiveAtEnd.current} />}');
    expect(shell).toContain('stats: res?.stats,');   // the run as the mode reported it
    const post = shell.slice(shell.indexOf("fetch('/api/sessions', init)"), shell.indexOf('.then((r) => (r && settled(r)'));
    expect(post.length).toBeGreaterThan(200);
    expect(post).not.toMatch(/focus|Focus|challenge|perfLive/);
  });
  it('ships on (owner, 2026-12-30: turn those switches on)', () => {
    expect(PROGRESS_FOCUS_GRADE).toBe(1);
    expect(focusGradeOn()).toBe(true);
  });
});
