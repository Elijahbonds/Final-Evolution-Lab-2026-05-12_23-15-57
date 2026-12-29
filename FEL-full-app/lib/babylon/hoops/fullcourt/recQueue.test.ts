// 5-on-5, who has next (rec-run slice, 2026-12-29): one court and a line; winners stay, losers go to the back.
import { describe, it, expect } from 'vitest';
import { REC_QUEUE, recRunStart, recRunNext, recGotNext, recRunJoin, recRunLeave, type RecRunState } from './recQueue';

const ids = (n: number) => Array.from({ length: n }, (_, i) => i);
const everybody = (s: RecRunState) => [...s.court[0], ...s.court[1], ...s.line].filter((p): p is number => p !== null).sort((a, b) => a - b);
const mkRng = (seed: number) => { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let r = Math.imul(s ^ (s >>> 15), 1 | s); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };

describe('the run starts', () => {
  it('the first ten play, five and five in the order they came; the rest wait in order', () => {
    const s = recRunStart(ids(13));
    expect(s.court).toEqual([[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]]); expect(s.line).toEqual([10, 11, 12]);
    expect(recGotNext(s)).toEqual([10, 11, 12]); expect(s.games).toBe(0); expect(s.streak).toBe(0);
  });
  it('fewer than ten: AI fill the empty seats (null), nobody waits', () => {
    const s = recRunStart(ids(7));
    expect(s.court).toEqual([[0, 1, 2, 3, 4], [5, 6, null, null, null]]); expect(s.line).toEqual([]);
    expect(recRunStart([]).court).toEqual([[null, null, null, null, null], [null, null, null, null, null]]);
  });
  it('the same person twice is one person', () => { expect(everybody(recRunStart([3, 3, 4, 4, 5]))).toEqual([3, 4, 5]); });
  it('the defaults: five a side, winners stay with no limit', () => { expect(REC_QUEUE).toEqual({ TEAM: 5, MAX_STAY: 0 }); });
});

describe('a game ends', () => {
  it('winners stay, losers go to the back, the next five come on (the first of the losers fill a short five)', () => {
    const s = recRunNext(recRunStart(ids(13)), 0);
    expect(s.court).toEqual([[0, 1, 2, 3, 4], [10, 11, 12, 5, 6]]); expect(s.line).toEqual([7, 8, 9]); expect(s.streak).toBe(1); expect(s.games).toBe(1);
  });
  it('the challengers win: they are the five that stays, and the streak starts again', () => {
    let s = recRunNext(recRunStart(ids(15)), 0); s = recRunNext(s, 0); expect(s.streak).toBe(2);
    s = recRunNext(s, 1);
    expect(s.streak).toBe(1); expect(s.court).toEqual([[5, 6, 7, 8, 9], [10, 11, 12, 13, 14]]); expect(s.line).toEqual([0, 1, 2, 3, 4]);
  });
  it('exactly ten: the same ten play again (the losers are next)', () => {
    const s = recRunNext(recRunStart(ids(10)), 1);
    expect(s.court).toEqual([[5, 6, 7, 8, 9], [0, 1, 2, 3, 4]]); expect(s.line).toEqual([]);
  });
  it('an AI seat on the winning five goes to the first person in line', () => {
    const s0 = recRunStart(ids(7));                      // [0-4] v [5, 6, AI, AI, AI]
    const s = recRunNext(s0, 1);                         // the short five wins: the losers are the line
    expect(s.court[0]).toEqual([5, 6, 0, 1, 2]); expect(s.court[1]).toEqual([3, 4, null, null, null]); expect(s.line).toEqual([]);
  });
  it('a limit: after that many wins in a row the winners sit, BEHIND the losers, and two new fives come on', () => {
    let s = recRunStart(ids(20));
    s = recRunNext(s, 0, 2); expect(s.streak).toBe(1);
    s = recRunNext(s, 0, 2);
    expect(s.streak).toBe(0); expect(s.court).toEqual([[15, 16, 17, 18, 19], [5, 6, 7, 8, 9]]);
    expect(s.line).toEqual([10, 11, 12, 13, 14, 0, 1, 2, 3, 4]);
  });
});

describe('nobody is lost, nobody is in two places, and the line is fair', () => {
  it.each([[10, 0], [11, 0], [13, 0], [17, 0], [23, 3], [7, 0], [4, 2]])('%i people, limit %i: 300 seeded games', (n, maxStay) => {
    const rng = mkRng(n * 31 + maxStay);
    let s = recRunStart(ids(n));
    const waited = new Array<number>(n).fill(0); let worst = 0;
    for (let g = 0; g < 300; g++) {
      expect(everybody(s)).toEqual(ids(n));                                           // everyone, once
      expect(s.court[0]).toHaveLength(5); expect(s.court[1]).toHaveLength(5);
      const onFloor = new Set(s.court.flat().filter((p) => p !== null));
      for (let p = 0; p < n; p++) { waited[p] = onFloor.has(p) ? 0 : waited[p] + 1; worst = Math.max(worst, waited[p]); }
      // an AI is on the floor only when there is nobody left to wait
      if (s.court.flat().includes(null)) expect(s.line).toEqual([]);
      const before = s.line;
      s = recRunNext(s, rng() < 0.5 ? 0 : 1, maxStay);
      // first come, first on: whoever was waiting and is still waiting keeps his order, ahead of everybody who just sat down
      const still = before.filter((p) => s.line.includes(p));
      expect(s.line.slice(0, still.length)).toEqual(still);
    }
    // the longest anybody sits: the line ahead of him, five at a time (ten when a limit clears the floor)
    expect(worst).toBeLessThanOrEqual(Math.max(1, Math.ceil((n - 10) / 5) + 1));
    expect(s.games).toBe(300);
  });
});

describe('coming and going', () => {
  it('a new arrival is last in line, once; someone on the floor or in line already is not added again', () => {
    let s = recRunStart(ids(12)); s = recRunJoin(s, 99);
    expect(s.line).toEqual([10, 11, 99]); expect(recRunJoin(s, 99)).toBe(s); expect(recRunJoin(s, 3)).toBe(s);
  });
  it('leaving the line closes the gap; leaving the floor hands the seat to an AI until the next game', () => {
    let s = recRunStart(ids(12));
    expect(recRunLeave(s, 10).line).toEqual([11]);
    s = recRunLeave(s, 2);
    expect(s.court[0]).toEqual([0, 1, null, 3, 4]);
    s = recRunNext(s, 0);                                                              // his five wins: the first in line takes the seat
    expect(s.court[0]).toEqual([0, 1, 10, 3, 4]); expect(s.court[1]).toEqual([11, 5, 6, 7, 8]); expect(s.line).toEqual([9]);
  });
});
