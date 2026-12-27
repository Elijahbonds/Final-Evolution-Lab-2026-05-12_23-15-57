/**
 * #20 Varied contact reactions (behind `hoops.contactReactVariedOn`, default OFF).
 *
 * Pure visual upper-body additive reaction classifier and pose layer:
 * - Classifies contact direction in victim's frame (front / left / right) and
 *   force band (light / hard).
 * - Produces >= 3 distinct upper-body reactions (front brace, left lean, right lean)
 *   where left and right are strictly opposite and never match.
 * - Rate-limits forearm turn to <= 25 deg/frame (TUNE) using AdditiveQuat so legs keep their plant.
 * - Visual only: never changes stun, contest, steal, strip, foul, knockback or possession.
 */
import { AdditiveQuat } from '../anim/AdditiveTrack';
import { clampQuatTurnDeg, type Quat4 } from '../anim/handChangeSmooth';
import { contactReactVariedOn } from './phase4Switches';

const safeNum = (v: number, fb = 0): number => (Number.isFinite(v) ? v : fb);

export const CONTACT_REACT_MAX_FOREARM_DEG = 25;
export const DEFAULT_HARD_CONTACT_SPEED = 2.6;

export type ContactDirection = 'front' | 'left' | 'right';
export type ContactForce = 'light' | 'hard';
export type ContactReactionId =
  | 'front_brace_light'
  | 'front_brace_hard'
  | 'left_lean_light'
  | 'left_lean_hard'
  | 'right_lean_light'
  | 'right_lean_hard';

export interface Vec3Like {
  x: number;
  y?: number;
  z: number;
}

export interface ContactReactionPose {
  id: ContactReactionId;
  direction: ContactDirection;
  force: ContactForce;
  /** Always plays on top of the base clip; legs stay planted. */
  baseClip: 'bball_contact_react';
  /** Upper-body additive Euler deltas in degrees (applied via AdditiveQuat). */
  spinePitchDeg: number;
  spineRollDeg: number;
  spineYawDeg: number;
  leftForeArmDeg: number;
  rightForeArmDeg: number;
}

export interface UpperBodyTrack {
  spine: Quat4;
  leftForeArm: Quat4;
  rightForeArm: Quat4;
}

const DEG_TO_RAD = Math.PI / 180;

function eulerToQuat(pitchDeg: number, yawDeg: number, rollDeg: number): Quat4 {
  const px = pitchDeg * DEG_TO_RAD * 0.5;
  const py = yawDeg * DEG_TO_RAD * 0.5;
  const pz = rollDeg * DEG_TO_RAD * 0.5;
  const cx = Math.cos(px), sx = Math.sin(px);
  const cy = Math.cos(py), sy = Math.sin(py);
  const cz = Math.cos(pz), sz = Math.sin(pz);
  return [
    sx * cy * cz - cx * sy * sz,
    cx * sy * cz + sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz,
  ];
}

function mulQuat(a: Quat4, b: Quat4): Quat4 {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3];
  const bx = b[0], by = b[1], bz = b[2], bw = b[3];
  const rx = aw * bx + ax * bw + ay * bz - az * by;
  const ry = aw * by - ax * bz + ay * bw + az * bx;
  const rz = aw * bz + ax * by - ay * bx + az * bw;
  const rw = aw * bw - ax * bx - ay * by - az * bz;
  const len = Math.hypot(rx, ry, rz, rw) || 1;
  return [rx / len, ry / len, rz / len, rw / len];
}

/**
 * Rotate attacker -> victim into victim's facing frame.
 * Victim forward = (sin(facingY), cos(facingY)), victim right = (cos(facingY), -sin(facingY)).
 */
export function classifyContactDirection(
  attackerPos: Vec3Like,
  victimPos: Vec3Like,
  victimFacingY: number,
): ContactDirection {
  const dx = safeNum(attackerPos.x) - safeNum(victimPos.x);
  const dz = safeNum(attackerPos.z) - safeNum(victimPos.z);
  const len = Math.hypot(dx, dz);
  if (len < 1e-5) return 'front';
  const nx = dx / len;
  const nz = dz / len;
  const fwdX = Math.sin(victimFacingY);
  const fwdZ = Math.cos(victimFacingY);
  const rightX = Math.cos(victimFacingY);
  const rightZ = -Math.sin(victimFacingY);
  const lateral = nx * rightX + nz * rightZ;
  const forward = nx * fwdX + nz * fwdZ;
  if (Math.abs(lateral) > Math.abs(forward) * 0.65 && Math.abs(lateral) >= 0.35) {
    return lateral >= 0 ? 'right' : 'left';
  }
  return 'front';
}

