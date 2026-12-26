// lane/perf-grade: the Performance Grade's core — the one scale, the pure grade, every mode's recipe, the seeded calibration, the words,
// the device store and the live tally.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { GRADE_LETTERS, GRADE_CUTS, letterFor, letterRank, GOOD_LINE, PASSIVE_LINE } from './scale';
import { gradeFromComponents, ramp, weightedScore, TIP_BELOW, KEEP_GOING_TIP } from './grade';
import { MODE_SPECS, NOT_GRADED, TIPS } from './specs';
import { gradeRun, PERF_COPY } from './index';
import { botMatch, BOT_MODES, seeded } from './bots';
import { keepGrade, lastGrade, PERF_GRADE_STORE_KEY, type GradeStorage } from './store';
import { perfLiveSource, perfLiveSnapshot, withLiveTally, resetPerfLiveForTests } from './live';
import { PERF_GRADE_MODE_KNOBS, perfGradeOn } from './switches';
import { MODE_INFO } from '@/lib/game-data';
import type { ComponentScore } from './types';

const c = (id: string, weight: number, value: number | null, tip = `Next time, try ${id}.`): ComponentScore => ({ id, label: id, weight, value, saw: '', tip });

describe('the one scale', () => {
  it('runs A+ to F, best first, with falling cut lines', () => {
    expect(GRADE_LETTERS).toEqual(['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F']);
    expect(GRADE_CUTS.map(([l]) => l)).toEqual([...GRADE_LETTERS]);
    for (let i = 1; i < GRADE_CUTS.length; i++) expect(GRADE_CUTS[i][1]).toBeLessThan(GRADE_CUTS[i - 1][1]);
  });
  it('reads each cut line as its own letter and the point under it as the next', () => {
    for (let i = 0; i < GRADE_CUTS.length - 1; i++) {
      const [letter, cut] = GRADE_CUTS[i];
      expect(letterFor(cut)).toBe(letter);
      expect(letterFor(cut - 0.01)).toBe(GRADE_CUTS[i + 1][0]);
    }
    expect(letterFor(100)).toBe('A+'); expect(letterFor(0)).toBe('F'); expect(letterFor(Number.NaN)).toBe('F');
  });
  it('the calibration lines are B and the top of D', () => {
    expect(letterFor(GOOD_LINE)).toBe('B');
    expect(letterFor(PASSIVE_LINE - 0.01)).toBe('D');
    expect(letterRank('B')).toBeLessThan(letterRank('D'));
  });
});

describe('the pure grade', () => {
  it('ramp: 0 at lo, 1 at hi, clamped, downhill when lo > hi', () => {
    expect(ramp(5, 0, 10)).toBe(0.5); expect(ramp(-1, 0, 10)).toBe(0); expect(ramp(11, 0, 10)).toBe(1);
    expect(ramp(2, 4, 0)).toBe(0.5); expect(ramp(Number.NaN, 0, 1)).toBe(0); expect(ramp(3, 3, 3)).toBe(1);
  });
  it('weights the parts it can read and leaves out the ones it cannot', () => {
    expect(weightedScore([c('a', 3, 1), c('b', 1, 0)])).toBe(75);
    expect(weightedScore([c('a', 3, 1), c('b', 1, null)])).toBe(100);
    expect(weightedScore([c('a', 1, null)])).toBeNull();
    expect(weightedScore([c('a', 0, 1), c('b', 1, 0.5)])).toBe(50);
  });
  it('a grade: letter, the 2–3 parts that counted most, and the 1–2 tips that cost most', () => {
    const g = gradeFromComponents('x', 'solo', [c('a', 10, 0.2), c('b', 40, 0.9), c('c', 30, 0.5), c('d', 20, 1), c('e', 5, null)])!;
    expect(g.score).toBeCloseTo(100 * (10 * 0.2 + 40 * 0.9 + 30 * 0.5 + 20 * 1) / 100, 5);
    expect(g.letter).toBe(letterFor(g.score));
    expect(g.top.map((p) => p.id)).toEqual(['b', 'c', 'd']);
    expect(g.components.map((p) => p.id)).toEqual(['a', 'b', 'c', 'd']);
    // costs: c 30*0.5 = 15, a 10*0.8 = 8, b 40*0.1 = 4 (b is over TIP_BELOW, so never a tip)
    expect(g.tips).toEqual(['Next time, try c.', 'Next time, try a.']);
    expect(0.9).toBeGreaterThanOrEqual(TIP_BELOW);
  });
  it('a run strong everywhere still gets a "next time" line, never none', () => {
    const g = gradeFromComponents('x', 'solo', [c('a', 1, 1), c('b', 1, 0.95)])!;
    expect(g.letter).toBe('A+');
    expect(g.tips).toEqual([KEEP_GOING_TIP]);
  });
  it('two parts with the same tip give it once', () => {
    const g = gradeFromComponents('x', 'solo', [c('a', 1, 0, 'Next time, same.'), c('b', 1, 0, 'Next time, same.'), c('c', 1, 0.1)])!;
    expect(g.tips).toEqual(['Next time, same.', 'Next time, try c.']);
  });
  it('nothing to read is no grade', () => {
    expect(gradeFromComponents('x', 'solo', [c('a', 1, null)])).toBeNull();
  });
});

