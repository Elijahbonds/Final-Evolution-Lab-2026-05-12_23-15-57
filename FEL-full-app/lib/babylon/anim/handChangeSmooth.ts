/**
 * #19 Smooth hand changes (behind `hoops.handChangeSmoothOn`, default OFF).
 *
 * Code-built carry-led crossing layer:
 * - Ball crosses first, old ball arm follows the ball, new arm meets it.
 * - Rate-limits each arm bone's turn per frame to <= 25 deg (TUNE).
 * - Enforces auto-hand rest crossing cadence <= 1 per 1.5 s at rest.
 * - When OFF, returns input arm tracks byte-identically with zero per-frame allocations.
 */
import { AdditiveQuat } from './AdditiveTrack';
import { handChangeSmoothOn } from '../hoops/phase4Switches';

export const HAND_CHANGE_MAX_ARM_TURN_DEG = 25;
export const HAND_CHANGE_REST_GAP_SEC = 1.5;
export const HAND_CHANGE_REST_SPEED_MPS = 0.6;

export type ArmSide = 'left' | 'right';
export type Quat4 = [number, number, number, number];

export interface ArmChainTrack {
  leftArm: Quat4;
  leftForeArm: Quat4;
  rightArm: Quat4;
  rightForeArm: Quat4;
}

export interface HandChangeCrossState {
  /** Crossing progress in [0, 1]. */
  progress01: number;
  /** Old ball hand before the swap. */
  fromSide: ArmSide;
  /** New ball hand after the swap. */
  toSide: ArmSide;
}

export interface CrossingWeights {
  ballCross01: number;
  oldArmFollow01: number;
  newArmMeet01: number;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

function normalizeQuat(q: Quat4): Quat4 {
  const q0 = finite(q[0], 0), q1 = finite(q[1], 0), q2 = finite(q[2], 0), q3 = finite(q[3], 1);
  const len = Math.hypot(q0, q1, q2, q3);
  if (!(len > 1e-8)) return [0, 0, 0, 1];
  const inv = 1 / len;
  return [q0 * inv, q1 * inv, q2 * inv, q3 * inv];
}

function mulQuat(a: Quat4, b: Quat4): Quat4 {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3];
  const bx = b[0], by = b[1], bz = b[2], bw = b[3];
  return normalizeQuat([
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ]);
}

function axisAngleQuat(ax: number, ay: number, az: number, rad: number): Quat4 {
  const half = rad * 0.5;
  const s = Math.sin(half);
  return normalizeQuat([ax * s, ay * s, az * s, Math.cos(half)]);
}

/** Angular distance in degrees between two unit quaternions (shortest arc). */
export function quatAngleDeg(a: Quat4, b: Quat4): number {
  const na = normalizeQuat(a);
  const nb = normalizeQuat(b);
  const dot = Math.min(1, Math.abs(na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2] + na[3] * nb[3]));
  return 2 * Math.acos(dot) * RAD_TO_DEG;
}

/** Shortest-arc slerp from `prev` toward `target`, clamped to `maxDeg` per frame. */
export function clampQuatTurnDeg(prev: Quat4, target: Quat4, maxDeg = HAND_CHANGE_MAX_ARM_TURN_DEG): Quat4 {
  const a = normalizeQuat(prev);
  let b = normalizeQuat(target);
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (dot < 0) {
    dot = -dot;
    b = [-b[0], -b[1], -b[2], -b[3]];
  }
  dot = Math.min(1, dot);
  const angleRad = 2 * Math.acos(dot);
  const maxRad = Math.max(0, finite(maxDeg, HAND_CHANGE_MAX_ARM_TURN_DEG)) * DEG_TO_RAD;
  if (angleRad <= maxRad || angleRad < 1e-6) return b;
  const t = maxRad / angleRad;
  const halfAngle = angleRad * 0.5;
  const sinHalf = Math.sin(halfAngle);
  if (sinHalf < 1e-6) {
    return normalizeQuat([
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
      a[3] + (b[3] - a[3]) * t,
    ]);
  }
  const w0 = Math.sin((1 - t) * halfAngle) / sinHalf;
  const w1 = Math.sin(t * halfAngle) / sinHalf;
  return normalizeQuat([
    a[0] * w0 + b[0] * w1,
    a[1] * w0 + b[1] * w1,
    a[2] * w0 + b[2] * w1,
    a[3] * w0 + b[3] * w1,
  ]);
}

