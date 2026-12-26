'use client';

/**
 * components/wallet/shard-store.tsx — the ONE real-money storefront (M25).
 *
 * Buys SHARD packs via Stripe Checkout (hosted page). No card fields ever live
 * in-app. The shard amount is server-owned; this UI only sends a pack_id. On
 * return, ?paid=1&session_id=… checks with Stripe (POST /api/stripe/verify-session,
 * SEC-F4 NO-WEBHOOK) so the pack is minted even with no webhook configured, then
 * shows the toast and refreshes the wallet balance; ?canceled=1 shows an info toast.
 */

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Gem, Sparkles, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { SHARD_PACKS, shardPackTotal, usd, type ShardPack } from '@/lib/shard-packs';
import { shardSaleCopy } from '@/lib/wallet/purchases';
import { usePurchasesEnabled } from '@/lib/wallet/use-purchases-enabled';
import { postVerifyCheckoutSession } from '@/components/stripe/verify-checkout-session';
import { Title } from '@/components/ui/fel/title';

/** `initialPurchasesEnabled`: the server's answer (app/shop/shards/page.tsx), as /store does (coin-store.tsx). */
export function ShardStore({ initialPurchasesEnabled = null }: { initialPurchasesEnabled?: boolean | null } = {}) {
  const params = useSearchParams();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  // ARENA-10PHASE P10: no STRIPE key means no checkout, and the buttons say so up front instead of a live "Buy" that toasts
  // a placeholder after the click. FEATURES-UX-SHOP: the flag AND the copy come from lib/wallet/purchases.ts — the same words
  // the coin store, the wallet page and the header chip use.
  const purchasesEnabled = usePurchasesEnabled(initialPurchasesEnabled);
  const copy = shardSaleCopy(purchasesEnabled);

  async function refreshBalance() {
    try {
      const r = await fetch('/api/v1/wallet', { cache: 'no-store' });
      if (r.ok) {
        const j = await r.json();
        if (typeof j?.shards === 'number') setBalance(j.shards);
      }
    } catch { /* non-fatal */ }
  }

  useEffect(() => { refreshBalance(); }, []);

  // Handle the post-checkout redirect once.
  useEffect(() => {
    if (params.get('paid') === '1') {
      // SEC-F4 NO-WEBHOOK: check with Stripe FIRST — the server verifies the session is paid
      // and this player's, then mints the shards through the same grant the webhook uses.
      // Without this the toast below lies whenever no webhook is configured.
      const sessionId = params.get('session_id');
      const confirm = sessionId
        ? postVerifyCheckoutSession(sessionId)
        : Promise.resolve({ state: 'error' as const, error: 'no_session_id' });
      void confirm.then((r) => {
        if (r.state === 'fulfilled') {
          toast.success('Shards added!', { description: 'Your purchase is confirmed.' });
        } else if (r.state === 'pending') {
          toast.info('Payment pending', { description: 'Stripe is still confirming this payment. Balance updates in a moment.' });
        } else {
          toast.info('Confirming payment…', { description: 'Balance updates as soon as the payment is confirmed.' });
        }
      });
      // Poll a few times — a configured webhook credits shards asynchronously too.
      let n = 0;
      const iv = setInterval(() => { refreshBalance(); if (++n >= 5) clearInterval(iv); }, 1500);
      window.history.replaceState({}, '', '/shop/shards');
      return () => clearInterval(iv);
    }
    if (params.get('canceled') === '1') {
      toast('Checkout canceled', { description: 'No charge was made.' });
      window.history.replaceState({}, '', '/shop/shards');
    }
  }, [params]);

  async function buy(pack: ShardPack) {
    setBusyId(pack.id);
    try {
      const r = await fetch('/api/v1/wallet/shard-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pack_id: pack.id }),
      });
      if (r.status === 503) {
        toast('Purchases are not available', { description: 'Shards are earned in play.' });
        return;
      }
      if (r.status === 401) {
        toast.error('Please sign in', { description: 'You need to be signed in to buy shards.' });
        return;
      }
      const j = await r.json();
      if (r.ok && j?.url) {
        window.location.href = j.url as string;
        return;
      }
      toast.error('Could not start checkout', { description: 'Please try again in a moment.' });
    } catch {
      toast.error('Could not start checkout', { description: 'Please try again in a moment.' });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Title className="flex items-center gap-2">
            <Gem className="h-6 w-6 text-[#C79BFF]" /> Get Shards
            {copy.badge && (
              <span className="rounded-full border border-fel-wire-15 bg-fel-wash-5 px-2 py-0.5 text-[12px] font-semibold uppercase tracking-wide text-fel-white-50">{copy.badge}</span>
            )}
          </Title>
          <p className="mt-1 text-sm text-fel-white-50">{copy.shardStoreIntro}</p>
        </div>
        <div className="shrink-0 rounded-xl border border-[#C79BFF]/30 bg-[#C79BFF]/5 px-3 py-2 text-right">
          <div className="text-[12px] uppercase tracking-wide text-fel-white-50">Balance</div>
          <div className="flex items-center justify-end gap-1 text-[20px] font-bold text-[#C79BFF]">
            <Gem className="h-4 w-4" /> {balance === null ? '—' : balance.toLocaleString()}
          </div>
        </div>
      </div>

      {/* NP-1: the packs are hidden while real-money checkout is off (never labelled). */}
      {purchasesEnabled !== false && (
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {SHARD_PACKS.map((pack) => {
          const total = shardPackTotal(pack);
          const busy = busyId === pack.id;
          return (
            <div
              key={pack.id}
              className="relative flex flex-col rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-5 transition hover:border-[#C79BFF]/40 hover:bg-[#C79BFF]/[0.04]"
            >
              {pack.badge && (
                <span className="absolute -top-2 right-4 rounded-full bg-fel-violet px-2.5 py-0.5 text-[12px] font-bold uppercase tracking-wide text-white shadow-lg">
                  {pack.badge}
                </span>
              )}
              <div className="text-sm font-semibold text-fel-white-70">{pack.name}</div>
              <div className="mt-2 flex items-baseline gap-2">
                <Gem className="h-6 w-6 text-[#C79BFF]" />
                <span className="text-3xl font-extrabold text-white">{total.toLocaleString()}</span>
                <span className="text-sm text-fel-white-50">shards</span>
              </div>
              {pack.bonus > 0 && (
                <div className="mt-1 flex items-center gap-1 text-xs font-semibold text-fel-emerald">
                  <Sparkles className="h-3.5 w-3.5" /> includes +{pack.bonus.toLocaleString()} bonus
                </div>
              )}
              <div className="mt-4 flex items-center justify-between">
                <span className="text-[20px] font-bold text-white">{usd(pack.usdCents)}</span>
                <button
                  onClick={() => buy(pack)}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#C79BFF] px-4 py-2 text-sm font-bold text-[#0a0416] transition hover:bg-[#d6b3ff] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gem className="h-4 w-4" />}
                  {busy ? 'Starting…' : copy.shardBuyLabel}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Age gate + refund policy (required store copy). */}
      <div className="mt-8 space-y-3 rounded-2xl border border-fel-wire-10 bg-white/[0.02] p-5 text-xs leading-relaxed text-fel-white-50">
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#00E5FF]" />
          <p>
            <span className="font-semibold text-fel-white-70">Secure checkout.</span> Payments are processed on a secure hosted
            checkout page — we never see or store your card details.
          </p>
        </div>
        <p>
          <span className="font-semibold text-fel-white-70">Age notice:</span> If you are under 18, please ask a parent or
          guardian before making a purchase.
        </p>
        <p>
          <span className="font-semibold text-fel-white-70">Refund policy:</span> Shards are a prepaid virtual currency with no
          cash value and cannot be cashed out. A purchase is refundable only while its shards remain unspent; once shards
          are spent they are non-refundable.
        </p>
      </div>
    </div>
  );
}
