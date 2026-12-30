// cleanMotion — the four switches of the cleaned movement and the one rule for where they reach (lane/motion-on, 2026-12-30).
//
// Owner: "Switch on what's built" (2026-12-29) and "Let's turn it on" (2026-12-30), as the coordinator passed them on. Built on lane/motion-bar and
// lane/motion-dunks, shipped at 0 until now.
//
// THE RULE. A locked mode moves as it did, whatever a switch says: Karate Endless and the Physics Arena (scene/lookPolicy LOCKED_MODES) and the two
// dunk modes. It is core/cleanRiggingSwitch.movesLocked, the list every other layer that moves a body asks. Every question about a body goes through here
// with its scene, so no layer can forget one of the four modes.
import { feel } from '../../feel-panel/feel';
import { movesLocked } from '../core/cleanRiggingSwitch';

type AnyScene = { metadata?: unknown };

/** `anim.cleanClipsOn`: the clips cleaned in Blender (cleanClips.ts), read when a body spawns. */
export const CLEAN_CLIPS_ON = 1;
/** The switch alone, for the two places with no body of a mode's: the exercise screen's demo and the 3v3's passer. */
export const cleanClipsOn = (): boolean => feel('anim.cleanClipsOn', CLEAN_CLIPS_ON) >= 0.5;
export const cleanClipsIn = (scene: AnyScene): boolean => cleanClipsOn() && !movesLocked(scene);

/** `anim.polishCarryOn`: one frame jumps, held to a pace (0) / carried through at the bone's own speed (1) (animPolish.ts). */
export const POLISH_CARRY = 1;
export const polishCarryOn = (scene: AnyScene): boolean => feel('anim.polishCarryOn', POLISH_CARRY) >= 0.5 && !movesLocked(scene);

/** `anim.polishLand`: a foot that comes down slides in at the clip's own speed (0) / slows as it comes down (1) (animPolish.ts). */
export const POLISH_LAND = 1;
export const polishLandOn = (scene: AnyScene): boolean => feel('anim.polishLand', POLISH_LAND) >= 0.5 && !movesLocked(scene);

/** `anim.polishKnee`: the knee of a moved foot may swing round in one frame (0) / keeps the side the clip has it on (1) (legSink.ts). */
export const KNEE_SIDE = 1;
export const kneeSideOn = (scene: AnyScene): boolean => feel('anim.polishKnee', KNEE_SIDE) >= 0.5 && !movesLocked(scene);
