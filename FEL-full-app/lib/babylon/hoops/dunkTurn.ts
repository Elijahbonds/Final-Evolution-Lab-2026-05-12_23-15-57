// lane/rig-bar-turn: which way a dunker looks while he flies.
//
// The flight runs in a straight line from the take-off to the ring, and the game turned him to the ring from where he WAS, every frame. His body passes under the ring (the
// ball has to be over it), so the way to the ring flips behind him and he spun half round while he hung (17 of 24 recorded hangs). On: he keeps looking along the line he took off on.
import { feel } from '../../feel-panel/feel';
import { yawTo } from '../core/Biomech';

export const DUNK_NO_TURN = 0;
type XZ = { x: number; z: number };
/** The way to look this frame. `from` is the take-off point, fixed for the flight; `now` is where the body is. */
export const flightYaw = (from: XZ, now: XZ, rim: XZ): number => yawTo(feel('hoops.dunkNoTurn', DUNK_NO_TURN) >= 0.5 ? from : now, rim);
