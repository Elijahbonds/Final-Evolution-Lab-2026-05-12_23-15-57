// WHAT THE BODY IS JOINED TO (lane/workout-moves, owner 2026-12-31: "Make all the movements accurate to the type of machines they'd use"; "A pjf band with
// an anchor point or partner should be most of our database"). The guided bar's rails, the pulley a cable comes from and how high it is, a machine's
// handles and pads, a sled and its straps, and a long band run to an anchor or a partner. Data only: lib/babylon/library/rigDraw.ts draws it, with the
// moving parts carried by the body's own hands, feet, shoulders and hips, so a pad or a handle can never be somewhere the body is not.
// Body frame, metres (demo.ts PropBox: +x the body's right, +y up, +z its front). Plain shapes of our own; no maker's design is copied.
import type { PropBox } from './demo';
import { longBandFor, type BandHold, type BandRun } from './longBand';

export type P3 = readonly [number, number, number];
/** a place on the body that something can be joined to (`hands`, `feet`, `shins`, `knees`, `shoulders`: half-way between the two) */
export type On = 'left' | 'right' | 'hands' | 'footL' | 'footR' | 'feet' | 'shinL' | 'shinR' | 'shins' | 'kneeL' | 'kneeR' | 'knees' | 'shoulders' | 'hips' | 'elbows' | 'upperBack';
export type Stuff = 'frame' | 'pad' | 'steel' | 'iron' | 'cable' | 'band' | 'rope' | 'stone' | 'wood' | 'person';
export interface RigBox extends PropBox { of?: Stuff; /** a hoop lying flat, `w` across */ hoop?: true; /** a cylinder standing up, `w` across and `h` tall */ up?: true }
/** Boxes that go where the body goes. `lock`: a coordinate that stays put (a carriage on its rail). `aim`: they turn about x so their +z points at it. */
export interface RigRide { on: On; boxes: readonly RigBox[]; lock?: { x?: number; y?: number; z?: number }; aim?: On | P3 }
/** A straight run between two places: a cable, a strap, a band, a machine's arm. */
/** a place that keeps its distance from the body and its own height (the sled on the floor) */
export interface Trails { by: On; y: number; z: number }
export interface RigLine { from: On | P3; to: On | P3 | Trails; of: Stuff; r?: number }
export interface Rig { /** the same key is the same drawing */ key: string; still: readonly RigBox[]; ride: readonly RigRide[]; lines: readonly RigLine[]; /** how far back the camera stands, m */ radius?: number; y?: number }

const b = (of: Stuff, w: number, h: number, d: number, x: number, y: number, z: number, more: Partial<RigBox> = {}): RigBox => ({ of, w, h, d, x, y, z, ...more });
const pair = (of: Stuff, w: number, h: number, d: number, x: number, y: number, z: number, more: Partial<RigBox> = {}): RigBox[] => [b(of, w, h, d, -x, y, z, more), b(of, w, h, d, x, y, z, more)];
const line = (of: Stuff, from: On | P3, to: On | P3 | Trails, r?: number): RigLine => ({ of, from, to, ...(r ? { r } : {}) });
const make = (key: string, r: Partial<Rig>): Rig => ({ key, still: [], ride: [], lines: [], ...r });

// ── the guided bar ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Two rails either side of the plates' inside, and the carriage that keeps the bar on them. The bar itself is in the hands (heldGear). `z`: exerciseMachines.ts SMITH_Z. */
const smith = (z: number, on: On = 'hands'): Rig => make(`smith${z}${on}`, {
  still: [...pair('steel', 0.035, 2.10, 0.035, 0.58, 1.05, z), ...pair('frame', 0.06, 0.05, 1.10, 0.58, 0.025, z), b('frame', 1.22, 0.06, 0.06, 0, 2.12, z)],
  ride: [{ on, lock: { x: 0, z }, boxes: pair('iron', 0.07, 0.12, 0.08, 0.58, 0, 0) }], radius: 3.3, y: 1.0,
});
const SMITH: Readonly<Record<string, readonly [number, On?]>> = {
  ex_smith_bench: [-0.38], ex_smith_bench_close: [-0.35], ex_smith_incline: [-0.20], ex_smith_decline: [-0.31], ex_smith_press: [0.17], ex_smith_squat: [-0.04], ex_smith_pistol: [-0.03], ex_smith_row: [0.30], ex_smith_rdl: [0.17],
  ex_smith_upright_one: [0.20], ex_upright_row: [0.18], ex_smith_clean: [0.17], ex_smith_lunge_jump: [-0.03], ex_smith_calf: [-0.03], ex_bulgarian_bar: [-0.01], ex_toe_raise_bar: [-0.03], ex_shrug_behind: [-0.10], ex_incline_shoulder_raise: [-0.24],
  ex_chair_squat: [-0.10], ex_leg_press_bar: [0.05, 'feet'], ex_hip_raise_bar: [0.05, 'feet'],
};
/** the bar is under the feet, not in the hands: it is drawn with the carriage */
const FEET_BAR = new Set(['ex_leg_press_bar', 'ex_hip_raise_bar']);

