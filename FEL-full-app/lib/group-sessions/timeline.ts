// lib/group-sessions/timeline.ts — GROUP-SESSIONS (2026-12-26): a template laid out on one clock.
//
// The whole session is a list of segments with fixed start times, built once from the template. Given the session's
// elapsed time, everyone works out the same segment on their own phone: nothing but the clock has to travel
// (lib/group-sessions/clock.ts), and a phone that lost the coach for a minute is still on the right station.
//
//   get ready → BLOCK 1: [ work → rest → work → move on ] × stations → round break → … → break → BLOCK 2: … → TEST → FINISHER → done
//
// WORDS. The owner's "block" (25 minutes of strength and conditioning) is a PART here. A BLOCK in this file is what the
// board counts: one visit to a station (all its sets), the test, or the finisher. A STEP is one move of the rotation
// inside a part; a VISIT is the same thing numbered through the whole session (for attendance).
// Who is at which station on a step is lib/group-sessions/rotation.ts's.
//
// Pure.
import { stationCounts, stationsOf, type Grading, type SessionTemplate } from './template';

export type SegmentKind = 'countIn' | 'work' | 'rest' | 'rotate' | 'roundBreak' | 'partBreak' | 'test' | 'finisher' | 'done';
export type BlockKind = 'station' | 'test' | 'finisher';

export interface Block {
  i: number;
  kind: BlockKind;
  /** The part it is in; -1 for the test and the finisher. */
  part: number;
  /** The rotation step inside its part (station blocks), and the same numbered through the session; -1 otherwise. */
  step: number;
  visit: number;
  round: number;
  /** The one station everyone does (test, finisher), as an index into stationsOf(template); null for a station block. */
  stationIdx: number | null;
  /** Seconds of work in the block. */
  workSec: number;
}

export interface Segment {
  i: number;
  kind: SegmentKind;
  startMs: number;
  durMs: number;
  part: number;
  round: number;
  /** The block being worked (work, test, finisher), or -1. */
  block: number;
  /** The block that comes next (for "next station" on a rest or a move), or -1 at the end. */
  nextBlock: number;
  /** 1-based set at the station, for work and rest. */
  set: number;
}

export interface TimelinePart { offset: number; stations: number; rounds: number; firstVisit: number; startMs: number; endMs: number }

export interface Timeline {
  segments: Segment[];
  blocks: Block[];
  parts: TimelinePart[];
  /** By station index: how it is scored ('none' for every station of a part that is not scored). */
  grading: Grading[];
  /** By station index: do its clean reps count for the standings? (camera-graded, in a scored part) */
  counts: boolean[];
  /** By station index: is it scored by a measure (a jump, or the coach's number)? It has a board and bests of its own. */
  measured: boolean[];
  /** Rotation steps in the whole session. */
  visits: number;
  totalMs: number;
}

export const isWork = (k: SegmentKind): boolean => k === 'work' || k === 'test' || k === 'finisher';

