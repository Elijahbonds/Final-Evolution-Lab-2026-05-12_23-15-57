'use client';
// lane/rewards-b (rw6, rewards plan R19): a coach's opt-in to show their Lifted count (verified-adult clients' training weeks, a count
// only) on their public card. Drawn only while rewards.liftPublicCoach is on (ships 1 since the owner approved the sentence below,
// 2026-12-22). Off for every coach until they turn it on themselves.
import { useState } from 'react';

/** The privacy sentence for the coach's public Lifted count, approved word for word by the owner (2026-12-22). Change it only with the
 *  owner; lib/lift/lift.test.ts pins it. What it promises is what lib/lift/lift.ts publicCoachLifts does. */
export const COACH_LIFTED_PRIVACY_COPY = 'Your public card will show one number: the training weeks your adult clients have finished. It never shows names or who they are, clients under 18 are never counted, and you can turn it off any time.';

export function CoachLiftedOptIn({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const flip = async () => {
    setBusy(true);
    try {
      const r = await fetch('/api/lift', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ publicCoach: !on }) });
      const j = r.ok ? await r.json() : null;
      if (j?.publicCoach) setOn(Boolean(j.publicCoach.on));
    } finally { setBusy(false); }
  };
  return (
    <div className="mt-3 border-t border-fel-wire-10 pt-3" data-testid="coach-lifted-optin">
      <p className="text-[12px] text-fel-white-60">{COACH_LIFTED_PRIVACY_COPY}</p>
      <button type="button" disabled={busy} onClick={() => { void flip(); }}
        className="mt-2 min-h-11 rounded-md border border-fel-wire-25 px-3 text-[13px] font-bold text-fel-white-90 disabled:opacity-50">
        {on ? 'Hide my Lifted count from my public card' : 'Show my Lifted count on my public card'}
      </button>
    </div>
  );
}
