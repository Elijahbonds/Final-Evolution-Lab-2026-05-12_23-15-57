// lane/travel: finding room for the kickers must not hold up the city's load. It froze it for 8 s on a computer and 33 s with the processor
// slowed four times (2026-12-28): 146,112 questions to the whole city. Counted, not timed, so a slow machine cannot fail it.
import { expect, it } from 'vitest';
import { cityRamps } from './cityRamps';
import { cityLifeTwoPlan } from '@/lib/adventure/city/cityLifeTwo';
import { cityDoorsLive } from '@/lib/adventure/city/cityLife';
import { cityDoorsOn } from '@/lib/adventure/city/cityUi';
import { withLifeDrained } from '@/lib/adventure/city/cityLifePlaces';
import { clearAt } from '@/lib/adventure/city/cityServices';
import { citySpots } from '@/lib/babylon/modes/CityMode';

it('the real city: the same twelve kickers, found with few questions', () => {
  const doors = withLifeDrained(cityDoorsLive(cityDoorsOn()));
  let asked = 0;
  const clear = (x: number, z: number): boolean => { asked++; return clearAt(x, z, doors); };
  const plan = cityLifeTwoPlan({ doors, routineDoors: [], rings: citySpots(doors).map((s) => s.at), clear });
  asked = 0;
  const ramps = cityRamps(plan.racks, clear, [...citySpots(doors), ...plan.spots].map((s) => s.at));
  expect(ramps.length).toBe(12);
  expect(ramps.find((r) => r.id === 'travel.kicker.market')?.at).toEqual([591, 0, 192]);
  expect(asked).toBeLessThan(5000);
});
