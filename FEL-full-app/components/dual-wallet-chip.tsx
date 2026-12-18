'use client';

/**
 * components/dual-wallet-chip.tsx — Coins + Shards balance HUD.
 *
 * Surfaces the NEW server-authoritative dual-currency wallet (separate from the
 * legacy Lab Credits chip). The client NEVER computes balances — it reads the
 * authoritative values from GET /api/v1/wallet and count-up animates changes.
 *
 * Refresh triggers:
 *   - mount
 *   - window refocus (cheap freshness after a play session)
 *   - the `fel:wallet-earn` CustomEvent dispatched by reportEarn after any earn.
 *     That event also carries the SERVER grant, which we surface as a reward
 *     toast ("+120 coins", "+2 shards").
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { Coins, Gem, Landmark } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { WALLET_EARN_EVENT, WALLET_SYNC_EVENT, reportEarn, type WalletEarnDetail, type WalletSyncDetail } from '@/lib/wallet/client';
import { shardSaleCopy } from '@/lib/wallet/purchases';
// LANG-PASS B10: the chip's tooltips are the one sentence per currency (were "Coins — earned by playing, buyable in the shop",
// "Credits — arena stake & shop").
import { CURRENCY_LINE } from '@/lib/wallet/currencyCopy';
import { usePurchasesEnabled } from '@/lib/wallet/use-purchases-enabled';
import { refundToastTexts, unseenRefundNotes, type RefundNote } from '@/lib/wallet/dead-buys';
import { ptDay } from '@/lib/wallet/dailyKey';

type FetchState = 'loading' | 'ready' | 'error';

// DEAD-BUY REFUNDS (owner decision 2026-09-24): the wallet read that paid back a purchase which delivered nothing sends
// the reason with the balance (refund_notes). Each note pops once: its ledger id is remembered on this device, and in
// memory too, so a blocked localStorage still shows it once per page load rather than on every refocus. The wallet
// history keeps the same words for good.
/** EVERY-SCREEN P5: the earn the chip fires itself (below), shown by the chip rather than as a toast; and how long a gain shows. */
const DAILY_EVENT = 'daily_first_session';
const GAIN_MS = 2600;
/** EVERY-SCREEN P5: whether an earn shows by the chip (quietly) rather than as a toast over the screen. */
export const quietGain = (event: string | undefined): boolean => event === DAILY_EVENT;
const REFUND_SEEN_KEY = 'fel:refund_notes_seen';
const refundSeenThisLoad = new Set<string>();

function storedRefundSeen(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(REFUND_SEEN_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
  } catch { return []; /* storage unavailable: memory only */ }
}

function markRefundNotesSeen(ids: string[]): void {
  for (const id of ids) refundSeenThisLoad.add(id);
  // newest last, so the cap drops the oldest ids
  try { window.localStorage.setItem(REFUND_SEEN_KEY, JSON.stringify([...new Set([...storedRefundSeen(), ...ids])].slice(-50))); } catch { /* memory only */ }
}

function showRefundNotes(notes: unknown): void {
  if (typeof window === 'undefined' || !Array.isArray(notes) || notes.length === 0) return;
  const fresh = unseenRefundNotes(notes as RefundNote[], new Set([...storedRefundSeen(), ...refundSeenThisLoad]));
  if (!fresh.length) return;
  markRefundNotesSeen(fresh.map((n) => n.id));
  for (const text of refundToastTexts(fresh)) toast.info(text, { duration: 9000 });
}

interface DualWalletChipProps {
  className?: string;
}

function useCountUp() {
  const value = useMotionValue(0);
  const display = useTransform(value, (v) => Math.round(v).toLocaleString('en-US'));
  const set = useCallback(
    (next: number) => {
      const prev = value.get();
      if (next !== prev) animate(value, next, { duration: 0.7, ease: 'easeOut' });
    },
    [value],
  );
  return { display, set };
}

