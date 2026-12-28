// lane/rig-dunk-release: a standing dunk squats for 0.22 s before it flies, and in that time two things still moved (measured in a real 1v1, walked in, 2026-12-26: 2 of 5 such dunks):
//  - the stick coming back to the middle was read as a jab: its clip cut the squat and its pound took the ball out of the hands, so it stood in the air 0.95 m up while he flew to the rim without it;
//  - he drifted on up to 35 cm, and the flight began from where he had pressed, so he jumped back there.
// Now a jab waits for free hands (a shot, a lay-up, a gather, a spin and a dunk keep the ball) and the flight begins where he stands. `hoops.standDunkHolds` 0 = as it was.
import { feel } from '../../feel-panel/feel';

export const STAND_DUNK_HOLDS = 1;
const on = (): boolean => feel('hoops.standDunkHolds', STAND_DUNK_HOLDS) >= 0.5;

/** May the stick's tap still be a jab when it comes home? `busy`: he has begun something with the ball since the push. */
export const jabStillOn = (busy: boolean): boolean => !busy || !on();
/** The squat is over: the flight begins where he is now, not where he was when he pressed. */
export function flyFromHere(from: { x: number; z: number }, at: { x: number; z: number }): void { if (on()) { from.x = at.x; from.z = at.z; } }
