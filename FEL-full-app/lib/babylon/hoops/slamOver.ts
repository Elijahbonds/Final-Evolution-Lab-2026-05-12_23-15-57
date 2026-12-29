// lane/hoops-p4-fix: a dunked ball goes over the iron with the hand and straight through (measured live in the 1v1, 2026-12-27, today's body, 60 fps).
//  - The reach pulled the ball hand toward a point that trailed it: it started where the hand had been and followed the ring at its own pace, while the body rose under it. So
//    at full weight the hand hung back behind its own clip, and the ball was let go some 35 cm under the ring and 40 cm out from its middle, with the clip's own hand at the iron.
//  - From there it had to climb over the iron alone, at 1 m/s: 16 to 28 frames above the ring, with the hands long gone, before it fell through.
// Two switches, each 0 = as it was. `hoops.slamOver`: the ball takes the lip at a slam's pace. `hoops.slamReach`: the hand is over the ring when it lets go. The reach keeps to the
// clip's hand and only adds what is missing, the wrist lays back under the ball, and the body goes up by what the arm lacks (no bone is stretched).
import type { AbstractMesh, Vector3 } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { inLockedMode } from '../core/runningMode';   // the owner's locked modes play as they did, whatever these say

export const SLAM_OVER = 1;
export const slamOver = (): boolean => feel('hoops.slamOver', SLAM_OVER) >= 0.5 && !inLockedMode();
export const SLAM_REACH = 1;
export const slamReach = (): boolean => feel('hoops.slamReach', SLAM_REACH) >= 0.5 && !inLockedMode();
/** The body's lift: at most this much over today's jump (m), how straight the arm is at the slam, how far over the iron the ball is meant to be (m), how fast the lift may change (m/s) and how fast that speed may (m/s²: it stopped dead at the top). `assumption:` by replay. */
export const SLAM_LIFT = { most: 0.35, straight: 0.97, over: 0.02, mps: 2, ease: 30 } as const;
/** He stops in front of the ring and reaches over its near side (the flight carries every body 12 to 25 cm past the ring's middle, so the ball that now drops at once came down through his head and chest): his head this
 *  far from the ring's axis on the side he came from (m), nearer where the clip has the dunking shoulder behind the head, so that the arm still gets there, but never nearer than `least`. By measurement: today's own
 *  standing dunk has the head 0.37 to 0.41 out and the shoulder 0.34 to 0.38. `soft`: over how much of the way he slows to it (m). `room`: he does not come down nearer than this to anybody he would not have come down on without it (m). `go`: the most the root takes over in a frame (m; the landing tips him in by about 0.07). `assumption:` the numbers. `off`: the other arm's shoulder this far out too, by the let-go (`offFrom` to `offTo` on the flight's clock). `slip`: the most that is allowed for of what moves him afterwards (m). */
export const SLAM_STAND = { head: 0.36, shoulder: 0.42, least: 0.3, soft: 0.1, room: 0.9, go: 0.09, off: 0.22, offFrom: 0.42, offTo: 0.66, slip: 0.15 } as const;
/** The slam's finish, once the ball is gone (from this point of the flight at the earliest): the hand and the elbow of both arms this far out in front of the ring's middle (m), over this long (s), and back to the clip's own over `back` once
 *  he is down (s). The ball is 0.12 and comes down the middle. `assumption:` by replay. */
export const SLAM_FOLLOW = { from: 0.5, out: 0.27, soft: 0.05, sec: 0.08, back: 0.2, hang: 0.2 } as const;
/** After a hang, how much of the arm's last pose is left in each of the next drawn frames once the reach has ended. `assumption:` by replay of six recorded hangs. */
export const SLAM_LET_GO: readonly number[] = [0.6, 0.35, 0.15];
/** The reach: it begins and is all there at these points of the flight (the let-go is 0.55; today's own reach runs from 0.33 to 0.51, and a hand wound up behind him came two frames too late), and how soon the hand
 *  has what its clip is short of the ring (s). `assumption:` by replay. */
