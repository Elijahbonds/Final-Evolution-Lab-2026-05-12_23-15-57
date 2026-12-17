/**
 * GARDEN EXHIBITIONS, slice 5 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.5): a cosmetic run between the garden's creatures on a fixed
 * course — out across the plaza, round the sand pit, past the climb wall's foot, along the pond's bank and home. The result comes from
 * the creatures' stats and the course alone: no luck roll, no currency, no XP, no item. A win adds a ribbon to the partner's card
 * (`sanctuary.ribbons`, a story flag), and that is all. `[PLACEHOLDER]` "Garden run".
 *
 * lane/sanctuary-finish (2026-12-17; owner: "Let's finish everything that's specced"): the run ON SCREEN, behind
 * sanctuary.exhibitionsOn. What this file adds to the model, all pure:
 *   raceMarks / trackAt   where a runner is at a race time: leg by leg along the course, in its own lane, at the pace runTime gives it
 *                         (the same arithmetic, so the runner the screen shows crossing the line first is the race's winner)
 *   runnerOf              a garden creature's runner: your partner's own attributes, a resident's species start, a visitor's baseline
 *   GardenRun             the run's clock: to the start line (gather) → 3, 2, 1 (count) → the run → done (the finish order)
 * The mode (lib/babylon/modes/SanctuaryMode.ts) moves the bodies there and writes the ribbon; the page draws the banner.
 *
 * Pure: no Babylon, no clock, no Math.random.
 */

import type { AdventureSave, PartnerDef } from '@/lib/babylon/adventure/contracts';
import { SPECIES } from '@/lib/babylon/core/EvolutionGarden';
import type { PrqAttr } from '@/lib/prq';
import { creatureCanStand } from './layout';
import type { Dweller, Shape } from './roster';

/** sanctuary.exhibitionsOn: 1 = the partner's card offers a Garden run and the race runs on screen; 0 = no race (as before). */
export const SANCTUARY_EXHIBITIONS_ON = 1;   // lane/sanctuary-finish 2026-12-17: 0 → 1, measured inside the `sanctuary` phone row both ways (docs/FEEL-PANEL.md "sanctuary-finish")
export const RACE_LABEL = '[PLACEHOLDER] Garden run';
export const RIBBONS_FLAG = 'sanctuary.ribbons';

/** The course: the plaza, round the sand pit, the climb wall's foot, the pond's bank, home (m). Every point of every leg is open ground
 *  (lane/sanctuary-finish: two bends added, by the climb wall's fruit tree and past the plaza's basket, so no leg runs through a trunk
 *  or the basket; the race is decided by the same rule). */
export const COURSE: readonly (readonly [number, number])[] = [[0, -9], [-11, -8], [-18, -11], [-12, 5], [6, 4], [14, -4], [13.5, 2], [10, 9], [2, 8], [2.6, 0], [0, -9]];
/** Turns slow a runner by (1 − agility/100) × this per radian of turn. */
export const CORNER_COST = 0.35;
/** Endurance: past this fraction of the course a runner with low endurance tires. */
export const TIRE_FROM = 0.6;
const SHAPE_RUN: Readonly<Record<Shape, number>> = { quad: 4.2, strider: 4.8, round: 3.0, person: 4.5 };

export interface Runner { id: string; shape: Shape; attrs: Partial<Record<PrqAttr, number>> }
export interface RaceResult { order: string[]; times: Record<string, number> }

const stat = (r: Runner, k: PrqAttr): number => Math.max(0, Math.min(100, r.attrs[k] ?? 30));

/** The time (s) a runner reaches each point of the course: marks[0] = 0, the last = its finish. A corner's cost is paid on the leg
 *  after it (a slower start out of the bend, never a stop). The arithmetic is runTime's, step for step. */
export function raceMarks(r: Runner): number[] {
  const top = SHAPE_RUN[r.shape] * (0.8 + 0.4 * stat(r, 'speed') / 100);
  let total = 0, len = 0, done = 0;
  for (let i = 1; i < COURSE.length; i++) len += Math.hypot(COURSE[i][0] - COURSE[i - 1][0], COURSE[i][1] - COURSE[i - 1][1]);
  const marks = [0];
  for (let i = 1; i < COURSE.length; i++) {
    const [ax, az] = COURSE[i - 1], [bx, bz] = COURSE[i];
    const d = Math.hypot(bx - ax, bz - az);
    const tired = done / len > TIRE_FROM ? 1 - 0.25 * (1 - stat(r, 'endurance') / 100) : 1;
    total += d / (top * tired);
    marks.push(total);
    if (i + 1 < COURSE.length) {
      const [cx, cz] = COURSE[i + 1];
      let turn = Math.abs(Math.atan2(cx - bx, cz - bz) - Math.atan2(bx - ax, bz - az));
      if (turn > Math.PI) turn = 2 * Math.PI - turn;
      total += turn * CORNER_COST * (1 - stat(r, 'agility') / 100);
    }
    done += d;
  }
  return marks;
}

