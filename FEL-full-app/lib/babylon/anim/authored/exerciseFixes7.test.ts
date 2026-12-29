// CLIP-FIX round 4 (2026-12-29): the loop whose foot slid along the floor in the clip itself, held by the measure of its own
// defect. The rig is the motion guard's (scripts/probes/library-audit/rig.ts: the real builders on both kit bodies).
//
//  ex_lying_leg_out         the leg left the floor and swung out in one move: the heel went 0.19 m (0.24 m female) along the
//                           floor before it was clear of it. The leg comes up first.
import { beforeAll, describe, expect, it } from 'vitest';
import { readLoop, type QFrame } from './clipQuality';
import { BODY_LIST, loadRig, type Body } from '@/scripts/probes/library-audit/rig';

const CLIPS = ['ex_lying_leg_out'] as const;
const frames: Partial<Record<Body, Record<string, QFrame[]>>> = {};
const stand: Partial<Record<Body, QFrame>> = {};
beforeAll(async () => {
  for (const body of BODY_LIST) {
    const rig = await loadRig(body);
    stand[body] = rig.stand; frames[body] = {};
    for (const c of CLIPS) { const g = rig.build(c)!; frames[body]![c] = rig.frames(g); g.dispose(); }
  }
}, 240_000);
const span = (fs: QFrame[], j: string, ax: 'x' | 'y' | 'z'): number => Math.max(...fs.map((f) => f[j][ax])) - Math.min(...fs.map((f) => f[j][ax]));

describe('round 4: the foot that slid along the floor', () => {
  it.each(CLIPS)('%s: no check of the motion guard fails on either body', (c) => {
    for (const body of BODY_LIST) expect(readLoop(frames[body]![c], stand[body]!).fails, body).toEqual([]);
  });
  it('lying leg out: the swinging ankle is 15 cm up before it has gone 6 cm sideways (it slid 0.19 m low)', () => {
    for (const body of BODY_LIST) {
      const fs = frames[body]!.ex_lying_leg_out, x0 = fs[0].LeftFoot.x;
      const low = fs.filter((f) => f.LeftFoot.y < 0.15);
      expect(Math.max(...low.map((f) => Math.abs(f.LeftFoot.x - x0))), body).toBeLessThan(0.06);
      expect(span(fs, 'LeftFoot', 'x'), body).toBeGreaterThan(0.4);   // and it still swings out
    }
  });
});
