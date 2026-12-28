'use client';
// The branded failure screen for this part of the app (docs/QUALITY-PLAN.md Q10): plain words, a retry, a way home.
// The error itself goes to the crash log and is never shown.
import { ErrorScreen } from '@/components/ui/fel/page-states';

export default function SectionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen error={error} reset={reset} homeHref='/profile' homeLabel='Back to Profile' />;
}
