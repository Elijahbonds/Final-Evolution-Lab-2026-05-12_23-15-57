// lane/world-integrate, world.one: off is off; on, the open world's parts count as on together and nothing else does; and the joints between them.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { homesCityOn, homesCoastOn, homesDoorsOn, homesNight, homesOn, homesUnlocksOn } from '@/lib/homes/knobs';
import { worldChangeReactOn } from '@/lib/adventure/change/reactOn';
import { worldChangeSharedOn } from '@/lib/adventure/change/shared/sharedOn';
import { worldChangeSoftOn } from '@/lib/adventure/change/soft/softChangeOn';
import { worldChangeStoryOn } from '@/lib/adventure/change/story/storyChangeOn';
import { worldRestoreOn } from '@/lib/adventure/coast/zoneChangeOn';
import { travelCoastStripOn } from '@/lib/adventure/travel/travelTune';
import { RING } from '@/lib/adventure/coast/sparring';
import { onCoastStrip } from '@/lib/adventure/travel/coastStrip';
import { COAST_PLOT } from '@/lib/homes/coastPlot';
import { showMovesOn } from '@/lib/babylon/adventure/host/showMovesOn';
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import { CEILING, IDLE_SEC, WEIGHT, WorldBudget } from './budget';
import { Hands } from './hands';
import { WORLD_ONE, oneWorldOn } from './oneWorld';
import { worldSeamsOn } from './seam';
import { twoGrounds } from './twoGrounds';

afterEach(() => resetFeelForTests());
/** lane/world-on: the owner's switches are 1 now (2026-12-29); what world.one adds by itself is asked with them put back to 0. */
const APART = { 'world.seams': 0, 'homes.on': 0, 'homes.city': 0, 'homes.doors': 0, 'homes.coast': 0, 'homes.unlocks': 0, 'homes.night': 0, 'travel.coastStrip': 0, 'world.restore': 0,
  'world.changeStory': 0, 'world.changeReact': 0, 'world.changeSoft': 0 };   // these three ship on by themselves since 2026-12-30 (the owner's pick)
const set = (o: Record<string, number>) => { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) expect(setFeelOverride(k, v), k).not.toBeNull(); };
const parts = () => ({ seams: worldSeamsOn(), home: homesOn(), street: homesCityOn(), doors: homesDoorsOn(), coastHome: homesCoastOn(), moves: showMovesOn(), soft: worldChangeSoftOn(false), react: worldChangeReactOn(), story: worldChangeStoryOn(), strip: travelCoastStripOn() });

describe('world.one', () => {
  it('ships 0, and at 0 every part answers by its own switch and its own default', () => {
    expect(WORLD_ONE).toBe(0); expect(FEEL_KNOB_BY_ID.get('world.one')!.def).toBe(0); expect(oneWorldOn()).toBe(false);
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def >= 1;
    expect(parts()).toEqual({ seams: def('world.seams'), home: def('homes.on'), street: def('homes.city'), doors: def('homes.doors'), coastHome: def('homes.on') && def('homes.coast'), moves: def('world.showMoves'), soft: def('world.changeSoft'), react: def('world.changeReact'), story: def('world.changeStory'), strip: def('travel.coastStrip') });
  });
  it('at 1 the parts of the open world count as on; what the owner keeps apart does not', () => {
    set({ ...APART, 'world.one': 1 }); expect(Object.entries(parts()).filter(([, v]) => !v)).toEqual([]);
    expect(worldRestoreOn()).toBe(false); expect(worldChangeSharedOn()).toBe(false); expect(homesUnlocksOn()).toBe(false); expect(homesNight('night')).toBe(0);
    expect(worldChangeSoftOn(true), 'world.one alone brings no marks to a phone; world.changeSoft 2 does').toBe(false);
  });
  it('the plane\'s strip on the Coast is clear of the ring and of your home', () => {
    expect(onCoastStrip(RING.x, RING.z, RING.r + 6)).toBe(false);
    const p = COAST_PLOT.rect; for (const x of [p.minX, p.maxX]) for (const z of [p.minZ, p.maxZ]) expect(onCoastStrip(x, z, 6)).toBe(false);
  });
  it('one part alone still turns only itself on', () => { set({ ...APART, 'homes.on': 1 }); expect(parts()).toMatchObject({ home: true, seams: false, coastHome: false, street: false, react: false }); });
});

