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
  /** ONE weight between both hands (a goblet squat, a pullover): drawn half-way between them, the fingers half closed round it */ one?: boolean;
  /** (with `one`) how it hangs: a dumbbell on end under the hands, or a kettlebell held bell up */ stands?: 'down' | 'up';
  /** a trap bar's two handles: one frame round the legs */ frame?: boolean;
  /** a barbell listed for it is drawn: along the one fist that holds it, or from fist to fist when it is astride */ bar?: boolean;
  /** the end of a long bar whose other end stands on the floor: where it stands (x, z), the bar's length, where the plate sits along it, m */ pivot?: readonly [number, number, number, number];
  /** a plate held by its rim */ plate?: boolean;
  /** the hands stay as the loop keys them (they turn as they lift, or cup a weight): drawn, not turned */ asKeyed?: boolean;
  /** the bar lies on the body, not in the fists: across the crooks of the elbows, or on the fronts of the shoulders */ rest?: 'elbows' | 'shoulders';
  /** the wrists do the lift (a wrist curl): the bend the loop's keys give them is kept, not flattened */ wrists?: boolean;
  /** the wrist bent back under the load, degrees (the bar on the back) */ back?: number;
}
const T = (names: string, h: Hold): [string, Hold][] => names.trim().split(/\s+/).map((n) => [`ex_${n}`, h]);
const ROWS: [string, Hold][] = [
  // a bar, overhand
  ...T('hinge deadlift sumo_deadlift bench_press bench_press_close floor_press incline_press decline_press guillotine_press overhead_squat bb_clean_pull bb_snatch_pull bb_clean_shrug bb_snatch_shrug bb_push_press bb_power_jerk bb_split_jerk bb_jerk_balance bb_squat_jerk bb_jerk_dip shrug_behind shrug_bar', { kind: 'bar', thumb: 'in', big: true }),
  ...T('kickstand_rdl row chest_row upright_row front_raise front_raise_overhead pushdown straight_arm_pulldown press seated_press z_press press_behind_neck bradford_press bradford_seated skull_crusher skull_behind skull_chin incline_triceps pulldown_behind decline_skull triceps_overhead seated_triceps', { kind: 'bar', thumb: 'in' }),
  ...T('wrist_curl_down', { kind: 'bar', thumb: 'in', wrists: true }),
  ...T('squat_bar box_squat_bar bulgarian_bar step_up_bar walking_lunge_bar lunge_bar reverse_lunge_bar good_morning_seat carry_yoke bb_push_press_behind side_split_squat_bar kneel_squat kneel_jump_squat', { kind: 'bar', thumb: 'in', back: 40, big: true }),
  ...T('pullup pullup_eccentric pullup_rear dead_hang scap_pullup hang_leg_raise hang_pike sternum_chin', { kind: 'bar', thumb: 'in', fixed: true }),
  ...T('hang_one', { kind: 'bell', thumb: 'in', fixed: true, hands: 'Right' }), ...T('chinup_one', { kind: 'bell', thumb: 'out', fixed: true, hands: 'Right' }), ...T('bike', { kind: 'bar', thumb: 'in', fixed: true }),
  ...T('bar_triceps', { kind: 'bar', thumb: 'in', fixed: true }), ...T('high_bench_curl', { kind: 'bar', thumb: 'out' }), ...T('row_machine rear_delt_row press_situp decline_pullover decline_press_skull', { kind: 'bar', thumb: 'in' }), ...T('toe_raise_bar pistol_bar', { kind: 'bar', thumb: 'in', back: 40, big: true }),
  // the handles of a machine; the bar astride, a hand either side of the body (it runs front to back)
  ...T('ring_dip dip_machine bike_recumbent', { kind: 'bells', thumb: 'front' }), ...T('jefferson_squat', { kind: 'bells', thumb: 'front', bar: true, big: true }), ...T('rear_pec_deck', { kind: 'bells', thumb: 'up' }),
  ...T('inverted_row inverted_row_feet_up', { kind: 'bar', thumb: 'in', fixed: true }),
  ...T('side_bend_bar seat_twist_bar', { kind: 'bar', thumb: 'in', back: 40, big: true, loose: true }),
  ...T('squat_rack', { kind: 'bells', thumb: 'up' }),
  ...T('curl_reverse', { kind: 'bar', thumb: 'in' }),
  ...T('deadlift_trap', { kind: 'bells', thumb: 'front', frame: true }),
  // both hands on one kettlebell's handle
  ...T('deadlift_kb kb_swing squat_sumo', { kind: 'bar', thumb: 'in', grip: 0.055, one: true }),
  // a bar, underhand
  ...T('curl concentration_bar preacher_curl spider_curl drag_curl seated_curl incline_curl lying_cable_curl', { kind: 'bar', thumb: 'out' }),
  ...T('wrist_curl', { kind: 'bar', thumb: 'out', wrists: true }),
  ...T('chinup', { kind: 'bar', thumb: 'out', fixed: true }),
  // a bar on a cable comes down to the body (marked fixed, the pulldown stood still)
  ...T('pulldown', { kind: 'bar', thumb: 'in' }),
  ...T('pulldown_close', { kind: 'bar', thumb: 'out' }),
  // one in each hand
  ...T('incline_shrug lateral_partial crucifix split_squat lunge reverse_lunge walking_lunge bulgarian step_up step_up_knee step_up_lat step_down_lat carry shrug lateral_raise seated_lateral_raise lateral_raise_alt lateral_raise_one seated_lateral_raise_one curtsy_lunge sl_rdl calf_raise calf_raise_step sl_box_squat march_carry squat_db squat_db_box', { kind: 'bells', thumb: 'front' }),
  ...T('press_alt seated_press_alt incline_press_alt z_press_alt floor_press_alt fly incline_fly decline_fly tate_press', { kind: 'bells', thumb: 'in' }),
  ...T('curl_alt seated_curl_alt incline_curl_alt high_curl', { kind: 'bells', thumb: 'out' }),
  ...T('curl_hammer row_alt renegade_row kickback seated_kickback reverse_fly seated_reverse_fly', { kind: 'bells', thumb: 'up' }),
  // one bell, one hand
  ...T('carry_suitcase side_bend', { kind: 'bell', thumb: 'front', hands: 'Right' }),
  // lane/workout-moves (2026-12-29): the lifts that showed empty hands
  ...T('bb_clean bb_clean_jerk bb_clean_press bb_hang_clean bb_hang_clean_low bb_hang_power_clean bb_power_clean bb_block_power_clean bb_split_clean bb_snatch bb_block_snatch bb_hang_snatch bb_hang_snatch_low bb_power_snatch bb_block_power_snatch bb_split_snatch', { kind: 'bar', thumb: 'in', big: true }),
  ...T('good_morning back_lunge_elevated bb_snatch_balance calf_raise_bar jump_bar', { kind: 'bar', thumb: 'in', back: 40, big: true }),
  ...T('jm_press anti_gravity_press incline_shoulder_raise pullover_bent prone_front_raise cuban_press', { kind: 'bar', thumb: 'in' }),
  ...T('wrist_curl_bench', { kind: 'bar', thumb: 'out', wrists: true }), ...T('wrist_curl_bench_down', { kind: 'bar', thumb: 'in', wrists: true }),
  ...T('kb_clean_two kb_clean_alt kb_push_press_two front_raise_incline', { kind: 'bells', thumb: 'in' }), ...T('incline_t scaption cross_hammer lying_db_curl', { kind: 'bells', thumb: 'up' }), ...T('db_clean front_to_lateral around_world', { kind: 'bells', thumb: 'front' }),
  ...T('kb_clean_one kb_clean_jerk_one kb_push_press_one kb_snatch_one kb_split_jerk_one kb_split_snatch_one kb_swing_one kb_dead_clean kb_windmill kb_overhead_squat_one press_one bench_press_one fly_one skull_crusher_one triceps_overhead_one leg_over_floor_press', { kind: 'bell', thumb: 'in', hands: 'Right' }),
  ...T('concentration_curl concentration_stand', { kind: 'bell', thumb: 'out', hands: 'Right' }), ...T('incline_t_one', { kind: 'bell', thumb: 'up', hands: 'Right' }),
  ...T('row_one kickback_one seated_kickback_one', { kind: 'bell', thumb: 'up', hands: 'Left' }),
  ...T('wrist_curl_one', { kind: 'bell', thumb: 'out', hands: 'Right', wrists: true }), ...T('wrist_curl_one_down', { kind: 'bell', thumb: 'in', hands: 'Right', wrists: true }),
  // one weight cupped in both hands; a weight the hands turn; a bar on the body (2026-12-29)
  ...T('squat_goblet squat_goblet_box pistol_goblet', { kind: 'bells', thumb: 'up', one: true, asKeyed: true, stands: 'down' }), ...T('halo halo_reach', { kind: 'bells', thumb: 'up', one: true, asKeyed: true, stands: 'up' }),
  ...T('pullover single_db_raise db_vertical_swing kb_high_pull', { kind: 'bells', thumb: 'up', one: true, asKeyed: true }),
  ...T('zottman arnold_seated', { kind: 'bells', thumb: 'out', asKeyed: true }),
  ...T('zercher_squat', { kind: 'bar', thumb: 'in', rest: 'elbows', asKeyed: true, big: true }), ...T('squat_front squat_front_box frankenstein_squat', { kind: 'bar', thumb: 'in', rest: 'shoulders', asKeyed: true, big: true }),
  ...T('rollout_knees rollout_bench', { kind: 'bar', thumb: 'in' }),
  ...T('squat_clean_grip', { kind: 'bar', thumb: 'in', big: true }), ...T('seated_calf hip_thrust', { kind: 'bar', thumb: 'in', big: true }), ...T('kb_thruster', { kind: 'bells', thumb: 'in' }),
  ...T('wrist_curl_behind', { kind: 'bar', thumb: 'in', wrists: true }), ...T('pos_sideer', { kind: 'bell', thumb: 'up', hands: 'Left' }),
  // the lifts whose weight met the body on its way (2026-12-29)
  ...T('kb_jerk_two kb_snatch_two', { kind: 'bells', thumb: 'in' }), ...T('kb_jerk_one upright_row_one', { kind: 'bell', thumb: 'in', hands: 'Right' }),
  ...T('arnold_one preacher_curl_one', { kind: 'bell', thumb: 'out', asKeyed: true, hands: 'Right' }), ...T('side_lying_raise', { kind: 'bell', thumb: 'front', hands: 'Left' }),
  ...T('bb_muscle_snatch', { kind: 'bar', thumb: 'in', big: true }), ...T('raise_pullover', { kind: 'bar', thumb: 'in' }),
  // a barbell in one hand, astride, on the hips, by its end, turned by the wrists; a plate (2026-12-29)
  ...T('deadlift_side', { kind: 'bell', thumb: 'front', hands: 'Right', bar: true, big: true }), ...T('floor_press_one', { kind: 'bell', thumb: 'in', hands: 'Right', bar: true }),
  ...T('bridge_bar', { kind: 'bar', thumb: 'in', big: true }), ...T('wrist_rotation_bar', { kind: 'bar', thumb: 'in', wrists: true }),
  ...T('row_long_bar', { kind: 'bell', thumb: 'up', hands: 'Left', pivot: [-0.30, -1.55, 2.25, 2.10] }),
  ...T('jammer', { kind: 'bells', thumb: 'up', asKeyed: true, pivot: [0, 2.1, 2.34, 2.02] }), ...T('jammer_one', { kind: 'bell', thumb: 'up', hands: 'Right', asKeyed: true, pivot: [0.13, 2.1, 2.34, 2.02] }),
  ...T('car_driver', { kind: 'bells', thumb: 'up', one: true, asKeyed: true, plate: true }),
  // the machine's own movement (exerciseMachines.ts, 2026-12-31): the guided bar; a machine's handles, a stepper's rails, a sled's straps are drawn by rigs.ts
  ...T('smith_bench smith_bench_close smith_incline smith_decline smith_press smith_row smith_rdl smith_clean', { kind: 'bar', thumb: 'in', big: true }), ...T('smith_squat smith_pistol smith_lunge_jump smith_calf', { kind: 'bar', thumb: 'in', back: 40, big: true }),
  ...T('smith_upright_one', { kind: 'bell', thumb: 'in', hands: 'Right', bar: true }), ...T('carry_zercher', { kind: 'bar', thumb: 'in', rest: 'elbows', asKeyed: true }), ...T('circus_bell', { kind: 'bell', thumb: 'in', hands: 'Right', asKeyed: true }),
  ...T('stair_climber step_mill', { kind: 'bells', thumb: 'front' }), ...T('elliptical air_bike ab_machine machine_calf sled_press_walk sled_harness', { kind: 'bells', thumb: 'up' }),
];
const HOLDS: ReadonlyMap<string, Hold> = new Map(ROWS);
export const holdOf = (clip: string): Hold | null => HOLDS.get(clip) ?? null;
export const HOLD_CLIPS: readonly string[] = [...HOLDS.keys()];
