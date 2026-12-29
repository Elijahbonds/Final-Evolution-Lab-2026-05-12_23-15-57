// CLIP-FIX round 2 (2026-12-29): each loop held by the measure of its own defect. The rig is the motion guard's
// (scripts/probes/library-audit/rig.ts: the real builders on both kit bodies).
//
// BATCH 9, pops:
//  ex_rebound_chin       from behind the hips straight to overhead in two keys: the hands crossed the shoulders, the arms folded
//                        and opened in one frame (14.7 m/s, x3.9). The swing is keyed down past the hips and up in front.
//  ex_rip_through        the half-way key up to the left hip left the right hand where it was: a stall and a jump (x2.6)
//  ex_jump_stop          the walk back was three steps of 0.40 m: the back knee snapped straight as the foot reached (3.4, x5.5)
//  ex_lateral_skip       the arms came from out wide to the thighs and back in 0.44 s: the elbows dipped 0.17 m in two frames
//  ex_rope_highknee      the raised knee was held up until the last eighth of a second, then the legs changed over (4.2, x3.0)
//  ex_cross_layup        out of the low cross the left foot was lifted in place and then went 0.26 m back in two frames (x3.0)
const POPS = ['ex_rebound_chin', 'ex_rip_through', 'ex_jump_stop', 'ex_lateral_skip', 'ex_rope_highknee', 'ex_cross_layup'] as const;
// BATCH 9, an arm in the trunk:
//  ex_decline_skull_one, ex_decline_fly_one   the resting hand's wrist 0.070 m from the trunk's line on the female body, all loop
//  ex_turn_stop                               the elbow on the side turned to, 0.063 m from the line through the stop
//  ex_band_shoulder_sink                      the left elbow pointed across the body, the hand on the hip (0.063 m)
const TRUNK = ['ex_decline_skull_one', 'ex_decline_fly_one', 'ex_turn_stop', 'ex_band_shoulder_sink'] as const;
import { beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { readLoop, type QFrame } from './clipQuality';
import { BODY_LIST, loadRig, type Body } from '@/scripts/probes/library-audit/rig';

const CLIPS: readonly string[] = [...POPS, ...TRUNK];
const frames: Partial<Record<Body, Record<string, QFrame[]>>> = {};
const stand: Partial<Record<Body, QFrame>> = {};
beforeAll(async () => {
  for (const body of BODY_LIST) {
    const rig = await loadRig(body);
    stand[body] = rig.stand; frames[body] = {};
    for (const c of CLIPS) { const g = rig.build(c)!; frames[body]![c] = rig.frames(g); g.dispose(); }
  }
}, 240_000);
const peakOf = (fs: QFrame[], joints: string[]): number => Math.max(...joints.flatMap((j) => fs.slice(1).map((f, i) => Vector3.Distance(f[j], fs[i][j]) * 30)));

describe('batch 9: the loops pass the motion guard\'s reading', () => {
  it.each([...POPS, ...TRUNK])('%s: no check fails on either body', (c) => {
    for (const body of BODY_LIST) expect(readLoop(frames[body]![c], stand[body]!).fails, body).toEqual([]);
  });
  it('ex_rebound_chin: the hands never move faster than 13 m/s, and still reach overhead', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_rebound_chin;
      expect(peakOf(fs, ['LeftHand', 'RightHand']), body).toBeLessThan(13);   // (19.1)
      expect(Math.max(...fs.map((f) => f.LeftHand.y - f.Head.y)), body).toBeGreaterThan(0.25);
    }
  });
  it('ex_rope_highknee: the knees still come up to the hips, one at a time', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_rope_highknee;
      for (const k of ['LeftLeg', 'RightLeg']) expect(Math.max(...fs.map((f) => f[k].y - f.Hips.y)), `${body} ${k}`).toBeGreaterThan(-0.12);
      expect(peakOf(fs, ['LeftLeg', 'RightLeg']), body).toBeLessThan(4.5);   // (5.6)
    }
  });
  it('ex_jump_stop: the walk back still ends where the run began', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_jump_stop, zs = fs.map((f) => f.Hips.z);
      expect(Math.max(...zs) - Math.min(...zs), body).toBeGreaterThan(1.0);
      expect(Math.abs(zs[zs.length - 1] - zs[0]), body).toBeLessThan(0.02);
      expect(readLoop(fs, stand[body]!).ratio, `${body}: no pop on the walk back`).toBeLessThan(2.3);   // (x5.5)
    }
  });
  it('the trunk loops: the nearest a wrist or elbow comes to the trunk\'s line', () => {
    for (const body of BODY_LIST) {
      for (const c of ['ex_decline_skull_one', 'ex_decline_fly_one']) expect(readLoop(frames[body]![c], stand[body]!).trunkDeep, `${body} ${c}`).toBeGreaterThan(0.08);   // (0.070)
      expect(readLoop(frames[body]!.ex_turn_stop, stand[body]!).trunkDeep, body).toBeGreaterThan(0.09);   // (0.063)
      expect(readLoop(frames[body]!.ex_band_shoulder_sink, stand[body]!).trunkDeep, body).toBeGreaterThan(0.15);   // (0.063)
    }
  });
  it('ex_turn_stop: the turn is still there, the hands still together in front', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_turn_stop;
      const zs = fs.map((f) => f.LeftArm.z - f.RightArm.z);   // (the shoulders' line turns both ways)
      expect(Math.max(...zs), body).toBeGreaterThan(0.15);
      expect(Math.min(...zs), body).toBeLessThan(-0.15);
      for (const f of fs) expect(Vector3.Distance(f.LeftHand, f.RightHand), body).toBeLessThan(0.32);   // (wrist to wrist, 0.27 at the widest)
    }
  });
});
