'use client';
// What the body rating adds to this run, under START on the 1v1 and 3v3 card (prq.casualOn, or the owner's one-visit try). The words come from
// the run itself (lib/babylon/hoops/ratedPlay.ts), which has loaded by the time START is drawn. Nothing said: nothing drawn, as at 0.
import { useSyncExternalStore } from 'react';
import { onLine, saidLine } from '@/lib/prq-real/casual';

export function BodyLine() {
  const line = useSyncExternalStore(onLine, saidLine, () => null);
  return line ? <p data-body-line className="mx-auto max-w-[20rem] text-center text-[14px] leading-snug text-fel-white-85">{line}</p> : null;
}
