/**
 * lib/babylon/hoops/evoChip.ts — THE EVO CHIP AS ONE PILL (lane/fel-quality-phase1, Track 1 quick win T1.9a).
 *
 * In play the EVO chip (components/games/hoops-evo.tsx) is a two-line card (the form over the power) with the trait line under it, at
 * the left edge under the score. With `hud.evoChipCompact` on it is one pill reading `FORM · POWER`, the meter a thin line along its
 * foot; the trait line shows only after a tap on the chip, or while the evolution is ready. The tap still evolves, and the button keeps
 * a 44 px hit box round the pill. The other players' chips are unchanged. 0 = the card, as before.
 * The constant lives here and not in the component because a knob's `source` must be a `lib/**.ts` module (knobs.test.ts).
 */
import { feel } from '@/lib/feel-panel/feel';

/** hud.evoChipCompact: 1 = the one-line pill in play; 0 = the two-line card, as before. */
export const EVO_CHIP_COMPACT = 0;
export const evoChipCompactOn = (): boolean => feel('hud.evoChipCompact', EVO_CHIP_COMPACT) >= 0.5;

/** The pill's one line. Pure. */
export function evoPillText(form: string, power: string): string {
  return form ? `${form} · ${power}` : power;
}

/** Whether the trait line is drawn: always with the card; with the pill only once tapped open, or while the evolution is ready. Pure. */
export function evoTraitShown(compact: boolean, tappedOpen: boolean, readyNow: boolean): boolean {
  return !compact || tappedOpen || readyNow;
}
