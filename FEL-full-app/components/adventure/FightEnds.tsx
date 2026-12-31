'use client';

// Quality pass 30 (wave 8 loose end of pass 17; knob advWin.result, ships 0; no new switch). How the fights ended, on a card
// the Adventure already has: the chapter's end card (StoryEndCard) and the Battle Royale's end screen. It reads the tally the
// combat view keeps (lib/babylon/adventure/combat/fightEnds.ts) and draws nothing while that tally is empty, which is always
// the case with advWin.result at 0 (no result record is written, so none is counted).
// The words are an agent's drafts: "Restored", "Out of the ring", "Posture finish". Foes are restored, never harmed.
// The count is for this visit to the page: it is not saved, and it does not start again at each chapter.

import { useSyncExternalStore } from 'react';
import {
  EMPTY_FIGHT_ENDS, FIGHT_END_HEADING, fightEndRows, fightEnds, type FightEndTally,
} from '@/lib/babylon/adventure/combat/fightEnds';

/** The view (plain props, so a test renders every state). Nothing for an empty tally. */
export function FightEndsView({ tally, className = '' }: { tally: Readonly<FightEndTally>; className?: string }) {
  const rows = fightEndRows(tally);
  if (rows.length === 0) return null;
  return (
    <div className={`rounded-xl border border-fel-wire-15 bg-white/[0.04] p-3 text-left ${className}`} data-testid="fight-ends">
      <p className="text-[12px] font-black tracking-[0.2em] text-fel-white-60">{FIGHT_END_HEADING.toUpperCase()}</p>
      <ul className="mt-1 space-y-0.5 text-[14px] text-fel-white-85">
        {rows.map((r) => (
          <li key={r.key} data-testid={`fight-ends-${r.key}`} className="flex justify-between gap-3">
            <span>{r.words}</span><span className="shrink-0 font-bold">{r.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const serverSnapshot = (): Readonly<FightEndTally> => EMPTY_FIGHT_ENDS;

/** What a card mounts: the page's tally, live. Renders nothing until a result record has been counted. */
export function FightEnds({ className }: { className?: string }) {
  const tally = useSyncExternalStore(fightEnds.subscribe, fightEnds.getSnapshot, serverSnapshot);
  return <FightEndsView tally={tally} className={className} />;
}
