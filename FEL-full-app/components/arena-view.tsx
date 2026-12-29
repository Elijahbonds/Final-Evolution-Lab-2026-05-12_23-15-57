'use client';
import { EmptyStateCard } from '@/components/ui/fel/empty-state-card';
import { isP7ClearResultsEmptyOn, isP7PlainWordsOn } from '@/lib/ui/phase7/switches';
import { p7ReadableProps } from '@/lib/ui/phase7/readableFloor';
import {
  p7Copy, p7CurrencyUnit, p7ArenaWonForfeit, p7ArenaExpiredForfeit,
  p7ArenaPosted, p7ArenaRivalAccepts,
} from '@/lib/ui/phase7/plainWords';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Swords,
  Coins,
  Loader2,
  Trophy,
  Clock,
  Users,
  X,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Zap,
  Bot,
} from 'lucide-react';
import { WALLET_REFRESH_EVENT } from '@/components/wallet-chip';
import { DuelCards } from '@/components/arena/duel-cards';
import { HOUSE_ARENA_RULES } from '@/lib/babylon/music/houseBeat';
import { PALETTE } from '@/lib/design/palette';

// ---------------------------------------------------------------------------
// Types mirroring the /api/arena/* responses.
// ---------------------------------------------------------------------------
interface ArenaMode {
  key: string;
  name: string;
  venue: string;
  href: string;
}
interface ArenaConfig {
  rakePercent: number;
  feeTiers: number[];
  modes: ArenaMode[];
  /** MUSIC-SUITE P1 (2026-09-25): modes whose staking is paused (lib/stakingPause.ts) — named, never offered. */
  pausedModes?: { key: string; name: string; detail: string }[];
  balance: number;
  authenticated: boolean;
}
interface OpenDuel {
  id: string;
  mode: string;
  name: string;
  href: string;
  feeLc: number;
  rakePercent: number;
  creator: string | null;
  createdAt: string;
}
export interface MyDuel {
  id: string;
  mode: string;
  name: string;
  href: string;
  feeLc: number;
  rakePercent: number;
  status: string;
  role: 'p1' | 'p2';
  opponent: string | null;
  /** True when the opponent is a House Rival (Quick Match) — labelled, never disguised. */
  ghost?: boolean;
  myScore: number | null;
  /** Null until both have posted (or the duel is over): the number to beat is not shown before your run. */
  oppScore: number | null;
  /** The opponent has posted — said even while their score is held back. */
  oppSubmitted?: boolean;
  mySubmitted: boolean;
  /** What each player actually threw. Null on older duels, and the row degrades to the scores. */
  myCard?: unknown;
  oppCard?: unknown;
  oppCardLocked?: boolean;
  winnerId: string | null;
  iWon: boolean | null;
  seed: string | null;
  updatedAt: string;
  /** MUSIC-SUITE P1 (2026-09-25): the duel's mode is paused for NEW stakes. ACTIVE still plays; WAITING can only be cancelled. */
  stakingPaused?: boolean;
  /** The duel's mode is parked/unlisted now; history stays visible, but the play route redirects away from the game. */
  unlistedMode?: boolean;
  /** MUSIC-SUITE P6 (2026-09-26, owner decision #30): when an open duel lapses (null on a row from an older server). */
  expiresAt?: string | null;
  /** How a reclaim closed it: nobody played (every stake back), or one side played and took the pot by forfeit. */
  expired?: 'refunded' | 'won_by_forfeit' | 'lost_by_forfeit' | 'won_at_deadline' | 'lost_at_deadline' | null;
  /** Open, but past its deadline: it cannot be played any more, and the next sweep settles it. */
  pastExpiry?: boolean;
  /** MUSIC-SUITE P6 FIX PASS: a music duel's one attempt, when this player has used it (null: not started). */
  musicAttempt?: 'started' | 'finished' | null;
}