// ── the cable: where its pulley is ─────────────────────────────────────────────────────────────────────────────────────
const LOW = 0.12, HIGH = 2.05;
interface Pull { at: P3; to: On }
const one = (x: number, y: number, z: number, to: On = 'hands'): Pull[] => [{ at: [x, y, z], to }];
const each = (x: number, y: number, z: number, cross = false): Pull[] => [{ at: [cross ? x : -x, y, z], to: 'left' }, { at: [cross ? -x : x, y, z], to: 'right' }];
/** The pulley (low by the floor, at the chest, or high over the head) and the hand or foot its cable ends at, a loop at a time. A band that is anchored runs the same way. */
export const PULLEY: Readonly<Record<string, readonly Pull[]>> = {
  ex_chest_press_seat: each(0.34, 0.98, -0.90), ex_chest_press_incline: each(0.34, 0.35, -0.90), ex_chest_press_decline: each(0.34, 1.5, -0.90), ex_chest_press_stand: each(0.34, 1.32, -0.95),
  ex_curl: one(0, LOW, 0.75), ex_curl_hammer: one(0, LOW, 0.75), ex_curl_reverse: one(0, LOW, 0.75), ex_curl_one: one(0.20, LOW, 0.75, 'right'), ex_high_curl: each(1.15, 1.50, 0.05), ex_lying_cable_curl: one(0, LOW, 1.35), ex_preacher_curl: one(0, LOW, 0.95),
  ex_deadlift: one(0, 0.06, 0.62), ex_pull_through: one(0, LOW, -1.05),
  ex_reverse_crunch: one(0, LOW, 1.45, 'feet'), ex_rope_crunch_kneel: one(0, HIGH, 0.45), ex_rope_crunch_twist: one(0, HIGH, 0.45), ex_rope_crunch_seat: one(0, HIGH, -0.50), ex_rope_crunch_stand: one(0, HIGH, -0.50),
  ex_crossover: each(1.20, HIGH, -0.10), ex_crossover_low: each(1.20, LOW, -0.10), ex_crossover_one: one(1.20, 1.45, -0.10, 'right'), ex_fly: each(1.20, LOW, -0.42), ex_incline_fly: each(1.20, LOW, -0.22), ex_iron_cross: each(1.20, HIGH, 0),
  ex_wrist_curl: one(0, LOW, 1.0), ex_hip_adduction_stand: one(-1.15, LOW, 0.08, 'footL'), ex_hip_extension_stand: one(-0.03, LOW, 0.85, 'footL'), ex_hip_flexion_stand: one(-0.03, LOW, -0.95, 'footL'),
  ex_press: each(0.55, LOW, -0.10), ex_press_alt: each(0.55, LOW, -0.10), ex_seated_press: each(0.55, LOW, -0.10),
  ex_pulldown: one(0, HIGH, 0.10), ex_pulldown_close: one(0, HIGH, 0.12), ex_pulldown_behind: one(0, HIGH, -0.02), ex_pulldown_one: one(0.26, HIGH, 0.04, 'right'), ex_straight_arm_pulldown: one(0, HIGH, 0.85),
  ex_front_raise: one(0, LOW, -0.55), ex_lateral_raise_one: one(-0.75, LOW, 0.12, 'right'), ex_reverse_fly: each(0.80, LOW, 0.20, true), ex_seated_lateral_raise: each(0.80, LOW, 0.16, true),
  ex_face_pull: one(0, 1.62, 1.05), ex_pull_apart: each(0.70, 1.62, 1.00, true),
  ex_chop_standing: one(1.15, HIGH, 0.20), ex_lift_standing: one(1.15, LOW, 0.20), ex_er_side: one(-1.10, 1.12, 0.18, 'right'), ex_ir_side: one(1.15, 1.12, 0.18, 'right'),
  ex_cable_row_one: one(0.16, 0.85, 1.20, 'right'), ex_kneel_high_row: one(0, HIGH, 1.00), ex_kneel_high_row_one: one(0.14, HIGH, 1.00, 'right'), ex_row_to_neck: one(0, 0.40, 1.30), ex_seated_row: one(0, 0.40, 1.30), ex_seated_row_one: one(0.12, 0.40, 1.30, 'right'),
  ex_incline_triceps: one(0, HIGH, -1.15), ex_kneel_cable_triceps: one(0, HIGH, -0.85), ex_pushdown: one(0, HIGH, 0.45), ex_pushdown_one: one(0.16, HIGH, 0.45, 'right'), ex_skull_crusher: one(0, LOW, -1.50), ex_triceps_overhead: one(0, LOW, -0.75), ex_triceps_overhead_one: one(0.06, LOW, -0.75, 'right'),
  ex_shrug: each(0.24, 0.06, 0.50), ex_upright_row: one(0, 0.06, 0.55), ex_band_row: one(0, 1.18, 1.25), ex_band_pull_apart: [],
};
/** A press-out resisted from the side (every Pallof hold): the pulley level with the chest, a step to the body's right. */
const SIDE_ON = /^ex_pallof/;
const kneeling = (clip: string) => /kneel|hk_|half|tall/.test(clip);
export const pullsOf = (clip: string): readonly Pull[] | null => PULLEY[clip] ?? (SIDE_ON.test(clip) ? one(1.20, kneeling(clip) ? 0.80 : 1.25, 0.15) : null);
/** the lying curl on a high pulley is the skull crusher's elbow bend with the cable overhead, not behind */
const OVERHEAD_PULL: ReadonlySet<string> = new Set(['lying-close-grip-bar-curl-on-high-pulley']);

