/**
 * The story's data, loaded (Phase B): `lib/adventure/story/index.json` and its chapter files, as typed objects. Static
 * imports, so the bundle carries exactly the chapters the index lists and a missing file fails the build. Phase E adds
 * the generated manuscripts (`lib/adventure/story/manuscript/*.json`) to MANUSCRIPTS; until then there are none, and
 * every chapter is a placeholder.
 */

import indexJson from '@/lib/adventure/story/index.json';
import ch01 from '@/lib/adventure/story/chapters/01-first-gate.json';
import ch02 from '@/lib/adventure/story/chapters/02-stormside.json';
import ch2Json from '@/lib/adventure/story/ch2-index.json';
import type { ManuscriptIds, StoryChapter, StoryIndex } from './format';
import { ch2On } from './ch2';

export const STORY_INDEX = indexJson as unknown as StoryIndex;

/** Chapter files by the index's `file` name. */
export const CHAPTER_FILES: Readonly<Record<string, StoryChapter>> = {
  '01-first-gate': ch01 as unknown as StoryChapter,
};

/**
 * lane/story-ch2 (knob story.ch2, ships 1 since 2026-12-25): Chapter 2 sits beside the approved index, not in it, so the shipped index and
 * its owner card stay exactly as approved. With the knob on, the active index is the approved one plus `ch2-index.json`
 * (the chapter, its [PLACEHOLDER] cast, a [DRAFT] "to be continued"); a placeholder chapter makes the index a placeholder
 * again, so its card is dropped until the owner approves the new words (format.ts validateStoryIndex).
 */
export const CH2_FILE = '02-stormside';
const CH2_ADD = ch2Json as unknown as { chapter: StoryIndex['chapters'][number]; cast: StoryIndex['cast']; ending: NonNullable<StoryIndex['ending']> };
export const STORY_INDEX_CH2: StoryIndex = {
  ...STORY_INDEX, placeholder: true, approved: undefined,
  cast: { ...STORY_INDEX.cast, ...CH2_ADD.cast },
  ending: { ...CH2_ADD.ending },
  chapters: [...STORY_INDEX.chapters, CH2_ADD.chapter],
};
/** Every chapter file there is (an index names which ones it plays; a file it does not list is never read). */
export const ALL_CHAPTER_FILES: Readonly<Record<string, StoryChapter>> = { ...CHAPTER_FILES, [CH2_FILE]: ch02 as unknown as StoryChapter };
/** The index the game plays: the approved one, or with Chapter 2 while story.ch2 is on. */
export function activeStoryIndex(): StoryIndex { return ch2On() ? STORY_INDEX_CH2 : STORY_INDEX; }

/**
 * Manuscript paragraph ids by manuscript name (Phase E: `import-autobiography.ts` writes `manuscript/<nn>-<slug>.json`
 * with paragraphs `p001`…; this map is filled from those files). None yet.
 */
export const MANUSCRIPTS: Readonly<Record<string, ManuscriptIds>> = {};

/** The chapters in the index's order. */
export function storyChapters(ix: StoryIndex = activeStoryIndex(), files = ALL_CHAPTER_FILES): StoryChapter[] {
  return ix.chapters.map((e) => files[e.file]).filter((c): c is StoryChapter => !!c);
}

export function chapterById(id: string, ix: StoryIndex = activeStoryIndex(), files = ALL_CHAPTER_FILES): StoryChapter | null {
  const e = ix.chapters.find((x) => x.id === id);
  return e ? files[e.file] ?? null : null;
}

/** The chapter after `id` in the index, or null at the end. */
export function nextChapterId(id: string | null, ix: StoryIndex = activeStoryIndex()): string | null {
  if (!id) return ix.chapters[0]?.id ?? null;
  const i = ix.chapters.findIndex((x) => x.id === id);
  return i >= 0 ? ix.chapters[i + 1]?.id ?? null : null;
}
