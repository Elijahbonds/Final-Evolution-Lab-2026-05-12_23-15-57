/**
 * QUALITY PASS 30 (wave 8 loose ends of pass 24, docs/CHAPTER-3-AND-SIDE-STORIES.md §7; knob `advStory.sideStories`, ships 1 since 2026-12-30;
 * no new switch, no new number). The side stories' two missing surfaces, as far as the page: THE TRACKER (the rows
 * `session.side.rows()` always had and nothing showed) and THE END CARD (a side story's recap was in the data and shown
 * nowhere). A small bridge beside story/uiBridge.ts, so the mode file does not change:
 *
 *   who binds it    StorySession, and only when it built a side director (the switch on). With the switch off nothing is
 *                   ever bound, `rows()` is the one frozen empty list, no ending is ever set, and the page draws nothing.
 *   the tracker     PULLED: the pause screen asks for `rows()` when it opens, so the rows are always the save's of that
 *                   moment (a bond that grew, a chapter that finished) and nothing is computed per frame.
 *   the end card    PUSHED: the director says a side story finished (after its XP and its fusion were given), the bridge
 *                   keeps one ending until the player closes the card. It is the chapter card's own shape (ChapterEnding),
 *                   so components/adventure/StoryEndCard.tsx draws it with `kind: 'side'`. It is not saved: a reload
 *                   after a side story shows no card (the tracker row says DONE).
 *
 * Every side story is a draft (its lint refuses anything else), so its ending is marked `draft` and its title and recap keep
 * their `[PLACEHOLDER]` / `[DRAFT]` marks in the data; `shown.ts` decides what a player sees, as for a chapter.
 * assumption: the tracker's own words (the heading, the four state words, the "what is missing" lines) are an agent's drafts.
 * Pure: no Babylon, no DOM.
 */

import { bare, type ChapterEnding } from './progress';
import type { SideState, SideStory, SideTrackerRow } from './sideStories';

export interface SideUiSource { rows(): SideTrackerRow[] }

const NO_ROWS: SideTrackerRow[] = [];
Object.freeze(NO_ROWS);

/** A finished side story as the end card's data. `xp` is what it paid; `level` the Adventure level after it. */
export function sideEnding(s: Pick<SideStory, 'id' | 'title' | 'ending'>, xp: number, level: number): ChapterEnding {
  const recap = s.ending?.recap ?? null;
  return {
    chapterId: s.id, chapterNumber: 0, chapterTitle: bare(s.title), placeholder: true,
    recap: recap ? bare(recap) : null, xp, level, spells: [], unlocked: [], next: null, continued: null,
    draft: true,
  };
}

/** The tracker's words for a row's state. Drafts. */
export const SIDE_STATE_WORDS: Readonly<Record<SideState, string>> = { locked: 'LOCKED', available: 'WAITING', active: 'NOW', done: 'DONE' };
export const SIDE_KIND_WORDS = { mentor: 'Mentor', rival: 'Rival' } as const;
export const SIDE_TRACKER_HEADING = 'Side stories';

/** One "what is missing" line of sideUnlocked(), in plain words (the data's own line is for a test: "finish ch02", "bond 10"). */
export function sideMissingWords(missing: string): string {
  const ch = /^finish ch0*(\d+)$/.exec(missing);
  if (ch) return `Finish Chapter ${ch[1]}`;
  if (missing.startsWith('finish ')) return 'Finish another side story first';
  const bond = /^bond (\d+)$/.exec(missing);
  if (bond) return `Reach bond ${bond[1]} with your partner`;
  if (missing.startsWith('reputation step ')) return 'Grow your reputation';
  return 'Something else in the story comes first';
}

/** The second line of a tracker row: where to pick it up, what it asks now, or what is still missing. Null for a finished one. */
export function sideRowLine(r: SideTrackerRow): string | null {
  if (r.state === 'available') return r.hint;
  if (r.state === 'active') return r.objective;
  if (r.state === 'locked') return r.missing.map(sideMissingWords).filter((w, i, all) => all.indexOf(w) === i).join(' · ') || null;
  return null;
}

/** The state chip: "NOW · STEP 3 OF 5" for the one being played, else the state's word. */
export function sideRowState(r: SideTrackerRow): string {
  return r.state === 'active' && r.beatNumber ? `${SIDE_STATE_WORDS.active} · STEP ${r.beatNumber} OF ${r.beatCount}` : SIDE_STATE_WORDS[r.state];
}

export class SideUiBridge {
  private source: SideUiSource | null = null;
  private end: ChapterEnding | null = null;
  private readonly subs = new Set<() => void>();

  /** A session with side stories binds its director; `null` unbinds. Either way an ending left up is taken down. */
  bind(source: SideUiSource | null): void {
    this.source = source;
    this.setEnding(null);
  }
  /** Unbind, but only if `source` is the one bound (a session that is disposed after another one started). */
  unbind(source: SideUiSource | null): void { if (source && this.source === source) this.bind(null); }

  get bound(): boolean { return this.source !== null; }

  /** The tracker's rows now. The frozen empty list while nothing is bound (the switch off). */
  rows(): SideTrackerRow[] {
    if (!this.source) return NO_ROWS;
    try { return this.source.rows(); } catch { return NO_ROWS; }
  }

  getEnding = (): ChapterEnding | null => this.end;
  subscribe = (fn: () => void): (() => void) => { this.subs.add(fn); return () => { this.subs.delete(fn); }; };

  /** A side story finished: its card goes up. */
  finish(ending: ChapterEnding): void { this.setEnding(ending); }
  /** The player closed the card. */
  dismiss(): void { this.setEnding(null); }

  private setEnding(next: ChapterEnding | null): void {
    if (this.end === next) return;
    this.end = next;
    for (const fn of [...this.subs]) { try { fn(); } catch { /* a listener's bug is its own */ } }
  }
}

/** The page's one bridge. */
export const sideUi = new SideUiBridge();
