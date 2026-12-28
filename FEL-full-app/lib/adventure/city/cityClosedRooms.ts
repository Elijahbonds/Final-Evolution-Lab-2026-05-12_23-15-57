/**
 * LANTERNSIDE: doors to rooms that are not open (owner, decision card 2026-12-26: "Show 'Opens soon'").
 *
 * The closed rooms came off every menu (lib/nav/rooms.ts), but inside the city a door, a stand or a screen still offered Books, the
 * ladder, Squads, Kitchens and the rest. The owner's answer: the door stays in the world, its prompt says "Opens soon", and it does
 * not take you anywhere.
 *
 * ONE RULE, READ FROM THE ONE LIST: a button whose page is in a closed room (`roomOpen` false) is not drawn as a button. Its name
 * is drawn as a line with the owner's phrase instead. Reopening a room in lib/nav/rooms.ts reopens every door to it; nothing here
 * names a room. The places, their cards and their buttons' data (cityServiceLinks, citySportsLinks, cityArtsLinks, cityErrands,
 * cityStormside) are untouched, so the "Back to the city" chip and the return mark still know every page.
 */
import { roomOpen } from '@/lib/nav/rooms';

/** The owner's phrase, the one the closed rooms' own pages already use (components/shop/shop-copy.ts `opensSoon`). */
export const CITY_DOOR_SOON = 'Opens soon';

/** Is this button's page open? A page in no listed room is open; the query and hash are not part of the room. */
export const cityPageOpen = (href: string | null | undefined): boolean => !!href && roomOpen(href);

/** A card's buttons, split: the ones that open a page today, and the ones whose room is closed (drawn as "Opens soon" lines). */
export function cityOpensSplit<O extends { href: string }>(opens: readonly O[]): { open: O[]; soon: O[] } {
  const open: O[] = [], soon: O[] = [];
  for (const o of opens) (cityPageOpen(o.href) ? open : soon).push(o);
  return { open, soon };
}

/** What a closed door's line says: the button's own words, then the phrase. No link, no button. */
export const citySoonLine = (label: string): string => `${label}: ${CITY_DOOR_SOON}`;
