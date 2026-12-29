// muscleTiming — when each muscle lights up during a rep (lane/muscle-view, 2026-12-24).
//
// Owner, 2026-12-24: "Models that beat the competition". The muscle view plays the exercise, so a muscle has to light WITH the rep.
//
// HOW IT IS TIMED. The loop itself says when: each muscle is tied to the joint it opens (or closes), that joint's angle is read off the
// moving skeleton through one whole loop, and the angle's DIRECTION says what the muscle is doing — the joint opening against the load is
// the working part (bright), the joint giving way under it is the return (still on, dimmer), standing at rest is nearly nothing.
//
// WHAT IT IS NOT. This is a teaching picture. Nothing here is measured from a person, and no level is a percentage of anything. The one claim
// it makes is the order: a muscle that shortens under load works harder than the same muscle lengthening under the same load, and hardly at
// all once the joint is stacked and still. docs/MUSCLE-VIEW.md lists the references for the claim and for every muscle's job.
//
// ONLY CHECKED LOOPS ARE TIMED (MUSCLE_TIMING below). On any other loop the muscles are lit steadily: which muscles, without a word about when.
//
// Pure. No Babylon: the stage reads the joints and hands the angles in.

/** The joints a timing can read. Angles are in degrees and GROW as the joint opens (straightens). */
export const DRIVERS = ['knee', 'hip', 'ankle', 'elbow'] as const;
export type Driver = (typeof DRIVERS)[number];
/** The three bones each angle is taken across (the left side: these loops are the same on both). */
export const DRIVER_JOINTS: Readonly<Record<Driver, readonly [string, string, string]>> = {
  knee: ['LeftUpLeg', 'LeftLeg', 'LeftFoot'],
  hip: ['LeftArm', 'LeftUpLeg', 'LeftLeg'],
  ankle: ['LeftLeg', 'LeftFoot', 'LeftToeBase'],
  elbow: ['LeftArm', 'LeftForeArm', 'LeftHand'],
};

/** What drives a muscle on a loop: a joint it opens, or 'hold' (it keeps something still, so it stays on, evenly). */
export type Job = Driver | 'hold';

const SQUAT: Readonly<Record<string, Job>> = { quads: 'knee', glutes: 'hip', hamstrings: 'hip', adductors: 'hip', calves: 'ankle', soleus: 'ankle' };
const HINGE: Readonly<Record<string, Job>> = { hamstrings: 'hip', glutes: 'hip', adductors: 'hip', 'lower-back': 'hold' };
const PUSH: Readonly<Record<string, Job>> = { chest: 'elbow', delts: 'elbow', triceps: 'elbow' };
/** The loops whose timing has been checked against the references. A muscle an entry lists that is not named here holds.
 *  (lane/workout-moves: the second row is the same joints at the same moments as the loop each exercise played before it had its own.) */
export const MUSCLE_TIMING: Readonly<Record<string, Readonly<Record<string, Job>>>> = { ex_squat: SQUAT, ex_squat_bar: SQUAT, ex_hinge: HINGE, ex_pushup: PUSH,
  ex_squat_front: SQUAT, ex_squat_rack: SQUAT, ex_squat_goblet: SQUAT, ex_squat_db: SQUAT, ex_deadlift: HINGE, ex_pushup_close: PUSH, ex_pushup_wide: PUSH };

/** In a push from the floor it is the FRONT of the shoulder that helps, not all of it: parts of a muscle group to leave dark on a loop. */
export const QUIET_PARTS: Readonly<Record<string, readonly string[]>> = { ex_pushup: ['delt_lat', 'delt_post'], ex_pushup_close: ['delt_lat', 'delt_post'], ex_pushup_wide: ['delt_lat', 'delt_post'] };

/** Levels, 0..1 (`assumption:` the numbers are for the eye; only their order is claimed). */
export const LEVEL = { work: 1, ease: 0.46, bottom: 0.62, rest: 0.1, hold: 0.55 } as const;
/** How much of the full glow a helping muscle gets. */
export const HELPER = 0.62;
/** Under this much travel (degrees) a joint is not moving: the muscle is holding. */
export const STILL_DEG = 8;

