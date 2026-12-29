/**
 * lib/coach-store/call/destination.ts — where a booked call opens (owner, 2026-12-26: "Skeleton and rep count by
 * default, video if both agree").
 *
 * A booked 1-on-1 had its own room (components/coach-store/call/room.tsx): voice, and video by agreement, but no stick
 * figure and no rep count. The coach's live session (/coach/live/b_<bookingId>) has both, and its door already accepts
 * a paid booking (lib/coach/live/gate.ts). So when live sessions are switched on, a booked call opens there.
 *
 *   live sessions on, and the booking id fits a live room  → 'live'  (the session page shows the way in, and keeps the
 *                                                             "trouble connecting" choices a paid booking has)
 *   otherwise                                              → 'call'  (the booked call room, exactly as before)
 *
 * No new switch: the coach store's (the session page is a 404 without it) and NEXT_PUBLIC_COACH_LIVE_ENABLED. Both off.
 *
 * Pure.
 */
import { parseRoomId, roomIdOf } from '@/lib/coach/live/gate';

export type BookedCallDestination = { kind: 'live'; href: string } | { kind: 'call' };

export function bookedCallDestination(bookingId: unknown, liveOn: boolean): BookedCallDestination {
  if (liveOn !== true || typeof bookingId !== 'string') return { kind: 'call' };
  const room = parseRoomId(`b_${bookingId}`);
  if (!room || room.kind !== 'booking') return { kind: 'call' };
  return { kind: 'live', href: `/coach/live/${roomIdOf(room)}` };
}

/** The words on the session page when it points to the live session. New on-screen words: the owner approves. */
export const BOOKED_LIVE_WORDS = {
  notRecorded: 'Not recorded',
  lead: 'Your session opens in the live room. Your coach sees a stick figure of your movement and your rep count, and you can talk. Video is off unless you both turn it on during the session.',
  open: 'Open live session',
  trouble: 'Trouble connecting?',
} as const;
