// CLIP-FIX round 3 (2026-12-29): the two loops that turn out of a wide stance into a run, each held by the measure of its own
// defect. The rig is the motion guard's (scripts/probes/library-audit/rig.ts: the real builders on both kit bodies).
//
//  ex_shuttle_5105      the plant was side-on at the line, so the turn into the next run was a half turn inside 0.2 s: the body
//                       crossed half a metre in a frame (a knee at 17 m/s, x9). The plant faces the front now, as the stance does.
//  ex_slide_run_slide   out of the slide the run's first step went to a mark under the hips: the far knee flew 0.56 m in three
//                       frames (8.8 m/s, x5.7). The trail foot steps first now, through and past the lead foot.
import { beforeAll, describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { readLoop, type QFrame } from './clipQuality';
import { BODY_LIST, loadRig, type Body } from '@/scripts/probes/library-audit/rig';

const CLIPS = ['ex_shuttle_5105', 'ex_slide_run_slide'] as const;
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

describe('round 3: the turn into the run', () => {
  it.each(CLIPS)('%s: no check of the motion guard fails on either body', (c) => {
    for (const body of BODY_LIST) expect(readLoop(frames[body]![c], stand[body]!).fails, body).toEqual([]);
  });
  it('no knee moves faster than 10 m/s (the shuttle\'s went 17.3, the slide\'s 8.8)', () => {
    for (const body of BODY_LIST) {
      expect(peakOf(frames[body]!.ex_shuttle_5105, ['LeftLeg', 'RightLeg']), body).toBeLessThan(10);
      expect(peakOf(frames[body]!.ex_slide_run_slide, ['LeftLeg', 'RightLeg']), body).toBeLessThan(7.5);
    }
  });
  it('ex_shuttle_5105: it still goes out to each side and comes back to the middle, a hand down at each line', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_shuttle_5105, xs = fs.map((f) => f.Hips.x);
      expect(Math.max(...xs), body).toBeGreaterThan(0.55);
      expect(Math.min(...xs), body).toBeLessThan(-0.55);
      expect(Math.abs(xs[xs.length - 1] - xs[0]), body).toBeLessThan(0.02);
      // a hand goes down at each line, and it is the hand on the side the body ran to (the wrist: the fingers stop about 6 cm over the floor)
      const lowR = fs.reduce((m, f) => (f.RightHand.y < m.RightHand.y ? f : m)), lowL = fs.reduce((m, f) => (f.LeftHand.y < m.LeftHand.y ? f : m));
      expect(lowR.RightHand.y, `${body} right hand`).toBeLessThan(0.32);
      expect(lowL.LeftHand.y, `${body} left hand`).toBeLessThan(0.32);
      expect(Math.abs(lowR.Hips.x), `${body} right hand, at a line`).toBeGreaterThan(0.4);
      expect(Math.abs(lowL.Hips.x), `${body} left hand, at a line`).toBeGreaterThan(0.4);
      expect(lowR.Hips.x * lowL.Hips.x, `${body}: one hand at each line`).toBeLessThan(0);
    }
  });
  it('ex_slide_run_slide: it travels over two metres each way and ends where it began, the feet never crossing in the slides', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_slide_run_slide, xs = fs.map((f) => f.Hips.x);
      expect(Math.max(...xs) - Math.min(...xs), body).toBeGreaterThan(2.0);
      expect(Math.abs(xs[xs.length - 1] - xs[0]), body).toBeLessThan(0.02);
      // the first 0.9 s is the slide to the body's left: the right foot stays on the right of the left foot
      for (const f of fs.slice(0, 27)) expect(f.RightFoot.x - f.LeftFoot.x, body).toBeGreaterThan(0.25);
    }
  });
});
