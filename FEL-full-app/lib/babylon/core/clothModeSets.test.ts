import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { LOCKED_MODES } from '../scene/lookPolicy';
import { withModeSets } from './kitGarmentSet';

const KIT = '/models/candidates/fel-kit-male.glb', RIVAL = '/models/rivals/grit.glb', kit = ['/models/kits/sets/fel-kit-male.tailored.glb'], rival = ['/models/kits/sets/rivals/grit.tailored.glb'];
const gi = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothGi', 1); };
describe('what one mode alone wears (kitGarmentSet.withModeSets)', () => {
  afterEach(() => resetFeelForTests());
  it('football and baseball add their shirts, other modes nothing', () => {
    expect(withModeSets(kit, KIT, 'football')).toEqual([...kit, '/models/kits/sets/fel-kit-male.uniforms.tailored.glb']);
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothGi', 0);   // the gi has its own test below; it ships on
    for (const m of ['onevone', 'karate-vs', null]) expect(withModeSets(kit, KIT, m)).toEqual(kit); expect(withModeSets(rival, RIVAL, 'karate-vs')).toEqual(rival);
  });
  it('with the gi on, the karate match alone: the player gets one beside the kit, a rival of the cast instead of the shirt', () => {
    gi(); expect(withModeSets(kit, KIT, 'karate-vs')).toEqual([...kit, '/models/kits/sets/fel-kit-male.gi.tailored.glb']); expect(withModeSets(rival, RIVAL, 'karate-vs')).toEqual(['/models/kits/sets/rivals/grit.gi.tailored.glb']);
    const ace = ['/models/kits/sets/rivals/ace.tailored.glb']; expect(withModeSets(ace, '/models/rivals/ace.glb', 'karate-vs')).toEqual(ace);
  });
  it('a locked mode gets nothing added, the gi on or off', () => {
    gi(); expect(LOCKED_MODES.has('karate')).toBe(true); for (const m of ['karate', 'physics_arena', 'physics_arena_3v3']) { expect(withModeSets([], KIT, m)).toEqual([]); expect(withModeSets([], RIVAL, m)).toEqual([]); }
    for (const m of ['dunk', 'dunkduel', 'onevone']) expect(withModeSets(kit, KIT, m)).toEqual(kit);
  });
});
