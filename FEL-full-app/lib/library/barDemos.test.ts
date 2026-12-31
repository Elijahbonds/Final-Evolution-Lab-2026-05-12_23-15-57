// lane/workout-moves (2026-12-29): AN EXERCISE NAMED FOR ITS BARBELL IS SHOWN WITH ONE. The barbell shrug, the standing barbell calf raises and the weighted jump squat
// played loops built for dumbbells or for empty hands; they have their own now, and the same exercises with other gear keep the loop they had. A trap bar is drawn as one.
import { describe, expect, it } from 'vitest';
import { EXERCISE_CLIPS } from '../babylon/anim/authored/exercise';
import { gearFor } from '../babylon/library/heldGear';
import { DEMO_CLIPS, demoClipFor } from './demo';
import { loadLibraryFiles } from './files';

const clip = (family: string, variation: string, ...equipment: string[]) => demoClipFor({ family, variation, equipment });
describe('the barbell loops', () => {
  it.each([
    ['upright-row-shrug', 'shrug', 'ex_shrug_bar', 'ex_shrug'], ['calf-raise', 'stand-calf-rais', 'ex_calf_raise_bar', 'ex_calf_raise'],
    ['calf-raise', 'rock-stand-calf-rais', 'ex_calf_raise_bar', 'ex_calf_raise'], ['jump', 'weight-jump-squat', 'ex_jump_bar', 'ex_jump'],
  ])('%s %s: %s with a barbell, %s without', (family, variation, bar, plain) => {
    expect(clip(family, variation, 'barbell')).toBe(bar); expect(clip(family, variation, 'dumbbell')).toBe(plain); expect(clip(family, variation)).toBe(plain);
    expect(gearFor(bar, ['barbell'])).toBe('bar'); expect(EXERCISE_CLIPS).toContain(bar); expect(DEMO_CLIPS).toContain(bar); expect(DEMO_CLIPS).toContain(plain);
  });
  it('a trap bar deadlift holds a trap bar, and only that', () => {
    expect(gearFor('ex_deadlift_trap', ['trap-bar'])).toBe('trapbar'); expect(gearFor('ex_deadlift_trap', ['dumbbell'])).toBeNull(); expect(gearFor('ex_shrug', ['trap-bar'])).toBeNull();
  });
  it('at most 31 approved lifts are still shown empty-handed (lower it as they are fixed)', () => {
    const bare = loadLibraryFiles().filter((e) => e.review.status === 'approved' && e.equipment.some((q) => ['barbell', 'dumbbell', 'kettlebell', 'ez-bar', 'trap-bar'].includes(q)) && demoClipFor(e) && !gearFor(demoClipFor(e), e.equipment));
    expect(bare.length).toBeLessThanOrEqual(31);
  });
});
