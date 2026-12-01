// Garden Exhibitions (slice 5, planned; docs/SANCTUARY-PLAN.md §4's bar): the run is decided by stats and the course only, replays
// exactly, and a win changes nothing in the save but a ribbon.
import { describe, expect, it } from 'vitest';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { COURSE, race, readRibbons, runTime, withRibbon, type Runner } from './exhibition';
import { creatureCanStand } from './layout';

const base: Runner = { id: 'a', shape: 'quad', attrs: { speed: 50, agility: 50, endurance: 50 } };

describe('the garden run', () => {
  it('every point of the course is open ground', () => {
    for (const [x, z] of COURSE) expect(creatureCanStand(x, z), `${x},${z}`).toBe(true);
  });

  it('more speed, agility or endurance is faster; nothing else matters', () => {
    const t = runTime(base);
    for (const k of ['speed', 'agility', 'endurance'] as const) expect(runTime({ ...base, attrs: { ...base.attrs, [k]: 90 } })).toBeLessThan(t);
    expect(runTime({ ...base, attrs: { ...base.attrs, mental: 99, power: 99 } })).toBe(t);
  });

  it('the same runners give the same result, whatever order they line up in', () => {
    const rs: Runner[] = [base, { id: 'b', shape: 'strider', attrs: { speed: 60 } }, { id: 'c', shape: 'round', attrs: { speed: 95, endurance: 95 } }];
    expect(race(rs)).toEqual(race([...rs].reverse()));
    expect(race([{ ...base, id: 'z' }, { ...base, id: 'y' }]).order).toEqual(['y', 'z']);
  });

  it('a win is a ribbon and nothing else', () => {
    const s = emptyAdventureSave(0);
    const w = withRibbon(withRibbon(s));
    expect(readRibbons(w)).toBe(2);
    expect({ ...w, story: { ...w.story, flags: {} } }).toEqual({ ...s, story: { ...s.story, flags: {} } });
    expect(Object.keys(w.story.flags)).toEqual(['sanctuary.ribbons']);
  });
});
