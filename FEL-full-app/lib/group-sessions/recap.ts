// lib/group-sessions/recap.ts — GROUP-SESSIONS (2026-12-26): what the session leaves behind.
//
// Worked out once, by the coach's side, when the session ends: the standings, who took each block, personal bests, the
// test's numbers, and who was there. NUMBERS ONLY: no pose frame, no picture and no sound is in it, because none was
// ever kept (the plan, section 12).
//
// HONEST: a personal best is a clean count that beats the best on record for the same station and the same seconds. A
// first visit has nothing to beat, so it is a FIRST MARK, not a best. A block nobody scored in has no winner.
//
// Pure.
import type { Roster } from './rotation';
import { stationFor } from './rotation';
import { bestKey, blockBoard, standings, type Bests, type BlockEntry, type BoardRow, type ScoringMode, type Tally } from './scoring';
import { stationsOf, type SessionTemplate } from './template';
import type { Timeline } from './timeline';

export type AttendanceStatus = 'full' | 'late' | 'leftEarly' | 'part';

export interface RecapAttendance {
  athleteId: string;
  status: AttendanceStatus;
  /** Rotation steps they were there for, of the session's. */
  visits: number;
  of: number;
}

/** `clean` is the clean reps at a camera station, or the measure (the best jump, the coach's number) at a measured one. */
export interface RecapMark { athleteId: string; stationIdx: number; kind: 'station' | 'test' | 'finisher'; clean: number; was: number | null }

export interface Recap {
  templateId: string;
  mode: ScoringMode;
  standings: BoardRow[];
  /** Per block: the athletes in first place (more than one on a tie; none when nobody scored). */
  blockWinners: { block: number; athleteIds: string[]; points: number }[];
  /** Per measured station (a jump, a coach's number): who had the best one of the session, and what it was. */
  stationWinners: { stationIdx: number; athleteIds: string[]; value: number }[];
  /** Clean counts that beat the best on record. */
  bests: RecapMark[];
  /** Clean counts at a station with nothing on record before (was: null). */
  firstMarks: RecapMark[];
  /** The test block's tallies: what goes to each athlete's history, if they keep it. */
  test: { athleteId: string; stationIdx: number; seconds: number; tally: Tally }[];
  attendance: RecapAttendance[];
  /** Reps at camera-graded stations only. */
  totals: { athleteId: string; reps: number; clean: number }[];
  /** The bests to carry into the next session (the old ones with this session's improvements). */
  nextBests: Record<string, Record<string, number>>;
}

export interface RecapInput {
  template: SessionTemplate;
  timeline: Timeline;
  mode: ScoringMode;
  roster: Roster;
  /** block → athlete → tally. */
  tallies: ReadonlyMap<number, ReadonlyMap<string, Tally>>;
  bests: Bests;
  /** The last rotation step (numbered through the session) the session reached: a session ended early has fewer. */
  lastVisit: number;
}

/** The station an athlete was at for a block. */
export function stationForBlock(tl: Timeline, roster: Roster, athleteId: string, block: number): number | null {
  const b = tl.blocks[block];
  if (!b) return null;
  if (b.stationIdx !== null) return b.stationIdx;
  const seat = roster.seats.find((s) => s.athleteId === athleteId);
  const part = tl.parts[b.part];
  return seat && part ? part.offset + stationFor(seat.slot, b.step, part.stations) : null;
}

export function blockEntries(i: Pick<RecapInput, 'timeline' | 'roster' | 'tallies'>, block: number): BlockEntry[] {
  const out: BlockEntry[] = [];
  for (const [athleteId, tally] of i.tallies.get(block) ?? []) {
    const stationIdx = stationForBlock(i.timeline, i.roster, athleteId, block);
    if (stationIdx !== null && (i.timeline.counts[stationIdx] || i.timeline.measured[stationIdx])) out.push({ athleteId, stationIdx, tally });
  }
  return out;
}

