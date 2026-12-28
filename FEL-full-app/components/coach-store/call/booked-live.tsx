import Link from 'next/link';
import { BOOKED_LIVE_WORDS } from '@/lib/coach-store/call/destination';
import { CallTrouble } from './trouble';

/**
 * The session page when live sessions are on: the way in to the live session for this booking (stick figure, rep count,
 * voice; video only by agreement), and the trouble choices a paid booking keeps. Opens no camera or microphone itself.
 */
export function BookedLive({ bookingId, href }: { bookingId: string; href: string }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-6 text-white" data-booked-live>
      <p className="text-sm">{BOOKED_LIVE_WORDS.notRecorded}</p>
      <p className="mt-3 text-sm text-fel-white-70">{BOOKED_LIVE_WORDS.lead}</p>
      <Link href={href} className="mt-4 inline-block rounded-xl bg-cyan-300 px-4 py-2 font-bold text-black" data-booked-live-open>
        {BOOKED_LIVE_WORDS.open}
      </Link>
      <p className="mt-8 text-sm font-semibold">{BOOKED_LIVE_WORDS.trouble}</p>
      <CallTrouble bookingId={bookingId} />
    </main>
  );
}
