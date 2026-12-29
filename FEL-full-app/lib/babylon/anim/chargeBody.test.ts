// ANIM-WIRING (2026-12-28): the held charge is a body in 1v1 and 3v3 (it was a callout over the slide's stance).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARGE_SET_CLIP, chargeBody } from './basketballTree';
import { isResolvable } from './clipRegistry';
import { scopeAllows, scopeForMode } from './clipScope';

function tree(held: string | null = null) {
  const log: string[] = [];
  const t = { held, get busy() { return t.held !== null; }, hold: (c: string) => { t.held = c; log.push(`hold ${c}`); }, releaseHold: () => { t.held = null; log.push('release'); }, log };
  return t;
}
describe('taking the charge', () => {
  it('plants while he holds it, once, and lets go once', () => {
    const t = tree();
    for (let i = 0; i < 5; i++) chargeBody(t, true);
    for (let i = 0; i < 5; i++) chargeBody(t, false);
    expect(t.log).toEqual([`hold ${CHARGE_SET_CLIP}`, 'release']);
  });
  it('never takes the body from a hand-up or a beat, and never lets another hold go', () => {
    const t = tree('bball_hand_up');
    chargeBody(t, true); chargeBody(t, false);
    expect(t.log).toEqual([]); expect(t.held).toBe('bball_hand_up');
  });
  it('is played by both modes, in their scope, from a clip that exists', () => {
    expect(isResolvable(CHARGE_SET_CLIP)).toBe(true);
    for (const [file, id] of [['OneVOneMode', 'onevone'], ['ThreeVThreeMode', 'threevthree']]) {
      expect(scopeAllows(scopeForMode(id), CHARGE_SET_CLIP), id).toBe(true);
      expect(readFileSync(`lib/babylon/modes/${file}.ts`, 'utf8')).toMatch(/chargeBody\((meAnimTree|me\.tree), takingCharge && /);
    }
  });
});
