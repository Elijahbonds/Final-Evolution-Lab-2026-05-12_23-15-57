'use client';

// MirrorIntake — PASSION-3: the adult intake's client half (lib/coach/mirrorIntake.ts). It links to the existing Quick Screen
// and, after mount, reads THIS TAB'S result through the screen's own reader (lib/screen/store.ts recall, adults only).
// No request, no write, no camera here: the camera is the screen's, behind the screen's own consent.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { recall, tabStorage } from '@/lib/screen/store';
import { ASSESS_PATH } from '@/lib/screen/routes';
import { INTAKE_COPY as C, intakeNextStep, type IntakeNextStep } from '@/lib/coach/mirrorIntake';
import { Title } from '@/components/ui/fel/title';

export function MirrorIntake() {
  const [next, setNext] = useState<IntakeNextStep | null>(null);
  useEffect(() => { setNext(intakeNextStep(recall(tabStorage())?.summary ?? null)); }, []);
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 pb-28 text-white" data-mirror-intake="open">
      <Title>{C.heading}</Title>
      <p className="mt-2 text-[13.5px] leading-snug text-fel-white-70">{C.intro}</p>
      <p className="mt-2 text-[13.5px] leading-snug text-fel-white-70" data-intake-disclaimer>{C.disclaimer}</p>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-[12.5px] leading-snug text-fel-white-60">
        {C.howItWorks.map((l) => <li key={l}>{l}</li>)}
      </ul>
      {/* A plain anchor on purpose (Cyber F1): a full page load, so the screen gets its own headers (middleware.ts), not this page's. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href={ASSESS_PATH} data-intake-start className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-fel-cyan px-5 text-sm font-bold text-black">{C.start}</a>

      <section className="mt-6 rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-5" aria-live="polite" data-intake-next={next?.kind ?? 'reading'}>
        <h2 className="text-sm font-bold uppercase tracking-wide text-fel-white-80">{C.nextHeading}</h2>
        {next?.kind === 'none' && <p className="mt-2 text-[12.5px] text-fel-white-60">{C.noneYet}</p>}
        {next?.kind === 'retake' && <p className="mt-2 text-[12.5px] text-fel-white-60">{C.retake}</p>}
        {next?.kind === 'program' && (
          <p className="mt-2 text-[12.5px] text-fel-white-70">{C.programLine}{' '}
            <Link href={next.href} className="font-bold text-[#F5C518] underline" data-intake-program={next.lane}>{next.name}</Link>
          </p>
        )}
      </section>
      <p className="mt-4 text-[12px] leading-snug text-fel-white-50" data-intake-coach-preview>{C.coachPreview}</p>
    </div>
  );
}
