// lane/rig-bar-drop: a dunked ball leaves the net straight down with a small drift TOWARD the court (core/NetExit), which is where the dunker comes down from the rim: it bounced under him and came up through his body
// (measured in the 1v1, 2026-12-26: 7 to 9 frames, up to 24 cm deep; 17 cm clear with this). Here the same ball, at the same speeds, drifts to the other side of the ring from the nearest body, turned a little to the side with more room (and so past the post).
// Only a MADE dunk's ball asks: no board is live, nobody picks it up, the points are already given. `hoops.madeBallClear` 0 = as before.
import type { Skeleton, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { findBone } from '../anim/boneLookup';

export const MADE_BALL_CLEAR = 0;
/** How far from straight away the ball drifts (deg): `assumption:` by eye, wide enough to pass the post behind the board. */
export const MADE_BALL_SIDE_DEG = 40;
export interface FloorPoint { x: number; z: number }

/** The way (unit, planar) a made ball drifts so that it leaves the nearest body behind; undefined with nobody there (the net's own way). */
export function madeBallWay(rim: FloorPoint, bodies: readonly FloorPoint[]): FloorPoint | undefined {
  const near = bodies.map((b) => ({ x: b.x - rim.x, z: b.z - rim.z })).filter((b) => Math.hypot(b.x, b.z) < 1.5).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  if (!near.length) return undefined;
  const l = Math.hypot(near[0].x, near[0].z), a = l > 0.02 ? { x: -near[0].x / l, z: -near[0].z / l } : { x: 0, z: -1 }, r = (MADE_BALL_SIDE_DEG * Math.PI) / 180;
  const ways = [r, -r].map((q) => ({ x: a.x * Math.cos(q) - a.z * Math.sin(q), z: a.x * Math.sin(q) + a.z * Math.cos(q) }));
  const room = (w: FloorPoint): number => Math.min(9, ...near.slice(1).map((b) => Math.hypot(b.x - w.x, b.z - w.z)));
  const more = room(ways[1]) - room(ways[0]); if (Math.abs(more) > 0.05) return more > 0 ? ways[1] : ways[0];
  return Math.max(0, -ways[1].z) < Math.max(0, -ways[0].z) ? ways[1] : ways[0];   // the post stands behind the board (-z)
}

/** The modes' word: the hips on the screen (a hanging body is off its root). undefined with the knob at 0, and with nobody in the finger body's hang (rimReach `felOnRim`), which is the one that lands further out:
 *  a dunker in the old hang comes down on the other side, where the ball passed 12 cm clear of him and this way would graze his leg (measured in the 1v1). */
export function madeBallWayPast(rim: FloorPoint, cast: readonly { skeleton: Skeleton; root: TransformNode }[]): FloorPoint | undefined {
  if (feel('hoops.madeBallClear', MADE_BALL_CLEAR) < 0.5 || !cast.some((c) => (c.root.metadata as { felOnRim?: boolean } | null)?.felOnRim)) return undefined;
  return madeBallWay(rim, cast.map((c) => { const h = findBone(c.skeleton, 'Hips')?.getTransformNode(); if (!h) return c.root.position; h.computeWorldMatrix(true); return h.getAbsolutePosition(); }));
}
