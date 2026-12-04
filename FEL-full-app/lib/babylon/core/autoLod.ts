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

/** Pure: the knob value → on. */
export function autoLodOnFor(tier: string | null | undefined, on: number): boolean { return on >= 0.5 && tier === 'mobile'; }
export function autoLodOn(tier: string | null | undefined): boolean { return autoLodOnFor(tier, feel('perf.autoLod', AUTO_LOD_ON)); }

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
export function bodyFileForTier(url: string, tier: string | null | undefined, role: 'player' | 'opponent'): string {
  return lodFileFor(url, bodyUrlForTier(url, tier), role, tier, feel('perf.autoLod', AUTO_LOD_ON));
}

/** Size on screen, PLAN-ART-10PHASE "The design" 3 (`assumption:` the plan's numbers): LOD3 under 4 % of the screen's height,
 *  back above 4.4 % (10 % hysteresis). */
export const FAR_ENTER = 0.04;
export const FAR_EXIT = 0.044;
/** Pure: is this body far, given its height on screen (a share of the viewport) and whether it was far last time? */
export function isFar(heightShare: number, wasFar: boolean): boolean {
  return wasFar ? heightShare < FAR_EXIT : heightShare < FAR_ENTER;
}
