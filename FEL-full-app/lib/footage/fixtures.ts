// Synthetic single-view takes with GROUND TRUTH, for lib/footage's tests. No footage: a stick athlete filmed side-on by a
// level, fixed camera, then spoiled the way the 2026-12-26 trial measured real tracking to be spoiled.
//
// World: metres, X across the picture (the athlete faces +X, the picture's right), Y up, Z toward the camera. So the
// athlete's LEFT side is the far side (−Z) and the right side the near one.
import { mulberry32 } from '@/lib/pose/synth';
import type { Lm, Wm } from '@/lib/pose/landmarks';
import type { IntakeFrame, IntakeTake, TrackedBody } from './types';

export type V3 = [number, number, number];
export const BODY = { thigh: 0.43, shin: 0.43, torso: 0.5, upperArm: 0.3, foreArm: 0.27, hipHalf: 0.1, shoulderHalf: 0.19, head: 0.2, ankle: 0.08 } as const;
const STAND_HIP = BODY.ankle + 0.855;

/** What the athlete is doing at one instant. */
interface Pose { hipX: number; hipY: number; lean: number; ankle: { L: [number, number]; R: [number, number] }; armL: [number, number]; armR: [number, number] }
/** A knee from a hip and an ankle (the sagittal plane; the knee bends forward). */
function knee(h: [number, number], a: [number, number]): [number, number] {
  const dx = a[0] - h[0], dy = a[1] - h[1], d = Math.min(BODY.thigh + BODY.shin - 1e-4, Math.hypot(dx, dy));
  const along = (BODY.thigh ** 2 - BODY.shin ** 2 + d * d) / (2 * d), off = Math.sqrt(Math.max(0, BODY.thigh ** 2 - along * along));
  const ux = dx / d, uy = dy / d;
  // the two points off the hip→ankle line: take the one further forward (+X)
  const px = -uy, py = ux, sgn = px >= 0 ? 1 : -1;
  return [h[0] + ux * along + px * off * sgn, h[1] + uy * along + py * off * sgn];
}
/** The joints (33 MediaPipe points, metres) of a pose. Arms: [shoulder angle from hanging, + forward; elbow bend], radians. */
export function pointsOf(p: Pose): V3[] {
  const P: V3[] = Array.from({ length: 33 }, () => [0, 0, 0] as V3);
  const sx = Math.sin(p.lean), cx = Math.cos(p.lean);
  const neck: [number, number] = [p.hipX + sx * BODY.torso, p.hipY + cx * BODY.torso];
  const head: [number, number] = [neck[0] + sx * BODY.head, neck[1] + cx * BODY.head];
  const side = (L: boolean) => (L ? -1 : 1);
  for (const L of [true, false]) {
    const z = side(L), o = L ? 0 : 1;
    const a = L ? p.ankle.L : p.ankle.R, h: [number, number] = [p.hipX, p.hipY], k = knee(h, a);
    P[23 + o] = [h[0], h[1], z * BODY.hipHalf]; P[25 + o] = [k[0], k[1], z * BODY.hipHalf]; P[27 + o] = [a[0], a[1], z * BODY.hipHalf];
    P[29 + o] = [a[0] - 0.05, a[1] - 0.06, z * BODY.hipHalf]; P[31 + o] = [a[0] + 0.17, a[1] - 0.07, z * BODY.hipHalf];
    const [sh, bend] = L ? p.armL : p.armR;
    const ua = sh + p.lean, e: [number, number] = [neck[0] + Math.sin(ua) * BODY.upperArm, neck[1] - Math.cos(ua) * BODY.upperArm];
    const fa = ua + bend, w: [number, number] = [e[0] + Math.sin(fa) * BODY.foreArm, e[1] - Math.cos(fa) * BODY.foreArm];
    const zs = z * BODY.shoulderHalf;
    P[11 + o] = [neck[0], neck[1], zs]; P[13 + o] = [e[0], e[1], zs]; P[15 + o] = [w[0], w[1], zs];
    for (const i of [17, 19, 21]) P[i + o] = [w[0] + Math.sin(fa) * 0.08, w[1] - Math.cos(fa) * 0.08, zs];
    P[7 + o] = [head[0], head[1], z * 0.07];
    for (const i of [1, 2, 3]) P[(L ? 0 : 3) + i] = [head[0] + 0.08, head[1] + 0.02, z * 0.03];
    P[9 + o] = [head[0] + 0.09, head[1] - 0.05, z * 0.02];
  }
  P[0] = [head[0] + 0.1, head[1], 0];
  return P;
}
const ease = (u: number) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };

