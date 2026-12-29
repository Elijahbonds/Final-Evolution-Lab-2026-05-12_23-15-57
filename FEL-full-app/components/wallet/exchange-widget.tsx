'use client';

/**
 * Coin → Shard exchange. Shards can also be bought as shard packs (Elijah, Dec 16 2026, 10:27 AM PT), behind
 * VIRTUAL_PURCHASES_ENABLED + PURCHASES_ALLOWLIST; this converts the
 * real-money coin balance into shards at a server-owned rate, giving a
 * purchase-driven path to the shard-gated premium surfaces (workouts,
 * sessions). Client sends only the shard amount; price is owned by the server.
 * HOTFIX (2026-09-24): class passes left this list (and the copy below) when they
 * went NOT_ON_SALE in lib/wallet/catalog.ts: nothing can be watched on /live yet.
 * Scans left it too: the movement scan is free (app/api/v1/workout/scan), and the
 * paid scan SKU is deleted from the catalog.
 * MIRROR-COACH P1 (2026-09-25): so did the workout plans ("Shards unlock personalized
 * plans"), when /workout's plans went NOT_ON_SALE (owner decision #3).
 */

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Coins, Gem, ArrowRight, Loader2, ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { newIdempotencyKey, syncWalletBalances } from '@/lib/wallet/client';
import { CURRENCY_LINE } from '@/lib/wallet/currencyCopy'; // LANG-PASS B10: was "Shards unlock group workouts and 1-on-1 sessions."

const PRESETS = [5, 10, 25, 50, 100];

export function ExchangeWidget() {
  const [rate, setRate] = useState(20);
  const [bal, setBal] = useState<{ coins: number; shards: number } | null>(null);
  const [shards, setShards] = useState(10);
  const [busy, setBusy] = useState(false);

  const loadBal = async () => {
    try {
      const [r, w] = await Promise.all([fetch('/api/v1/wallet/exchange'), fetch('/api/v1/wallet')]);
      const rj = await r.json(); const wj = await w.json();
      if (r.ok && rj?.coins_per_shard) setRate(rj.coins_per_shard);
      if (w.ok) setBal({ coins: wj.coins, shards: wj.shards });
    } catch { /* ignore */ }
  };
  useEffect(() => { loadBal(); }, []);

  const coinCost = shards * rate;
  const affordable = bal ? bal.coins >= coinCost : true;

  const doExchange = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/v1/wallet/exchange', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotency_key: newIdempotencyKey(), shard_amount: shards }),
      });
      const j = await res.json();
      if (res.status === 409) { toast.error('Not enough coins. Top up in the Coin Store.'); await loadBal(); return; }
      if (!res.ok) throw new Error(j?.error || 'exchange failed');
      if (j?.balances) { setBal(j.balances); syncWalletBalances(j.balances); }
      toast.success(`Exchanged ${coinCost} coins for ${shards} shards!`);
    } catch (e: any) { toast.error(e?.message || 'Exchange failed'); }
    finally { setBusy(false); }
  };

  return (
    <div className="mx-auto mt-4 max-w-3xl px-4">
      <div className="rounded-2xl border border-fel-violet/30 bg-gradient-to-br from-fel-violet/10 to-transparent p-5">
        <div className="mb-1 flex items-center gap-2">
          <Gem className="h-5 w-5 text-[#C79BFF]" />
          <h2 className="fel-heading text-[20px] font-bold text-white">Get Shards</h2>
        </div>
        <p className="mb-4 text-base text-fel-white-50">{CURRENCY_LINE.shards} Convert coins to shards at {rate} coins = 1 shard.</p>

        {bal && (
          <div className="mb-4 flex items-center gap-4 text-sm">
            <span className="flex items-center gap-1 text-fel-gold"><Coins className="h-4 w-4" /> {bal.coins.toLocaleString()}</span>
            <span className="flex items-center gap-1 text-[#C79BFF]"><Gem className="h-4 w-4" /> {bal.shards.toLocaleString()}</span>
          </div>
        )}

        <div className="mb-3 flex flex-wrap gap-2">
          {PRESETS.map((n) => (
            <button key={n} type="button" aria-label={`${n} shards`} aria-pressed={shards === n} onClick={() => setShards(n)} className="min-h-11 min-w-11 rounded-full px-3 py-1.5 text-xs font-bold transition" style={{ backgroundColor: shards === n ? '#9333EA' : 'rgba(255,255,255,0.06)', color: shards === n ? '#fff' : 'rgba(255,255,255,0.7)' }}>{n} ◆</button>
          ))}
          <input
            type="number" min={5} max={1000} value={shards}
            onChange={(e) => setShards(Math.max(5, Math.min(1000, Math.floor(Number(e.target.value) || 0))))}
            aria-label="Shards"
            className="min-h-11 w-20 rounded-lg border border-fel-wire-15 bg-fel-backdrop-40 px-2 py-1.5 text-xs text-white"
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 rounded-xl bg-fel-backdrop-30 px-4 py-3 text-sm font-bold text-white">
            <Coins className="h-4 w-4 text-fel-gold" /> {coinCost.toLocaleString()}
            <ArrowRight className="h-4 w-4 text-fel-white-50" />
            <Gem className="h-4 w-4 text-[#C79BFF]" /> {shards.toLocaleString()}
          </div>
          <button onClick={doExchange} disabled={busy || !affordable} data-exchange className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-fel-violet py-3 text-sm font-bold text-white transition hover:bg-[#9333EA] disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gem className="h-4 w-4" />} {affordable ? 'Exchange' : 'Not enough coins'}
          </button>
        </div>

        {!affordable && (
          <Link href="/store" className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-fel-gold hover:underline">
            <ShoppingCart className="h-3.5 w-3.5" /> Buy more coins
          </Link>
        )}
      </div>
    </div>
  );
}
