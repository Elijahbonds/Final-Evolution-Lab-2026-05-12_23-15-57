/**
 * Chapter 2's switches (lane/story-ch2, owner 2026-12-17: "Let's finish everything that's specced"; the approved outline,
 * docs/STORY-PROPOSALS-2026-12.md §3). Pure: two knob reads.
 *
 *   story.ch2       1 = Chapter 2 is in the story: the hub's upper gate leads to World 2 (Stormside Courts), the index lists the chapter
 *                   after Chapter 1, and the start screen, the end card and CONTINUE follow it. 0 = the story exactly as before (Chapter 1,
 *                   then "to be continued"; the upper gate leads nowhere). SHIPS 0 until the whole chapter plays start to end on the rig
 *                   and measures inside the `adventure-story` phone row (the brief's rule).
 *   story.ch2Grey   1 = the creeping grey: World 2's own surfaces drain toward grey as the storm closes and their colour comes back as
 *                   you play (world/ch2/grey.ts). 0 = World 2 keeps its colours. Its own knob, OFF until measured (§3.1).
 */

import { feel } from '@/lib/feel-panel/feel';

/** story.ch2 (see the header). */
export const STORY_CH2 = 0;
/** story.ch2Grey (see the header). */
export const STORY_CH2_GREY = 0;

/** Chapter 2 is in the story now (the feel panel's read; tests pass `true` explicitly where they need it on). */
export function ch2On(): boolean { return feel('story.ch2', STORY_CH2) >= 0.5; }
/** The creeping grey is drawn. */
export function ch2GreyOn(): boolean { return feel('story.ch2Grey', STORY_CH2_GREY) >= 0.5; }

/** Chapter 2's ids (the save keys and the data's: never renamed once shipped). */
export const CH2 = Object.freeze({
  chapterId: 'ch02',
  file: '02-stormside',
  worldId: 'w2',
  /** The choice of beat 13 writes it ('playing' | 'together'). */
  answerFlag: 'ch02.answer',
  /** Chapter 1's choice, read by beat 13 ('together' | 'lead'). */
  stanceFlag: 'ch01.stance',
  /** The spell beat 11 teaches (the owner's "Timeout"). */
  spell: 'mind.slowTime',
} as const);
