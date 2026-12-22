/**
 * FEET THAT PLANT (lane/models-c, models pass phase 3; docs/MODELS-PASS-AUDIT.md §5 phase 3, F3). Pure: no Babylon.
 *
 * Today's walk cycle (body.ts animateBody) swings every leg as a sine at 4 + 2.2·v rad/s whatever the leg's length, so a foot on the
 * ground moves slower or faster than the ground under it: the pup slides 40–72 % of its stride, the strider 9–54 %, the sprout 94–97 %
 * (the audit's gait-slide.mts). A sine cannot plant a foot even at the right rate (its foot speed changes through the step), so here a
 * foot is placed, not swung:
 *
 *   stance   the foot moves back under the hip in a straight line at exactly the ground speed, so on the ground it stays where it is
 *            (the leg's angle is asin(x / L)); the hip rides the straight leg, highest at mid-stance, as a walker vaults
 *   swing    the foot comes forward eased, lifted off the ground (the leg shortened at mid-swing)
 *   stride   longer and with less of it on the ground as the speed rises (a walk, then a run with a moment in the air); the step rate
 *            follows from the stride and the speed (f = v · duty / stride), never a fixed rate
 *   the sprout, whose feet are 4 cm stubs, HOPS: the whole body holds still on the ground between hops (its place slides back under the
 *            moving root) and flies a real arc (h = g·T²/8) in between, with a squash as it lands
 *   turns    a lean into the turn (the bank a runner takes: atan(v·ω / g)), the head looking into it first
 *
 * gaitStep writes the leg angles, the leg lifts and the pose offsets into a GaitOut (allocation-free); body.ts applies them behind one
 * commented hook, only when the body was built with `art.creatureGait` on (0 = today's sine, exactly).
 */

/**
 * art.creatureGait: 1 = the planted gait (this file); 0 = today's walk cycle exactly. Ships 1 (models pass phase 10, the bar met: slide
 * 100 % -> 0-4 % on every shape and stage, no mesh added so the sanctuary row is unchanged, the move frames on the sheet).
 */
export const ART_CREATURE_GAIT = 1;

const G = 9.8;
/** [new, this lane] The stride against the leg's length: at rest 0.7 L, longer with a Froude-like speed (v / √(gL)), at most 1.5 L. */
const STRIDE_BASE = 0.7, STRIDE_GAIN = 0.45, STRIDE_MAX = 1.5, STRIDE_MIN = 0.3;
/** [new] The share of a step a foot is on the ground: 0.62 at a stroll, down to 0.38 at a run (a moment in the air). */
const DUTY_WALK = 0.62, DUTY_RUN = 0.38, DUTY_DROP = 0.1;
/** [new] Mid-swing, the leg shortens by this share (the foot lifts clear). */
const SWING_LIFT = 0.28;
/** [new] Below this ground speed (m/s) the stride eases out to standing. */
const STILL_MPS = 0.3;
/** [new] The sprout's hops: hops a second at rest and per m/s, the share of a hop on the ground, the landing squash. */
const HOP_BASE = 1.8, HOP_PER_MPS = 0.3, HOP_MAX = 3.6, HOP_DUTY = 0.4, HOP_SQUASH = 0.14;
/** [new] The lean into a turn (at most), and how far the head leads it (rad per rad/s, at most). */
const LEAN_MAX = 0.3, HEAD_LEAD = 0.16, HEAD_LEAD_MAX = 0.45;
/** [new] How quickly the read turn rate follows (1/s). */
const TURN_EASE = 10;

export type GaitShape = 'quad' | 'strider' | 'round';

export interface GaitState { phase: number; lastT: number; lastYaw: number; turn: number; seeded: boolean }
export function newGait(): GaitState { return { phase: 0, lastT: 0, lastYaw: 0, turn: 0, seeded: false }; }

export interface GaitOut {
  /** Per leg: its angle about the hip (rad; + swings the foot back, as body.ts's legs turn) and its length's scale (1 = planted). */
  angle: number[]; lift: number[];
  /** The pose's offset (local m) and its squash (1 = none). */
  y: number; z: number; squash: number;
  /** The lean into the turn (rad about z) and the head's lead (rad about y). */
  lean: number; headYaw: number;
  /** True while this gait drives the legs (moving). */
  moving: boolean;
}
export function gaitOut(legs: number): GaitOut {
  return { angle: new Array(legs).fill(0), lift: new Array(legs).fill(1), y: 0, z: 0, squash: 1, lean: 0, headYaw: 0, moving: false };
}

/** Stride (m), the share of it on the ground, and the step rate (Hz) for a leg of length L at v m/s. Pure. */
export function strideFor(L: number, v: number): { stride: number; duty: number; freq: number } {
  const fr = v / Math.sqrt(G * Math.max(0.01, L));
  const stride = L * Math.max(STRIDE_MIN, Math.min(STRIDE_MAX, STRIDE_BASE + STRIDE_GAIN * fr));
  const duty = Math.max(DUTY_RUN, Math.min(DUTY_WALK, DUTY_WALK - DUTY_DROP * fr));
  return { stride, duty, freq: (v * duty) / stride };
}

/** The foot's place along the ground (+ ahead of the hip) at phase φ of its step: back in a straight line in stance, forward eased
 *  in swing; and how far it lifts (0..1). Pure. */