export type Phase = 'work' | 'ease' | 'hold';
const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

/** Pure: a loop's joint angle, sampled evenly through the loop (it repeats) → how brightly the muscle opening that joint glows at each sample. */
export function levels(deg: readonly number[], loopSec: number): number[] {
  const n = deg.length; if (n < 3) return deg.map(() => LEVEL.hold);
  const lo = Math.min(...deg), hi = Math.max(...deg), range = hi - lo;
  if (range < STILL_DEG) return deg.map(() => LEVEL.hold);
  const at = (i: number) => deg[((i % n) + n) % n]; const dt = loopSec / n;
  const raw = deg.map((d, i) => {
    const speed = (at(i + 1) - at(i - 1)) / (2 * dt) / range;      // whole ranges a second: + opening
    const bent = (hi - d) / range, up = ramp(0.06, 0.4, speed), down = ramp(0.06, 0.4, -speed);
    const hard = ramp(0.1, 0.7, bent), work = LEVEL.work * (0.76 + 0.24 * hard), giving = LEVEL.ease * (0.72 + 0.4 * hard);      // the deeper the bend, the longer the load's lever on the joint: the hard part is coming out of the bottom
    const still = LEVEL.rest + (LEVEL.bottom - LEVEL.rest) * ramp(0.05, 0.6, bent);
    return still * (1 - up - down) + work * up + giving * down;
  });
  // a muscle comes on and goes off over about a tenth of a second, never in one frame
  const r = Math.max(1, Math.round(0.07 / dt)); let out = raw;
  for (let pass = 0; pass < 2; pass++) { const s = out; out = s.map((_, i) => { let a = 0; for (let k = -r; k <= r; k++) a += s[(((i + k) % n) + n) % n]; return a / (2 * r + 1); }); }
  return out;
}

export interface TimedMuscle { key: string; tier: 'primary' | 'secondary'; /** one level per sample, or null: steady */ curve: number[] | null }
export interface MusclePlan { muscles: TimedMuscle[]; quiet: readonly string[]; /** the main muscle's phase at each sample; null when the loop's timing is not checked */ phase: Phase[] | null }

/** Pure: a loop, the muscles its entry lists and the loop's joint angles → how each muscle lights through it. */
export function musclePlan(clip: string | null, map: { primary: readonly string[]; secondary: readonly string[] }, angles: Partial<Record<Driver, readonly number[]>>, loopSec: number): MusclePlan {
  const jobs = clip ? MUSCLE_TIMING[clip] : undefined; const made = new Map<Driver, number[]>();
  const curveOf = (key: string): number[] | null => {
    const job = jobs?.[key]; if (!job || job === 'hold') return null; const deg = angles[job]; if (!deg?.length) return null;
    let c = made.get(job); if (!c) made.set(job, c = levels(deg, loopSec)); return c;
  };
  const muscles: TimedMuscle[] = [...map.primary.map((key) => ({ key, tier: 'primary' as const, curve: curveOf(key) })), ...map.secondary.filter((k) => !map.primary.includes(k)).map((key) => ({ key, tier: 'secondary' as const, curve: curveOf(key) }))];
  const lead = muscles.find((m) => m.tier === 'primary' && m.curve); let phase: Phase[] | null = null;
  if (lead) {
    const deg = angles[jobs![lead.key] as Driver]!, n = deg.length, range = Math.max(...deg) - Math.min(...deg), dt = loopSec / n;
    phase = deg.map((_, i) => { const v = (deg[(i + 1) % n] - deg[(i - 1 + n) % n]) / (2 * dt) / range; return v > 0.12 ? 'work' : v < -0.12 ? 'ease' : 'hold'; });
  }
  return { muscles, quiet: (clip && QUIET_PARTS[clip]) || [], phase };
}

/** Pure: a curve's level at `u` (0..1 through the loop). A steady muscle glows at the hold level. */
export function levelAt(curve: readonly number[] | null, u: number): number {
  if (!curve?.length) return LEVEL.hold; const x = (((u % 1) + 1) % 1) * curve.length, i = Math.floor(x), f = x - i;
  return curve[i % curve.length] * (1 - f) + curve[(i + 1) % curve.length] * f;
}
