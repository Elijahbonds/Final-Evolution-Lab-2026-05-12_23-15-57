// fidelity — DOES THE CLIP STILL LOOK LIKE WHAT WAS FILMED? The clip's joints are laid back over the tracked picture and
// the distance read, as a share of the body's size. The clip lives in a body's own frame and the picture in the camera's,
// so the one turn about the upright that fits best is found first (and whether the clip is mirrored), then one scale.
// Everything is about the hips: travel is not the clip's.
//
// Pure. The joints can be the keys' own targets (wrists and ankles: keyJoints) or a rig's bones after the solver
// (scripts/footage/footage.mts reads elbows, knees, shoulders and the head as well).
import type { PoseKey } from '@/lib/babylon/anim/poseClip';
import { PELVIS_OVER_HIP_JOINTS } from '@/lib/motion-lesson/adapter';
import type { Lm } from '@/lib/pose/landmarks';
import type { Cleaned } from './cleanup';

export type V3 = [number, number, number];
/** The rig's joint for each tracked point that is compared. */
export const JOINT_POINT: Record<string, number> = {
  LeftArm: 11, RightArm: 12, LeftForeArm: 13, RightForeArm: 14, LeftHand: 15, RightHand: 16, LeftLeg: 25, RightLeg: 26, LeftFoot: 27, RightFoot: 28,
};
/** (fit) The gate: the mean and the 95th-percentile distance, as a share of body size. The trial's tracking noise through a
 *  dunk was 6 to 11% at the wrists, so a clip further than this from its own tracking has lost the move. */
export const FIDELITY_GATE = { mean: 0.06, p95: 0.15 } as const;
/** poseClip REF_HIPS_Y, copied (poseClip pulls Babylon into a pure module); the test holds the two equal. */
export const REF_HIPS_Y = 0.96;

export interface Fidelity {
  mean: number; p95: number; perJoint: Record<string, number>;
  worst: { frame: number; joint: string; share: number };
  /** The turn about the upright that laid the clip over the picture (degrees), whether it was mirrored, and pixels a metre. */
  yawDeg: number; mirrored: boolean; pxPerM: number; samples: number;
}

/** The pelvis in the picture (px): the hips' centre, lifted along the spine as the adapter lifts it. */
export function pelvisPx(image: readonly Lm[], W: number, H: number, legPx: number): [number, number] {
  const hx = ((image[23].x + image[24].x) / 2) * W, hy = ((image[23].y + image[24].y) / 2) * H;
  const sx = ((image[11].x + image[12].x) / 2) * W, sy = ((image[11].y + image[12].y) / 2) * H, d = Math.hypot(sx - hx, sy - hy) || 1;
  const lift = PELVIS_OVER_HIP_JOINTS * legPx;
  return [hx + ((sx - hx) / d) * lift, hy + ((sy - hy) / d) * lift];
}
/** The tracked points about the pelvis, one record a frame: pixels, y DOWN. */
export function trackedAbout(c: Cleaned, times: readonly number[], joints: readonly string[] = Object.keys(JOINT_POINT)): Record<string, [number, number]>[] {
  const legPx = (c.bones.thigh + c.bones.shin) / c.mPerPx;
  return times.map((t) => {
    const x = Math.max(0, Math.min(c.frames.length - 1, t * c.fps)), i = Math.floor(x), j = Math.min(c.frames.length - 1, i + 1), u = x - i;
    const A = c.frames[i].image, B = c.frames[j].image, pa = pelvisPx(A, c.width, c.height, legPx), pb = pelvisPx(B, c.width, c.height, legPx);
    const out: Record<string, [number, number]> = {};
    for (const name of joints) { const p = JOINT_POINT[name]; out[name] = [(A[p].x * c.width - pa[0]) * (1 - u) + (B[p].x * c.width - pb[0]) * u, (A[p].y * c.height - pa[1]) * (1 - u) + (B[p].y * c.height - pb[1]) * u]; }
    return out;
  });
}
/** A key's own joints about the hips (body frame: +x right, +y up, +z front): the wrists and the ankles it targets. */
export function keyJoints(k: PoseKey): Record<string, V3> {
  const out: Record<string, V3> = {};
  const put = (name: string, v?: readonly number[]) => { if (v) out[name] = [v[0], v[1] - REF_HIPS_Y, v[2]]; };
  put('LeftHand', k.hands?.Left); put('RightHand', k.hands?.Right); put('LeftFoot', k.feet?.Left); put('RightFoot', k.feet?.Right);
  return out;
}

