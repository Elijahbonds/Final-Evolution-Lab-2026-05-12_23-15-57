// entryMatch — WHERE A SHOT CLIP STARTS (lane/game-shots, owner 2026-12-07: "Moves chain into each other smoothly instead of snapping
// between clips"). Motion matching, lite: one clip is already chosen (the shot the situation named); what is chosen here is the FRAME it
// is entered at.
//
// A shot clip (a gather, a finish, a footwork step) used to start at its first key whatever the body was doing: a jog's stride with the
// left foot forward went into a gather authored from a square stance, and the 0.06 s crossfade turned the difference into a 4-frame
// snap (the anim-polish layer then eases what is left of it on the upper body). Here the clip's first ENTRY_MAX01 is searched for the
// frame whose pose is closest to the body as it is now — the legs (which foot leads: the stride's own trajectory), the spine, the arms —
// and whose motion goes the same way the body's bones are already moving (the outgoing clip's velocity against the candidate's). A later
// entry costs a little (ENTRY_LATE_DEG per whole clip) so the anticipation is kept unless the pose really is closer further in.
//
// It changes only where the clip's playhead starts, how fast it runs BEFORE the release key (the caller keeps the release key on the
// meter's green and the landing on feet-down: entryPace) and how long the animator's own crossfade into it lasts (entryFade: longer when
// the body is far from the clip's entry). Nothing here moves a root, the ball, a timer or the meter: drawn only. The crossfade is the
// animator's and anim-polish's snap easing stays the one easing layer — this picks a better place to blend FROM and gives the existing
// blend the frames a big difference needs; it is not a second blend. Knob `hoops.shotEntryMatch` (0 = every clip from its first key, as before).
import { feel } from '../../feel-panel/feel';

/** 1 = a shot clip is entered at the frame that matches the body; 0 = from its first key (as before). Knob `hoops.shotEntryMatch`.
 *  SHIPPED 0 (lane/game-shots, measured): on the rig the same game with it off and on (frame-identical play: the same shots, contests
 *  and greens) moved the largest one-frame bone turn in the 8 frames after a shot's squeeze 382° → 370° summed over 13 transitions
 *  (−3 %, inside the noise; four got worse, a step-back's legs among them: a later entry runs the plant faster). The jumps there are
 *  mostly the forearms taking the ball (the carry's gather), and today's shot clips all open from one stance, so a later frame is
 *  rarely closer (it picked one in 2 of 13). It needs foot-order twins of the gathers to choose between (docs/ART-BRIEF-ANIM-SHOTS.md
 *  A7). Kept for that; the owner may try it at 1. */
export const SHOT_ENTRY_MATCH = 0;
/** The furthest into a clip an entry may start (share of the clip). Knob `hoops.shotEntryMax01`. */
export const ENTRY_MAX01 = 0.3;
/** Candidate entries searched across [0, ENTRY_MAX01]. */
export const ENTRY_STEPS = 12;
/** A later entry's cost (degrees of pose error per whole clip of lateness): the anticipation is worth keeping. */
export const ENTRY_LATE_DEG = 40;
/** An entry must beat the first key by this much (degrees, weighted mean) to be taken. */
export const ENTRY_MIN_GAIN_DEG = 3;
/** The velocity term's weight (degrees of pose error per degree-per-frame of bone velocity mismatch). */
export const ENTRY_VEL_W = 0.5;
/** The crossfade into a shot clip (the animator's own linear blend): today's 0.06 s while the pose is within ENTRY_FADE_FREE_DEG of the
 *  clip's entry, longer by ENTRY_FADE_PER_DEG for every degree past it, up to ENTRY_FADE_MAX_SEC — a stride that is far from the clip's
 *  wind-up is blended over more frames instead of snapped over four. Knob `hoops.shotEntryFadeMaxSec` (0.06 = today's fade always). */
