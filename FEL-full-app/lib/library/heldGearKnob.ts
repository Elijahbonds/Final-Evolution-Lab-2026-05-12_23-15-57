// lane/workout-moves (2026-12-28): the switch of the gear in an exercise demo's hands, on its own so the page can ask without loading Babylon.
import { feel } from '../feel-panel/feel';

/** What the hands hold is drawn: no, as before (0) / yes (1). Knob `library.heldGear`. The hands close either way. */
export const HELD_GEAR_ON = 0;
export const heldGearOn = (): boolean => feel('library.heldGear', HELD_GEAR_ON) >= 0.5;
