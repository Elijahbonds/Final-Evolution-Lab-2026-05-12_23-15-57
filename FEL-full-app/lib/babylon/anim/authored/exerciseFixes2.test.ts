// CLIP-FIX batch 1 (2026-12-26, owner: "Yes, all fault types"): five loops an approved exercise plays, each held by the measure
// of its own defect. The rig is the motion guard's (scripts/probes/library-audit/rig.ts: the real builders on both kit bodies).
//
//  ex_situp, ex_situp_34   the crossed wrists were keyed inside the chest (5 to 9 cm from the spine line)
//  ex_heel_touch           the hand that is not reaching was keyed on the body's midline, inside the belly
//  ex_russian_twist        the trunk turned AWAY from the hands (the body's mirror), dragging the trailing arm through the chest
//  ex_side_bend            the trunk leaned AWAY from the weighted hand (the same mirror), putting that wrist through the hip
//  the four on the floor   their ankles rested half a centimetre over the foot planter's contact band: on the stage the planter
//                          took a foot as stood on and threw the knee at the loop join (0.26 to 0.34 m). Not a fault of the keys,
//                          so the motion guard cannot see it; the ankle's clearance is held here, as the knee rock's is.
// Checked by putting the old data back: every `it` below went red except the last.
import { beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { DEFAULT_CONTACT } from '../FootPlanting';
import { readLoop, type QFrame } from './clipQuality';
import { BODY_LIST, loadRig, type Body } from '@/scripts/probes/library-audit/rig';

const CLIPS = ['ex_situp', 'ex_situp_34', 'ex_heel_touch', 'ex_russian_twist', 'ex_side_bend'] as const;
// CLIP-FIX batch 2 (2026-12-27): the lying base pose itself (exerciseFloor.ts SUPINE) and the four builders that carry their own
// copy of its feet. Stage join before -> after: crunch 0.272 -> 0.001 m, overhead crunch 0.267 -> 0.001, weighted crunch
// 0.262 -> 0.001, supine breathing 0.265 -> 0.001, alternating floor press 0.470 -> 0.001, one-arm supine throw 0.078 -> 0.001.
const SUPINE_CLEAR = ['ex_crunch', 'ex_crunch_overhead', 'ex_crunch_weight', 'ex_breathe_supine', 'ex_floor_press_alt', 'ex_floor_press_one', 'ex_supine_throw_one', 'ex_supine_chest_throw', 'ex_pos_supine'] as const;
const frames: Partial<Record<Body, Record<string, QFrame[]>>> = {};
const stand: Partial<Record<Body, QFrame>> = {};
beforeAll(async () => {
  for (const body of BODY_LIST) {
    const rig = await loadRig(body);
    stand[body] = rig.stand; frames[body] = {};
    for (const c of [...CLIPS, ...SUPINE_CLEAR]) { const g = rig.build(c)!; frames[body]![c] = rig.frames(g); g.dispose(); }
  }
}, 120_000);
const toSpine = (f: QFrame, p: Vector3) => { const ab = f.Neck.subtract(f.Hips), t = Math.min(1, Math.max(0, Vector3.Dot(p.subtract(f.Hips), ab) / ab.lengthSquared())); return Vector3.Distance(p, f.Hips.add(ab.scale(t))); };

describe('the five loops pass the motion guard\'s reading', () => {
  it.each(CLIPS)('%s: no check fails on either body', (c) => {
    for (const body of BODY_LIST) expect(readLoop(frames[body]![c], stand[body]!).fails, body).toEqual([]);
  });
});

describe('arms outside the body', () => {
  it.each(['ex_situp', 'ex_situp_34'])('%s: the crossed wrists rest on the chest, not in it (10 cm or more from the spine line)', (c) => {
    for (const body of BODY_LIST) for (const f of frames[body]![c]) for (const h of ['LeftHand', 'RightHand']) expect(toSpine(f, f[h]), body).toBeGreaterThan(0.10);   // (0.049 to 0.095)
  });
  it('ex_heel_touch: both wrists stay out at the sides (18 cm or more from the spine line)', () => {
    for (const body of BODY_LIST) for (const f of frames[body]!.ex_heel_touch) for (const h of ['LeftHand', 'RightHand']) expect(toSpine(f, f[h]), body).toBeGreaterThan(0.18);   // (0.029)
  });
  it('ex_russian_twist: the trunk turns WITH the hands, and no elbow comes within 10 cm of the spine line', () => {
    for (const body of BODY_LIST) {
      let most = 0;
      for (const f of frames[body]!.ex_russian_twist) {
        for (const e of ['LeftForeArm', 'RightForeArm']) expect(toSpine(f, f[e]), body).toBeGreaterThan(0.10);   // (0.035)
        const hands = (f.LeftHand.x + f.RightHand.x) / 2;
        // the shoulder on the side the hands go to is the one that moves BACK (the chest opens toward the hands)
        const lead = hands > 0 ? f.RightArm : f.LeftArm, trail = hands > 0 ? f.LeftArm : f.RightArm;
        if (Math.abs(hands) > 0.2) { expect(lead.z, `${body}: turned away from the hands`).toBeLessThan(trail.z); most++; }
      }
      expect(most).toBeGreaterThan(10);
    }
  });
  it('ex_side_bend: the trunk leans TOWARD the weighted (right) hand, which slides down outside the thigh', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_side_bend;
      const low = fs.reduce((a, b) => (a.RightHand.y < b.RightHand.y ? a : b));
      expect(low.Neck.x, body).toBeGreaterThan(0.15);                       // (the neck went to −0.21: away)
      expect(low.RightHand.y, body).toBeLessThan(fs[0].RightHand.y - 0.08);  // (it ROSE 5 cm)
      for (const f of fs) { expect(toSpine(f, f.RightHand), body).toBeGreaterThan(0.14); expect(toSpine(f, f.LeftHand), body).toBeGreaterThan(0.14); }   // (0.041)
    }
  });
});

describe('a body on its back does not stand on its feet', () => {
  it.each(['ex_situp', 'ex_situp_34', 'ex_heel_touch', 'ex_russian_twist', ...SUPINE_CLEAR])('%s: both ankles rest 1.5 cm or more clear of the planter\'s contact band, and stay down', (c) => {
    for (const body of BODY_LIST) for (const f of frames[body]![c]) for (const s of ['LeftFoot', 'RightFoot']) {
      expect(f[s].y, `${body} ${s}`).toBeGreaterThan(DEFAULT_CONTACT.downAt + 0.015);
      expect(f[s].y, `${body} ${s}`).toBeLessThan(0.14);
    }
  });
});

describe('each is still its exercise', () => {
  it('the sit-up comes up to upright and the three-quarter one stops short; the twist and the heel touch go to both sides', () => {
    for (const body of BODY_LIST) {
      const rise = (c: string) => Math.max(...frames[body]![c].map((f) => f.Neck.y)) - frames[body]![c][0].Neck.y;
      expect(rise('ex_situp'), body).toBeGreaterThan(0.40);
      expect(rise('ex_situp_34'), body).toBeGreaterThan(0.20);
      expect(rise('ex_situp_34'), body).toBeLessThan(rise('ex_situp') - 0.05);
      for (const c of ['ex_russian_twist', 'ex_heel_touch']) {
        const xs = frames[body]![c].map((f) => (f.LeftHand.x + f.RightHand.x) / 2 - f.Hips.x);
        expect(Math.max(...xs) - Math.min(...xs), `${body} ${c}`).toBeGreaterThan(c === 'ex_russian_twist' ? 0.45 : 0.04);
      }
    }
  });
});
