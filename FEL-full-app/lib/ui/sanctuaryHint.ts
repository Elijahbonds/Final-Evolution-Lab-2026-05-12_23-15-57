// sanctuaryHint — the Sanctuary's "walk up to a creature" line clear of the touch deck (lane/fel-quality-phase1, Track 1 quick win T1.3).
//
// WHAT WAS MEASURED (TRACK1-QUICK-WINS-SPEC.md, 390 x 844 upright): the line sits at `bottom-[11rem]` (176 px). The deck's right column is
// the 96 px stick, an 8 px gap and the 148 px diamond (252 px), and DASH (the diamond's right slot) spans 146..210 px above the column's
// foot: the line's bottom edge is inside DASH's band, and with a home-bar inset the column rises and the overlap grows.
//
// Knob `ui.sanctuaryHintLift` (lib/feel-panel/knobs.ts): 1 = on a touch screen the line sits 16 px above the top of the diamond on every
// phone (the deck's own inset + the 252 px column + 16 px = 16.75 rem); 0 = the line exactly where it was. The constant lives here and
// not in app/play/sanctuary/stage.tsx because a knob's `source` must be a `lib/**.ts` module (knobs.test.ts).
import { feel } from '@/lib/feel-panel/feel';

/** ui.sanctuaryHintLift: 1 = the hint above the touch deck; 0 = `bottom-[11rem]`, as before. */
export const SANCTUARY_HINT_LIFT = 0;

export const sanctuaryHintLiftOn = (): boolean => feel('ui.sanctuaryHintLift', SANCTUARY_HINT_LIFT) >= 0.5;

export const SANCTUARY_HINT_BOTTOM = 'bottom-[11rem]';
export const SANCTUARY_HINT_BOTTOM_LIFTED = 'bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+16.75rem)]';

/** Where the hint's bottom edge sits (`md:bottom-6` for the wide layouts is the caller's and unchanged). Lifted only where the deck is drawn. */
export function sanctuaryHintBottom(touch: boolean, on: boolean = sanctuaryHintLiftOn()): string {
  return on && touch ? SANCTUARY_HINT_BOTTOM_LIFTED : SANCTUARY_HINT_BOTTOM;
}
