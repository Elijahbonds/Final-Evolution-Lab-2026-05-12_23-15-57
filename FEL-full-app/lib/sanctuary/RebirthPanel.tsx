'use client';

// REBIRTH on the partner card (owner 2026-12-01, "Rebirth": "Yes, build it"; sanctuary.rebirthOn). What it takes, how far along the
// partner is, and a two-step press: "Start over…" (only when it qualifies) opens a warning that says plainly that the partner becomes a
// baby in the story too, and only "Yes, start over" does it. Never automatic. Plain words: the owner has not named rebirth.
// Presentational only: the mode decides and saves (lib/sanctuary/rebirth.ts).

import { useState } from 'react';
import { Check, Circle, RotateCcw } from 'lucide-react';
import type { RebirthView } from './rebirth';

export interface RebirthPanelProps {
  view: RebirthView;
  name: string;
  onConfirm: () => void;
  /** Tests only: start with the warning open. */
  asking?: boolean;
}

export function needLabel(n: RebirthView['needs'][number]): string {
  switch (n.id) {
    case 'stage': return 'Grown to its last stage';
    case 'days': return `${n.have} of ${n.need} days at its last stage`;
    case 'hearts': return `${n.have} of ${n.need} hearts`;
    case 'mood': return n.done ? 'Happy' : 'Happy (play and pet to cheer it up)';
    case 'care': return `Cared for on ${n.have} of the last 14 days (${n.need} needed)`;
  }
}

export function RebirthPanel({ view, name, onConfirm, asking: asking0 = false }: RebirthPanelProps) {
  const [asking, setAsking] = useState(asking0);
  return (
    <div data-testid="sanctuary-rebirth" className="mt-3 rounded-xl border border-white/10 p-3">
      <p className="font-bold">Start over as a baby</p>
      <p className="mt-1 text-sm text-white/75">
        A well-loved partner can begin life again as a baby. It keeps its name, its bond, its hearts and {view.keepPct}% of the
        strength it has gained, and grows up again with you.
      </p>
      {view.count > 0 && <p className="mt-1 text-sm text-white/75" data-testid="sanctuary-rebirth-count">Started over {view.count === 1 ? 'once' : `${view.count} times`}.</p>}
      <ul className="mt-2 space-y-1 text-sm">
        {view.needs.map((n) => (
          <li key={n.id} className={`flex items-center gap-2 ${n.done ? 'text-white' : 'text-white/60'}`} data-testid={`sanctuary-rebirth-need-${n.id}`} data-done={n.done}>
            {n.done ? <Check aria-hidden className="h-4 w-4 text-[#4ade80]" /> : <Circle aria-hidden className="h-4 w-4" />}
            <span>{needLabel(n)}</span><span className="sr-only">{n.done ? ' (done)' : ' (not yet)'}</span>
          </li>
        ))}
      </ul>
      {!asking && (
        <button type="button" data-testid="sanctuary-rebirth-start" disabled={!view.ok} onClick={() => setAsking(true)}
          className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-3 text-base font-bold disabled:opacity-40">
          <RotateCcw aria-hidden className="h-4 w-4" /> Start over…
        </button>
      )}
      {asking && view.ok && (
        <div role="alertdialog" aria-labelledby="sanctuary-rebirth-warn-title" aria-describedby="sanctuary-rebirth-warn-text" data-testid="sanctuary-rebirth-warning"
          className="mt-3 rounded-xl border border-[#facc15]/60 bg-[#facc15]/10 p-3">
          <p id="sanctuary-rebirth-warn-title" className="font-bold">Start {name} over as a baby?</p>
          <p id="sanctuary-rebirth-warn-text" className="mt-1 text-sm text-white/90">
            This cannot be undone. {name} becomes a baby again, here and in the story. If {name} carries you or flies you in the
            story, it cannot until it grows up again. Fusing, and the story&apos;s flight, still work.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" data-testid="sanctuary-rebirth-cancel" onClick={() => setAsking(false)}
              className="min-h-[44px] rounded-xl bg-white/10 px-3 text-base font-bold">Keep growing</button>
            <button type="button" data-testid="sanctuary-rebirth-confirm" onClick={() => { setAsking(false); onConfirm(); }}
              className="min-h-[44px] rounded-xl bg-[#facc15] px-3 text-base font-bold text-black">Yes, start over</button>
          </div>
        </div>
      )}
    </div>
  );
}