export function classifyContactForce(
  closingMps: number,
  hardGateMps = DEFAULT_HARD_CONTACT_SPEED,
): ContactForce {
  return closingMps >= hardGateMps * 1.35 ? 'hard' : 'light';
}

/** Pick one of the 6 direction x force upper-body contact reactions. */
export function selectContactReaction(
  direction: ContactDirection,
  force: ContactForce,
): ContactReactionPose {
  const scale = force === 'hard' ? 1.45 : 1.0;
  if (direction === 'left') {
    return {
      id: force === 'hard' ? 'left_lean_hard' : 'left_lean_light',
      direction,
      force,
      baseClip: 'bball_contact_react',
      spinePitchDeg: -4 * scale,
      spineRollDeg: 11 * scale,
      spineYawDeg: 9 * scale,
      leftForeArmDeg: 14 * scale,
      rightForeArmDeg: -6 * scale,
    };
  }
  if (direction === 'right') {
    return {
      id: force === 'hard' ? 'right_lean_hard' : 'right_lean_light',
      direction,
      force,
      baseClip: 'bball_contact_react',
      spinePitchDeg: -4 * scale,
      spineRollDeg: -11 * scale,
      spineYawDeg: -9 * scale,
      leftForeArmDeg: -6 * scale,
      rightForeArmDeg: 14 * scale,
    };
  }
  return {
    id: force === 'hard' ? 'front_brace_hard' : 'front_brace_light',
    direction: 'front',
    force,
    baseClip: 'bball_contact_react',
    spinePitchDeg: -10 * scale,
    spineRollDeg: 0,
    spineYawDeg: 0,
    leftForeArmDeg: 10 * scale,
    rightForeArmDeg: 10 * scale,
  };
}

export function resolveContactReaction(
  attackerPos: Vec3Like,
  victimPos: Vec3Like,
  victimFacingY: number,
  closingMps: number,
  hardGateMps = DEFAULT_HARD_CONTACT_SPEED,
  serverOn?: boolean,
): ContactReactionPose | null {
  if (!contactReactVariedOn(serverOn)) return null;
  const dir = classifyContactDirection(attackerPos, victimPos, victimFacingY);
  const force = classifyContactForce(closingMps, hardGateMps);
  return selectContactReaction(dir, force);
}

/**
 * Additive upper-body contact layer with <= 25 deg/frame forearm rate limit.
 * When OFF, returns input track untouched.
 */
export class ContactReactVariedLayer {
  private readonly spineTrack = new AdditiveQuat();
  private readonly leftForeTrack = new AdditiveQuat();
  private readonly rightForeTrack = new AdditiveQuat();
  private prev: UpperBodyTrack | null = null;

  reset(): void {
    this.spineTrack.reset();
    this.leftForeTrack.reset();
    this.rightForeTrack.reset();
    this.prev = null;
  }

  step(
    input: UpperBodyTrack,
    pose: ContactReactionPose | null,
    weight01 = 1,
    maxForearmDeg = CONTACT_REACT_MAX_FOREARM_DEG,
    serverOn?: boolean,
  ): UpperBodyTrack {
    if (!contactReactVariedOn(serverOn) || !pose) return input;
    const w = Math.max(0, Math.min(1, weight01));

    const applyBone = (
      track: AdditiveQuat,
      raw: Quat4,
      delta: Quat4,
      prevBone: Quat4 | null,
      limitDeg: number | null,
    ): Quat4 => {
      const b = track.baseFor(raw[0], raw[1], raw[2], raw[3]);
      const base: Quat4 = [b[0], b[1], b[2], b[3]];
      const desired = mulQuat(base, delta);
      const out = prevBone && limitDeg !== null ? clampQuatTurnDeg(prevBone, desired, limitDeg) : desired;
      track.wrote(out[0], out[1], out[2], out[3]);
      return out;
    };

    const spineDelta = eulerToQuat(pose.spinePitchDeg * w, pose.spineYawDeg * w, pose.spineRollDeg * w);
    const leftForeDelta = eulerToQuat(pose.leftForeArmDeg * w, 0, 0);
    const rightForeDelta = eulerToQuat(pose.rightForeArmDeg * w, 0, 0);

    const out: UpperBodyTrack = {
      spine: applyBone(this.spineTrack, input.spine, spineDelta, this.prev?.spine ?? null, null),
      leftForeArm: applyBone(this.leftForeTrack, input.leftForeArm, leftForeDelta, this.prev?.leftForeArm ?? null, maxForearmDeg),
      rightForeArm: applyBone(this.rightForeTrack, input.rightForeArm, rightForeDelta, this.prev?.rightForeArm ?? null, maxForearmDeg),
    };
    this.prev = out;
    return out;
  }
}


