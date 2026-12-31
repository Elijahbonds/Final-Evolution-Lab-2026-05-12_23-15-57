/**
 * lib/babylon/ui/touchQuickWins.ts — TRACK 1 QUICK WINS, THE TOUCH DECK (lane/fel-quality-phase1, owner GO t1466u 2026-12-20).
 *
 * Three switches for TouchOverlay.tsx, each shipped 0 (= the deck exactly as before):
 *   touch.hideHollowSlots   T1.1  an unbound slot / stick socket keeps its box but draws nothing (the owner's override of the 2026-09-05
 *                                 "hollow dashed ring" rule);
 *   touch.hideWalkHubDpad   T1.2  the four walk-only hubs draw no d-pad (its 72 px stays in the column, so the stick does not move);
 *   touch.tagsInside        T1.9b HOLD / HOLD UP / TAP ON are drawn inside the button, under its label, not floating above it.
 * The constants live here and not in TouchOverlay.tsx because a knob's `source` must be a `lib/**.ts` module (knobs.test.ts).
 * Pure: no DOM, no Babylon.
 */
import { feel } from '@/lib/feel-panel/feel';
import { isKeptMode } from '../scene/lookPolicy';

/** T1.1 — 1: an unbound action slot and an unread stick socket are invisible (same footprint); 0: the dashed ring, as before. */
export const TOUCH_HIDE_HOLLOW_SLOTS = 1;
/** `modeId`: the deck's mode. A kept mode (Karate Endless, the Physics Arena, the two dunk contests) keeps its deck exactly as it was. */
export const hideHollowSlotsOn = (modeId?: string): boolean => !isKeptMode(modeId) && feel('touch.hideHollowSlots', TOUCH_HIDE_HOLLOW_SLOTS) >= 0.5;

/** T1.2 — 1: the walk-only hubs draw no d-pad; 0: the d-pad, as before. */
export const TOUCH_HIDE_WALK_HUB_DPAD = 0;
/** The modes that walk and read nothing from the d-pad (each clears partner / fuse / magicSlot in its mode file; the city is built on
 *  the Venice hub's makeHubMode). Adventure is NOT here: its d-pad commands the partner, fuses and picks the spell. */
export const WALK_HUB_DPAD_MODES: ReadonlySet<string> = new Set(['venice_hub', 'coast_zone', 'city', 'sanctuary']);
export const hideWalkHubDpad = (modeId: string): boolean =>
  WALK_HUB_DPAD_MODES.has(modeId) && feel('touch.hideWalkHubDpad', TOUCH_HIDE_WALK_HUB_DPAD) >= 0.5;

/** T1.9b — 1: a button's HOLD / TAP ON tag is drawn inside it; 0: above it, as before. */
export const TOUCH_TAGS_INSIDE = 1;
export const tagsInsideOn = (modeId?: string): boolean => !isKeptMode(modeId) && feel('touch.tagsInside', TOUCH_TAGS_INSIDE) >= 0.5;

/** The class strings the deck draws with, named so the 0 path can be pinned letter for letter. */
export const HOLLOW_SLOT_CLASS = 'pointer-events-none h-[64px] w-[64px] rounded-full border border-dashed border-white opacity-30';
export const HOLLOW_SLOT_HIDDEN_CLASS = 'pointer-events-none h-[64px] w-[64px]';
export const HOLLOW_STICK_CLASS = 'pointer-events-none h-24 w-24 rounded-full border border-dashed border-white opacity-30';
export const HOLLOW_STICK_HIDDEN_CLASS = 'pointer-events-none h-24 w-24';
export const VERB_CLASS = 'h-[64px] w-[64px] touch-none select-none rounded-full border-2 text-[12px] font-black tracking-wide text-white transition-transform duration-75 active:scale-90 active:brightness-150';
/** T1.9b: with a tag inside, the two lines are set tight so both fit the 64 px button. The spec asked for an 11 px label over a 9 px tag;
 *  the readability floor (docs/READABLE.md, tests/readable/source-floor.test.ts: no new text under 12 px) forbids both, so label and tag
 *  stay at 12 px and only the line height closes up. */
export const VERB_CLASS_TAGGED = `${VERB_CLASS} leading-none`;
export const TAG_INSIDE_CLASS = 'mt-0.5 block text-[12px] leading-none tracking-normal opacity-80';

/** What a button's tag is and where it goes. `inside` is only ever true with a tag and the switch on. */
export function verbTagPlace(tag: string, inside: boolean = tagsInsideOn()): { above: boolean; inside: boolean; buttonClass: string } {
  const on = !!tag && inside;
  return { above: !!tag && !on, inside: on, buttonClass: on ? VERB_CLASS_TAGGED : VERB_CLASS };
}