/** One runner's time on the course (s): leg by leg, its speed from its body and its speed stat, its corners from its agility, its
 *  last stretch from its endurance. */
export function runTime(r: Runner): number {
  const m = raceMarks(r);
  return Math.round(m[m.length - 1] * 1000) / 1000;
}

/** The race: every runner's time, fastest first (a tie goes by id, so it never depends on luck or order). */
export function race(runners: readonly Runner[]): RaceResult {
  const times: Record<string, number> = {};
  for (const r of runners) times[r.id] = runTime(r);
  return { order: [...runners].map((r) => r.id).sort((a, b) => times[a] - times[b] || a.localeCompare(b)), times };
}

export function readRibbons(save: Pick<AdventureSave, 'story'>): number {
  const v = save.story.flags[RIBBONS_FLAG];
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(999, Math.floor(v)) : 0;
}
/** A win's ribbon: the save's only change. */
export function withRibbon(save: AdventureSave): AdventureSave {
  return { ...save, story: { ...save.story, flags: { ...save.story.flags, [RIBBONS_FLAG]: readRibbons(save) + 1 } } };
}

// ── lane/sanctuary-finish: the run on screen ──────────────────────────────────────────────────────────────────────────────────

/** The lanes are this far apart (m); runner k of n runs (k − (n − 1)/2) lanes right of the course's line. [TUNE] */
export const RACE_LANE_M = 0.6;
/** At most this long walking to the start line (s); a runner still on its way then is placed on its mark. [TUNE] */
export const RACE_GATHER_MAX_SEC = 8;
/** The count before the off: 3, 2, 1 (s). [TUNE] */
export const RACE_COUNT_SEC = 3;
/** After the last runner finishes, the finish order stays up this long before the run is done (s). [TUNE] */
export const RACE_FINISH_HOLD_SEC = 1.5;

const legLen = (i: number): number => Math.hypot(COURSE[i][0] - COURSE[i - 1][0], COURSE[i][1] - COURSE[i - 1][1]);
/** Metres along the course to each of its points. */
const AT_M: readonly number[] = COURSE.map((_, i) => { let l = 0; for (let k = 1; k <= i; k++) l += legLen(k); return l; });
/** The course's length (m). */
export const COURSE_M = AT_M[AT_M.length - 1];

/** Each leg's unit direction, and each course point's mitred normal (the mean of its two legs' right-hand normals), so a lane bends
 *  round a corner without a jump. */
const LEG_DIR: readonly (readonly [number, number])[] = COURSE.slice(1).map(([bx, bz], i) => { const [ax, az] = COURSE[i]; const d = Math.hypot(bx - ax, bz - az); return [(bx - ax) / d, (bz - az) / d] as const; });
const legNormal = (i: number): readonly [number, number] => [LEG_DIR[i][1], -LEG_DIR[i][0]];
const POINT_NORMAL: readonly (readonly [number, number])[] = COURSE.map((_, i) => {
  if (i === 0) return legNormal(0);
  if (i === COURSE.length - 1) return legNormal(i - 1);
  const [ax, az] = legNormal(i - 1), [bx, bz] = legNormal(i);
  const l = Math.hypot(ax + bx, az + bz) || 1;
  return [(ax + bx) / l, (az + bz) / l] as const;
});

/** A lane's offset (m) for runner k of n. */
export function laneOffset(k: number, n: number): number { return (k - (n - 1) / 2) * RACE_LANE_M; }

/** A point of the course `m` metres along it: on the line, with the lane normal there (eased from one course point's mitred normal to
 *  the next along each leg) and the leg it is on. */
