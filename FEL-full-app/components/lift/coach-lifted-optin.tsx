'use client';
// lane/rewards-b (rw6, rewards plan R19): a coach's opt-in to show their Lifted count (verified-adult clients' training weeks, a count
// only) on their public card. Drawn only while rewards.liftPublicCoach is on — it ships 0, because this is a new use of client data
// and the sentence that explains it is the owner's: the [OWNER COPY] slot below stays until the owner writes it.
import { useState } from 'react';

/** [OWNER COPY] The privacy sentence for the coach's public Lifted count. Left empty for the owner: the switch stays 0 until it is set. */
export const COACH_LIFTED_PRIVACY_COPY = '[OWNER COPY]';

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
    <div className="mt-3 border-t border-white/10 pt-3" data-testid="coach-lifted-optin">
      <p className="text-[12px] text-white/60">{COACH_LIFTED_PRIVACY_COPY}</p>
      <button type="button" disabled={busy} onClick={() => { void flip(); }}
        className="mt-2 min-h-11 rounded-md border border-white/25 px-3 text-[13px] font-bold text-white/90 disabled:opacity-50">
        {on ? 'Hide my Lifted count from my public card' : 'Show my Lifted count on my public card'}
      </button>
    </div>
  );
}