export function DualWalletChip({ className }: DualWalletChipProps) {
  const [state, setState] = useState<FetchState>('loading');
  // FEATURES-UX-SHOP: the tooltip said shards are "bought as packs in the Shard Store" on every page while the store said
  // COMING SOON — it now reads the same purchases truth as the stores.
  const shardsTitle = shardSaleCopy(usePurchasesEnabled()).chipShardsTitle;
  const coins = useCountUp();
  const shards = useCountUp();
  const lc = useCountUp();   // lab credits — the arena's and the shop's currency, folded into the wallet 2026-09-04
  const seq = useRef(0);
  const firedRef = useRef(false);
  const [gain, setGain] = useState<string | null>(null);
  const lastRef = useRef<{ coins: number; shards: number; lc: number } | null>(null);   // last balances we showed — a replayed earn returns the same ones

  // PACK THE FIVE #2 (2026-09-04): the first-session faucet. DAILY_FIRST_SESSION existed as a rule with no client
  // fire. The chip is auth-aware (its wallet fetch is 401 when logged out), so once the wallet reads it fires
  // ONE earn per calendar day: the idempotency key is the day plus the player's wallet identity, so a replay (a second
  // tab, a reload, a fresh browser) credits nothing — the server answers it already_claimed with granted 0
  // (ECONOMY-SESSIONS-HARDEN, QA acceptance #5; it used to echo the original "granted 100" on an unchanged balance) and
  // nothing is toasted. A per-day localStorage mark keeps it to one request. Wallet chip only — PlayerProfile.shards is
  // not touched.
  // DAILY-KEY-HOTFIX (2026-09-28): the SERVER keys the claim now (lib/wallet/dailyKey.ts). It pays once per player per
  // America/Los_Angeles day and ignores the key sent here; the chip built that key, so a forged one paid again. The
  // chip's day is that PT day too: it goes in the payload and names the mark. The key is still sent, built from the
  // PT day, so a server from before the fix (a rollback) still dedupes on it.
  const fireDailyFirstSession = useCallback(async () => {
    if (typeof window === 'undefined') return;
    // the server's day: the America/Los_Angeles calendar date, not the browser's own (a 6 pm Pacific login is still today)
    const day = ptDay();
    const mark = `fel:daily_first_session:${day}`;
    try { if (window.localStorage.getItem(mark)) return; } catch { /* storage unavailable: the server key still dedupes */ }
    // the ledger's idempotency key is unique across ALL players, so it must carry this player's id — the wallet
    // response has none; the session does (id, else email)
    let who = '';
    try { const s = await fetch('/api/auth/session', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)); who = String((s?.user as { id?: string; email?: string } | undefined)?.id ?? (s?.user as { email?: string } | undefined)?.email ?? ''); } catch { /* no session → no faucet */ }
    if (!who) return;
    const ok = await reportEarn({ idempotency_key: `daily_first_session:${day}:${who}`, event_type: DAILY_EVENT, payload: { day, source: 'wallet-chip' } });
    if (ok) { try { window.localStorage.setItem(mark, '1'); } catch { /* fine */ } }
  }, []);

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const res = await fetch('/api/v1/wallet', { cache: 'no-store' });
      if (!res.ok) throw new Error(`wallet ${res.status}`);
      const data: { coins: number; shards: number; lc?: number; refund_notes?: unknown } = await res.json();
      if (mine !== seq.current) return; // a newer fetch already won
      lastRef.current = { coins: data.coins, shards: data.shards, lc: data.lc ?? 0 };
      if (!firedRef.current) { firedRef.current = true; void fireDailyFirstSession(); }
      coins.set(Number.isFinite(data.coins) ? data.coins : 0);
      shards.set(Number.isFinite(data.shards) ? data.shards : 0);
      lc.set(Number.isFinite(data.lc ?? NaN) ? (data.lc as number) : 0);
      setState('ready');
      showRefundNotes(data.refund_notes);
    } catch {
      if (mine === seq.current) setState('error');
    }
  }, [coins, shards]);

  useEffect(() => {
    void refresh();

    const onEarn = (e: Event) => {
      const detail = (e as CustomEvent<WalletEarnDetail>).detail;
      // Apply the authoritative fresh balances immediately, then reconcile.
      if (detail?.balances) {
        coins.set(detail.balances.coins);
        shards.set(detail.balances.shards);
        if (typeof detail.balances.lc === 'number') lc.set(detail.balances.lc);
        setState('ready');
      }
      const g = detail?.granted;
      // PACK #2: a replayed idempotency key (second device, reload) returns the ORIGINAL grant with unchanged
      // balances — nothing was earned now, so nothing to toast.
      const replay = !!detail?.balances && !!lastRef.current && detail.balances.coins === lastRef.current.coins && detail.balances.shards === lastRef.current.shards;
      if (detail?.balances) lastRef.current = { coins: detail.balances.coins, shards: detail.balances.shards, lc: detail.balances.lc ?? lastRef.current?.lc ?? 0 };
      if (g && !replay && (g.coins > 0 || g.shards > 0 || (g.lc ?? 0) > 0)) {
        const parts: string[] = [];
        if (g.coins > 0) parts.push(`+${g.coins.toLocaleString('en-US')} coins`);
        if (g.shards > 0) parts.push(`+${g.shards} shards`);
        if ((g.lc ?? 0) > 0) parts.push(`+${(g.lc as number).toLocaleString('en-US')} credits`);
        // EVERY-SCREEN P5: the daily first-session bonus lands on whatever screen opens first, so its toast sat over that
        // screen's own first tap (the rig: /coach's timing check). It shows by the chip instead: same words and amount,
        // drawn over nothing that takes a tap (pointer-events-none) and out of the layout (absolute), so nothing moves.
        if (quietGain(detail?.event)) {
          setGain(`${parts.join('  ·  ')}${detail?.capped ? ' · Daily cap reached — reduced reward' : ''}`);
          window.setTimeout(() => setGain(null), GAIN_MS);
        } else {
          toast.success(parts.join('  ·  '), {
            description: detail?.capped ? 'Daily cap reached — reduced reward' : undefined,
            duration: GAIN_MS,
          });
        }
      }
      // Reconcile against the server in case of caps/rounding.
      void refresh();
    };

    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<WalletSyncDetail>).detail;
      if (detail?.balances) {
        coins.set(detail.balances.coins);
        shards.set(detail.balances.shards);
        setState('ready');
      }
      void refresh();
    };

    const onFocus = () => void refresh();
    window.addEventListener(WALLET_EARN_EVENT, onEarn as EventListener);
    window.addEventListener(WALLET_SYNC_EVENT, onSync as EventListener);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener(WALLET_EARN_EVENT, onEarn as EventListener);
      window.removeEventListener(WALLET_SYNC_EVENT, onSync as EventListener);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh, coins, shards, lc]);

  return (
    <div
      className={cn('relative inline-flex items-center gap-1.5', className)}
      aria-label="Coins, shards and lab credits balance"
    >
      <span role="status" aria-live="polite" data-wallet-gain={gain ? '1' : '0'}
        className={cn('pointer-events-none absolute left-0 top-full z-10 mt-1 whitespace-nowrap rounded-md bg-[#FFD700] px-2 py-0.5 font-mono text-xs font-bold text-black transition-opacity', gain ? 'opacity-100' : 'opacity-0')}>
        {gain ?? ''}
      </span>
      {/* Coins */}
      <span
        className="inline-flex items-center gap-1.5 rounded-md border border-[#FFD700]/40 bg-[#FFD700]/5 px-2.5 py-1 font-mono text-xs text-[#FFD700]"
        title={CURRENCY_LINE.coins}
      >
        <Coins className="h-3.5 w-3.5" aria-hidden="true" />
        {state === 'error' ? (
          <span className="tabular-nums">—</span>
        ) : (
          <motion.span className={cn('tabular-nums', state === 'loading' && 'animate-pulse opacity-60')}>
            {coins.display}
          </motion.span>
        )}
      </span>
      {/* Shards */}
      <span
        className="inline-flex items-center gap-1.5 rounded-md border border-[#A855F7]/40 bg-[#A855F7]/5 px-2.5 py-1 font-mono text-xs text-[#C79BFF]"
        title={shardsTitle}
      >
        <Gem className="h-3.5 w-3.5" aria-hidden="true" />
        {state === 'error' ? (
          <span className="tabular-nums">—</span>
        ) : (
          <motion.span className={cn('tabular-nums', state === 'loading' && 'animate-pulse opacity-60')}>
            {shards.display}
          </motion.span>
        )}
      </span>
      {/* Lab credits — the arena's and the shop's currency, folded into the wallet 2026-09-04 */}
      <span
        className="inline-flex items-center gap-1.5 rounded-md border border-[#00E5FF]/40 bg-[#00E5FF]/5 px-2.5 py-1 font-mono text-xs text-[#7FEFFF]"
        title={CURRENCY_LINE.lc}
      >
        <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
        {state === 'error' ? (
          <span className="tabular-nums">—</span>
        ) : (
          <motion.span className={cn('tabular-nums', state === 'loading' && 'animate-pulse opacity-60')}>
            {lc.display}
          </motion.span>
        )}
      </span>
    </div>
  );
}

export default DualWalletChip;
