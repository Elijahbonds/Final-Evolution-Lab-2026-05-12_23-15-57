'use client';

/**
 * components/wallet/coin-store.tsx — Coin store + spend catalog (monetization).
 *
 * Two sections:
 *   1. Coin packs  — real-money purchase via Stripe Checkout (coins ONLY).
 *   2. Spend Your Balance — where coins and shards are spent: the page that
 *      sells each thing and delivers it (HOTFIX 2026-09-24, see WHERE_TO_SPEND).
 *
 * All prices are SERVER-OWNED; the client only sends a pack id. Balances are
 * always the authoritative server values.
 */

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Coins, Gem, Loader2, ShoppingCart, Sparkles, History, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { COIN_STORE_PACKS, coinStorePackTotal } from '@/lib/wallet/catalog';
import { shardSaleCopy } from '@/lib/wallet/purchases';
import { usePurchasesEnabled } from '@/lib/wallet/use-purchases-enabled';
import { VerifyCheckoutSession } from '@/components/stripe/verify-checkout-session';
import { Title } from '@/components/ui/fel/title';

/** Reads ?session_id= off the checkout redirect. Suspense-wrapped: useSearchParams bails out of prerendering. */
function CoinStoreVerify({ onFulfilled }: { onFulfilled: () => void }) {
  const sessionId = useSearchParams().get('session_id');
  return (
    <VerifyCheckoutSession
      sessionId={sessionId}
      onResult={(r) => {
        if (r.state === 'fulfilled') onFulfilled();
        if (r.state === 'pending') toast.info('Payment pending', { description: 'Stripe is still confirming this payment. Balance updates in a moment.' });
      }}
    />
  );
}

interface Balances { coins: number; shards: number }

// HOTFIX (2026-09-24): "Spend Your Balance" used to list every SKU in CATALOG with a Buy button on the generic spend,
// 30 of them, most shown as a raw id ("private_1on1 900 Buy"). 24 took the coins or shards and delivered nothing,
// because each is delivered by its own page and route (SPEND_ROUTE_SKUS in lib/wallet/catalog.ts has the list). The
// owner's economy-honesty call: refuse dead-end buys. So /store sells coin packs and points at the pages whose buy is
// the real one. Every href here is a page in app/ (components/wallet/storefronts.test.tsx checks it).
// MIRROR-COACH P1 (2026-09-25): Workout ("Personalized training plans") left this list when its plans went NOT_ON_SALE
// (owner decision #3, lib/workout/plan-sale.ts). It was never personal either: every buyer got the same plan.
export const WHERE_TO_SPEND: { href: string; place: string; what: string; currency: 'coins' | 'shards' }[] = [
  { href: '/closet', place: 'Closet', what: 'Wearables for your athlete', currency: 'coins' },
  { href: '/profile', place: 'Profile', what: 'Creator cards', currency: 'shards' },
  { href: '/sessions', place: 'Sessions', what: 'Group workouts and private 1-on-1s', currency: 'shards' },
  { href: '/play/music', place: 'Music Room', what: 'Sound kits and the Cell foundation', currency: 'shards' },
];

