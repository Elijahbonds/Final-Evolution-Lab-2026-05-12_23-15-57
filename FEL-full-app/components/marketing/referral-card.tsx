'use client';

/**
 * components/marketing/referral-card.tsx — the athlete's viral share card.
 * Fetches /api/marketing/referral (lazily mints the code), shows the share
 * link + live stats, and copies the link to the clipboard. Lab Credits and a cosmetic are earned
 * when a referred friend registers (LANG-PASS B14, owner 2026-10-20; shards before).
 */

import { useEffect, useState } from 'react';
import { Copy, Check, Gift, Users, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { TYPE } from '@/lib/design/type';
import { REFERRAL_SIGNUP_LC_AMOUNT } from '@/lib/marketing/referral-core';

const referralLcLine = () => (REFERRAL_SIGNUP_LC_AMOUNT > 0 ? `${REFERRAL_SIGNUP_LC_AMOUNT} Lab Credits` : 'Lab Credits');

interface Stats {
  code: string | null;
  clicks: number;
  signups: number;
  conversions: number;
  shardsEarned: number;
  lcEarned?: number;
}

export function ReferralCard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    setOrigin(typeof window !== 'undefined' ? window.location.origin : '');
    let alive = true;
    fetch('/api/marketing/referral')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && d) setStats(d); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const link = stats?.code ? `${origin}/?ref=${stats.code}` : '';

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success('Share link copied — send it to a friend!');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Could not copy. Long-press the link to copy it.');
    }
  };

  return (
    <div className="mx-auto mt-6 max-w-[680px] rounded-2xl border border-fel-violet/25 bg-fel-violet/[0.06] p-5">
      <div className="flex items-center gap-2">
        <Gift className="h-5 w-5 stroke-fel-violet" />
        <h3 className="fel-heading text-lg font-bold text-white">Share the game, earn rewards</h3>
      </div>
      {/* LANG-PASS B14: was "Invite & earn shards … the currency you can't buy" (shards can be bought where the store is open) */}
      <p className={`mt-1 ${TYPE.body} text-white/60`}>
        Share your link. When a friend makes an account, you earn{' '}
        <span className="font-semibold text-fel-cyan">{referralLcLine()}</span>, plus a cosmetic the first time.
      </p>
      <p className={`mt-2 ${TYPE.small} text-white/60`} data-invite-adults>
        Invites are for adults 18+
      </p>

      <div className="mt-4 flex items-stretch gap-2">
        <div className="flex-1 truncate rounded-xl border border-fel-wire-10 bg-fel-backdrop-40 px-4 py-3 font-mono text-sm text-fel-white-80">
          {link || 'Generating your link…'}
        </div>
        <button
          onClick={copy}
          disabled={!link}
          // SCREEN-FIXES (2026-11-10): the same fill as "Save card" (white on #A855F7 was 3.96:1; on #9333EA, 5.38:1)
          className="inline-flex items-center gap-2 rounded-xl bg-[#9333EA] px-4 py-3 font-semibold text-white transition-transform hover:scale-[1.03] disabled:bg-fel-wash-10 disabled:text-fel-white-75 disabled:hover:scale-100"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat icon={<Users className="h-4 w-4" />} label="Signups" value={stats?.signups ?? 0} color="#00E5FF" />
        <Stat icon={<Check className="h-4 w-4" />} label="Converted" value={stats?.conversions ?? 0} color="#00FF9D" />
        <Stat icon={<Sparkles className="h-4 w-4" />} label="LC earned" value={stats?.lcEarned ?? 0} color="#00E5FF" />
      </div>
      {(stats?.shardsEarned ?? 0) > 0 && (
        <p className={`mt-2 ${TYPE.small} text-white/50`}>Plus {stats!.shardsEarned} shards from earlier invites.</p>
      )}
    </div>
  );
}

function Stat({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) {
  return (
    <div className="rounded-xl border border-fel-wire-10 bg-fel-backdrop-30 p-3 text-center">
      <div className="flex items-center justify-center gap-1" style={{ color }}>
        {icon}
        <span className="text-xl font-black">{value}</span>
      </div>
      <div className="mt-1 font-mono text-[12px] uppercase tracking-wider text-fel-white-50">{label}</div>
    </div>
  );
}
