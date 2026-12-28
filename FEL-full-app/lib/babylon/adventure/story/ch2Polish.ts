/**
 * Chapter 2's finish pass (quality pass 23, audit Phase 15; docs/CHAPTER-2-READINESS.md). One knob, `advStory.chapter2Polish`, ships 0:
 * with it at 0 the game is exactly as before this pass, whatever `story.ch2` says. It does NOT turn Chapter 2 on (that is `story.ch2`,
 * story/ch2.ts, the owner's switch). With both at 1 it adds what the audit found missing between "built" and "a player can start it,
 * finish it and keep their save":
 *
 *   the overlay      `lib/adventure/story/ch2-polish.json` laid over the chapter's data (never written into it): the three beat flags the
 *                    city's Stormside reads to bring its colour back beat by beat (`ch02.b04`, `ch02.b09`, `ch02.b10`:
 *                    lib/adventure/city/cityRestoreLinks.ts CH02_BEAT_FLAGS, read there and until now written by nothing), a line that
 *                    says the Downpour is restored, not ended (the clean-combat rule), and lines that read the choice of beat 13
 *                    (`ch02.answer` was written and read by nothing). No beat is added, removed or reordered.
 *   the callers      a caller's HUD words are an open real-life slot, so a player saw "… · answer it". A plain stand-in is shown until the
 *                    owner fills the slot (review, `story.showDraftTags` 1, still shows the slot's note).
 *   the flight up    beat 2 fuses the party once; a fusion lasts 30 to 60 s and nothing in the hub refills its meter, so a player who
 *                    lingered was left on the plaza with the gate 8 m up and no way to it until a reload. The party is fused again
 *                    after REFUSE_AFTER_SEC on the ground unfused (story/chapter.ts `keepFused`). It has a switch of its own too: `advStory.keepFused`.
 * (The pass also closed the end card straight into the next chapter. That ships on its own since 2026-12-25, story/session.ts `advance`,
 * so it is no longer part of this knob.)
 * Every line and label in the overlay is an agent DRAFT. The owner approved Chapter 2's own words on 2026-12-25 and has NOT read these
 * five lines, so this knob needs the owner's yes. The three callers have the owner's words since then, so the stand-ins never show. Pure.
 */

import polishJson from '@/lib/adventure/story/ch2-polish.json';
import { feel } from '@/lib/feel-panel/feel';
import type { FlagValue, StoryBeat, StoryChapter, StoryLine } from './format';

/** advStory.chapter2Polish (see the header). Ships 0: nobody has seen or played it. */
export const ADV_STORY_CH2_POLISH = 0;
export function ch2PolishOn(): boolean { return feel('advStory.chapter2Polish', ADV_STORY_CH2_POLISH) >= 0.5; }

/** advStory.keepFused (lane/land-waves, 2026-12-28): the flight up's fix alone, with no drafted line. Chapter 2 is live since
 *  2026-12-25, so a player can be left below the gate today; this can go on before the owner has read the five lines. Ships 1, a repair (2026-12-28); 0 = fused once. */
export const ADV_STORY_KEEP_FUSED = 1;
export function keepFusedOn(): boolean { return ch2PolishOn() || feel('advStory.keepFused', ADV_STORY_KEEP_FUSED) >= 0.5; }

/** Seconds on the ground unfused, in a travel beat that fused the party, before the story fuses it again. New; [TUNE], never felt. */
export const REFUSE_AFTER_SEC = 3;

export interface Ch2PolishLine { beat: string; before?: string; after?: string; line: StoryLine }
export interface Ch2Polish {
  setFlags: Readonly<Record<string, Readonly<Record<string, FlagValue>>>>;
  lines: readonly Ch2PolishLine[];
  callers: Readonly<Record<string, string>>;
}
export const CH2_POLISH = polishJson as unknown as Ch2Polish;

/** Every drafted string of the overlay (the lines, then the callers' stand-ins), for the owner's review and the tests. */
export function ch2PolishDrafts(p: Ch2Polish = CH2_POLISH): string[] { return [...p.lines.map((l) => l.line.text), ...Object.values(p.callers)]; }

const hasLines = (b: StoryBeat): b is StoryBeat & { lines: StoryLine[] } => Array.isArray((b as { lines?: unknown }).lines);

/**
 * The chapter with the overlay laid over it: a copy (the chapter's own object is never written). A line goes before or after the line
 * it names; an overlay line that names a missing beat or line is an error (the data moved under it), so it throws rather than vanish.
 */
export function polishChapter(c: StoryChapter, p: Ch2Polish = CH2_POLISH): StoryChapter {
  const beats = c.beats.map((b): StoryBeat => {
    let out: StoryBeat = b;
    const flags = p.setFlags[b.id];
    if (flags) out = { ...out, setFlags: { ...(b.setFlags ?? {}), ...flags } };
    const adds = p.lines.filter((l) => l.beat === b.id);
    if (adds.length) {
      if (!hasLines(b)) throw new Error(`ch2 polish: beat ${b.id} has no lines`);
      const lines = b.lines.slice();
      for (const a of adds) {
        const anchor = a.before ?? a.after;
        const k = lines.findIndex((l) => l.id === anchor);
        if (k < 0) throw new Error(`ch2 polish: beat ${b.id} has no line ${String(anchor)}`);
        lines.splice(a.before ? k : k + 1, 0, { ...a.line });
      }
      out = { ...out, lines } as StoryBeat;
    }
    return out;
  });
  for (const id of [...Object.keys(p.setFlags), ...p.lines.map((l) => l.beat)]) {
    if (!c.beats.some((b) => b.id === id)) throw new Error(`ch2 polish: no beat ${id}`);
  }
  return { ...c, beats };
}

const OPEN_SLOT = /^\[REAL-LIFE SLOT:[^\]]*\]$/;
/** A caller's HUD words: its own label once the owner has filled the slot; while it is open, the overlay's stand-in. */
export function callerWords(id: string, label: string, p: Ch2Polish = CH2_POLISH): string {
  return OPEN_SLOT.test(label.trim()) ? p.callers[id] ?? label : label;
}
