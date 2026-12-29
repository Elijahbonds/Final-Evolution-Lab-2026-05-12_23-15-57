'use client';
import { p7CurrencyUnit } from '@/lib/ui/phase7/plainWords';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Coins, Check, Dumbbell, UserCircle2, BookOpen, Loader2 } from 'lucide-react';
import { SHOP_CARDS, shopCardOnSale } from '@/lib/game-data';
import { REASON_LABELS } from '@/lib/wallet/reason-labels';
import { Title } from '@/components/ui/fel/title';

const TYPE_META: Record<string, { icon: any; label: string }> = {
  DRILL: { icon: Dumbbell, label: 'Drill Card' },
  AVATAR: { icon: UserCircle2, label: 'Avatar Card' },
  COURSE: { icon: BookOpen, label: 'Course Card' },
};

// HOTFIX (2026-09-24): the /shop cards a player bought before the shop stopped selling them. They unlock nothing yet,
// and the page says so on the card and above the grid instead of showing a plain green OWNED.
// Owner decision 2026-09-24: refund automatically. The first wallet read after the deploy pays back the LC of each such
// buy (its SHOP_PURCHASE row, key shop:<user>:<cardKey>) and takes the card off the shelf in the same transaction
// (lib/wallet/dead-buy-refunds.ts). GET /api/shop reads the wallet before the cards, so a refunded card is already gone
// here; one still owned is a refund the next load finishes.
export function hollowOwnedShopCards(owned: readonly string[]): string[] {
  return SHOP_CARDS.filter((c) => owned.includes(c.key) && !shopCardOnSale(c.key)).map((c) => c.key);
}

/** A ledger row's reason in plain words: newer rows carry a reason code, older ones a sentence of their own. */
export function shopLedgerReason(reason: unknown): string {
  const r = typeof reason === 'string' ? reason : '';
  return REASON_LABELS[r]?.label ?? r;
}

