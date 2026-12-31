/**
 * THE MOMENTS BETWEEN THE WAYS OF MOVING, AS BODY CLIPS (lane/travel, slice 10; `travel.moves`): the push off into flight, the flare before a
 * landing, the whistle, the hop onto the board. Original shapes on this game's own pose builder; no captured or bought motion.
 *
 * Built on the player's body only, and only with the switch on (travelMoves.ts), so nobody else's load pays for them: that is why they are not in
 * the clip library's list. assumption: every shape is a first cut, by eye. [TUNE]
 */
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { CRUISE, flyKey, HOVER, type FlyShape } from '@/lib/babylon/anim/authored/flight';
import { buildPoseClip, type PoseKey } from '@/lib/babylon/anim/poseClip';

/** Gathered under himself, arms up and wide; then long as an arrow with the arms pressed down; then the hover. */
const GATHER: FlyShape = {
  spine: [14, 0, 0], neck: [-12, 0, 0], hipsY: -0.06,
  left: { hand: [0.38, 0.14, 0.12], thigh: [-58, 0, 6], knee: 88, toe: 20 }, right: { hand: [0.38, 0.14, 0.12], thigh: [-48, 0, 6], knee: 80, toe: 20 },
};
const PRESS: FlyShape = {
  spine: [-6, 0, 0], neck: [-14, 0, 0],
  left: { hand: [0.12, -0.49, -0.04], thigh: [4, 0, 2], knee: 8, toe: 46 }, right: { hand: [0.12, -0.49, -0.04], thigh: [-6, 0, 2], knee: 14, toe: 46 },
};
/** Sitting back on the air: the chest up, the legs reaching for the floor in front, the arms wide behind him. */
const FLARE: FlyShape = {
  spine: [-12, 0, 0], chest: [-4, 0, 0], neck: [16, 0, 0],
  left: { hand: [0.42, -0.14, -0.14], thigh: [-46, 0, 7], knee: 40, toe: -6 }, right: { hand: [0.42, -0.14, -0.14], thigh: [-30, 0, 7], knee: 34, toe: 0 },
};
const FLARE_IN: FlyShape = { ...FLARE, left: { ...FLARE.left, hand: [0.43, -0.10, -0.12] }, right: { ...FLARE.right, hand: [0.43, -0.10, -0.12] } };
/** Two fingers to the lips, the elbow out; the rest of him goes on flying. */
const LIPS: [number, number, number] = [-0.12, 0.08, 0.20];
const whistling = (s: FlyShape, lips: [number, number, number]): FlyShape => ({ ...s, spine: [s.spine[0] - 3, 0, 0], right: { ...s.right, hand: lips } });
const ELBOW_OUT = { Left: [-0.6, -0.3, -0.7] as [number, number, number], Right: [0.8, -0.5, 0.25] as [number, number, number] };
/** Up off the ground with the knees high, down onto the deck side on. */
const TUCK: FlyShape = {
  spine: [16, 0, 0], neck: [-10, 0, 0], hipsY: 0.06,
  left: { hand: [0.42, 0.02, 0.10], thigh: [-66, 0, 8], knee: 92, toe: 16 }, right: { hand: [0.42, 0.02, 0.06], thigh: [-58, 0, 8], knee: 84, toe: 16 },
};
const DECK: FlyShape = {
  spine: [16, 0, 0], neck: [-12, 0, 0], hipsY: -0.10,
  left: { hand: [0.40, -0.20, 0.10], thigh: [-46, 0, 8], knee: 62, toe: -14 }, right: { hand: [0.40, -0.20, 0.02], thigh: [-40, 0, 8], knee: 60, toe: -18 },
};

const whistle = (body: FlyShape, lips: [number, number, number]): PoseKey[] => {
  const at = (t: number, s: FlyShape): PoseKey => ({ ...flyKey(t, s), poles: ELBOW_OUT });
  return [at(0, body), at(0.18, whistling(body, lips)), at(0.5, whistling(body, lips)), at(0.75, body)];
};
interface MoveClipDef { sec: number; loop: boolean; keys: PoseKey[] }
export const TRAVEL_CLIPS = {
  travel_fly_takeoff: { sec: 0.55, loop: false, keys: [flyKey(0, GATHER), flyKey(0.2, PRESS), flyKey(0.55, HOVER)] },
  travel_fly_flare: { sec: 1, loop: true, keys: [flyKey(0, FLARE), flyKey(0.5, FLARE_IN), flyKey(1, FLARE)] },
  travel_whistle: { sec: 0.75, loop: false, keys: whistle(HOVER, LIPS) },
  travel_whistle_cruise: { sec: 0.75, loop: false, keys: whistle(CRUISE, [-0.12, 0.12, 0.16]) },
  travel_board_out: { sec: 0.4, loop: false, keys: [flyKey(0, TUCK), flyKey(0.18, TUCK), flyKey(0.4, DECK)] },
} satisfies Record<string, MoveClipDef>;
export type TravelClip = keyof typeof TRAVEL_CLIPS;
export const TRAVEL_CLIP_NAMES = Object.keys(TRAVEL_CLIPS) as TravelClip[];

export const buildTravelClip = (scene: Scene, sk: Skeleton, name: TravelClip): AnimationGroup | null => buildPoseClip(scene, sk, name, TRAVEL_CLIPS[name].sec, [...TRAVEL_CLIPS[name].keys]);
