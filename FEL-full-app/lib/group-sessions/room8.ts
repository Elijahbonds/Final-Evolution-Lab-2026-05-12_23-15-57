// lib/group-sessions/room8.ts — (2026-12-29) the app's side of the group-session room of eight. Ships OFF.
//
// A training group is a coach and up to seven athletes; a normal party stays at six. The room of eight is its own kind of party on
// netd (server/netd/src/groupRoomRules.ts), made only when netd is started with NETD_GROUP_ROOM_ON=1 AND the creator asks for it.
// This file is the asking, behind the app's own switch NEXT_PUBLIC_GROUP_ROOM_ON (default "0"; exactly "1" is on). Read as a
// literal so Next inlines it. Off: `openGroupRoom` makes a normal party, exactly `client.create`, and nothing calls it today.
//
// The switch does not decide what you got: the server does. After the party is live, `isGroupRoom(state)` is true only when the
// server said this party holds eight; on an old netd, or one with its switch off, it is a normal party and the caller must say so.
import { GROUP_ROOM_SEATS, GROUP_ROOM_FEATURE } from '@/server/netd/src/groupRoomRules';
import { partyCap, type PartyState } from '@/lib/party/social/state';

export { GROUP_ROOM_SEATS, GROUP_ROOM_FEATURE };

/** The app's switch. Unset, "0" or anything but "1" is off. */
export function groupRoomEnabled(raw: string | undefined = process.env.NEXT_PUBLIC_GROUP_ROOM_ON): boolean {
  return raw === '1';
}

/** The two ways a party is made; lib/party/social/client.ts PartyClient has both. */
export interface GroupRoomOpener { create(name: string): void; createGroupRoom(name: string): void }

/** Open the session's room: the room of eight when the switch is on, a normal party when it is off. */
export function openGroupRoom(client: GroupRoomOpener, name: string, on: boolean = groupRoomEnabled()): void {
  if (on) client.createGroupRoom(name); else client.create(name);
}

/** Did the server give this party the eight seats? */
export const isGroupRoom = (s: Pick<PartyState, 'max'>): boolean => partyCap(s) === GROUP_ROOM_SEATS;

/** Does this server know the room at all (its welcome's features)? */
export const serverHasGroupRoom = (features: readonly string[]): boolean => features.includes(GROUP_ROOM_FEATURE);