export function ShopView({
  initialCredits = null,
  initialOwned = [],
}: {
  /** What the page shows before GET /api/shop answers (the page passes nothing; a test passes an owner's state). */
  initialCredits?: number | null;
  initialOwned?: string[];
} = {}) {
  const [credits, setCredits] = useState<number | null>(initialCredits);
  const [owned, setOwned] = useState<string[]>(initialOwned);
  const [ledger, setLedger] = useState<any[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => {
    fetch('/api/shop')
      .then((r) => (r?.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        setCredits(j?.labCredits ?? 0);
        setOwned(j?.owned ?? []);
        setLedger(j?.ledger ?? []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const buy = async (cardKey: string) => {
    if (busy) return;
    setBusy(cardKey);
    try {
      const res = await fetch('/api/shop/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardKey }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(j?.error ?? 'Purchase failed');
      } else {
        toast.success('Card acquired!');
        load();
      }
    } catch {
      toast.error('Purchase failed');
    } finally {
      setBusy(null);
    }
  };

  const hollowOwned = hollowOwnedShopCards(owned ?? []);

  return (
    <main className="mx-auto max-w-[1100px] px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Title>CREATOR CARD SHOP</Title>
          <p className="text-sm text-fel-white-50">Cards made by FEL. Your balance is kept on our side, not on this device.</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-lg border border-fel-gold/40 bg-fel-gold/10 px-4 py-2 font-mono text-[20px] font-bold text-fel-gold">
          <Coins className="h-5 w-5" />
          {credits ?? '–'} {p7CurrencyUnit()}
        </span>
      </div>

      {/* HOTFIX (2026-09-24): these cards unlock nothing yet, so they are shown but not sold. See shopCardOnSale. */}
      {SHOP_CARDS.some((c) => !shopCardOnSale(c.key)) && (
        <p className="mt-3 text-base text-fel-white-55">
          Cards marked NOT ON SALE YET don&apos;t unlock anything in the game yet, so this shop won&apos;t take Lab Credits for
          them. The cards on sale today are in{' '}
          <Link href="/cards" className="text-fel-cyan hover:underline">Creator Cards</Link>.
        </p>
      )}
      {hollowOwned.length > 0 && (
        <p className="mt-2 rounded-md border border-fel-gold/30 bg-fel-gold/[0.06] px-3 py-2 text-xs text-[#FFE680]">
          {hollowOwned.length === 1
            ? 'You own a card from before this shop stopped selling them. It unlocks nothing yet.'
            : `You own ${hollowOwned.length} cards from before this shop stopped selling them. They unlock nothing yet.`}{' '}
          The Lab Credits you paid are refunded automatically, and each refund shows in the ledger below.
        </p>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SHOP_CARDS.map((card, i) => {
          const meta = TYPE_META?.[card.type];
          const Icon = meta?.icon ?? BookOpen;
          const isOwned = owned?.includes?.(card.key);
          const onSale = shopCardOnSale(card.key);
          const canAfford = (credits ?? 0) >= card.price;
          return (
            <motion.div
              key={card.key}
              initial={{ y: 16 }}
              animate={{ y: 0 }}
              transition={{ delay: Math.min(0.03 * i, 0.24) }}
              className="fel-card flex flex-col rounded-xl p-5 transition-all hover:border-fel-wire-20"
              style={{ borderTop: `2px solid ${card.accent}` }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-lg"
                  style={{ background: `${card.accent}18`, border: `1px solid ${card.accent}50` }}
                >
                  <Icon className="h-5 w-5" style={{ color: card.accent }} />
                </div>
                <div>
                  <h3 className="fel-heading text-[20px] font-bold leading-tight text-white">{card.name}</h3>
                  <span className="font-mono text-[12px] uppercase tracking-wider text-fel-white-50">{meta?.label}</span>
                </div>
              </div>
              <p className="mt-3 flex-1 text-xs leading-relaxed text-fel-white-55">{card.description}</p>
              <button
                onClick={() => buy(card.key)}
                disabled={isOwned || !onSale || !canAfford || busy === card.key}
                className={`fel-heading mt-4 flex w-full items-center justify-center gap-2 rounded-md py-2.5 text-base font-bold transition-all ${
                  isOwned
                    ? onSale
                      ? 'cursor-default bg-fel-emerald/15 text-fel-emerald'
                      : 'cursor-default bg-fel-gold/10 text-[#FFE680]'
                    : onSale && canAfford
                      ? 'bg-fel-cyan text-black hover:bg-fel-cyan/85 hover:shadow-[0_0_18px_rgba(0,229,255,0.4)]'
                      : 'cursor-not-allowed bg-fel-wash-10 text-fel-white-50'
                }`}
              >
                {busy === card.key ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isOwned ? (
                  <>
                    <Check className="h-4 w-4" /> {onSale ? 'OWNED' : 'OWNED · UNLOCKS NOTHING YET'}
                  </>
                ) : !onSale ? (
                  'NOT ON SALE YET'
                ) : (
                  <>
                    <Coins className="h-4 w-4" /> {card.price} {p7CurrencyUnit()}
                  </>
                )}
              </button>
            </motion.div>
          );
        })}
      </div>

      {(ledger?.length ?? 0) > 0 && (
        <div className="mt-10">
          <h2 className="fel-heading text-xl font-bold text-white">RECENT ACTIVITY</h2>
          <div className="fel-panel mt-3 divide-y divide-white/5 rounded-xl">
            {ledger.map((row: any) => (
              <div key={row?.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="text-fel-white-70">{shopLedgerReason(row?.reason)}</span>
                <span className={`font-mono font-bold ${(row?.amount ?? 0) >= 0 ? 'text-fel-emerald' : 'text-fel-crimson'}`}>
                  {(row?.amount ?? 0) >= 0 ? '+' : ''}
                  {row?.amount} {p7CurrencyUnit()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
