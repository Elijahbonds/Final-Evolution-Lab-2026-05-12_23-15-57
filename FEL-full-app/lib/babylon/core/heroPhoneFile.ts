// heroPhoneFile — THE FORGE HERO'S PHONE FILE (quality pass 8, plan #54; docs/QA-GATE-RUNBOOK.md).
//
// Plan #54: "No code serves fel-hero.mobile.glb today; phones get the 3.03 MB desktop kit. Serve the phone file (2.24 MB) on
// phones." Read against the tree on 2026-12-22:
//   * public/models/fel-hero.mobile.glb exists (2,238,132 bytes; fel-hero.glb is 3,170,880) and nothing asks for it. True.
//   * The PLAYER'S body on a phone is already a phone file: heroBody.bodyUrlForTier swaps the scan, the coach and both kit
//     bodies (fel-kit-male / fel-kit-female, 3.07 / 3.23 MB) for their `.mobile.glb` (2.24 / 2.25 MB) on the mobile tier
//     (Ship Pass 6, DEMO-SPEED-2 2026-10-28). So "phones get the desktop kit" is no longer true of the kit bodies.
//   * A request for '/models/fel-hero.glb' through CharacterLibrary.spawn is normalised to "the hero" (athleteRoster
//     normalizeHeroUrl) and becomes the player's scan or kit body. The forge hero file itself is loaded only by code that
//     reaches bodyUrlForTier with its URL un-normalised, and by the dev model viewer.
// So this closes the one gap that is left: the forge hero has a phone file and the rule did not know it. Behind
// `perf.heroPhoneFile`, OFF by default: with it off bodyUrlForTier answers exactly as before.
//
// The phone file is the same body: 37 nodes with the same names and rest pose, 13 skins on the same 22 joints, the same
// meshes, morph targets and materials; only the 11 images differ (heroPhoneFile.test.ts reads both GLB JSON chunks). No
// Draco in either (extensions: EXT_texture_webp, KHR_materials_clearcoat, KHR_mesh_quantization), so no decoder worker.
//
// Pure: no Babylon, no fetch. A phone file that will not load never bricks a spawn: CharacterLibrary.loadHero falls back
// to the requested file (its own rule, unchanged).

import { feel } from '@/lib/feel-panel/feel';

export const FORGE_HERO_FULL_URL = '/models/fel-hero.glb';
export const FORGE_HERO_PHONE_URL = '/models/fel-hero.mobile.glb';

/** Knob `perf.heroPhoneFile`: 1 = on the mobile tier a request for the forge hero loads its phone file; 0 = the full file, as before.
 *  SHIPS 0 (the plan's rule: every change behind a switch; the proof is a phone's network log, which this session cannot take). */
export const HERO_PHONE_FILE = 0;
/** Pure: the knob's value → on. */
export function heroPhoneFileOn(v: number = feel('perf.heroPhoneFile', HERO_PHONE_FILE)): boolean { return v >= 0.5; }

/**
 * Pure: the file a request for the forge hero loads.
 *   phone tier + switch on + the phone file is there → the phone file
 *   any other tier, the switch off, or the phone file missing → the file asked for
 * `has` answers "is this file shipped?"; the default says yes (the browser cannot ask the disk: a missing file is caught by
 * CharacterLibrary.loadHero's fallback instead). A URL that is not the forge hero is returned untouched.
 */
export function forgeHeroFileFor(
  url: string, tier: string | null | undefined, on: boolean = heroPhoneFileOn(), has: (file: string) => boolean = () => true,
): string {
  if (url !== FORGE_HERO_FULL_URL) return url;
  if (tier !== 'mobile' || !on) return url;
  return has(FORGE_HERO_PHONE_URL) ? FORGE_HERO_PHONE_URL : url;
}
