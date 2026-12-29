'use client';
// lane/rewards-b (owner 2026-12-17 rw3): the closet's Lab Credits shelf — a few looks bought with Lab Credits, which are earned in play
// and never bought. No coin price, no money price, no pack, no checkout. Off: rewards.lcCloset at 0 draws nothing and asks nothing.
import { useEffect, useState } from 'react';
import { Check, FlaskConical, Loader2 } from 'lucide-react';
import { lcClosetOn } from '@/lib/rewards/switches';
import { closetWearEarnedOn } from '@/lib/outfits/switches';

/** What the shelf says once a look is yours. With closet.wearEarned on the look is listed in its slot on the Wearables tab, so the
 *  sentence says where; off, the old sentence (it pointed at gear that did not list the look). */
export const lcBoughtNote = (wearable: boolean): string => (wearable
  ? 'Yours. Reload the closet, then open the Wearables tab: it is in its slot with your items, marked Earned.'
  : 'Yours. Open your gear above to wear it (reload the closet if it is not there yet).');

interface Shelf { shelf: { itemId: string; slot: string; name: string; accent: string; lc: number }[]; owned: string[]; lc: number }

export function LcClosetShelf() {
  const on = lcClosetOn();
  const [data, setData] = useState<Shelf | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!on) return;
    fetch('/api/v1/closet/lc', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.shelf) setData(j as Shelf); }).catch(() => {});
  }, [on]);
  if (!on || !data || !data.shelf.length) return null;
  const buy = async (itemId: string) => {
    setBusy(itemId); setNote(null);
    try {
      const r = await fetch('/api/v1/closet/lc', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ itemId }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { setData({ ...data, owned: [...data.owned, itemId], lc: Number(j.lc ?? data.lc) }); setNote(lcBoughtNote(closetWearEarnedOn())); }
      else if (j?.error === 'insufficient_funds') setNote('Not enough Lab Credits yet. Wins, the streak and the daily drill all pay them.');
      else if (j?.error === 'owned') setData({ ...data, owned: [...data.owned, itemId] });
    } finally { setBusy(null); }
  };
  return (
    <section className="mx-auto max-w-3xl px-4 pb-8 pt-4 text-white" data-testid="lc-closet-shelf">
      <h2 className="flex items-center gap-2 text-sm font-bold"><FlaskConical className="h-4 w-4 text-fel-cyan" aria-hidden />Lab Credits shelf</h2>
      <p className="mt-1 text-[12px] text-fel-white-60">Looks you earn with Lab Credits from play. Never sold for coins or money. You have {data.lc.toLocaleString('en-US')} Lab Credits.</p>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {data.shelf.map((i) => {
          const owned = data.owned.includes(i.itemId);
          return (
            <li key={i.itemId} className="rounded-xl border border-fel-wire-10 bg-white/[0.03] p-2.5" data-item={i.itemId}>
              <span className="block h-1.5 w-8 rounded-full" style={{ background: i.accent }} aria-hidden />
              <p className="mt-2 text-[13px] font-semibold text-fel-white-90">{i.name}</p>
              <button type="button" disabled={owned || busy !== null} onClick={() => { void buy(i.itemId); }}
                className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md border border-fel-wire-20 text-[12px] font-bold disabled:opacity-60">
                {owned ? <><Check className="h-3.5 w-3.5" aria-hidden /> Owned</> : busy === i.itemId ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <>{i.lc} Lab Credits</>}
              </button>
            </li>
          );
        })}
      </ul>
      {note && <p className="mt-2 text-[12px] text-fel-white-70" role="status">{note}</p>}
    </section>
  );
}
