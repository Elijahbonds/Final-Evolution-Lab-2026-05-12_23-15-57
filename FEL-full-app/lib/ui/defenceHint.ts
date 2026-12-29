/**
 * lib/ui/defenceHint.ts — THE SHORT ON-BALL DEFENCE LINE (lane/fel-quality-phase1, Track 1 quick win T1.9c).
 *
 * `hud.shortDefenceHint` (its constant, SHORT_DEFENCE_HINT, is in lib/babylon/modes/onevoneRules.ts beside the hint it changes) swaps
 * 1v1's long on-ball defence hint for a short one that names no button: the touch deck labels its own. 0 = the long line, as before.
 *
 * WHY THE READ AND THE WORDS ARE HERE AND NOT IN onevoneRules.ts — two existing guards, neither of which this lane may edit:
 *   - onevoneRules.ts must import nothing (lib/babylon/ui/panelLines.test.ts: its lists reach the controls panel without Babylon), so
 *     it cannot read a feel knob; the mode applies the switch to the line as it publishes it (OneVOneMode.tickHint's putHud);
 *   - lib/ui/controlsScreen.scan.test.ts sorts every hint literal in a mode file, in ITS OWN list, as a static button map or a live
 *     prompt. The short line is a LIVE PROMPT (the lane's test holds `isStaticControlsHint` false for it).
 * FOLLOW-UP for whoever may edit that test: add the short line to its LIVE list and move the words beside HINT_DEFENCE.
 */
import { feel } from '@/lib/feel-panel/feel';
import { HINT_DEFENCE, SHORT_DEFENCE_HINT } from '@/lib/babylon/modes/onevoneRules';

export const DEFENCE_HINT_SHORT = 'STAY IN FRONT · STEAL ON THE CROSSOVER · HOLD TO TAKE CHARGE';

/** The 1v1 hint as shown: the long on-ball defence line becomes the short one with the switch on; every other line is returned untouched. */
export function defenceHintShown(line: string, on: boolean = feel('hud.shortDefenceHint', SHORT_DEFENCE_HINT) >= 0.5): string {
  return on && line === HINT_DEFENCE ? DEFENCE_HINT_SHORT : line;
}
