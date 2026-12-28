// CLIP-FIX batches 5 to 7 (2026-12-28, owner: "I approve the animations being built"): each loop held by the measure of its own
// defect. The rig is the motion guard's (scripts/probes/library-audit/rig.ts: the real builders on both kit bodies).
//
// BATCH 5, one-frame pops (a limb crossing most of its range in two or three frames):
//  ex_squat_jump_stick, ex_launch,       half-way from the dip to the swing, and from the peak to the landing, `run` LIFTED the
//  ex_wake_up                            hands 10 cm over both ends (a hand that travels over 0.18 m is lifted like a stepping
//                                        foot): the elbows flicked wide (hands 11.6 m/s in one frame, peak 15.2)
//  the six approach jumps                the same lift between the plant and the push (11 to 13.9 m/s, peaks 15.5 to 19.4); the
//                                        arms in the air were keyed 0.6 to 0.7 m BEHIND the hips; off one foot, the driving knee
//                                        was keyed by angles and the touchdown by ankles (the foot fell 0.5 m in two frames)
//  ex_snap_down                          the same lift: the hands hung overhead and fell 1.5 m in three frames (12.7, peak 15.3)
//  ex_burpee, ex_squat_thrust            the same lift coming down from the jump (10.8); the kick-back keyed the hips as low as
//                                        the squat's, so the knees dropped to the floor and 2 cm under it (5.3 to 7.5 m/s)
//  ex_drop_landing                       the same lift stepping off the box: the hands 2.0 m up in five frames (7.0)
//  ex_butt_kicks                         the kick keyed by angles, the stand by an ankle: up in 0.3 s, down in 0.15 s (7.6)
//  ex_fast_skip, ex_sprint_spot          the same two kinds of key: the knee fell in 0.1 s (7.0 / 4.1); then the elbow poles
//                                        changed over whole at the half-way key (an elbow 0.17 m out in two frames)
//  ex_circle_hip                         the same two kinds of key at the step down: the foot fell 0.27 m in three frames (4.5)
import { beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { readLoop, type QFrame } from './clipQuality';
import { BODY_LIST, loadRig, type Body } from '@/scripts/probes/library-audit/rig';

const APPROACH = ['ex_approach_one', 'ex_approach_two', 'ex_approach_jump_one_step', 'ex_approach_jump_two_step', 'ex_approach_jump_three_step', 'ex_approach_jump_one_foot'] as const;
const JUMPS = ['ex_squat_jump_stick', 'ex_launch', 'ex_wake_up'] as const;
const BATCH5 = [...APPROACH, ...JUMPS, 'ex_snap_down', 'ex_burpee', 'ex_squat_thrust', 'ex_drop_landing', 'ex_butt_kicks', 'ex_fast_skip', 'ex_sprint_spot', 'ex_circle_hip'] as const;
// BATCH 6, hands through the trunk on the turning medicine-ball and cable actions (22 loops):
//  ex_scoop_*, ex_shotput_*, ex_sidetoss_* (6 stances each),   the hands are keyed in the TRUNK's frame and turned with it; the
//  ex_chop_hk/_standing, ex_lift_hk/_standing                  half-way key between two trunk turns mixed the two TURNED targets
//                                                              in a straight line, which cuts the corner THROUGH the body (a
//                                                              wrist 6 to 16 mm from the spine line for 8 to 19% of the loop).
//                                                              The half-way key now mixes in the trunk's frame and turns by the
//                                                              half-way angle: the hands go round the body (nearest 0.125 m+).
const STANCES = ['standing', 'tk', 'hk', 'split', 'stepin', 'single'] as const;
const BATCH6 = [...['ex_scoop', 'ex_shotput', 'ex_sidetoss'].flatMap((a) => STANCES.map((s) => `${a}_${s}`)), 'ex_chop_hk', 'ex_chop_standing', 'ex_lift_hk', 'ex_lift_standing'] as const;
// BATCH 7, the turnover of the cleans and snatches, and the drop into the split (15 loops):
//  ex_bb_clean, _power_clean, _clean_press,      between the high pull and the catch the hands hardly move and the elbows swing
//  _clean_jerk, _split_clean, _power_snatch,     from out-and-up to under the bar. One key at each end, the later key's poles
//  _split_snatch; ex_kb_clean_one/_two,          taken whole at the half-way key: the elbow made the whole turn, 0.2 to 0.3 m, in
//  _clean_jerk_one, _dead_clean,                 two or three frames (2.4 to 5.1 m/s, x2.5 to x4.9). Now keyed at every quarter.
//  _snatch_one/_two
//  ex_bb_clean_jerk, ex_kb_split_jerk_one,       the split is a quarter-second step: `run` lifted the feet 12 cm at its half-way
//  ex_kb_split_snatch_one                        key, which stopped them in the air (3.5 m/s, a halt, 3 m/s). Keyed at quarters.
const TURNOVER = ['ex_bb_clean', 'ex_bb_power_clean', 'ex_bb_clean_press', 'ex_bb_clean_jerk', 'ex_bb_split_clean', 'ex_bb_power_snatch', 'ex_bb_split_snatch',
  'ex_kb_clean_one', 'ex_kb_clean_two', 'ex_kb_clean_jerk_one', 'ex_kb_dead_clean', 'ex_kb_snatch_one', 'ex_kb_snatch_two'] as const;
const SPLITS = ['ex_bb_clean_jerk', 'ex_kb_split_jerk_one', 'ex_kb_split_snatch_one'] as const;
const BATCH7 = [...new Set<string>([...TURNOVER, ...SPLITS])];
// BATCH 8:
//  ex_groiner             the feet slid in to land beside the hands and slid out again along the floor, where the stage's foot
//                         planter holds a flat foot (0.18 m of drag in the guard's reading). They now come down onto their
//                         marks from 12 cm over them and leave straight up (0.03).
//  ex_rope_crunch_stand,  the hands were keyed crossed at the throat (wrists 0.054 m from the spine line for 40% of the loop);
//  ex_rope_crunch_seat    now each in front of its own shoulder, as a rope's two ends are held (nearest 0.143 m)
const BATCH8 = ['ex_groiner', 'ex_rope_crunch_stand', 'ex_rope_crunch_seat'] as const;
const CLIPS: readonly string[] = [...BATCH5, ...BATCH6, ...BATCH7, ...BATCH8];
const frames: Partial<Record<Body, Record<string, QFrame[]>>> = {};
const stand: Partial<Record<Body, QFrame>> = {};
beforeAll(async () => {
  for (const body of BODY_LIST) {
    const rig = await loadRig(body);
    stand[body] = rig.stand; frames[body] = {};
    for (const c of CLIPS) { const g = rig.build(c)!; frames[body]![c] = rig.frames(g); g.dispose(); }
  }
}, 240_000);
/** the largest speed (m/s) any of `joints` reaches on one frame of the loop */
const peakOf = (fs: QFrame[], joints: string[]): number => Math.max(...joints.flatMap((j) => fs.slice(1).map((f, i) => Vector3.Distance(f[j], fs[i][j]) * 30)));
const HANDS = ['LeftHand', 'RightHand'], ELBOWS = ['LeftForeArm', 'RightForeArm'], KNEES = ['LeftLeg', 'RightLeg'], ANKLES = ['LeftFoot', 'RightFoot'];

describe('batch 5: the loops pass the motion guard\'s reading', () => {
  it.each(BATCH5)('%s: no check fails on either body', (c) => {
    for (const body of BODY_LIST) expect(readLoop(frames[body]![c], stand[body]!).fails, body).toEqual([]);
  });
});

describe('batch 5: the jumps\' arm swings', () => {
  it.each(JUMPS)('%s: the hands never move faster than 9 m/s, and the elbows are not flung wide of the shoulders', (c) => {
    for (const body of BODY_LIST) {
      const fs = frames[body]![c];
      expect(peakOf(fs, HANDS), body).toBeLessThan(9);   // (15.2)
      expect(readLoop(fs, stand[body]!).pop, body).toBeLessThan(5);   // (11.6)
      expect(Math.max(...fs.map((f) => f.LeftHand.y - f.Head.y)), `${body}: still reaches overhead`).toBeGreaterThan(0.25);
    }
  });
  it.each(APPROACH)('%s: the hands never move faster than 11 m/s; in the air they are over the body, not behind it', (c) => {
    for (const body of BODY_LIST) {
      const fs = frames[body]![c];
      expect(peakOf(fs, HANDS), body).toBeLessThan(11);   // (15.5 to 19.4)
      expect(readLoop(fs, stand[body]!).pop, body).toBeLessThan(6.5);   // (11.0 to 13.9)
      const top = fs.reduce((a, b) => (a.Hips.y > b.Hips.y ? a : b));
      for (const h of HANDS) {
        expect(top[h].y - top.Head.y, `${body}: the reach`).toBeGreaterThan(0.25);
        expect(top[h].z - top.Hips.z, `${body}: the hands were 0.2 m behind the hips`).toBeGreaterThan(-0.08);
      }
    }
  });
  it.each(['ex_approach_one', 'ex_approach_jump_one_foot'])('%s (off one foot): the driving foot comes down from the knee drive at under 8.5 m/s', (c) => {
    for (const body of BODY_LIST) {
      const fs = frames[body]![c];
      expect(Math.max(...fs.map((f) => f.RightFoot.y)), `${body}: the knee still drives`).toBeGreaterThan(0.60);
      expect(peakOf(fs, ['RightFoot', 'RightLeg']), body).toBeLessThan(8.5);   // (9.2 to 10.6)
    }
  });
  it('ex_snap_down: the hands come down through the FRONT on an arc, at under 12 m/s, never wider than 0.34 m in the snap', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_snap_down;
      expect(peakOf(fs, HANDS), body).toBeLessThan(12);   // (15.3)
      expect(readLoop(fs, stand[body]!).pop, body).toBeLessThan(3.5);   // (12.7)
      for (const f of fs.slice(15, 24)) expect(Math.abs(f.RightHand.x), `${body}: in the snap`).toBeLessThan(0.34);   // (0.48: the elbows flung out)
      const ahead = fs.filter((f) => f.RightHand.z - f.RightArm.z > 0.35);
      expect(ahead.length, `${body}: the hands pass ahead of the shoulders`).toBeGreaterThan(2);
      expect(Math.min(...fs.map((f) => f.RightHand.z - f.Hips.z)), `${body}: and finish behind the hips`).toBeLessThan(-0.05);
    }
  });
  it('ex_drop_landing: stepping off, the hands never rise above the head', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_drop_landing;
      expect(peakOf(fs, HANDS), body).toBeLessThan(9);   // (10.3)
      for (const f of fs) for (const h of HANDS) expect(f[h].y - f.Head.y, body).toBeLessThan(0.17);
    }
  });
});

