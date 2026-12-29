// placeholderTags — no working-note tag on a screen a player can reach (lane/fel-quality-phase1, quality plan #4: "remove stray and
// placeholder items").
//
// The data keeps its marks (`[PLACEHOLDER]` on a name the owner has not given, `[DRAFT]`, `[TUNE]`) so the owner can find them; the
// story screens already drop them before drawing (lib/babylon/adventure/story/shown.ts, story.showDraftTags). The sweep found the
// places that only dropped a LEADING `[PLACEHOLDER] `: the city map's hover names, the city's street signs and the "leave this room"
// card take a name whose mark is at the END ("Evolution Hall [PLACEHOLDER]"), and would draw it.
//
// Knob `ui.placeholderSweep`: 1 = those draws drop every mark, wherever it sits; 0 = each exactly as before.
import { feel } from '@/lib/feel-panel/feel';

/** ui.placeholderSweep: 1 = the city's names are drawn with no bracket mark at either end; 0 = as before. */
export const PLACEHOLDER_SWEEP = 0;
export const placeholderSweepOn = (): boolean => feel('ui.placeholderSweep', PLACEHOLDER_SWEEP) >= 0.5;

const MARK = /\s*\[(?:PLACEHOLDER|DRAFT|TUNE)\]\s*/g;

/** A name as a player reads it: every working mark dropped (switch on), or the text untouched (switch off). Pure. */
export function sweepPlaceholder(text: string, on: boolean = placeholderSweepOn()): string {
  return on ? text.replace(MARK, ' ').replace(/\s{2,}/g, ' ').trim() : text;
}
