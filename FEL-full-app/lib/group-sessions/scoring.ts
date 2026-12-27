// lib/group-sessions/scoring.ts — GROUP-SESSIONS (2026-12-26): what the board counts.
//
// Every rep is counted and graded ON THE ATHLETE'S PHONE by the Mirror's own audits (lib/coach/formReview/reader.ts, the
// reader the 1-to-1 sessions use). What reaches here is a tally per block: reps counted, reps the camera read with no
// fault ("clean"), and reps it could not read (counted, never called clean: the reader's own rule).
//
// THE OWNER CHOSE (2026-12-26): "Graded reps only". Only reps the camera graded as good count for the competition.
// A station the camera cannot grade (a jump, a sprint drill, a stretch) is NOT SCORED: no tally is taken for it, so it
// has no row on any board (lib/group-sessions/timeline.ts `counts`). The other two ways are kept, built and tested, in
// case he wants to compare them; none of the three changes a grade:
//   raw          every counted rep. Simple; rewards speed over form, and the strongest athlete wins every week.
//   graded       clean reps only. A rep with a fault, or one the camera could not read, earns nothing.
//   percentBest  clean reps as a percent of YOUR OWN best at that station. 100 is matching your best. A first visit has
//                no best to beat, so it earns no percent: it sets your mark (shown as that, never as a zero).
//
// A TIE IS A TIE: equal points share a place (1, 1, 3). Nothing is rounded to break one.
//
// Pure.
import type { Station } from './template';
import type { Timeline } from './timeline';

export type ScoringMode = 'raw' | 'graded' | 'percentBest';
export const SCORING_MODES: readonly ScoringMode[] = ['raw', 'graded', 'percentBest'];
/** The owner's choice (2026-12-26, "Graded reps only"). */
export const OWNER_SCORING: ScoringMode = 'graded';

export interface Tally {
  /** Reps counted. */
  reps: number;
  /** Reps the camera read with no fault. Never more than reps. */
  clean: number;
  /** Reps counted that the camera could not read. */
  unread: number;
}
export const NO_TALLY: Tally = { reps: 0, clean: 0, unread: 0 };

/** A tally made safe: whole, not negative, clean + unread ≤ reps, and no more reps than a person can do in the time. */
export const MAX_REPS_PER_SEC = 2;
export function cleanTally(t: Partial<Tally> | null | undefined, workSec: number): Tally {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const reps = Math.min(n(t?.reps), Math.max(1, Math.ceil(workSec * MAX_REPS_PER_SEC)));
  const clean = Math.min(n(t?.clean), reps);
  const unread = Math.min(n(t?.unread), reps - clean);
  return { reps, clean, unread };
}

/** Each athlete's best CLEAN count for a station under the same timing, from sessions before this one. */
export type Bests = Readonly<Record<string, Readonly<Record<string, number>>>>;

/** A best only compares like with like: the same station for the same seconds of work. */
export function bestKey(stations: readonly Pick<Station, 'id'>[], stationIdx: number, workSec: number, kind: 'station' | 'test' | 'finisher'): string {
  return `${kind}:${stations[stationIdx]?.id ?? '?'}:${workSec}s`;
}

/** The points a tally earns, or null when the mode has nothing to compare it with (a first mark). */
export function pointsFor(mode: ScoringMode, tally: Tally, best: number | undefined): number | null {
  if (mode === 'raw') return tally.reps;
  if (mode === 'graded') return tally.clean;
  if (!best || best <= 0) return null;
  return Math.round((tally.clean / best) * 100);
}

export interface BoardRow {
  athleteId: string;
  reps: number;
  clean: number;
  /** null = no points in this mode yet (a first mark). */
  points: number | null;
  /** 1-based; equal points share a place. null for a row with no points. */
  place: number | null;
}

/** Rows in board order: points down, then clean reps, then reps; rows with no points last. Equal points share a place. */
export function rank(rows: readonly Omit<BoardRow, 'place'>[]): BoardRow[] {
  const scored = rows.filter((r) => r.points !== null).sort((a, b) => (b.points! - a.points!) || (b.clean - a.clean) || (b.reps - a.reps));
  const out: BoardRow[] = [];
  scored.forEach((r, i) => {
    const prev = out[i - 1];
    out.push({ ...r, place: prev && prev.points === r.points ? prev.place : i + 1 });
  });
  for (const r of rows) if (r.points === null) out.push({ ...r, place: null });
  return out;
}

export interface BlockEntry { athleteId: string; stationIdx: number; tally: Tally }

/**
 * One block's board. In a rotation block the group is spread over different stations, so a jump in centimetres or a
 * coach's number sits beside clean reps: those rows are listed with their number and NO place (points null). Who was
 * best at a measured station is settled over the whole session, station by station (recap.ts stationWinners).
 */
export function blockBoard(mode: ScoringMode, t: readonly Pick<Station, 'id'>[], tl: Timeline, block: number, entries: readonly BlockEntry[], bests: Bests): BoardRow[] {
  const b = tl.blocks[block];
  if (!b) return [];
  return rank(entries.map((e) => ({
    athleteId: e.athleteId, reps: e.tally.reps, clean: e.tally.clean,
    points: b.kind === 'station' && tl.measured[e.stationIdx] ? null : pointsFor(tl.measured[e.stationIdx] ? 'graded' : mode, e.tally, bests[e.athleteId]?.[bestKey(t, e.stationIdx, b.workSec, b.kind)]),
  })));
}

/**
 * The session's standings. The TEST is left out: it is a measurement, not a contest (assumption, plan section 7).
 *   raw, graded   points add up over the blocks.
 *   percentBest   the MEAN percent over the blocks that had a best to beat, so missing a block (a late joiner) costs
 *                 nothing; someone with a percent on fewer than half the session's counted blocks is listed unplaced.
 */
export function standings(mode: ScoringMode, t: readonly Pick<Station, 'id'>[], tl: Timeline, all: ReadonlyMap<number, readonly BlockEntry[]>, bests: Bests, athleteIds: readonly string[]): BoardRow[] {
  const counted = tl.blocks.filter((b) => b.kind !== 'test');
  const most = Math.max(0, ...athleteIds.map((id) => counted.filter((b) => all.get(b.i)?.some((x) => x.athleteId === id && tl.counts[x.stationIdx])).length));
  const rows = athleteIds.map((athleteId) => {
    let reps = 0, clean = 0, sum = 0, n = 0;
    for (const b of counted) {
      const e = all.get(b.i)?.find((x) => x.athleteId === athleteId);
      if (!e || !tl.counts[e.stationIdx]) continue;   // a jump or a coach's number is not reps: it wins its station, not the session
      reps += e.tally.reps; clean += e.tally.clean;
      const p = pointsFor(mode, e.tally, bests[athleteId]?.[bestKey(t, e.stationIdx, b.workSec, b.kind)]);
      if (p !== null) { sum += p; n++; }
    }
    // percent mode: "half the session" is half of the blocks this athlete could have scored in (a block spent at a
    // station that is not scored is nobody's to miss), taken as the most any one athlete scored in
    const points = mode === 'percentBest' ? (n > 0 && n * 2 >= most ? Math.round(sum / n) : null) : sum;
    return { athleteId, reps, clean, points };
  });
  return rank(rows);
}
