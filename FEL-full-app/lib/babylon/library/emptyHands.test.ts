// lane/workout-moves (2026-12-29): A LIFT DONE WITH A WEIGHT SHOWS THE WEIGHT. 142 of the 335 approved exercises done with a barbell, dumbbells or a kettlebell were
// demonstrated with empty, open hands: every clean and snatch, every one-arm lift, the good mornings. What is left has a reason (one weight in both hands, a bar
// across the hips or the knees, a weight that would go through the body) and that number only goes down. (Which: scripts/probes/workout-moves/bare.ts.)
import { describe, expect, it } from 'vitest';
import { demoFor } from '../../library/demo';
import { loadLibraryFiles } from '../../library/files';
import { gearFor } from './heldGear';

describe('the weights are in the hands', () => {
  const weighted = loadLibraryFiles().filter((e) => e.review.status === 'approved' && e.equipment.some((q) => ['barbell', 'dumbbell', 'kettlebell', 'ez-bar', 'trap-bar'].includes(q)) && !!demoFor(e));
  it('few approved lifts are shown empty-handed, and fewer over time', () => {
    const bare = weighted.filter((e) => !gearFor(demoFor(e)!.clip, e.equipment));
    expect(weighted.length).toBeGreaterThan(300);
    expect(bare.length).toBeLessThanOrEqual(60);
  });
  it('a clean and a snatch hold a bar, a one-arm lift holds one bell in the hand that lifts', () => {
    for (const c of ['ex_bb_clean', 'ex_bb_power_clean', 'ex_bb_snatch', 'ex_bb_split_snatch', 'ex_good_morning']) expect(gearFor(c, ['barbell']), c).toBe('bar');
    for (const c of ['ex_kb_snatch_one', 'ex_kb_swing_one', 'ex_press_one', 'ex_row_one']) expect(gearFor(c, ['kettlebell']), c).toBe('kettlebells');
    for (const c of ['ex_concentration_curl', 'ex_incline_t', 'ex_scaption', 'ex_db_clean', 'ex_front_raise_incline']) expect(gearFor(c, ['dumbbell']), c).toBe('dumbbells');
    expect(gearFor('ex_kb_snatch_one', [])).toBeNull();
  });
});
