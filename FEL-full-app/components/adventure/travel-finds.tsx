'use client';
/** What you find while you travel (lane/travel, travel.finds): a short line when you take one, and the counts on the city's map. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { findNote, findsUi, NAMES, type FindsState } from '@/lib/adventure/travel/finds';

const useFinds = (): FindsState | null => useSyncExternalStore(findsUi.subscribe, findsUi.getSnapshot, () => null);
/** How long the line stays (ms). [TUNE] */
const NOTE_MS = 2600;

export function FindNote({ on }: { on: boolean }) {
  const last = useFinds()?.last ?? null, at = last?.at ?? 0;
  const [seen, setSeen] = useState(0);
  useEffect(() => { if (!at) return; const id = setTimeout(() => setSeen(at), NOTE_MS); return () => clearTimeout(id); }, [at]);
  if (!on || !last || seen === at) return null;
  return <p role="status" data-testid="travel-find-note" className="pointer-events-none absolute inset-x-4 top-[7.5rem] z-20 mx-auto w-fit max-w-sm rounded-2xl bg-fel-backdrop-75 px-4 py-2 text-center text-base font-bold text-white">{findNote(last)}</p>;
}

export function FindCounts() {
  const s = useFinds();
  if (!s || !s.counts.length) return null;
  return (
    <div data-testid="travel-find-counts" className="rounded-xl border border-fel-wire-20 bg-fel-wash-5 p-3 text-base">
      <p className="font-bold">{s.counts.map((c) => `${NAMES[c.kind].many} ${c.got} of ${c.of}`).join(' · ')}</p>
      {s.left.length > 0 && <p className="mt-1 text-sm text-fel-white-75">Still out there: {s.left.join(', ')}</p>}
    </div>
  );
}