/**
 * Lay `model` (joints about the hips, metres, y up, one record a frame) over `tracked` (the same joints about the pelvis in
 * the picture, pixels, y down) and read the distance as a share of `sizePx`.
 */
export function fidelity(model: readonly Record<string, V3>[], tracked: readonly Record<string, [number, number]>[], sizePx: number): Fidelity {
  const pairs: { f: number; j: string; m: V3; t: [number, number] }[] = [];
  model.forEach((m, f) => { for (const j of Object.keys(m)) if (tracked[f]?.[j]) pairs.push({ f, j, m: m[j], t: tracked[f][j] }); });
  if (!pairs.length) throw new Error('Nothing to compare: the clip and the tracking share no joints.');
  const fit = (yaw: number, mir: number) => {
    const c = Math.cos(yaw), s = Math.sin(yaw); let num = 0, den = 0;
    const proj = pairs.map((p) => [(p.m[0] * mir) * c + p.m[2] * s, -p.m[1]] as [number, number]);
    proj.forEach((q, i) => { num += q[0] * pairs[i].t[0] + q[1] * pairs[i].t[1]; den += q[0] * q[0] + q[1] * q[1]; });
    const k = den > 0 ? num / den : 0;
    const errs = proj.map((q, i) => Math.hypot(q[0] * k - pairs[i].t[0], q[1] * k - pairs[i].t[1]) / sizePx);
    return { k, errs, mean: errs.reduce((a, b) => a + b, 0) / errs.length };
  };
  let best = { yaw: 0, mir: 1, ...fit(0, 1) };
  for (const mir of [1, -1]) for (let d = 0; d < 360; d += 3) { const r = fit((d * Math.PI) / 180, mir); if (r.k > 0 && r.mean < best.mean) best = { yaw: d, mir, ...r }; }
  for (let d = best.yaw - 3; d <= best.yaw + 3; d += 0.5) { const r = fit((d * Math.PI) / 180, best.mir); if (r.k > 0 && r.mean < best.mean) best = { yaw: d, mir: best.mir, ...r }; }
  const sorted = [...best.errs].sort((a, b) => a - b);
  const perJoint: Record<string, number> = {}, count: Record<string, number> = {};
  let worst = { frame: 0, joint: pairs[0].j, share: 0 };
  best.errs.forEach((e, i) => { const p = pairs[i]; perJoint[p.j] = (perJoint[p.j] ?? 0) + e; count[p.j] = (count[p.j] ?? 0) + 1; if (e > worst.share) worst = { frame: p.f, joint: p.j, share: e }; });
  for (const j of Object.keys(perJoint)) perJoint[j] = Math.round((perJoint[j] / count[j]) * 1000) / 1000;
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  return { mean: r3(best.mean), p95: r3(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]), perJoint, worst: { ...worst, share: r3(worst.share) }, yawDeg: ((best.yaw % 360) + 360) % 360, mirrored: best.mir < 0, pxPerM: r3(best.k), samples: pairs.length };
}
/** The keys' own wrists and ankles against the tracking (no rig needed). */
export function fidelityOfKeys(c: Cleaned, keys: readonly PoseKey[], window: readonly [number, number], mirrored = false): Fidelity {
  const model = keys.map(keyJoints);
  const tracked = trackedAbout(c, keys.map((k) => window[0] + k.t), ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot']);
  // a mirrored clip's left is the take's right
  const swap = (r: Record<string, [number, number]>) => ({ LeftHand: r.RightHand, RightHand: r.LeftHand, LeftFoot: r.RightFoot, RightFoot: r.LeftFoot });
  return fidelity(model, mirrored ? tracked.map(swap) : tracked, c.sizePx);
}