const tower = (at: P3): RigBox[] => { const away = Math.hypot(at[0], at[2]) || 1, x = at[0] + (at[0] / away) * 0.10, z = at[2] + (at[2] / away) * 0.10; return [b('frame', 0.10, 2.16, 0.10, x, 1.08, z), b('frame', 0.34, 0.05, 0.34, x, 0.025, z), b('iron', 0.07, 0.09, 0.09, at[0], at[1], at[2])]; };
function cable(clip: string, slug: string): Rig | null {
  const pulls = OVERHEAD_PULL.has(slug) ? one(0, HIGH, -0.36) : pullsOf(clip); if (!pulls?.length) return null;
  const seen = new Map(pulls.map((p) => [p.at.join(), p.at])), wide = pulls.some((p) => Math.abs(p.at[0]) > 0.9), up = pulls.some((p) => p.at[1] > 1.4);
  return make(`cable:${clip}:${slug === '' ? '' : OVERHEAD_PULL.has(slug)}`, {
    // (a pulley over the head hangs from its own arm: a post there would stand in the body)
    still: [...seen.values()].flatMap((at) => (Math.hypot(at[0], at[2]) < 0.42 ? [b('frame', 0.08, 0.08, 1.0, at[0], 2.16, at[2] + 0.46), b('frame', 0.10, 2.16, 0.10, at[0], 1.08, at[2] + 0.96), b('iron', 0.07, 0.09, 0.09, at[0], at[1], at[2])] : tower(at))),
    lines: pulls.map((p) => line('cable', p.at, p.to)), radius: wide ? 3.7 : up ? 3.3 : 3.0, y: up || wide ? 1.05 : 0.9,
  });
}

