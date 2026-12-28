'use client';

// quality pass 9 (plan Phase 2, the builder tabs; `chars.builderTabs`, 0 = not drawn). One tool row under the Studio's tabs,
// the same on every tab: what the tab changes in plain words, Undo, Redo, and "Reset this tab" (asked twice before it
// happens). Pure presentation: the Closet owns the history and does the reset (lib/creator/look/studio/tabGuide.ts).

import { useEffect, useState } from 'react';
import { Redo2, RotateCcw, Undo2 } from 'lucide-react';
import { guideFor } from '@/lib/creator/look/studio/tabGuide';
import type { StudioTab } from '@/lib/creator/look/studio/framing';

export interface TabToolsProps {
  tab: StudioTab;
  /** the open chip's words when they are not the guide's (the new builder calls Paint "Tattoos" and Shape "Body") */
  label?: string;
  canUndo: boolean; canRedo: boolean;
  onUndo: () => void; onRedo: () => void;
  /** true when the tab is already at its starting state: the reset button is disabled and says why */
  atStart: boolean;
  onReset: () => void;
}

const btn = 'flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg bg-fel-wash-5 px-3 py-1.5 text-xs text-fel-white-80 transition hover:bg-fel-wash-10 disabled:opacity-30';

const yes = 'flex min-h-11 min-w-11 items-center justify-center rounded-lg bg-fel-gold px-3 py-1.5 text-xs font-bold text-black transition hover:brightness-110';

export function TabTools(p: TabToolsProps) {
  const g = guideFor(p.tab), label = p.label ?? g.label;
  const [asking, setAsking] = useState(false);
  // a question asked on one tab is not carried to the next
  useEffect(() => { setAsking(false); }, [p.tab]);
  return (
    <div className="mb-4 rounded-xl border border-fel-wire-10 bg-white/[0.02] p-3" data-tab-tools={p.tab}>
      <p className="mb-2 text-[13px] leading-snug text-fel-white-70" id={`tab-help-${p.tab}`}>{g.help}</p>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`${label} tools`}>
        <button type="button" className={btn} onClick={p.onUndo} disabled={!p.canUndo} aria-label="Undo the last change"><Undo2 className="h-4 w-4" /> Undo</button>
        <button type="button" className={btn} onClick={p.onRedo} disabled={!p.canRedo} aria-label="Redo the change you undid"><Redo2 className="h-4 w-4" /> Redo</button>
        <button type="button" className={btn} onClick={() => setAsking(true)} disabled={p.atStart || asking}
          aria-label={p.atStart ? `Nothing to reset on ${label}` : `Reset the ${label} tab`}><RotateCcw className="h-4 w-4" /> Reset this tab</button>
      </div>
      {p.atStart && <p className="mt-2 text-[12px] text-fel-white-50">Nothing to reset here yet.</p>}
      {asking && !p.atStart && (
        <div className="mt-2 rounded-lg border border-fel-gold/40 bg-fel-backdrop-40 p-2" role="alertdialog" aria-label={`Reset the ${label} tab?`}>
          <p className="text-[13px] leading-snug text-fel-white-80">{g.resetSays}{g.undoable ? ' Undo brings it back.' : ''}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={yes} onClick={() => { setAsking(false); p.onReset(); }}>Yes, reset</button>
            <button type="button" className={btn} onClick={() => setAsking(false)}>Keep it</button>
          </div>
        </div>
      )}
    </div>
  );
}
