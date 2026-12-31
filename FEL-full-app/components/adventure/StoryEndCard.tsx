'use client';

// lane/story (2026-11-21; docs/STORY-FINISH-PLAN.md; knob story.endCard): the card a finished chapter brings up. It says the chapter
// is complete, its recap, what it gave you (the Adventure XP its beats paid, the level, the spell, the gates it opened) and what comes
// next — the next chapter, or "to be continued" while the story has no chapter after it — with Keep exploring (the hub is free roam)
// and the way out (Venice or Play). Every word is data (lib/adventure/story/*.json): a DRAFT tag shows while the owner has not written
// them (the dialogue box's PLACEHOLDER rule).

import type { ChapterEnding } from '@/lib/babylon/adventure/story/progress';
import { SPELL_NAMES } from '@/lib/babylon/adventure/story/names';
import { FightEnds } from '@/components/adventure/FightEnds';   // quality pass 30 (advWin.result, ships 0: draws nothing)
import { SANCTUARY_DOOR_WORDS, sanctuaryHrefFrom, sanctuaryStoryDoorOn } from '@/lib/sanctuary/door';   // lane/sanctuary-finish: the Sanctuary's door

const UNLOCK_WORDS: Record<string, string> = { fusion: 'Fusion with your partner', flight: 'Flight while fused' };
// lane/story-ch2: a spell the owner named reads as its name (Chapter 2 teaches mind.slowTime, "Timeout"); before, the raw id showed
const spellWord = (id: string) => SPELL_NAMES[id] ?? (id.startsWith('bolt.') ? `Your partner's ${id.slice(5)} bolt` : id);

/**
 * quality pass 30 (wave 8, advStory.sideStories): `kind: 'side'` is the same card for a finished SIDE STORY (its heading and
 * its label say so, and it has no chapter number). Left out, the card is the chapter's, word for word as before.
 */
export function StoryEndCard({ ending, exit, onExplore, kind = 'chapter' }: { ending: ChapterEnding; exit: { href: string; label: string }; onExplore: () => void; kind?: 'chapter' | 'side' }) {
  const side = kind === 'side';
  const gains = [
    `+${ending.xp} Open Run XP · level ${ending.level}`,
    ...ending.spells.map((s) => `Learned: ${spellWord(s)}`),
    ...ending.unlocked.map((u) => `Unlocked: ${UNLOCK_WORDS[u] ?? u}`),
  ];
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-fel-backdrop-80 p-4" data-testid={side ? 'side-end-card' : 'story-end-card'} role="dialog" aria-label={side ? 'Side story complete' : 'Chapter complete'}>
      <div className="w-full max-w-md space-y-3 rounded-2xl border border-fel-wire-15 bg-fel-backdrop-80 p-5 font-sans text-white">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">{side ? 'SIDE STORY COMPLETE' : <>CHAPTER {ending.chapterNumber} COMPLETE</>}</p>
          {ending.draft && (
            <span className="rounded bg-fel-them px-1.5 py-0.5 text-[12px] font-black text-black" data-testid="story-end-draft" title="More story coming soon">DRAFT</span>
          )}
        </div>
        <p className="text-lg font-black leading-tight">{ending.chapterTitle}</p>
        {ending.recap && <p className="text-base text-fel-white-85" data-testid="story-end-recap">{ending.recap}</p>}
        <ul className="space-y-1 text-[14px] text-fel-white-80" data-testid="story-end-gains">
          {gains.map((g) => <li key={g}>· {g}</li>)}
        </ul>
        {/* quality pass 30 (advWin.result, ships 0): how this visit's fights ended; nothing while no result was recorded */}
        <FightEnds />
        {ending.next ? (
          <p className="text-[14px] text-fel-white-80" data-testid="story-end-next">Next: <b>{ending.next.chapterTitle}</b></p>
        ) : ending.continued && (
          <div className="rounded-xl border border-[#a78bfa]/40 bg-[#a78bfa]/10 p-3" data-testid="story-end-continued">
            <p className="text-base font-black">{ending.continued.title}</p>
            {ending.continued.text && <p className="text-[14px] text-fel-white-80">{ending.continued.text}</p>}
          </div>
        )}
        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <button type="button" data-testid="story-end-explore" onClick={(e) => { e.currentTarget.blur(); onExplore(); }}
            className="min-h-[44px] flex-1 rounded-xl bg-fel-cyan px-4 font-bold text-black">{ending.next ? 'Next chapter' : 'Keep exploring'}</button>
          <a href={exit.href} data-testid="story-end-exit"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-fel-wire-25 px-4 font-bold text-fel-white-90">{exit.label}</a>
        </div>
        {/* lane/sanctuary-finish (docs/SANCTUARY-PLAN.md §3.7, sanctuary.storyDoorOn): the Sanctuary's door from the end card; its corner link comes back here */}
        {sanctuaryStoryDoorOn() && (
          <a href={sanctuaryHrefFrom('story')} data-testid="story-end-sanctuary"
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#a3e635]/50 px-4 font-bold text-[#d9f99d]">{SANCTUARY_DOOR_WORDS}</a>
        )}
      </div>
    </div>
  );
}
