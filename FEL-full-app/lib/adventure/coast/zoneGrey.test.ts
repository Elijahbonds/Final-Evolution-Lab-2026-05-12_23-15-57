// lane/world-change, slice 5: the grey hollows, and that what light brings back stays back.
import { describe, expect, it } from 'vitest';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { GREY_FLAG, GreyLand, SPREAD_SEC, drain, hollows, readColour, withColour } from './zoneGrey';
import { ALL_SPOTS, HOUSES } from './zoneTown';
import { coastPlace } from './zoneChange';
import { resultOf } from '@/lib/adventure/change/table';

describe('the grey hollows', () => {
  it('lie clear of the town, its people and its games', () => {
    expect(hollows()).toHaveLength(3);
    for (const h of hollows()) { for (const s of ALL_SPOTS) expect(Math.hypot(s.at[0] - h.x, s.at[1] - h.z), `${h.id} ${s.id}`).toBeGreaterThan(h.r); for (const b of HOUSES) expect(Math.hypot(b.minX - h.x, b.minZ - h.z)).toBeGreaterThan(h.r + 10); }
  });
  it('one touch of light sends the colour out from that spot until all of it is back, once', () => {
    const g = new GreyLand(0), h = g.list[0]; expect(g.at(h.x, h.z)).toBe(1); expect(g.at(h.x + 60, h.z)).toBe(0);
    expect(g.touch(h.x + 60, h.z, 0)).toBeNull();
    expect(g.touch(h.x - 8, h.z, 0)).toBe(h); expect(g.touch(h.x, h.z, 0.1)).toBeNull(); expect(g.done).toBe(1);
    g.step(1); const near = g.at(h.x - 8, h.z), far = g.at(h.x + 14, h.z); expect(near).toBeLessThan(0.05); expect(far).toBeGreaterThan(0.9);
    g.step(SPREAD_SEC + 0.3); expect(g.step(SPREAD_SEC + 0.4)).toHaveLength(0);
    for (let a = 0; a < 6; a += 0.3) expect(g.at(h.x + Math.cos(a) * h.r, h.z + Math.sin(a) * h.r)).toBe(0);
    expect(g.at(g.list[1].x, g.list[1].z)).toBe(1);
  });
  it('stays after a reload, and a broken save is all grey, never a crash', () => {
    const s = withColour(emptyAdventureSave(0), 1)!; expect(readColour(JSON.parse(JSON.stringify(s)))).toBe(2); expect(withColour(s, 1)).toBeNull();
    const again = new GreyLand(readColour(s)); expect(again.at(again.list[1].x, again.list[1].z)).toBe(0); expect(again.at(again.list[0].x, again.list[0].z)).toBe(1);
    for (const v of ['x', -1, 1.5, 99]) expect(readColour({ story: { ...s.story, flags: { [GREY_FLAG]: v } } } as never)).toBe(0);
  });
  it('is its own ground: light restores it, fire does nothing to it; drained is grey', () => {
    const g = new GreyLand(0), h = g.list[0], p = coastPlace({ grey: (x, z) => g.at(x, z) }); expect(p.materialAt(h.x, h.z)).toBe('grey');
    expect(resultOf('light', 'grey', 'wild')).toEqual(['restore']); expect(resultOf('fire', 'grey', 'wild')).toEqual([]);
    const c = { r: 0.4, g: 0.8, b: 0.3 }; drain(c, 1); expect(Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)).toBeLessThan(0.2);
  });
});