// ── the machines ───────────────────────────────────────────────────────────────────────────────────────────────────────
const HANDLES = (len = 0.13): RigRide[] => (['left', 'right'] as const).map((on) => ({ on, boxes: [b('steel', len, 0.03, 0.03, 0, 0, 0, { cyl: true })] }));
/** Two arms from a pivot either side to the two hands. */
const arms = (x: number, y: number, z: number, r = 0.022): RigLine[] => [line('frame', [-x, y, z], 'left', r), line('frame', [x, y, z], 'right', r)];
const BACK_PAD = b('pad', 0.34, 0.66, 0.07, 0, 0.86, -0.19);
const MAST = (z: number, h = 1.7): RigBox => b('frame', 0.12, h, 0.10, 0, h / 2, z);
const SHOULDER_PADS: RigRide = { on: 'shoulders', boxes: [...pair('pad', 0.13, 0.07, 0.24, 0.16, 0.10, 0.02), ...pair('frame', 0.05, 0.05, 0.40, 0.16, 0.14, -0.14), b('frame', 0.40, 0.06, 0.06, 0, 0.14, -0.34)] };
/** The roller on the front (`y` −) or the back (+) of the shins, on an arm from the machine's pivot at the knee. */
const LEG_PAD = (y: number, pivot: P3): Pick<Rig, 'ride' | 'lines'> => ({ ride: [{ on: 'shins', aim: 'knees', boxes: [b('pad', 0.50, 0.10, 0.10, 0, y, -0.02, { cyl: true })] }], lines: [line('frame', pivot, 'shins', 0.022)] });
const MACHINES: Readonly<Record<string, Rig>> = {
  chestpress: make('chestpress', { still: [BACK_PAD, MAST(-0.32), ...pair('frame', 0.05, 0.05, 0.50, 0.30, 1.62, -0.10)], ride: HANDLES(), lines: arms(0.30, 1.62, 0.12), radius: 2.9, y: 0.85 }),
  chestincline: make('chestincline', { still: [{ ...BACK_PAD, rx: 0.35, z: -0.22 }, MAST(-0.42)], ride: HANDLES(), lines: arms(0.32, 0.30, -0.10), radius: 2.9, y: 0.85 }),
  chestdecline: make('chestdecline', { still: [BACK_PAD, MAST(-0.32)], ride: HANDLES(), lines: arms(0.32, 1.66, -0.10), radius: 2.9, y: 0.85 }),
  shoulderpress: make('shoulderpress', { still: [BACK_PAD, MAST(-0.34, 1.3)], ride: HANDLES(), lines: arms(0.34, 1.02, -0.36), radius: 3.1, y: 0.95 }),
  highrow: make('highrow', { still: [b('pad', 0.30, 0.36, 0.07, 0, 0.92, 0.24), MAST(0.62, 1.9)], ride: HANDLES(), lines: arms(0.26, 1.86, 0.60), radius: 3.1, y: 0.95 }),
  isorow: make('isorow', { still: [b('pad', 0.26, 0.36, 0.07, 0, 0.72, 0.22), MAST(1.02, 1.5)], ride: HANDLES(), lines: arms(0.24, 1.42, 0.98), radius: 3.0, y: 0.8 }),
  pecdeck: make('pecdeck', { still: [BACK_PAD, MAST(-0.32), b('frame', 0.96, 0.06, 0.06, 0, 1.66, -0.10)], ride: HANDLES(0.05), lines: arms(0.44, 1.64, -0.08), radius: 2.9, y: 0.85 }),
  rearpecdeck: make('rearpecdeck', { still: [b('pad', 0.30, 0.50, 0.07, 0, 0.90, 0.23), MAST(0.40), b('frame', 0.96, 0.06, 0.06, 0, 1.66, 0.20)], ride: HANDLES(0.05), lines: arms(0.44, 1.64, 0.18), radius: 2.9, y: 0.85 }),
  curl: make('curl', { still: [MAST(0.52, 0.9)], ride: [{ on: 'hands', boxes: [b('steel', 0.44, 0.03, 0.03, 0, 0, 0, { cyl: true })] }], lines: [line('frame', [-0.30, 0.80, 0.24], 'left', 0.02), line('frame', [0.30, 0.80, 0.24], 'right', 0.02)], radius: 2.6, y: 0.75 }),
  tricepsext: make('tricepsext', { still: [MAST(0.56, 0.9)], ride: HANDLES(0.10), lines: arms(0.30, 0.80, 0.24, 0.02), radius: 2.6, y: 0.75 }),
  dip: make('dip', { still: [BACK_PAD, MAST(-0.34, 1.2)], ride: HANDLES(), lines: arms(0.30, 0.92, -0.38), radius: 2.7, y: 0.75 }),
  crunch: make('crunch', { still: [{ ...BACK_PAD, h: 0.36, y: 0.66 }, MAST(-0.36, 1.6), b('pad', 0.44, 0.09, 0.09, 0, 0.24, 0.52, { cyl: true }), b('frame', 0.05, 0.40, 0.05, 0, 0.20, 0.36)], ride: [...HANDLES(0.05), { on: 'elbows', boxes: pair('pad', 0.12, 0.05, 0.18, 0.17, -0.05, 0) }], lines: arms(0.26, 1.56, -0.34), radius: 2.8, y: 0.8 }),
  legext: make('legext', { still: [BACK_PAD, ...pair('steel', 0.03, 0.03, 0.12, 0.21, 0.52, 0.02)], ...LEG_PAD(-0.11, [0.27, 0.52, 0.42]), radius: 2.7, y: 0.7 }),
  legcurlseat: make('legcurlseat', { still: [BACK_PAD, b('pad', 0.44, 0.09, 0.10, 0, 0.66, 0.34, { cyl: true })], ...LEG_PAD(0.11, [0.27, 0.52, 0.42]), radius: 2.7, y: 0.7 }),
  legcurllie: make('legcurllie', { ...LEG_PAD(0.11, [0.25, 0.46, -0.44]), radius: 2.9, y: 0.6 }),
  legcurlstand: make('legcurlstand', { still: [b('pad', 0.40, 0.22, 0.07, 0, 0.72, 0.14), MAST(0.30, 1.25), b('steel', 0.46, 0.03, 0.03, 0, 1.06, 0.22, { cyl: true })], ride: [{ on: 'shinR', aim: 'kneeR', boxes: [b('pad', 0.18, 0.10, 0.10, 0, 0.10, -0.02, { cyl: true })] }], lines: [line('frame', [0.24, 0.52, 0.06], 'shinR', 0.02)], radius: 2.7, y: 0.85 }),
  abductor: make('abductor', { still: [BACK_PAD, ...pair('steel', 0.03, 0.03, 0.14, 0.26, 0.52, 0.05)], ride: [{ on: 'kneeL', boxes: [b('pad', 0.06, 0.16, 0.22, -0.10, 0.02, -0.06)] }, { on: 'kneeR', boxes: [b('pad', 0.06, 0.16, 0.22, 0.10, 0.02, -0.06)] }], lines: [line('frame', [-0.10, 0.34, 0.06], 'footL', 0.02), line('frame', [0.10, 0.34, 0.06], 'footR', 0.02)], radius: 2.7, y: 0.7 }),
  adductor: make('adductor', { still: [BACK_PAD, ...pair('steel', 0.03, 0.03, 0.14, 0.26, 0.52, 0.05)], ride: [{ on: 'kneeL', boxes: [b('pad', 0.05, 0.16, 0.20, 0.09, 0.02, -0.06)] }, { on: 'kneeR', boxes: [b('pad', 0.05, 0.16, 0.20, -0.09, 0.02, -0.06)] }], lines: [line('frame', [-0.10, 0.34, 0.06], 'footL', 0.02), line('frame', [0.10, 0.34, 0.06], 'footR', 0.02)], radius: 2.7, y: 0.7 }),
  seatedcalf: make('seatedcalf', { still: [b('frame', 0.44, 0.08, 0.20, 0, 0.04, 0.66)], ride: [{ on: 'knees', boxes: [b('pad', 0.50, 0.09, 0.14, 0, 0.11, -0.05), b('frame', 0.05, 0.05, 0.60, 0, 0.17, 0.22), b('iron', 0.05, 0.30, 0.30, 0, 0.17, 0.44, { cyl: true })] }], radius: 2.6, y: 0.65 }),
  standcalf: make('standcalf', { still: [MAST(-0.44, 2.0)], ride: [SHOULDER_PADS, ...HANDLES(0.10)], radius: 3.1, y: 1.0 }),
  padshrug: make('padshrug', { still: [MAST(-0.44, 2.0)], ride: [SHOULDER_PADS], radius: 3.0, y: 0.95 }),
  levershrug: make('levershrug', { still: [...pair('frame', 0.08, 0.30, 0.08, 0.32, 0.15, -0.90)], ride: (['left', 'right'] as const).map((on) => ({ on, boxes: [b('steel', 0.03, 0.03, 0.34, 0, 0, 0), b('iron', 0.05, 0.36, 0.36, on === 'left' ? -0.16 : 0.16, 0, 0.10, { cyl: true })] })), lines: arms(0.32, 0.30, -0.90, 0.025), radius: 3.0, y: 0.85 }),
  hack: make('hack', { still: [b('frame', 0.62, 0.05, 0.44, 0, 0.0, 0.36), ...pair('steel', 0.04, 0.04, 1.90, 0.30, 0.98, -0.32, { rx: -1.32 })], ride: [{ on: 'shoulders', boxes: pair('pad', 0.12, 0.08, 0.20, 0.16, 0.09, 0.02) }], radius: 3.0, y: 0.9 }),
  liesquat: make('liesquat', { still: [b('frame', 0.60, 0.05, 0.40, 0, 0.0, 0.46), ...pair('steel', 0.04, 0.04, 1.90, 0.32, 0.86, -0.62, { rx: -0.98 })], ride: [{ on: 'shoulders', boxes: pair('pad', 0.12, 0.09, 0.18, 0.16, 0.10, 0.02) }], radius: 3.1, y: 0.8 }),
  legpress: make('legpress', { still: [...pair('steel', 0.04, 0.04, 1.30, 0.36, 0.86, 0.86, { rx: -0.80 }), ...pair('steel', 0.03, 0.03, 0.14, 0.30, 0.42, -0.04)], ride: [{ on: 'feet', boxes: [b('frame', 0.62, 0.05, 0.52, 0, 0.09, 0.12, { rx: 0.78 }), ...pair('iron', 0.05, 0.32, 0.32, 0.40, 0.17, 0.20, { cyl: true })] }], radius: 3.1, y: 0.75 }),
  // ── the machines the legs keep turning ──
  treadmill: make('treadmill', { still: [b('iron', 0.56, 0.012, 1.60, 0, 0.004, 0), ...pair('frame', 0.09, 0.10, 1.70, 0.34, 0.05, 0.02), ...pair('frame', 0.05, 1.20, 0.05, 0.34, 0.60, 0.80), ...pair('steel', 0.03, 0.03, 0.46, 0.34, 0.98, 0.58), b('frame', 0.74, 0.22, 0.06, 0, 1.22, 0.82, { rx: 0.4 })], radius: 3.7, y: 0.95 }),
  elliptical: make('elliptical', { ride: [...(['footL', 'footR'] as const).map((on) => ({ on, boxes: [b('pad', 0.15, 0.04, 0.36, 0, -0.115, 0.06)] })), ...HANDLES(0.05)], lines: [line('frame', [-0.18, 0.50, 0.56], 'left', 0.018), line('frame', [0.18, 0.50, 0.56], 'right', 0.018), line('frame', 'footL', [-0.12, 0.16, 0.62], 0.02), line('frame', 'footR', [0.12, 0.16, 0.62], 0.02)], radius: 3.4, y: 0.95 }),
  stepper: make('stepper', { ride: (['footL', 'footR'] as const).map((on) => ({ on, boxes: [b('pad', 0.16, 0.04, 0.32, 0, -0.115, 0.06)] })), lines: [line('frame', 'footL', [-0.12, 0.24, 0.60], 0.022), line('frame', 'footR', [0.12, 0.24, 0.60], 0.022)], radius: 3.3, y: 0.95 }),
  // (STEP_MILL in exerciseMachines.ts: the three steps the feet are on, their tops half-way down their travel)
  stepmill: make('stepmill', { still: [...[0, 1, 2, 3].map((i) => b(i % 2 ? 'iron' : 'frame', 0.56, 0.05, 0.27, 0, 0.055 + 0.20 * i + 0.10, -0.16 + 0.25 * i)), ...[0, 1, 2, 3].map((i) => b('iron', 0.56, 0.16, 0.02, 0, 0.23 + 0.20 * i, -0.03 + 0.25 * i))], radius: 3.7, y: 1.05 }),
  fanbike: make('fanbike', { ride: [...HANDLES(0.05), ...(['footL', 'footR'] as const).map((on) => ({ on, boxes: [b('iron', 0.10, 0.02, 0.09, 0, -0.10, 0.10)] }))], lines: [line('frame', [-0.17, 0.36, 0.42], 'left', 0.018), line('frame', [0.17, 0.36, 0.42], 'right', 0.018)], radius: 3.0, y: 0.8 }),
};
/** Which machine an entry's words mean, by its variation and the loop that shows it. */
const machineOf = (clip: string, variation: string): string | null => {
  if (/treadmill/.test(variation)) return 'treadmill';
  if (clip === 'ex_shrug') return /calf/.test(variation) ? 'padshrug' : 'levershrug';
  if (clip === 'ex_deadlift_trap') return 'levershrug';
  return ({ ex_chest_press_seat: 'chestpress', ex_chest_press_incline: 'chestincline', ex_chest_press_decline: 'chestdecline', ex_seated_press: 'shoulderpress', ex_seated_high_row: 'highrow', ex_seated_row: 'isorow', ex_pec_deck: 'pecdeck', ex_rear_pec_deck: 'rearpecdeck',
    ex_preacher_curl: 'curl', ex_machine_triceps: 'tricepsext', ex_dip_machine: 'dip', ex_ab_machine: 'crunch', ex_leg_extension: 'legext', ex_leg_extension_one: 'legext', ex_seated_leg_curl: 'legcurlseat', ex_lying_leg_curl: 'legcurllie', ex_standing_leg_curl: 'legcurlstand',
    ex_seat_abduction: 'abductor', ex_seat_adduction: 'adductor', ex_seated_calf: 'seatedcalf', ex_machine_calf: 'standcalf', ex_hack_squat: 'hack', ex_lying_machine_squat: 'liesquat', ex_leg_press: 'legpress', ex_calf_press: 'legpress',
    ex_elliptical: 'elliptical', ex_stair_climber: 'stepper', ex_step_mill: 'stepmill', ex_air_bike: 'fanbike' } as Record<string, string>)[clip] ?? null;
};