const finite = (v: number, fallback = 0): number => (Number.isFinite(v) ? v : fallback);
const clamp01 = (v: number): number => Math.max(0, Math.min(1, finite(v, 0)));

/**
 * Carry-led crossing weights:
 * 1. Ball crosses first (0.00 -> 0.55)
 * 2. Old ball arm follows across the front (0.15 -> 0.80)
 * 3. New catching arm comes in to meet the ball (0.30 -> 1.00)
 */
export function crossingWeights(progress01: number): CrossingWeights {
  const p = clamp01(progress01);
  return {
    ballCross01: clamp01(p / 0.55),
    oldArmFollow01: clamp01((p - 0.15) / 0.65),
    newArmMeet01: clamp01((p - 0.3) / 0.7),
  };
}

/**
 * Guarded auto-hand rest cadence check:
 * At rest (speed <= 0.6 m/s), allow at most one auto hand change per 1.5 s.
 */
export function canAutoHandCrossAtRest(
  speedMps: number,
  sinceLastCrossSec: number,
  gapSec = HAND_CHANGE_REST_GAP_SEC,
): boolean {
  const spd = finite(speedMps, 0);
  const elapsed = finite(sinceLastCrossSec, 0);
  const gap = finite(gapSec, HAND_CHANGE_REST_GAP_SEC);
  if (spd > HAND_CHANGE_REST_SPEED_MPS) return true;
  return elapsed >= gap;
}

/** Switch-gated rest auto-cross guard (N-1): returns true when switch is OFF, enforces 1.5 s cadence when ON. */
export function allowRestAutoCross(
  speedMps: number,
  sinceLastCrossSec: number,
  serverOn?: boolean,
): boolean {
  if (!handChangeSmoothOn(serverOn)) return true;
  return canAutoHandCrossAtRest(speedMps, sinceLastCrossSec, HAND_CHANGE_REST_GAP_SEC);
}

/**
 * Upper-body additive arm smoothing layer for #19.
 * Uses AdditiveQuat per bone so idle/unkeyed bones never compound across frames.
 */
export class HandChangeSmoothLayer {
  private readonly tracks = {
    leftArm: new AdditiveQuat(),
    leftForeArm: new AdditiveQuat(),
    rightArm: new AdditiveQuat(),
    rightForeArm: new AdditiveQuat(),
  };
  private prev: ArmChainTrack | null = null;
  /** The last step was still short of the pose it was given: the crossing is over only when the arms are home. */
  behind = false;
  private lastRestCrossSec = -Infinity;

  reset(): void {
    this.tracks.leftArm.reset();
    this.tracks.leftForeArm.reset();
    this.tracks.rightArm.reset();
    this.tracks.rightForeArm.reset();
    this.prev = null;
    this.behind = false;
    this.lastRestCrossSec = -Infinity;
  }

  /** Enforce <= 1 auto hand cross per 1.5 s while at rest. */
  allowRestAutoCross(nowSec: number, speedMps: number, serverOn?: boolean): boolean {
    if (!handChangeSmoothOn(serverOn)) return true;
    const elapsed = Number.isFinite(this.lastRestCrossSec) ? nowSec - this.lastRestCrossSec : HAND_CHANGE_REST_GAP_SEC;
    if (!canAutoHandCrossAtRest(speedMps, elapsed)) return false;
    this.lastRestCrossSec = nowSec;
    return true;
  }

  /**
   * No crossing runs: remember the pose as it is drawn, change nothing. The next crossing's turn limit starts from it.
   * (lane/hoops-p4-fix: the layer kept the last frame of the crossing before, so the next one began by drawing the arms there: 55 degrees in one frame.)
   */
  watch(drawn: ArmChainTrack): void {
    this.tracks.leftArm.reset(); this.tracks.leftForeArm.reset(); this.tracks.rightArm.reset(); this.tracks.rightForeArm.reset();
    this.prev = drawn; this.behind = false;
  }