describe('every mode recipe', () => {
  it('is keyed by a real MODE_INFO session key, and every MODE_INFO row is graded or on the not-graded list', () => {
    for (const k of Object.keys(MODE_SPECS)) expect(MODE_INFO[k], k).toBeDefined();
    for (const k of Object.keys(MODE_INFO)) expect(k in MODE_SPECS || k in NOT_GRADED, k).toBe(true);
  });
  it('team modes carry a teammate part; 1v1 judges efficiency, decisions, defence, consistency and moves; fights read hits and guard', () => {
    const ids = (mode: string) => { const m = botMatch(mode, 'good', 1)!; return MODE_SPECS[mode].components(m.stats, m.run).map((p) => p.id); };
    expect(MODE_SPECS.hoops3v3.family).toBe('team');
    expect(ids('hoops3v3')).toContain('teammate');
    expect(ids('hoops1v1')).toEqual(['shooting', 'shotChoice', 'defence', 'timing', 'moves', 'scoreboard']);
    for (const m of ['karateVersus', 'mixedcombat', 'showdown', 'duel']) { expect(MODE_SPECS[m].family).toBe('combat'); expect(ids(m)).toEqual(expect.arrayContaining(['rounds', 'hits', 'guard'])); }
    for (const m of ['velocityKart', 'aeroAces']) expect(ids(m)).toEqual(expect.arrayContaining(['place']));
    for (const m of ['skateboarding', 'snowboarding', 'freerun']) expect(ids(m)).toEqual(expect.arrayContaining(['lines', 'tricks']));
  });
  it('parts are 0..1 (or null), weights positive, labels short, every tip from the tip list', () => {
    const tips = new Set<string>(Object.values(TIPS));
    for (const mode of BOT_MODES) for (const prof of ['good', 'passive'] as const) for (const seed of [1, 2, 3]) {
      const m = botMatch(mode, prof, seed)!;
      for (const p of MODE_SPECS[mode].components(m.stats, m.run)) {
        if (p.value !== null) { expect(p.value, `${mode} ${p.id}`).toBeGreaterThanOrEqual(0); expect(p.value, `${mode} ${p.id}`).toBeLessThanOrEqual(1); }
        expect(p.weight).toBeGreaterThan(0);
        expect(p.label.split(/\s+/).length, p.label).toBeLessThanOrEqual(8);
        expect(tips.has(p.tip), `${mode} ${p.id} tip`).toBe(true);
      }
    }
  });
  it('a run the mode did not report, or did not play, has no grade', () => {
    expect(gradeRun('hoops1v1', {}, { score: 0, won: false, duration: 60 })).toBeNull();
    expect(gradeRun('hoops1v1', { fga: 0, fgm: 0 }, { score: 0, opponentScore: 0, won: false, duration: 2 })).toBeNull();
    expect(gradeRun('nope', { fga: 3 }, { score: 4, won: true, duration: 60 })).toBeNull();
    expect(gradeRun('dance', { accuracy: 0, freeDance: 1 }, { score: 0, won: false, duration: 60 })).toBeNull();
    expect(gradeRun('carnival', { events: 4, eventsWon: 2, practice: 1 }, { score: 10, won: false, duration: 60 })).toBeNull();
  });
  it('grade-rig: the net sports read what NetSportMode posts (the tiebreak variant, the best streak, the racket end)', () => {
    // /play/tiebreak is NetSportMode's tiebreak: the points as the score and `theirs`, no myPts / aiPts (it had no grade at all)
    const won = gradeRun('tiebreak', { streak: 1, style: 10, theirs: 2, perfBestStreak: 4 }, { score: 7, opponentScore: 2, won: true, duration: 70 })!;
    expect(won.score).toBeGreaterThanOrEqual(GOOD_LINE);
    const lost = gradeRun('tiebreak', { streak: 0, style: 0, theirs: 7, perfBestStreak: 0 }, { score: 0, opponentScore: 7, won: false, duration: 60 })!;
    expect(lost.score).toBeLessThan(PASSIVE_LINE);
    // `streak` is the run standing at the end; the best run comes from the live tally and wins when both are there
    const best = gradeRun('tennis', { streak: 0, theirs: 3, perfBestStreak: 3 }, { score: 6, opponentScore: 3, won: true, duration: 200 })!;
    expect(best.components.find((p) => p.id === 'streak')!.value).toBe(1);
    expect(gradeRun('tennis', { streak: 0, theirs: 3 }, { score: 6, opponentScore: 3, won: true, duration: 200 })!.components.find((p) => p.id === 'streak')!.saw).toBe('0 points in a row at the end');
    // the racket end posts `rackets` and the player's games only: the part reads the result, not "2 to 0"
    const racketLoss = gradeRun('tennis', { rackets: 0, wallRuns: 0, smashes: 0, meteors: 0, liveSaves: 0, glassBounces: 0 }, { score: 2, opponentScore: 0, won: false, duration: 120 })!;
    expect(racketLoss.components.find((p) => p.id === 'points')!.value).toBe(0);
    expect(racketLoss.score).toBeLessThan(PASSIVE_LINE);
  });
  // grade-b (2026-12-22): the recipe mis-reads grade-rig's played runs found, each read as the mode really posts it
  it('grade-b: football reads the session yards (`yardsTotal`), not the last play, on a 43-yard field', () => {
    const run = { score: 1500, won: true, duration: 200 };
    const yardsOf = (s: Record<string, number>) => gradeRun('football', s, run)!.components.find((p) => p.id === 'yards')!;
    // the rig's good run: the last play 9 yards, 150 over five drives (a touchdown is 43)
    expect(yardsOf({ yards: 9, yardsTotal: 150, drives: 5, evades: 4, trucks: 1, medal: 2 }).value).toBeCloseTo(25 / 35, 5);   // 30 a drive on the 5 → 40 ramp (it read 0 on `yards`)
    expect(yardsOf({ yards: 9, yardsTotal: 150, drives: 5, evades: 4, trucks: 1, medal: 2 }).saw).toBe('150 yards');
    // a touchdown on every drive fills the part (the old 10 → 60 ramp topped out at 0.66 there)
    expect(yardsOf({ yards: 43, yardsTotal: 215, drives: 5, evades: 0, trucks: 0 }).value).toBe(1);
    // a run from before the stat still grades on `yards`
    expect(yardsOf({ yards: 9, drives: 5, evades: 0, trucks: 0 }).saw).toBe('9 yards');
    expect(gradeRun('football', { yards: 2, yardsTotal: 6, drives: 5, evades: 0, trucks: 0, medal: 0 }, { score: 60, won: false, duration: 200 })!.score).toBeLessThan(PASSIVE_LINE);
  });
  it('grade-b: free run reads the tricks LANDED (`tricksLanded`), never the banked points in `tricks`', () => {
    const run = { score: 5000, won: true, duration: 80 };
    const base = { timeSec: 60, bestCombo: 2, bails: 0, highLine: 0, place: 2, field: 4 };
    const tricksOf = (s: Record<string, number>) => gradeRun('freerun', { ...base, ...s }, run)!.components.find((p) => p.id === 'tricks')!;
    // 9218 points from one trick is one trick, not a full part
    expect(tricksOf({ tricks: 9218, tricksLanded: 1 }).value).toBeLessThan(0.3);
    expect(tricksOf({ tricks: 9218, tricksLanded: 1 }).saw).toBe('1 trick, best chain 2');
    expect(tricksOf({ tricks: 3000, tricksLanded: 8 }).value).toBeGreaterThan(tricksOf({ tricks: 3000, tricksLanded: 2 }).value!);
    // without the count, the points are not read as one: the best chain alone
    expect(tricksOf({ tricks: 9218 }).value).toBeCloseTo(0.25, 5);
  });
  it('grade-b: a kart that never left the grid has no racing line', () => {
    const run = { score: 0, won: false, duration: 150 };
    const lineOf = (s: Record<string, number>) => gradeRun('velocityKart', { place: 4, field: 4, seconds: 150, bestDrift: 0, medal: 0, ...s }, run)!.components.find((p) => p.id === 'offRoad')!;
    expect(lineOf({ gates: 0, offRoad: 0 }).value).toBe(0);
    expect(lineOf({ gates: 0, offRoad: 0 }).saw).toBe('never left the grid');
    expect(lineOf({ gates: 20, offRoad: 0 }).value).toBe(1);
    expect(lineOf({ offRoad: 0 }).value).toBe(1);   // a run from before `gates` was posted reads as it did
    expect(gradeRun('velocityKart', { place: 4, field: 4, seconds: 150, gates: 0, offRoad: 0, bestDrift: 0, medal: 0 }, run)!.score).toBeLessThan(PASSIVE_LINE);
  });
  it('grade-b: Brain Brawl reads a night against the CPU on the solo rules, a score a night can reach, and no streak from `best`', () => {
    // the rig's two CPU nights (players 1, cpu 1): 5 claims to 0 with 847 points, and a struck-out night of 1 claim
    const good = gradeRun('brainBrawl', { players: 1, p2score: 289, claims: 5, p2claims: 0, rounds: 7, best: 847, cpu: 1, strikes: 2 }, { score: 847, won: true, duration: 210 })!;
    expect(good.score).toBeGreaterThanOrEqual(GOOD_LINE);
    expect(good.components.find((p) => p.id === 'claims')!.saw).toBe('5 to 0');
    expect(good.components.find((p) => p.id === 'quiz')!.value).toBeCloseTo(847 / 900, 5);   // read against 2000 it was 0.42
    const poor = gradeRun('brainBrawl', { players: 1, p2score: 300, claims: 1, p2claims: 1, rounds: 4, best: 847, cpu: 1, strikes: 3 }, { score: 120, won: false, duration: 120 })!;
    expect(poor.score).toBeLessThan(PASSIVE_LINE);
    // a night with nobody else on stage says "claims"
    expect(gradeRun('brainBrawl', { players: 1, p2score: 0, claims: 2, p2claims: 0, rounds: 5, best: 0, cpu: 0, strikes: 3 }, { score: 300, won: false, duration: 150 })!.components.find((p) => p.id === 'claims')!.saw).toBe('2 claims');
    // a duel: `best` is the device's best solo score, never a streak, so the duel leaves Steady answers out
    const duel = gradeRun('brainBrawl', { players: 2, p2score: 400, claims: 3, p2claims: 2, rounds: 6, best: 900, cpu: 0, strikes: 0 }, { score: 600, opponentScore: 400, won: true, duration: 200 })!;
    expect(duel.components.map((p) => p.id)).not.toContain('quizStreak');
    // the card's label fits the phone
    expect(good.components.find((p) => p.id === 'claims')!.label).toBe('Categories');
  });
  it('grade-c: a loose ball hit again is the same kick, not another miss', () => {
    // five kicks, five goals: three of them parried first and put in on the second hit (8 strikes)
    const run = (stats: Record<string, number>) => gradeRun('soccer', { goals: 5, themGoals: 2, breakaway: 1, rainbows: 3, ...stats }, { score: 150, opponentScore: 2, won: true, duration: 60 })!.components.find((c) => c.id === 'finishing')!;
    expect(run({ shots: 8, overdrives: 3 }).value).toBe(1);
    expect(run({ shots: 8, overdrives: 3 }).value).toBe(run({ shots: 5, overdrives: 0 }).value);
    // a kick simply missed still counts as a kick
    expect(run({ shots: 9, overdrives: 0 }).value).toBeLessThan(1);
  });
  it('grade-c: football beats one man a drive when every drive scores, and that is full Evasion; none beaten is none', () => {
    const run = { score: 780, won: true, duration: 60 };
    const ev = (evades: number) => gradeRun('football', { yards: 43, yardsTotal: 215, evades, trucks: 1, coinsCollected: 0, drives: 5, medal: 2 }, run)!.components.find((c) => c.id === 'evasion')!;
    expect(ev(5).value).toBe(1);   // was 0.33
    expect(ev(2).value).toBeCloseTo(0.4, 5);
    expect(ev(0).value).toBe(0);
  });
  it('grade-c: a longer music set does not read the same playing lower', () => {
    const run = { score: 100000, won: true, duration: 60 };
    const steady = (notes: number, maxCombo: number) => gradeRun('music', { bars: notes / 14, notes, hits: Math.round(notes * 0.94), perfects: Math.round(notes * 0.94), goods: 0, misses: Math.round(notes * 0.06), accuracy: 0.94, maxCombo }, run)!;
    const part = (g: ReturnType<typeof steady>) => g.components.find((c) => c.id === 'danceCombo')!.value!;
    expect(part(steady(338, 46))).toBeCloseTo(part(steady(100, 46)), 5);   // was 0.07 against 0.72
    expect(part(steady(338, 60))).toBe(1);
    expect(part(steady(40, 12))).toBeCloseTo((12 / 40 - 0.1) / 0.5, 5);   // a short set reads as it did
    expect(part(steady(338, 8))).toBe(0);                                 // a player who never strings notes together still reads 0
  });
  it('grade-c: the music room and the plaza give their own tips', () => {
    const music = gradeRun('music', { accuracy: 0.4, perfects: 20, goods: 20, misses: 40, maxCombo: 5, notes: 80, bars: 12 }, { score: 900, won: false, duration: 40 })!;
    expect([TIPS.setBeat, TIPS.setCombo, TIPS.setClean]).toEqual(expect.arrayContaining(music.components.map((c) => c.tip)));
    const skate = gradeRun('skateboarding', { goalsHit: 1, goals: 9, tricksLanded: 20, bestCombo: 8, coinsCollected: 12 }, { score: 4000, won: true, duration: 90 })!;
    expect(skate.components.find((c) => c.id === 'lines')!.tip).toBe(TIPS.plazaGoals);
    expect(skate.components.find((c) => c.id === 'coins')!.tip).toBe(TIPS.plazaCoins);
  });
  it('grade-b: a classic shootout reads its feints for Style, never the breakaway counters it cannot earn', () => {
    const run = { score: 120, opponentScore: 20, won: true, duration: 90 };
    const zero = { shots: 0, wallRuns: 0, banks: 0, rainbows: 0, curlers: 0, overdrives: 0, parries: 0 };
    const styleOf = (s: Record<string, number>) => gradeRun('soccer', { goals: 4, themGoals: 1, sdRounds: 0, stylePts: 32, ...zero, ...s }, run)!.components.find((p) => p.id === 'style')!;
    expect(styleOf({ breakaway: 0, feints: 4 }).value).toBe(1);
    expect(styleOf({ breakaway: 0, feints: 4 }).saw).toBe('4 feints');
    expect(styleOf({ breakaway: 0, feints: 4 }).tip).toBe(TIPS.feint);
    expect(styleOf({ breakaway: 0, feints: 0 }).value).toBe(0);
    expect(styleOf({ breakaway: 1, feints: 0, banks: 2, curlers: 1 }).value).toBe(1);   // the breakaway reads its own counters
    expect(styleOf({ breakaway: 1, feints: 0 }).saw).toBe('0 style shots');
    expect(styleOf({}).value).toBe(0);   // a run from before `breakaway` was posted reads as it did
  });
  it('mutation check: more makes on the same shots is a better 1v1 grade; more assists is a better 3v3 teammate part', () => {
    const run = { score: 11, opponentScore: 6, won: true, duration: 200 };
    const lo = gradeRun('hoops1v1', { foeScore: 6, fgm: 4, fga: 12, threes: 0, steals: 1, blocks: 0, ankles: 0, perfTimed: 12, perfGreens: 4 }, run)!;
    const hi = gradeRun('hoops1v1', { foeScore: 6, fgm: 8, fga: 12, threes: 0, steals: 1, blocks: 0, ankles: 0, perfTimed: 12, perfGreens: 4 }, run)!;
    expect(hi.score).toBeGreaterThan(lo.score);
    const team = (assists: number) => gradeRun('hoops3v3', { assists, fgm: 4, fga: 9, threes: 0, steals: 1, blocks: 0, overdrives: 0, perfPasses: 6, perfMateFga: 10 }, { score: 21, opponentScore: 15, won: true, duration: 240 })!.components.find((p) => p.id === 'teammate')!.value!;
    expect(team(4)).toBeGreaterThan(team(0));
    // taking every shot costs the teammate part
    const share = (mateFga: number) => gradeRun('hoops3v3', { assists: 1, fgm: 6, fga: 18, threes: 0, steals: 0, blocks: 0, overdrives: 0, perfPasses: 2, perfMateFga: mateFga }, { score: 21, opponentScore: 15, won: true, duration: 240 })!.components.find((p) => p.id === 'teammate')!.value!;
    expect(share(18)).toBeGreaterThan(share(1));
  });
  it('a part the run never reported is left out (the 1v1 without its timing tally still grades)', () => {
    const g = gradeRun('hoops1v1', { foeScore: 6, fgm: 7, fga: 12, threes: 1, steals: 2, blocks: 1, ankles: 1 }, { score: 15, opponentScore: 6, won: true, duration: 200 })!;
    expect(g.components.map((p) => p.id)).not.toContain('timing');
  });
});