export interface ContactReactMountHandle {
  trigger: (pose: ContactReactionPose | null) => void;
  dispose: () => void;
  readonly lastPose: ContactReactionPose | null;
}

interface LikeContactNode {
  name?: string;
  rotationQuaternion?: { x: number; y: number; z: number; w: number; set?: (x: number, y: number, z: number, w: number) => void } | null;
}

interface LikeContactBone {
  name?: string;
  getTransformNode?: () => LikeContactNode | null;
}

interface LikeContactSkeleton {
  bones?: readonly LikeContactBone[];
}

interface LikeContactScene {
  onBeforeRenderObservable?: {
    add: (fn: () => void) => unknown;
    remove: (obs: never) => unknown;
  };
  getEngine?: () => { getDeltaTime?: () => number } | null;
}

function findContactNode(skeleton: LikeContactSkeleton | null | undefined, patterns: string[]): LikeContactNode | null {
  const bones = skeleton?.bones;
  if (!bones) return null;
  for (const b of bones) {
    const n = (b.name ?? '').toLowerCase();
    if (patterns.some((pat) => n.includes(pat))) {
      const node = b.getTransformNode?.();
      if (node) return node;
    }
  }
  return null;
}

function readContactQuat(node: LikeContactNode | null): Quat4 {
  const q = node?.rotationQuaternion;
  if (!q) return [0, 0, 0, 1];
  const x = safeNum(q.x, 0), y = safeNum(q.y, 0), z = safeNum(q.z, 0), w = safeNum(q.w, 1);
  const len = Math.hypot(x, y, z, w);
  return len > 1e-8 ? [x / len, y / len, z / len, w / len] : [0, 0, 0, 1];
}

function writeContactQuat(node: LikeContactNode | null, q: Quat4): void {
  const cur = node?.rotationQuaternion;
  if (!cur) return;
  if (typeof cur.set === 'function') cur.set(q[0], q[1], q[2], q[3]);
  else { cur.x = q[0]; cur.y = q[1]; cur.z = q[2]; cur.w = q[3]; }
}

/**
 * Mounts ContactReactVariedLayer on an impacted character's skeleton (visual-only).
 * Applies directional spine + forearm additive quaternions via ContactReactVariedLayer.step(...)
 * without touching stun, foul, steal, strip, knockback, or possession.
 */
export function mountContactReactVaried(opts: {
  scene: LikeContactScene | null | undefined;
  skeleton: LikeContactSkeleton | null | undefined;
  serverOn?: boolean;
}): ContactReactMountHandle {
  const layer = new ContactReactVariedLayer();
  let activePose: ContactReactionPose | null = null;
  let elapsedSec = 0;
  const DURATION_SEC = 0.28;
  const spineNode = findContactNode(opts.skeleton, ['spine2', 'spine1', 'spine']);
  const leftForeNode = findContactNode(opts.skeleton, ['leftforearm', 'forearm_l']);
  const rightForeNode = findContactNode(opts.skeleton, ['rightforearm', 'forearm_r']);

  const stepOnce = (): void => {
    if (!contactReactVariedOn(opts.serverOn) || !activePose) return;
    const dtSec = Math.min(0.05, Math.max(1 / 120, safeNum(opts.scene?.getEngine?.()?.getDeltaTime?.() ?? 16.67, 16.67) / 1000));
    elapsedSec += dtSec;
    if (elapsedSec >= DURATION_SEC) {
      activePose = null;
      layer.reset();
      return;
    }
    const weight01 = Math.sin(Math.PI * Math.min(1, elapsedSec / DURATION_SEC));
    const input: UpperBodyTrack = {
      spine: readContactQuat(spineNode),
      leftForeArm: readContactQuat(leftForeNode),
      rightForeArm: readContactQuat(rightForeNode),
    };
    const out = layer.step(input, activePose, weight01, CONTACT_REACT_MAX_FOREARM_DEG, opts.serverOn);
    writeContactQuat(spineNode, out.spine);
    writeContactQuat(leftForeNode, out.leftForeArm);
    writeContactQuat(rightForeNode, out.rightForeArm);
  };

  const obs = opts.scene?.onBeforeRenderObservable?.add(stepOnce) ?? null;

  return {
    trigger(pose) {
      if (!contactReactVariedOn(opts.serverOn) || !pose) return;
      activePose = pose;
      elapsedSec = 0;
      layer.reset();
    },
    dispose() {
      if (obs && opts.scene?.onBeforeRenderObservable) {
        opts.scene.onBeforeRenderObservable.remove(obs as never);
      }
      activePose = null;
      layer.reset();
    },
    get lastPose() { return activePose; },
  };
}
