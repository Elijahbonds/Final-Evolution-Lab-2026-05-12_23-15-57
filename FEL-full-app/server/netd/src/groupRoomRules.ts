// groupRoomRules.ts — (2026-12-29) the group-session room: a party of EIGHT, separate from the normal party of six. Ships OFF.
//
// Owner: a training group is a coach and up to seven athletes on one board (docs/GROUP-SESSIONS-PLAN.md: "eight places"), and a
// normal party stays at six. So the eight is NOT a bigger PARTY_MAX: it is its own room, made only when the creator asks for it by
// name (`p_hello {create: true, room: 'group'}`) AND this netd was started with NETD_GROUP_ROOM_ON=1. With the variable unset (the
// default, and every netd deployed today) the hello's `room` key is ignored and the party is exactly the one it was: six, or
// whatever NETD_PARTY_MAX / 5-on-5 already say. Nothing a player can reach asks for it: the app's side is behind
// NEXT_PUBLIC_GROUP_ROOM_ON (lib/group-sessions/room8.ts), also off.
//
// Everything else about the room is the party's own and unchanged: the code, the door, the host, and the teen rules (a party with a
// teen in it is invite-only at any size; a teen has presets and emotes only, no voice, no typed words, never video).
// Not done, and the owner's before it is switched on: the redeploy (security review first), and voice in a room of eight (a mesh
// of 28 connections, not tested).
// Pure: no I/O, no clock.

/** A coach and seven athletes. NEW number (2026-12-29), from the plan's eight places. */
export const GROUP_ROOM_SEATS = 8;
/** What the creator's hello names to ask for it. */
export const GROUP_ROOM_KIND = 'group';
/** What a netd started with NETD_GROUP_ROOM_ON=1 adds to its features (party welcome, healthz). */
export const GROUP_ROOM_FEATURE = 'group8';

/** The owner's switch as netd reads it: exactly "1". Unset, "0" or anything else is off. */
export const groupRoomOn = (raw: string | undefined): boolean => raw === '1';

/** Did this hello ask for the group-session room? */
export const asksGroupRoom = (room: unknown): boolean => room === GROUP_ROOM_KIND;

/**
 * The cap a new party gets. Off, or not asked for: `otherwise` untouched (partyRules partyMaxFor's answer), so nothing changes.
 * On and asked for: eight, whatever the normal party size is, so a group room is eight even on a netd whose parties hold six or ten.
 */
export function groupRoomMaxFor(room: unknown, on: boolean, otherwise: number): number {
  return on && asksGroupRoom(room) ? GROUP_ROOM_SEATS : otherwise;
}

/** The features list with the group room's mark added when it is on. Off: the same array back. */
export function withGroupRoomFeature(features: string[], on: boolean): string[] {
  return on ? [...features, GROUP_ROOM_FEATURE] : features;
}