function courseAt(m: number): { x: number; z: number; nx: number; nz: number; i: number } {
  const last = COURSE.length - 1;
  const mm = Math.max(0, Math.min(COURSE_M, m));
  let i = 1;
  while (i < last && mm > AT_M[i]) i++;
  const k = Math.max(0, Math.min(1, (mm - AT_M[i - 1]) / legLen(i)));
  const [ax, az] = COURSE[i - 1], [bx, bz] = COURSE[i];
  const [n0x, n0z] = POINT_NORMAL[i - 1], [n1x, n1z] = POINT_NORMAL[i];
  let nx = n0x + (n1x - n0x) * k, nz = n0z + (n1z - n0z) * k;
  const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
  return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, nx, nz, i };
}

/** A lane's reach profile: how far into its lane (0..1 of its offset) a runner may be at each 10 cm of the course. Where the full lane
 *  would cross what a creature cannot stand on (a trunk, the basket, the pond's bank) the runner squeezes toward the course's line,
 *  which is open ground everywhere; the squeeze is a slide (at most SQUEEZE_PER_M of the lane per metre run), never a jump. Every reach
 *  is open ground all the way from the line, so a narrower one is open too. Built once per lane offset. */
const REACH_STEP_M = 0.1, REACH_K = 0.05, SQUEEZE_PER_M = 0.6;
const reachCache = new Map<number, Float32Array>();
function laneReach(off: number): Float32Array {
  const hit = reachCache.get(off);
  if (hit) return hit;
  const n = Math.ceil(COURSE_M / REACH_STEP_M) + 1;
  const r = new Float32Array(n);
  for (let j = 0; j < n; j++) {
    const p = courseAt(j * REACH_STEP_M);
    let k = 0;
    for (let kk = REACH_K; kk <= 1 + 1e-9; kk += REACH_K) { if (!creatureCanStand(p.x + p.nx * off * kk, p.z + p.nz * off * kk)) break; k = kk; }
    r[j] = Math.min(1, k);
  }
  const slide = SQUEEZE_PER_M * REACH_STEP_M;
  for (let j = 1; j < n; j++) r[j] = Math.min(r[j], r[j - 1] + slide);
  for (let j = n - 2; j >= 0; j--) r[j] = Math.min(r[j], r[j + 1] + slide);
  reachCache.set(off, r);
  return r;
}

/** Where a runner `m` metres along the course is drawn, in the lane `off` metres right of the line. */
function inLaneAt(m: number, off: number): { x: number; z: number; i: number } {
  const p = courseAt(m);
  if (off === 0) return { x: p.x, z: p.z, i: p.i };
  const r = laneReach(off), f = Math.max(0, Math.min(COURSE_M, m)) / REACH_STEP_M, j = Math.min(r.length - 1, Math.floor(f));
  let k = Math.min(r[Math.max(0, j - 1)], r[j], r[Math.min(r.length - 1, j + 1)], r[Math.min(r.length - 1, j + 2)]);   // the narrowest near by
  while (k > 0 && !creatureCanStand(p.x + p.nx * off * k, p.z + p.nz * off * k)) k = Math.max(0, k - REACH_K);   // a corner between samples
  return { x: p.x + p.nx * off * k, z: p.z + p.nz * off * k, i: p.i };
}

export interface RacePose { x: number; z: number; yaw: number; speed: number; finished: boolean; /** metres along the course */ m: number }

/** Where a runner is `t` seconds after the off (its marks from raceMarks), in the lane `off` metres right of the line. Before the off it
 *  stands on the line; after its finish it stands on the line, in its lane. */
export function trackAt(marks: readonly number[], off: number, t: number): RacePose {
  const last = COURSE.length - 1;
  if (t <= 0 || t >= marks[last]) {
    const end = t > 0, m = end ? COURSE_M : 0;
    const [ux, uz] = LEG_DIR[end ? last - 1 : 0];
    const p = inLaneAt(m, off);
    return { x: p.x, z: p.z, yaw: Math.atan2(ux, uz), speed: 0, finished: end, m };
  }
  let i = 1;
  while (i < last && t > marks[i]) i++;
  const span = Math.max(1e-6, marks[i] - marks[i - 1]);
  const m = AT_M[i - 1] + legLen(i) * Math.max(0, Math.min(1, (t - marks[i - 1]) / span));
  const p = inLaneAt(m, off);
  const [ux, uz] = LEG_DIR[i - 1];
  return { x: p.x, z: p.z, yaw: Math.atan2(ux, uz), speed: legLen(i) / span, finished: false, m };
}

/** Where runner k of n waits for the off: on the line in its lane, facing up the first leg (where the run's first frame has it). */
export function startSlot(k: number, n: number): { x: number; z: number; yaw: number } {
  const p = trackAt([0, 1], laneOffset(k, n), 0);
  return { x: p.x, z: p.z, yaw: p.yaw };
}

