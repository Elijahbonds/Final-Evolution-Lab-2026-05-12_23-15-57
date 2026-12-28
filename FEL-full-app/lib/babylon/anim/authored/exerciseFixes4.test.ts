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
const CLIPS: readonly string[] = [...BATCH5];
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
