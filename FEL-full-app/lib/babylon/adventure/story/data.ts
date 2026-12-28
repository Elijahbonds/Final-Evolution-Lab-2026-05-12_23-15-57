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
import ch03 from '@/lib/adventure/story/chapters/03-break-out.json';
import type { ManuscriptIds, StoryChapter, StoryIndex } from './format';
import { ch2On } from './ch2';
import { ch2PolishOn, polishChapter } from './ch2Polish';
import { CH3, CH3_ADD, ch3On } from './ch3';

export const STORY_INDEX = indexJson as unknown as StoryIndex;

/** Chapter files by the index's `file` name. */
export const CHAPTER_FILES: Readonly<Record<string, StoryChapter>> = {
  '01-first-gate': ch01 as unknown as StoryChapter,
};

/**
 * lane/story-ch2 (knob story.ch2, ships 1 since the owner's approval of 2026-12-25): Chapter 2 sits beside Chapter 1's index, not
 * in it, so that index and its card (v14) stay exactly as approved. With the knob on, the active index is that one plus
 * `ch2-index.json` (the chapter, its cast, its "to be continued"), all the owner's words, and it cites the card they were
 * approved on (names.ts OWNER_CARD_2026_12_25; format.ts validateStoryIndex).
 */
export const CH2_FILE = '02-stormside';
const CH2_ADD = ch2Json as unknown as { approved: string; chapter: StoryIndex['chapters'][number]; cast: StoryIndex['cast']; ending: NonNullable<StoryIndex['ending']> };
export const STORY_INDEX_CH2: StoryIndex = {
  ...STORY_INDEX, placeholder: false, approved: CH2_ADD.approved,
  cast: { ...STORY_INDEX.cast, ...CH2_ADD.cast },
  ending: { ...CH2_ADD.ending },
  chapters: [...STORY_INDEX.chapters, CH2_ADD.chapter],
};
/**
 * quality pass 24 (knob story.ch3, ships 0): Chapter 3's draft scaffold sits beside the index the same way, one step further on:
 * the Chapter 2 index plus `ch3-index.json` (story/ch3.ts). It is listed third, so it starts only after Chapter 2's done flag.
 */
export const CH3_FILE = CH3.file;
export const STORY_INDEX_CH3: StoryIndex = {
  ...STORY_INDEX_CH2,
  placeholder: true, approved: undefined,   // Chapter 2's index is the owner's approved one; with a draft chapter in it, it is not
  cast: { ...STORY_INDEX_CH2.cast, ...CH3_ADD.cast },
  ending: { ...CH3_ADD.ending },
  chapters: [...STORY_INDEX_CH2.chapters, CH3_ADD.chapter],
};
/** Every chapter file there is (an index names which ones it plays; a file it does not list is never read). */
export const ALL_CHAPTER_FILES: Readonly<Record<string, StoryChapter>> = { ...CHAPTER_FILES, [CH2_FILE]: ch02 as unknown as StoryChapter, [CH3_FILE]: ch03 as unknown as StoryChapter };
/** quality pass 23 (advStory.chapter2Polish, ships 0): the same files with Chapter 2's finish-pass overlay laid over its chapter
 *  (story/ch2Polish.ts; `lib/adventure/story/ch2-polish.json`). Chapter 1's file is the same object in both. */
export const POLISHED_CHAPTER_FILES: Readonly<Record<string, StoryChapter>> = { ...ALL_CHAPTER_FILES, [CH2_FILE]: polishChapter(ch02 as unknown as StoryChapter) };
/** The chapter files the game plays: ALL_CHAPTER_FILES itself while the polish knob is 0 (as it ships). */
export function activeChapterFiles(): Readonly<Record<string, StoryChapter>> { return ch2PolishOn() ? POLISHED_CHAPTER_FILES : ALL_CHAPTER_FILES; }
/** The index the game plays: the approved one, or with Chapter 2 while story.ch2 is on, or with Chapter 3 too while story.ch3 is also on. */
export function activeStoryIndex(): StoryIndex { return ch3On() ? STORY_INDEX_CH3 : ch2On() ? STORY_INDEX_CH2 : STORY_INDEX; }

/**
 * Manuscript paragraph ids by manuscript name (Phase E: `import-autobiography.ts` writes `manuscript/<nn>-<slug>.json`
 * with paragraphs `p001`…; this map is filled from those files). None yet.
 */
export const MANUSCRIPTS: Readonly<Record<string, ManuscriptIds>> = {};

/** The chapters in the index's order. */
export function storyChapters(ix: StoryIndex = activeStoryIndex(), files = activeChapterFiles()): StoryChapter[] {
  return ix.chapters.map((e) => files[e.file]).filter((c): c is StoryChapter => !!c);
}

export function chapterById(id: string, ix: StoryIndex = activeStoryIndex(), files = activeChapterFiles()): StoryChapter | null {
  const e = ix.chapters.find((x) => x.id === id);
  return e ? files[e.file] ?? null : null;
}

/** The chapter after `id` in the index, or null at the end. */
export function nextChapterId(id: string | null, ix: StoryIndex = activeStoryIndex()): string | null {
  if (!id) return ix.chapters[0]?.id ?? null;
  const i = ix.chapters.findIndex((x) => x.id === id);
  return i >= 0 ? ix.chapters[i + 1]?.id ?? null : null;
}
