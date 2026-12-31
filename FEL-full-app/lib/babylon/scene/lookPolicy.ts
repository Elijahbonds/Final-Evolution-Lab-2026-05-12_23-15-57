// WHICH MODES TAKE THE WAVE-2 LOOK (vis-foundation-2, 2026-10-13).
//
// The shared systems this lane adds (fixture lights, the sky, glossy floors, material detail) mount from the rig and the
// harness, so they reach every mode without a mode file — the way A9.1–A9.10 did. One exception, by the owner's word for
// this wave: the HOOPS modes are off-limits ("the owner is actively changing dunk in their own PRs"), so none of the new
// systems changes a hoops frame until that work has landed. Lifting the hold is deleting a mode id from this set.
//
// LIFTED (vis-hoops-dunk, owner 2026-10-14 "Go on hoops"): dunk, dunkduel and threepoint (and the dunk venue spec's id) take the
// wave-2 look.
// LIFTED (vis-hoops-court, owner 2026-10-14 "Go on hoops"): onevone, threevthree and carnival (and the older names 'basketball', 'hoops1v1' and
// 'hoops3v3' for 1v1 and 3v3) take the wave-2 look: fixture lights, the sky and air, the glossy floor, decals, the wet surface and the sweat
// reach them. Checked on the rig, 1080p desktop: nothing looked wrong on any of the three, so no single system is held for them (a system
// that did would be held per mode, with its reason, in this file).
// ALL SIX LIFTED (tp-shadow-fix merge, coordinator 2026-10-14): both hoops lanes' lifts together leave no hoops mode held, and with them
// 'basketball_h2h', the ones-court id the 1v1 and 3-Point hosts pass (neither lane removed it; holding it would hold those hosts). The set
// stays, empty, as the mechanism: a system that looks wrong on a mode is held here for that mode, with its reason. The look's own tests
// hold a synthetic id (tests/helpers/heldMode.ts).

import { oneLookOn } from './oneLook';

/** Modes held out of the wave-2 shared look. Empty: every hoops mode has been lifted (see above). */
export const WAVE2_HELD_MODES: ReadonlySet<string> = new Set<string>([]);

/** Pure: does this mode take the wave-2 shared look? An unknown mode (a preview, a test scene) does. */
export function wave2Look(modeId: string | null | undefined): boolean {
  return !modeId || !WAVE2_HELD_MODES.has(modeId);
}

/** The mounted mode's id, as the harness records it on the scene (ModeHarness: scene.metadata.felModeId). */
export function sceneModeId(scene: { metadata?: unknown }): string | null {
  const m = scene.metadata as { felModeId?: unknown } | null | undefined;
  return typeof m?.felModeId === 'string' ? m.felModeId : null;
}

// FEL LOOK first wave (P0 rollout): the FEL Look slices reach only these modes' frames, by their runtime `felModeId`s
// (ModeDefinition.modeId): Venice Lines, Storm Duel and Dunk. Dunk is not held. A preview or test scene (no id) is outside it,
// so nothing changes for an unmounted-mode rig. Each slice is also off under ?look=legacy and behind its own knob (default 0).
export const FEL_LOOK_FIRST_WAVE: ReadonlySet<string> = new Set<string>(['skateboard', 'karate-vs', 'dunk', 'dunkduel']);

/** Pure: is this mode in the FEL Look first wave? No id (a preview, a test scene) is not. */
export function felLookFirstWave(modeId: string | null | undefined): boolean {
  return !!modeId && FEL_LOOK_FIRST_WAVE.has(modeId);
}

/** The Physics Arena is frozen (the owner): shared looks that move leave its modes as they were. */
export const isFrozenArena = (modeId: string | null | undefined): boolean => !!modeId?.startsWith('physics_arena');

/**
 * THE LOCKED MODES (lane/join-16). Owner, 2026-12-29: "Leave Karate Endless exactly as it is; don't touch it." What is new in the shared code
 * (a strike, an effect, a garment, an outline) asks `isLockedMode` first and stays away, whatever its switch says; so does the Physics Arena, which
 * the owner froze before. What a locked mode had before its lock stays. 'karate' is Karate Endless; Karate VS is not locked.
 */
export const LOCKED_MODES: ReadonlySet<string> = new Set<string>(['karate']);
export const isLockedMode = (modeId: string | null | undefined): boolean => !!modeId && (LOCKED_MODES.has(modeId) || isFrozenArena(modeId));

/**
 * lane/switch-on-2 (2026-12-30): the locked modes and the two dunk contests. A switch turned on in shared code (the badge under the player, the
 * pool under the feet, the touch deck) asks this and leaves all four exactly as they were, whatever its value.
 */
export const DUNK_CONTESTS: ReadonlySet<string> = new Set<string>(['dunk', 'dunkduel']);
export const isKeptMode = (modeId: string | null | undefined): boolean => isLockedMode(modeId) || DUNK_CONTESTS.has(modeId ?? '');

/** lane/one-look-b: the hoops courts at sunset. The one look reaches them, the FEL Look slices do not: they keep their own sky, grade and bloom
 *  (oneLookCourt.ts). */
export const ONE_COURTS: ReadonlySet<string> = new Set<string>(['onevone', 'threevthree', 'threepoint']);

/** Does a FEL Look slice apply? Its knob is on, the page is not ?look=legacy, and the mode is in the first wave, or (lane/one-look) one the
 *  one look reaches: look.oneLook, 0 = the first wave alone, as before. */
export function felLookSliceOn(knobValue: number, legacy: boolean, modeId: string | null | undefined): boolean {
  return knobValue >= 0.5 && !legacy && (felLookFirstWave(modeId) || (oneLookOn(modeId) && !ONE_COURTS.has(modeId!)));
}
