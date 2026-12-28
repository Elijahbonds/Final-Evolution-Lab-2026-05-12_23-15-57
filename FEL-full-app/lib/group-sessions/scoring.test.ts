// GROUP-SESSIONS (2026-12-26): the three ways the board can count, and that none of them bends a grade.
import { describe, expect, it } from 'vitest';
import { bestKey, blockBoard, cleanTally, OWNER_SCORING, pointsFor, rank, standings, type Bests, type BlockEntry } from './scoring';
import { stationsOf } from './template';
import { SHORT_SESSION } from './templates/short';
import { buildTimeline } from './timeline';

// the short session: blocks 0 to 7 are visits of 80 s in the first part, 8 to 10 visits of 30 s in the second, 11 the test, 12 the finisher
const tl = buildTimeline(SHORT_SESSION);
const T = stationsOf(SHORT_SESSION);
const e = (athleteId: string, stationIdx: number, reps: number, clean: number, unread = 0): BlockEntry => ({ athleteId, stationIdx, tally: { reps, clean, unread } });

describe('scoring', () => {
  it('raw counts every rep, graded counts clean reps only, percent of best compares you with you', () => {
    const t = { reps: 20, clean: 15, unread: 1 };
    expect(pointsFor('raw', t, undefined)).toBe(20);
    expect(pointsFor('graded', t, undefined)).toBe(15);
    expect(pointsFor('percentBest', t, 12)).toBe(125);
    expect(pointsFor('percentBest', t, 30)).toBe(50);
    // a first visit has nothing to beat: no points, not a zero and not a hundred
    expect(pointsFor('percentBest', t, undefined)).toBeNull();
    expect(pointsFor('percentBest', t, 0)).toBeNull();
    expect(OWNER_SCORING).toBe('graded');   // owner, 2026-12-26: "Graded reps only"
  });

  it('a rep with a fault, or one the camera could not read, earns nothing in graded: no mode turns it into a clean rep', () => {
    const sloppy = { reps: 30, clean: 6, unread: 10 };
    const tidy = { reps: 14, clean: 14, unread: 0 };
    expect(pointsFor('graded', sloppy, undefined)).toBeLessThan(pointsFor('graded', tidy, undefined)!);
    expect(pointsFor('raw', sloppy, undefined)).toBeGreaterThan(pointsFor('raw', tidy, undefined)!);
  });

  it('a tie is a tie: equal points share a place, and the next place is skipped', () => {
    const rows = rank([
      { athleteId: 'a', reps: 10, clean: 10, points: 10 },
      { athleteId: 'b', reps: 12, clean: 10, points: 10 },
      { athleteId: 'c', reps: 9, clean: 9, points: 9 },
      { athleteId: 'd', reps: 3, clean: 0, points: null },
    ]);
    expect(rows.map((r) => [r.athleteId, r.place])).toEqual([['b', 1], ['a', 1], ['c', 3], ['d', null]]);
  });

  it('percent of best is fair across abilities: the athlete who beats their OWN mark tops the block', () => {
    const bests: Bests = {
      strong: { [bestKey(T, 0, 80, 'station')]: 40 },
      newer: { [bestKey(T, 0, 80, 'station')]: 12 },
    };
    const entries = [e('strong', 0, 36, 36), e('newer', 0, 15, 14), e('first', 0, 20, 20)];
    expect(blockBoard('graded', T, tl, 0, entries, bests).map((r) => r.athleteId)).toEqual(['strong', 'first', 'newer']);
    const pct = blockBoard('percentBest', T, tl, 0, entries, bests);
    expect(pct.map((r) => [r.athleteId, r.points, r.place])).toEqual([['newer', 117, 1], ['strong', 90, 2], ['first', null, null]]);
  });

  it('a best only compares like with like: the same station for the same seconds', () => {
    expect(bestKey(T, 0, 80, 'station')).toBe('station:squat:80s');
    expect(bestKey(T, 0, 60, 'test')).toBe('test:squat:60s');
    expect(bestKey(T, 0, 80, 'station')).not.toBe(bestKey(T, 0, 60, 'station'));
  });

  it('a tally is made safe: whole, not negative, clean never above reps, and no more reps than the seconds allow', () => {
    expect(cleanTally({ reps: 10.9, clean: 99, unread: 99 }, 40)).toEqual({ reps: 10, clean: 10, unread: 0 });
    expect(cleanTally({ reps: -3, clean: 2 }, 40)).toEqual({ reps: 0, clean: 0, unread: 0 });
    expect(cleanTally({ reps: 5000, clean: 5000 }, 40).reps).toBe(80);
    expect(cleanTally(null, 40)).toEqual({ reps: 0, clean: 0, unread: 0 });
    expect(cleanTally({ reps: Number.NaN }, 40).reps).toBe(0);
  });

  it('standings add the blocks up, leave the TEST out, and in percent mode take the mean so a late joiner is not punished', () => {
    const all = new Map<number, BlockEntry[]>();
    const cam = [0, 1, 2, 4];   // the short session's four camera-graded stations
    for (let b = 0; b < 8; b++) all.set(b, [e('a', cam[b % 4], 20, 18), e('b', cam[(b + 1) % 4], 22, 15), ...(b >= 4 ? [e('late', cam[(b + 2) % 4], 25, 25)] : [])]);
    all.set(9, [e('b', 5, 61, 61)]);                                       // a jump of 61 cm: wins its station, adds nothing here
    all.set(11, [e('a', 0, 500, 500), e('b', 0, 1, 1)]);                   // the test: not in the standings
    all.set(12, [e('a', 1, 10, 10), e('b', 1, 10, 9), e('late', 1, 12, 12)]);
    const graded = standings('graded', T, tl, all, {}, ['a', 'b', 'late']);
    expect(graded.map((r) => [r.athleteId, r.points])).toEqual([['a', 8 * 18 + 10], ['b', 8 * 15 + 9], ['late', 4 * 25 + 12]]);
    const raw = standings('raw', T, tl, all, {}, ['a', 'b', 'late']);
    expect(raw[0].athleteId).toBe('b');
    const bests: Bests = { a: {}, b: {}, late: {} };
    const mk = (id: string, n: number) => { const m: Record<string, number> = {}; for (const s of [0, 1, 2, 4]) m[bestKey(T, s, 80, 'station')] = n; m[bestKey(T, 1, 60, 'finisher')] = n; (bests as Record<string, Record<string, number>>)[id] = m; };
    mk('a', 18); mk('b', 20); mk('late', 20);
    const pct = standings('percentBest', T, tl, all, bests, ['a', 'b', 'late']);
    // late scored in 5 blocks, the others in 9: placed, on the mean of the ones they did
    expect(pct.map((r) => [r.athleteId, r.points, r.place])).toEqual([['late', Math.round((4 * 125 + 60) / 5), 1], ['a', Math.round((8 * 100 + 56) / 9), 2], ['b', Math.round((8 * 75 + 45) / 9), 3]]);
    // someone with a percent on fewer than half as many blocks as the most anyone scored in is listed without a place
    const thin = new Map(all); for (let b = 4; b < 7; b++) thin.set(b, thin.get(b)!.filter((x) => x.athleteId !== 'late'));
    expect(standings('percentBest', T, tl, thin, bests, ['a', 'b', 'late']).find((r) => r.athleteId === 'late')!.place).toBeNull();
  });

  it('PLACE POINTS (a per-template setting, not the default): every scored station is worth the same, so a jump and a coach\'s number count', () => {
    const all = new Map<number, BlockEntry[]>();
    // squat (station 0), visited twice: clean reps add up. a 10 + 12 = 22, b 20, c 22: a and c tie for first
    all.set(0, [e('a', 0, 12, 10), e('b', 0, 20, 20)]);
    all.set(4, [e('a', 0, 12, 12), e('c', 0, 25, 22)]);
    // the jump (station 5), the best one stands: b 61, a 40 then 55, c nothing
    all.set(8, [e('b', 5, 61, 61), e('a', 5, 40, 40)]);
    all.set(9, [e('a', 5, 55, 55)]);
    // the coach's number (station 6): c 9, b 9, a 3
    all.set(10, [e('c', 6, 9, 9), e('b', 6, 9, 9), e('a', 6, 3, 3)]);
    // climbers (station 3) is not scored, and the test is a measurement: neither gives points
    all.set(1, [e('a', 3, 99, 99)]);
    all.set(11, [e('c', 0, 50, 50)]);
    const rows = standings('graded', T, tl, all, {}, ['a', 'b', 'c'], 'placePoints');
    // squat: a 3, c 3, b 1 · jump: b 3, a 2, c 0 · coach: c 3, b 3, a 1
    expect(rows.map((r) => [r.athleteId, r.points, r.place])).toEqual([['b', 7, 1], ['c', 6, 2], ['a', 6, 2]]);   // a tie shares the place
    expect(rows.find((r) => r.athleteId === 'a')).toMatchObject({ reps: 24, clean: 22 });   // the camera totals still ride along
    // the default is untouched: clean reps, and the jump and the coach's number add nothing
    expect(standings('graded', T, tl, all, {}, ['a', 'b', 'c']).map((r) => [r.athleteId, r.points])).toEqual([['c', 22], ['a', 22], ['b', 20]]);
    expect(SHORT_SESSION.standings).toBeUndefined();
  });
});
