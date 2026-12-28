// The switch for the real PRQ (docs/PRQ-REAL-PLAN.md). 0 = the PRQ exactly as it is today.
import { feel } from '../feel-panel/feel';   // feel-panel knob prq.realOn (lib/feel-panel/knobs.ts)

export const PRQ_REAL_ON = 0;
export const prqRealOn = (): boolean => feel('prq.realOn', PRQ_REAL_ON) >= 0.5;
