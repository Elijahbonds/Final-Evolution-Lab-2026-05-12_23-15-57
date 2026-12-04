// The point a body's head is turned to watch, as the PostureLayer drives it (art-p1, 2026-12-04). In the hoops modes the posture layer
// "owns the eyes" (OneVOneMode/ThreePointMode stand SecondaryMotion's head-look down), so the eyes' gaze (creator/eyes/eyeLife.ts) reads
// the posture's target here when SecondaryMotion has none. One Vector3 per skeleton, rewritten in place each frame; null when the
// layer's eyes weight is off. Pure bookkeeping: nothing here moves a bone.
import { Vector3 } from '@babylonjs/core';
import type { Skeleton } from '@babylonjs/core';

const gaze = new WeakMap<Skeleton, { at: Vector3; on: boolean }>();

/** The posture layer's eyes target for this frame (null = none). */
export function setPostureGaze(sk: Skeleton, at: Vector3 | null): void {
  let g = gaze.get(sk);
  if (!g) { if (!at) return; g = { at: new Vector3(), on: false }; gaze.set(sk, g); }
  if (at) { g.at.copyFrom(at); g.on = true; } else g.on = false;
}

/** What the posture layer last turned this body's head to watch, or null. */
export function postureGazeOf(sk: Skeleton): Vector3 | null {
  const g = gaze.get(sk);
  return g?.on ? g.at : null;
}
