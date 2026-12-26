'use client';

// CoachReferralCard — PASSION-4: the adult's referral link and counts (lib/marketing/coachReferral.ts). Mount does nothing but
// show what the server gave it: no request, no storage. The one request is the button: a POST to /api/coach/referral (no body)
// that makes the caller's own code. Copying uses the clipboard only. No pixel, no third-party host, no cookie, no storage.
import { useEffect, useState } from 'react';
import { isValidReferralCode } from '@/lib/marketing/referral-core';
import { COACH_REFERRALS_API, REFERRAL_COPY as C, referralPath, type CoachReferralView } from '@/lib/marketing/coachReferralCore';
import { Title } from '@/components/ui/fel/title';

const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);

/** Only a well-formed answer is shown: a code that is not a code, or a path that is not ours, becomes "no link". */
export function readView(raw: unknown): CoachReferralView | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const code = typeof o.code === 'string' && isValidReferralCode(o.code) ? o.code : null;
  return { code, path: referralPath(code), clicks: num(o.clicks), signups: num(o.signups), pending: num(o.pending), windowDays: num(o.windowDays) };
}

export function CoachReferralCard({ initial }: { initial: CoachReferralView }) {
  const [view, setView] = useState<CoachReferralView>(initial);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [origin, setOrigin] = useState('');
  useEffect(() => { setOrigin(window.location.origin); }, []);

  const create = async () => {
    setBusy(true); setFailed(false);
    try {
      const r = await fetch(COACH_REFERRALS_API, { method: 'POST', credentials: 'same-origin' });
      const v = r.ok ? readView(await r.json()) : null;
      if (v?.code) setView(v); else setFailed(true);
    } catch { setFailed(true); }
    setBusy(false);
  };
  const link = view.path ? `${origin}${view.path}` : null;
  const copy = async () => {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); }
  };

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 text-white">
      <Title>{C.heading}</Title>
      <p className="mt-2 text-[13.5px] leading-snug text-fel-white-70">{C.intro}</p>
      <p className="mt-1 text-[13.5px] leading-snug text-fel-white-70" data-referral-tracking-only>{C.tracking}</p>
      <p className="mt-1 text-[13.5px] leading-snug text-fel-white-70" data-invite-adults>{C.inviteAdults}</p>
      <section className="mt-5 rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-5">
        {view.code ? (
          <>
            <p className="break-all rounded-xl border border-fel-wire-10 bg-fel-backdrop-40 px-4 py-3 font-mono text-sm text-fel-white-80" data-referral-link>{link}</p>
            <button type="button" onClick={copy} className="mt-3 min-h-11 rounded-xl bg-fel-cyan px-5 text-sm font-bold text-black" data-referral-copy>{copied ? C.copied : C.copy}</button>
          </>
        ) : (
          <>
            <p className="text-[13px] text-fel-white-60">{C.noLink}</p>
            <button type="button" onClick={create} disabled={busy} className="mt-3 min-h-11 rounded-xl bg-fel-cyan px-5 text-sm font-bold text-black disabled:opacity-60" data-referral-create>{C.create}</button>
            {failed && <p className="mt-2 text-[12.5px] text-fel-white-60" role="status">{C.unavailable}</p>}
          </>
        )}
      </section>
      <dl className="mt-5 grid grid-cols-3 gap-3 text-center" data-referral-counts>
        <div className="rounded-xl border border-fel-wire-10 p-3"><dd className="text-2xl font-black">{view.clicks}</dd><dt className="text-[12px] text-fel-white-60">{C.visits}</dt></div>
        <div className="rounded-xl border border-fel-wire-10 p-3"><dd className="text-2xl font-black">{view.pending}</dd><dt className="text-[12px] text-fel-white-60">{C.waiting}</dt></div>
        <div className="rounded-xl border border-fel-wire-10 p-3"><dd className="text-2xl font-black">{view.signups}</dd><dt className="text-[12px] text-fel-white-60">{C.signedUp}</dt></div>
      </dl>
      <p className="mt-4 text-[12px] leading-snug text-fel-white-50">{C.window} {C.adultsOnlyRule}</p>
    </div>
  );
}
