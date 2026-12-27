// lib/footage — FOOTAGE TO MOTION, single view (owner, 2026-12-26: "Yes do that"). An OWNER-SIDE TOOL, not a player feature:
// a clip the owner films to the guide (docs/PROPOSAL-FOOTAGE-TO-MOTION.md) becomes a clip in the rig's pose-key format.
//
//   intake (scripts/capture/capture.mts: the self-hosted tracker, several bodies a frame)
//     → pick.ts     the athlete among the bodies            → guide.ts    does the clip meet the capture guide?
//     → cleanup.ts  repeats, gaps, outliers, swaps, smoothing, bone lengths, foot lock, root
//     → toClip.ts   the EXISTING retarget (lib/motion-lesson/adapter.ts → mocapRetarget → poseClip), trim, loop, mirror
//     → fidelity.ts + gate.ts  the clip against what was tracked, and the library's clip-quality reading
//     → exportClip.ts  the file: credit, consent, switched off
//
// Everything here is pure (numbers in, numbers out) and tested on synthetic takes (fixtures.ts). The owner's footage and
// anything derived from it never enters the repository until the owner exports a clip that passed every check.
import type { Lm, Wm } from '@/lib/pose/landmarks';

/** One body the tracker found in one picture: 33 image points (x, y 0..1 of the picture, y down) and 33 world points. */
export interface TrackedBody { image: Lm[]; world: Wm[] }

/** One picture of the video. */
export interface IntakeFrame {
  /** ms from the first picture. */
  t: number;
  bodies: TrackedBody[];
  /** The picture is the one before it again (a screen recording of a slower clip). */
  repeat?: boolean;
  /** How far the background moved since the picture before, in pixels (a camera that pans or shakes). */
  shift?: [number, number];
}

/** A whole take, as the intake hands it over. */
export interface IntakeTake {
  /** The move's name, typed by the owner. */
  move: string;
  width: number; height: number;
  /** The file's own frame rate. */
  fps: number;
  frames: IntakeFrame[];
}

/** Shoulder → hip → knee → ankle in pixels, the mean of the two sides: a body's size whatever its posture. */
export function bodySizePx(image: readonly Lm[], W: number, H: number): number {
  const d = (a: number, b: number) => Math.hypot((image[a].x - image[b].x) * W, (image[a].y - image[b].y) * H);
  return (d(11, 23) + d(23, 25) + d(25, 27) + d(12, 24) + d(24, 26) + d(26, 28)) / 2;
}
/** (fit) A standing body's height is about its size over this (the trial's assumption; head and feet are the rest). */
export const SIZE_TO_STANDING = 0.79;
/** The hips' centre in pixels. */
export function hipCentrePx(image: readonly Lm[], W: number, H: number): [number, number] {
  return [((image[23].x + image[24].x) / 2) * W, ((image[23].y + image[24].y) / 2) * H];
}
export const median = (xs: readonly number[]): number => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };
export const percentile = (xs: readonly number[], q: number): number => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.floor(s.length * q)))] : NaN; };
