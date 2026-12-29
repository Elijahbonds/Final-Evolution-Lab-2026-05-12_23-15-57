// The switch for the real PRQ (docs/PRQ-REAL-PLAN.md). 0 = the PRQ exactly as it is today.
import { feel } from '../feel-panel/feel';   // feel-panel knob prq.realOn (lib/feel-panel/knobs.ts)
import { PRQ_REAL_ON } from './shipped';

export { PRQ_REAL_ON };
export const prqRealOn = (): boolean => feel('prq.realOn', PRQ_REAL_ON) >= 0.5;
