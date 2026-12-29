// WHO HOLDS WHAT (lane/workout-moves, 2026-12-28): which library loops hold something, and how the hand is turned round it. exerciseContact.ts turns
// the hands to it, closes the grip's width on a bar, and the stage reads the same row to close the fingers and to draw what is held. A loop that is
// not here holds nothing we can name (a ball between two palms, a towel, a machine's pads): its hands stay as authored, open.
//
// The turn is said by where the THUMB points, because that stays true all the way through a lift: `in` is an overhand grip (a deadlift, a bench
// press, a pull-up), `out` an underhand one (a curl, a chin-up), `front` the palms facing the body with the arms at the sides (a carry, a lunge
// with dumbbells) or facing down with the arms out (a lateral raise), `up` a hammer grip that turns with the forearm.
export type HoldKind = 'bar' | 'bells' | 'bell';
export type Thumb = 'in' | 'out' | 'front' | 'up';
export interface Hold {
  kind: HoldKind; thumb: Thumb;
  /** which hands hold (default both) */ hands?: 'Left' | 'Right';
  /** half the grip on a bar, m (left out: the loop's own mean) */ grip?: number;
  /** the bar is fixed to the room (a pull-up bar, a rack): it never moves */ fixed?: boolean;
  /** the load drawn is a full-size plate (a squat, a deadlift, a bench press) */ big?: boolean;
  /** the bar turns or tips with the trunk (a twist, a side bend): the hands are turned to it, but it is not held level and square */ loose?: boolean;
  /** the wrists do the lift (a wrist curl): the bend the loop's keys give them is kept, not flattened */ wrists?: boolean;
  /** the wrist bent back under the load, degrees (the bar on the back) */ back?: number;
}
const T = (names: string, h: Hold): [string, Hold][] => names.trim().split(/\s+/).map((n) => [`ex_${n}`, h]);
const ROWS: [string, Hold][] = [
  // a bar, overhand
  ...T('hinge deadlift sumo_deadlift bench_press bench_press_close floor_press incline_press decline_press guillotine_press overhead_squat bb_clean_pull bb_snatch_pull bb_clean_shrug bb_snatch_shrug bb_push_press bb_power_jerk bb_split_jerk bb_jerk_balance bb_squat_jerk bb_jerk_dip shrug_behind', { kind: 'bar', thumb: 'in', big: true }),
  ...T('kickstand_rdl row chest_row upright_row front_raise front_raise_overhead pushdown straight_arm_pulldown press seated_press z_press press_behind_neck bradford_press bradford_seated skull_crusher skull_behind skull_chin incline_triceps pulldown_behind decline_skull triceps_overhead seated_triceps', { kind: 'bar', thumb: 'in' }),
  ...T('wrist_curl_down', { kind: 'bar', thumb: 'in', wrists: true }),
  ...T('squat_bar box_squat_bar bulgarian_bar step_up_bar walking_lunge_bar lunge_bar reverse_lunge_bar good_morning_seat carry_yoke bb_push_press_behind side_split_squat_bar kneel_squat kneel_jump_squat', { kind: 'bar', thumb: 'in', back: 40, big: true }),
  ...T('pullup pullup_eccentric pullup_rear dead_hang scap_pullup hang_leg_raise hang_pike sternum_chin', { kind: 'bar', thumb: 'in', fixed: true }),
  ...T('hang_one', { kind: 'bell', thumb: 'in', fixed: true, hands: 'Right' }), ...T('chinup_one', { kind: 'bell', thumb: 'out', fixed: true, hands: 'Right' }), ...T('bike', { kind: 'bar', thumb: 'in', fixed: true }),
  ...T('bar_triceps', { kind: 'bar', thumb: 'in', fixed: true }), ...T('high_bench_curl', { kind: 'bar', thumb: 'out' }), ...T('row_machine rear_delt_row press_situp decline_pullover decline_press_skull', { kind: 'bar', thumb: 'in' }), ...T('toe_raise_bar pistol_bar', { kind: 'bar', thumb: 'in', back: 40, big: true }),
  // the handles of a machine; the bar astride, a hand either side of the body (not drawn: it runs front to back)
  ...T('ring_dip dip_machine bike_recumbent jefferson_squat', { kind: 'bells', thumb: 'front' }), ...T('rear_pec_deck', { kind: 'bells', thumb: 'up' }),
  ...T('inverted_row inverted_row_feet_up', { kind: 'bar', thumb: 'in', fixed: true }),
  ...T('side_bend_bar seat_twist_bar', { kind: 'bar', thumb: 'in', back: 40, big: true, loose: true }),
  ...T('squat_rack', { kind: 'bells', thumb: 'up' }),
  ...T('curl_reverse', { kind: 'bar', thumb: 'in' }),
  // both hands on one kettlebell's handle
  ...T('deadlift_kb', { kind: 'bar', thumb: 'in', grip: 0.055 }),
  // a bar, underhand
  ...T('curl concentration_bar preacher_curl spider_curl drag_curl seated_curl incline_curl lying_cable_curl', { kind: 'bar', thumb: 'out' }),
  ...T('wrist_curl', { kind: 'bar', thumb: 'out', wrists: true }),
  ...T('chinup', { kind: 'bar', thumb: 'out', fixed: true }),
  // a bar on a cable comes down to the body (marked fixed, the pulldown stood still)
  ...T('pulldown', { kind: 'bar', thumb: 'in' }),
  ...T('pulldown_close', { kind: 'bar', thumb: 'out' }),
  // one in each hand
  ...T('incline_shrug lateral_partial crucifix split_squat lunge reverse_lunge walking_lunge bulgarian step_up step_up_knee step_up_lat step_down_lat carry shrug lateral_raise seated_lateral_raise lateral_raise_alt lateral_raise_one seated_lateral_raise_one curtsy_lunge sl_rdl calf_raise calf_raise_step sl_box_squat march_carry squat_db squat_db_box deadlift_trap', { kind: 'bells', thumb: 'front' }),
  ...T('press_alt seated_press_alt incline_press_alt z_press_alt floor_press_alt fly incline_fly decline_fly tate_press', { kind: 'bells', thumb: 'in' }),
  ...T('curl_alt seated_curl_alt incline_curl_alt high_curl', { kind: 'bells', thumb: 'out' }),
  ...T('curl_hammer row_alt renegade_row kickback seated_kickback reverse_fly seated_reverse_fly', { kind: 'bells', thumb: 'up' }),
  // one bell, one hand
  ...T('carry_suitcase side_bend deadlift_side', { kind: 'bell', thumb: 'front', hands: 'Right' }),
];
const HOLDS: ReadonlyMap<string, Hold> = new Map(ROWS);
export const holdOf = (clip: string): Hold | null => HOLDS.get(clip) ?? null;
export const HOLD_CLIPS: readonly string[] = [...HOLDS.keys()];
