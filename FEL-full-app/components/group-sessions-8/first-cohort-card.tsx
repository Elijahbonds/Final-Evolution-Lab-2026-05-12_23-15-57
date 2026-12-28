import React from 'react';
import { firstCohortTemplate } from '@/lib/group-sessions-8/firstCohort';

export function FirstCohortCard() {
  const tpl = firstCohortTemplate();
  return (
    <section className="mt-6 rounded-2xl border border-[#00E5FF]/35 bg-[#0E131D] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#00E5FF]">First Cohort Preset</p>
        <span className="rounded-full border border-[#FFD700]/40 bg-[#FFD700]/10 px-2.5 py-0.5 text-xs font-semibold text-[#FFD700]">
          {tpl.ageRule}
        </span>
      </div>
      <h2 className="mt-1 text-lg font-bold">Create first cohort ({tpl.minSeats}–{tpl.maxSeats} adults)</h2>
      <p className="mt-1 text-sm text-white/80">
        {tpl.format} · {tpl.weeks} weeks · {tpl.sessionsPerWeek} sessions/week (Mon/Wed or Tue/Thu, 5–8 PM) · Drop-in $
        {(tpl.dropInCents / 100).toFixed(0)} · 8-pack ${(tpl.packageCents / 100).toFixed(0)}.
      </p>
      <p className="mt-2 text-xs text-white/70">{tpl.sessionFormat}</p>
      <p className="mt-2 text-xs text-white/60">{tpl.contact}</p>
    </section>
  );
}