export function buildTimeline(t: SessionTemplate): Timeline {
  const all = stationsOf(t);
  const segments: Segment[] = [];
  const blocks: Block[] = [];
  const parts: TimelinePart[] = [];
  const counts: boolean[] = [];
  const grading: Grading[] = [];
  let at = 0;
  const push = (kind: SegmentKind, sec: number, part: number, round: number, block: number, nextBlock: number, set = 0) => {
    if (sec <= 0) return;
    segments.push({ i: segments.length, kind, startMs: at, durMs: sec * 1000, part, round, block, nextBlock, set });
    at += sec * 1000;
  };
  const stationBlocks = t.parts.reduce((n, p) => n + p.rounds * p.stations.length, 0);
  const extras = (t.test ? 1 : 0) + (t.finisher ? 1 : 0);
  const totalBlocks = stationBlocks + extras;
  push('countIn', t.countInSec, 0, 0, -1, 0);
  let offset = 0, visit = 0;
  t.parts.forEach((p, pi) => {
    const N = p.stations.length;
    const startMs = at;
    for (const s of p.stations) { counts.push(stationCounts(p, s)); grading.push(p.scored ? s.grading : 'none'); }
    parts.push({ offset, stations: N, rounds: p.rounds, firstVisit: visit, startMs, endMs: at });
    for (let r = 0; r < p.rounds; r++) {
      for (let s = 0; s < N; s++) {
        const b = blocks.length;
        blocks.push({ i: b, kind: 'station', part: pi, step: r * N + s, visit, round: r, stationIdx: null, workSec: p.workSec * p.setsPerStation });
        visit++;
        const next = b + 1 < totalBlocks ? b + 1 : -1;
        for (let k = 1; k <= p.setsPerStation; k++) {
          push('work', p.workSec, pi, r, b, next, k);
          if (k < p.setsPerStation) push('rest', p.restSec, pi, r, -1, b, k);
        }
        const lastOfPart = r === p.rounds - 1 && s === N - 1;
        if (lastOfPart) continue;   // what follows is the break between parts, or the test's or the finisher's own set-up
        if (s === N - 1 && p.roundBreakSec > 0) push('roundBreak', p.roundBreakSec, pi, r, -1, b + 1);
        else push('rotate', p.rotateSec, pi, r, -1, b + 1);
      }
    }
    parts[pi].endMs = at;
    offset += N;
    if (pi < t.parts.length - 1) push('partBreak', t.partBreakSec, pi + 1, 0, -1, blocks.length);
  });
  const last = t.parts.length - 1;
  const setUp = t.parts[last]?.rotateSec ?? 30;
  for (const [kind, blk] of [['test', t.test], ['finisher', t.finisher]] as const) {
    if (!blk) continue;
    const b = blocks.length;
    const stationIdx = Math.max(0, all.findIndex((s) => s.id === blk.stationId));
    blocks.push({ i: b, kind, part: -1, step: -1, visit: -1, round: 0, stationIdx, workSec: blk.seconds });
    push('rotate', setUp, last, 0, -1, b);
    push(kind, blk.seconds, last, 0, b, b + 1 < totalBlocks ? b + 1 : -1, 1);
  }
  segments.push({ i: segments.length, kind: 'done', startMs: at, durMs: 0, part: last, round: 0, block: -1, nextBlock: -1, set: 0 });
  return { segments, blocks, parts, grading, counts, measured: grading.map((g) => g === 'jump' || g === 'coach'), visits: visit, totalMs: at };
}

export interface Located {
  seg: Segment;
  /** ms into the segment, and ms left in it (0 once done). */
  intoMs: number;
  leftMs: number;
}

/** Where the session is at `elapsedMs`. Before 0 it is the first segment; at or past the end it is `done`. */
export function locate(tl: Timeline, elapsedMs: number): Located {
  const e = Math.max(0, elapsedMs);
  const segs = tl.segments;
  let lo = 0, hi = segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (segs[mid].startMs <= e) lo = mid; else hi = mid - 1;
  }
  const seg = segs[lo];
  if (seg.kind === 'done') return { seg, intoMs: 0, leftMs: 0 };
  return { seg, intoMs: e - seg.startMs, leftMs: Math.max(0, seg.startMs + seg.durMs - e) };
}

/** The block being worked at `elapsedMs`, or -1 in a rest, a move or a break. */
export function workBlockAt(tl: Timeline, elapsedMs: number): number {
  const { seg } = locate(tl, elapsedMs);
  return isWork(seg.kind) ? seg.block : -1;
}

/** The last rotation step (numbered through the session) that has begun by `elapsedMs`: where a late joiner comes in. */
export function visitAt(tl: Timeline, elapsedMs: number): number {
  const { seg } = locate(tl, elapsedMs);
  const lastVisit = Math.max(0, tl.visits - 1);
  const b = seg.block >= 0 ? seg.block : seg.nextBlock >= 0 ? seg.nextBlock : -1;
  const blk = b >= 0 ? tl.blocks[b] : null;
  return blk && blk.kind === 'station' ? blk.visit : lastVisit;
}

/** The block whose board is on screen during a segment: the one being worked, the one just finished, or -1 before any. */
export function shownBlock(tl: Timeline, seg: Segment): number {
  if (seg.block >= 0) return seg.block;
  if (seg.kind === 'rest') return seg.nextBlock;
  if (seg.kind === 'done') return tl.blocks.length - 1;
  return seg.nextBlock > 0 ? seg.nextBlock - 1 : -1;
}

/** mm:ss for a count-down (rounded up, so the last second reads 0:01 and not 0:00). */
export function clockText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
