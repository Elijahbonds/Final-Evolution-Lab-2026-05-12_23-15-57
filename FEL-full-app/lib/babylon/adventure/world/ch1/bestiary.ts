/**
 * The story's bestiary (Phase B): A2's five archetypes as they ship, plus what Chapter 1 adds on top of them, built
 * from A2's defs (no new monster logic):
 *
 *   wisp       a Glint: a homing anchor for the chain over the chasm, a hovering, harmless body that never notices
 *              anyone (aggro 0), with hp enough to take a whole chain of homing hits. It is the "target" the SA2-feel
 *              homing chain needs over a gap.
 *   champion   Stonebanner, Chapter 1's mid-boss: A2's brute, bigger and tougher.
 *   ch1 boss   The Stillwarden, Chapter 1's boss: A2's placeholder boss (its three phases and two weak points) at a
 *              first chapter's hp.
 * Names: the owner's (card v14, 2026-12-03; story/names.ts); the keys and ids (`wisp`, `champion`, `boss.ch1`) are unchanged.
 * The A2 archetypes keep their [PLACEHOLDER] names. Original names only (IP line). Every number [TUNE].
 */

import { MONSTERS, type MonsterDef } from '../../combat/monsters/defs';
import { PLACEHOLDER_BOSS, type BossDef } from '../../combat/bosses/defs';
import { STORY_NAMES } from '../../story/names';
// lane/story-ch2: Chapter 2's storm-born, anchors and bosses join the story's tables (new keys only; Chapter 1's are unchanged)
import { CH2_BESTIARY, CH2_BOSSES } from '../ch2/bestiary';

export const WISP: MonsterDef = {
  ...MONSTERS.flyer,
  id: 'wisp', name: STORY_NAMES.lightSpirit, hp: 600, poise: 999, element: 'light', radius: 0.5, height: 0.8, level: 1,
  aggroM: 0, keepAwayM: 0, retreatSec: 0, hoverM: 3, anchor: true,
};

export const CHAMPION: MonsterDef = {
  ...MONSTERS.brute,
  id: 'champion', name: STORY_NAMES.midBoss, hp: 300, poise: 110, radius: 1.1, height: 3.1, level: 4, aggroM: 18,
};

export const CH1_BOSS: BossDef = {
  ...PLACEHOLDER_BOSS,
  id: 'boss.ch1', name: STORY_NAMES.boss, hp: 480, level: 4,
};

/** Every monster a story encounter may name, by key. */
export const STORY_BESTIARY: Readonly<Record<string, MonsterDef>> = {
  ...MONSTERS, wisp: WISP, champion: CHAMPION, ...CH2_BESTIARY,
};

export const STORY_BOSSES: Readonly<Record<string, BossDef>> = { ch1: CH1_BOSS, ...CH2_BOSSES };