  /**
   * Apply carry-led crossing delta and <= 25 deg/frame turn limit to both arm chains.
   * When `hoops.handChangeSmoothOn` is OFF, returns `input` untouched (byte-identical).
   */
  step(
    input: ArmChainTrack,
    cross: HandChangeCrossState | null,
    maxTurnDeg = HAND_CHANGE_MAX_ARM_TURN_DEG,
    serverOn?: boolean,
  ): ArmChainTrack {
    if (!handChangeSmoothOn(serverOn)) return input;

    this.behind = false;
    const w = cross ? crossingWeights(cross.progress01) : null;
    const fromRight = cross?.fromSide === 'right';
    const followRad = w ? Math.sin(w.oldArmFollow01 * Math.PI) * (8 * DEG_TO_RAD) : 0;
    const meetRad = w ? Math.sin(w.newArmMeet01 * Math.PI) * (10 * DEG_TO_RAD) : 0;

    const applyBone = (key: keyof ArmChainTrack, raw: Quat4, deltaRad: number): Quat4 => {
      const tr = this.tracks[key];
      const baseArr = tr.baseFor(raw[0], raw[1], raw[2], raw[3]);
      const base: Quat4 = [baseArr[0], baseArr[1], baseArr[2], baseArr[3]];
      const desired = Math.abs(deltaRad) > 1e-6
        ? mulQuat(base, axisAngleQuat(0, 1, 0, deltaRad))
        : normalizeQuat(base);
      const out = this.prev ? clampQuatTurnDeg(this.prev[key], desired, maxTurnDeg) : desired;
      if (this.prev && quatAngleDeg(out, desired) > 0.5) this.behind = true;
      tr.wrote(out[0], out[1], out[2], out[3]);
      return out;
    };

    const leftArmDelta = cross ? (fromRight ? meetRad : -followRad) : 0;
    const rightArmDelta = cross ? (fromRight ? followRad : -meetRad) : 0;
    const leftForeDelta = leftArmDelta * 0.6;
    const rightForeDelta = rightArmDelta * 0.6;

    const out: ArmChainTrack = {
      leftArm: applyBone('leftArm', input.leftArm, leftArmDelta),
      leftForeArm: applyBone('leftForeArm', input.leftForeArm, leftForeDelta),
      rightArm: applyBone('rightArm', input.rightArm, rightArmDelta),
      rightForeArm: applyBone('rightForeArm', input.rightForeArm, rightForeDelta),
    };
    this.prev = out;
    return out;
  }
}


export interface HandChangeMountCarryRead {
  active: boolean;
  hand: 'Left' | 'Right';
  speedMps: number;
  timeSec: number;
}

export interface HandChangeSmoothHandle {
  dispose(): void;
  readonly crossings: number;
  readonly lastWeights: CrossingWeights | null;
}

interface LikeNode {
  name?: string;
  rotationQuaternion?: { x: number; y: number; z: number; w: number; set?(x: number, y: number, z: number, w: number): void } | null;
}
interface LikeSkeleton { bones?: Array<{ name: string; getTransformNode?: () => LikeNode | null }> }
interface LikeScene {
  onBeforeRenderObservable?: { add(fn: () => void): unknown; remove(obs: unknown): void };
  getEngine?: () => { getDeltaTime?: () => number } | null;
}

function findArmNode(skeleton: LikeSkeleton | null | undefined, suffixes: string[]): LikeNode | null {
  if (!skeleton?.bones) return null;
  for (const b of skeleton.bones) {
    const n = b.name.toLowerCase();
    if (suffixes.some((suf) => n.endsWith(suf))) {
      return b.getTransformNode ? b.getTransformNode() : null;
    }
  }
  return null;
}

