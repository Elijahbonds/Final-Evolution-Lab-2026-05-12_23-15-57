'use client';

// Quality pass 30 (wave 8 loose ends of pass 24; knob advStory.sideStories, ships 0; no new switch). The side stories on the
// page: a small TRACKER on the story's pause screen (beside the SKILLS entry) and the END CARD of a finished side story, which
// is the chapter's own card (StoryEndCard, kind "side"). Both read lib/babylon/adventure/story/sideUi.ts, which a story session
// binds only while side stories are on: with the switch off the tracker has no rows and no ending is ever set, so both draw
// nothing at all.
// Every side story is a draft. A player sees its words plain (shown.ts); with story.showDraftTags on, for the owner's review,
// the bracket tags and a DRAFT chip show. The tracker's own words (the heading, LOCKED / WAITING / NOW / DONE, the "what is
// missing" lines) are an agent's drafts too.
// Nothing here is a button that does nothing: the tracker is a read-only list.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { StoryEndCard } from '@/components/adventure/StoryEndCard';
import { shown, shownEnding, showDraftTags } from '@/lib/babylon/adventure/story/shown';
import type { ChapterEnding } from '@/lib/babylon/adventure/story/progress';
import type { SideState, SideTrackerRow } from '@/lib/babylon/adventure/story/sideStories';
import { SIDE_KIND_WORDS, SIDE_TRACKER_HEADING, sideRowLine, sideRowState, sideUi } from '@/lib/babylon/adventure/story/sideUi';

const STATE_CLASS: Record<SideState, string> = {
  locked: 'border-fel-wire-15 text-fel-white-50',
  available: 'border-fel-cyan/70 text-fel-cyan',
  active: 'border-fel-gold/70 text-fel-gold',
  done: 'border-fel-emerald/60 text-fel-emerald',
};

/** The list (plain props, so a test renders every state). Nothing for no rows. `tags`: the owner's review (story.showDraftTags). */
export function SideTrackerList({ rows, tags = false }: { rows: readonly SideTrackerRow[]; tags?: boolean }) {
  if (rows.length === 0) return null;
  return (
    <div className="w-full max-w-2xl rounded-lg border border-fel-wire-10 bg-fel-backdrop-60 p-3 text-left" data-testid="adventure-side-tracker">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">{SIDE_TRACKER_HEADING.toUpperCase()}</p>
        {tags && <span className="rounded bg-fel-gold px-1.5 py-0.5 text-[12px] font-black text-black" data-testid="adventure-side-draft">DRAFT</span>}
      </div>
      <ul className="space-y-1.5">
        {rows.map((r) => {
          const line = sideRowLine(r);
          return (
            <li key={r.id} data-testid="adventure-side-row" data-state={r.state} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-0.5">
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold text-fel-white-90">
                  <span className="text-fel-white-50">{SIDE_KIND_WORDS[r.kind].toUpperCase()} · </span>{shown(r.title, tags)}
                </p>
                {line && <p className="text-[12px] text-fel-white-70">{shown(line, tags)}</p>}
              </div>
              <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[12px] font-bold ${STATE_CLASS[r.state]}`}>{sideRowState(r)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** What the pause screen mounts. It asks for the rows when it appears (each pause), so they are the save's of that moment. */
export function SideStoryTracker() {
  const [rows, setRows] = useState<readonly SideTrackerRow[]>([]);
  const [tags, setTags] = useState(false);
  // read after mount (the feel panel and the session live in the browser), like the SKILLS entry
  useEffect(() => { setRows(sideUi.rows()); setTags(showDraftTags()); }, []);
  return <SideTrackerList rows={rows} tags={tags} />;
}

const noEnding = (): ChapterEnding | null => null;

/** The ending of a side story that has just finished, or null: the page hides its touch buttons under the card with it. */
export function useSideEnding(): ChapterEnding | null {
  return useSyncExternalStore(sideUi.subscribe, sideUi.getEnding, noEnding);
}

/** The end card of a finished side story: the chapter's card, saying SIDE STORY COMPLETE. Nothing while none has finished. */
export function SideStoryEnd({ ending, exit }: { ending: ChapterEnding | null; exit: { href: string; label: string } }) {
  if (!ending) return null;
  return <StoryEndCard kind="side" ending={shownEnding(ending)} exit={exit} onExplore={() => sideUi.dismiss()} />;
}
