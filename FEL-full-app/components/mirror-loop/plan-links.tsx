'use client';

// quality pass 6, item #47: the plan tied to the last check, on Train. Behind mirrorLoop.planLinks (0 = nothing drawn, nothing
// asked for). For an adult with a kept Quick Screen result in this tab and a saved earlier one: each change with the plan block
// that targeted it, and the next focus with the block that works on it (or the line saying the coach decides).
//
// WHAT THE CLIENT SEES OF PLAN CHANGES: only what a coach approved. This panel shows the athlete's saved plan (GET
// /api/coach/me/today, their own) and nothing pending: suggestions are made for the coach (lib/mirror-loop/planLinks.ts
// suggestUpdates) and an athlete is only ever handed clientPlanView, which drops everything not approved.
import { useEffect, useState } from 'react';
import { readResult, tabStorage } from '@/lib/screen/store';
import { isKid } from '@/lib/screen/age';
import { loadLastAdultScreen, screenRunId } from '@/lib/privacy/screenHistoryClient';
import { revealRows, runFromSaved } from '@/lib/mirror-loop/rescreenReveal';
import { PLAN_COPY, clientPlanView, focusLinks, linkChanges, planRowsFromToday, suggestUpdates, type ChangeLink, type FocusLink } from '@/lib/mirror-loop/planLinks';
import { planLinksOn } from '@/lib/mirror-loop/switches';

export interface PlanLinksData { links: ChangeLink[]; focus: FocusLink[]; approved: string[] }

/** The panel's markup from its data (the tests render this). */
export function PlanLinksView({ data }: { data: PlanLinksData }) {
  const targeted = data.links.filter((l) => l.blocks.length > 0 && l.change.verdict !== 'focus');
  if (!targeted.length && !data.focus.length && !data.approved.length) return null;
  return (
    <section data-testid="plan-links" className="mb-6 rounded-2xl border border-fel-wire-10 bg-white/[0.03] px-4 py-4 text-white">
      <h2 className="text-[16px] font-bold">{PLAN_COPY.title}</h2>
      {targeted.length > 0 && (
        <ul className="mt-2 space-y-2">
          {targeted.map((l) => (
            <li key={l.change.id} data-plan-link={l.change.id} data-verdict={l.change.verdict} className="text-[16px] leading-snug">
              <b>{l.change.label}</b>
              {l.blocks.map((b) => <span key={b.blockId} className="block text-[14px] text-fel-white-75">{PLAN_COPY.targeted(b.blockLabel)} {b.exercises.join(', ')}</span>)}
            </li>
          ))}
        </ul>
      )}
      {data.focus.length > 0 && (
        <ul className="mt-3 space-y-2">
          {data.focus.map((f) => (
            <li key={f.measureId} data-plan-focus={f.measureId} className="text-[16px] leading-snug">
              <b>{f.label}</b><span className="block text-[14px] text-fel-white-75">{f.line}{f.block ? ` ${f.block.exercises.join(', ')}` : ''}</span>
            </li>
          ))}
        </ul>
      )}
      {data.approved.length > 0 && (
        <ul className="mt-3 space-y-1" data-plan-approved>
          {data.approved.map((line, i) => <li key={i} className="text-[14px] text-fel-white-85">{line} <span className="text-fel-white-55">({PLAN_COPY.approved})</span></li>)}
        </ul>
      )}
      <p className="mt-3 text-[14px] text-fel-white-65" data-plan-rewards>{PLAN_COPY.rewards}</p>
    </section>
  );
}

export function PlanLinksPanel({ fetchImpl }: { fetchImpl?: typeof fetch }) {
  const on = planLinksOn();
  const [data, setData] = useState<PlanLinksData | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void (async () => {
      const kept = readResult(tabStorage());
      if (!kept || isKid(kept.gate.ageBand)) return;           // adults with a kept result only
      const f = fetchImpl ?? fetch;
      const s = kept.summary;
      const last = await loadLastAdultScreen(screenRunId({ checks: s.checks.map((c) => ({ id: c.id, band: c.band })), flags: s.priorities, jumpBestIn: s.jumpBestIn }), f);
      const run = last ? runFromSaved(last.metrics, last.at) : null;
      if (!run) return;
      const today = await f('/api/coach/me/today', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const plan = planRowsFromToday(today);
      const links = linkChanges(revealRows(run, { checks: s.checks, jumpBestIn: s.jumpBestIn, trust: s.trust ?? null }), plan);
      // suggestions are drafted for the coach and start pending: the client view of them is empty until a coach approves one
      const approved = clientPlanView(suggestUpdates(links));
      if (live) setData({ links, focus: focusLinks(links, !!(today as { program?: unknown } | null)?.program), approved });
    })();
    return () => { live = false; };
  }, [on, fetchImpl]);
  if (!on || !data) return null;
  return <PlanLinksView data={data} />;
}