// ── the sled, and the strongman's implements ───────────────────────────────────────────────────────────────────────────
/** A flat sled `away` from the hips (− behind, + in front), a plate on its post, that keeps its distance as the body walks. */
const sled = (key: string, away: number, to: readonly On[], y = 0.16): Rig => make(key, {
  ride: [{ on: 'hips', lock: { x: 0, y: 0 }, boxes: [b('frame', 0.62, 0.05, 0.80, 0, 0.045, away), b('steel', 0.04, 0.34, 0.04, 0, 0.22, away), b('iron', 0.40, 0.05, 0.40, 0, 0.10, away), b('iron', 0.40, 0.05, 0.40, 0, 0.155, away), b('steel', 0.03, 0.03, 0.03, 0, y, away - Math.sign(away) * 0.40)] }],
  lines: to.map((on) => line('rope', on, { by: 'hips', y, z: away - Math.sign(away) * 0.40 }, 0.012)), radius: 4.4, y: 0.9,
});
const PROWLER = make('prowler', { still: [...pair('frame', 0.08, 0.05, 1.20, 0.30, 0.03, 0.86), ...pair('steel', 0.04, 1.05, 0.04, 0.24, 0.55, 0.58), b('frame', 0.60, 0.05, 0.05, 0, 0.30, 0.58), b('steel', 0.04, 0.40, 0.04, 0, 0.24, 1.02), b('iron', 0.40, 0.10, 0.40, 0, 0.12, 1.02)], radius: 3.4, y: 0.8 });
const IMPLEMENTS: Readonly<Record<string, Rig>> = {
  // the wheel's long arm across the elbows, out to the post it turns round; the load on its far end
  wheel: make('wheel', { ride: [{ on: 'elbows', boxes: [b('steel', 2.10, 0.06, 0.06, 0.72, 0.05, 0.05, { cyl: true }), b('frame', 0.12, 1.20, 0.12, 1.76, -0.56, 0.05), b('iron', 0.24, 0.46, 0.46, 1.30, 0.05, 0.05, { cyl: true })] }], radius: 4.4, y: 0.9 }),
  yoke: make('yoke', { ride: [{ on: 'shoulders', boxes: [b('pad', 1.50, 0.08, 0.08, 0, 0.08, -0.10, { cyl: true }), ...pair('frame', 0.06, 1.50, 0.06, 0.74, -0.52, -0.10), ...pair('frame', 0.07, 0.05, 1.00, 0.74, -1.26, -0.10), ...pair('iron', 0.06, 0.38, 0.38, 0.86, -1.02, -0.10, { cyl: true })] }], radius: 4.6, y: 0.95 }),
  // a frame round the body, held by a handle at each side
  frame: make('frame', { ride: [{ on: 'hands', boxes: [...pair('steel', 0.04, 0.04, 1.70, 0.29, 0, 0), b('frame', 0.62, 0.05, 0.05, 0, 0, -0.84), ...pair('iron', 0.06, 0.40, 0.40, 0.38, 0, 0.72, { cyl: true }), ...pair('iron', 0.06, 0.40, 0.40, 0.38, 0, -0.72, { cyl: true })] }], radius: 4.4, y: 0.85 }),
  // the frame's handles run back under the car's sill: the car's end is a plain block
  car: make('car', { still: [b('iron', 1.50, 0.62, 0.70, 0, 0.62, 1.75), b('frame', 1.50, 0.16, 0.90, 0, 0.36, 1.68)], lines: [line('steel', [-0.30, 0.34, 1.36], 'left', 0.03), line('steel', [0.30, 0.34, 1.36], 'right', 0.03)], ride: (['left', 'right'] as const).map((on) => ({ on, boxes: [b('steel', 0.035, 0.035, 0.20, 0, 0, 0)] })), radius: 3.8, y: 0.85 }),
  stone: make('stone', { ride: [{ on: 'hands', boxes: [b('stone', 0.36, 0.36, 0.36, 0, 0.02, 0.05, { ball: true })] }], radius: 3.0, y: 0.85 }),
  keg: make('keg', { ride: [{ on: 'hands', boxes: [b('steel', 0.44, 0.32, 0.32, 0, 0.02, 0.05, { cyl: true })] }], radius: 3.0, y: 0.85 }),
  log: make('log', { ride: [{ on: 'hands', boxes: [b('wood', 0.86, 0.24, 0.24, 0, 0, 0.02, { cyl: true }), ...pair('iron', 0.06, 0.40, 0.40, 0.52, 0, 0.02, { cyl: true })] }], radius: 3.3, y: 1.0 }),
  tire: make('tire', { ride: [{ on: 'hands', aim: [0, 0.17, 1.62], boxes: [b('iron', 1.10, 0.34, 1.10, 0, 0, 0.55, { up: true })] }], radius: 4.2, y: 0.85 }),
  bell: make('bell', { ride: [{ on: 'right', boxes: [b('steel', 0.20, 0.06, 0.06, 0, 0, 0, { cyl: true }), ...pair('iron', 0.14, 0.21, 0.21, 0.16, 0, 0, { cyl: true })] }], radius: 3.4, y: 1.1 }),
};
const implementOf = (clip: string, variation: string): Rig | null => {
  switch (clip) {
    case 'ex_carry_zercher': return IMPLEMENTS.wheel; case 'ex_carry_yoke': return IMPLEMENTS.yoke; case 'ex_carry': return IMPLEMENTS.frame;
    case 'ex_deadlift_trap': return /car/.test(variation) ? IMPLEMENTS.car : IMPLEMENTS.frame; case 'ex_ground_load': return /keg/.test(variation) ? IMPLEMENTS.keg : IMPLEMENTS.stone;
    case 'ex_bb_clean_press': return IMPLEMENTS.log; case 'ex_tire_flip': return IMPLEMENTS.tire; case 'ex_circus_bell': return IMPLEMENTS.bell; default: return null;
  }
};
const sledOf = (clip: string): Rig | null => {
  switch (clip) {
    case 'ex_sled_push': return PROWLER; case 'ex_bear_crawl': case 'ex_sled_harness': return sled(`sled:${clip}`, -2.0, ['shoulders'], 0.12);
    case 'ex_sled_press_walk': case 'ex_triceps_overhead': return sled(`sled:${clip}`, -1.8, ['left', 'right']);
    case 'ex_sled_drag_back': case 'ex_band_row': case 'ex_pull_apart': case 'ex_sled_overhead_back': return sled(`sled:${clip}`, 2.0, ['left', 'right']); default: return null;
  }
};

