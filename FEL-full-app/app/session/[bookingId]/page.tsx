import { notFound } from 'next/navigation';
import { BookedLive } from '@/components/coach-store/call/booked-live';
import { CallRoom } from '@/components/coach-store/call/room';
import { coachLiveEnabled } from '@/lib/coach/live/flag';
import { bookedCallDestination } from '@/lib/coach-store/call/destination';
import { isCoachStoreEnabled } from '@/lib/flags';

export const dynamic = 'force-dynamic';

/**
 * A booked 1-on-1. With live sessions on it points to the coach's live session for this booking (stick figure and rep
 * count by default; owner, 2026-12-26). Otherwise it is the booked call room, as before.
 */
export default function SessionPage({ params }: { params: { bookingId: string } }) {
  if (!isCoachStoreEnabled()) notFound();
  const dest = bookedCallDestination(params.bookingId, coachLiveEnabled());
  if (dest.kind === 'call') return <CallRoom bookingId={params.bookingId} />;
  return <BookedLive bookingId={params.bookingId} href={dest.href} />;
}
