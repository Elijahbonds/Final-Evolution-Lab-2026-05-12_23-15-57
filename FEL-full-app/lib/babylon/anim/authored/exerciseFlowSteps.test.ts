// CLIP-FIX round 2 (2026-12-29): each loop held by the measure of its own defect. The rig is the motion guard's
// (scripts/probes/library-audit/rig.ts: the real builders on both kit bodies).
//
// THE FLOOR FLOWS' STEPS (exerciseFloor.ts `between`, steps): between two positions that both stand on their feet (the squat,
// the cossack, the fold) or on one foot and the toes (the spider, the lunges), a foot that moves was slid along the floor, and
// the stage's foot planter holds a flat foot that slides. Where BOTH feet move, they now step ONE AT A TIME, the other on the
// floor: the foot that goes furthest first, the other after it (a foot coming in from the plank's toes last). The steps are
// held to the other lane's form reading too (clipForm.ts: no bone turning 20 degrees in a frame over its neighbours, the hip no
// further past its range than the position itself, the hands not sliding on the floor).
const STEPPED = ['ex_flow_squat_spider', 'ex_flow_frog_squat_spider', 'ex_flow_butterfly_squat_spider', 'ex_flow_cossack_squat_spider', 'ex_flow_halfsplit_spider_squat',
  'ex_flow_lowlunge_spider_squat', 'ex_flow_lizard_spider_squat'] as const;
import { beforeAll, describe, expect, it } from 'vitest';
import type { Vector3 } from '@babylonjs/core';
import { readLoop, type QFrame } from './clipQuality';
import { BODY_LIST, loadRig, type Body } from '@/scripts/probes/library-audit/rig';

const CLIPS: readonly string[] = [...STEPPED];
const frames: Partial<Record<Body, Record<string, QFrame[]>>> = {};
const stand: Partial<Record<Body, QFrame>> = {};
beforeAll(async () => {
  for (const body of BODY_LIST) {
    const rig = await loadRig(body);
    stand[body] = rig.stand; frames[body] = {};
    for (const c of CLIPS) { const g = rig.build(c)!; frames[body]![c] = rig.frames(g); g.dispose(); }
  }
}, 240_000);
const flat = (a: Vector3, b: Vector3): number => Math.hypot(a.x - b.x, a.z - b.z) * 30;

describe('the floor flows step one foot at a time', () => {
  it.each(STEPPED)('%s: no check fails on either body, and the planter would hold no ankle 0.10 m off its key', (c) => {
    for (const body of BODY_LIST) {
      const r = readLoop(frames[body]![c], stand[body]!);
      expect(r.fails, body).toEqual([]);
      expect(r.planter, body).toBeLessThan(0.10);   // (0.11 to 0.31)
    }
  });
  it('ex_flow_squat_spider: on no frame do both ankles travel along the floor at once', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_flow_squat_spider;
      const both = Math.max(...fs.slice(1).map((f, i) => Math.min(flat(f.LeftFoot, fs[i].LeftFoot), flat(f.RightFoot, fs[i].RightFoot))));
      expect(both, body).toBeLessThan(0.35);   // (both slid at once, 0.9 m/s and over)
    }
  });
  it('ex_flow_squat_spider: each stepping ankle leaves the floor (5 cm and more over its marks) and the other is down while it does', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_flow_squat_spider;
      // the first move: frames 60 to 96 (2.0 s held, 1.2 s moving)
      const move = fs.slice(60, 97);
      const step = (k: string): { rise: number; when: number } => { const ys = move.map((f) => f[k].y), top = Math.max(...ys); return { rise: top - Math.max(ys[0], ys[ys.length - 1]), when: ys.indexOf(top) / (ys.length - 1) }; };
      const [first, second] = [step('LeftFoot'), step('RightFoot')].sort((a, b) => a.when - b.when);
      expect(first.rise, body).toBeGreaterThan(0.05);
      expect(second.rise, body).toBeGreaterThan(0.05);
      expect(first.when, `${body}: the back foot steps in the first half`).toBeLessThan(0.42);
      expect(second.when, `${body}: the front foot steps in the second half`).toBeGreaterThan(0.58);
    }
  });
});
