// rigNames (lane/rig-bar, 2026-12-25): the names of the extended skeleton's added joints, and which of the 22 each belongs to. No scene, no imports
// but the name rules, so anything that reads bone names can use it.
import { bareBoneName } from './boneLookup';

export const SIDES = ['Left', 'Right'] as const;
export const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;
export const HELPER_PARENT: Readonly<Record<string, string>> = { ArmTwist: 'Arm', ArmElbow: 'Arm', ForeArmElbow: 'ForeArm', ForeArmTwist: 'ForeArm', ForeArmTwist2: 'ForeArm', ForeArmTwist3: 'ForeArm', HandTurn: 'Hand', UpLegTwist: 'UpLeg', UpLegKnee: 'UpLeg', LegKnee: 'Leg' };
/** Every added joint and the joint it must hang from. */
export const EXTRA_PARENT: ReadonlyMap<string, string> = new Map(SIDES.flatMap((s) => [
  ...Object.entries(HELPER_PARENT).map(([h, p]) => [s + h, s + p] as [string, string]),
  ...FINGERS.flatMap((f) => [1, 2, 3].map((k) => [`${s}Hand${f}${k}`, k === 1 ? `${s}HandTurn` : `${s}Hand${f}${k - 1}`] as [string, string])),
]));
/** Does this skeleton carry the added joints? (The owner's scan has some finger bones of its own and is not one.) */
export function isExtended(bones: readonly { name: string }[]): boolean { return bones.some((b) => bareBoneName(b.name) === 'LeftHandTurn'); }
/** The bones' names with every added joint under the name of the one of the 22 it belongs to; as they are on any other body. */
export function limbNames(bones: readonly { name: string }[]): string[] {
  const names = bones.map((b) => b.name); if (!isExtended(bones)) return names;
  return names.map((n) => { let q = bareBoneName(n); if (!EXTRA_PARENT.has(q)) return n; while (EXTRA_PARENT.has(q)) q = EXTRA_PARENT.get(q)!; return q; });
}
/** One mesh's weights with the added joints' folded back on the 22: the first of the four that belongs to a limb carries all of it. */
export function foldWeights(bones: readonly { name: string }[], idx: ArrayLike<number>, w: ArrayLike<number>): { idx: ArrayLike<number>; w: ArrayLike<number> } {
  if (!isExtended(bones)) return { idx, w };
  const bare = bones.map((b) => bareBoneName(b.name)), at = new Map(bare.map((n, i) => [n, i])), home = limbNames(bones).map((n) => at.get(bareBoneName(n))!);
  const I = new Uint16Array(idx.length), W = new Float32Array(w.length);
  for (let v = 0; v < w.length; v += 4) for (let k = 0; k < 4; k++) {
    if (!w[v + k]) continue; const h = home[idx[v + k]]; let j = 0; while (W[v + j] && I[v + j] !== h) j++;
    I[v + j] = h; W[v + j] += w[v + k];
  }
  return { idx: I, w: W };
}
