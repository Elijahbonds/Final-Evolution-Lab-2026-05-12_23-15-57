/**
 * THE WALL-RUN, AS A PURE MODEL (quality wave 10; ledger pass 12, audit Phase 11: "parkour"). Pass 12 built the climb, the vault,
 * the super-jump and the hover board and noted "no wall-run". This is it, in the kit's own terms: no Babylon, no clock, no
 * Math.random; the same inputs give the same run. The adapter is traverseHook.ts.
 *
 *   wall-run    in the air, moving fast enough, with a tall face close beside the body and the stick held: the body runs along the
 *               face, level at first and sinking faster the longer it lasts, for at most a set time. It ends when the time is up,
 *               the wall ends, something blocks the way, the ground comes up, or the stick is let go; the body then falls on.
 *   wall-jump   JUMP during a wall-run: off the wall, away from it and on along it, with a small rise.
 *
 * WHAT CANNOT HAPPEN (traverseWallRun.test.ts):
 *   · a wall-run never gains height: every step is level or down;
 *   · one wall-run an airtime: it is spent until the feet are on the ground again, so walls cannot be chained upward;
 *   · the wall-jump's rise is capped (wallJumpApexM), so one airtime gains at most the kit's own cap plus that (`wallRunGainCap`);
 *   · the body is never put inside a face, on the world's edge, over a void or outside the bounds: every step is checked with the
 *     kit's own `freeAt`, and the kit's solid rule (`clampAir`) still runs after the wall-jump's air step.
 *
 * `traverse.wallRun` ships 0: nothing here is mounted and the open world's player moves exactly as before. Every number is an
 * `assumption:`; nobody has played it.
 */

import { feel } from '@/lib/feel-panel/feel';
import { freeAt, inBounds, type TVec3, type TraverseWorld } from './traverseModel';

/** traverse.wallRun: 1 = run along a wall in the air, and jump off it (new, unplayed); 0 = none, as before. */
export const TRAVERSE_WALL_RUN = 0;

// ── the numbers (assumption: every one) ─────────────────────────────────────────────────────────────────────────────────────
/** The body has to be moving at least this fast over the ground to take a wall (m/s), and its run along it is held under the cap. */
export const WALL_RUN_MIN_SPEED = 5;
export const WALL_RUN_MAX_SPEED = 11;
/** How close beside the body the face has to be (m), and how tall above the feet (m) for it to count as a wall. */
export const WALL_RUN_REACH_M = 0.7;
export const WALL_RUN_MIN_WALL_M = 1.2;
/** The wall has to go on at least this far ahead for a run to start (m). */
export const WALL_RUN_AHEAD_M = 1;
/** The longest a wall-run lasts (s), its sink at the start and at the end (m/s, down). */
export const WALL_RUN_MAX_SEC = 0.9;
export const WALL_RUN_SINK_START = 0.2;
export const WALL_RUN_SINK_END = 2.6;
/** A wall is not taken on the way up faster than this (m/s): it is caught near the top of a jump or on the way down. */
export const WALL_RUN_MAX_RISE_VY = 3.5;
/** The wall-jump: how high it rises above where it left the wall (m), its push away from the wall (m/s), and how much of the run's
 *  pace it keeps along the wall. */
export const WALL_JUMP_APEX_M = 1;
export const WALL_JUMP_PUSH_MPS = 4.5;
export const WALL_JUMP_KEEP = 0.85;

export interface WallRunTune {
  minSpeed: number; maxSpeed: number; reachM: number; minWallM: number; aheadM: number;
  maxSec: number; sinkStart: number; sinkEnd: number; maxRiseVy: number;
  wallJumpApexM: number; wallJumpPushMps: number; wallJumpKeep: number;
  /** The movement sim's gravity (read from its params, never retuned here) and the air's reading of a face (the kit's air step). */
  gravity: number; stepUp: number;
}

