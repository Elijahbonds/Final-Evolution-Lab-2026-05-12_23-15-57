'use client';

// The lane page (SCREEN-SHIP A3-4, A4-3; SCREEN-FIX), in this order: (1) the lane's header card, in the results' card
// style; (2) "Your top flag: <flag>, so start with <Lane>" (or the win line on a clean screen); (3) one free sample
// drill, its cue marked "Early version"; (4) on the dunking lane only, the "Build my Dunk Program" link (NP-1: no placeholder block); then a visible "Back to my results".
//
// SAVES NOTHING and SENDS NOTHING: no email box, no form, no fetch, no localStorage, IndexedDB or cookie. The
// flag is read from this tab's sessionStorage; the URL carries only the lane. A tab without a result shows "Your results
// aren't saved. Run the screen again" (no fallback lane); a lane that is not the result's own goes to the result's.
//
// UNDER 18 (Cyber 3; SCREEN-FIX-2: 13–17 too): a tab whose age answer is under 18 or "rather not say" sees "Have a
// parent open this" here, even when the address was typed in: no lane, no link out.
//
// NO SIGN-UP, FOR ANY FLAG VALUE (SCREEN-FIX-2 item 4): the "Sign-up opens here later." placeholder is gone and this
// page no longer reads NEXT_PUBLIC_PROGRAM_SIGNUP_ENABLED, until the email waitlist can save safely.
// "Not a medical exam" shows ONCE on every version of this page (S-13): DISCLAIMER, then the stop line.
import { useEffect, useState } from 'react';
import { notice } from '@/lib/every-screen/notices';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Dumbbell } from 'lucide-react';
import { checkById } from '@/lib/screen/PROPOSED-thresholds';
import { LANES, sampleDrill, type LaneSlug } from '@/lib/screen/PROPOSED-program-lanes';
import { linksAllowed, strictestAge, type AgeBand } from '@/lib/screen/age';
import { readAge, recall, tabStorage } from '@/lib/screen/store';
import type { ScreenSummary } from '@/lib/screen/checks';
import { RESULTS_PATH, programPath } from '@/lib/screen/routes';
import { WEEK1_DUNK_DAYS, WEEK1_END_SET, WEEK1_EXIT, WEEK1_TITLE } from '@/lib/screen/week1-dunk';
import { BACK_TO_RESULTS, DISCLAIMER, NO_PICK_LINE, WIN_LINE } from '@/lib/screen/copy';
import { NotSavedCard } from '@/app/play/mirror/assess/_components/not-saved';
import { BandChip, EarlyTag, ParentCard, PreviewLabel, ScreenFrame, StepCard, StopLine, quietBtn } from '@/app/play/mirror/assess/_components/screen-ui';

/** What the page read from the tab: the result (or none) and the tab's age answer (or none). */
export type LaneState = { s: ScreenSummary | null; age: AgeBand | null } | 'reading';

export function ProgramLane({ lane, dunkHref = null }: { lane: LaneSlug; dunkHref?: string | null }) {
  const router = useRouter();
  const [state, setState] = useState<LaneState>('reading');
  useEffect(() => {
    const tab = tabStorage();
    const r = recall(tab);
    const age = strictestAge(readAge(tab), r?.gate.ageBand);
    if (linksAllowed(age) && r && r.summary.lane && r.summary.lane !== lane) { router.replace(programPath(r.summary.lane)); return; }
    setState({ s: r ? r.summary : null, age });
  }, [lane, router]);

  return (
    <ScreenFrame back={RESULTS_PATH} title="Your Dunk Program">
      <ProgramLaneView lane={lane} state={state} dunkHref={dunkHref} />
    </ScreenFrame>
  );
}

/** The page's body for what the tab holds. Pure: the tests render it for every age answer. */
export function ProgramLaneView({ lane, state, dunkHref = null }: { lane: LaneSlug; state: LaneState; dunkHref?: string | null }) {
  if (state === 'reading') return <StepCard testId="reading"><p className="text-fel-white-60">Reading your results…</p></StepCard>;
  if (state.age && !linksAllowed(state.age)) {
    return (
      <div data-parent-view className="space-y-3">
        <div className="space-y-1">
          <p {...notice('medical')} className="text-[16px] text-fel-white-60">{DISCLAIMER}</p>
          <StopLine />
        </div>
        <ParentCard />
        <Link href={RESULTS_PATH} prefetch={false} data-back-to-results className={quietBtn}>{BACK_TO_RESULTS}</Link>
      </div>
    );
  }
  if (!state.s) return <NotSavedCard />;
  return <LaneBody lane={lane} s={state.s} dunkHref={dunkHref} />;
}