/** Squats on the spot: `reps` of `period` seconds, the hips dropping `depth` metres. Starts and ends standing. */
export function squatPose(t: number, o: { period?: number; depth?: number } = {}): Pose {
  const T = o.period ?? 2, depth = o.depth ?? 0.32;
  const d = (depth * (1 - Math.cos((2 * Math.PI * t) / T))) / 2, u = d / depth;
  return { hipX: -0.45 * d, hipY: STAND_HIP - d, lean: 0.6 * u, ankle: { L: [0, BODY.ankle], R: [0, BODY.ankle] }, armL: [1.3 * u, 0.2], armR: [1.3 * u, 0.2] };
}
/** The jump's own numbers: when the feet leave and land (s) and how high the hips go over standing (m). */
export const JUMP = { stand: 0.3, dip: 0.3, push: 0.18, rise: 0.45, land: 0.25, toeOff: 0.05, g: 9.81 } as const;
export const jumpFlightS = (rise: number = JUMP.rise) => 2 * Math.sqrt((2 * rise) / JUMP.g);
export const jumpDurationS = (rise: number = JUMP.rise) => JUMP.stand + JUMP.dip + JUMP.push + jumpFlightS(rise) + JUMP.land + JUMP.stand;
/** A countermovement jump on the spot: stand, dip, push, flight (ballistic), land, stand. */
export function jumpPose(t: number, o: { rise?: number } = {}): Pose {
  const rise = o.rise ?? JUMP.rise, tf = jumpFlightS(rise), v0 = Math.sqrt(2 * JUMP.g * rise);
  const t1 = JUMP.stand, t2 = t1 + JUMP.dip, t3 = t2 + JUMP.push, t4 = t3 + tf, t5 = t4 + JUMP.land;
  let hip = STAND_HIP, off = 0, arm = 0, lean = 0;
  if (t < t1) { /* standing */ }
  else if (t < t2) { const u = ease((t - t1) / JUMP.dip); hip -= 0.25 * u; arm = -0.7 * u; lean = 0.45 * u; }
  else if (t < t3) { const u = ease((t - t2) / JUMP.push); hip += -0.25 + (0.25 + JUMP.toeOff) * u; arm = -0.7 + 3.2 * u; lean = 0.45 * (1 - u); }
  else if (t < t4) { const s = t - t3; off = v0 * s - 0.5 * JUMP.g * s * s; hip += JUMP.toeOff + off; arm = 2.5; }
  else if (t < t5) { const u = (t - t4) / JUMP.land, dipU = Math.sin(Math.PI * Math.min(1, u)); hip += JUMP.toeOff * (1 - ease(u * 3)) - 0.16 * dipU; arm = 2.5 * (1 - ease(u)); lean = 0.3 * dipU; }
  const tuck = t >= t3 && t < t4 ? 0.06 * Math.sin((Math.PI * (t - t3)) / tf) : 0;
  const ay = BODY.ankle + (t >= t3 && t < t4 ? JUMP.toeOff + off + tuck : t >= t2 && t < t3 ? JUMP.toeOff * ease((t - t2) / JUMP.push) : t >= t4 && t < t5 ? JUMP.toeOff * (1 - ease(((t - t4) / JUMP.land) * 3)) : 0);
  return { hipX: 0, hipY: hip, lean, ankle: { L: [0, ay], R: [0, ay] }, armL: [arm, 0.25], armR: [arm, 0.25] };
}

export interface SideCamera { width: number; height: number; pxPerM: number; floorPx: number; centrePx: number }
export const SIDE_CAMERA: SideCamera = { width: 1920, height: 1080, pxPerM: 330, floorPx: 980, centrePx: 960 };

/** The trial's noise, as a share of the body's size in the picture (2026-12-26, near rest, unique frames). */
export const TRIAL_NOISE = { torso: 0.009, wrists: 0.012, ankles: 0.019, depthM: 0.03 } as const;
export interface SpoilOptions {
  seed?: number;
  /** Multiplies TRIAL_NOISE (1 = at rest; the dunk read about 4). 0 = exact. */
  noise?: number;
  /** Every picture is delivered twice (a screen recording at double rate). */
  repeats?: boolean;
  /** Share of pictures on which the tracker returns the body's depth mirrored (the facing flips). */
  flipRate?: number;
  /** Share of pictures on which the two legs come back swapped. */
  swapRate?: number;
  /** Share of pictures on which the far wrist and elbow come back unsure and 3× noisier. */
  unsureRate?: number;
  /** Share of pictures with no athlete found. */
  missRate?: number;
  /** One wild point (a wrist thrown this many body sizes away) on this share of pictures. */
  outlierRate?: number;
  /** Seated people along the far wall: still, smaller, listed BEFORE the athlete (the trial's failure). */
  bystanders?: number;
  /** The camera pans this many pixels a second. */
  panPxPerS?: number;
}
export interface SyntheticTake {
  take: IntakeTake;
  /** Per UNIQUE picture: the true 33 points (metres) and their true place in the picture (pixels). */
  truth: { t: number; points: V3[]; px: [number, number][] }[];
  bodySizePx: number;
}

