// lane/travel, world seams: what your hands hold crosses with you.
import { describe, expect, it } from 'vitest';
import type { FelInput } from '@/lib/babylon/core/InputBus';
import { Grace, Held, letsGo } from './stage';
import { WORLD_SEAMS } from './seam';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const btn = (b: string, pressed: boolean): FelInput => ({ t: 'button', btn: b, pressed } as FelInput);
describe('the stage', () => {
  it('ships on (the owner\'s yes, 2026-12-29), in the constant and in the panel', () => { expect(WORLD_SEAMS).toBe(1); expect(FEEL_KNOB_BY_ID.get('world.seams')?.def).toBe(1); });
  it('a held jump and a held stick are handed on; the page\'s own buttons and a tap are not', () => {
    const h = new Held();
    for (const e of [btn('A', true), btn('B', true), btn('B', false), btn('START', true), { t: 'dpad', dir: 'down', pressed: true } as FelInput, { t: 'stick', side: 'L', x: 0, y: -1 } as FelInput]) h.see(e);
    expect(h.list()).toEqual([btn('A', true), { t: 'stick', side: 'L', x: 0, y: -1 }]);
  });
  it('letting go is told apart from holding', () => {
    expect([btn('A', false), { t: 'stick', side: 'L', x: 0, y: 0 }, { t: 'trigger', side: 'R', value: 0 }].map((e) => letsGo(e as FelInput))).toEqual([true, true, true]);
    expect([btn('A', true), { t: 'stick', side: 'L', x: 0, y: -0.2 }, { t: 'trigger', side: 'R', value: 0.4 }].map((e) => letsGo(e as FelInput))).toEqual([false, false, false]);
  });
  it('a thumb on the glass while the buttons change: the dash is let go late, the stick you took again is not', () => {
    const g = new Grace(), up = { t: 'stick', side: 'L', x: 0, y: 0 } as FelInput, push = { t: 'stick', side: 'L', x: 0, y: -1 } as FelInput;
    expect(g.holds(btn('B', false), 0)).toBe(false);   // nothing is held back at any other time
    g.open(100);
    expect([g.holds(btn('B', false), 1), g.holds(up, 1), g.holds(push, 20)]).toEqual([true, true, false]);
    expect(g.due(50)).toEqual([]);
    expect(g.due(101)).toEqual([btn('B', false)]);
    expect([g.on, g.due(200), g.holds(btn('B', false), 201)]).toEqual([false, [], false]);
  });
});
