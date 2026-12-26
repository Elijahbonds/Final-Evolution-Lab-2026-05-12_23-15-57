// FIVE-ON-FIVE — the one switch (five-on-five slice 1, 2026-12-25).
//
// Owner, 2026-12-25: 5-on-5, online first; "it ships switched off until the owner has looked at it". This slice builds foundations only
// (rules, roles, seats, a headless sim): NO mode, page or menu reads this knob yet. It exists so the next slice's full-court mode has
// its gate from its first commit, and so the panel shows 5-on-5 as off rather than absent.
import { feel } from '../../../feel-panel/feel';   // feel-panel knob hoops.fiveOn (lib/feel-panel/knobs.ts)

/** 0 = 5-on-5 does not exist for a player (ships 0). 1 = the full-court mode may mount, once there is one. */
export const FIVE_ON = 0;
export const fiveOn = (): boolean => feel('hoops.fiveOn', FIVE_ON) >= 0.5;
