/**
 * THE SANCTUARY'S LOOK PASS — its switches (lane/env-sanctuary, 2026-12-05; owner, 5 Dec: "The models and the environments still need
 * big updates. For just about every game mode. Story mode, Venice, the sanctuary, etc." → "Worlds first" and "Build now + owner's art
 * agent"; docs/PLAN-ART-10PHASE.md "The Sanctuary").
 *
 * Every switch is read through feel() as `art.sanctuary*` (group "Art · Sanctuary"). 0 on each is the garden exactly as it was before
 * this pass: nothing of that part is built, no light, fog or material is touched. Only the look and the sound change; no creature,
 * walk path, collider, trigger or tuned number does.
 */

/** Light and air: a soft warm sun, a painted CC0 sky, a gentle haze, light shafts through the trees. 0 = the daylight rig as before. */
export const SANCTUARY_ART_LIGHT = 1;
/** Ground and materials: CC0 PBR lawn, paths, plaza stones, mossy rock, wood; the pond's water. 0 = the procedural ground as before. */
export const SANCTUARY_ART_GROUND = 1;
/** Set dressing: grass tufts, flowers, reeds, pond rocks, the spring, the rest deck and lanterns, the hills, the far trees and the old
 *  tree past the north fence. 0 = none of it. */
export const SANCTUARY_ART_DRESSING = 1;
/** Life: everything that grows sways in a breeze, butterflies, drifting motes, ripples on the pond, birds far off. 0 = all still. */
export const SANCTUARY_ART_LIFE = 1;
/** Sound: a soft breeze bed in place of the stadium murmur the harness gives a daylight mode. 0 = the bed as before. */
export const SANCTUARY_ART_SOUND = 1;
