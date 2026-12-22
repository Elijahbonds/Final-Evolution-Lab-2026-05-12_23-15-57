/**
 * lib/babylon/visual/duelRivalClean.ts — THE STORM DUEL RIVAL, CLEAN (lane/fel-quality-phase1, quality plan #5: "fix broken character
 * meshes": the torn shoulder, the floating cyan chest rings and the thick, jagged dark-blue outline on the Storm Duel opponent).
 *
 * What the code says about each (read, not yet seen on a rendered frame — assumption until the close-ups are taken):
 *   - the cyan rings: the rival is spawned with a tint, which deals it an outfit and ACCESSORIES in that outfit's accent (a light cyan
 *     for this tint): a headband torus on the Head bone, wristband tubes and arm sleeves. They hang on bones, are not skinned, and in a
 *     fighting guard the wrists sit in front of the chest; the sleeve tube is the piece that once "came through the tee at the shoulder".
 *   - the outline: the mode's id ('karate-vs') is not in the ink table, so the rival gets the fixed 1.5 cm anime hull in deep indigo,
 *     about 7 px of line at a close-up.
 * Knob `art.duelRivalClean`: 1 = the rival spawns with no accessories, and Storm Duel's line is the distance-true contour the sports
 * use (about a pixel wide at any range; `?ink=` still wins); 0 = the rival and the line exactly as before. The shoulder's skin under
 * the cloth is the body mask's (art.kitSeamFix).
 */
import { feel } from '@/lib/feel-panel/feel';

/** art.duelRivalClean: 1 = no rival accessories and a thin contour in Storm Duel; 0 = as before. */
export const DUEL_RIVAL_CLEAN = 0;
export const duelRivalCleanOn = (): boolean => feel('art.duelRivalClean', DUEL_RIVAL_CLEAN) >= 0.5;

/** Storm Duel's ids: the mode's own (`modeId`) and its registry key. */
export const DUEL_CLEAN_MODES: ReadonlySet<string> = new Set(['karate-vs', 'karate_vs']);
/** Whether this mode's line is the thin contour. Pure but for the default read. */
export function duelThinInk(modeId: string, on: boolean = duelRivalCleanOn()): boolean { return on && DUEL_CLEAN_MODES.has(modeId); }
/** The rival's spawn options the switch adds (none when off). Pure but for the default read. */
export function duelRivalSpawn(on: boolean = duelRivalCleanOn()): { accessories?: false } { return on ? { accessories: false } : {}; }
