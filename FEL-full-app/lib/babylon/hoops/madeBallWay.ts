// lane/rig-bar-drop: a dunked ball leaves the net straight down with a small drift TOWARD the court (core/NetExit), which is where the dunker comes down from the rim: it bounced under him and came up through his body
// (measured in the 1v1, 2026-12-26: 7 to 9 frames, up to 24 cm deep; 17 cm clear with this). Here the same ball, at the same speeds, drifts to the other side of the ring from the nearest body, turned a little to the side with more room (and so past the post).
// Only a MADE dunk's ball asks: no board is live, nobody picks it up, the points are already given. `hoops.madeBallClear` 0 = as before.
import type { Skeleton, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { findBone } from '../anim/boneLookup';
import { inLockedMode } from '../core/runningMode';
import { slamReach } from './slamOver';
import { NET_DROP_NUDGE, NET_EXIT_DRIFT, NET_EXIT_MPS, netExitVelocity, type NetExitKind } from '../core/NetExit';

export const MADE_BALL_CLEAR = 1;
/** How far from straight away the ball drifts (deg): `assumption:` by eye, wide enough to pass the post behind the board. */
export const MADE_BALL_SIDE_DEG = 40;
/** On a dunk nobody hung from, he has landed right behind the ring and the ball falls past his chest and arms 0.1 s after the net: the way alone moves it 9 cm by then. So it also
 *  drifts this fast (m/s; the poster's own, NetExit), a dunk's is 0.9. Replayed on 70 recorded dunks: 62 touched him as today, 8 so, and 7 of those are still in the net beside him. `assumption:` the number. */
export const MADE_BALL_PLAIN_DRIFT = 2.6;
export interface FloorPoint { x: number; z: number }

/** The way (unit, planar) a made ball drifts so that it leaves the nearest body behind; undefined with nobody there (the net's own way). */
export function madeBallWay(rim: FloorPoint, bodies: readonly FloorPoint[], straight = false): FloorPoint | undefined {
  const near = bodies.map((b) => ({ x: b.x - rim.x, z: b.z - rim.z })).filter((b) => Math.hypot(b.x, b.z) < 1.5).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  if (!near.length) return undefined;
  const l = Math.hypot(near[0].x, near[0].z), a = l > 0.02 ? { x: -near[0].x / l, z: -near[0].z / l } : { x: 0, z: -1 }, r = (MADE_BALL_SIDE_DEG * Math.PI) / 180;
  if (straight && a.z > -0.3 && near.slice(1).every((b) => a.x * b.x + a.z * b.z < 0.3 * Math.hypot(b.x, b.z))) return a;   // nobody and no post that way
  const ways = [r, -r].map((q) => ({ x: a.x * Math.cos(q) - a.z * Math.sin(q), z: a.x * Math.sin(q) + a.z * Math.cos(q) }));
  const room = (w: FloorPoint): number => Math.min(9, ...near.slice(1).map((b) => Math.hypot(b.x - w.x, b.z - w.z)));
  const more = room(ways[1]) - room(ways[0]); if (Math.abs(more) > 0.05) return more > 0 ? ways[1] : ways[0];
  return Math.max(0, -ways[1].z) < Math.max(0, -ways[0].z) ? ways[1] : ways[0];   // the post stands behind the board (-z)
}

/** The modes' word: how the dunked ball leaves the net. `hung`: this dunk had a hang. The hips on the screen count (a hanging body is off its root). As before (NetExit) with the knob at 0, with nobody
 *  under the ring, and after today's own hang: that dunker comes down on the other side, where the ball passed 12 cm clear of him and this way would graze his leg (measured in the 1v1).
 *  With hoops.slamReach he hangs in front of the ring, on the court side, where the net's own drift goes, and his legs swing in under it:
 *  then the ball goes as after a dunk nobody hung from, straight away from him and as fast. */
export function madeBallExit(kind: NetExitKind, rim: FloorPoint, cast: readonly { skeleton: Skeleton; root: TransformNode }[], hung: boolean): { x: number; y: number; z: number } {
  if (slamReach()) hung = false; const v = { ...netExitVelocity(kind), y: -dunkNetMps(kind) }; if (feel('hoops.madeBallClear', MADE_BALL_CLEAR) < 0.5 || inLockedMode() || (hung && !cast.some((c) => (c.root.metadata as { felOnRim?: boolean } | null)?.felOnRim))) return v;
  const w = madeBallWay(rim, cast.map((c) => { const h = findBone(c.skeleton, 'Hips')?.getTransformNode(); if (!h) return c.root.position; h.computeWorldMatrix(true); return h.getAbsolutePosition(); }), !hung); if (!w) return v;
  const d = hung ? NET_EXIT_DRIFT[kind] : Math.max(NET_EXIT_DRIFT[kind], MADE_BALL_PLAIN_DRIFT); return { x: w.x * d, y: v.y, z: w.z * d };
}

/** hoops.dunkBounceLow, 1v1 and 3v3: a plain dunk's ball left the net at 11.5 m/s and came back up over the ring (3.5 m). On: at this speed (m/s), so that it comes up to about 2.3 m off the game's own
 *  floor bounce (0.62). A poster (the owner's 80 mph, NetExit) and a showtime slam keep theirs; so does the Dunk Contest, which asks nobody here. `assumption:` 2.3 m. On since 2026-12-29 (owner: "Switch on what's built"). */
export const DUNK_BOUNCE_LOW = 1, DUNK_NET_LOW_MPS = 8.2;
/** How fast a dunked ball goes down through the net and out of it (m/s). */
export const dunkNetMps = (kind: NetExitKind): number => kind === 'dunk' && feel('hoops.dunkBounceLow', DUNK_BOUNCE_LOW) >= 0.5 && !inLockedMode() ? DUNK_NET_LOW_MPS : NET_EXIT_MPS[kind] + NET_DROP_NUDGE;

/** hoops.slamBounceLow, 1v1 and 3v3: a poster goes through the net at the owner's 80 mph and a showtime slam at 34 (NetExit; his words there: "have the ball bounce and fly off"), and the floor gave
 *  62 % of that back: up to 24 m and 3 m over the ring. On: the speed through the net stays, only the first bounce off the floor comes up no higher than this (m, the ball's middle). On since he said so (2026-12-30: "Yes to your picks"). */
export const SLAM_BOUNCE_LOW = 1, SLAM_BOUNCE_TOP_M = 2.3;
interface Bouncing { bounced: boolean; vel: { y: number }; radius: number }
const slammed = new WeakSet<Bouncing>();
/** The dunked ball has left the net: this one's first bounce is held (or not: another kind, a locked mode, the knob at 0). */
export function slamLeftNet(sim: Bouncing, kind: NetExitKind): void {
  if ((kind === 'poster' || kind === 'showtime') && feel('hoops.slamBounceLow', SLAM_BOUNCE_LOW) >= 0.5 && !inLockedMode()) slammed.add(sim); else slammed.delete(sim);
}
/** After every step of the loose ball. */
export function holdSlamBounce(sim: Bouncing): void { if (sim.bounced && slammed.delete(sim)) sim.vel.y = Math.min(sim.vel.y, Math.sqrt(2 * 9.81 * (SLAM_BOUNCE_TOP_M - sim.radius))); }