function usd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** `initialPurchasesEnabled`: the server's answer (app/store/page.tsx), so the coin packs are drawn, or not, from the start. */
export function CoinStore({ initialPurchasesEnabled = null }: { initialPurchasesEnabled?: boolean | null } = {}) {
  const [balances, setBalances] = useState<Balances>({ coins: 0, shards: 0 });
  // FEATURES-UX-SHOP (2026-09-08): ONE purchases truth (lib/wallet/purchases.ts) — this store said "shard packs are sold
  // separately" while /shop/shards showed a disabled placeholder on every Buy. Both now read the same flag and the same copy.
  const purchasesEnabled = usePurchasesEnabled(initialPurchasesEnabled);
  const copy = shardSaleCopy(purchasesEnabled);
  const [busy, setBusy] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    try {
      const w = await fetch('/api/v1/wallet', { cache: 'no-store' });
      if (w.ok) {
        const d = await w.json();
        setBalances({ coins: Number(d.coins) || 0, shards: Number(d.shards) || 0 });
      }
    } catch {
      /* non-fatal */
    }
  }, []);

  useEffect(() => { void loadWallet(); }, [loadWallet]);

  const buyPack = useCallback(async (packId: string) => {
    setBusy(packId);
    try {
      const res = await fetch('/api/v1/wallet/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pack_id: packId }),
      });
      if (res.status === 503) {
        toast.info('Coin purchases are not available', { description: 'Real-money checkout is turned off on this site.' });
        return;
      }
      const d = await res.json();
      if (res.ok && d.url) {
        window.location.href = d.url; // Stripe Checkout
        return;
      }
      toast.error('Could not start checkout', { description: d?.error ?? 'Please try again.' });
    } catch {
      toast.error('Could not start checkout');
    } finally {
      setBusy(null);
    }
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 space-y-10">
      {/* SEC-F4 NO-WEBHOOK: a ?session_id= landing checks with Stripe and fulfils the pack
          even with no webhook configured, then refreshes the balance. Idempotent on reload. */}
      <Suspense fallback={null}>
        <CoinStoreVerify onFulfilled={loadWallet} />
      </Suspense>
      {/* Balance header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Title>Coin Store</Title>
          {/* ARENA-10PHASE P10 said "sold separately" unconditionally; FEATURES-UX-SHOP: the line is the purchases flag's own words,
              and "Shard Store" is the link in every state. */}
          <p className="text-base text-fel-white-50">
            {copy.coinStoreShards.split('Shard Store')[0]}
            <Link href="/shop/shards" className="text-[#C79BFF] hover:underline">Shard Store</Link>
            {copy.coinStoreShards.split('Shard Store')[1]}
          </p>
          <Link href="/wallet" className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-fel-cyan hover:underline">
            <History className="h-3.5 w-3.5" /> View wallet history
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-lg border border-fel-gold/40 bg-fel-gold/5 px-3 py-2 font-mono text-sm text-fel-gold">
            <Coins className="h-4 w-4" /> {balances.coins.toLocaleString('en-US')}
          </span>
          <span className="inline-flex items-center gap-2 rounded-lg border border-fel-violet/40 bg-fel-violet/5 px-3 py-2 font-mono text-sm text-[#C79BFF]">
            <Gem className="h-4 w-4" /> {balances.shards.toLocaleString('en-US')}
          </span>
        </div>
      </div>

      {/* Coin packs. NP-1: hidden while real-money checkout is off (never labelled). */}
      {purchasesEnabled !== false && (
      <section>
        <div className="mb-3 flex items-center gap-2">
          <ShoppingCart className="h-4 w-4 text-fel-cyan" />
          <h2 className="text-[20px] font-semibold text-white">Coin Packs</h2>
          {copy.badge && (
            <span className="rounded-full border border-fel-wire-15 bg-fel-wash-5 px-2 py-0.5 text-[12px] uppercase tracking-wide text-fel-white-50">{copy.badge}</span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {COIN_STORE_PACKS.map((pack, i) => {
            const total = coinStorePackTotal(pack);
            return (
              <motion.div
                key={pack.id}
                initial={{ y: 12 }}
                animate={{ y: 0 }}
                transition={{ delay: i * 0.05, duration: 0.35 }}
                className="relative flex flex-col rounded-xl border border-fel-gold/25 bg-gradient-to-b from-fel-gold/[0.06] to-transparent p-4"
              >
                {pack.tag && (
                  <span className="absolute -top-2 right-3 rounded-full bg-fel-cyan px-2 py-0.5 text-[12px] font-bold uppercase tracking-wide text-black">{pack.tag}</span>
                )}
                <div className="mb-1 flex items-center gap-2 text-fel-gold">
                  <Coins className="h-5 w-5" />
                  <span className="font-mono text-xl font-bold">{total.toLocaleString('en-US')}</span>
                </div>
                <div className="text-sm font-semibold text-white">{pack.label}</div>
                <div className="mb-3 mt-0.5 flex-1 text-xs text-fel-white-50">{pack.blurb}</div>
                <button
                  onClick={() => buyPack(pack.id)}
                  disabled={busy === pack.id}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-fel-gold px-3 py-2 text-sm font-bold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy === pack.id ? <Loader2 className="h-4 w-4 animate-spin" /> : usd(pack.priceUsdCents)}
                </button>
              </motion.div>
            );
          })}
        </div>
      </section>
      )}

      {/* Spend Your Balance: where each thing is sold and delivered (see WHERE_TO_SPEND) */}
      <section>
        <div className="mb-1 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-fel-emerald" />
          <h2 className="text-[20px] font-semibold text-white">Spend Your Balance</h2>
        </div>
        <p className="mb-3 text-base text-fel-white-50">Coins and shards are spent on the page that uses what you buy.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {WHERE_TO_SPEND.map((w) => {
            const isShard = w.currency === 'shards';
            return (
              <Link
                key={w.href}
                href={w.href}
                className="flex items-center justify-between gap-3 rounded-xl border border-fel-wire-10 bg-white/[0.03] p-4 transition hover:bg-white/[0.06]"
              >
                <span>
                  <span className="block text-sm font-semibold text-white">{w.place}</span>
                  <span className="block text-xs text-fel-white-50">{w.what}</span>
                </span>
                <span className={`inline-flex items-center gap-1 text-xs ${isShard ? 'text-[#C79BFF]' : 'text-fel-gold'}`}>
                  {isShard ? <Gem className="h-3.5 w-3.5" /> : <Coins className="h-3.5 w-3.5" />} {w.currency}
                  <ChevronRight className="h-4 w-4 text-fel-white-50" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default CoinStore;