const gauss = (r: () => number) => { let u = 0; while (u < 1e-9) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const LEG = [[25, 26], [27, 28], [29, 30], [31, 32]] as const;
const noiseOf = (i: number): number => (i >= 13 && i <= 22 ? TRIAL_NOISE.wrists : i >= 25 ? TRIAL_NOISE.ankles : TRIAL_NOISE.torso);

/** Film a move side-on and spoil it. `pose(t)` for t in [0, seconds]. */
export function film(move: string, pose: (t: number) => Pose, seconds: number, fps: number, o: SpoilOptions = {}, cam: SideCamera = SIDE_CAMERA): SyntheticTake {
  const r = mulberry32(o.seed ?? 7), k = o.noise ?? 1;
  const size = (BODY.torso + BODY.thigh + BODY.shin) * cam.pxPerM;
  const n = Math.floor(seconds * fps) + 1;
  const frames: IntakeFrame[] = [], truth: SyntheticTake['truth'] = [];
  const seated: TrackedBody[] = [];
  const seatedAt = (b: number): Pose => ({ hipX: -2 + b * 0.9, hipY: 0.45, lean: 0.1, ankle: { L: [-2 + b * 0.9 + 0.4, BODY.ankle], R: [-2 + b * 0.9 + 0.4, BODY.ankle] }, armL: [0.3, 0.6], armR: [0.3, 0.6] });
  const shoot = (pts: V3[], scale: number, lift: number, pan: number, noisy: number, extra?: { flip: boolean; swap: boolean; unsure: boolean; wild: boolean }): TrackedBody => {
    const hip: V3 = [(pts[23][0] + pts[24][0]) / 2, (pts[23][1] + pts[24][1]) / 2, 0];
    let image: Lm[] = pts.map((p, i) => {
      const s = noisy * noiseOf(i) * size * (extra?.unsure && (i === 13 || i === 15) ? 3 : 1);
      return { x: (cam.centrePx + p[0] * cam.pxPerM * scale + pan + gauss(r) * s) / cam.width, y: (cam.floorPx - lift - p[1] * cam.pxPerM * scale + gauss(r) * s) / cam.height, z: -p[2] / 3, v: extra?.unsure && (i === 13 || i === 15) ? 0.35 : 0.95 };
    });
    let world: Wm[] = pts.map((p, i) => ({ x: p[0] - hip[0] + gauss(r) * noisy * noiseOf(i) * 1.3, y: -(p[1] - hip[1]) + gauss(r) * noisy * noiseOf(i) * 1.3, z: -(p[2] - hip[2]) + gauss(r) * noisy * TRIAL_NOISE.depthM }));
    if (extra?.flip) world = world.map((w) => ({ ...w, z: -w.z }));
    if (extra?.swap) for (const [a, b] of LEG) { [image[a], image[b]] = [image[b], image[a]]; [world[a], world[b]] = [world[b], world[a]]; }
    if (extra?.wild) image = image.map((l, i) => (i === 16 ? { ...l, x: l.x + (1.5 * size) / cam.width } : l));
    return { image, world };
  };
  for (let b = 0; b < (o.bystanders ?? 0); b++) seated.push(shoot(pointsOf(seatedAt(b)), 0.75, 60, 0, 0));
  for (let f = 0; f < n; f++) {
    const t = f / fps, pts = pointsOf(pose(t)), pan = (o.panPxPerS ?? 0) * t;
    truth.push({ t: t * 1000, points: pts, px: pts.map((p) => [cam.centrePx + p[0] * cam.pxPerM + pan, cam.floorPx - p[1] * cam.pxPerM] as [number, number]) });
    const miss = r() < (o.missRate ?? 0);
    const extra = { flip: r() < (o.flipRate ?? 0), swap: r() < (o.swapRate ?? 0), unsure: r() < (o.unsureRate ?? 0), wild: r() < (o.outlierRate ?? 0) };
    const others = seated.map((s) => ({ image: s.image.map((l) => ({ ...l, x: l.x + pan / cam.width + (gauss(r) * 0.002 * size) / cam.width })), world: s.world }));
    const bodies = [...others, ...(miss ? [] : [shoot(pts, 1, 0, pan, k, extra)])];
    const shift: [number, number] = [f ? (o.panPxPerS ?? 0) / fps : 0, 0];
    if (o.repeats) {
      frames.push({ t: (2 * f * 1000) / (2 * fps), bodies, shift });
      frames.push({ t: ((2 * f + 1) * 1000) / (2 * fps), bodies: bodies.map((b) => ({ image: b.image.map((l) => ({ ...l })), world: b.world.map((w) => ({ ...w })) })), repeat: true, shift: [0, 0] });
    } else frames.push({ t: t * 1000, bodies, shift });
  }
  return { take: { move, width: cam.width, height: cam.height, fps: o.repeats ? fps * 2 : fps, frames }, truth, bodySizePx: size };
}
export const filmSquat = (o: SpoilOptions = {}, fps = 60, reps = 2) => film('squat', (t) => squatPose(t), reps * 2, fps, o);
export const filmJump = (o: SpoilOptions = {}, fps = 60) => film('jump', (t) => jumpPose(t), jumpDurationS(), fps, o);
