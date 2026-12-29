import { notFound } from 'next/navigation';
import { BookedLive } from '@/components/coach-store/call/booked-live';
import { CallRoom } from '@/components/coach-store/call/room';
import { CallRoomLink } from '@/components/coach-store/call/room-link';
import { coachLiveEnabled } from '@/lib/coach/live/flag';
import { bookedCallDestination } from '@/lib/coach-store/call/destination';
import { callOnLinkEnabled } from '@/lib/coach-store/call/linkFlag';
import { isCoachStoreEnabled } from '@/lib/flags';

export const dynamic = 'force-dynamic';

/**
 * A booked 1-on-1. With live sessions on it points to the coach's live session for this booking (stick figure and rep
 * count by default; owner, 2026-12-26). Otherwise it is the booked call room, as before.
 * (With the call-on-link switch on, which it is not, that room runs on the live link: components/coach-store/call/room-link.tsx.)
 */
export default function SessionPage({ params }: { params: { bookingId: string } }) {
  if (!isCoachStoreEnabled()) notFound();
  const dest = bookedCallDestination(params.bookingId, coachLiveEnabled());
  // 2026-12-29: the same call on the live link, behind lib/coach-store/call/linkFlag.ts. Off: the room as it was.
  if (dest.kind === 'call') return callOnLinkEnabled() ? <CallRoomLink bookingId={params.bookingId} /> : <CallRoom bookingId={params.bookingId} />;
  return <BookedLive bookingId={params.bookingId} href={dest.href} />;
}
