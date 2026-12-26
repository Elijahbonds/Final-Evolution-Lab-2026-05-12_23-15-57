'use client';
// THE WAITING AND FAILURE SCREENS (docs/QUALITY-PLAN.md Q10, 2026-12-26). 201 pages had no shared screen for either: a
// slow page was a blank, and a crash outside /play replaced the whole app with the root crash screen.
//   LoadingScreen  the page's shape while it loads (the kit's skeletons in the page column), so the arrival shifts nothing
//   ErrorScreen    plain words, RETRY, and a way home. No error text, no stack, no code: those go to the crash log
//                  (reportCrash), never to the player.
// The words are the ones the crash screen already says (components/reliability/global-error-boundary.tsx), so there is
// one voice for "something went wrong" and no new line to approve.
import { useEffect } from 'react';
import { Chip } from './chip';
import { PrimaryCta } from './primary-cta';
import { Skeleton, SkeletonGroup } from './skeleton';
import { Title } from './title';
import { TYPE } from '@/lib/design/type';
import { GENERIC_CRASH_COPY, reportCrash } from '@/components/reliability/global-error-boundary';

export const ERROR_TITLE = "That one's on us";
export const ERROR_RETRY = 'Retry';
export const ERROR_HOME = 'Back to hub';

export function LoadingScreen({ rows = 3 }: { rows?: number }) {
  return (
    <main data-fel-loading className="relative mx-auto min-h-[70vh] max-w-[1080px] px-5 pb-28 pt-8 md:pt-10">
      <SkeletonGroup className="flex flex-col gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton shape="title" className="mb-5 max-w-xs" />
        <Skeleton shape="block" />
        {Array.from({ length: rows }, (_, i) => <Skeleton key={i} shape="row" />)}
      </SkeletonGroup>
    </main>
  );
}

export function ErrorScreen({
  error, reset, line = GENERIC_CRASH_COPY, homeHref = '/', homeLabel = ERROR_HOME,
}: {
  /** never shown: sent to the crash log once */
  error?: Error & { digest?: string };
  /** Next's reset(); without it RETRY reloads the page */
  reset?: () => void;
  line?: string; homeHref?: string; homeLabel?: string;
}) {
  useEffect(() => { if (error) reportCrash(error, 'boundary'); }, [error]);
  return (
    <main data-fel-error role="alert" className="mx-auto flex min-h-[70vh] max-w-[1080px] flex-col items-center justify-center gap-3 px-5 pb-28 pt-8 text-center">
      <p className={`${TYPE.label} text-fel-cyan`}>Final Evolution</p>
      <Title>{ERROR_TITLE}</Title>
      <p className={`${TYPE.body} max-w-sm text-fel-soft`}>{line}</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <PrimaryCta testId="fel-error-retry" onClick={() => (reset ? reset() : location.reload())}>{ERROR_RETRY}</PrimaryCta>
        <Chip href={homeHref} testId="fel-error-home">{homeLabel}</Chip>
      </div>
    </main>
  );
}
