// ARENA MOVE — weight in the Physics Arena's feet (gameplay pass, 2026-12-17; owner: "responsive movement, not just 1 speed 1 animation
// but different intensities" and "the physics arena gameplay still feels rough"). Pure: no Babylon.
//
// Every body had ONE acceleration (30 m/s², soccer 28) for a first step, the top of a sprint, a stop and a U-turn, so a full sprint
// came as fast as a jog and turned round like a puck; the court line threw a runner back at 1.5 m/s; a jump pressed a beat before the
// feet landed was lost. Now:
//   · the first step is as quick as before and the top end is built (driveCap)
//   · a stop and a cut cost more the faster he runs
//   · a body sliding or backing up gives a little speed away (directionScale)
//   · a landing is heavy for a moment (ArenaFeet)
//   · he slows INTO the line (softLine)
//   · a press in the air is kept until the feet are down (PressKeep)
// The numbers are new and unfelt: the owner's eye is the judge. Knob arena.moveWeightV1, 0 = the feet before 2026-12-17.

import { feel } from '@/lib/feel-panel/feel';

export const ARENA_MOVE_WEIGHT_V1 = 1;
export const moveWeightOn = (): boolean => feel('arena.moveWeightV1', ARENA_MOVE_WEIGHT_V1) >= 0.5;

/** m/s² at rest, and at a full hoops sprint (6 m/s): building speed, changing line, stopping. */
export const MOVE = { rest: 30, top: 14, turn: 22, brake: 20, fullMps: 6 } as const;
/** After a landing the feet push this share as hard, for this long (s). */
export const LANDING = { share: 0.5, sec: 0.14 } as const;
/** The speed kept moving straight sideways and straight back of where he faces. */
export const DIRECTION = { side: 0.94, back: 0.86 } as const;
/** A press made in the air still counts this long after it (s, the game's clock). */
export const PRESS_KEEP_SEC = 0.16;
/** A runner's outward speed is held to what this brake (m/s²) can stop at the line. */
export const LINE_BRAKE = 16;

/** The ball's height in a dunking hand, over his feet (m). */
export const DUNK_HAND_M = 2.45;

export interface V2 { x: number; z: number }
const mix = (a: number, b: number, t: number): number => a + (b - a) * Math.min(1, Math.max(0, t));

/** The most the feet can change the run this step (m/s²), from the run he has and the run he wants. `rest` scales the family. */
export function driveCap(v: Readonly<V2>, wish: Readonly<V2>, rest: number = MOVE.rest): number {
  const s = Math.hypot(v.x, v.z), w = Math.hypot(wish.x, wish.z), fast = s / MOVE.fullMps, k = rest / MOVE.rest;
  const along = s > 0.2 && w > 0.2 ? (v.x * wish.x + v.z * wish.z) / (s * w) : 1;   // 1 = straight on, -1 = straight back
  const build = mix(MOVE.rest, MOVE.top, fast), turn = mix(MOVE.rest, MOVE.turn, fast), brake = mix(MOVE.rest, MOVE.brake, fast);
  if (w < s * 0.85) return brake * k;
  return (along >= 0 ? mix(turn, build, along) : mix(turn, brake, -along)) * k;
}

/** The one acceleration that stands for the whole change from `v` to `wish` (its middle): what the dribble's push predicts with. */
export const meanCap = (v: Readonly<V2>, wish: Readonly<V2>, rest: number = MOVE.rest): number =>
  driveCap({ x: (v.x + wish.x) / 2, z: (v.z + wish.z) / 2 }, wish, rest);

/** The share of the wish a body keeps moving that way while it faces `yaw` (0 = +z). Forward and the front diagonals keep it all. */
export function directionScale(yaw: number, wish: Readonly<V2>): number {
  const w = Math.hypot(wish.x, wish.z); if (w < 0.2) return 1;
  const c = (Math.sin(yaw) * wish.x + Math.cos(yaw) * wish.z) / w;
  return c >= 0.5 ? 1 : c >= 0 ? mix(DIRECTION.side, 1, c / 0.5) : mix(DIRECTION.side, DIRECTION.back, -c);
}

/** A dunk's take-off: how far from under the ring his feet are when the ball clears it (m), and the most the plant changes his run (m/s). */
export const DUNK_RUN = { under: 0.35, change: 3.2, max: 6.5 } as const;
/**
 * The run a dunk leaves the floor with: straight at the ring, at the pace that has the hand over it as the ball clears it, `riseM` up
 * with a take-off of `vy`. Before it the jump kept the exact run he had, so a press 5 cm late carried him past the ring.
 */
export function dunkRun(p: Readonly<V2>, rim: Readonly<V2>, v: Readonly<V2>, vy: number, riseM: number, g = 9.81): V2 {
  const dx = rim.x - p.x, dz = rim.z - p.z, d = Math.hypot(dx, dz);
  const t = (vy - Math.sqrt(Math.max(0, vy * vy - 2 * g * Math.max(0, riseM)))) / g;
  if (d < 0.05 || t <= 0) return { x: v.x * 0.3, z: v.z * 0.3 };
  const sp = Math.min(DUNK_RUN.max, Math.max(0, d - DUNK_RUN.under) / t);
  const cx = (dx / d) * sp - v.x, cz = (dz / d) * sp - v.z, c = Math.hypot(cx, cz), k = c > DUNK_RUN.change ? DUNK_RUN.change / c : 1;
  return { x: v.x + cx * k, z: v.z + cz * k };
}

export interface Lines { minX: number; maxX: number; minZ: number; maxZ: number }
/** The court's line: a runner's speed toward it is what he can still stop, none at it, and a step back once he is over it. */
export function softLine(p: Readonly<V2>, w: Readonly<V2>, c: Readonly<Lines>): V2 {
  const hold = (pos: number, want: number, lo: number, hi: number): number => {
    if (want === 0) return 0;
    const room = want > 0 ? hi - pos : pos - lo, dir = Math.sign(want);
    if (room < -0.2) return -dir * 0.8;
    return dir * Math.min(Math.abs(want), Math.sqrt(2 * LINE_BRAKE * Math.max(0, room)));
  };
  return { x: hold(p.x, w.x, c.minX, c.maxX), z: hold(p.z, w.z, c.minZ, c.maxZ) };
}

/** One body's feet: heavy for a moment after a landing. */
export class ArenaFeet {
  private air = 0;
  private heavy = 0;
  /** Call once a physics step, before the drive. */
  step(grounded: boolean, h: number): void {
    if (!grounded) { this.air += h; return; }
    if (this.air > 0.12) this.heavy = LANDING.sec;   // a real jump, not a frame lost off the floor
    this.air = 0; this.heavy = Math.max(0, this.heavy - h);
  }
  /** The share of the drive these feet have now. */
  get push(): number { return this.heavy > 0 ? LANDING.share : 1; }
}

/** A press the body could not answer yet, kept for a moment on the game's clock. */
export class PressKeep {
  private at = -Infinity;
  press(t: number): void { this.at = t; }
  clear(): void { this.at = -Infinity; }
  /** True once, if the press is still fresh. */
  take(t: number, keepSec: number = PRESS_KEEP_SEC): boolean { const ok = t - this.at <= keepSec && t >= this.at; if (ok) this.clear(); return ok; }
}
