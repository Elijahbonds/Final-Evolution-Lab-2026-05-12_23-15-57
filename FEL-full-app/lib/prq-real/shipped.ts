// The shipped default of prq.realOn, on its own so a page that only needs to know whether it ships (lib/policies.ts, in the signup form's bundle)
// does not load the feel panel. 0 = the PRQ exactly as it was before, the policy text and its version included (docs/PRQ-REAL-PLAN.md section 9).
export const PRQ_REAL_ON = 1;
// The shipped default of prq.coachSignals: what a test did, back on the coach's board; "What to do next" on the Profile; a card's colour from games
// alone. 0 = none of the three, until the owner has seen them.
export const PRQ_COACH_SIGNALS = 1;