/** The start (and finish) line for n lanes: its middle, its yaw (the line runs across the first leg), and its length (m). */
export function startLine(n: number): { x: number; z: number; yaw: number; length: number } {
  const [nx, nz] = POINT_NORMAL[0];
  return { x: COURSE[0][0], z: COURSE[0][1], yaw: Math.atan2(nx, nz), length: Math.max(2, n * RACE_LANE_M + 0.8) };
}

/** A Garden species' start (the Garden's Companion rule: 30 each, its species' base stats over them; 30 is stat()'s default). */
function speciesStart(id: string | null): Partial<Record<PrqAttr, number>> {
  const sp = id ? SPECIES.find((s) => s.id === id) : null;
  return sp ? { ...(sp.baseStats as Partial<Record<PrqAttr, number>>) } : {};
}

/** A garden creature's runner: your partner runs on its own attributes (care trains them), a resident on its species' start, a visitor
 *  on the baseline (30). Its body sets its pace (runTime). */
export function runnerOf(d: Dweller, partner: PartnerDef | null): Runner {
  const attrs = d.kind === 'partner' && partner ? { ...partner.attrs } : d.kind === 'resident' ? speciesStart(d.speciesId) : {};
  return { id: d.id, shape: d.shape, attrs };
}

export type RunPhase = 'gather' | 'count' | 'run' | 'done';

/**
 * One Garden run, from the call to the start line to the finish order. The order is decided when it is made (race()); the clock only
 * plays it out. Step it with the frame's dt and whether every runner has reached its mark.
 */
export class GardenRun {
  readonly result: RaceResult;
  readonly ids: readonly string[];
  private readonly marks = new Map<string, number[]>();
  private readonly lanes = new Map<string, number>();
  phase: RunPhase = 'gather';
  /** Seconds in this phase. */
  t = 0;
  /** The slowest finish (s after the off). */
  readonly last: number;

  constructor(runners: readonly Runner[]) {
    this.result = race(runners);
    this.ids = runners.map((r) => r.id);
    runners.forEach((r, k) => { this.marks.set(r.id, raceMarks(r)); this.lanes.set(r.id, laneOffset(k, runners.length)); });
    this.last = Math.max(0, ...runners.map((r) => this.result.times[r.id]));
  }

  slot(id: string): { x: number; z: number; yaw: number } { return startSlot(this.ids.indexOf(id), this.ids.length); }

  step(dt: number, gathered: boolean): void {
    this.t += dt;
    if (this.phase === 'gather' && (gathered || this.t >= RACE_GATHER_MAX_SEC)) { this.phase = 'count'; this.t = 0; }
    else if (this.phase === 'count' && this.t >= RACE_COUNT_SEC) { this.phase = 'run'; this.t = 0; }
    else if (this.phase === 'run' && this.t >= this.last + RACE_FINISH_HOLD_SEC) { this.phase = 'done'; this.t = 0; }
  }

  /** 3, 2, 1 while counting; else 0. */
  count(): number { return this.phase === 'count' ? Math.max(1, Math.ceil(RACE_COUNT_SEC - this.t)) : 0; }

  /** Where a runner is now: on its mark before the off, on the course during the run, in its lane on the line once finished. */
  pose(id: string): RacePose {
    const marks = this.marks.get(id), off = this.lanes.get(id) ?? 0;
    if (!marks) return { x: 0, z: 0, yaw: 0, speed: 0, finished: false, m: 0 };
    if (this.phase === 'gather' || this.phase === 'count') return { ...this.slot(id), speed: 0, finished: false, m: 0 };
    return trackAt(marks, off, this.phase === 'done' ? Infinity : this.t);
  }

  /** The order now: the finished in their finish order, then the rest by how far along they are (ties by the final order). */
  standings(): string[] {
    const rank = new Map(this.result.order.map((id, i) => [id, i]));
    const p = new Map(this.ids.map((id) => [id, this.pose(id)]));
    return [...this.ids].sort((a, b) => {
      const pa = p.get(a)!, pb = p.get(b)!;
      if (pa.finished !== pb.finished) return pa.finished ? -1 : 1;
      if (!pa.finished && Math.abs(pa.m - pb.m) > 1e-6) return pb.m - pa.m;
      return rank.get(a)! - rank.get(b)!;
    });
  }
}
