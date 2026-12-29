/**
 * QUALITY PASS 15 (audit Phase 12, last third) — THE CONNECTION between the city and lib/reputation / lib/hype. This is the ONE
 * file under lib/adventure/city that imports them (lib/reputation/isolation.test.ts names it); everything else in the city is
 * handed what it needs through the seams pass 13 and pass 14 left:
 *
 *   people     pass 13's `setCityReputation({ stepAt })`: a person on a stand reads the step of the place their stand belongs to
 *              (a court door's id is the reputation place's id), someone in the square reads the city-wide step. Only with
 *              `city.peopleReputation`, `rep.reputation` AND `city.peopleReact` all on; otherwise nothing is set and everyone
 *              reads "New here", as before.
 *   events     World Events (cityEvents.ts) ask the step of a place for their `minStep`, and hand a finished event to pass 14's
 *              `recordWorldEvent`. REPUTATION ONLY: that call pays nothing and changes no stat (lib/reputation's own rule).
 *   lines      pass 13's line bank hook: for a while after an event is finished the people near say thanks; at a venue with a
 *              big game coming, some greetings mention it (lib/hype).
 *   posters    `cityHypeNotice(district)`: the poster or banner line for the district you stand in (the city page draws it).
 *   dressing   wave 8: `mountHypeDress(() => hypeFlags())`: the same flags drawn at the venue as kit props (cityHypeDress.ts).
 *
 * With every switch at its shipped 0 `connectCityLivingWorld()` sets nothing and reads nothing.
 */

import { feel } from '@/lib/feel-panel/feel';
import { placeReputationTier, recordWorldEvent, reputationTier, REP_PLACES, type DeviceOpts } from '@/lib/reputation';
import { reputationOn } from '@/lib/reputation/switches';
import { hypeFlags, hypeOn, hypePeopleLine, type HypeFlag } from '@/lib/hype';
import { cityPeopleReactOn, setCityReputation, type CityReputationRead } from './cityReact';
import { setCityLineHook, type CityLineAsk } from './cityReactLines';
import { cityWorldEventsOn, eventThanksLine } from './cityEvents';
import { mountHypeDress } from './cityHypeDress';   // wave 8: the posters and banners as kit props (rides the dressing kit)

/** city.peopleReputation: 1 = the city's people read how well their place knows you; 0 = everyone reads you as new. */
export const CITY_PEOPLE_REPUTATION = 0;
export const cityPeopleReputationOn = (): boolean => reputationOn() && cityPeopleReactOn() && feel('city.peopleReputation', CITY_PEOPLE_REPUTATION) >= 0.5;

/** assumption: at a venue with a big game coming, this share of greetings mention it (the rest are the bank's own). */
export const HYPE_TALK_SHARE = 0.5;

/** The read pass 13 asks for: a place's own step, the city-wide step for the square. */
export const cityReputationRead = (o?: DeviceOpts): CityReputationRead => ({
  stepAt: (place) => (place ? placeReputationTier(place, o) : reputationTier(o)),
});

/** The reputation step a World Event's place has reached (0 with rep.reputation off). */
export const eventRepStep = (place: string, o?: DeviceOpts): number => placeReputationTier(place, o);
/** A finished World Event: counted toward its place's reputation, once per `eventId`. Null when nothing was counted (the switch
 *  off, an unknown place, already counted, the day's cap reached). Returns what the place gained. */
export const rewardWorldEvent = (place: string, eventId: string, o?: DeviceOpts): number | null => recordWorldEvent(place, eventId, o);

/** The line for one greeting or cheer, or null (the bank speaks): thanks for a finished event first, then the venue's big game. */
export function livingWorldLine(ask: CityLineAsk, o?: DeviceOpts): string | null {
  const thanks = cityWorldEventsOn() ? eventThanksLine(ask.door, ask.roll) : null;
  if (thanks) return thanks;
  if (ask.kind !== 'greet' || !ask.door || !hypeOn()) return null;
  const share = (ask.roll * 3.71) % 1;   // a second roll from the first: who mentions it is as fixed as the line
  return share < HYPE_TALK_SHARE ? hypePeopleLine(ask.door, ask.roll, o) : null;
}

/** Connect what is switched on; returns the way to undo it (the city calls it when it closes). With every switch 0: nothing. */
export function connectCityLivingWorld(o?: DeviceOpts): () => void {
  const undo: Array<() => void> = [];
  if (cityPeopleReputationOn()) { setCityReputation(cityReputationRead(o)); undo.push(() => setCityReputation(null)); }
  if (cityWorldEventsOn() || hypeOn()) { setCityLineHook((ask) => livingWorldLine(ask, o)); undo.push(() => setCityLineHook(null)); }
  // wave 8: `hypeFlags()` drawn. Only with rep.hype and rep.reputation on (hypeOn), and only while a dressing switch has the kit
  // mounted (cityHypeDress rides it): with either off nothing is built and no flag is read for it.
  if (hypeOn()) undo.push(mountHypeDress(() => hypeFlags(o)));
  return () => { for (const f of undo.splice(0)) f(); };
}

/** The posters and banners up in a city district now (empty with rep.hype off, or nothing coming up there). */
export function cityHypeNotice(district: string | null | undefined, o?: DeviceOpts): HypeFlag[] {
  if (!district || !hypeOn()) return [];
  return hypeFlags(o).filter((f) => REP_PLACES.find((p) => p.id === f.place)?.district === district);
}