export const ENTRY_FADE_SEC = 0.06, ENTRY_FADE_FREE_DEG = 15, ENTRY_FADE_PER_DEG = 0.0025;
export const ENTRY_FADE_MAX_SEC = 0.15;
/** The crossfade for an entry whose remaining pose error is `poseDeg`. */
export function entryFade(poseDeg: number): number {
  const max = Math.max(ENTRY_FADE_SEC, feel('hoops.shotEntryFadeMaxSec', ENTRY_FADE_MAX_SEC));
  if (!Number.isFinite(poseDeg)) return ENTRY_FADE_SEC;
  return Math.min(max, ENTRY_FADE_SEC + Math.max(0, poseDeg - ENTRY_FADE_FREE_DEG) * ENTRY_FADE_PER_DEG);
}

export const shotEntryMatchOn = (): boolean => feel('hoops.shotEntryMatch', SHOT_ENTRY_MATCH) >= 0.5;

/** The bones the match reads, and how much each counts. The legs carry the stride (which foot leads), the spine the lean, the arms the
 *  ball's carriage. The hands and fingers are the carry's and the hand IK's; the hips' turn is the root's. */
export const MATCH_BONES: Readonly<Record<string, number>> = {
  Spine: 1.2, Spine1: 1.2, Spine2: 1.2, Neck: 0.6,
  LeftArm: 0.8, RightArm: 0.8, LeftForeArm: 0.6, RightForeArm: 0.6,
  LeftUpLeg: 1.0, RightUpLeg: 1.0, LeftLeg: 1.0, RightLeg: 1.0,
};

interface Q { x: number; y: number; z: number; w: number }
interface AnimLike { targetProperty: string; framePerSecond?: number; evaluate(frame: number): unknown }
interface TALike { target: unknown; animation: AnimLike }
/** The slice of a Babylon AnimationGroup this reads (duck-typed: no Babylon value imported). */
export interface GroupLike { from: number; to: number; targetedAnimations: readonly TALike[] }
interface NodeLike { name: string; rotationQuaternion?: Q | null }

const clean = (n: string): string => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
const asQ = (v: unknown): Q | null => (v && typeof (v as Q).w === 'number' ? (v as Q) : null);
/** The angle between two rotations (degrees). */
export function quatAngleDeg(a: Q, b: Q): number {
  const d = Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w));
  return (2 * Math.acos(d) * 180) / Math.PI;
}

interface Track { node: NodeLike; w: number; anim: AnimLike }
const tracksCache = new WeakMap<object, Track[]>();
function tracksOf(g: GroupLike): Track[] {
  let t = tracksCache.get(g as object);
  if (t) return t;
  t = [];
  for (const ta of g.targetedAnimations) {
    if (ta.animation.targetProperty !== 'rotationQuaternion') continue;
    const node = ta.target as NodeLike | null;
    if (!node || typeof node.name !== 'string') continue;
    const w = MATCH_BONES[clean(node.name)];
    if (w) t.push({ node, w, anim: ta.animation });
  }
  tracksCache.set(g as object, t);
  return t;
}

export interface EntryPick {
  /** Where to start the clip (0 = its first key). */
  from01: number;
  /** The weighted pose error at the first key and at the pick (degrees). */
  cost0: number;
  cost: number;
  /** Bones the match read (0 = the clip keys none of them: no pick). */
  bones: number;
}

/**
 * The entry for `next` against the body as it is now. `prev` (the clip the body is leaving, at `prevFrame`, playing `prevStep` frames a
 * game frame) gives the bones' velocity; without it the match reads the pose alone. `maxIn01` caps the entry (the caller's: a finish
 * keeps its release key ahead).
 */
