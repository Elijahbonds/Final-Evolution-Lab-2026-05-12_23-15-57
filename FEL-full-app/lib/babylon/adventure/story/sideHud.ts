/**
 * Quality wave 6 loose end (pass 24 left it; docs/CHAPTER-3-AND-SIDE-STORIES.md §7). The side story HINT on the story's HUD
 * line. `session.side.hint()` was ready and nothing read it, so with `advStory.sideStories` on a player could find a side
 * story only by standing on its start. This is the one line the mode adds to its objective.
 *
 *   switch off     `session.side` is null, so the line is the one it was (the same string or null, untouched).
 *   a line is up   it stays: a beat's own HUD line (a chapter's, or an ACTIVE side story's, which the chapter runner already
 *                  gives), or the shut gate's line. The hint never covers either.
 *   free roam      with nothing else to say and a side story waiting, the HUD says its hint.
 * Pure: no Babylon. No new switch and no new number.
 */

export interface SideHudSession {
  readonly side: { hint(): string | null } | null;
  readonly storyMode: 'chapter' | 'free';
  readonly runner: { readonly running: boolean };
}

/** The HUD line with the side story hint laid under it: `base` when there is one, else the hint of a side story that waits. */
export function withSideHint(base: string | null, s: SideHudSession): string | null {
  if (base || !s.side || s.storyMode !== 'free' || s.runner.running) return base;
  return s.side.hint() ?? base;
}
