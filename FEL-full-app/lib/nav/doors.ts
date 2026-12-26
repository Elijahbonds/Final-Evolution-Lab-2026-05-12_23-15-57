// doors — the secondary rooms of each tab.
//
// Cutting the old five-tab bar removed the only link to nine routes. /camp, /education, /live and /workout were
// its secondary row; /cards and /market were chips in the header. All of them still work; nothing pointed at them
// any more, which is the exact failure the tabs were built to end -- a product reachable only by typing its URL.
//
// A door is not a headline. The tab's own cards carry the things you do every day; these are the rooms behind
// them, listed small, in one row, in the tab they belong to. lib/nav/reachability.test.ts walks the app directory
// and fails if a route exists with nothing pointing at it, so the next thing that gets built cannot go quiet.

import { openOrPinned } from './rooms';

export interface Door { href: string; label: string; tab: 'play' | 'train' | 'profile' }

/**
 * lane/story (2026-11-21; owner 2026-10-20 "Adventure REPLACES Story", owner 2026-11-21 "Make sure the story ... is finished"):
 * the Play tab's Story door opens the Adventure's story. NEXT_PUBLIC_STORY_DOOR=nexus puts the door back on The Nexus Initiative
 * (/story), which stays served and is still reached from its own games' end screens. Read at build time (a public variable).
 */
export const STORY_DOOR_ADVENTURE = '/play/adventure';
export const STORY_DOOR_NEXUS = '/story';
export function storyDoorHref(env: Record<string, string | undefined> = { NEXT_PUBLIC_STORY_DOOR: process.env.NEXT_PUBLIC_STORY_DOOR }): string {
  return env.NEXT_PUBLIC_STORY_DOOR === 'nexus' ? STORY_DOOR_NEXUS : STORY_DOOR_ADVENTURE;
}

export const DOORS: Door[] = [
  // PLAY — the rooms around the games rather than the games themselves.
  { href: '/venues', label: 'Venues', tab: 'play' },
  { href: '/arena', label: 'Arena', tab: 'play' },
  { href: '/ladder', label: 'Ladder', tab: 'play' },
  { href: storyDoorHref(), label: 'Story', tab: 'play' },
  { href: '/host', label: 'Big screen', tab: 'play' },
  { href: '/join', label: 'Join a game', tab: 'play' },   // MULTIPLAYER (2026-10-06): type the code on a friend's TV
  { href: '/party', label: 'Party chat', tab: 'play' },   // PARTY-CHAT (2026-10-13): the PSN-style party — chat, voice, play together
  { href: '/modes', label: 'All modes', tab: 'play' },

  // TRAIN — the coaching business, the credentials, the classes, the gym.
  // OWNER (2026-10-27): /workout and /live ("Program guide") are off the menus; the routes still work by link
  // (lib/nav/reachability.test.ts NOT_NAVIGABLE says so).
  { href: '/camp', label: 'Camp', tab: 'train' },
  { href: '/learn', label: 'Learn', tab: 'train' },   // PLAT-P04 (2026-10-27): one Learn door for Education + Learn feed
  { href: '/coach', label: 'Coaching', tab: 'train' },
  { href: '/groups', label: 'Groups', tab: 'train' },   // GROUP-BOOKING (2026-11-02): in-person groups and 1:1 sessions

  // PROFILE — what you own, what you have done, what you make.
  { href: '/press', label: 'Books', tab: 'profile' },
  { href: '/account/bookings', label: 'Bookings', tab: 'profile' },   // OWNER-FOLLOWUPS (2026-10-13): paid reviews and calls, after the thanks page
  { href: '/team', label: 'Team', tab: 'profile' },
  { href: '/cards', label: 'Card collection', tab: 'profile' },
  { href: '/account', label: 'Account', tab: 'profile' },
  { href: '/market', label: 'Marketplace', tab: 'profile' },
  { href: '/create', label: 'Create', tab: 'profile' },
  { href: '/guidance', label: 'Pathways', tab: 'profile' },
  // OWNER (2026-10-27): the hoops weekly challenge hub is "Weekly challenges" in the menus, so it is never confused with
  // Signature programs (/train/programs). The route keeps its address.
  { href: '/signature', label: 'Weekly challenges', tab: 'profile' },
  { href: '/support', label: 'Support', tab: 'profile' },
];

/**
 * The doors a tab SHOWS. QUALITY-PLAN Q12 (owner, 2026-12-26): a room that is not open is off the menus and still opens by
 * its address (lib/nav/rooms.ts is the one list; reopening a room is one line there). DOORS itself keeps every room, so
 * the orphan test still finds a pointer to each page and a reopened room comes back in the place it had.
 */
export function doorsFor(tab: Door['tab']): Door[] {
  // two doors are still pinned by older tests (rooms.ts `doorPinnedBy`); they leave the row when those tests are updated
  return openOrPinned(DOORS.filter((d) => d.tab === tab));
}

/** Every door of a tab, the closed rooms included (the list a reopened room returns to). */
export function allDoorsFor(tab: Door['tab']): Door[] {
  return DOORS.filter((d) => d.tab === tab);
}
