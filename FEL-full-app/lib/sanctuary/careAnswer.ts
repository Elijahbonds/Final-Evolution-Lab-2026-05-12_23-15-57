/**
 * THE CARE ANSWER (lane/finish-p6, 2026-12-15; phase 6 of docs/PLAN-FINISH-10PHASE.md: "every care action answers within 3 frames on
 * the rig: the partner turns to you, reacts with a clip, and a care sound plays on that frame").
 *
 * Before this, a care press set the creature's act (its pose changed on the next frame) and nothing else: the body turned toward you
 * at the garden's walking turn rate (life.ts TURN_RATE, 6 rad/s: half a second to face you from behind), and no sound played. Now,
 * with `sanctuary.careAnswerOn` (1; 0 = exactly as before):
 *
 *   turn    the head turns to you at once (HEAD_TURN_RATE, up to HEAD_MAX either side of the body) and the body follows at
 *           CARE_TURN_RATE while the creature attends to you (a care act, or ATTEND_SEC after a press it could not take)
 *   clip    the act's own pose (pet: a wiggle; eat: a chew; fetch: off after the ball; train: a hop and a spin; refuse: a head shake),
 *           with a squash-and-stretch pop (POP_SEC, POP_AMP) on its first frames so the answer reads at phone size
 *   sound   a care cue (careSound.ts), started on the press itself, so it is heard on the frame the answer starts
 *
 * A press the creature cannot take (a cooldown, no fruit, no room to throw, a sleeping creature's play) is still answered: it looks
 * at you, and a soft "nope" plays. Pure: no Babylon, no clock, no audio. Every number is this lane's first cut ([TUNE]); no shipped
 * feel number is changed (life.ts TURN_RATE stays 6 for everything else).
 */

import type { CareAction } from './care';

/** sanctuary.careAnswerOn: 1 = the care answer above; 0 = a care press only sets the act (as before). */
export const SANCTUARY_CARE_ANSWER_ON = 1;
/** sanctuary.careTurnRate: the body's turn toward you while it attends to you (rad/s). The garden's walking turn is 6. */
export const CARE_TURN_RATE = 12;
/** The head's turn toward you (rad/s), and how far it turns either side of the body (rad). */
export const HEAD_TURN_RATE = 25;
export const HEAD_MAX = 1.1;
/** How long a creature keeps looking at you after a press it could not take (s). */
export const ATTEND_SEC = 1.6;
/** The answer's pop: a squash-and-stretch over its first POP_SEC (about 13 frames), up to POP_AMP of the body's height. */
export const POP_SEC = 0.22;
export const POP_AMP = 0.14;
/** The rig's bar (docs/PLAN-FINISH-10PHASE.md, "The top-game bar": controls): the answer starts within this many game frames. */
export const ANSWER_FRAMES = 3;

/** Every care action the garden knows (train only with sanctuary.trainOn). */
export type CareVerb = CareAction;
/** The care cues (careSound.ts): one per action, the refusal, and a soft "nope" for a press that could not be taken. */
export type CareCue = 'pet' | 'feed' | 'play' | 'train' | 'refuse' | 'nope';
export type PressOutcome = 'ok' | 'cooldown' | 'full' | 'asleep' | 'noFruit' | 'noRoom';

/** The cue a press plays. */
export function cueFor(action: CareVerb, outcome: PressOutcome): CareCue {
  if (outcome === 'ok') return action;
  if (outcome === 'full') return 'refuse';
  return 'nope';
}

/** The act the press shows (the life sim's own act names); null = no act change (the creature only looks at you). */
export function actFor(action: CareVerb, outcome: PressOutcome): 'pet' | 'eat' | 'fetch' | 'train' | 'refuse' | null {
  if (outcome === 'full') return 'refuse';
  if (outcome !== 'ok') return null;
  return action === 'feed' ? 'eat' : action === 'play' ? 'fetch' : action;
}

const TWO_PI = Math.PI * 2;
/** An angle in (−π, π]. */
export function wrapPi(a: number): number {
  let d = a % TWO_PI;
  if (d > Math.PI) d -= TWO_PI; else if (d <= -Math.PI) d += TWO_PI;
  return d;
}

/** The yaw from (x, z) toward (tx, tz) (the life sim's convention: atan2(dx, dz)). */
export function yawTo(x: number, z: number, tx: number, tz: number): number { return Math.atan2(tx - x, tz - z); }

/**
 * One step of the head's look: from `cur` (relative to the body) toward the player, at `rate`, never past `max` either side.
 * `want` is the yaw to the player in the world; `bodyYaw` the body's. Attention off: the head eases back to straight ahead.
 */
export function stepHeadYaw(cur: number, bodyYaw: number, want: number, dt: number, o: { attend: boolean; rate?: number; max?: number }): number {
  const rate = (o.rate ?? HEAD_TURN_RATE) * dt, max = o.max ?? HEAD_MAX;
  const goal = o.attend ? Math.max(-max, Math.min(max, wrapPi(want - bodyYaw))) : 0;
  const d = goal - cur;
  return cur + Math.max(-rate, Math.min(rate, d));
}

/** The pop's height multiplier `sec` after the answer started (1 outside it): up, then a little squash, then still. */
export function popAt(sec: number, amp = POP_AMP): number {
  if (sec < 0 || sec >= POP_SEC) return 1;
  const k = sec / POP_SEC;
  return 1 + amp * Math.sin(k * Math.PI) * (1 - 0.6 * k) - amp * 0.35 * Math.sin(k * Math.PI * 2) * k;
}

/** How far the creature's face points from the player (rad, 0..π): the body's yaw plus the head's, against the yaw to the player. */
export function faceError(bodyYaw: number, headYaw: number, want: number): number {
  return Math.abs(wrapPi(want - (bodyYaw + headYaw)));
}

/**
 * The rig's reading of one press (and the vitest sim's): per frame after the press, the act, how far the face points from you, the
 * pop and whether the cue had sounded. Returns the first frame (1 = the first frame drawn after the press) where each part of the
 * answer shows, or null if it never did within the frames given:
 *   turn   the face has come at least TURN_SEEN (45°) round toward you since the press, or is already within FACING (25°) of you.
 *          (The old walking turn, 6 rad/s, comes 17° round in 3 frames: the bar tells the answer from what was there.)
 *   clip   the expected act is on and the pose moved (the pop is off 1), or, for a press it could not take, the head moved
 *   sound  the cue was started (frame 0: on the press itself, before the next frame)
 */
export const TURN_SEEN = (45 * Math.PI) / 180;
export const FACING = (25 * Math.PI) / 180;
export interface AnswerFrame { act: string; err: number; pop: number; head: number; sounded: boolean }
export interface AnswerReading { turn: number | null; clip: number | null; sound: number | null; facedBy: number | null }
export function readAnswer(atPress: { err: number; head: number; sounded: boolean }, frames: readonly AnswerFrame[], wantAct: string | null): AnswerReading {
  let turn: number | null = null, clip: number | null = null, sound: number | null = atPress.sounded ? 0 : null, facedBy: number | null = null;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i], n = i + 1;
    if (turn === null && (f.err <= atPress.err - TURN_SEEN || f.err <= FACING)) turn = n;
    if (facedBy === null && f.err <= FACING) facedBy = n;
    if (clip === null && (wantAct ? f.act === wantAct && Math.abs(f.pop - 1) > 1e-3 : Math.abs(f.head - atPress.head) > 1e-3)) clip = n;
    if (sound === null && f.sounded) sound = n;
  }
  return { turn, clip, sound, facedBy };
}
