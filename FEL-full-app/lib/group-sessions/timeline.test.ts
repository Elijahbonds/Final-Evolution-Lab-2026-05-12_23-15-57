// GROUP-SESSIONS (2026-12-26): the template laid out on one clock, over more than one block.
import { describe, expect, it } from 'vitest';
import { SHORT_SESSION as T } from './templates/short';
import { STATION_CIRCUIT } from './templates/stationCircuit';
import type { SessionTemplate } from './template';
import { buildTimeline, clockText, isWork, locate, shownBlock, visitAt, workBlockAt } from './timeline';

const tl = buildTimeline(T);
const s = 1000;
// block 1 (four stations, two rounds, two sets): get ready 10; a visit is 40 + 20 + 40; moves of 30; a round break of 60
const P1_END = 10 + 8 * 100 + 6 * 30 + 60;            // 1050
const P2_START = P1_END + 30;                          // the break between blocks
const P2_END = P2_START + 3 * 30 + 2 * 20;             // three stations, one set of 30, moves of 20
const TEST = P2_END + 20;                              // set-up, at the last block's moving-on time
const FIN = TEST + 60 + 20;
const TOTAL = FIN + 60;

describe('the timeline', () => {
  it('lays two blocks of different sizes out one after the other, then the test and the finisher', () => {
    expect(tl.blocks.map((b) => b.kind)).toEqual([...new Array(11).fill('station'), 'test', 'finisher']);
    expect(tl.blocks.map((b) => b.part)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, -1, -1]);
    expect(tl.blocks.map((b) => b.step)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, -1, -1]);   // the rotation starts again in each block
    expect(tl.blocks.map((b) => b.visit)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, -1, -1]);  // attendance counts straight through
    expect(tl.parts.map((p) => [p.offset, p.stations, p.rounds, p.firstVisit, p.startMs / s, p.endMs / s])).toEqual([[0, 4, 2, 0, 10, P1_END], [4, 3, 1, 8, P2_START, P2_END]]);
    expect(tl.visits).toBe(11);
    const kinds = tl.segments.map((x) => x.kind);
    expect(kinds.slice(0, 5)).toEqual(['countIn', 'work', 'rest', 'work', 'rotate']);
    expect(kinds.filter((k) => k === 'roundBreak')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'partBreak')).toHaveLength(1);
    expect(kinds.slice(-11)).toEqual(['partBreak', 'work', 'rotate', 'work', 'rotate', 'work', 'rotate', 'test', 'rotate', 'finisher', 'done']);
    expect(tl.totalMs).toBe(TOTAL * s);
    // the test and the finisher are everyone at one station: squat (0) and push-up (1)
    expect(tl.blocks.slice(-2).map((b) => [b.stationIdx, b.workSec])).toEqual([[0, 60], [1, 60]]);
    expect(tl.grading).toEqual(['camera', 'camera', 'camera', 'none', 'camera', 'jump', 'coach']);
    expect(tl.counts).toEqual([true, true, true, false, true, false, false]);
    expect(tl.measured).toEqual([false, false, false, false, false, true, true]);
  });

  it('segments tile the clock with no gap and no overlap, and every second of work belongs to one block', () => {
    for (const x of [tl, buildTimeline(STATION_CIRCUIT)]) {
      let at = 0;
      for (const seg of x.segments) { expect(seg.startMs).toBe(at); at += seg.durMs; }
      expect(at).toBe(x.totalMs);
      const perBlock = new Map<number, number>();
      for (const seg of x.segments) if (isWork(seg.kind)) perBlock.set(seg.block, (perBlock.get(seg.block) ?? 0) + seg.durMs);
      for (const b of x.blocks) expect(perBlock.get(b.i)).toBe(b.workSec * 1000);
    }
  });

  it('locate finds the segment at any time, on its edges too', () => {
    expect(locate(tl, -5).seg.kind).toBe('countIn');
    expect(locate(tl, 9_999).seg.kind).toBe('countIn');
    const w = locate(tl, 10_000);
    expect([w.seg.kind, w.seg.block, w.seg.set, w.intoMs, w.leftMs]).toEqual(['work', 0, 1, 0, 40_000]);
    expect(locate(tl, 50_000).seg.kind).toBe('rest');
    expect(locate(tl, (P1_END + 5) * s).seg.kind).toBe('partBreak');
    expect(locate(tl, (P2_START + 5) * s).seg.part).toBe(1);
    expect(locate(tl, tl.totalMs).seg.kind).toBe('done');
    expect(locate(tl, tl.totalMs + 1e9).leftMs).toBe(0);
    for (let e = 0; e < tl.totalMs; e += 777) {
      const l = locate(tl, e);
      expect(l.seg.startMs).toBeLessThanOrEqual(e);
      expect(e).toBeLessThan(l.seg.startMs + l.seg.durMs);
      expect(l.intoMs + l.leftMs).toBe(l.seg.durMs);
    }
  });

  it('work is work, the test and the finisher; a rest, a move and a break are not', () => {
    expect(workBlockAt(tl, 5_000)).toBe(-1);
    expect(workBlockAt(tl, 12_000)).toBe(0);
    expect(workBlockAt(tl, 55_000)).toBe(-1);            // the rest between two sets
    expect(workBlockAt(tl, 75_000)).toBe(0);             // the second set, the same block
    expect(workBlockAt(tl, 115_000)).toBe(-1);           // moving on
    expect(workBlockAt(tl, (P1_END + 5) * s)).toBe(-1);  // the break between blocks
    expect(workBlockAt(tl, (P2_START + 5) * s)).toBe(8);
    expect(workBlockAt(tl, (TEST + 5) * s)).toBe(11);
    expect(workBlockAt(tl, tl.totalMs - 1)).toBe(12);
    expect(workBlockAt(tl, tl.totalMs)).toBe(-1);
  });

  it('the board shows the block being worked, then the one just finished', () => {
    const at = (e: number) => shownBlock(tl, locate(tl, e).seg);
    expect(at(0)).toBe(-1);                       // get ready: nothing yet
    expect(at(12_000)).toBe(0);
    expect(at(55_000)).toBe(0);                   // rest inside block 0
    expect(at(115_000)).toBe(0);                  // moving on: block 0's result stays up
    expect(at(145_000)).toBe(1);
    expect(at((P1_END + 5) * s)).toBe(7);         // the break between blocks: the last visit's result
    expect(at(tl.totalMs)).toBe(12);
  });

  it('visitAt is the rotation step a late joiner comes in on, counted through the whole session', () => {
    expect(visitAt(tl, 0)).toBe(0);
    expect(visitAt(tl, 115_000)).toBe(1);                 // moving to the second station
    expect(visitAt(tl, (P1_END + 5) * s)).toBe(8);        // in the break: they come in for the second block
    expect(visitAt(tl, (TEST + 5) * s)).toBe(10);          // the rotation is over: the last step
    expect(visitAt(tl, tl.totalMs)).toBe(10);
  });

  it('other shapes: one block, one set, no rest, no breaks, no test, no finisher', () => {
    const p = T.parts[0];
    const t: SessionTemplate = { ...T, parts: [{ ...p, setsPerStation: 1, restSec: 0, roundBreakSec: 0, rounds: 1 }], test: null, finisher: null };
    const x = buildTimeline(t);
    expect(x.segments.map((seg) => seg.kind)).toEqual(['countIn', 'work', 'rotate', 'work', 'rotate', 'work', 'rotate', 'work', 'done']);
    expect(x.segments.filter((seg) => seg.kind === 'work').map((seg) => seg.nextBlock)).toEqual([1, 2, 3, -1]);
  });

  it('clockText counts down honestly', () => {
    expect([clockText(40_000), clockText(39_001), clockText(1), clockText(0), clockText(125_000)]).toEqual(['0:40', '0:40', '0:01', '0:00', '2:05']);
  });
});
