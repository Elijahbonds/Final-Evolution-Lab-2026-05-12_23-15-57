/**
 * Chapter 2's bestiary (lane/story-ch2; STORY-PROPOSALS §3.3): A2's archetypes in storm colours, built from A2's defs with no new
 * monster logic, plus the homing anchors the chapter plays on. The names are the owner's (2026-12-25, story/names.ts CH2_NAMES): the
 * storm-born foes, the Downpour, Greyside. The rim anchor was not asked about, so it keeps its [PLACEHOLDER] mark.
 *
 *   rim        a court's rim: a homing anchor (Chapter 1's Glint, hung at rim height, harmless, never noticing anyone). A homing jump
 *              that lands on it is a make (§3.4's first build: "dunk targets as homing anchors").
 *   debris     a storm skitter hanging over the chasm (§3.3: "a skitter, for beat 9's debris"): a Glint-like anchor in a skitter's body.
 *   drizzle    the swarm (beat 8), in storm colours (the view's).
 *   gust       the flyer (beat 8).
 *   downpour   the Downpour, the mid-boss: A2's brute scaled up, as Chapter 1's Stonebanner is (beat 10).
 *   shadow     the shadow rival, the boss: PLACEHOLDER_BOSS's three phases (beat 14); its body is the player's own look drained of
 *              colour (the view), its mirroring RivalCombatBrain's read (world/ch2/director).
 * Every number [TUNE]. Original names only (the IP line).
 */

import { MONSTERS, type MonsterDef } from '../../combat/monsters/defs';
import { PLACEHOLDER_BOSS, type BossDef } from '../../combat/bosses/defs';
import { RIM_HEIGHT_M } from '../../../core/courtDims';
import { CH2_NAMES } from '../../story/names';

const PH = (s: string): string => `[PLACEHOLDER] ${s}`;

/** Chapter 1's Glint as an anchor (world/ch1/bestiary.ts WISP's numbers; restated here, because that file spreads this one in). */
const ANCHOR: MonsterDef = {
  ...MONSTERS.flyer, hp: 600, poise: 999, element: 'light', radius: 0.5, height: 0.8, level: 1, aggroM: 0, keepAwayM: 0, retreatSec: 0, hoverM: 3, anchor: true,
};

export const RIM: MonsterDef = { ...ANCHOR, id: 'rim', name: PH('Rim'), hp: 99999, radius: 0.45, height: 0.3, hoverM: RIM_HEIGHT_M };
export const DEBRIS: MonsterDef = { ...ANCHOR, id: 'debris', name: CH2_NAMES.stormSkitter, archetype: 'skitter', element: 'wind' };
export const DRIZZLE: MonsterDef = { ...MONSTERS.swarm, id: 'drizzle', name: CH2_NAMES.drizzle, element: 'water' };
export const GUST: MonsterDef = { ...MONSTERS.flyer, id: 'gust', name: CH2_NAMES.gust };
export const DOWNPOUR: MonsterDef = {
  ...MONSTERS.brute,
  id: 'downpour', name: CH2_NAMES.downpour, hp: 320, poise: 110, radius: 1.1, height: 3.2, level: 5, aggroM: 20, element: 'water',
};
export const SHADOW_BOSS: BossDef = {
  ...PLACEHOLDER_BOSS,
  id: 'boss.shadow', name: CH2_NAMES.shadow, hp: 520, level: 5, radius: 0.5, height: 1.8, element: null,
  // the placeholder boss's two weak points, at a player's height (its body is the player's own size)
  weakPoints: PLACEHOLDER_BOSS.weakPoints.map((w) => ({ ...w, offset: { x: w.offset.x * 0.4, y: w.offset.y * 0.43, z: w.offset.z * 0.4 } })),
};

/** The monsters Chapter 2 adds, by key (world/ch1/bestiary.ts STORY_BESTIARY spreads them in). */
export const CH2_BESTIARY: Readonly<Record<string, MonsterDef>> = { rim: RIM, debris: DEBRIS, drizzle: DRIZZLE, gust: GUST, downpour: DOWNPOUR };
export const CH2_BOSSES: Readonly<Record<string, BossDef>> = { shadow: SHADOW_BOSS };

/** The anchors (homing targets that never fight): a fight's script lets them be, a make counts on them. */
export const isAnchorId = (id: string): boolean => /^(wisp|rim\.|glint\.|debris\.)/.test(id);
/** The storm-born (drawn in storm colours). */
export const isStormBornId = (id: string): boolean => /^(storm\.|mid\.downpour|debris\.)/.test(id);
