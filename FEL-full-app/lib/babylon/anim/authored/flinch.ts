// A FLINCH THAT STAYS ON ITS FEET (lane/motion-clips, 2026-12-28).
//
// `karate_mc_hit_react` is the first 0.3 s of a KNOCKBACK capture: at its last frame both feet are 1.2 m up and the hips are half way to the
// floor. The capture has no way back, and the idle that plays after it (`idle_stand`) keys no leg, so the body stood up with its legs still in
// the air: hips 0.95 m, feet 1.25 to 1.30 m, for a whole stun, until the player walked. Measured in the story and on every body that is hit
// and then stands still (scripts/probes/motion-bar/clip-stand.ts).
//
// These keys are played in its place, under its name and for its 0.3 s: the head and the chest go back from the blow, the knees give, both
// feet stay where they stand, and it ends in the standing pose, so whatever plays next starts from a man on his feet. The blow that knocks a
// body OFF its feet is another clip (karate_mc_knockdown) and is not touched.
import type { PoseKey } from '../poseClip';
import type { MocapOpponentClip } from './mocapOpponents';
import type { Scene } from '@babylonjs/core';
import { motionFrozen } from '../clipScope';
import { feel } from '../../../feel-panel/feel';

/** The flinch: as captured (0) / on his feet (1). Knob `anim.flinchOnFeetOn`. Read when a body spawns. */
export const FLINCH_ON_FEET_ON = 1;
export const flinchOnFeetOn = (): boolean => feel('anim.flinchOnFeetOn', FLINCH_ON_FEET_ON) >= 0.5;

/** How far the hips sink at the hit (reference metres), where the ankles stand, and the ankle's answer to the bent knee (sole flat). [TUNE] */
const SINK = 0.075, FOOT_X = 0.1, FOOT_Y = 0.07, SOLE_DEG = 20;
type V3 = [number, number, number];
/** Elbows down and a little out: a guard, not a reach. */
const POLES = { Left: [-0.45, -0.88, 0.1] as V3, Right: [0.45, -0.88, 0.1] as V3 };
const key = (t: number, hipsTurn: number, spine: V3, neck: V3, left: V3, right: V3, sink: number): PoseKey => ({
  t, bones: { Hips: [0, hipsTurn, 0], Spine: spine, Neck: neck, LeftFoot: [-SOLE_DEG * (sink / SINK), 0, 0], RightFoot: [-SOLE_DEG * (sink / SINK), 0, 0] },
  hands: { Left: left, Right: right }, poles: POLES, hipsY: -sink,
  feet: { Left: [-FOOT_X, FOOT_Y + sink, 0], Right: [FOOT_X, FOOT_Y + sink, 0] },   // (a foot target is set before the hips are lowered: raised by the same)
});
export const FLINCH_KEYS: PoseKey[] = [
  key(0, 0, [0, 0, 0], [0, 0, 0], [-0.14, 1.4, 0.25], [0.13, 1.35, 0.22], 0.01),
  key(0.09, 7, [-19, 9, 5], [-14, 11, 0], [-0.27, 1.45, 0.17], [0.3, 1.34, 0.2], SINK),   // the blow: head and chest back, the guard knocked open, the knees give
  key(0.17, 4, [-8, 5, 2], [-5, 6, 0], [-0.2, 1.42, 0.22], [0.2, 1.36, 0.18], SINK * 0.7),
  key(0.3, 0, [0, 0, 0], [0, 0, 0], [-0.14, 1.4, 0.25], [0.13, 1.35, 0.22], 0),
];
/** The clip a body builds: the capture, or the standing flinch in its place. The Physics Arena is frozen and keeps the capture. */
export const onItsFeet = (clip: MocapOpponentClip, scene?: Scene): MocapOpponentClip => (clip.name === 'karate_mc_hit_react' && flinchOnFeetOn() && !(scene && motionFrozen(scene)) ? { ...clip, keys: FLINCH_KEYS } : clip);
