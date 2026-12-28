'use client';
// lane/rewards-a (L8; rewards plan R31; owner 2026-12-17 "include sharing the game as a way to earn rewards"): the "Share FEL"
// button on the end card and the profile, and the end card's "Friends you brought: N" line.
//
// The tap PAYS NOTHING: it opens the share sheet (or copies the link) and that is all; no request but the one that reads
// the sharer's own code. A friend who signs up through the link, and finishes their first week, is what pays (the referral
// payouts, unchanged, and the friends ladder's looks, lib/rewards/friendsLadder.ts).
// The link carries the sharer's code only for a verified adult (lib/rewards/shareRef.ts); a teen's, an unknown age's or a
// guest's is the bare home link, and the share carries no name and no picture for anyone.
// Off: rewards.shareButton at 0 draws nothing; the line also needs rewards.friendsLadder and a code (an adult) to show.

import { useContext, useEffect, useState } from 'react';
import { SessionContext } from 'next-auth/react';
import { Share2, Check } from 'lucide-react';
import { friendsLadderOn, shareButtonOn, shareRefOn } from '@/lib/rewards/switches';
import { homeShareLink, onShareRef, primeShareRef, type ShareRefStats } from '@/lib/rewards/shareRef';

export const SHARE_FEL_TITLE = 'FEL';
export const SHARE_FEL_TEXT = 'Train and play with me on FEL.';

export function friendsBroughtLine(s: ShareRefStats | null): string | null {
  return s?.code ? `Friends you brought: ${s.conversions}` : null;
}

type ShareNav = { share?: (d: ShareData) => Promise<void>; clipboard?: { writeText: (t: string) => Promise<void> } };

/** The tap: the share sheet, or the link copied. It calls nothing else: no pay, no count, no request. */
export async function shareFel(origin: string, code: string | null, nav: ShareNav): Promise<'shared' | 'copied' | 'closed'> {
  const url = homeShareLink(origin, code);
  try {
    if (typeof nav.share === 'function') { await nav.share({ title: SHARE_FEL_TITLE, text: SHARE_FEL_TEXT, url }); return 'shared'; }
    await nav.clipboard?.writeText(url);
    return 'copied';
  } catch {
    return 'closed';   // closed the sheet: nothing to do
  }
}

export function ShareFelCard({ where }: { where: 'end' | 'profile' }) {
  const status = useContext(SessionContext)?.status;
  const [stats, setStats] = useState<ShareRefStats | null>(null);
  const [copied, setCopied] = useState(false);
  const on = shareButtonOn();
  // the code is read once a page here, so a share sheet later on this page (the challenge link) can carry it inside the tap
  useEffect(() => {
    if (!(on || shareRefOn()) || status !== 'authenticated') return;
    const off = onShareRef(setStats);
    void primeShareRef().then((s) => setStats(s));
    return off;
  }, [on, status]);
  if (!on || status !== 'authenticated') return null;
  const line = friendsLadderOn() ? friendsBroughtLine(stats) : null;
  const share = async () => {
    if ((await shareFel(window.location.origin, stats?.code ?? null, navigator)) === 'copied') setCopied(true);
  };
  return (
    <div className={where === 'end' ? 'mt-3' : 'mt-6'} data-testid={`share-fel-${where}`}>
      <button type="button" onClick={() => { void share(); }} data-testid="share-fel-button"
        className="flex w-full items-center justify-center gap-2 rounded-md border border-fel-wire-25 bg-fel-wash-5 py-2.5 text-sm font-bold text-fel-white-90 hover:border-white/50">
        {copied ? <Check className="h-4 w-4" aria-hidden /> : <Share2 className="h-4 w-4" aria-hidden />} {copied ? 'Link copied' : 'Share FEL'}
      </button>
      {line && <p className="mt-1.5 text-center text-[12px] text-fel-white-60" data-testid="friends-brought">{line}</p>}
    </div>
  );
}