describe('batch 5: the burpee\'s kick-back', () => {
  it.each(['ex_burpee', 'ex_squat_thrust'])('%s: the knees stay off the floor and never move faster than 6 m/s', (c) => {
    for (const body of BODY_LIST) {
      const fs = frames[body]![c];
      for (const f of fs) for (const k of KNEES) expect(f[k].y, body).toBeGreaterThan(0.06);   // (-0.02: under the floor)
      expect(peakOf(fs, KNEES), body).toBeLessThan(6);   // (7.5 to 9.0)
      const back = fs.reduce((a, b) => (a.LeftFoot.z < b.LeftFoot.z ? a : b));
      expect(back.LeftFoot.z - back.LeftHand.z, `${body}: the feet still reach the plank`).toBeLessThan(-1.1);
    }
  });
  it('ex_burpee: the hands never move faster than 9 m/s, and still reach overhead in the jump', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_burpee;
      expect(peakOf(fs, HANDS), body).toBeLessThan(9);   // (14.3)
      expect(Math.max(...fs.map((f) => f.LeftHand.y - f.Head.y)), body).toBeGreaterThan(0.25);
    }
  });
});

describe('batch 5: steps on the spot', () => {
  it('ex_butt_kicks: each heel still reaches the seat, and comes down as it went up (under 8.5 m/s)', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_butt_kicks;
      for (const a of ANKLES) {
        const top = fs.reduce((x, y) => (x[a].y > y[a].y ? x : y));
        expect(top.Hips.y - top[a].y, `${body} ${a}: the heel at the seat`).toBeLessThan(0.20);
        expect(top[a].z - top.Hips.z, `${body} ${a}: behind the hips`).toBeLessThan(-0.15);
        expect(Math.min(...fs.map((f) => f[a].y)), `${body} ${a}: and back on the floor`).toBeLessThan(0.16);
      }
      expect(peakOf(fs, ANKLES), body).toBeLessThan(8.5);   // (10.6)
      expect(readLoop(fs, stand[body]!).pop, body).toBeLessThan(5.5);   // (7.6)
      // one foot is always on or near the floor but for the short flight between steps
      expect(fs.filter((f) => Math.min(f.LeftFoot.y, f.RightFoot.y) > 0.20).length, body).toBe(0);
    }
  });
  it.each([['ex_fast_skip', 3.0, 4.5], ['ex_sprint_spot', 2.5, 5.0], ['ex_circle_hip', 2.0, 3.2]] as const)('%s: pop under %f m/s, knees under %f m/s', (c, pop, knee) => {
    for (const body of BODY_LIST) {
      const fs = frames[body]![c];
      expect(readLoop(fs, stand[body]!).pop, body).toBeLessThan(pop);   // (7.0 / 4.1 / 4.5)
      expect(peakOf(fs, KNEES), body).toBeLessThan(knee);   // (9.0 / 4.7 / 4.9)
      expect(Math.max(...fs.map((f) => Math.max(f.LeftLeg.y, f.RightLeg.y))), `${body}: the knee still comes up`).toBeGreaterThan(0.62);
    }
  });
  it.each(['ex_fast_skip', 'ex_sprint_spot'])('%s: the elbows do not swing out as the arms change over (under 4 m/s)', (c) => {
    for (const body of BODY_LIST) expect(peakOf(frames[body]![c], ELBOWS), body).toBeLessThan(4);   // (5.2 / 4.2)
  });
});