export function defaultWallRunTune(sim: { gravity: number; airStepM: number }): WallRunTune {
  return {
    minSpeed: WALL_RUN_MIN_SPEED, maxSpeed: WALL_RUN_MAX_SPEED, reachM: WALL_RUN_REACH_M, minWallM: WALL_RUN_MIN_WALL_M, aheadM: WALL_RUN_AHEAD_M,
    maxSec: WALL_RUN_MAX_SEC, sinkStart: WALL_RUN_SINK_START, sinkEnd: WALL_RUN_SINK_END, maxRiseVy: WALL_RUN_MAX_RISE_VY,
    wallJumpApexM: WALL_JUMP_APEX_M, wallJumpPushMps: WALL_JUMP_PUSH_MPS, wallJumpKeep: WALL_JUMP_KEEP,
    gravity: sim.gravity, stepUp: sim.airStepM,
  };
}

/** The switch as the knob has it (0 for everyone: `feel` returns the shipped constant). */
export const wallRunOn = (): boolean => feel('traverse.wallRun', TRAVERSE_WALL_RUN) >= 0.5;

/** The numbers as the knobs have them now (read once per game load by traverseMount). */
export function wallRunTune(sim: { gravity: number; airStepM: number }): WallRunTune {
  const t = defaultWallRunTune(sim);
  t.maxSec = Math.max(0.1, feel('traverse.wallRunSec', WALL_RUN_MAX_SEC));
  t.wallJumpApexM = Math.max(0, feel('traverse.wallJumpApexM', WALL_JUMP_APEX_M));
  return t;
}

export interface WallRunState {
  on: boolean;
  /** Spent this airtime: no second wall until the feet are on the ground again. */
  used: boolean;
  /** The run's direction along the wall (unit), the wall's side of the body (unit, pointing AT the wall), and the heading. */
  dirX: number; dirZ: number; sideX: number; sideZ: number; yaw: number;
  /** Seconds into the run, and its pace (m/s). */
  t: number; speed: number;
  /** How many wall-runs have started and how many wall-jumps were taken (tests; the view's cue). */
  runs: number; wallJumps: number;
}
export const newWallRunState = (): WallRunState => ({ on: false, used: false, dirX: 0, dirZ: 1, sideX: 1, sideZ: 0, yaw: 0, t: 0, speed: 0, runs: 0, wallJumps: 0 });

const PROBE = 0.1;

/** How far to the side (along the unit (sx, sz)) the nearest wall is from a body with its feet at `y`, or -1: a face at least
 *  `minWallM` above the feet, inside the world, not its edge, with nothing lower but still solid in the way. */
export function wallBeside(w: TraverseWorld, t: Pick<WallRunTune, 'reachM' | 'minWallM' | 'stepUp'>, x: number, y: number, z: number, sx: number, sz: number): number {
  for (let d = PROBE; d <= t.reachM + 1e-9; d += PROBE) {
    const qx = x + sx * d, qz = z + sz * d;
    if (!inBounds(w, qx, qz)) return -1;
    const g = w.groundY(qx, qz);
    if (g === null || w.edge(qx, qz)) return -1;      // a void or the world's edge is never a wall to run
    if (g - y >= t.minWallM) return d;
    if (g - y > t.stepUp) return -1;                  // a low kerb or a short box: not a wall, and in the way of one
  }
  return -1;
}

/**
 * Plan a wall-run for a body in the air at `pos` moving at `vel`. A wall close beside it (either side, the nearer one), tall
 * enough, that goes on ahead; the way ahead free; fast enough; not rising fast; not spent this airtime. Fills the state and returns
 * true; the state is untouched on false.
 */
export function planWallRun(w: TraverseWorld, t: WallRunTune, pos: TVec3, vel: TVec3, s: WallRunState): boolean {
  if (s.on || s.used) return false;
  const sp = Math.hypot(vel.x, vel.z);
  if (sp < t.minSpeed - 1e-9 || vel.y > t.maxRiseVy) return false;
  const fx = vel.x / sp, fz = vel.z / sp;
  let best = -1, bx = 0, bz = 0;
  for (const sign of [1, -1]) {
    const sx = fz * sign, sz = -fx * sign;
    const d = wallBeside(w, t, pos.x, pos.y, pos.z, sx, sz);
    if (d < 0 || (best >= 0 && d >= best)) continue;
    // the wall goes on ahead, and the way along it is free
    if (wallBeside(w, t, pos.x + fx * t.aheadM, pos.y, pos.z + fz * t.aheadM, sx, sz) < 0) continue;
    if (!freeAt(w, t, pos.x + fx * t.aheadM, pos.z + fz * t.aheadM, pos.y)) continue;
    best = d; bx = sx; bz = sz;
  }
  if (best < 0) return false;
  s.on = true; s.used = true; s.t = 0;
  s.dirX = fx; s.dirZ = fz; s.sideX = bx; s.sideZ = bz;
  s.yaw = Math.atan2(fx, fz);
  s.speed = Math.min(t.maxSpeed, Math.max(t.minSpeed, sp));
  s.runs++;
  return true;
}

