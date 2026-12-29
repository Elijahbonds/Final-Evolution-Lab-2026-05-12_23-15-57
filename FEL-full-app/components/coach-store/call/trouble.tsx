'use client';

import { useState } from 'react';

/**
 * What a paid booking can do when the connection will not hold: reschedule free, or switch to a video review. The same
 * two choices, endpoint and words the booked call room shows after a failed connection (./room.tsx), here for the
 * session page that points to the live session, which has no such buttons of its own.
 */
export function CallTrouble({ bookingId }: { bookingId: string }) {
  const [message, setMessage] = useState('');
  const fail = async (toReview: boolean) => {
    await fetch(`/api/coach-store/bookings/${bookingId}/connection-failed`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ toReview }),
    });
    setMessage(toReview ? 'Switched to video review. You will not be charged again.' : 'Reschedule is free and does not use your one change.');
  };
  return (
    <div data-call-trouble>
      <div className="mt-2 space-x-2">
        <button type="button" className="rounded-xl border px-3 py-2" onClick={() => { void fail(false); }}>Reschedule</button>
        <button type="button" className="rounded-xl border px-3 py-2" onClick={() => { void fail(true); }}>Switch to video review</button>
      </div>
      {message ? <p className="mt-3 text-sm text-fel-white-70" role="status">{message}</p> : null}
    </div>
  );
}
