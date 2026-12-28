/**
 * Chapter 3's switch and ids (quality pass 24, audit Phase 15 second pass; docs/CHAPTER-3-AND-SIDE-STORIES.md).
 *
 *   story.ch3   1 = Chapter 3 is in the story AFTER Chapter 2: the index lists it third, so it starts once Chapter 2's done flag is set
 *               (StorySession.start plays the first unfinished chapter). It needs Chapter 2's world and cast, so it reads as off
 *               unless `story.ch2` is on too. 0 = the story exactly as before, whatever story.ch2 says. SHIPS 0.
 *
 * WHAT THIS IS. A SCAFFOLD, not a chapter. There is NO approved outline for Chapter 3: STORY-PROPOSALS §4.3 has one sketched line
 * ("3 — Break Out"), and the owner's ladder card says "nothing is built: the ladder comes after Chapter 2". The chapter file
 * (`lib/adventure/story/chapters/03-break-out.json`) is a draft outline of beats with objective kinds and places. Every spoken line is
 * an open slot for the owner, every HUD line is `[DRAFT]`, the title and the cast are `[PLACEHOLDER]`. It plays in the worlds that
 * exist (the hub and World 2) as stand-ins: the home continent, the gym and the team are not built, and the doc lists them.
 * Pure: one knob read.
 */

import ch3Json from '@/lib/adventure/story/ch3-index.json';
import { feel } from '@/lib/feel-panel/feel';
import { ch2On } from './ch2';
import type { ExtraEncounter } from './extraEncounters';
import type { StoryIndex } from './format';

/** story.ch3 (see the header). */
export const STORY_CH3 = 0;
/** Chapter 3 is in the story now: its own knob AND Chapter 2's. */
export function ch3On(): boolean { return ch2On() && feel('story.ch3', STORY_CH3) >= 0.5; }

/** Chapter 3's ids (save keys and data keys: never renamed once shipped). */
export const CH3 = Object.freeze({
  chapterId: 'ch03',
  file: '03-break-out',
  /** assumption: a stand-in. The chapter's real world (the home continent) does not exist. */
  worldId: 'w2',
  /** The choice of beat 5 writes it ('pass' | 'score'). */
  roleFlag: 'ch03.role',
  /** Set when the team takes you in (beat 9); a later chapter or a side story can read it. */
  teamFlag: 'ch03.team',
  /** The chapter that must be finished first. */
  after: 'ch02',
} as const);

export interface Ch3Add {
  chapter: StoryIndex['chapters'][number];
  cast: StoryIndex['cast'];
  ending: NonNullable<StoryIndex['ending']>;
  encounters: ExtraEncounter[];
}
/** What Chapter 3 adds to the index, and the encounters it brings (placed round existing spawns; story/extraEncounters.ts). */
export const CH3_ADD = ch3Json as unknown as Ch3Add;
