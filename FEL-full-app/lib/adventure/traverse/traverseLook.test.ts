// The traversal kit's clips (quality pass 12): every name is a real clip the city's and the hub's bodies may play, nothing spins,
// and the kit asks for a pose only while it has a move of its own.
import { describe, expect, it } from 'vitest';
import { REAL_CLIPS } from '@/lib/babylon/anim/clipRegistry';
import { scopeAllows, scopeForMode } from '@/lib/babylon/anim/clipScope';
import { newTraverseState } from './traverseModel';
import { CHARGE_SHOWS_SEC, TRAVERSE_CLIPS, traverseClipFor } from './traverseLook';

describe('the traversal kit\'s clips', () => {
  it('every clip exists and is in the city\'s and the hub\'s clip scope', () => {
    for (const clip of Object.values(TRAVERSE_CLIPS)) {
      expect(REAL_CLIPS.has(clip), clip).toBe(true);
      for (const mode of ['city', 'venice_hub']) expect(scopeAllows(scopeForMode(mode), clip), `${clip} in ${mode}`).toBe(true);
    }
  });
  it('owner rule, 2026-12-17: no flips, no spins, no ball — none of the trick clips is used', () => {
    for (const clip of Object.values(TRAVERSE_CLIPS)) expect(clip).not.toMatch(/flip|spin|twist|star|tuck|roll|kick|ball/);
  });
  it('a climb is the rise then the soft landing; a vault the long stride; a charge the crouch; a let-go glide the board stance', () => {
    const s = newTraverseState();
    expect(traverseClipFor(s, false)).toBeNull();
    s.move = 'climb'; s.riseSec = 0.5; s.dur = 0.72; s.t = 0.2;
    expect(traverseClipFor(s, false)).toMatchObject({ clip: 'freerun_rise', loop: true });
    s.t = 0.6;
    expect(traverseClipFor(s, false)).toMatchObject({ clip: 'freerun_land_light', loop: false });
    s.move = 'vault';
    expect(traverseClipFor(s, false)).toMatchObject({ clip: 'freerun_leap', loop: true });
    s.move = 'none';
    expect(traverseClipFor(s, true)).toMatchObject({ clip: 'board_ride_idle', loop: true });
    s.charge = CHARGE_SHOWS_SEC / 2;
    expect(traverseClipFor(s, false)).toBeNull();
    s.charge = 0.3;
    expect(traverseClipFor(s, false)).toMatchObject({ clip: 'jump_land', loop: false });
  });
  it('the super-jump\'s air and the ridden board are left to the views that already pose them', () => {
    const s = newTraverseState();
    s.superAir = true;
    expect(traverseClipFor(s, false)).toBeNull();
    s.superAir = false; s.hover = true; s.lift = 0.3;
    expect(traverseClipFor(s, false)).toBeNull();
  });
});