describe('batch 6: the turning throws and cable actions keep the hands out of the trunk', () => {
  it.each(BATCH6)('%s: no check fails; no wrist or elbow nearer than 0.10 m to the spine line; the hands still swing across', (c) => {
    for (const body of BODY_LIST) {
      const fs = frames[body]![c], r = readLoop(fs, stand[body]!);
      expect(r.fails, body).toEqual([]);
      expect(r.trunk, body).toBe(0);   // (8 to 19% of the loop)
      expect(r.trunkDeep, body).toBeGreaterThan(0.10);   // (0.006 to 0.054)
      const xs = fs.map((f) => (f.LeftHand.x + f.RightHand.x) / 2 - f.Hips.x), ys = fs.map((f) => (f.LeftHand.y + f.RightHand.y) / 2);
      expect(Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), `${body}: the action is still there`).toBeGreaterThan(0.30);
    }
  });
});

describe('batch 7: the turnover and the split', () => {
  it.each(BATCH7)('%s: no check fails on either body', (c) => {
    for (const body of BODY_LIST) expect(readLoop(frames[body]![c], stand[body]!).fails, body).toEqual([]);
  });
  it.each(['ex_bb_clean', 'ex_bb_power_clean', 'ex_bb_clean_press', 'ex_bb_split_clean'])('%s: the elbows turn under the bar at under 5.5 m/s, and still finish under it', (c) => {
    for (const body of BODY_LIST) {
      const fs = frames[body]![c];
      expect(peakOf(fs, ELBOWS), body).toBeLessThan(5.5);   // (5.7 to 7.6, all of it on two frames)
      expect(readLoop(fs, stand[body]!).pop, body).toBeLessThan(2.5);   // (4.9 to 5.1)
      const rack = fs.reduce((a, b) => (a.LeftForeArm.y - a.LeftArm.y < b.LeftForeArm.y - b.LeftArm.y ? a : b)), high = fs.reduce((a, b) => (a.LeftForeArm.y - a.LeftArm.y > b.LeftForeArm.y - b.LeftArm.y ? a : b));
      expect(rack.LeftForeArm.y - rack.LeftArm.y, `${body}: elbows under in the rack`).toBeLessThan(-0.10);
      expect(high.LeftForeArm.y - high.LeftArm.y, `${body}: elbows high in the pull`).toBeGreaterThan(-0.02);
    }
  });
  it.each(['ex_kb_clean_one', 'ex_kb_clean_two', 'ex_kb_dead_clean'])('%s: the elbow comes in under the bell at under 3 m/s', (c) => {
    for (const body of BODY_LIST) {
      const fs = frames[body]![c];
      expect(peakOf(fs, ['RightForeArm']), body).toBeLessThan(3);   // (3.0 to 3.5, on three frames)
      expect(readLoop(fs, stand[body]!).pop, body).toBeLessThan(1.8);   // (2.7 to 3.1)
    }
  });
  it.each(SPLITS)('%s: the feet reach the split without a halt in the air (pop under 3.2 m/s) and still split 0.6 m', (c) => {
    for (const body of BODY_LIST) {
      const fs = frames[body]![c], r = readLoop(fs, stand[body]!);
      expect(r.pop, body).toBeLessThan(3.2);   // (2.9 to 3.5 at a FOOT, x2.7 to x3.2)
      if (r.pop > 2.6) expect(r.popAt, body).not.toMatch(/Foot|Leg/);   // (join-15: the arms are smooth now, so a knee at 1.8 and 2.5 is the most there is; the halt read 2.9 and up)
      expect(Math.max(...fs.map((f) => f.LeftFoot.z - f.RightFoot.z)), `${body}: the split`).toBeGreaterThan(0.6);
    }
  });
});