describe('the ground under one host', () => {
  const src = (y: number, over: Partial<WorldSource> = {}): WorldSource => ({ groundY: () => y, clear: () => true, rails: { id: 'r', segments: [] }, walls: [], ...over });
  it('stone, sight and height are the place\'s you are in; on another place\'s ground the city\'s marks rest, as in a room', () => {
    let room = false; const g = twoGrounds(src(0, { indoors: () => room })), a = { x: 0, y: 0, z: 0 };
    expect([g.source.groundY(0, 0), g.source.walled!(a, a), g.source.indoors!()]).toEqual([0, false, false]);
    room = true; expect(g.source.indoors!()).toBe(true); room = false;
    g.use(src(3, { walled: () => true })); expect([g.source.groundY(0, 0), g.source.walled!(a, a), g.source.indoors!()]).toEqual([3, true, true]);
    g.use(null); expect([g.source.groundY(0, 0), g.source.walled!(a, a), g.source.indoors!()]).toEqual([0, false, false]);
  });
});

describe('one player', () => {
  it('the Coast\'s spells are lent: your own come back in their slots, in the same object the magic reads, however often you cross', () => {
    const held = { known: ['bolt.wind'], equipped: ['bolt.wind', null, null, 'mind.barrier'] }, was = JSON.stringify(held), h = new Hands(held), ref = held;
    for (let k = 0; k < 3; k++) { h.lend({ known: ['bolt.ice'], equipped: ['bolt.ice', 'bolt.ice', null, null] }); h.lend({ known: ['bolt.fire'], equipped: ['bolt.fire', null, null, null] }); expect(held.equipped[0]).toBe('bolt.fire'); expect(h.lent).toBe(true); h.back(); h.back(); expect(JSON.stringify(held)).toBe(was); }
    expect(held).toBe(ref);
  });
});

describe('one memory budget', () => {
  it('the weights are the phone rows, and any two places fit under the phone\'s ceiling', () => {
    const rows = JSON.parse(readFileSync(join(__dirname, '../../babylon/config/mobileBudget.json'), 'utf8')).modes;
    expect(WEIGHT.city.textureMb).toBe(rows.city.budget.textureMb); expect(WEIGHT.coast.textureMb).toBe(rows.coast_zone.budget.textureMb); expect(WEIGHT.sanctuary.textureMb).toBe(rows.sanctuary.budget.textureMb);
    expect(CEILING.mobile).toBeLessThan(256); expect(WEIGHT.city.textureMb + WEIGHT.coast.textureMb + WEIGHT.sanctuary.textureMb).toBeLessThanOrEqual(CEILING.mobile);
  });
  it('with room nobody goes; without it the place you were in longest ago goes, never where you are or where you fly', () => {
    const b = new WorldBudget('mobile'); expect(b.before('coast', 100, 0, 'city')).toBeNull(); expect(b.tend(150, 10, 'coast')).toBeNull();
    expect(b.before('sanctuary', 200, 20, 'coast'), 'you stand on the Coast').toBeNull(); expect(b.before('sanctuary', 200, 30, 'city')).toBe('coast');
    b.gone('coast'); expect(b.tend(240, 40, 'sanctuary')).toBeNull(); expect(b.tend(240, 41, 'city')).toBe('sanctuary'); expect(b.peakMb).toBe(240);
  });
  it('a phone lets go of a place nobody has been in for a while; a computer keeps it', () => {
    for (const [t, out] of [['mobile', 'coast'], ['desktop', null]] as const) { const b = new WorldBudget(t); b.tend(100, 0, 'coast'); expect(b.tend(100, IDLE_SEC - 1, 'city')).toBeNull(); expect(b.tend(100, IDLE_SEC + 2, 'city')).toBe(out); }
  });
});