// ── the long band ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** A plain figure holding the band's far end at `at`, leaning away from the athlete; `turn` faces them. */
function partner(at: P3): Pick<Rig, 'still' | 'lines'> {
  const d = Math.hypot(at[0], at[2]) || 1, ux = at[0] / d, uz = at[2] / d, px = -uz, pz = ux, P = (back: number, side: number, y: number): P3 => [at[0] + ux * back + px * side, y, at[2] + uz * back + pz * side];
  const h = Math.min(1.25, Math.max(0.75, at[1])), L = (from: P3, to: P3, r: number) => line('person', from, to, r), neck = P(0.62, 0, 1.44), hip = P(0.46, 0, 0.92), head = P(0.64, 0, 1.64);
  return { still: [b('person', 0.21, 0.21, 0.21, head[0], head[1], head[2], { ball: true })], lines: [
    L(neck, hip, 0.115), ...([-1, 1] as const).flatMap((s) => [L(P(0.60, s * 0.17, 1.38), P(0.34, s * 0.20, (1.38 + h) / 2 - 0.06), 0.045), L(P(0.34, s * 0.20, (1.38 + h) / 2 - 0.06), P(0.02, s * 0.05, h), 0.038), L(P(0.46, s * 0.09, 0.92), P(0.28, s * 0.14, 0.50), 0.07), L(P(0.28, s * 0.14, 0.50), P(s < 0 ? 0.20 : 0.42, s * 0.15, 0.06), 0.05)])] };
}
/** A band has two sides, so it is drawn as two runs a hand apart where it meets the body, one at the far end. */
function bandRig(run: BandRun, hold: BandHold): Rig {
  const at = run.at, h = hold === 'partner' ? Math.min(1.25, Math.max(0.75, at[1])) : at[1], end: P3 = [at[0], h, at[2]], far = hold === 'partner' ? partner(end) : { still: at[1] > 1.95 && Math.hypot(at[0], at[2]) < 0.6 ? [b('steel', 1.10, 0.05, 0.05, at[0], at[1] + 0.03, at[2], { cyl: true })] : at[1] < 0.2 && Math.hypot(at[0], at[2]) < 0.5 ? [] : [b('steel', 0.09, 2.10, 0.09, at[0], 1.05, at[2]), b('iron', 0.44, 0.05, 0.44, at[0], 0.025, at[2]), b('iron', 0.11, 0.05, 0.11, end[0], end[1], end[2])], lines: [] as readonly RigLine[] };
  const hips = run.on === 'hips';
  return make(`band:${run.on}:${at.join()}:${hold}`, {
    still: far.still, ride: hips ? [{ on: 'hips', boxes: [b('band', 0.40, 0.05, 0.34, 0, -0.04, 0.0, { hoop: true })] }] : [],
    lines: [...far.lines, ...(run.on === 'hands' ? [line('band', end, 'left', 0.013), line('band', end, 'right', 0.013)] : hips ? [line('band', end, 'hips', 0.018)] : [line('band', end, run.on, 0.015)])],
    radius: Math.max(3.4, (hold === 'partner' ? 3.4 : 2.4) + Math.hypot(at[0], at[2])), y: 0.95,
  });
}
/** The band an entry already names (its own equipment): from an anchor, from under the feet, or hand to hand. */
function ownBand(clip: string, e: RigEntry, hold: BandHold): Rig | null {
  const words = `${e.name} ${e.setup} ${e.cues.join(' ')}`.toLowerCase();
  if (/pull-apart|pull apart|scap retraction/.test(words)) return make(`band:hands:${clip}`, { lines: [line('band', 'left', 'right', 0.013)] });
  if (/band-resisted sprint|partner|anchor|post|rack|resisted (start|sprint|broad)|pallof|row|face pull|pulldown|pushdown|pull-through|pull through/.test(words)) { const p = pullsOf(clip)?.[0]; if (p) return bandRig({ on: p.to === 'left' || p.to === 'right' ? (pullsOf(clip)!.length > 1 ? 'hands' : p.to) : (p.to as BandRun['on']), at: p.at }, hold); }
  if (/stand on|under (your|both|the) f(oo|ee)t|standing on/.test(words)) return make(`band:feet:${clip}`, { lines: [line('band', 'footL', 'left', 0.013), line('band', 'footR', 'right', 0.013)] });
  return null;
}

