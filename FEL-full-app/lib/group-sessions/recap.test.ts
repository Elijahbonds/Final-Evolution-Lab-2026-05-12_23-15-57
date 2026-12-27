// GROUP-SESSIONS (2026-12-26): what a session leaves behind, and that it says nothing it did not see.
import { describe, expect, it } from 'vitest';
import { attendanceOf, buildRecap } from './recap';
import { emptyRoster, join, leave, markVisit, type Roster } from './rotation';
import { bestKey, type Tally } from './scoring';
import { stationsOf } from './template';
import { SHORT_SESSION } from './templates/short';
import { buildTimeline } from './timeline';

// the short session: blocks 0 to 7 are visits of 80 s over [squat, push-up, hinge, climbers (not scored)]; 8 and 9 are
// visits of 30 s over [lunge, jump (the phone's measure), broad jump (the coach's number)]; 11 is the test (squat), 12
// the finisher (push-up)
const tl = buildTimeline(SHORT_SESSION);
const T = stationsOf(SHORT_SESSION);
function roster(ids: string[], visits = 11): Roster {
  let r = emptyRoster();
  for (const id of ids) { const j = join(r, id, 0); if (j.ok) r = j.roster; }
  for (let v = 1; v < visits; v++) r = markVisit(r, v);
  return r;
}
const tallies = (rows: Record<number, Record<string, [number, number]>>) => {
  const m = new Map<number, Map<string, Tally>>();
  for (const [b, r] of Object.entries(rows)) m.set(Number(b), new Map(Object.entries(r).map(([id, [reps, clean]]) => [id, { reps, clean, unread: 0 }])));
  return m;
};

describe('the recap', () => {
  it('names each block\'s winner (two on a tie, none when nobody scored), bests, first marks, the test and the totals', () => {
    const r = roster(['a', 'b', 'c']);
    // a is at stations 0,1,2,3,…; b at 1,2,3,0,…; c at 2,3,0,1,…
    const bests = { a: { [bestKey(T, 0, 80, 'station')]: 20, [bestKey(T, 1, 80, 'station')]: 30 }, b: {}, c: {} };
    const recap = buildRecap({
      template: SHORT_SESSION, timeline: tl, mode: 'graded', roster: r, bests, lastVisit: 10,
      tallies: tallies({
        0: { a: [25, 22], b: [20, 18], c: [10, 9] },     // a at squat: 22 beats 20 → a best
        1: { a: [20, 20], b: [20, 20], c: [50, 50] },    // a at push-up: 20 does not beat 30; a and b tie. c is at the
                                                         // station that is NOT SCORED: a count for it is not taken
        2: { a: [0, 0], b: [0, 0], c: [0, 0] },          // nobody scored: no winner
        4: { a: [30, 24], b: [5, 5], c: [6, 6] },        // round 2, a at squat again: 24 → the best is 24
        8: { b: [47, 47], c: [3, 3] },                   // part 2, step 0: a lunge (not here), b jump: 47 cm, c broad: the coach's 3
        11: { a: [28, 27], b: [20, 11], c: [15, 15] },   // the test
        12: { a: [12, 12], b: [14, 13], c: [9, 9] },     // the finisher
      }),
    });
    expect(recap.blockWinners).toEqual([
      { block: 0, athleteIds: ['a'], points: 22 }, { block: 1, athleteIds: ['a', 'b'], points: 20 },
      { block: 4, athleteIds: ['a'], points: 24 }, { block: 12, athleteIds: ['b'], points: 13 },
    ]);
    expect(recap.bests).toEqual([{ athleteId: 'a', stationIdx: 0, kind: 'station', clean: 24, was: 20 }]);
    // b and c had nothing on record: first marks, never called bests
    expect(recap.firstMarks.filter((m) => m.athleteId === 'b' && m.kind === 'station').map((m) => [m.stationIdx, m.clean])).toEqual([[1, 18], [2, 20], [5, 47]]);
    // a jump and a coach's number win their own station, not a block, and add nothing to the standings
    expect(recap.stationWinners).toEqual([{ stationIdx: 5, athleteIds: ['b'], value: 47 }, { stationIdx: 6, athleteIds: ['c'], value: 3 }]);
    expect(recap.firstMarks.every((m) => m.was === null)).toBe(true);
    expect(recap.test.map((t) => [t.athleteId, t.stationIdx, t.seconds, t.tally.clean])).toEqual([['a', 0, 60, 27], ['b', 0, 60, 11], ['c', 0, 60, 15]]);
    expect(recap.totals.find((t) => t.athleteId === 'a')).toEqual({ athleteId: 'a', reps: 25 + 20 + 30 + 28 + 12, clean: 22 + 20 + 24 + 27 + 12 });
    expect(recap.totals.find((t) => t.athleteId === 'c')).toEqual({ athleteId: 'c', reps: 10 + 6 + 15 + 9, clean: 9 + 6 + 15 + 9 });   // the 50 is nowhere
    expect(recap.firstMarks.some((m) => m.stationIdx === 3)).toBe(false);
    // the standings leave the test out
    expect(recap.standings.map((s) => [s.athleteId, s.points, s.place])).toEqual([['a', 22 + 20 + 24 + 12, 1], ['b', 18 + 20 + 5 + 13, 2], ['c', 9 + 6 + 9, 3]]);
    // the bests to carry into next week: the old ones, raised where they were beaten, plus the first marks
    expect(recap.nextBests.a[bestKey(T, 0, 80, 'station')]).toBe(24);
    expect(recap.nextBests.a[bestKey(T, 1, 80, 'station')]).toBe(30);
    expect(recap.nextBests.c[bestKey(T, 0, 60, 'test')]).toBe(15);
    expect(bests.a[bestKey(T, 0, 80, 'station')]).toBe(20);   // the input is not changed
  });

  it('attendance says who was there for all of it, who came late, who left early, and who was in and out', () => {
    let r = emptyRoster();
    for (const id of ['full', 'left', 'inout']) { const j = join(r, id, 0); if (j.ok) r = j.roster; }
    r = markVisit(r, 1);
    r = leave(r, 'inout');
    r = markVisit(r, 2);
    { const j = join(r, 'late', 2); if (j.ok) r = j.roster; }
    r = leave(r, 'left');
    r = markVisit(r, 3);
    { const j = join(r, 'inout', 4); if (j.ok) r = j.roster; }
    for (let v = 4; v < 8; v++) r = markVisit(r, v);
    expect(attendanceOf(r, 7)).toEqual([
      { athleteId: 'full', status: 'full', visits: 8, of: 8 },
      { athleteId: 'left', status: 'leftEarly', visits: 3, of: 8 },
      { athleteId: 'inout', status: 'part', visits: 6, of: 8 },
      { athleteId: 'late', status: 'late', visits: 6, of: 8 },
    ]);
  });

  it('a session ended early is measured against the steps it reached, not the ones it never ran', () => {
    const r = roster(['a', 'b', 'c'], 3);
    expect(attendanceOf(r, 2).map((a) => [a.status, a.visits, a.of])).toEqual([['full', 3, 3], ['full', 3, 3], ['full', 3, 3]]);
  });

  it('holds numbers only: no pose, no picture, no sound', () => {
    const recap = buildRecap({ template: SHORT_SESSION, timeline: tl, mode: 'raw', roster: roster(['a', 'b', 'c']), bests: {}, lastVisit: 7, tallies: tallies({ 0: { a: [1, 1] } }) });
    expect(JSON.stringify(recap)).not.toMatch(/image|landmark|pose|frame|video|audio/i);
  });
});
