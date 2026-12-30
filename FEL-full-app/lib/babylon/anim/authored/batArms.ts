// batArms — the batter's elbows, in front of his chest (lane/bat-elbow, 2026-12-29).
//
// WHAT WAS WRONG (measured on him and on her, scripts/probes/motion-bar/bat-arms.ts). In the batting stance the lead (left) elbow was told to point behind him, so
// the upper arm went straight across THROUGH the chest: 0.85 toward the other shoulder, 0.02 forward, 15 cm deep. The shoulder folds in there and any shirt crumples
// with it. Through the swing that arm was also wrung round its own length (up to 159 degrees), and the rear arm to 111 in the follow-through.
//
// THE REPAIR turns each arm, as one piece, about the line from its shoulder to its FIST. A turn about that line cannot move either end: both fists, and so the bat
// that is strung between them (modes/baseballBat.ts) and the ball it meets, are where they were in every frame; only the elbow goes to another place on its circle.
// It is done on the finished clip, 60 keys a second, not by other elbow poles in the keys: the clip turns bones between its keys, so another pole at a key would carry
// the hands along another path between two keys.
//
// AT 0 NOTHING HERE RUNS and both clips are bit for bit what they were.
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, IAnimationKey, Skeleton, TransformNode } from '@babylonjs/core';
import { boneNode } from '../boneLookup';
import { feel } from '../../../feel-panel/feel';

/** The batter's lead elbow through his chest (0) / in front of it (1). Knob `anim.batElbowOn`. Read when a body spawns. */
export const BAT_ELBOW_ON = 1;   // on since 2026-12-29 (owner: "Switch on what's built")
export const batElbowOn = (): boolean => feel('anim.batElbowOn', BAT_ELBOW_ON) >= 0.5;
/** Wrist to fist along the forearm (m), the same palm the bat is strung through (modes/baseballBat.ts BAT_PALM_M; a test holds the two equal). */
export const BAT_FIST_M = 0.07;

/** [second, degrees about the shoulder-to-fist line], the same on both sides of the body's own rig: found by searching every frame for the elbow that is least deep in
 *  the chest, least wrung and nearest the frame before (assumption: judged on him and her; one table for both, their arms differ by 3 degrees). */
export type TurnTable = ReadonlyArray<readonly [number, number]>;
export const STANCE_LEAD: TurnTable = [[0, 112]];
export const SWING_LEAD: TurnTable = [[0, 112], [4 / 60, 106], [6 / 60, 97], [8 / 60, 91], [10 / 60, 80], [12 / 60, 56], [14 / 60, 44], [16 / 60, 42], [18 / 60, 49], [20 / 60, 58], [22 / 60, 62], [24 / 60, 58], [26 / 60, 60], [28 / 60, 72], [30 / 60, 76], [32 / 60, 66], [0.55, 62]];
export const SWING_REAR: TurnTable = [[0, 0], [17 / 60, 0], [20 / 60, -8], [23 / 60, -24], [26 / 60, -42], [29 / 60, -56], [32 / 60, -62], [0.55, -62]];

/** The table's turn at a time (degrees), eased through its points without passing them (a monotone cubic). Pure. */
export function turnAt(table: TurnTable, t: number): number {
  const n = table.length; if (n < 2 || t <= table[0][0]) return table[0][1]; if (t >= table[n - 1][0]) return table[n - 1][1];
  let i = 1; while (t > table[i][0]) i++;
  const slope = (k: number): number => (table[k][1] - table[k - 1][1]) / (table[k][0] - table[k - 1][0]);
  const tan = (k: number): number => { if (k === 0) return slope(1); if (k === n - 1) return slope(n - 1); const a = slope(k), b = slope(k + 1); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const [t0, y0] = table[i - 1], [t1, y1] = table[i], h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * h * tan(i - 1) + (3 * u2 - 2 * u3) * y1 + (u3 - u2) * h * tan(i);
}

const KEYS_PER_SEC = 60;
/** Turn one arm of a finished clip about its shoulder-to-fist line. Only the upper arm's track is written again; every other bone keeps its own. */
function turnArm(sk: Skeleton, g: AnimationGroup, side: 'Left' | 'Right', table: TurnTable): void {
  const arm = boneNode(sk, `${side}Arm`) as TransformNode | null, fore = boneNode(sk, `${side}ForeArm`) as TransformNode | null, hand = boneNode(sk, `${side}Hand`) as TransformNode | null;
  const track = (n: TransformNode | null) => g.targetedAnimations.find((x) => x.target === n && x.animation.targetProperty === 'rotationQuaternion')?.animation;
  const armTrack = track(arm); if (!arm || !fore || !hand || !armTrack) return;
  // the fist in the hand's own frame of reference: a palm further along the forearm, in the body's own units (a body drawn larger has longer units)
  hand.computeWorldMatrix(true); fore.computeWorldMatrix(true);
  const palm = BAT_FIST_M * hand.position.length() / Math.max(1e-6, Vector3.Distance(hand.getAbsolutePosition(), fore.getAbsolutePosition()));
  const foreTrack = track(fore), alongFore = hand.position.add(hand.position.clone().normalize().scaleInPlace(palm)), rest = fore.rotationQuaternion?.clone() ?? Quaternion.Identity();
  const fps = armTrack.framePerSecond, frames = Math.max(1, Math.round(((g.to - g.from) / fps) * KEYS_PER_SEC)), keys: IAnimationKey[] = []; let last: Quaternion | null = null;
  for (let f = 0; f <= frames; f++) {
    const frame = g.from + (g.to - g.from) * (f / frames), a = (armTrack.evaluate(frame) as Quaternion).clone(), e = foreTrack ? (foreTrack.evaluate(frame) as Quaternion) : rest;
    const line = fore.position.add(alongFore.applyRotationQuaternion(e)).applyRotationQuaternion(a).normalize();   // shoulder to fist, in the shoulder's frame
    const q = Quaternion.RotationAxis(line, (turnAt(table, (frame - g.from) / fps) * Math.PI) / 180).multiply(a).normalize(); if (last && Quaternion.Dot(last, q) < 0) q.scaleInPlace(-1);
    keys.push({ frame, value: (last = q) });
  }
  armTrack.setKeys(keys);
}

/** The stance or the swing with its elbows in front (knob at 1), or the clip untouched (0). */
export function batElbows(sk: Skeleton, g: AnimationGroup | null, clip: 'stance' | 'swing'): AnimationGroup | null {
  if (!g || !batElbowOn()) return g;
  turnArm(sk, g, 'Left', clip === 'stance' ? STANCE_LEAD : SWING_LEAD);
  if (clip === 'swing') turnArm(sk, g, 'Right', SWING_REAR);
  return g;
}