export function footAt(phi: number, duty: number, stride: number): { x: number; up: number } {
  const p = phi - Math.floor(phi);
  if (p < duty) return { x: stride / 2 - stride * (p / duty), up: 0 };
  const u = (p - duty) / (1 - duty);
  const e = 0.5 - 0.5 * Math.cos(Math.PI * u);
  return { x: -stride / 2 + stride * e, up: Math.sin(Math.PI * u) };
}

/** Each leg's phase offset in its step: the pup trots (its diagonals together: legs 0 and 3, then 1 and 2), the strider alternates. */
function legOffset(shape: GaitShape, i: number): number {
  if (shape === 'quad') return i === 0 || i === 3 ? 0 : 0.5;
  return i % 2 === 0 ? 0 : 0.5;
}

/**
 * One frame of the gait. `t` the body's clock (s), `speed` the ground speed (m/s, world), `yaw` the body's heading (rad, world),
 * `L` the leg's length as drawn (m, the body's own units), `size` the body's world scale (the growth look's size). Writes `out`.
 */
export function gaitStep(st: GaitState, out: GaitOut, shape: GaitShape, t: number, speed: number, yaw: number, L: number, size = 1): void {
  const dt = st.seeded ? Math.max(0, Math.min(0.1, t - st.lastT)) : 0;
  let dyaw = st.seeded ? yaw - st.lastYaw : 0;
  dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
  const rate = dt > 0 ? dyaw / dt : 0;
  st.turn += (rate - st.turn) * (1 - Math.exp(-TURN_EASE * dt));
  st.lastT = t; st.lastYaw = yaw; st.seeded = true;
  const v = Math.max(0, speed) / Math.max(0.05, size);   // the ground speed in the body's own units
  const m = Math.min(1, v / STILL_MPS);
  out.moving = m > 0.02;
  out.y = 0; out.z = 0; out.squash = 1;
  // lean into the turn: positive yaw turns right (toward +x), the top leans right = −z roll
  out.lean = out.moving ? -Math.max(-LEAN_MAX, Math.min(LEAN_MAX, Math.atan((speed * st.turn) / G))) : 0;
  out.headYaw = Math.max(-HEAD_LEAD_MAX, Math.min(HEAD_LEAD_MAX, st.turn * HEAD_LEAD));
  for (let i = 0; i < out.angle.length; i++) { out.angle[i] = 0; out.lift[i] = 1; }
  if (!out.moving) return;
  if (shape === 'round') {
    // hops: a still body on the ground, a real arc in the air
    const f = Math.min(HOP_MAX, HOP_BASE + HOP_PER_MPS * v);
    st.phase += f * dt;
    const p = st.phase - Math.floor(st.phase), T = 1 / f, a = (v * HOP_DUTY * T) / 2;
    if (p < HOP_DUTY) {
      out.z = a - v * p * T;
      const s = p / HOP_DUTY;
      out.squash = 1 - HOP_SQUASH * m * Math.max(0, 1 - s * 3);   // the landing's squash, eased out over the first third
    } else {
      const u = (p - HOP_DUTY) / (1 - HOP_DUTY), air = (1 - HOP_DUTY) * T;
      // back to the front of the next hop on a curve that leaves and meets the ground at the stance's own rate (Hermite: the slope
      // -v at both ends), so a foot just off or just onto the ground is not dragged along it
      const u2 = u * u, u3 = u2 * u, s0 = -v * air;
      out.z = (2 * u3 - 3 * u2 + 1) * -a + (u3 - 2 * u2 + u) * s0 + (-2 * u3 + 3 * u2) * a + (u3 - u2) * s0;
      out.y = 4 * ((G * air * air) / 8) * u * (1 - u) * m / Math.max(0.05, size);
    }
    out.z *= m;
    return;
  }
  const { stride, duty, freq } = strideFor(L, v);
  st.phase += freq * dt;
  let drop = Infinity;
  for (let i = 0; i < out.angle.length; i++) {
    const f = footAt(st.phase + legOffset(shape, i), duty, stride * m);
    const s = Math.max(-0.98, Math.min(0.98, f.x / L));
    out.angle[i] = -Math.asin(s);   // body.ts's legs: + turns the foot back (rotation.x), so a foot ahead is a negative angle
    out.lift[i] = 1 - SWING_LIFT * f.up * m;
    if (f.up === 0) drop = Math.min(drop, L * (1 - Math.sqrt(1 - s * s)));
  }
  // the hip rides the planted leg (highest at mid-stance); with no foot down (a run's moment in the air) it holds its height
  out.y = Number.isFinite(drop) ? -drop : 0;
}

/**
 * The slide of a foot over a run of frames: its mean speed along the ground while it is ON the ground (within `eps` of the lowest any
 * foot reached), as a share of the body's speed. Pure: the probe and the tests feed it feet they measured from the body's own nodes.
 */
export function slideShare(frames: ReadonlyArray<ReadonlyArray<{ x: number; y: number; z: number }>>, dt: number, speed: number, eps: number): number {
  if (frames.length < 3 || !(speed > 0)) return 0;
  let low = Infinity;
  for (const f of frames) for (const p of f) low = Math.min(low, p.y);
  let dist = 0, time = 0;
  for (let k = 1; k < frames.length; k++) {
    for (let i = 0; i < frames[k].length; i++) {
      const a = frames[k - 1][i], b = frames[k][i];
      if (a.y > low + eps || b.y > low + eps) continue;
      dist += Math.hypot(b.x - a.x, b.z - a.z); time += dt;
    }
  }
  return time > 0 ? dist / time / speed : 0;
}