export function LaneBody({ lane, s, dunkHref = null }: { lane: LaneSlug; s: ScreenSummary; dunkHref?: string | null }) {
  const L = LANES[lane];
  if (!s.lane) {
    return (
      <StepCard testId="no-pick">
        <p {...notice('medical')} className="text-[16px] text-fel-white-60">{DISCLAIMER}</p>
        <StopLine className="mt-1 text-[16px] text-fel-white-70" />
        <p className="mt-3 text-[16px] leading-snug text-fel-white-80">Your screen was not finished, so there is no program pick yet. {NO_PICK_LINE}</p>
        <Link href={RESULTS_PATH} prefetch={false} data-back-to-results className={`${quietBtn} mt-4`}>{BACK_TO_RESULTS}</Link>
      </StepCard>
    );
  }
  const flag = s.topFlag ? checkById(s.topFlag) : null;
  const band = s.topFlag ? s.checks.find((c) => c.id === s.topFlag)?.band ?? null : 'green';
  const drill = sampleDrill(lane, s.topFlag);
  return (
    <div data-lane-page={lane} className="space-y-3">
      <div className="space-y-1">
        <p {...notice('medical')} className="text-[16px] text-fel-white-60">{DISCLAIMER}</p>
        <StopLine />
      </div>
      <section data-lane-header className="rounded-3xl border border-fel-cyan/30 bg-fel-cyan/[0.05] p-4">
        <div className="flex items-center gap-2 text-fel-cyan"><Dumbbell aria-hidden className="h-5 w-5" /><span className="text-[16px] font-bold uppercase tracking-[0.16em]">Program lane</span></div>
        <h2 className="mt-1 text-[22px] font-black leading-tight">{L.name}</h2>
        <div className="mt-1.5"><BandChip band={band} /></div>
      </section>
      <p data-top-flag className="px-1 text-[16px] font-bold leading-snug">
        {flag ? `Your top flag: ${flag.name.toLowerCase()}, so start with ${L.name}.` : WIN_LINE}
      </p>
      <section data-sample-drill className="rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-4">
        <p className="text-[16px] font-bold uppercase tracking-[0.14em] text-fel-white-55">Free sample drill</p>
        <p className="mt-1 text-[16px] leading-snug">{drill.cue}<EarlyTag /></p>
        <div className="mt-2"><PreviewLabel /></div>
      </section>
      {/* MIRROR step 3: week 1 of the base weeks as day cards, dunking lane only (adults: kids never reach LaneBody) */}
      {lane === 'dunking' ? <Week1Cards /> : null}
      {/* NP-1: no placeholder block. The Dunk Program link shows only where it is built (the dunking lane). */}
      {dunkHref && lane === 'dunking' ? (
        <section data-build-dunk-section className="rounded-2xl border border-fel-wire-20 p-4">
          <a href={dunkHref} data-build-dunk>Build my Dunk Program</a>
        </section>
      ) : null}
      <Link href={RESULTS_PATH} prefetch={false} data-back-to-results className={quietBtn}>{BACK_TO_RESULTS}</Link>
    </div>
  );
}

/** Week 1 of the Dunking & Plyometrics base weeks (lib/screen/week1-dunk.ts): seven day cards, nothing read or saved. */
export function Week1Cards() {
  return (
    <section data-week1 className="space-y-2">
      <h2 className="px-1 text-[16px] font-bold uppercase tracking-[0.14em] text-fel-white-60">{WEEK1_TITLE}</h2>
      <ol className="space-y-2">
        {WEEK1_DUNK_DAYS.map((d) => (
          <li key={d.day} data-week1-day={d.day} data-week1-kind={d.kind} className="rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-3.5">
            <p className="text-[16px] font-black leading-snug">{d.day} · {d.title}</p>
            {d.blocks.length ? (
              <ul className="mt-1 space-y-1">
                {d.blocks.map((b, i) => (
                  <li key={`${i}-${b.name}`} className="text-[16px] leading-snug text-fel-white-85"><b>{b.name}:</b> {b.what}</li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
      <p data-week1-end-set className="px-1 text-[16px] leading-snug text-fel-white-75">{WEEK1_END_SET}</p>
      <p data-week1-exit className="px-1 text-[16px] leading-snug text-fel-white-75">{WEEK1_EXIT}</p>
    </section>
  );
}
