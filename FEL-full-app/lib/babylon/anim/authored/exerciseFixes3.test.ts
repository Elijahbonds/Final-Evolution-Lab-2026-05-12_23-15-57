// CLIP-FIX batch 4 (2026-12-27, owner: "I approve the animations being built"): sixteen loops and one new one, each held by the
// measure of its own defect. The rig is the motion guard's (scripts/probes/library-audit/rig.ts: the real builders on both kit bodies).
//
//  ex_arm_swing_up                       each swing was a straight line from behind the hips to overhead, through the shoulder: the
//                                        arm folded and the wrist cut the trunk; the hands also hung inside the shoulders
//  ex_stride_jump, ex_stride_jump_cross, the back-swung wrists were keyed inside the shoulders and sat in the belly in the dip; the
//  ex_box_pushoff                        half-way key into the air put the wrists AT the shoulders (a one-frame flick)
//  ex_bear_tap                           the tapping hand was keyed above a level trunk's shoulder line: inside the chest
//  ex_open_book_rock                     the top hand went from front to back in a straight line through the chest
//  ex_mountain_climber                   the driving knee's pole flipped from down to forward-and-up at one key: a one-frame flick
//  ex_seat_side_bend                     (no defect by the guard) the top arm reaches further over, the support hand set wider
//  ex_broad_jump_stick, _double,         the half-way key from the dip to the push was a straight mix of two hand targets, a line past
//  ex_box_jump, ex_box_jump_lat          the shoulder: the arms folded and flicked (10.5 to 13.3 m/s in one frame, peaks 16.5 to 17.7)
//  ex_butt_kick_one                      the kick had no foot target, so half-way down the foot was already under the hip (10.6 m/s)
//  ex_sl_hop_stick, ex_lateral_hop_stick the push and air keyed hands in the room, the landing from the shoulders (elbow 4.7 to 5.9 m/s)
//  ex_leg_raise_side                     swapped sides: the left leg swung to the body's RIGHT, through the standing leg
//  ex_worlds_greatest                    NEW: the world's greatest stretch (its approved card had no loop)
// Checked by putting the old data back: every `it` went red but the seated bend's guard reading (it never failed) and the new loop's.
import { beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { readLoop, type QFrame } from './clipQuality';
import { BODY_LIST, loadRig, type Body } from '@/scripts/probes/library-audit/rig';

const CLIPS = ['ex_arm_swing_up', 'ex_stride_jump', 'ex_stride_jump_cross', 'ex_box_pushoff', 'ex_bear_tap', 'ex_open_book_rock', 'ex_mountain_climber', 'ex_seat_side_bend',
  'ex_broad_jump_stick', 'ex_broad_jump_double', 'ex_box_jump', 'ex_box_jump_lat', 'ex_butt_kick_one', 'ex_sl_hop_stick', 'ex_lateral_hop_stick', 'ex_leg_raise_side', 'ex_worlds_greatest'] as const;
const frames: Partial<Record<Body, Record<string, QFrame[]>>> = {};
const stand: Partial<Record<Body, QFrame>> = {};
beforeAll(async () => {
  for (const body of BODY_LIST) {
    const rig = await loadRig(body);
    stand[body] = rig.stand; frames[body] = {};
    for (const c of CLIPS) { const g = rig.build(c)!; frames[body]![c] = rig.frames(g); g.dispose(); }
  }
}, 240_000);
const toSpine = (f: QFrame, p: Vector3) => { const ab = f.Neck.subtract(f.Hips), t = Math.min(1, Math.max(0, Vector3.Dot(p.subtract(f.Hips), ab) / ab.lengthSquared())); return Vector3.Distance(p, f.Hips.add(ab.scale(t))); };
const ARM = ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm'];

describe('the loops pass the motion guard\'s reading', () => {
  it.each(CLIPS)('%s: no check fails on either body', (c) => {
    for (const body of BODY_LIST) expect(readLoop(frames[body]![c], stand[body]!).fails, body).toEqual([]);
  });
});

describe('arms outside the body', () => {
  it('ex_arm_swing_up: wrists and elbows stay 15 cm or more from the spine line, and the arm stays long through every swing', () => {
    for (const body of BODY_LIST) for (const f of frames[body]!.ex_arm_swing_up) {
      for (const j of ARM) expect(toSpine(f, f[j]), body).toBeGreaterThan(0.15);   // (0.024)
      for (const s of ['Left', 'Right']) expect(Vector3.Distance(f[`${s}Hand`], f[`${s}Arm`]), `${body}: the arm folded`).toBeGreaterThan(0.40);   // (the wrist came to the shoulder)
    }
  });
  it.each(['ex_stride_jump', 'ex_stride_jump_cross', 'ex_box_pushoff'])('%s: the swinging wrists stay 15 cm or more from the spine line, and still reach overhead', (c) => {
    for (const body of BODY_LIST) {
      const fs = frames[body]![c];
      for (const f of fs) for (const h of ['LeftHand', 'RightHand']) expect(toSpine(f, f[h]), body).toBeGreaterThan(0.15);   // (0.011 to 0.039)
      expect(Math.max(...fs.map((f) => f.LeftHand.y - f.Head.y)), body).toBeGreaterThan(0.15);
      expect(readLoop(fs, stand[body]!).pop, body).toBeLessThan(4.5);   // (5.5 to 6.3 m/s)
    }
  });
  it('ex_bear_tap: each hand in turn leaves the floor and crosses under the chest, never above the shoulder line or into the trunk', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_bear_tap;
      for (const [s, o] of [['Left', 'Right'], ['Right', 'Left']] as const) {
        const top = fs.reduce((a, b) => (a[`${s}Hand`].y > b[`${s}Hand`].y ? a : b));
        expect(top[`${s}Hand`].y, `${body} ${s}: the hand lifts`).toBeGreaterThan(fs[0][`${s}Hand`].y + 0.20);
        expect(Math.sign(top[`${s}Hand`].x), `${body} ${s}: it reaches the far side`).toBe(Math.sign(top[`${o}Arm`].x));
        for (const f of fs) expect(f[`${s}Hand`].y, `${body} ${s}`).toBeLessThan(Math.min(f.LeftArm.y, f.RightArm.y) - 0.03);   // (the wrist sat 6 cm ABOVE the shoulders)
      }
      for (const f of fs) for (const j of ARM) expect(toSpine(f, f[j]), body).toBeGreaterThan(0.12);   // (elbow 0.048)
    }
  });
  it('ex_open_book_rock: the top hand goes OVER the body (above the top shoulder on the way), 12 cm or more from the spine line', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_open_book_rock;
      for (const f of fs) expect(toSpine(f, f.LeftHand), body).toBeGreaterThan(0.12);   // (0.002)
      const x0 = fs[0].LeftHand.x - fs[0].Hips.x;
      const crossing = fs.filter((f) => Math.abs(f.LeftHand.x - f.Hips.x) < 0.12);
      expect(crossing.length, body).toBeGreaterThan(3);
      for (const f of crossing) expect(f.LeftHand.y, body).toBeGreaterThan(Math.max(f.LeftArm.y, f.RightArm.y) + 0.20);
      const open = fs.reduce((a, b) => ((a.LeftHand.x - a.Hips.x) * x0 < (b.LeftHand.x - b.Hips.x) * x0 ? a : b));
      expect((open.LeftHand.x - open.Hips.x) * Math.sign(x0), `${body}: the book opens to the far side`).toBeLessThan(-0.25);
    }
  });
});

