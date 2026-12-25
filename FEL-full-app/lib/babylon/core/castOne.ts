// CAST-ONE (lane/cast-one, 2026-12-24): the second finished character, a woman, built by the same command as hero-one
// (scripts/avatar/hero-one/, specs/cast_one.json) on the same 22 joints, so every clip, the foot planting and the face life are the ones every
// body uses. `art.castOne` (0) puts her on the PLAYER in 1v1 for the owner's look, and nowhere else. At 0 nothing here runs past the knob's
// read and no file is fetched. art.heroOne goes first when both are on. From the file on she is handled as hero-one is (heroOne.ts).
import type { AbstractMesh } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { urlLook } from '../scene/QualityTier';
import { HERO_ONE_MODES, HERO_WOMAN_MOBILE_URL, HERO_WOMAN_URL } from './playerBody';

/** art.castOne: 1 = the player in 1v1 is the finished woman; 0 = as before. Waits for the owner's look. */
export const CAST_ONE = 0;
/** Her files: playerBody.ts, which gives them to the players who chose a woman's body (art.heroOne). */
export const CAST_ONE_URL = HERO_WOMAN_URL, CAST_ONE_MOBILE_URL = HERO_WOMAN_MOBILE_URL;

export function readCastOne(): number { const u = urlLook('art.castOne'); return u !== null && Number.isFinite(u) ? u : feel('art.castOne', CAST_ONE); }
/** Pure: the file the player wears instead, or null (knob off, another mode). */
export function castOneUrl(mode: string | null | undefined, tier: string | null | undefined, on: number): string | null {
  if (!(on >= 0.5) || !mode || !HERO_ONE_MODES.includes(mode)) return null;
  return tier === 'mobile' ? CAST_ONE_MOBILE_URL : CAST_ONE_URL;
}
export function isCastOneUrl(url: string | null | undefined): boolean { return url === CAST_ONE_URL || url === CAST_ONE_MOBILE_URL; }

/** The skin under the clothes (scripts/avatar/hero-one/build.py plain_body): in every finished file, plain as a shop figure's, for the Muscles tab
 *  and later outfits. Its name in the file. */
export const UNDER_BODY = 'Body_under';
/** Turn it off on a spawned body: no mode draws it. Whoever dresses a body in something smaller turns it back on by name. → how many. */
export function hideUnderBody(meshes: readonly AbstractMesh[]): number {
  let n = 0;
  for (const m of meshes) if (m.name.startsWith(UNDER_BODY)) { m.setEnabled(false); n++; }
  return n;
}
