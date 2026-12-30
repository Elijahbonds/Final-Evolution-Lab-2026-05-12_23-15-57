// lane/workout-moves (2026-12-29): NINE LIFTS WHOSE HAND WAS EMPTY HOLD THEIR WEIGHT. Their hands used to pass where the weight would have gone through the body,
// so the weight was left out; the hands go round now. This counts the approved lifts still shown empty-handed: lower the number as they are fixed, never raise it.
import { describe, expect, it } from 'vitest';
import { gearFor } from '../babylon/library/heldGear';
import { demoClipFor } from './demo';
import { loadLibraryFiles } from './files';

const WEIGHTS = ['barbell', 'dumbbell', 'kettlebell', 'ez-bar', 'trap-bar'];
const shown = loadLibraryFiles().filter((e) => e.review.status === 'approved' && e.equipment.some((q) => WEIGHTS.includes(q)) && demoClipFor(e));
describe('the weight is in the hand', () => {
  it.each(['ex_kb_jerk_two', 'ex_kb_jerk_one', 'ex_kb_snatch_two', 'ex_upright_row_one', 'ex_arnold_one', 'ex_preacher_curl_one', 'ex_side_lying_raise', 'ex_bb_muscle_snatch', 'ex_raise_pullover'])('%s: every approved exercise that plays it is shown with its weight', (clip) => {
    const uses = shown.filter((e) => demoClipFor(e) === clip);
    expect(uses.length).toBeGreaterThan(0);
    for (const e of uses) expect(gearFor(clip, e.equipment), e.name).toBeTruthy();
  });
  it('at most 20 approved lifts are still shown empty-handed', () => {
    const bare = shown.filter((e) => !gearFor(demoClipFor(e), e.equipment));
    expect(bare.length, bare.map((e) => e.name).join(', ')).toBeLessThanOrEqual(20);
  });
});
