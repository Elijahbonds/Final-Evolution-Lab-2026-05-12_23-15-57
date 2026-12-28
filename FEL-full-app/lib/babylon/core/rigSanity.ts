// quality pass 9 (plan Phase 2, the rig fixes; docs/CHARACTERS-ART-BRIEF.md). What a rig's own rest numbers say about it, as
// pure checks. Two readers: the running game (one safe fallback, below) and the audit of the files on disk
// (rigSanity.test.ts and scripts/probes/_characters-measure.mts), which is the Blender to-do list in numbers.
//
// THE DEFECT THIS FILE NAMES. The forge bodies are fitted meshes on rest joints that were not all fitted with them: on
// ten of the 24 rivals, and on the female kit body as it ships, the Head joint sits at or under the Neck joint (kite:
// 0.139 m under). Clips key rotations, so the body still animates; what goes wrong is anything PLACED off the Head joint.
// The headband is measured on the skin after the first drawn frame (accessoryFit.headRing), but until then, and for good
// when the skin cannot be read in time, it is a fixed hoop hung off that joint: on these bodies, a hoop round the neck or
// chest. The fix for the joints is Blender work (the brief). The safe part in code:
//
//   `chars.rigSafeFit` 1: on a body whose Head joint is not above its Neck joint, the headband is not drawn until it has
//   been measured on the skin, and is left off if it never can be. 0 = as before (the reference hoop shows meanwhile).
//
// Pure: no Babylon, no DOM.

import { feel } from '@/lib/feel-panel/feel';

/** chars.rigSafeFit: 1 = no unmeasured headband on a body whose Head joint is misplaced; 0 = as before. */
export const CHARS_RIG_SAFE_FIT = 0;

export function rigSafeFitOn(): boolean {
  try { return feel('chars.rigSafeFit', CHARS_RIG_SAFE_FIT) >= 0.5; } catch { return CHARS_RIG_SAFE_FIT >= 0.5; }
}

/**
 * How far above the Neck joint the Head joint must sit, as a share of the Hips-to-Neck length, to count as placed.
 * `assumption:` 0.02. The bodies whose joints were fitted measure 0.065 (the male kit) to 0.23 (the rival ace); the ones
 * that were not measure 0.019 (the rival sol, 11 mm) down to minus 0.19 (kite). A share, not metres, so a body drawn tiny while it appears reads the same.
 */
export const HEAD_ABOVE_NECK_MIN_SHARE = 0.02;

/** True when the Head joint is not clearly above the Neck joint (heights along the body's own up, any unit). */
export function staleHeadJoint(hips: number, neck: number, head: number, minShare: number = HEAD_ABOVE_NECK_MIN_SHARE): boolean {
  if (![hips, neck, head].every((v) => Number.isFinite(v))) return false;   // unreadable: say nothing
  const trunk = neck - hips;
  if (!(trunk > 0)) return false;   // not an upright rest pose: this check does not apply
  return (head - neck) / trunk < minShare;
}

/** The rest numbers the audit reads off a body (metres; null where a bone is missing). */
export interface RigFacts {
  joints: number;
  missingBones: readonly string[];
  hipsY: number | null; neckY: number | null; headY: number | null;
  armL: number | null; armR: number | null; legL: number | null; legR: number | null;
  /** degrees the upper arm hangs below level at rest (0 = a T-pose) */
  armDropDeg: number | null;
}

export type RigFinding = 'missing-bones' | 'extra-joints' | 'head-under-neck' | 'arms-differ' | 'legs-differ' | 'not-t-pose';

/** Left and right may differ by this much before it is a finding (metres). `assumption:` 1 mm, above float noise in the files. */
export const SIDE_MATCH_M = 0.001;
/** A rest pose within this many degrees of level arms counts as a T-pose. `assumption:` 5 (the male kit measures 1.6). */
export const T_POSE_DEG = 5;
/** The joints every FEL body is skinned to. */
export const FEL_JOINT_COUNT = 22;

/** Everything the rest numbers show to be off, in a fixed order. An empty list is a body with nothing to report HERE: it
 *  says nothing about weights, shape or how the body looks. */
export function rigFindings(f: RigFacts): RigFinding[] {
  const out: RigFinding[] = [];
  if (f.missingBones.length) out.push('missing-bones');
  if (f.joints > FEL_JOINT_COUNT) out.push('extra-joints');
  if (f.hipsY != null && f.neckY != null && f.headY != null && staleHeadJoint(f.hipsY, f.neckY, f.headY)) out.push('head-under-neck');
  if (f.armL != null && f.armR != null && Math.abs(f.armL - f.armR) > SIDE_MATCH_M) out.push('arms-differ');
  if (f.legL != null && f.legR != null && Math.abs(f.legL - f.legR) > SIDE_MATCH_M) out.push('legs-differ');
  if (f.armDropDeg != null && Math.abs(f.armDropDeg) > T_POSE_DEG) out.push('not-t-pose');
  return out;
}

/** What each finding means and who can fix it, in plain words (the brief and the probe print these). */
export const RIG_FINDING_WORDS: Record<RigFinding, string> = {
  'missing-bones': 'A bone the clips move is missing. Blender: re-skin onto the 22-joint rig.',
  'extra-joints': 'More joints than the 22 the clips move. The extra ones never move. Blender, or keep as a file no mode loads.',
  'head-under-neck': 'The Head joint is not above the Neck joint. Blender: refit the rest joints to this body and recompute the bind.',
  'arms-differ': 'The left and right arm are not the same length at rest. Blender: mirror the joints.',
  'legs-differ': 'The left and right leg are not the same length at rest. Blender: mirror the joints.',
  'not-t-pose': 'The arms do not rest level. Clips made on the T-pose body will carry the arms off by that angle. Blender: re-bind in the T-pose, or an offset per clip.',
};