describe('each is still its exercise', () => {
  it('ex_mountain_climber: each knee drives under the chest in turn with no one-frame flick', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_mountain_climber;
      expect(readLoop(fs, stand[body]!).pop, body).toBeLessThan(1.5);   // (8.0 m/s at the knee)
      for (const s of ['Left', 'Right']) {
        const zs = fs.map((f) => f[`${s}Leg`].z);
        expect(Math.max(...zs) - Math.min(...zs), `${body} ${s} knee`).toBeGreaterThan(0.30);
        for (const f of fs) expect(f[`${s}Leg`].y, `${body} ${s}: the knee stays under the trunk`).toBeLessThan(Math.max(f.Hips.y, f.Neck.y));
      }
    }
  });
  it('ex_seat_side_bend: the trunk leans TOWARD the hand on the bench and the top hand goes over the head, past it', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_seat_side_bend;
      const lean = fs.reduce((a, b) => (a.Neck.x < b.Neck.x ? a : b));   // furthest to the body's left: the left hand is the support
      expect(lean.Neck.x, body).toBeLessThan(-0.15);
      expect(lean.LeftHand.x, `${body}: the support hand is out on the bench, on the side of the lean`).toBeLessThan(-0.25);
      expect(lean.LeftHand.y, body).toBeLessThan(0.60);
      expect(lean.RightHand.x, `${body}: the top hand is past the head`).toBeLessThan(lean.Head.x - 0.05);   // (it stopped 5 cm short of this)
      expect(lean.RightHand.y, body).toBeGreaterThan(lean.Head.y + 0.25);
      const other = fs.reduce((a, b) => (a.Neck.x > b.Neck.x ? a : b));
      expect(other.Neck.x, `${body}: then the other side`).toBeGreaterThan(0.15);
      expect(other.LeftHand.x, body).toBeGreaterThan(other.Head.x + 0.05);
    }
  });
});