export const SLAM_PULL = { from: 0.22, to: 0.46, tau: 0.025 } as const;
export const slamPull = (k: number): number => { const t = Math.min(1, Math.max(0, (k - SLAM_PULL.from) / (SLAM_PULL.to - SLAM_PULL.from))); return t * t * (3 - 2 * t); };
/** The fastest the hand may go on its way there (m/s, the body's own rise in it): no faster than the hand of today's dunks at its fastest. By measurement. */
export const SLAM_HAND_MPS = 20;
/** The wrist lays back so that the ball rides over it and not beside it: the most it turns from the clip's own hand (radians), how far toward the ring from straight up
 *  the ball lies (m a metre), and how soon it snaps down once the ball is gone (s). The arm alone ends 16 cm under the ring on today's body. `assumption:` by eye and by replay. */
export const SLAM_WRIST = { most: (55 * Math.PI) / 180, ahead: 0.35, snap: 0.07 } as const;
/** How fast the ball may go in the dunking hand (m/s). In every other move a held ball is kept to 8.1 to 8.4 (ballRig GATHER_MPS, ballCarry HELD_MPS), which in a dunk either left it up to 65 cm behind the hand or held
 *  the arm back with it. `assumption:` by replay. */
export const SLAM_BALL_MPS = 16;
/** This frame the ball is on its way up to the ring in a hand (the reach says so, frame by frame: it ends by itself). */
export function markSlam(ball: AbstractMesh): void { ((ball.metadata ??= {}) as { felSlam?: number }).felSlam = ball.getScene().getFrameId(); }
/** What a held ball's speed limit is at least, this frame (m/s): 0 outside a slam and at hoops.slamReach 0. */
export function slamBallMps(ball: AbstractMesh): number { const at = (ball.metadata as { felSlam?: number } | null | undefined)?.felSlam; return at !== undefined && slamReach() && ball.getScene().getFrameId() - at <= 2 ? SLAM_BALL_MPS : 0; }
/** hoops.slamReach is drawn only. Blocks, swats and contests read the ball where today's reach would have it (the reach works that out beside the drawn one and leaves it here), so a dunk that goes higher
 *  is no harder to block. `at`: that ball in the world as of the last draw, `root`: where the body stood then. Null outside a slam. */
export interface SlamPlayBall { frame: number; at: Vector3; root: Vector3 }
export function slamPlayBall(ball: AbstractMesh): SlamPlayBall | null { const p = (ball.metadata as { felSlamPlay?: SlamPlayBall } | null | undefined)?.felSlamPlay; return p && ball.parent && slamReach() && ball.getScene().getFrameId() - p.frame <= 1 ? p : null; }
/** A missed slam: the play has the ball come off the iron from where the plain arm would have let it go, so it bounces to the same place and the board goes to the same body; the picture starts at the hand,
 *  `drawn`, and joins the play's ball over this long (s). `assumption:` */
export const SLAM_MISS_SEC = 0.3;
export function slamMissDrawn(ball: AbstractMesh, drawn: Vector3, from: Vector3): void {
  const scene = ball.getScene(), off = drawn.subtract(from), add = off.clone(); let t = 0, on = false;
  const put = scene.onBeforeActiveMeshesEvaluationObservable.add(() => { t += scene.getEngine().getDeltaTime() / 1000; const k = 1 - t / SLAM_MISS_SEC; if (k <= 0 || ball.parent || ball.isDisposed()) { scene.onBeforeActiveMeshesEvaluationObservable.remove(put); scene.onAfterRenderObservable.remove(back); return; } off.scaleToRef(k * k, add); ball.position.addInPlace(add); on = true; });
  const back = scene.onAfterRenderObservable.add(() => { if (on) { ball.position.subtractInPlace(add); on = false; } });
}
/** Seconds for each metre the ball still has to climb over the iron after it is let go. `assumption:` by measurement: 4 to 7 frames above the ring in place of 16 to 28. */
export const SLAM_LIP_PACE = 0.35;
export const slamLipPace = (): number => (slamOver() ? SLAM_LIP_PACE : 1);

/** hoops.mateDunk: in the 3v3 a teammate's oop and putback were a 46 cm hop, and the ball left his hands where he caught it. On: he flies to the ring as the rival does, with the reach of hoops.slamReach. */
export const MATE_DUNK = 0;
export const mateDunkOn = (): boolean => feel('hoops.mateDunk', MATE_DUNK) >= 0.5 && !inLockedMode();
/** Caught nearer to the ring than this (m) he dunks it; farther out he would fly faster than anybody runs, so he keeps the hop. `assumption:` */
export const MATE_DUNK_FROM_M = 3.4;
