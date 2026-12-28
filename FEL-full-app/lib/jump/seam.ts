// seam — the measured jump, typed, for the lanes that come after this one (JUMP-PRO, 2026-10-24; owner: "leave a
// clean, typed seam: a verified best jump per type with its trust level"). Real vertical unlocks dunks, the avatar's
// jump rating follows the real number, beat-my-vertical challenges — each reads a JumpRecord, never a T5Extra.
//
// FAIRNESS (owner rule): a real rep never sells an advantage in ranked, staked or paid play. This seam only describes
// the jump; whoever consumes it in a game applies that rule (lib/feel-panel already refuses knobs there).
// TEENS: `power` is never on a record (owner 2026-10-24: body weight and power are adults only, and never shown to a
// teen); a teen's record is the caller's to keep on the device (lib/screen/kid.ts, lib/mirror/deviceProgress.ts).
//
// Pure.
import type { PoseFrame } from '@/lib/pose/landmarks';
import { calibrateFront, type FrontCalibration } from '@/lib/assess/calibration';
import { gradeT5 } from '@/lib/assess/graders/t5-cmj';
import { poseHz, type T5Extra } from '@/lib/assess/scoring';
import { STAND_MS } from '@/lib/coach/readiness/thresholds';
import { verifyJump, type TrustLevelHook, type VerifyBlock } from './session';

/** The jump types the owner listed. Only 'cmj' and 'repeated' are read today (docs/JUMP-PRO.md: approach and drop). */
export type JumpType = 'cmj' | 'approach' | 'drop' | 'repeated';

export interface JumpRecord {
  type: JumpType;
  /** The take-off-velocity height (cm) and its 95 % range. */
  heightCm: number;
  plusMinusCm: number | null;
  /** The owner's verified rule; when false, why. */
  verified: boolean;
  blocks: VerifyBlock[];
  source: 'live' | 'slowmo';
  /** The frame rate it was timed at, and PR #424's trust level when the caller has it. */
  fps: number;
  trust: TrustLevelHook | null;
  /** RSI for a repeated-jump record (best rebound), else null. */
  rsi: number | null;
}

/**
 * The best jump of a T5 read as a record: the VERIFIED best when one verifies (a clean jump can verify while a higher,
 * flagged one does not), else the best with its blocks. Null when no jump counted.
 */
export function bestJumpRecord(t5: T5Extra, ctx: { source: 'live' | 'slowmo'; trust?: TrustLevelHook | null }): JumpRecord | null {
  const valid = t5.jumps.filter((j) => j.valid);
  if (!valid.length) return null;
  const check = (j: (typeof valid)[number]) => verifyJump(j, { poseHz: t5.poseFps, source: ctx.source, trust: ctx.trust ?? null });
  const verifiedOnes = valid.map((j) => ({ j, v: check(j) })).filter((x) => x.v.verified);
  const pick = verifiedOnes.length
    ? verifiedOnes.reduce((a, b) => (b.j.heightCm > a.j.heightCm ? b : a))
    : (() => { const j = valid.reduce((a, b) => (b.heightCm > a.heightCm ? b : a)); return { j, v: check(j) }; })();
  return {
    type: 'cmj',
    heightCm: pick.j.heightCm,
    plusMinusCm: pick.j.heightSdCm != null ? Math.round(1.96 * pick.j.heightSdCm * 10) / 10 : t5.heightPlusMinusCm,
    verified: pick.v.verified, blocks: pick.v.blocks, source: ctx.source, fps: t5.poseFps, trust: ctx.trust ?? null, rsi: null,
  };
}

/** Every record a T5 read gives: the jump ('cmj'), and when the jumps rebounded, the repeated-jump record (RSI). */
export function jumpRecords(t5: T5Extra, ctx: { source: 'live' | 'slowmo'; trust?: TrustLevelHook | null }): JumpRecord[] {
  const cmj = bestJumpRecord(t5, ctx);
  if (!cmj) return [];
  const rb = t5.rebounds;
  if (!rb?.bestRsi) return [cmj];
  const best = rb.rebounds.reduce((a, b) => (b.rsi > a.rsi ? b : a));
  const j = t5.jumps.find((x) => x.index === best.to)!;
  const v = verifyJump(j, { poseHz: t5.poseFps, source: ctx.source, trust: ctx.trust ?? null });
  return [cmj, {
    type: 'repeated', heightCm: j.heightCm, plusMinusCm: j.heightSdCm != null ? Math.round(1.96 * j.heightSdCm * 10) / 10 : null,
    verified: v.verified, blocks: v.blocks, source: ctx.source, fps: t5.poseFps, trust: ctx.trust ?? null, rsi: rb.bestRsi,
  }];
}

// ── a whole take in one call (GROUP-SESSIONS, 2026-12-28) ──────────────────────────────────────────────────────────

/** The stand is looked for every this-many frames (the live takes' own pace: lib/combine/jumpTake.ts READ_EVERY). */
const STAND_SCAN_EVERY = 6;

export interface JumpTakeRead {
  /** The best jump of the take in cm (bestJumpRecord's choice: the verified best when one verifies, else the best that
   *  counted). null: no still stand was found to measure from, or no jump counted. */
  bestCm: number | null;
  /** The owner's verified rule (lib/jump/session.ts verifyJump) passed for that jump. */
  verified: boolean;
}

/**
 * The first still stand in the take: the same read the live takes use (calibrateFront over STAND_MS, the readiness
 * check's stand), tried on a sliding window. null when the athlete never stood still, facing the camera, in the shot.
 */
export function findStand(frames: readonly PoseFrame[], aspect: number): { front: FrontCalibration; fromT: number } | null {
  let lo = 0;
  for (let i = 0; i < frames.length; i++) {
    const t = frames[i].t;
    while (frames[lo].t < t - STAND_MS) lo++;
    if (i % STAND_SCAN_EVERY || t - frames[0].t < STAND_MS * 0.9) continue;
    const r = calibrateFront(frames.slice(lo, i + 1), aspect, STAND_MS);
    if (r.ok) return { front: r.value, fromT: frames[lo].t };
  }
  return null;
}

/**
 * A recorded take read the checked way, in one call: the stand (findStand), the Mirror's jump grader over everything
 * from that stand on (gradeT5, with lib/jump's re-timing and its refusals, unchanged), and the best jump with the
 * verified rule (bestJumpRecord). No number is decided here; a take read this way and the same take read by those
 * three calls give the same height (lib/jump/seam.test.ts).
 */
export function readJumpTake(frames: readonly PoseFrame[], o: { aspect: number; cameraFps?: number | null }): JumpTakeRead {
  const none: JumpTakeRead = { bestCm: null, verified: false };
  if (frames.length < 2 || !(o.aspect > 0)) return none;
  const stand = findStand(frames, o.aspect);
  if (!stand) return none;
  const take = frames.filter((f) => f.t >= stand.fromT);
  const hz = poseHz(take);
  const res = gradeT5(take, { calibration: { aspect: o.aspect, front: stand.front, side: null }, aspect: o.aspect, poseHz: hz, cameraFps: o.cameraFps ?? null });
  const rec = bestJumpRecord(res.t5, { source: 'live' });
  return rec ? { bestCm: rec.heightCm, verified: rec.verified } : none;
}