/** The loop a band way is shown with: the same movement with nothing on the back or in the hands but the band. */
const FREE: Readonly<Record<string, string>> = { ex_squat_bar: 'ex_squat', ex_smith_squat: 'ex_squat', ex_squat_front: 'ex_squat', ex_box_squat_bar: 'ex_squat_box', ex_hinge: 'ex_bw_hinge', ex_smith_rdl: 'ex_bw_hinge', ex_good_morning: 'ex_bw_hinge', ex_deadlift: 'ex_bw_hinge', ex_sumo_deadlift: 'ex_bw_hinge', ex_deadlift_trap: 'ex_bw_hinge', ex_bulgarian_bar: 'ex_bulgarian', ex_walking_lunge_bar: 'ex_walking_lunge_bw', ex_lunge_bar: 'ex_lunge', ex_reverse_lunge_bar: 'ex_reverse_lunge', ex_step_up_bar: 'ex_step_up' };
export function bandClip(e: RigEntry, clip: string | null): string | null {
  const id = longBandFor(e)?.id; if (!id || !clip) return clip;
  return id === 'row' ? 'ex_band_row' : id === 'face' ? 'ex_face_pull' : id === 'press' && e.family !== 'throw' ? 'ex_chest_press_stand' : FREE[clip] ?? clip;
}

