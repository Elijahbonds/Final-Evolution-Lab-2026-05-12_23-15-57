// FIVE-ON-FIVE — the AI's three-pointer (owner, decision card 2026-12-26).
//
// Owner: "an open three by a PRO-level AI goes in about 40 %" (rookie lower, elite a little higher). A first value for him to feel.
//
// WHY 5-on-5 has its own number. The shot model 3-a-side plays with (core/SharedShot expectedMake on the AI's timing spread,
// hoops/rulebook aiTimingSigmaSec) gives a PRO AI 81 % on an open jumper from 7.7 m (ROOKIE 50 %, ELITE 93 %). On a half court with
// three defenders that is rarely open. On the full court with role spots behind the line it is open often, so AI threes went in 56 %
// (five seeds, 4 x 300 s). That model is SHARED and tuned: it is not edited. This file sits on top of it, for 5-on-5 only.
//
// THE MODEL. An OPEN three goes in at the tier's target. A CONTESTED three goes in less, by the shared model's own falloff: the
// share of its open make chance the shared model keeps under that contest, from that spot, for that tier's hand.
//     make = openTarget(tier) x sharedMake(contest, range) / sharedMake(0, range)
// So the shape of "how much a hand in the face costs" is the game's own; only the open level is 5-on-5's.
// assumption: the target holds from anywhere behind the line (a deeper open three is not made harder here than a shorter one). The
// sim's threes are taken from the role spots just behind the line, so nothing measures the difference yet.
//
// Twos (rim, paint, mid-range) are untouched: they still read the shared model directly.
import { feel } from '../../../feel-panel/feel';   // feel-panel knob hoops.fiveThreeProPct (lib/feel-panel/knobs.ts)
import { expectedMake } from '../../core/SharedShot';
import { aiTimingSigmaSec, skillShotOn } from '../rulebook';
import type { Tier } from '../../core/Difficulty';

/** An open three by a PRO-level AI in 5-on-5 (owner 2026-12-26: "about 40 %"). A feel number: hoops.fiveThreeProPct. */
export const FIVE_THREE_PRO_OPEN = 0.4;
/** assumption: ROOKIE 30 % and ELITE 45 %. The owner said "rookie lower, elite a little higher" and gave no figures. */
export const FIVE_THREE_ROOKIE_OPEN = 0.3;
export const FIVE_THREE_ELITE_OPEN = 0.45;

/** The open-three target of a tier (0–1). PRO reads the feel panel. */
export function fiveThreeOpenPct(tier: Tier): number {
  if (tier === 'rookie') return FIVE_THREE_ROOKIE_OPEN;
  if (tier === 'elite') return FIVE_THREE_ELITE_OPEN;
  return Math.max(0, Math.min(1, feel('hoops.fiveThreeProPct', FIVE_THREE_PRO_OPEN)));
}

/** The share of an open make the SHARED model keeps under `contest` from `distM`, for this tier's hand (1 open … 0). */
export function sharedContestFalloff(tier: Tier, contest: number, distM: number): number {
  const sigma = aiTimingSigmaSec(tier as never), skill = skillShotOn();
  const open = expectedMake('jumper', 0, distM, sigma, skill);
  if (!(open > 0)) return 0;
  return Math.max(0, Math.min(1, expectedMake('jumper', contest, distM, sigma, skill) / open));
}

/** The make chance of an AI's three-point jumper in 5-on-5 (0–1). */
export function fiveThreeMake(tier: Tier, contest: number, distM: number): number {
  const c = Math.max(0, Math.min(1, Number.isFinite(contest) ? contest : 0));
  return fiveThreeOpenPct(tier) * (c === 0 ? 1 : sharedContestFalloff(tier, c, distM));
}

/** THE ONE READ the 5-on-5 game makes for a layup or a jumper by an AI: a three (with the model on) is 5-on-5's own; everything
 *  else is the shared model's number, to the bit. */
export function fiveAiMake(tier: Tier, style: 'layup' | 'jumper', three: boolean, contest: number, distM: number, threeModelOn = true): number {
  if (three && style === 'jumper' && threeModelOn) return fiveThreeMake(tier, contest, distM);
  return expectedMake(style, contest, distM, aiTimingSigmaSec(tier as never), skillShotOn());
}
