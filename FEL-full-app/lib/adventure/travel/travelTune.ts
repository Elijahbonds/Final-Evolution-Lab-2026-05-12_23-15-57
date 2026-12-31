/**
 * TRAVEL'S SWITCH (lane/travel; docs/TRAVEL-PLAN.md; the owner, 2026-12-28: planes, skateboard, running, flying, flight with the
 * partner, all from the open world). Pure: no Babylon.
 *
 * travel.flow  0 = the open world as it is. 1 = one motion across the city: flying alone (a second jump press in the air), the board on
 *              one button (D-pad down, key 2, the deck's X) at the speed you have, speed carried through every change, kickers by the bike
 *              racks. On the coast: flying, the sea included. Read once per load. The story and the royale never read it.
 */
import { feel } from '@/lib/feel-panel/feel';
import { oneWorldOn } from '@/lib/adventure/world/oneWorld';   // lane/world-integrate

/** On since 2026-12-28: the owner saw the film and approved it (docs/OWNER-DECISIONS.md, "Switch-ons"). 0 = the open world as it was. */
export const TRAVEL_FLOW = 1;
/** travel.plane  1 = a plane stands on Skyfield's strip: walk up, get in, fly it, land it where it fits. Needs travel.flow. On since
 *  2026-12-28 with it. */
export const TRAVEL_PLANE = 1;
export const travelPlaneOn = (): boolean => travelFlowOn() && feel('travel.plane', TRAVEL_PLANE) >= 0.5;
/** travel.coastStrip  1 = a landing strip on the Coast's high grass with the plane on it; with world.seams the plane flies between it and Skyfield.
 *  Needs travel.plane. On since 2026-12-29 (the owner). */
export const TRAVEL_COAST_STRIP = 1;
/** travel.moves  1 = the body shows the moments between: the push off into flight, the flare before a landing, the whistle, the hop as the board
 *  comes out (./travelMoves). Looks only. Needs travel.flow. On since the owner's review, 2026-12-31. */
export const TRAVEL_MOVES = 1;
export const travelMovesOn = (): boolean => travelFlowOn() && feel('travel.moves', TRAVEL_MOVES) >= 0.5;
/** travel.finds  1 = things to find on the way through the city: sky rings, roof lanterns, ramp rings (./finds). Needs travel.flow. 0 until the
 *  owner's one review. Remembered on the device only. */
export const TRAVEL_FINDS = 1;
export const travelFindsOn = (): boolean => travelFlowOn() && feel('travel.finds', TRAVEL_FINDS) >= 0.5;
export const travelCoastStripOn = (): boolean => travelPlaneOn() && (feel('travel.coastStrip', TRAVEL_COAST_STRIP) >= 0.5 || oneWorldOn());
/** travel.whistle  1 = whistle in the air and your partner flies in, beside you or under you. Needs travel.flow. On since 2026-12-29 (the owner). */
export const TRAVEL_WHISTLE = 1;
export const travelWhistleOn = (): boolean => travelFlowOn() && feel('travel.whistle', TRAVEL_WHISTLE) >= 0.5;
/** travel.poses  1 = the flying body has its own hover, cruise and bank (anim/authored/flight). 0 = the one falling pose. On since
 *  2026-12-29 (the owner). */
export const TRAVEL_POSES = 1;
export const travelPosesOn = (): boolean => feel('travel.poses', TRAVEL_POSES) >= 0.5;
export const travelFlowOn = (): boolean => feel('travel.flow', TRAVEL_FLOW) >= 0.5;
