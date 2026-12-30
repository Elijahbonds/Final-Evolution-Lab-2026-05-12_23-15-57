// The owner's open-world picks (2026-12-29, "Yes to the picks"): the fifteen ship 1, in the module and in the panel, each still goes off by itself, and
// what the owner was not asked stays 0.
import { afterEach, describe, expect, it } from 'vitest';
import { cityDoorsOn } from '@/lib/adventure/city/cityUi';
import { worldChangeReactOn } from '@/lib/adventure/change/reactOn';
import { worldChangeSharedOn } from '@/lib/adventure/change/shared/sharedOn';
import { worldChangeSoftOn } from '@/lib/adventure/change/soft/softChangeOn';
import { worldChangeStoryOn } from '@/lib/adventure/change/story/storyChangeOn';
import { worldRestoreOn } from '@/lib/adventure/coast/zoneChangeOn';
import { travelCoastStripOn, travelPosesOn, travelWhistleOn } from '@/lib/adventure/travel/travelTune';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { homesAccountOn, homesBuildOn, homesCityOn, homesCoastOn, homesCornerDoorOn, homesDoorsFolkOn, homesDoorsOn, homesNexusOn, homesNight, homesOn, homesUnlocksOn, homesUpstairsOn, homesVisitsOn } from '@/lib/homes/knobs';
import { oneWorldOn } from './oneWorld';
import { worldSeamsOn } from './seam';

afterEach(() => resetFeelForTests());
const PICKS: ReadonlyArray<[string, () => boolean]> = [
  ['homes.on', homesOn], ['homes.build', homesBuildOn], ['homes.city', homesCityOn], ['homes.doors', homesDoorsOn], ['homes.doorsFolk', homesDoorsFolkOn], ['homes.cornerDoor', homesCornerDoorOn],
  ['homes.upstairs', homesUpstairsOn], ['homes.unlocks', homesUnlocksOn], ['homes.coast', homesCoastOn], ['homes.night', () => homesNight('night') === 1],
  ['travel.whistle', travelWhistleOn], ['travel.poses', travelPosesOn], ['world.seams', worldSeamsOn], ['travel.coastStrip', travelCoastStripOn], ['world.restore', worldRestoreOn],
];
describe('the fifteen picks', () => {
  it.each(PICKS)('%s ships on, in the panel too, and 0 puts it off alone', (id, on) => {
    expect(FEEL_KNOB_BY_ID.get(id)!.def).toBe(1); expect(on()).toBe(true);
    setFeelUser(true); setFeelSession(null); expect(setFeelOverride(id, 0)).toBe(0); expect(on()).toBe(false);
    for (const [other, still] of PICKS) if (other !== id && !(id === 'homes.on' && other.startsWith('homes.')) && !(id === 'homes.doors' && /doorsFolk|cornerDoor/.test(other))) expect(still(), other).toBe(true);
  });
  it('the city asks for the homes and the street', () => { expect(cityDoorsOn()).toMatchObject({ home: true, street: true }); });
  it('what the owner was not asked stays off', () => {
    expect([oneWorldOn(), homesNexusOn(), homesAccountOn(), homesVisitsOn(), worldChangeSharedOn(), worldChangeStoryOn(), worldChangeReactOn(), worldChangeSoftOn(false)]).toEqual(Array(8).fill(false));
  });
});