describe('the arm swing of a jump is an arc', () => {
  it.each(['ex_broad_jump_stick', 'ex_broad_jump_double', 'ex_box_jump', 'ex_box_jump_lat'])('%s: no one-frame flick of the hands, and no hand faster than 14 m/s', (c) => {
    for (const body of BODY_LIST) {
      const r = readLoop(frames[body]![c], stand[body]!);
      expect(r.pop, body).toBeLessThan(9);     // (10.5 to 13.3)
      expect(r.peak, body).toBeLessThan(14);   // (16.5 to 17.7)
      const fs = frames[body]![c];
      expect(Math.max(...fs.map((f) => f.Hips.y)) - Math.min(...fs.map((f) => f.Hips.y)), `${body}: it still jumps`).toBeGreaterThan(0.35);
    }
  });
  it.each(['ex_sl_hop_stick', 'ex_lateral_hop_stick'])('%s: the elbows do not jump into the push', (c) => {
    for (const body of BODY_LIST) expect(readLoop(frames[body]![c], stand[body]!).pop, body).toBeLessThan(3.5);   // (4.7 to 5.9)
  });
});

describe('legs', () => {
  it('ex_butt_kick_one: the heel comes up to the seat and goes back down at one pace, the knee under its hip', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_butt_kick_one, r = readLoop(fs, stand[body]!);
      expect(r.pop, body).toBeLessThan(4);      // (10.6)
      expect(r.peak, body).toBeLessThan(10);    // (16.5)
      const top = fs.reduce((a, b) => (a.LeftFoot.y > b.LeftFoot.y ? a : b));
      expect(top.LeftFoot.y, `${body}: the heel at the seat`).toBeGreaterThan(top.LeftUpLeg.y - 0.20);
      expect(top.LeftFoot.z, `${body}: behind the hip`).toBeLessThan(top.LeftUpLeg.z - 0.10);
      expect(Math.abs(top.LeftLeg.x - top.LeftUpLeg.x), `${body}: the knee under its hip`).toBeLessThan(0.12);
    }
  });
  it('ex_leg_raise_side: each leg lifts out to ITS OWN side, and neither goes through the other', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_leg_raise_side;
      expect(Math.min(...fs.map((f) => f.LeftFoot.x - f.Hips.x)), `${body}: the left foot, out to the left`).toBeLessThan(-0.45);   // (it went 0.47 m to the RIGHT)
      expect(Math.max(...fs.map((f) => f.RightFoot.x - f.Hips.x)), `${body}: the right foot, out to the right`).toBeGreaterThan(0.45);
      expect(Math.max(...fs.map((f) => f.LeftFoot.x - f.Hips.x)), `${body}: the left foot never far to the right`).toBeLessThan(0.20);
      expect(readLoop(fs, stand[body]!).legsDeep, body).toBeGreaterThan(0.05);   // (0.002)
    }
  });
});

describe('the new loop', () => {
  it('ex_worlds_greatest: each foot STEPS up beside its hand (lifted, not slid), and the hand on that side reaches to the ceiling', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_worlds_greatest;
      for (const s of ['Left', 'Right']) {
        const foot = fs.map((f) => f[`${s}Foot`]);
        const ahead = foot.filter((p) => p.z > 0.30), behind = foot.filter((p) => p.z < -0.60);
        expect(ahead.length, `${body} ${s}: the foot comes up beside the hand`).toBeGreaterThan(40);
        expect(behind.length, `${body} ${s}: and goes back to the plank`).toBeGreaterThan(40);
        expect(Math.max(...foot.filter((p) => p.z > -0.45 && p.z < 0.25).map((p) => p.y)), `${body} ${s}: lifted between its two places`).toBeGreaterThan(0.22);
        for (const p of foot.filter((q) => q.z > -0.30 && q.z < 0.15)) expect(p.y, `${body} ${s}: never low while it travels`).toBeGreaterThan(0.15);
        const top = fs.reduce((a, b) => (a[`${s}Hand`].y > b[`${s}Hand`].y ? a : b));
        expect(top[`${s}Hand`].y, `${body} ${s}: the hand to the ceiling`).toBeGreaterThan(top.Head.y + 0.25);
        expect(top[`${s}Arm`].y, `${body} ${s}: the chest turns to follow it`).toBeGreaterThan(top[`${s === 'Left' ? 'Right' : 'Left'}Arm`].y + 0.15);
        expect(top[`${s}Foot`].z, `${body} ${s}: on the side of the front foot`).toBeGreaterThan(0.30);
      }
    }
  });
});
