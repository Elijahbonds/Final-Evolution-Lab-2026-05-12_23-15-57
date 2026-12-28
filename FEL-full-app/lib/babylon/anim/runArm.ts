// RUN ARM (2026-12-16, owner: "it still feels off with the arm movement, the arms look bent") — a ball handler's free arm at a run.
//
// The carry pinned the free hand to a fixed spot beside an upright hip. The body leans into a run, so the shoulder comes forward and
// down over that spot and the arm folds up to reach it: measured on the hero, the elbow was shut to 27–55° with the hand 10–20 cm from
// its own shoulder. A runner's arm is the other way round — it swings from the SHOULDER with the elbow held near a right angle — so the
// hand's place is worked out here from where the shoulder is.
//
// Pure: angles and lengths only, in the body's frame (x out to the arm's own side, y up, z ahead).
import { feel } from '../../feel-panel/feel';   // (lane/motion-clips: `dribbleElbow` alone reads a knob)

const D = Math.PI / 180;
/** The upper arm off hanging straight down (degrees, + = ahead) at the back and the front of the swing, at a sprint. [TUNE] */
export const RUN_UPPER_BACK_DEG = -48;
export const RUN_UPPER_FRONT_DEG = 16;
/** The elbow's inside angle at the back and the front of the swing (180 = straight): it opens behind and closes a little ahead. [TUNE] */
export const RUN_ELBOW_BACK_DEG = 108;
export const RUN_ELBOW_FRONT_DEG = 88;
/** The share of the sprint's swing a jog keeps. [TUNE] */
export const RUN_SWING_JOG = 0.6;
/** The elbow's carry away from the ribs, and the hand's drift back in across them (degrees). [TUNE] */
export const RUN_ELBOW_OUT_DEG = 13;
export const RUN_HAND_IN_DEG = 4;

/** The ball handler's free arm swings from the shoulder at a run (feel knob `hoops.offArmRun`; 0 = the fixed spot by the hip, as before). */
export const OFF_ARM_RUN = 1;

export interface RunArm { hand: { x: number; y: number; z: number }; elbow: { x: number; y: number; z: number }; elbowDeg: number }

/**
 * Where the elbow and the hand are from the shoulder. `swing` −1 (back) … +1 (ahead); `intensity` 0 (jog) … 1 (sprint); the bones'
 * lengths in metres.
 */
export function runArmPose(swing: number, intensity: number, upperM: number, foreM: number): RunArm {
  const u = (Math.max(-1, Math.min(1, swing)) + 1) / 2, big = RUN_SWING_JOG + (1 - RUN_SWING_JOG) * Math.max(0, Math.min(1, intensity));
  const mid = (RUN_UPPER_BACK_DEG + RUN_UPPER_FRONT_DEG) / 2, half = (RUN_UPPER_FRONT_DEG - RUN_UPPER_BACK_DEG) / 2;
  const upper = (mid + (u * 2 - 1) * half * big) * D;
  const elbowDeg = RUN_ELBOW_BACK_DEG + (RUN_ELBOW_FRONT_DEG - RUN_ELBOW_BACK_DEG) * u;
  const fore = upper + (180 - elbowDeg) * D;
  const out = RUN_ELBOW_OUT_DEG * D, inn = RUN_HAND_IN_DEG * D;
  const elbow = { x: Math.sin(out) * upperM, y: -Math.cos(upper) * Math.cos(out) * upperM, z: Math.sin(upper) * Math.cos(out) * upperM };
  const hand = { x: elbow.x - Math.sin(inn) * foreM, y: elbow.y - Math.cos(fore) * Math.cos(inn) * foreM, z: elbow.z + Math.sin(fore) * Math.cos(inn) * foreM };
  return { hand, elbow, elbowDeg };
}

// ── the captures: an elbow that was recorded shut ─────────────────────────────────────────────────────────────────────────────
// The run captures key the HAND off the hips, so the captured runner's own shoulder and arm length are baked in; on these bodies the
// same hand spot shuts the elbow (34–81° through bball_mc_run). The hand is moved out along its line from the shoulder until the elbow
// is at least this open; a knee eases it in, so the swing's own rhythm stays.
/** [TUNE] */
export const CAPTURE_ELBOW_MIN_DEG = 78;
export const CAPTURE_ELBOW_KNEE_DEG = 115;
/** The loops this is for: running and back-pedalling, where no hand is on a ball or a man. */
export const CAPTURE_OPEN_ARMS: ReadonlySet<string> = new Set(['bball_mc_run', 'bball_mc_dribble_run', 'bball_mc_dribble_jog', 'bball_mc_defend_backpedal']);

/** lane/motion-clips (2026-12-28): the standing dribble. Its ball hand was recorded so high that on these bodies it came to the shoulder, the
 *  elbow folded to 18 degrees (162 of bend) for a third of the loop, and any crouch that solves the arm again swung the forearm and the wrist
 *  with it. Opened to this much at least; from the knee up the arm is as recorded, so the low half of the dribble is untouched. */
export const DRIBBLE_ELBOW_MIN_DEG = 42;
export const DRIBBLE_ELBOW_KNEE_DEG = 65;
export const DRIBBLE_OPEN_ARM = 'bball_mc_dribble_idle';
/** The build options for it: nothing for any other clip, and nothing with the knob `anim.dribbleElbowOpen` at 0. */
export function dribbleElbow(name: string): { openElbowsDeg?: number; openElbowsKneeDeg?: number } {
  const min = name === DRIBBLE_OPEN_ARM ? feel('anim.dribbleElbowOpen', DRIBBLE_ELBOW_MIN_DEG) : 0;
  return min > 0 ? { openElbowsDeg: min, openElbowsKneeDeg: Math.max(DRIBBLE_ELBOW_KNEE_DEG, min) } : {};
}

/** The elbow (degrees) a recorded one opens to: never under `min`, unchanged from `knee` up, in order between. */
export function openedElbowDeg(deg: number, min = CAPTURE_ELBOW_MIN_DEG, knee = Math.max(CAPTURE_ELBOW_KNEE_DEG, CAPTURE_ELBOW_MIN_DEG)): number {
  return deg >= knee ? deg : min + (knee - min) * (Math.max(0, deg) / knee);
}
/** How far the hand must be from the shoulder for that: the recorded reach in, the opened reach out (metres). */
export function openedReach(reachM: number, upperM: number, foreM: number, min = CAPTURE_ELBOW_MIN_DEG, knee?: number): number {
  const c = (upperM * upperM + foreM * foreM - reachM * reachM) / (2 * upperM * foreM);
  const deg = Math.acos(Math.max(-1, Math.min(1, c))) / D, open = openedElbowDeg(deg, min, knee) * D;
  return open <= deg * D ? reachM : Math.sqrt(upperM * upperM + foreM * foreM - 2 * upperM * foreM * Math.cos(open));
}
