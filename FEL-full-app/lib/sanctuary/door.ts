/**
 * THE SANCTUARY'S DOORS, slice 7 (lane/sanctuary-calls; docs/SANCTUARY-PLAN.md §3.7; owner 2026-12-01, "Door / listing for
 * /play/sanctuary": "Add a door now"). One switch, sanctuary.doorsOn, ON: the Play screen's Sanctuary chip (beside Venice and the
 * Physics Arena, the other places with their own page) and the partner picker's "meet them at the Sanctuary". 0 hides both; the page
 * stays reachable by its URL, as before. Read on the server (Play) and the client (the picker): feel() gives the shipped value to
 * both, and an owner override on the device to the client.
 */
import { feel } from '@/lib/feel-panel/feel';
// the Coast's own address from its own door module (the Coast is unlisted: every link to it goes through lib/adventure/coast/door.ts, the city's way)
import { COAST_ROUTE } from '@/lib/adventure/coast/door';
import { FROM_SANCTUARY } from '@/lib/adventure/travel/origin';
import { COAST_GATE_SPOT } from './coastGate';
// the story's address from the Play tab's own Story door (the story is linked only from its doors: hiddenRoute.test)
import { STORY_DOOR_ADVENTURE } from '@/lib/nav/doors';

/** sanctuary.doorsOn: 1 = the doors to the Sanctuary show; 0 = none (the page stays reachable by its URL). ON since 2026-12-01. */
export const SANCTUARY_DOORS_ON = 1;
export const SANCTUARY_HREF = '/play/sanctuary';

export function sanctuaryDoorOn(): boolean { return feel('sanctuary.doorsOn', SANCTUARY_DOORS_ON) >= 0.5; }

// ── lane/sanctuary-finish (2026-12-17; slice 7's last two doors, docs/SANCTUARY-PLAN.md §3.7): "a 'Visit the Sanctuary' door from the
// Adventure's end card, from the Coast (a gate sign by the Landing)". Each has its own switch beside sanctuary.doorsOn (both need it):
// 0 takes that one door away and nothing else. The door says where it came from (?from=coast | story) so the Sanctuary's corner link
// goes back there ("every door lands on the garden and back"); the city's own ?from=city is read first, as before.

/** sanctuary.coastDoorOn: 1 = the Coast's gate sign by the Landing opens the Sanctuary; 0 = no sign (as before). */
export const SANCTUARY_COAST_DOOR_ON = 1;
/** sanctuary.storyDoorOn: 1 = the Adventure's chapter end card has "Visit the Sanctuary"; 0 = no such button (as before). */
export const SANCTUARY_STORY_DOOR_ON = 1;
/** The doors' words (the plan's §3.7). */
export const SANCTUARY_DOOR_WORDS = 'Visit the Sanctuary';
export type SanctuaryDoorFrom = 'coast' | 'story';
const BACK: Readonly<Record<SanctuaryDoorFrom, { href: string; label: string }>> = {
  // lane/travel: back beside the sign (not on the dock), and the place is told you are coming back, so it keeps its own way out (travel/origin.ts)
  coast: { href: `${COAST_ROUTE}?from=${FROM_SANCTUARY}&spot=${COAST_GATE_SPOT}`, label: 'Coast' },
  story: { href: `${STORY_DOOR_ADVENTURE}?from=${FROM_SANCTUARY}`, label: 'Story' },
};

export function sanctuaryCoastDoorOn(): boolean { return sanctuaryDoorOn() && feel('sanctuary.coastDoorOn', SANCTUARY_COAST_DOOR_ON) >= 0.5; }
export function sanctuaryStoryDoorOn(): boolean { return sanctuaryDoorOn() && feel('sanctuary.storyDoorOn', SANCTUARY_STORY_DOOR_ON) >= 0.5; }

/** The Sanctuary's address from a door, saying where it came from. */
export function sanctuaryHrefFrom(from: SanctuaryDoorFrom): string { return `${SANCTUARY_HREF}?${new URLSearchParams({ from }).toString()}`; }

/** The Sanctuary's way out when one of these doors opened it (back where you came from), else null (Play, or the city's own). */
export function sanctuaryBackFor(search: string | null | undefined): { href: string; label: string } | null {
  try {
    const from = new URLSearchParams(search ?? '').get('from');
    return from === 'coast' || from === 'story' ? BACK[from] : null;
  } catch { return null; }
}