/** The run's sink at `sec` seconds in (m/s, a positive number going down): eases from the start's to the end's. */
export function wallRunSink(t: Pick<WallRunTune, 'maxSec' | 'sinkStart' | 'sinkEnd'>, sec: number): number {
  const u = Math.min(1, Math.max(0, sec / Math.max(1e-6, t.maxSec)));
  return t.sinkStart + (t.sinkEnd - t.sinkStart) * u * u;
}

/**
 * One step of a wall-run under way. Moves the body along the wall and down by the sink, and writes its velocity. Returns true
 * while the run goes on. On false the run has ENDED before moving this step (time up, the wall gone, the way blocked, the ground
 * reached, the stick let go): the body is where it was, its velocity is the run's (along the wall, sinking), and it is the
 * caller's to let fall.
 */
export function stepWallRun(w: TraverseWorld, t: WallRunTune, s: WallRunState, pos: TVec3, vel: TVec3, dt: number, held: boolean): boolean {
  if (!s.on) return false;
  const sink = wallRunSink(t, s.t);
  const end = (): boolean => { s.on = false; vel.x = s.dirX * s.speed; vel.z = s.dirZ * s.speed; vel.y = -sink; return false; };
  if (!held || s.t >= t.maxSec - 1e-9) return end();
  const nx = pos.x + s.dirX * s.speed * dt, nz = pos.z + s.dirZ * s.speed * dt, ny = pos.y - sink * dt;
  if (!freeAt(w, t, nx, nz, ny)) return end();                                 // a face, a void, the edge or the bounds ahead
  const g = w.groundY(nx, nz);
  if (g === null || ny <= g + 1e-6) return end();                              // the ground has come up: the sim lands it
  if (wallBeside(w, t, nx, ny, nz, s.sideX, s.sideZ) < 0) return end();        // the wall has ended
  pos.x = nx; pos.y = ny; pos.z = nz;
  vel.x = s.dirX * s.speed; vel.y = -sink; vel.z = s.dirZ * s.speed;
  s.t += dt;
  return true;
}

/** The take-off speed (m/s, up) of the wall-jump: √(2 g apex). */
export const wallJumpVy = (t: Pick<WallRunTune, 'gravity' | 'wallJumpApexM'>): number => Math.sqrt(2 * t.gravity * Math.max(0, t.wallJumpApexM));

/** Jump off the wall: the run ends, and the velocity is on along the wall (a share of the pace), away from it, and up. The wall
 *  stays spent for this airtime. */
export function wallJump(t: WallRunTune, s: WallRunState, vel: TVec3): void {
  if (!s.on) return;
  s.on = false;
  vel.x = s.dirX * s.speed * t.wallJumpKeep - s.sideX * t.wallJumpPushMps;
  vel.z = s.dirZ * s.speed * t.wallJumpKeep - s.sideZ * t.wallJumpPushMps;
  vel.y = wallJumpVy(t);
  s.yaw = Math.atan2(vel.x, vel.z);
  s.wallJumps++;
}

/** The feet are on the ground again: the next airtime may take a wall. */
export function wallRunLanded(s: WallRunState): void { s.on = false; s.used = false; }

/** How much the wall-run adds to the most one airtime can lift the feet (m): the wall-jump's rise, once. (The run itself only
 *  sinks, and only one is allowed an airtime.) Add it to traverseModel.airGainCap. */
export const wallRunGainCap = (t: Pick<WallRunTune, 'wallJumpApexM'>): number => Math.max(0, t.wallJumpApexM);
