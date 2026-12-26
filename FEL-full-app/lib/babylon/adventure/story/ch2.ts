/**
 * Chapter 2's switches (lane/story-ch2, owner 2026-12-17: "Let's finish everything that's specced"; the approved outline,
 * docs/STORY-PROPOSALS-2026-12.md §3). Pure: two knob reads.
 *
 *   story.ch2       1 = Chapter 2 is in the story: the hub's upper gate leads to World 2 (Stormside Courts), the index lists the chapter
 *                   after Chapter 1, and the start screen, the end card and CONTINUE follow it. 0 = the story exactly as before (Chapter 1,
 *                   then "to be continued"; the upper gate leads nowhere). SHIPS 1 since 2026-12-25 (the owner's card: "Switch it on now").
 *                   It waited until the whole chapter played start to end on the rig
 *                   and measures inside the `adventure-story` phone row (the brief's rule). Both held on 2026-12-18 (scripts/probes/story-ch2/
 *                   ch2-rig.mts; docs/FEEL-PANEL.md "story-ch2"). Its names, title and real-life lines are still the owner's to write: a
 *                   player sees the names plain and a pause ("…") for an open line, never the note (story/shown.ts; shown.test.ts plays it).
 *   story.ch2Grey   1 = the creeping grey: World 2's own surfaces drain toward grey as the storm closes and their colour comes back as
 *                   you play (world/ch2/grey.ts). 0 = World 2 keeps its colours. Its own knob, off until measured (§3.1): measured inside
 *                   the phone row with it on (2026-12-18), so it ships 1 (it draws nothing while story.ch2 is 0).
 */

import { feel } from '@/lib/feel-panel/feel';

/** story.ch2 (see the header). */
export const STORY_CH2 = 1;
/** story.ch2Grey (see the header). */
export const STORY_CH2_GREY = 1;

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
