// autoLod — a body's lighter versions on phones (lane/art-pipeline, art plan phase 2, owner 2026-12-04: "Full detail on desktop/TV,
// auto-scaled for phones").
//
// WHAT. `scripts/art/lod-build.mts` makes every shipped player body's LOD chain beside it (`<id>.lod1.glb`, `.lod2.glb`, `.lod3.glb`,
// ART-BRIEF-CONSOLE-GRADE §1.2's naming) with meshoptimizer's simplifier and KTX2 maps, and records each set in
// `lib/babylon/config/bodyLods.json`. This module is the one rule for which of them a body loads, and the shared table both the
// build script and the guard (`scripts/art-lod-tests.ts`) read, so the three cannot drift apart.
//
// THE RULE (`perf.autoLod`, PLAN-ART-10PHASE "The design" 3 and 4):
//   * desktop, TV and every tier but the phone: LOD0, the file as shipped. Nothing here runs.
//   * the phone tier, knob on: the player's body loads LOD1 and every other body (rivals, watchers) LOD2. The phone never fetches
//     LOD0 or the old `.mobile.glb` for a body that has a set. A body with no set loads as before.
//   * the phone tier, knob on, by size on screen: an opponent below FAR_ENTER of the screen's height wears LOD3's triangles; it goes
//     back above FAR_EXIT (the hysteresis, so a body on the line does not flicker). LOD3 is geometry only: the part keeps its own
//     material, so a tint, a fit or the skin shading never changes colour at the switch (`autoLodDistance.ts`).
// Off (0): every body loads exactly as before.
import bodyLods from '../config/bodyLods.json';
import { feel } from '@/lib/feel-panel/feel';
import { bodyUrlForTier } from './heroBody';

/** perf.autoLod: 1 = the phone tier loads the LOD set (hero LOD1, others LOD2, far opponents LOD3's triangles); 0 = as before. */
//  SHIPS 0: measured 2026-12-04 on the phone rig, the 1v1 row's draws (101 -> 110) and active meshes (53 -> 62) went up with it on (the
//  rule was ON only if every hoops row holds or drops); 3v3 held, and every measured row's texture memory dropped.
export const AUTO_LOD_ON = 0;

export { LOD_SPECS, lodUrl, lodSourceOf } from './lodSpec';
export type { LodLevel, LodSpec } from './lodSpec';
import { lodUrl } from './lodSpec';
import type { LodLevel } from './lodSpec';

/** The bodies that have a built set: `bodyLods.json`, written by `scripts/art/lod-build.mts --shipped`. */
export interface BodyLodLevelRecord { url: string; triangles: number; maxMap: number; textureMbRaw: number; textureMbGpu: number; kb: number }
export interface BodyLodRecord { sha256: string; triangles: number; textureMbRaw: number; kb: number; levels: Record<'1' | '2' | '3', BodyLodLevelRecord> }
const SETS = (bodyLods as { bodies: Record<string, BodyLodRecord> }).bodies;
export function hasLodSet(url: string): boolean { return Object.prototype.hasOwnProperty.call(SETS, url); }
export function lodSets(): Readonly<Record<string, BodyLodRecord>> { return SETS; }

/** perf.autoLodRows (lane/models-p, docs/MODELS-PASS-AUDIT.md phase 6): 1 = the rule above runs on the phone in the modes AUTO_LOD_ROWS
 *  lists, with perf.autoLod itself at 0 (mode by mode, each one turned on only where its own phone row was measured to hold or drop
 *  on draws and active meshes, upright and sideways, and drop on texture memory); 0 = perf.autoLod alone decides, as before.
 *  Ships 0. The rows hold (lane/models-p: the five modes below held on draws and active meshes upright and sideways and dropped 41 to
 *  73 MB of texture memory), but the pictures do not (lane/models-q, the same frozen frame with each file): the player's hair moves on
 *  the head, a rival's scalp shows through it, and collars, sleeves and shoes break at the seams, so the bodies can be told apart at play
 *  distance and the face close up is further from desktop than today's phone file. It wants a new LOD build (docs/FEEL-PANEL.md "models-q"). */
export const AUTO_LOD_ROWS_ON = 0;
/** The modes (scene.metadata.felModeId) whose phone rows held with the LOD files on. Measured, never guessed: see FEEL-PANEL "models-p".
 *  Not listed: `dunk` (lane/models-q: the pictures failed, so no mode was added) and `football` (+3 active meshes upright in one run). */
export const AUTO_LOD_ROWS: readonly string[] = ['onevone', 'threevthree', 'dunkduel', 'threepoint', 'volleyball'];
/** Pure: the LOD rule's value for a mode: perf.autoLod's, or 1 where perf.autoLodRows is on and lists the mode. */
export function autoLodValueOf(modeId: string | null | undefined, on: number, rowsOn: number, rows: readonly string[] = AUTO_LOD_ROWS): number {
  return on >= 0.5 || (rowsOn >= 0.5 && !!modeId && rows.includes(modeId)) ? 1 : 0;
}
/** The LOD rule's value in this mode, from the two knobs. */
export function autoLodValue(modeId?: string | null): number {
  return autoLodValueOf(modeId, feel('perf.autoLod', AUTO_LOD_ON), feel('perf.autoLodRows', AUTO_LOD_ROWS_ON));
}

/** Pure: the knob value → on. */
export function autoLodOnFor(tier: string | null | undefined, on: number): boolean { return on >= 0.5 && tier === 'mobile'; }
export function autoLodOn(tier: string | null | undefined, modeId?: string | null): boolean { return autoLodOnFor(tier, autoLodValue(modeId)); }

/** Pure: the level a body LOADS. The player's body LOD1, everyone else LOD2; LOD0 off the phone or with the knob off. */
export function loadLevelFor(role: 'player' | 'opponent', tier: string | null | undefined, on: number): LodLevel {
  if (!autoLodOnFor(tier, on)) return 0;
  return role === 'player' ? 1 : 2;
}

/** Pure: the file a body loads. `url` is the body's own file (LOD0, never a `.mobile.glb`); a body with no set keeps `fallback`
 *  (what the tier rule asked for before this module: the `.mobile.glb` for the kit bodies, the file itself otherwise). */
export function lodFileFor(url: string, fallback: string, role: 'player' | 'opponent', tier: string | null | undefined, on: number, has: (u: string) => boolean = hasLodSet): string {
  const level = loadLevelFor(role, tier, on);
  if (level === 0 || !has(url)) return fallback;
  return lodUrl(url, level);
}

/** The file a body loads on this tier: its LOD (this module's rule) when it has a set and the knob is on, else heroBody's
 *  bodyUrlForTier exactly as before (the `.mobile.glb` of the scan, the coach and the kit bodies on the phone; the file itself
 *  otherwise). */
export function bodyFileForTier(url: string, tier: string | null | undefined, role: 'player' | 'opponent', modeId?: string | null): string {
  return lodFileFor(url, bodyUrlForTier(url, tier), role, tier, autoLodValue(modeId));   // models-p: + the mode, for perf.autoLodRows
}

/** Size on screen, PLAN-ART-10PHASE "The design" 3 (`assumption:` the plan's numbers): LOD3 under 4 % of the screen's height,
 *  back above 4.4 % (10 % hysteresis). */
export const FAR_ENTER = 0.04;
export const FAR_EXIT = 0.044;
/** Pure: is this body far, given its height on screen (a share of the viewport) and whether it was far last time? */
export function isFar(heightShare: number, wasFar: boolean): boolean {
  return wasFar ? heightShare < FAR_EXIT : heightShare < FAR_ENTER;
}