export function pickEntry(next: GroupLike, maxIn01: number, prev?: { group: GroupLike; frame: number; step: number } | null): EntryPick {
  const tracks = tracksOf(next);
  const none: EntryPick = { from01: 0, cost0: 0, cost: 0, bones: tracks.length };
  if (!tracks.length || !(next.to > next.from)) return none;
  const max01 = Math.max(0, Math.min(0.6, maxIn01));
  // the body now: each bone's rotation as last evaluated, and its velocity off the outgoing clip (deg a frame, per axis as a vector)
  const now: Array<Q | null> = tracks.map((t) => t.node.rotationQuaternion ?? null);
  const prevTracks = prev ? new Map(tracksOf(prev.group).map((t) => [t.node, t.anim])) : null;
  const velNow: Array<[number, number, number] | null> = tracks.map((t) => {
    const a = prevTracks?.get(t.node);
    if (!a || !prev) return null;
    const q1 = asQ(a.evaluate(prev.frame)), q0 = asQ(a.evaluate(prev.frame - prev.step));
    return q0 && q1 ? relVel(q0, q1) : null;
  });
  const span = next.to - next.from;
  const step = (next.targetedAnimations[0]?.animation.framePerSecond ?? 60) / 60;   // one game frame of this clip at speed 1, in its own frames
  const costAt = (k01: number): number => {
    const frame = next.from + span * k01;
    let sum = 0, wsum = 0;
    tracks.forEach((t, i) => {
      const q = asQ(t.anim.evaluate(frame)); const n = now[i];
      if (!q || !n) return;
      let c = quatAngleDeg(n, q);
      const vn = velNow[i];
      if (vn) {
        const q2 = asQ(t.anim.evaluate(Math.min(next.to, frame + Math.max(1e-3, step))));
        if (q2) { const vc = relVel(q, q2); c += ENTRY_VEL_W * Math.hypot(vc[0] - vn[0], vc[1] - vn[1], vc[2] - vn[2]); }
      }
      sum += c * t.w; wsum += t.w;
    });
    return wsum > 0 ? sum / wsum : 0;
  };
  const cost0 = costAt(0);
  let best = 0, bestCost = cost0;
  for (let k = 1; k <= ENTRY_STEPS; k++) {
    const e = (max01 * k) / ENTRY_STEPS;
    const c = costAt(e) + ENTRY_LATE_DEG * e;
    if (c < bestCost) { bestCost = c; best = e; }
  }
  if (cost0 - bestCost < ENTRY_MIN_GAIN_DEG) return { from01: 0, cost0, cost: cost0, bones: tracks.length };
  return { from01: best, cost0, cost: bestCost - ENTRY_LATE_DEG * best, bones: tracks.length };
}

/** q0 → q1 as a rotation vector (degrees): the bone's motion over that step. */
function relVel(q0: Q, q1: Q): [number, number, number] {
  // r = q1 · conj(q0)
  const x = q1.w * -q0.x + q1.x * q0.w + q1.y * -q0.z - q1.z * -q0.y;
  const y = q1.w * -q0.y - q1.x * -q0.z + q1.y * q0.w + q1.z * -q0.x;
  const z = q1.w * -q0.z + q1.x * -q0.y - q1.y * -q0.x + q1.z * q0.w;
  let w = q1.w * q0.w - q1.x * -q0.x - q1.y * -q0.y - q1.z * -q0.z;
  let s = 1; if (w < 0) { s = -1; w = -w; }
  const sn = Math.hypot(x, y, z);
  if (sn < 1e-9) return [0, 0, 0];
  const ang = (2 * Math.atan2(sn, w) * 180) / Math.PI;
  return [(x * s / sn) * ang, (y * s / sn) * ang, (z * s / sn) * ang];
}

/**
 * The pace of a clip entered at `from01` so its KEY (seconds into the clip at speed 1: a finish's release key, or the clip's end for a
 * gather) still lands `keySec` of game time after the start: the clip runs (key − from01·len) / keySec until the key. A finish switches
 * back to `speedRatio` at its release key (the caller's), so its landing key still lands on feet-down.
 */
export function entryPace(lenSec: number, keyInClipSec: number, keySec: number, from01: number): number {
  const left = Math.max(1e-3, keyInClipSec - from01 * lenSec);
  return left / Math.max(1e-3, keySec);
}
/** The largest entry that leaves at least `keepShare` of the clip before its key (a finish keeps its wind-up before the release). */
export function maxEntryBefore(lenSec: number, keyInClipSec: number, keepShare = 0.5): number {
  if (!(lenSec > 0)) return 0;
  return Math.max(0, Math.min(feel('hoops.shotEntryMax01', ENTRY_MAX01), (keyInClipSec * (1 - keepShare)) / lenSec));
}