describe('the seeded bot matches (calibration: TUNED, flagged)', () => {
  const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
  it('there is a bot match for every graded mode', () => {
    expect([...BOT_MODES].sort()).toEqual(Object.keys(MODE_SPECS).sort());
  });
  it('a seed replays the same match', () => {
    expect(botMatch('hoops1v1', 'good', 7)).toEqual(botMatch('hoops1v1', 'good', 7));
    const a = seeded(3), b = seeded(3); expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  for (const mode of Object.keys(MODE_SPECS)) {
    it(`${mode}: a good bot grades B or better and a passive one D or worse, on every seed`, () => {
      for (const seed of SEEDS) {
        const good = botMatch(mode, 'good', seed)!, idle = botMatch(mode, 'passive', seed)!;
        const g = gradeRun(mode, good.stats, good.run), p = gradeRun(mode, idle.stats, idle.run);
        expect(g, `${mode} good s${seed}`).not.toBeNull();
        expect(p, `${mode} passive s${seed}`).not.toBeNull();
        expect(g!.score, `${mode} good s${seed} ${g!.letter} ${JSON.stringify(good.stats)}`).toBeGreaterThanOrEqual(GOOD_LINE);
        expect(p!.score, `${mode} passive s${seed} ${p!.letter} ${JSON.stringify(idle.stats)}`).toBeLessThan(PASSIVE_LINE);
        expect(letterRank(g!.letter)).toBeLessThanOrEqual(letterRank('B'));
        expect(letterRank(p!.letter)).toBeGreaterThanOrEqual(letterRank('D'));
      }
    });
  }
});

describe('the words (CUE-STYLE, the language guard, the teen copy)', () => {
  // CUE-STYLE §2/§5 and scripts/lang-guard-tests.ts BANNED, plus "failed" verdicts and lib/arena-teen-copy.ts's banned money words
  const SHAME = /\b(weak|weaker|weakest|weakness|lazy|obese|fat|skinny|bad|wrong|sloppy|terrible|awful|pathetic|failed|fail|failure|stupid|useless)\b/i;
  const TEEN = /\b(stake|staked|pot|wager|forfeit|odds|LC|double or nothing)\b/i;
  const NAMES = /\bCounter[ -]Strike\b|\bThe Octagon\b|\bIron Paradise\b|\bMuscle Beach Gym\b|\bStorm Duel\b|\bRival Sensei\b|\b2K\b|\bNBA\b/i;
  const words = (): string[] => {
    const out: string[] = [...Object.values(TIPS), KEEP_GOING_TIP, PERF_COPY.title, PERF_COPY.chip, PERF_COPY.behind, PERF_COPY.lastTime('B'), PERF_COPY.noPay];
    for (const mode of BOT_MODES) for (const prof of ['good', 'passive'] as const) {
      const m = botMatch(mode, prof, 5)!;
      for (const p of MODE_SPECS[mode].components(m.stats, m.run)) out.push(p.label, p.saw);
    }
    return out.filter(Boolean);
  };
  it('no shaming, body or verdict words; no teen-banned money words; no other game names; "rival", never "AI"', () => {
    for (const w of words()) {
      expect(w, w).not.toMatch(SHAME);
      expect(w, w).not.toMatch(TEEN);
      expect(w, w).not.toMatch(NAMES);
      expect(w, w).not.toMatch(/\bAI\b/);
    }
  });
  it('every tip is a "next time" prompt of 14 words at most', () => {
    for (const t of [...Object.values(TIPS), KEEP_GOING_TIP]) {
      expect(t, t).toMatch(/^Next time, /);
      expect(t.split(/\s+/).length, t).toBeLessThanOrEqual(14);
    }
  });
  it('the source of the core has no shaming word in any string (the language guard scans lib/)', () => {
    for (const f of ['specs.ts', 'grade.ts', 'index.ts', 'scale.ts']) {
      const src = readFileSync(`lib/performance-grade/${f}`, 'utf8');
      for (const m of src.matchAll(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\\n]|\\.)*`/g)) if (/\s/.test(m[0])) expect(m[0], `${f}: ${m[0]}`).not.toMatch(/\b(weak|weaker|weakest|weakness|lazy|obese|fat|skinny)\b/i);
    }
  });
});

describe('the last grade, on this device only', () => {
  const mem = (): GradeStorage & { data: Map<string, string> } => { const data = new Map<string, string>(); return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } }; };
  it('keeps one grade per mode and returns the one it replaced', () => {
    const st = mem();
    expect(lastGrade('hoops1v1', st)).toBeNull();
    expect(keepGrade('hoops1v1', { letter: 'B', score: 77, at: 1 }, st)).toBeNull();
    expect(keepGrade('hoops3v3', { letter: 'C', score: 61, at: 2 }, st)).toBeNull();
    expect(keepGrade('hoops1v1', { letter: 'A-', score: 86, at: 3 }, st)).toEqual({ letter: 'B', score: 77, at: 1 });
    expect(lastGrade('hoops1v1', st)).toEqual({ letter: 'A-', score: 86, at: 3 });
    expect(lastGrade('hoops3v3', st)?.letter).toBe('C');
    expect([...st.data.keys()]).toEqual([PERF_GRADE_STORE_KEY]);
  });
  it('junk, a blocked store and no store never throw', () => {
    const st = mem(); st.data.set(PERF_GRADE_STORE_KEY, '{not json');
    expect(lastGrade('x', st)).toBeNull();
    st.data.set(PERF_GRADE_STORE_KEY, JSON.stringify({ x: { letter: 'Z', score: 1, at: 1 }, y: { letter: 'B', score: 75, at: 2 } }));
    expect(lastGrade('x', st)).toBeNull(); expect(lastGrade('y', st)?.letter).toBe('B');
    const blocked: GradeStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(lastGrade('x', blocked)).toBeNull();
    expect(keepGrade('x', { letter: 'B', score: 75, at: 1 }, blocked)).toBeNull();
    expect(keepGrade('x', { letter: 'B', score: 75, at: 1 }, null)).toBeNull();
  });
});

describe('the live tally', () => {
  afterEach(() => resetPerfLiveForTests());
  it('one getter per mode, read on demand, dropped on dispose (a newer one is never dropped by an older dispose)', () => {
    let fga = 1;
    const drop = perfLiveSource('hoops1v1', () => ({ fga, perfTimed: 2 }));
    expect(perfLiveSnapshot('hoops1v1')).toEqual({ fga: 1, perfTimed: 2 });
    fga = 4; expect(perfLiveSnapshot('hoops1v1')?.fga).toBe(4);
    expect(perfLiveSnapshot('hoops3v3')).toBeNull();
    const drop2 = perfLiveSource('hoops1v1', () => ({ fga: 9 }));
    drop(); expect(perfLiveSnapshot('hoops1v1')).toEqual({ fga: 9 });
    drop2(); expect(perfLiveSnapshot('hoops1v1')).toBeNull();
  });
  it('a throwing getter reads as nothing', () => {
    perfLiveSource('x', () => { throw new Error('gone'); });
    expect(perfLiveSnapshot('x')).toBeNull();
  });
  it('only the perf… keys join the end stats, and the mode\'s own stats win', () => {
    expect(withLiveTally({ fga: 5, perfTimed: 1 }, { fga: 9, perfTimed: 7, perfGreens: 3, box: 1 })).toEqual({ fga: 5, perfTimed: 1, perfGreens: 3 });
    expect(withLiveTally(undefined, null)).toEqual({});
  });
});

describe('the switches', () => {
  it('one knob per graded mode, and every graded mode has one', () => {
    expect(PERF_GRADE_MODE_KNOBS.map((k) => k.mode).sort()).toEqual(Object.keys(MODE_SPECS).sort());
    const src = readFileSync('lib/performance-grade/switches.ts', 'utf8');
    for (const k of PERF_GRADE_MODE_KNOBS) { expect(src).toMatch(new RegExp(`export const ${k.constant} = [01];`)); expect(src).toContain(`feel('${k.id}', ${k.constant})`); }
  });
  // The proven list: the 1v1 and the 3v3 (scripts/probes/perf-grade); lane/grade-rig's played runs (scripts/probes/grade-rig,
  // docs/FEEL-PANEL.md "grade-rig") add each group it proved; lane/fight-perf's fighter bot on the same rig (docs/FEEL-PANEL.md
  // "fight-perf") adds the four duels it proved (good B or better, passive F, the card inside both orientations). lane/fight-b's horde bot
  // (docs/FEEL-PANEL.md "fight-b", five seeds) adds The Hundred.
  // A mode joins this list only with its rig evidence.
  it('ships on only where a played rig run proved it (perf-grade: the 1v1 and the 3v3; grade-rig: the groups it played; fight-perf: the four duels); every other mode ships off', () => {
    const src = readFileSync('lib/performance-grade/switches.ts', 'utf8');
    const on = PERF_GRADE_MODE_KNOBS.filter((k) => new RegExp(`export const ${k.constant} = 1;`).test(src)).map((k) => k.mode);
    // grade-b (2026-12-22) adds free run, snowboarding, surfing, Brain Brawl and dance (docs/FEEL-PANEL.md "grade-b"); fight-perf
    // (2026-12-23) adds Karate VS, Mixed Combat, Showdown and the Duel (docs/FEEL-PANEL.md "fight-perf")
    // grade-c (2026-12-23) adds soccer, football, skateboarding, Velocity Kart, the carnival and music (docs/FEEL-PANEL.md "grade-c")
    expect(on).toEqual(['hoops1v1', 'hoops3v3', 'threePoint', 'dunkContest', 'dunkduel', 'tennis', 'volleyball', 'tiebreak', 'golf', 'derby', 'baseball', 'soccer', 'football', 'sprint', 'freerun', 'bigAir', 'skateboarding', 'snowboarding', 'surfing', 'velocityKart', 'aeroAces', 'karateVersus', 'mixedcombat', 'showdown', 'duel', 'karateEndless', 'carnival', 'whoSceneIt', 'brainBrawl', 'dance', 'music']);
    expect(src).toMatch(/export const PERF_GRADE = 1;/);
    expect(perfGradeOn('hoops1v1')).toBe(true); expect(perfGradeOn('hoops3v3')).toBe(true); expect(perfGradeOn('soccer')).toBe(true); expect(perfGradeOn('football')).toBe(true); expect(perfGradeOn('karateEndless')).toBe(true);
  });
  it('a mode with no recipe is never on', () => {
    expect(perfGradeOn('mirror')).toBe(false);
    expect(perfGradeOn('nope')).toBe(false);
  });
});
