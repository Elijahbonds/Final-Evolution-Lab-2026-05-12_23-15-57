// lane/workout-moves (2026-12-29): THE BARBELL LIFTS THAT STILL SHOWED EMPTY HANDS. A bar in one fist, astride, across the hips, held by its end with the other end
// on the floor, rolled by the wrists; a plate held by its rim. Counts what is left: lower the number as they are fixed, never raise it.
import { describe, expect, it } from 'vitest';
import { EXERCISE_CLIPS } from '../babylon/anim/authored/exercise';
import { HOLD_CLIPS, holdOf } from '../babylon/anim/authored/exerciseHold';
import { gearFor } from '../babylon/library/heldGear';
import { DEMO_CLIPS, demoClipFor } from './demo';
import { loadLibraryFiles } from './files';

const approved = loadLibraryFiles().filter((e) => e.review.status === 'approved');
describe('the barbell lifts hold a barbell', () => {
  it.each([
    ['Jefferson Squats', 'ex_jefferson_squat', 'bar'], ['One-Arm Side Deadlift', 'ex_deadlift_side', 'bar'], ['One Arm Floor Press', 'ex_floor_press_one', 'bar'],
    ['Barbell Glute Bridge', 'ex_bridge_bar', 'bar'], ['Barbell Curls Lying Against An Incline', 'ex_spider_curl', 'bar'], ['Wrist Rotations with Straight Bar', 'ex_wrist_rotation_bar', 'bar'],
    ['One-Arm Long Bar Row', 'ex_row_long_bar', 'longbar'], ['Bent Over One-Arm Long Bar Row', 'ex_row_long_bar', 'longbar'],
    ['Landmine Linear Jammer', 'ex_jammer', 'longbar'], ['Single-Arm Linear Jammer', 'ex_jammer_one', 'longbar'], ['Car Drivers', 'ex_car_driver', 'plate'],
  ])('%s: %s with a %s', (name, clip, gear) => {
    const e = approved.find((x) => x.name === name)!; expect(e, name).toBeTruthy();
    expect(demoClipFor(e)).toBe(clip); expect(gearFor(clip, e.equipment)).toBe(gear); expect(EXERCISE_CLIPS).toContain(clip); expect(DEMO_CLIPS).toContain(clip);
  });
  it('other gear keeps what it had: a kettlebell in the one-arm floor press, no bar without one, a glute bridge with no weight', () => {
    expect(gearFor('ex_floor_press_one', ['kettlebell'])).toBe('kettlebells'); expect(gearFor('ex_jefferson_squat', [])).toBeNull(); expect(gearFor('ex_jammer', [])).toBeNull(); expect(gearFor('ex_car_driver', [])).toBeNull();
    expect(demoClipFor({ family: 'bridge-thrust', variation: 'glut-bridg', equipment: [] })).toBe('ex_bridge');
  });
  it('a long bar reaches from its foot past the plate, and its foot is on the floor in front or behind, never under the body', () => {
    const long = HOLD_CLIPS.filter((c) => holdOf(c)!.pivot); expect(long.length).toBe(3);
    for (const c of long) { const [, z, len, at] = holdOf(c)!.pivot!; expect(at, c).toBeLessThan(len); expect(Math.abs(z), c).toBeGreaterThan(1.2); }
  });
  it('at most 9 approved lifts are still shown empty-handed', () => {
    const bare = approved.filter((e) => e.equipment.some((q) => ['barbell', 'dumbbell', 'kettlebell', 'ez-bar', 'trap-bar'].includes(q)) && demoClipFor(e) && !gearFor(demoClipFor(e), e.equipment));
    expect(bare.length, bare.map((e) => e.name).join(', ')).toBeLessThanOrEqual(9);
  });
});