export function attendanceOf(roster: Roster, lastVisit: number): RecapAttendance[] {
  const of = lastVisit + 1;
  return roster.seats.map((s) => {
    const visits = s.seen.filter((v) => v <= lastVisit).length;
    const late = s.joinedVisit > 0;
    const gone = !s.here || !s.seen.includes(lastVisit);
    const status: AttendanceStatus = visits >= of ? 'full' : late && !gone ? 'late' : !late && gone && visits === Math.max(...s.seen, -1) + 1 ? 'leftEarly' : 'part';
    return { athleteId: s.athleteId, status, visits, of };
  });
}

export function buildRecap(i: RecapInput): Recap {
  const { timeline: tl, mode, roster, bests } = i;
  const t = stationsOf(i.template);
  const ids = roster.seats.map((s) => s.athleteId);
  const all = new Map<number, BlockEntry[]>();
  for (const b of tl.blocks) all.set(b.i, blockEntries(i, b.i));

  const blockWinners: Recap['blockWinners'] = [];
  const marks: RecapMark[] = [];
  const nextBests: Record<string, Record<string, number>> = {};
  for (const [id, m] of Object.entries(bests)) nextBests[id] = { ...m };
  const test: Recap['test'] = [];
  const totals = new Map<string, { reps: number; clean: number }>(ids.map((id) => [id, { reps: 0, clean: 0 }]));

  for (const b of tl.blocks) {
    const entries = all.get(b.i) ?? [];
    if (b.kind !== 'test') {
      const board = blockBoard(mode, t, tl, b.i, entries, bests);
      const first = board.filter((r) => r.place === 1 && (r.points ?? 0) > 0);
      if (first.length) blockWinners.push({ block: b.i, athleteIds: first.map((r) => r.athleteId), points: first[0].points! });
    }
    for (const e of entries) {
      const tot = totals.get(e.athleteId);
      if (tot && tl.counts[e.stationIdx]) { tot.reps += e.tally.reps; tot.clean += e.tally.clean; }
      if (b.kind === 'test') test.push({ athleteId: e.athleteId, stationIdx: e.stationIdx, seconds: b.workSec, tally: e.tally });
      if (e.tally.clean <= 0) continue;
      const key = bestKey(t, e.stationIdx, b.workSec, b.kind);
      const was = bests[e.athleteId]?.[key] ?? null;
      // the best of THIS session at this key so far (a station is visited once a round)
      const soFar = marks.find((m) => m.athleteId === e.athleteId && m.stationIdx === e.stationIdx && m.kind === b.kind);
      if (was !== null && e.tally.clean <= was) continue;
      if (soFar) { if (e.tally.clean > soFar.clean) soFar.clean = e.tally.clean; }
      else marks.push({ athleteId: e.athleteId, stationIdx: e.stationIdx, kind: b.kind, clean: e.tally.clean, was });
      (nextBests[e.athleteId] ??= {})[key] = Math.max(nextBests[e.athleteId][key] ?? 0, e.tally.clean);
    }
  }

  const stationWinners: Recap['stationWinners'] = [];
  tl.measured.forEach((yes, stationIdx) => {
    if (!yes) return;
    const best = new Map<string, number>();
    for (const b of tl.blocks) if (b.kind === 'station') for (const e of all.get(b.i) ?? []) if (e.stationIdx === stationIdx) best.set(e.athleteId, Math.max(best.get(e.athleteId) ?? 0, e.tally.clean));
    const value = Math.max(0, ...best.values());
    if (value > 0) stationWinners.push({ stationIdx, athleteIds: ids.filter((id) => best.get(id) === value), value });
  });

  return {
    templateId: i.template.id,
    mode,
    standings: standings(mode, t, tl, all, bests, ids, i.template.standings),
    blockWinners,
    stationWinners,
    bests: marks.filter((m) => m.was !== null),
    firstMarks: marks.filter((m) => m.was === null),
    test,
    attendance: attendanceOf(roster, i.lastVisit),
    totals: ids.map((athleteId) => ({ athleteId, ...totals.get(athleteId)! })),
    nextBests,
  };
}
