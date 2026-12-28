/**
 * lib/crews/switches.ts — quality pass 20 (audit Phase 14, "Crews and the social layer"): the switches. One constant per switch,
 * each a `crew.*` row in lib/feel-panel/knobs.ts (group "Social · quality pass 20"), `def` = the constant.
 *
 * Every one ships 0: nothing here has been seen on a screen (the pass was built headless). 0 = the app exactly as before:
 * nothing drawn, and the device store is never read or written.
 *
 * NOTHING HERE IS A WAY TO REACH ANOTHER PERSON. No switch in this file opens an invite, a join, a message, a list of people or
 * a network call, and none is read by an age gate, a route, a payout, a score or a difficulty (docs/DESIGN-CREWS-SOCIAL.md).
 * `feel()` returns the constant on the server, in tests and wherever the feel panel is closed.
 *
 * `crew.identity` and `crew.rivalry` need `crew.card`: with the card at 0 they read as off whatever they are set to.
 */
import { feel } from '@/lib/feel-panel/feel';

const on = (v: number): boolean => v >= 0.5;

/** The crew card on a squad or team page: the name, the member count, the home place and the crew standing. */
export const CREW_CARD = 0;
/** The crew look: a colour, an emblem and a home place picked from fixed lists, kept on this device. Needs crew.card. */
export const CREW_IDENTITY = 0;
/** The crew rivalry lines: the city rivals this device already knows (rep.rivalries), the ones at the home place first. Needs crew.card. */
export const CREW_RIVALRY = 0;

export const crewCardOn = (): boolean => on(feel('crew.card', CREW_CARD));
export const crewIdentityOn = (): boolean => crewCardOn() && on(feel('crew.identity', CREW_IDENTITY));
export const crewRivalryOn = (): boolean => crewCardOn() && on(feel('crew.rivalry', CREW_RIVALRY));