const STATUS_META: Record<string, { label: string; color: string }> = {
  WAITING: { label: 'Waiting for opponent', color: '#FFD700' },
  ACTIVE: { label: 'Live — play your round', color: '#00E5FF' },
  SETTLED: { label: 'Settled', color: '#00FF9D' },
  VOIDED: { label: 'Refunded', color: '#A855F7' },
  EXPIRED: { label: 'Expired', color: '#888' },
};

/**
 * MUSIC-SUITE P6 (2026-09-26, owner decision #30): a duel the reclaim sweep closed says why (lib/arena-reclaim.ts), and an
 * open one past its deadline says it is being settled rather than offering a PLAY the Arena would refuse (409 EXPIRED).
 */
const EXPIRED_META: Record<'refunded' | 'won_by_forfeit' | 'lost_by_forfeit' | 'won_at_deadline' | 'lost_at_deadline' | 'past', { label: string; color: string }> = {
  refunded: { label: 'Expired — refunded', color: '#A855F7' },
  won_by_forfeit: { label: 'Won by forfeit', color: '#00FF9D' },
  lost_by_forfeit: { label: 'Expired — forfeited', color: '#FF3366' },
  // MUSIC-SUITE P6 FIX PASS: settled at the deadline on the set played (a music attempt counted without its submit)
  won_at_deadline: { label: 'Won at the deadline', color: '#00FF9D' },
  lost_at_deadline: { label: 'Lost at the deadline', color: '#FF3366' },
  past: { label: 'Expired — settling', color: '#888' },
};
/** MUSIC-SUITE P6 FIX PASS: a music duel whose one attempt is used but not posted — PLAY posts it (the room submits it). */
const ATTEMPT_USED_META = { label: 'Attempt used — PLAY posts it', color: '#FFD700' };
/** IRON-PARADISE-OUT: an old duel can outlive the mode's shelf listing; don't send PLAY to a redirect. */
const UNLISTED_META = { label: 'Coming back soon', color: '#FFD700' };   // LANG-PASS L11: was "Mode parked"

