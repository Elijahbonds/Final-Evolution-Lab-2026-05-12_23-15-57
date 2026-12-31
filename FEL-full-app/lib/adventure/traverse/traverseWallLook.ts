/**
 * WHAT THE WALL-RUN LOOKS LIKE, AS A PURE CHOICE (quality wave 13; the wall-run is traverseWallRun.ts, wave 10, which shipped with
 * no pose: the body showed the sim's own falling clip while it ran along a wall).
 *
 * The library has NO wall-run clip in the open world's scope (checked: the only clips named for a wall are the exercise set's).
 * So, as traverseLook.ts does for the climb and the vault, the move borrows the nearest thing: the free-runner's sprint, looped,
 * for as long as the feet are on the wall. The wall-jump and the fall after a run are left to the movement view's own air clips.
 * Nothing here spins or flips (owner rule, 2026-12-17). A real wall-run clip, leaning into the wall, is an art ask.
 *
 * Pure: no Babylon. Only used when traverse.wallRun is on.
 */

import type { TraverseClip } from './traverseLook';
import { traverseClip } from './traverseLook';
import type { WallRunState } from './traverseWallRun';

export const WALL_RUN_CLIP = 'freerun_sprint';
/** The cross-fade into the run and out of it (s). assumption: unseen. */
export const WALL_RUN_FADE_SEC = 0.06;

/** The clip the wall-run wants now, written into `out`; null when the body is not on a wall. */
export function wallRunClipFor(wr: Readonly<Pick<WallRunState, 'on'>> | null | undefined, out: TraverseClip = traverseClip()): TraverseClip | null {
  if (!wr || !wr.on) return null;
  out.clip = WALL_RUN_CLIP; out.loop = true; out.fadeSec = WALL_RUN_FADE_SEC;
  return out;
}