export interface RigEntry { name: string; family: string; variation: string; slug: string; equipment: readonly string[]; pattern: string; category: string; plane: string; setup: string; cues: readonly string[] }
const isSmith = (e: Pick<RigEntry, 'variation' | 'name'>) => /smith/i.test(e.name) || /^lung-sprint$/.test(e.variation);
/** What the stage draws the body joined to, or null. `band`: show the long-band way of doing it, held by an anchor or a partner. */
export function rigFor(e: RigEntry, clip: string | null, band: BandHold | null = null): Rig | null {
  if (!clip) return null; const has = (q: string) => e.equipment.includes(q);
  if (band) { const way = longBandFor(e); if (way) return bandRig(way.run, band); }
  if (SMITH[clip] && has('machine') && (isSmith(e) || clip.startsWith('ex_smith') || clip === 'ex_chair_squat')) {
    const [z, on] = SMITH[clip], r = smith(z, on); if (!FEET_BAR.has(clip)) return r;
    return { ...r, key: `${r.key}:foot`, ride: [{ on: 'feet', lock: { x: 0, z }, boxes: [...pair('iron', 0.07, 0.12, 0.08, 0.58, 0.11, 0), b('steel', 1.60, 0.03, 0.03, 0, 0.11, 0, { cyl: true }), ...pair('iron', 0.045, 0.40, 0.40, 0.72, 0.11, 0, { cyl: true })] }] };
  }
  if (has('strongman')) return implementOf(clip, e.variation);
  if (has('sled')) return sledOf(clip);
  if (has('machine') || has('treadmill') || has('bike')) { const m = machineOf(clip, e.variation); return m ? MACHINES[m] : null; }
  if (has('cable')) return cable(clip, e.slug);
  if (has('band')) return ownBand(clip, e, band ?? 'anchor');
  return null;
}
/** The band ways the demo offers: none; an anchor only; or an anchor and a partner. An entry with a band of its own offers both where it is tied to something. */
export function bandHolds(e: RigEntry, clip: string | null): readonly BandHold[] {
  const w = longBandFor(e); if (w) return w.partner ? ['anchor', 'partner'] : ['anchor'];
  const own = clip && e.equipment.includes('band') ? ownBand(clip, e, 'partner') : null; return own && / *:partner$/.test(own.key) && !/1\.95|2\.05|0\.1[02]?,/.test(own.key) ? ['anchor', 'partner'] : [];
}
export const RIG_CLIPS = { smith: Object.keys(SMITH), pulley: Object.keys(PULLEY), machines: Object.keys(MACHINES), implements: Object.keys(IMPLEMENTS) } as const;