describe('batch 8: the groiner\'s feet step; the rope crunch holds the rope at the shoulders', () => {
  it.each(BATCH8)('%s: no check fails on either body', (c) => {
    for (const body of BODY_LIST) expect(readLoop(frames[body]![c], stand[body]!).fails, body).toEqual([]);
  });
  it.each(['ex_groiner'])('%s: the foot planter would hold no ankle more than 0.10 m off its key', (c) => {
    for (const body of BODY_LIST) expect(readLoop(frames[body]![c], stand[body]!).planter, body).toBeLessThan(0.10);   // (0.18)
  });
  it('ex_groiner: the feet still land beside the hands and go back to the plank', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_groiner;
      expect(Math.max(...fs.map((f) => f.LeftFoot.z - f.LeftHand.z)), ).toBeGreaterThan(-0.40);
      expect(Math.min(...fs.map((f) => f.LeftFoot.z - f.LeftHand.z)), ).toBeLessThan(-1.1);
      expect(peakOf(fs, KNEES), body).toBeLessThan(7.5);   // (5.3 before the step keys; flagged)
    }
  });
  it.each(['ex_rope_crunch_stand', 'ex_rope_crunch_seat'])('%s: each hand in front of its own shoulder, out of the trunk, the crunch still there', (c) => {
    for (const body of BODY_LIST) {
      const fs = frames[body]![c], r = readLoop(fs, stand[body]!);
      expect(r.trunkDeep, body).toBeGreaterThan(0.10);   // (0.054 / 0.058)
      for (const f of fs) {
        expect(f.LeftHand.x, ).toBeLessThan(-0.05);
        expect(f.RightHand.x, ).toBeGreaterThan(0.05);
        expect(Vector3.Distance(f.LeftHand, f.LeftArm), body).toBeLessThan(0.26);
      }
      const ys = fs.map((f) => f.Neck.y);
      expect(Math.max(...ys) - Math.min(...ys), ).toBeGreaterThan(0.08);
    }
  });
});
