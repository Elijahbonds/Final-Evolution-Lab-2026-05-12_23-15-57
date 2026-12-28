import React from 'react';
import { firstCohortTemplate } from '@/lib/group-sessions-8/firstCohort';

export function FirstCohortCard() {
  const tpl = firstCohortTemplate();
  return (
    <section className="mt-6 rounded-2xl border border-fel-cyan/35 bg-fel-surface p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-fel-cyan">First Cohort Preset</p>
        <span className="rounded-full border border-fel-gold/40 bg-fel-gold/10 px-2.5 py-0.5 text-xs font-semibold text-fel-gold">
          {tpl.ageRule}
        </span>
      </div>
      <h2 className="mt-1 text-lg font-bold">Create first cohort ({tpl.minSeats}–{tpl.maxSeats} adults)</h2>
      <p className="mt-1 text-sm text-fel-white-80">
        {tpl.format} · {tpl.weeks} weeks · {tpl.sessionsPerWeek} sessions/week (Mon/Wed or Tue/Thu, 5–8 PM) · Drop-in $
        {(tpl.dropInCents / 100).toFixed(0)} · 8-pack ${(tpl.packageCents / 100).toFixed(0)}.
      </p>
      <p className="mt-2 text-xs text-fel-white-70">{tpl.sessionFormat}</p>
      <p className="mt-2 text-xs text-fel-white-60">{tpl.contact}</p>
    </section>
  );
}
