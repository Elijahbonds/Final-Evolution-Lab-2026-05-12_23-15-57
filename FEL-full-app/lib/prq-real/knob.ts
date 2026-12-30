// The switch for the real PRQ (docs/PRQ-REAL-PLAN.md). 0 = the PRQ exactly as it is today.
import { feel } from '../feel-panel/feel';   // feel-panel knob prq.realOn (lib/feel-panel/knobs.ts)
import { PRQ_COACH_SIGNALS, PRQ_REAL_ON } from './shipped';

export { PRQ_COACH_SIGNALS, PRQ_REAL_ON };
export const prqRealOn = (): boolean => feel('prq.realOn', PRQ_REAL_ON) >= 0.5;
/** The coach's test lines and the Profile's next step (lib/prq-real/coachSignals.ts, nextMove.ts). They read the new rating, so not without it. */
export const prqCoachSignalsOn = (): boolean => prqRealOn() && feel('prq.coachSignals', PRQ_COACH_SIGNALS) >= 0.5;
