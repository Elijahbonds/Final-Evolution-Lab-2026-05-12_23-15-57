// turnBody — the 360's body from the owner's own 360 scoop (lane/motion-dunks, 2026-12-28; the owner on today's: "they look unnatural, use my footage").
//
// WHY. The plain 360 off two feet can be his whole take (core/WholeDunk SCOOP_360). The rest of the family cannot: off one foot, after a late lob, the 720,
// the 360 windmill and the live games' 360s have a run, a jump or a second trick of their own, and the mode turns them. They all shared one body: both knees
// folded the same, the free hand beside the head, shoulders, hips and feet turning as one block, at a pace that rose and fell evenly.
//
// HOW. His take from the feet leaving the floor to the ring, with the turn itself taken out (the mode turns the hips) and everything else kept: the head that
// goes round first, the shoulders and shoes that come after, one knee folding before the other and both opening for the rim, the ball down past the hip, out
// behind him and up the far side, the free arm across. Same length, same first and last moment, the ball over the head at the end.
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { feel } from '../../../feel-panel/feel';
import { buildCaptureClip, CAPTURE_Q, type CaptureClipData } from '../captureClip';
import { OWN_MOVES } from '../ownMoves';

/** Knob `anim.spinBodyOn`: 1 = the contest's 360 off one foot, 720 and 360 windmill go over to his whole take (DunkMode `whole`). 2 = and every other 360 (off a lob, called late, the live
 *  games) gets his body and the pace of his turn from the clips made here. (1 since the owner's yes to the 720 and the 360 windmill, 2026-12-29; 2 is not seen yet) */
export const SPIN_BODY_ON = 1;
export const spinBodyOn = (): boolean => feel('anim.spinBodyOn', SPIN_BODY_ON) >= 0.5;
export const turnClipsOn = (): boolean => feel('anim.spinBodyOn', SPIN_BODY_ON) >= 1.5;
/** The take, and the seconds of it from the feet leaving the floor to the ball at the ring (core/WholeDunk SCOOP_360: t0, off, ring). */
export const TURN_FROM = { clip: 'dunk_whole_scoop', t0: 0.02, off: 0.538, ring: 1.158 } as const;
/** Which second of the take (0 = the feet leave, 1 = the ring) each part of a clip shows. The 720 holds the fold through its second turn. */
export const TURN_CLIPS: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  dunk_360_spin: [[0, 0], [1, 1]],
  dunk_720_spin: [[0, 0.1], [0.28, 0.4], [0.66, 0.6], [1, 1]],
  dunk_360_windmill: [[0, 0], [1, 1]],
};
/** The clips that keep their own arms, chest and head (the windmill's circle): his legs alone. */
export const TURN_LEGS_ONLY: ReadonlySet<string> = new Set(['dunk_360_windmill']);
const LEG_RE = /(UpLeg|Leg|Foot|ToeBase)(_|$)/;
const TAU = Math.PI * 2, wrap = (a: number): number => a - TAU * Math.round(a / TAU), smooth = (a: number, b: number, x: number): number => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const row = (r: readonly number[], b: number): Quaternion => new Quaternion(r[b * 4], r[b * 4 + 1], r[b * 4 + 2], r[b * 4 + 3]).normalize();
/** Which way the hips face, by their turn from the rest pose (rad). */
export const headingOf = (q: Quaternion): number => { const f = new Vector3(0, 0, 1).applyRotationQuaternion(q); return Math.atan2(f.x, f.z); };
/** Where on the take a clip is at `u` of its length (both 0..1). */
export function takeAt(map: readonly (readonly [number, number])[], u: number): number {
  let i = 1; while (i < map.length - 1 && u > map[i][0]) i++; const [a, x] = map[i - 1], [b, y] = map[i]; return x + (y - x) * Math.min(1, Math.max(0, (u - a) / (b - a)));
}
/** The take as a clip's table: `sec` long, the hips' turn taken out of every bone. What the hips still lack of facing the ring as the ball gets there stays in. */
export function turnBodyData(take: CaptureClipData, name: string, sec: number): CaptureClipData {
  const map = TURN_CLIPS[name], fps = 60, n = Math.round(sec * fps), hips = take.bones.indexOf('Hips'), at = (s: number): number => (TURN_FROM.off - TURN_FROM.t0 + s * (TURN_FROM.ring - TURN_FROM.off)) * take.fps;
  const read = (f: number, b: number): Quaternion => { const i = Math.min(take.q.length - 2, Math.floor(f)), p = row(take.q[i], b), q = row(take.q[i + 1], b); if (Quaternion.Dot(p, q) < 0) q.scaleInPlace(-1); return Quaternion.Slerp(p, q, f - i); };
  const short = wrap(headingOf(read(at(1), hips)));   // (the table's runner faces the ring at 0)
  const q = Array.from({ length: n + 1 }, (_, k) => {
    const s = takeAt(map, k / n), f = at(s), out = Quaternion.RotationAxis(Vector3.Up(), short * smooth(0.6, 1, s) - headingOf(read(f, hips)));
    return take.bones.flatMap((_b, b) => { const r = out.multiply(read(f, b)); return [r.x, r.y, r.z, r.w].map((v) => Math.round(v * CAPTURE_Q)); });
  });
  return { fps, bones: take.bones, q, set: take.set, floor: '-'.repeat(n + 1), rest: take.rest };
}
/** `today` with his body in it, or `today` itself while the knob is under 2 or the take is not here. */
export function withTurnBody(scene: Scene, sk: Skeleton, name: string, today: AnimationGroup | null): AnimationGroup | null {
  const take = OWN_MOVES[TURN_FROM.clip]; if (!today || !take || !turnClipsOn()) return today;
  const sec = (today.to - today.from) / today.targetedAnimations[0].animation.framePerSecond, his = buildCaptureClip(scene, sk, name, turnBodyData(take, name, sec), sec); if (!his) return today;
  if (!TURN_LEGS_ONLY.has(name)) { today.dispose(); return his; }
  for (const h of his.targetedAnimations) {
    if (h.animation.targetProperty !== 'rotationQuaternion' || !LEG_RE.test((h.target as TransformNode).name)) continue;
    const own = today.targetedAnimations.find((t) => t.target === h.target && t.animation.targetProperty === 'rotationQuaternion')?.animation;
    if (own) own.setKeys(Array.from({ length: Math.round(sec * 60) + 1 }, (_, i) => ({ frame: today.from + (i / 60) * own.framePerSecond, value: (h.animation.evaluate((i / 60) * h.animation.framePerSecond) as Quaternion).clone() })));
    else today.addTargetedAnimation(h.animation.clone(), h.target);
  }
  his.dispose(); return today;
}