/** "2d 4h left" / "5h left" / "40m left" for an open duel's deadline; null once it has passed (or on an older row). */
export function timeLeft(expiresAt: string | null | undefined, now = Date.now()): string | null {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - now;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `${Math.max(1, m)}m left`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h left` : `${Math.floor(h / 24)}d ${h % 24}h left`;
}

/** A MY DUELS row's badge, whether it offers PLAY, and its deadline hint (MUSIC-SUITE P6; pure, tested in node). */
export function duelRowView(
  d: Pick<MyDuel, 'status' | 'mySubmitted' | 'expiresAt' | 'expired' | 'pastExpiry' | 'musicAttempt' | 'unlistedMode'>,
  now = Date.now(),
): { meta: { label: string; color: string }; playable: boolean; left: string | null } {
  const meta = d.expired === 'won_by_forfeit'
    ? { label: p7ArenaWonForfeit(), color: PALETTE.emerald }
    : d.expired === 'lost_by_forfeit'
      ? { label: p7ArenaExpiredForfeit(), color: PALETTE.crimson }
      : d.expired ? EXPIRED_META[d.expired]
    : d.pastExpiry ? EXPIRED_META.past
      : d.unlistedMode && (d.status === 'ACTIVE' || d.status === 'WAITING') ? UNLISTED_META
      : d.status === 'ACTIVE' && !d.mySubmitted && d.musicAttempt ? ATTEMPT_USED_META
        : STATUS_META[d.status] ?? { label: d.status, color: '#888' };
  const open = d.status === 'ACTIVE' || d.status === 'WAITING';
  return {
    meta,
    playable: d.status === 'ACTIVE' && !d.mySubmitted && !d.pastExpiry && !d.unlistedMode,
    left: open && !d.pastExpiry ? timeLeft(d.expiresAt, now) : null,
  };
}

function potPreview(feeLc: number, rakePercent: number) {
  const pot = feeLc * 2;
  const rake = Math.floor((pot * rakePercent) / 100);
  return { pot, payout: pot - rake, rake };
}

export function ArenaView() {
  const [config, setConfig] = useState<ArenaConfig | null>(null);
  const [open, setOpen] = useState<OpenDuel[]>([]);
  const [mine, setMine] = useState<MyDuel[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'err' | 'ok'; text: string } | null>(null);

  // Create-duel form state
  const [pickMode, setPickMode] = useState<string>('');
  const [pickFee, setPickFee] = useState<number>(0);
  const [creating, setCreating] = useState(false);
  const [quickMatching, setQuickMatching] = useState(false);

  const flash = useCallback((kind: 'err' | 'ok', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const loadConfig = useCallback(async () => {
    try {
      const r = await fetch('/api/arena/config');
      if (!r.ok) return;
      const j: ArenaConfig = await r.json();
      setConfig(j);
      setPickMode((prev) => prev || j.modes[0]?.key || '');
      setPickFee((prev) => prev || j.feeTiers[0] || 0);
    } catch {
      /* best effort */
    }
  }, []);

  const loadList = useCallback(async () => {
    try {
      const r = await fetch('/api/arena/list');
      if (!r.ok) return;
      const j = await r.json();
      setOpen(j.open ?? []);
      setMine(j.mine ?? []);
      // MUSIC-SUITE P6: this read reclaimed expired duels (Lab Credits came back or a forfeit paid) — the wallet chip and
      // the balance the stake picker checks are stale now.
      if (Number(j.reclaimed) > 0) {
        window.dispatchEvent(new Event(WALLET_REFRESH_EVENT));
        void loadConfig();
      }
    } catch {
      /* best effort */
    }
  }, [loadConfig]);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadConfig(), loadList()]);
    setRefreshing(false);
  }, [loadConfig, loadList]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await Promise.all([loadConfig(), loadList()]);
      setLoading(false);
    })();
  }, [loadConfig, loadList]);

  const balance = config?.balance ?? 0;
  const rakePercent = config?.rakePercent ?? 10;

  const modeName = useMemo(() => {
    const m: Record<string, string> = {};
    for (const mode of config?.modes ?? []) m[mode.key] = mode.name;
    return m;
  }, [config]);

  const preview = pickFee > 0 ? potPreview(pickFee, rakePercent) : null;
  const canAfford = pickFee > 0 && balance >= pickFee;

  async function createDuel() {
    if (!pickMode || pickFee <= 0) return;
    if (!canAfford) {
      flash('err', 'Not enough Lab Credits for that entry yet.');
      return;
    }
    setCreating(true);
    try {
      const r = await fetch('/api/arena/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: pickMode, feeLc: pickFee }),
      });
      const j = await r.json();
      if (!r.ok) {
        flash('err', j?.detail || j?.error || 'Could not open the duel.');
      } else {
        flash('ok', p7ArenaPosted(pickFee));
        window.dispatchEvent(new Event(WALLET_REFRESH_EVENT));
        await refreshAll();
      }
    } catch {
      flash('err', 'Network error opening the duel.');
    } finally {
      setCreating(false);
    }
  }

  // Quick Match: stake + instantly seat a House Rival, then go straight into
  // the venue — Triumph's "fire immediately" loop. The rival's score is
  // drawn server-side from the match seed when you submit, banded to your
  // own measured level in the mode.
  async function quickMatch() {
    if (!pickMode || pickFee <= 0) return;
    if (!canAfford) {
      flash('err', 'Not enough Lab Credits for that entry yet.');
      return;
    }
    setQuickMatching(true);
    try {
      const r = await fetch('/api/arena/quick-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: pickMode, feeLc: pickFee }),
      });
      const j = await r.json();
      if (!r.ok) {
        flash('err', j?.detail || j?.error || 'Could not start a quick match.');
        setQuickMatching(false);
      } else {
        flash('ok', p7ArenaRivalAccepts(j.rival?.name ?? 'A House Rival', pickFee));
        window.dispatchEvent(new Event(WALLET_REFRESH_EVENT));
        // Straight into the venue — the duel is already live.
        window.location.href = `${j.href}?arena=${j.matchId}`;
      }
    } catch {
      flash('err', 'Network error starting the quick match.');
      setQuickMatching(false);
    }
  }

  async function joinDuel(d: OpenDuel) {
    if (balance < d.feeLc) {
      flash('err', 'Not enough Lab Credits to join that duel.');
      return;
    }
    setBusyId(d.id);
    try {
      const r = await fetch('/api/arena/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ matchId: d.id }),
      });
      const j = await r.json();
      if (!r.ok) {
        flash('err', j?.detail || j?.error || 'Could not join the duel.');
      } else {
        flash('ok', 'Joined! Head to the venue and play your round.');
        window.dispatchEvent(new Event(WALLET_REFRESH_EVENT));
        await refreshAll();
      }
    } catch {
      flash('err', 'Network error joining the duel.');
    } finally {
      setBusyId(null);
    }
  }

  async function cancelDuel(d: MyDuel) {
    setBusyId(d.id);
    try {
      const r = await fetch('/api/arena/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ matchId: d.id }),
      });
      const j = await r.json();
      if (!r.ok) {
        flash('err', j?.detail || j?.error || 'Could not cancel the duel.');
      } else {
        flash('ok', 'Duel canceled — your entry was refunded.');
        window.dispatchEvent(new Event(WALLET_REFRESH_EVENT));
        await refreshAll();
      }
    } catch {
      flash('err', 'Network error cancelling the duel.');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="mt-10 flex items-center justify-center gap-2 font-mono text-sm text-fel-white-50">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading Practice Duels…
      </div>
    );
  }

  return (
    <div {...p7ReadableProps('arena', '/arena')} className="mt-6 space-y-8">
      {/* Balance + rake banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-fel-crimson/25 bg-gradient-to-r from-fel-crimson/10 to-transparent px-5 py-4">
        <div className="flex items-center gap-3">
          <Swords className="h-6 w-6 text-fel-crimson" />
          <div>
            {/* LANG-PASS B12 (owner 2026-12-17): stake words softened: "Your War Chest", "LC staked", "on the line", "INSUFFICIENT LC" */}
            <div className="fel-heading text-base font-bold text-white">Your Lab Credits</div>
            <div className="font-mono text-[12px] text-fel-white-50">
              {p7Copy(`House fee ${rakePercent}% per settled prize`, `House rake ${rakePercent}% per settled pot`)} &middot; ties fully refunded
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-fel-gold/40 px-3 py-1.5 font-mono text-sm text-fel-gold">
          <Coins className="h-4 w-4" />
          {balance.toLocaleString('en-US')} {p7CurrencyUnit()}
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-lg border px-4 py-2.5 font-mono text-xs ${
            notice.kind === 'err'
              ? 'border-fel-crimson/40 bg-fel-crimson/10 text-fel-crimson'
              : 'border-fel-emerald/40 bg-fel-emerald/10 text-fel-emerald'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Create a duel */}
      <section className="fel-card rounded-xl border border-fel-wire-10 bg-[#0B0B0F] p-5">
        <div className="flex items-center gap-2">
          <Plus className="h-5 w-5 text-fel-cyan" />
          <h2 className="fel-heading text-xl font-bold text-white">POST A DUEL</h2>
        </div>

        <div className="mt-4">
          <div className="font-mono text-[12px] uppercase tracking-wider text-fel-white-50">Choose your duel</div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {config?.modes.map((m) => (
              <button
                key={m.key}
                onClick={() => setPickMode(m.key)}
                className={`rounded-lg border px-3 py-2 text-left transition-all ${
                  pickMode === m.key
                    ? 'border-fel-cyan bg-fel-cyan/10 text-white'
                    : 'border-fel-wire-10 bg-white/[0.02] text-fel-white-60 hover:border-fel-wire-25'
                }`}
              >
                <div className="font-mono text-xs font-bold">{m.name}</div>
                <div className="truncate font-mono text-[12px] text-fel-white-50">{m.venue}</div>
              </button>
            ))}
          </div>
          {/* MUSIC-SUITE P1 (2026-09-25, owner decision #9: "pause staking both now"): the paused modes are named here so a
              player looking for them reads why they are missing. Free play is open; a duel already running still plays. */}
          {(config?.pausedModes?.length ?? 0) > 0 && (
            <p className="mt-2 font-mono text-[12px] leading-relaxed text-fel-white-50">
              Staking paused: {config!.pausedModes!.map((p) => p.name).join(', ')} &mdash; while their duels are made
              fair. Free play is open, and a duel you already have still plays and settles.
            </p>
          )}
          {/* MUSIC-SUITE P6 (2026-09-26, owner decisions #12 and #29): music is staked again, on the match's house beat
              with one attempt — said here before anything is staked, and by the room again before its count-in. */}
          {pickMode === 'music' && (
            <p className="mt-2 font-mono text-[12px] leading-relaxed text-fel-cyan/70">
              Groove Academy duels: {HOUSE_ARENA_RULES}
            </p>
          )}
        </div>

        <div className="mt-5">
          <div className="font-mono text-[12px] uppercase tracking-wider text-fel-white-50">Entry (Lab Credits)</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {config?.feeTiers.map((fee) => {
              const affordable = balance >= fee;
              return (
                <button
                  key={fee}
                  onClick={() => setPickFee(fee)}
                  disabled={!affordable}
                  className={`rounded-lg border px-4 py-2 font-mono text-sm transition-all ${
                    pickFee === fee
                      ? 'border-fel-gold bg-fel-gold/10 text-fel-gold'
                      : affordable
                        ? 'border-fel-wire-10 bg-white/[0.02] text-fel-white-70 hover:border-fel-gold/40'
                        : 'cursor-not-allowed border-fel-wire-5 bg-white/[0.01] text-fel-white-50'
                  }`}
                >
                  {fee} {p7CurrencyUnit()}
                </button>
              );
            })}
          </div>
        </div>

        {preview && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg border border-fel-wire-5 bg-white/[0.02] px-4 py-3 font-mono text-xs">
            <span className="text-fel-white-50">
              {p7Copy('Total prize', 'Total pot')} <span className="text-white">{preview.pot} {p7CurrencyUnit()}</span>
            </span>
            <span className="text-fel-white-50">
              Winner takes <span className="text-fel-emerald">{preview.payout} {p7CurrencyUnit()}</span>
            </span>
            <span className="text-fel-white-50">
              {p7Copy('House fee', 'Rake')} <span className="text-fel-white-60">{preview.rake} {p7CurrencyUnit()}</span>
            </span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            onClick={quickMatch}
            disabled={quickMatching || creating || !pickMode || pickFee <= 0 || !canAfford}
            className="inline-flex items-center gap-2 rounded-lg bg-fel-emerald px-5 py-2.5 font-mono text-sm font-bold text-black transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {quickMatching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
            {canAfford || pickFee <= 0 ? 'QUICK MATCH — PLAY NOW' : p7Copy('NOT ENOUGH LAB CREDITS YET', 'NOT ENOUGH LC YET')}
          </button>
          <button
            onClick={createDuel}
            disabled={creating || quickMatching || !pickMode || pickFee <= 0 || !canAfford}
            className="inline-flex items-center gap-2 rounded-lg bg-fel-crimson px-5 py-2.5 font-mono text-sm font-bold text-white transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
            {canAfford || pickFee <= 0 ? 'ENTER & POST DUEL' : p7Copy('NOT ENOUGH LAB CREDITS YET', 'NOT ENOUGH LC YET')}
          </button>
        </div>
        <p className="mt-2 max-w-xl font-mono text-[12px] leading-relaxed text-fel-white-50">
          QUICK MATCH seats a House Rival instantly — a simulated athlete whose
          score is drawn from the match seed, banded to your own recent form in
          the mode. ENTER &amp; POST waits for a human challenger.
        </p>
      </section>

      {/* Open duels */}
      <section>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-fel-cyan" />
            <h2 className="fel-heading text-xl font-bold text-white">OPEN CHALLENGES</h2>
            <span className="font-mono text-xs text-fel-white-50">{open.length}</span>
          </div>
          <button
            onClick={refreshAll}
            className="inline-flex items-center gap-1.5 rounded-md border border-fel-wire-10 px-2.5 py-1 font-mono text-[12px] text-fel-white-50 transition-colors hover:border-fel-cyan/40 hover:text-fel-cyan"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
            REFRESH
          </button>
        </div>

        {open.length === 0 ? (
          isP7ClearResultsEmptyOn() ? (
            <div className="mt-3">
              <EmptyStateCard
                testId="p7-arena-empty"
                title="No open duels right now"
                body="Nobody has posted a duel yet. Start a quick match or post the first duel above."
                ctaLabel="Play a free game"
                ctaHref="/play"
              />
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-dashed border-fel-wire-10 px-5 py-8 text-center font-mono text-xs text-fel-white-50">
              No open duels right now. Post one above and be the first on the board.
            </div>
          )
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {open.map((d) => {
              const pv = potPreview(d.feeLc, d.rakePercent);
              return (
                <motion.div
                  key={d.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="fel-card flex items-center justify-between rounded-xl border border-fel-wire-10 bg-[#0B0B0F] px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="fel-heading text-sm font-bold text-white">{d.name}</div>
                    <div className="truncate font-mono text-[12px] text-fel-white-50">
                      by {d.creator ?? 'Athlete'} &middot; winner takes{' '}
                      <span className="text-fel-emerald">{pv.payout} {p7CurrencyUnit()}</span>
                    </div>
                  </div>
                  <div className="ml-3 flex flex-col items-end gap-1.5">
                    <span className="font-mono text-xs text-fel-gold">{d.feeLc} {p7CurrencyUnit()}</span>
                    <button
                      onClick={() => joinDuel(d)}
                      disabled={busyId === d.id || balance < d.feeLc}
                      className="inline-flex items-center gap-1.5 rounded-md bg-fel-cyan px-3 py-1.5 font-mono text-[12px] font-bold text-black transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {busyId === d.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Swords className="h-3 w-3" />}
                      {balance < d.feeLc ? p7Copy('NEED LAB CREDITS', 'NEED LC') : 'ACCEPT'}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* My duels */}
      <section>
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-fel-gold" />
          <h2 className="fel-heading text-xl font-bold text-white">MY DUELS</h2>
          <span className="font-mono text-xs text-fel-white-50">{mine.length}</span>
        </div>

        {mine.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-fel-wire-10 px-5 py-8 text-center font-mono text-xs text-fel-white-50">
            You haven&rsquo;t entered any duels yet.
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {mine.map((d) => {
              const { meta, playable, left } = duelRowView(d);
              const settled = d.status === 'SETTLED';
              const pv = potPreview(d.feeLc, d.rakePercent);
              return (
                <div
                  key={d.id}
                  className="fel-card rounded-xl border border-fel-wire-10 bg-[#0B0B0F] px-4 py-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="fel-heading text-sm font-bold text-white">{d.name}</span>
                        <span
                          className="rounded px-1.5 py-0.5 font-mono text-[12px]"
                          style={{ color: meta.color, backgroundColor: `${meta.color}18` }}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[12px] text-fel-white-50">
                        vs {d.opponent ?? 'awaiting challenger'}
                        {d.ghost && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-fel-cyan/10 px-1 py-px align-middle text-[12px] text-fel-cyan">
                            <Bot className="h-2.5 w-2.5" /> HOUSE
                          </span>
                        )}
                        {' '}&middot; {d.feeLc} {p7Copy('Lab Credits entry', 'LC stake')}
                        {settled && (
                          <>
                            {' '}
                            &middot;{' '}
                            {d.iWon ? (
                              <span className="text-fel-emerald">you won +{pv.payout} {p7CurrencyUnit()}</span>
                            ) : (
                              <span className="text-fel-crimson">you lost</span>
                            )}
                          </>
                        )}
                        {d.status === 'VOIDED' && <span className="text-fel-violet-text"> &middot; refunded</span>}
                        {left && <span className="text-fel-white-50"> &middot; {left}</span>}
                      </div>
                      {/* MUSIC-SUITE P6 (owner decision #30): what an expiry did, in words */}
                      {d.expired === 'refunded' && (
                        <div className="mt-1 font-mono text-[12px] text-fel-violet-text">
                          {p7Copy(`Nobody played before the deadline — your ${d.feeLc} Lab Credits entry came back in full.`, `Nobody played before the deadline — your ${d.feeLc} LC stake came back in full.`)}
                        </div>
                      )}
                      {d.expired === 'won_by_forfeit' && (
                        <div className="mt-1 font-mono text-[12px] text-fel-emerald/80">
                          {d.opponent ?? 'Your opponent'} didn&rsquo;t play before the deadline — {p7Copy('you won the prize because they did not play.', 'you took the pot by forfeit.')}
                        </div>
                      )}
                      {d.expired === 'lost_by_forfeit' && (
                        <div className="mt-1 font-mono text-[12px] text-fel-crimson">
                          {/* MUSIC-SUITE P6 FIX PASS: a Quick Match nobody played goes to the house (arena-reclaim GHOST_UNPLAYED) */}
                          {d.ghost
                            ? (isP7PlainWordsOn() ? <>You did not play before the deadline — the {d.feeLc} Lab Credits entry expired.</> : <>You didn’t play before the deadline — the {d.feeLc} LC stake went to the house.</>)
                            : <>{p7Copy(`You did not play before the deadline — ${d.opponent ?? 'your opponent'} played and won the prize.`, `You didn’t play before the deadline — ${d.opponent ?? 'your opponent'} played and took the pot by forfeit.`)}</>}
                        </div>
                      )}
                      {(d.expired === 'won_at_deadline' || d.expired === 'lost_at_deadline') && (
                        <div className={`mt-1 font-mono text-[12px] ${d.expired === 'won_at_deadline' ? 'text-fel-emerald/80' : 'text-fel-crimson/80'}`}>
                          Settled at the deadline on the set you played (it was never posted) — you {d.expired === 'won_at_deadline' ? 'won' : 'lost'}.
                        </div>
                      )}
                      {d.status === 'ACTIVE' && !d.mySubmitted && d.musicAttempt && !d.pastExpiry && (
                        <div className="mt-1 font-mono text-[12px] text-fel-gold/80">
                          {d.musicAttempt === 'finished'
                            ? 'Your set is played but its score never reached Practice Duels — PLAY posts it.'
                            : 'Your one attempt was started and left — it scores 0. PLAY posts it now; otherwise it counts at the deadline.'}
                        </div>
                      )}
                      {d.pastExpiry && !d.expired && (
                        <div className="mt-1 font-mono text-[12px] text-fel-white-50">
                          {p7Copy("This duel passed its deadline and can't be played. Unplayed entries are refunded; a side that played wins automatically.", "This duel passed its deadline and can't be played. Unplayed stakes are refunded; a side that played wins by forfeit.")}
                        </div>
                      )}
                      {d.unlistedMode && (d.status === 'ACTIVE' || d.status === 'WAITING') && !d.pastExpiry && (
                        <div className="mt-1 font-mono text-[12px] text-fel-gold/80">
                          {d.name} is parked right now, so PLAY is hidden instead of sending you to a redirect. Waiting duels can still be cancelled; live duels settle when the Practice Duels deadline runs.
                        </div>
                      )}
                      {(d.myScore !== null || d.oppScore !== null || d.oppSubmitted) && (
                        <div className="mt-1 font-mono text-[12px] text-fel-white-55">
                          You{' '}
                          <span className="text-white">{d.myScore ?? '—'}</span> &middot; Opponent{' '}
                          {/* HOTFIX (2026-09-24): their score is held back until you post yours — say that they posted */}
                          <span className="text-white">{d.oppScore ?? (d.oppSubmitted ? 'posted — shown once you post' : '—')}</span>
                        </div>
                      )}
                      {/* MUSIC-SUITE P1 (2026-09-25): nobody can accept a posted duel on a paused mode, so its creator is
                          told the way out — CANCEL refunds the stake in full (/api/arena/cancel has no mode check). */}
                      {d.stakingPaused && d.status === 'WAITING' && d.role === 'p1' && (
                        <div className="mt-1 font-mono text-[12px] text-fel-gold/80">
                          {p7Copy(`New entries on ${d.name} are paused, so nobody can accept this duel. Cancel it to get your ${d.feeLc} Lab Credits back.`, `Staking on ${d.name} is paused, so nobody can accept this duel. Cancel it to get your ${d.feeLc} LC back.`)}
                        </div>
                      )}
                      {/* WHAT THEY THREW, not just what it added up to. Only rendered when a card exists —
                          an older duel has none and keeps exactly the line above. */}
                      {Boolean(d.myCard || d.oppCard) && (
                        <div className="mt-2">
                          <DuelCards
                            myScore={d.myScore}
                            oppScore={d.oppScore}
                            myCard={d.myCard}
                            oppCard={d.oppCard}
                            oppCardLocked={d.oppCardLocked !== false && !d.oppCard}
                            oppName={d.opponent ?? undefined}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      {playable && (
                        <Link
                          href={`${d.href}?arena=${d.id}`}
                          className="inline-flex items-center gap-1.5 rounded-md bg-fel-emerald px-3 py-1.5 font-mono text-[12px] font-bold text-black transition-transform active:scale-95"
                        >
                          <Play className="h-3 w-3" />
                          PLAY
                        </Link>
                      )}
                      {d.status === 'ACTIVE' && d.mySubmitted && !d.pastExpiry && (
                        <span className="inline-flex items-center gap-1 font-mono text-[12px] text-fel-white-50">
                          <Clock className="h-3 w-3" />
                          awaiting opponent
                        </span>
                      )}
                      {/* MUSIC-SUITE P6: kept on a WAITING duel past its deadline — cancel refunds it exactly as the sweep would
                          (the same ledger key, so the two can never both pay). */}
                      {d.status === 'WAITING' && d.role === 'p1' && (
                        <button
                          onClick={() => cancelDuel(d)}
                          disabled={busyId === d.id}
                          className="inline-flex items-center gap-1 rounded-md border border-fel-wire-10 px-2.5 py-1.5 font-mono text-[12px] text-fel-white-50 transition-colors hover:border-fel-crimson/50 hover:text-fel-crimson disabled:opacity-40"
                        >
                          {busyId === d.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}
                          CANCEL
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Fair-play footnote */}
      {/* HOTFIX (2026-09-24): this promised "the identical seeded challenge" — no mode reads the match seed, so each
          athlete plays their own run of the mode. It now says that, and what the server does check: a mode's limit is
          the most its rules can award, or — for a mode with no maximum (a combo, endless waves) — the Arena's own limit
          (lib/arena-score-integrity.ts BOUND_MARGIN × a flawless run), never a claim that the score was impossible. */}
      <div className="flex items-start gap-2 rounded-lg border border-fel-wire-5 bg-white/[0.02] px-4 py-3 font-mono text-[12px] text-fel-white-50">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fel-emerald" />
        <span>
          Lab Credits are an in-app skill currency with no cash value and cannot be
          purchased. Practice Duels is a game of skill &mdash; both athletes play the
          same mode, each on their own run (the runs are not seeded alike), and the
          higher score wins. A score above a mode&apos;s limit is refused, never
          settled: the limit is the most its rules can award or, for an open-ended
          mode, the Practice Duels limit &mdash; twice a flawless run of the mode&apos;s
          length (30 minutes where it has no clock). Duels labelled
          HOUSE are played against simulated athletes whose scores are drawn from
          the match seed, banded to your own recent form &mdash; never from your
          submitted score.
        </span>
      </div>
    </div>
  );
}
