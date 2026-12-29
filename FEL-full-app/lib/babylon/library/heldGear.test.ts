// lane/workout-moves: who holds what, what is drawn for it, and a hand that closes round a bar.
import { Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { EXERCISE_CLIPS } from '../anim/authored/exercise';
import { HOLD_CLIPS, holdOf } from '../anim/authored/exerciseHold';
import { handGear } from '../../library/heldGearKnob';
import { GEARLESS, closeHand, gearFor, handFrame } from './heldGear';

describe('who holds what (exerciseHold.ts)', () => {
  it('every loop it names exists, once', () => {
    expect(HOLD_CLIPS.filter((c) => !EXERCISE_CLIPS.includes(c))).toEqual([]);
    expect(new Set(HOLD_CLIPS).size).toBe(HOLD_CLIPS.length);
  });
  it('a deadlift and a pull-up are overhand, a curl and a chin-up underhand, a push-up holds nothing', () => {
    expect([holdOf('ex_hinge')?.thumb, holdOf('ex_pullup')?.thumb, holdOf('ex_curl')?.thumb, holdOf('ex_chinup')?.thumb]).toEqual(['in', 'in', 'out', 'out']);
    expect(holdOf('ex_pushup')).toBeNull();
  });
  it('draws only what the exercise lists, never a guess', () => {
    expect(gearFor('ex_hinge', ['barbell'])).toBe('bar');
    expect(gearFor('ex_hinge', ['kettlebell'])).toBe('kettlebells');
    expect(gearFor('ex_split_squat', ['dumbbell'])).toBe('dumbbells');
    expect(gearFor('ex_split_squat', [])).toBeNull();        // bodyweight
    expect(gearFor('ex_pullup', ['barbell'])).toBeNull();    // the bar is the stage's own prop
    expect(gearFor('ex_pushup', ['dumbbell'])).toBeNull();   // holds nothing
    expect(gearFor(null, ['barbell'])).toBeNull();
  });
  it('a loop that would put its weight through something draws none, and that list only shrinks', () => {
    expect(gearFor('ex_renegade_row', ['kettlebell'])).toBeNull();
    expect(Object.keys(GEARLESS).filter((k) => !EXERCISE_CLIPS.includes(k.split('@')[0]))).toEqual([]);
    expect(Object.keys(GEARLESS).length).toBeLessThanOrEqual(8);
  });
  it('an exercise whose weight is another kind than the loop would draw shows none (a rope, one weight in both hands, one bell of two)', () => {
    const none = (variation: string, ...equipment: string[]) => expect(handGear({ variation, equipment }), variation).toEqual([]);
    none('tricep-pushdown-rop-attachment', 'cable'); none('v-bar-pulldown', 'cable'); none('stand-tricep-extension', 'dumbbell'); none('calf-rais', 'dumbbell'); none('front-kb2+offset', 'kettlebell'); none('sumo-dl', 'kettlebell');
    expect(handGear({ variation: 'deadlift', equipment: ['barbell'] })).toEqual(['barbell']);
    expect(handGear({ variation: 'stand-calf-rais', equipment: ['dumbbell'] })).toEqual(['dumbbell']);
  });
});

describe('a hand closes round a bar', () => {
  // a flat hand of points 20 cm long along x, 8 cm wide, 1.6 cm thick round the wrist's own line, the palm down
  const pos: number[] = [];
  for (let a = 0; a <= 20; a++) for (let w = -4; w <= 4; w++) for (const d of [0.8, -0.8]) pos.push(a / 100, d / 100, w / 100);
  const n = pos.length / 3, idx = new Array(n * 4).fill(7), wgt = Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1));
  const h = handFrame(pos, idx, wgt, 7, Vector3.Zero(), Vector3.Up())!;
  it('the fingertips come back over the palm; the wrist end does not move', () => {
    const out = pos.slice(); closeHand(pos, out, h);
    const far = (p: number[], v: number) => p[v * 3];
    let tip = 0, root = 0; for (let v = 0; v < n; v++) { if (pos[v * 3] > 0.195) tip = Math.max(tip, far(out, v)); if (pos[v * 3] < 0.02) root = Math.max(root, Math.hypot(out[v * 3] - pos[v * 3], out[v * 3 + 1] - pos[v * 3 + 1], out[v * 3 + 2] - pos[v * 3 + 2])); }
    expect(tip).toBeLessThan(0.14); expect(root).toBeLessThan(0.002);
  });
  it('closed by nothing it is the hand it was', () => { const out = pos.slice(); closeHand(pos, out, h, 0); let most = 0; for (let v = 0; v < n; v++) if (Math.abs(pos[v * 3 + 2]) < 0.02) most = Math.max(most, Math.abs(out[v * 3] - pos[v * 3]), Math.abs(out[v * 3 + 1] - pos[v * 3 + 1])); expect(most).toBeLessThan(1e-3); });
});