function readNodeQuat(node: LikeNode | null): Quat4 {
  const q = node?.rotationQuaternion;
  if (!q) return [0, 0, 0, 1];
  return normalizeQuat([q.x, q.y, q.z, q.w]);
}

function writeNodeQuat(node: LikeNode | null, q: Quat4): void {
  const cur = node?.rotationQuaternion;
  if (!cur) return;
  if (typeof cur.set === 'function') cur.set(q[0], q[1], q[2], q[3]);
  else { cur.x = q[0]; cur.y = q[1]; cur.z = q[2]; cur.w = q[3]; }
}

/**
 * Mounts HandChangeSmoothLayer on a character skeleton after tree + carry.
 * When `hoops.handChangeSmoothOn` is OFF, returns immediately each frame with zero allocations.
 */
export function mountHandChangeSmooth(opts: {
  scene: LikeScene | null | undefined;
  skeleton: LikeSkeleton | null | undefined;
  readCarry: () => HandChangeMountCarryRead | null;
  serverOn?: boolean;
}): HandChangeSmoothHandle {
  const layer = new HandChangeSmoothLayer();
  let prevSide: ArmSide | null = null;
  let lastRestSwapSec = -Infinity;
  let cross: HandChangeCrossState | null = null;
  let crossings = 0;
  let lastWeights: CrossingWeights | null = null;
  const CROSS_DURATION_SEC = 0.22;

  const leftArm = findArmNode(opts.skeleton, ['leftarm', 'arm_l']);
  const leftForeArm = findArmNode(opts.skeleton, ['leftforearm', 'forearm_l']);
  const rightArm = findArmNode(opts.skeleton, ['rightarm', 'arm_r']);
  const rightForeArm = findArmNode(opts.skeleton, ['rightforearm', 'forearm_r']);

  const stepOnce = (): void => {
    if (!handChangeSmoothOn(opts.serverOn)) return;
    const c = opts.readCarry();
    if (!c || !c.active) {
      prevSide = null;
      cross = null;
      layer.reset();
      return;
    }
    const side: ArmSide = c.hand === 'Left' ? 'left' : 'right';
    const dtSec = Math.min(0.05, Math.max(1 / 120, finite(opts.scene?.getEngine?.()?.getDeltaTime?.() ?? 16.67, 16.67) / 1000));
    if (prevSide && prevSide !== side) {
      const elapsed = c.timeSec - lastRestSwapSec;
      if (allowRestAutoCross(c.speedMps, elapsed, opts.serverOn)) {
        cross = { progress01: 0, fromSide: prevSide, toSide: side };
        crossings++;
        if (c.speedMps < HAND_CHANGE_REST_SPEED_MPS) lastRestSwapSec = c.timeSec;
      }
    }
    prevSide = side;
    if (cross) {
      cross.progress01 = clamp01(cross.progress01 + dtSec / CROSS_DURATION_SEC);
      lastWeights = crossingWeights(cross.progress01);
    }
    const track: ArmChainTrack = {
      leftArm: readNodeQuat(leftArm),
      leftForeArm: readNodeQuat(leftForeArm),
      rightArm: readNodeQuat(rightArm),
      rightForeArm: readNodeQuat(rightForeArm),
    };
    if (!cross && !layer.behind) { layer.watch(track); return; }
    const out = layer.step(track, cross, HAND_CHANGE_MAX_ARM_TURN_DEG, opts.serverOn);
    writeNodeQuat(leftArm, out.leftArm);
    writeNodeQuat(leftForeArm, out.leftForeArm);
    writeNodeQuat(rightArm, out.rightArm);
    writeNodeQuat(rightForeArm, out.rightForeArm);
    if (cross && cross.progress01 >= 1) cross = null;
  };

  const obs = opts.scene?.onBeforeRenderObservable?.add(stepOnce) ?? null;
  return {
    dispose() {
      if (obs && opts.scene?.onBeforeRenderObservable) opts.scene.onBeforeRenderObservable.remove(obs as never);
      layer.reset();
      cross = null;
    },
    get crossings() { return crossings; },
    get lastWeights() { return lastWeights; },
  };
}
