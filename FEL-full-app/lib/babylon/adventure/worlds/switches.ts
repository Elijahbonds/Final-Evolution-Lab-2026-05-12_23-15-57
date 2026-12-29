/**
 * QUALITY PASS 26 (audit Phase 15, last pass: "the other worlds and planets"; built 2026-12-23; docs/WORLDS-AND-PLANETS.md).
 * The one switch of the world framework, alone in a file with nothing of a world behind it. Feel knob, group
 * "Worlds · quality pass 26".
 *
 *   worlds.proving   1 = the proving world joins the story's map and a gate to it stands in the hub; 0 = the map and the hub
 *                    exactly as before (the registry lists nothing, `storyWorlds()` returns what it always returned).
 *
 * SHIPS 0. The proving world is a STAND-IN made of plain boxes: it is there to prove that a world can be added as data, not to
 * be a place. Nobody has seen it or walked it on a screen.
 */

import { feel } from '@/lib/feel-panel/feel';

/** worlds.proving (see the header). Ships 0. */
export const WORLDS_PROVING = 0;
export function provingOn(): boolean { return feel('worlds.proving', WORLDS_PROVING) >= 0.5; }

/**
 * The validator's numbers. None is a feel number: they are the lint's margins. assumption: every one is a starting value.
 *
 *   keepBodyM    how far inside the rim's inner face the keeper holds a body (worlds/keeper.ts): about half a body, so a body put
 *                back stands over the floor and not on the rim's top edge.
 *   keepSnapM    a kept body found farther outside than this was MOVED (a gate, a respawn), not walking: the keeper lets it go.
 *   stepUpM      the tallest step a run climbs (movement/params.ts ground.stepUp; the test holds the two equal).
 *   gapMinM      the least empty ground between a new world's footprint and any other world's.
 *   walkDropM    the deepest drop a walk line may step off.
 *   cellM        the grid the reach and closure checks flood over.
 *   zoneMinM     a roaming zone's least side (roam/data.ts validateRoamData's own rule).
 *   killBelowM   the kill height sits at least this far under the lowest ground.
 */
export const WORLD_LINT = Object.freeze({
  keepBodyM: 0.4,
  keepSnapM: 3,
  stepUpM: 0.45,
  gapMinM: 16,
  walkDropM: 2,
  cellM: 1,
  zoneMinM: 8,
  killBelowM: 5,
} as const);
