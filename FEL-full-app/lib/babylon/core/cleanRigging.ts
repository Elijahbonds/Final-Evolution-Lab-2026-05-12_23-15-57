// cleanRigging — Quality Phase 2 item #12 (lane/fel-quality-phase2-rigging):
// Behind ui.cleanRigging (default 0 = today's behavior, byte-identical):
//   1. Left-hand ball clearance math (paired with ballRig.ts palmOffsetOf mirroring LeftHand when cleanRiggingOn()).
//   2. Per-frame floor-dip clamp: keeps feet at or above floorY across standing, walk/run/sprint, and jump clips
//      by lifting Hips cleanly when animated soles dip below floorY (never touching root.position, never breaking jump airtime).
//   3. Joint-volume twist guards on shoulders, elbows, hips, and knees: swing-twist decomposition clamps excessive axial twist
//      to prevent candy-wrapper collapse while preserving full athletic swing range.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Observer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { boneNode } from '../anim/boneLookup';
import { cleanRiggingOn, dunkIsLocked } from './cleanRiggingSwitch';
import { sinkHipsKeepFeet, sinkRig } from '../anim/legSink';
import { bendLegsUnder, plainLeg } from './legLift';

/** Standard basketball radius (m) and hand half-thickness (m). */
export const BALL_RADIUS_M = 0.12;
export const HAND_HALF_THICKNESS_M = 0.015;
/** Maximum single-frame floor-dip hip lift (m) — protects against stray bounds without interfering with falls or elevated ledges. */
export const MAX_FLOOR_DIP_LIFT_M = 0.25;

/**
 * Pure: compute signed penetration (m, > 0 means hand penetrates ball) between a hand palm point
 * and a basketball at `ballCenter` with radius `ballRadius` and hand half-thickness `handHalfThickness`.
 */
export function handBallPenetrationM(
  handLocalPoint: Readonly<{ x: number; y: number; z: number }>,
  ballCenterLocal: Readonly<{ x: number; y: number; z: number }>,
  ballRadius = BALL_RADIUS_M,
  handHalfThickness = HAND_HALF_THICKNESS_M,
): number {
  const dx = ballCenterLocal.x - handLocalPoint.x;
  const dy = ballCenterLocal.y - handLocalPoint.y;
  const dz = ballCenterLocal.z - handLocalPoint.z;
  const dist = Math.hypot(dx, dy, dz);
  const minClearDist = ballRadius + handHalfThickness;
  return Math.max(0, minClearDist - dist);
}

/**
 * Pure: compute vertical lift (m >= 0) needed so the lowest foot sole stays at or above `floorY`.
 * Returns 0 whenever the character is already on or above the floor (preserving jump airtime),
 * and clamps to MAX_FLOOR_DIP_LIFT_M so off-ledge or invalid readings never teleport the body.
 */
export function computeFloorDipLift(
  lowestFootBoneY: number,
  soleOffsetM: number,
  floorY = 0,
  maxLiftM = MAX_FLOOR_DIP_LIFT_M,
): number {
  if (!Number.isFinite(lowestFootBoneY) || !Number.isFinite(soleOffsetM) || !Number.isFinite(floorY) || !Number.isFinite(maxLiftM) || maxLiftM <= 0) return 0;
  const lowestSoleY = lowestFootBoneY - soleOffsetM;
  if (lowestSoleY >= floorY) return 0;
  return Math.min(maxLiftM, floorY - lowestSoleY);
}

/**
 * lane/art-on (2026-12-26): how far the HIPS go up at most (m); the KNEES take the rest. The clips stand 3 to 7 cm in the floor, which is a lift; a gather, a
 * landing or a lean goes on down through it (`dunk_land_absorb` 12 cm on straight legs), and lifting all of that took the crouch away: 12 cm of dip
 * drew as 0.6. **assumption:** 6 cm. A body going down to the floor (hips under LOW_HIPS_M) is lifted whole: bent knees do not help it.
 */
export const HIPS_LIFT_M = 0.06;
export const LOW_HIPS_M = 0.6;
/** Pure: the part of a `liftM` that the knees take, for hips `hipsM` over the floor (fades in over 15 cm, so a fall has no step in it). */
export function kneeShareM(liftM: number, hipsM: number): number {
  return Math.max(0, liftM - HIPS_LIFT_M) * Math.min(1, Math.max(0, (hipsM - LOW_HIPS_M + 0.15) / 0.15));
}

/** lane/art-on (2026-12-28): the layers after this one turn the feet too (the posture layer levels a foot in a low stance, and its toes come up 2.5 cm),
 *  so a foot stood on the floor here was drawn over it. How far they moved the lowest foot joint is read at the end of the frame, eased, and counted in
 *  on the next one. SOLE_EASE_SEC: how fast it follows; SOLE_LATER_MAX_M: the most of it that counts. (assumption: both by eye) */
export const SOLE_EASE_SEC = 0.12;
export const SOLE_LATER_MAX_M = 0.05;

/** Joint-volume axial twist limits (radians) for shoulders, elbows, hips, and knees. */
export const JOINT_TWIST_LIMITS_RAD: Readonly<Record<string, number>> = {
  LeftArm: (65 * Math.PI) / 180,
  RightArm: (65 * Math.PI) / 180,
  LeftForeArm: (75 * Math.PI) / 180,
  RightForeArm: (75 * Math.PI) / 180,
  LeftUpLeg: (55 * Math.PI) / 180,
  RightUpLeg: (55 * Math.PI) / 180,
  LeftLeg: (25 * Math.PI) / 180,
  RightLeg: (25 * Math.PI) / 180,
};

/**
 * Pure: decompose quaternion `q` into `swing * twist` around unit `axis`, returning twist angle in [-pi, pi].
 */
export function decomposeSwingTwist(
  q: Quaternion,
  axis: Vector3,
): { swing: Quaternion; twist: Quaternion; twistAngleRad: number } {
  const normQ = q.clone().normalize();
  const a = axis.clone().normalize();
  const dot = normQ.x * a.x + normQ.y * a.y + normQ.z * a.z;
  const twist = new Quaternion(a.x * dot, a.y * dot, a.z * dot, normQ.w);
  const len = twist.length();
  if (len < 1e-6) {
    return { swing: normQ, twist: Quaternion.Identity(), twistAngleRad: 0 };
  }
  twist.scaleInPlace(1 / len);
  if (twist.w < 0) {
    twist.scaleInPlace(-1);
  }
  const swing = normQ.multiply(Quaternion.Inverse(twist)).normalize();
  const sinHalf = Math.hypot(twist.x, twist.y, twist.z);
  const sign = twist.x * a.x + twist.y * a.y + twist.z * a.z >= 0 ? 1 : -1;
  const twistAngleRad = sign * 2 * Math.atan2(sinHalf, twist.w);
  return { swing, twist, twistAngleRad };
}

/**
 * Pure: clamp excessive axial twist of `q` around `axis` to `[-maxTwistRad, +maxTwistRad]`,
 * preserving the full swing orientation while preventing candy-wrapper joint collapse.
 */
export function clampJointTwist(
  q: Quaternion,
  axis: Vector3,
  maxTwistRad: number,
): { result: Quaternion; clamped: boolean; rawTwistRad: number; clampedTwistRad: number } {
  const { swing, twistAngleRad } = decomposeSwingTwist(q, axis);
  const clampedTwistRad = Math.max(-maxTwistRad, Math.min(maxTwistRad, twistAngleRad));
  if (Math.abs(clampedTwistRad - twistAngleRad) < 1e-5) {
    return { result: q.clone().normalize(), clamped: false, rawTwistRad: twistAngleRad, clampedTwistRad };
  }
  const clampedTwist = Quaternion.RotationAxis(axis.clone().normalize(), clampedTwistRad);
  return {
    result: swing.multiply(clampedTwist).normalize(),
    clamped: true,
    rawTwistRad: twistAngleRad,
    clampedTwistRad,
  };
}

/** clampJointTwist's `rawTwistRad` alone, for a joint resting at `unrest` inverted: no garbage (this runs for every joint of every body on every frame). */
export function twistOf(unrest: Quaternion, q: Quaternion, axis: Vector3): number {
  const x = unrest.w * q.x + unrest.x * q.w + unrest.y * q.z - unrest.z * q.y, y = unrest.w * q.y - unrest.x * q.z + unrest.y * q.w + unrest.z * q.x;
  const z = unrest.w * q.z + unrest.x * q.y - unrest.y * q.x + unrest.z * q.w, w = unrest.w * q.w - unrest.x * q.x - unrest.y * q.y - unrest.z * q.z;
  const d = x * axis.x + y * axis.y + z * axis.z; if (Math.hypot(d, w) < 1e-6 * Math.hypot(x, y, z, w)) return 0;
  return 2 * (w < 0 ? Math.atan2(-d, -w) : Math.atan2(d, w));
}

/** lane/feet-floor (2026-12-28): THE SOLES OF A FINISHED BODY. The points a shoe stands on, held to its bones where the body stands at rest: the heel, both
 *  sides of the ball and the tip. HEEL_BACK, SIDE and TIP_AHEAD: how far behind the ankle, out from the ball and past the toe joint, in lengths of the foot (ankle to toe joint, along the floor).
 *  assumption: 0.45, 0.3 and 0.6, from the shoes of the two finished bodies (scripts/probes/art-on/floor.mts). */
export const HEEL_BACK = 0.45, TIP_AHEAD = 0.6, SIDE = 0.3;
/** The most a foot is turned up to take its toes out of the floor (rad); the rest is a lift of the body. assumption: 45 degrees. */
export const TOES_UP_MAX = Math.PI / 4;
/** Pure: how far (rad, 0 or more) a foot turns up about its ankle so that a point `ahead` in front of the ankle and `up` over it (metres) stands `want` over
 *  the ankle (all heights; want is below zero for a foot on the floor), never past level (`level`: the turn that lays the sole flat). */
export function toesUp(ahead: number, up: number, want: number, level: number): number {
  const far = Math.hypot(ahead, up); if (!(far > 1e-4) || up >= want || !(level > 0)) return 0;
  return Math.max(0, Math.min(TOES_UP_MAX, level, Math.asin(Math.max(-1, Math.min(1, want / far))) - Math.atan2(up, ahead)));
}
/** What a body gets. `twist`: the steady joints (a finished body has its own, rigExtras.ts). `soles`: the floor is held by the shoe's own points and a toe under the
 *  floor turns the foot up before the body is lifted. */
export interface CleanRiggingParts { twist: boolean; soles: boolean }

export interface CleanRiggingHandle {
  readonly floorY: number;
  readonly soleOffsetM: number;
  lastLiftM: number;
  /** How far the layers after this one move the lowest foot joint (m, up is +), eased. */
  laterM: number;
  lastClampedJoints: number;
  step(): void;
  dispose(): void;
}

const FOOT_BONES = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'] as const;
/** lane/art-on (2026-12-26): the upper arms are NOT held. Turning one swings the bent forearm: measured over the clips the modes play
 *  (scripts/probes/art-on/twist.mts), their limit carried a hand up to 32 cm away in 17 dunk clips, off the ball. */
const LIMB_AXES: ReadonlyArray<readonly [string, string]> = [
  ['LeftForeArm', 'LeftHand'],
  ['RightForeArm', 'RightHand'],
  ['LeftUpLeg', 'LeftLeg'],
  ['RightUpLeg', 'RightLeg'],
  ['LeftLeg', 'LeftFoot'],
  ['RightLeg', 'RightFoot'],
];

/** The turn a joint rests in: the skeleton's own resting pose, not the node, which may already be in a clip when this is asked. */
function restTurnOf(skeleton: Skeleton, name: string): Quaternion {
  const node = boneNode(skeleton, name), q = new Quaternion();
  const bone = skeleton.bones.find((b) => b.getTransformNode() === node);
  return bone && bone.getRestMatrix().decompose(undefined, q) ? q.normalize() : Quaternion.Identity();
}

function measureMinMeshY(meshes: readonly AbstractMesh[]): number {
  let minY = Number.POSITIVE_INFINITY;
  for (const m of meshes) {
    if (!m.getTotalVertices || m.getTotalVertices() <= 0) continue;
    try {
      m.computeWorldMatrix(true);
      m.refreshBoundingInfo(true, true);
      const y = m.getBoundingInfo().boundingBox.minimumWorld.y;
      if (Number.isFinite(y)) minY = Math.min(minY, y);
    } catch { /* ignore */ }
  }
  return minY;
}

/**
 * Mount clean rigging (floor-dip grounding clamp + joint-volume twist guards) on a spawned character
 * when ui.cleanRigging is on. Returns null immediately (zero-touch no-op) when the switch is off.
 */
export function mountCleanRigging(
  scene: Scene,
  root: TransformNode,
  meshes: readonly AbstractMesh[],
  skeleton: Skeleton,
  floorY = 0,
  parts: CleanRiggingParts | null = null,
): CleanRiggingHandle | null {
  if (dunkIsLocked(scene) || (!parts && !cleanRiggingOn())) return null;

  const hipsNode = boneNode(skeleton, 'Hips');
  const footNodes = FOOT_BONES
    .map((name) => boneNode(skeleton, name))
    .filter((n): n is TransformNode => !!n);

  // Measure sole clearance once after initial snapToGround so any body height/shoe works cleanly.
  root.computeWorldMatrix(true);
  let initFootY = Number.POSITIVE_INFINITY;
  for (const f of footNodes) {
    f.computeWorldMatrix(true);
    const fy = f.getAbsolutePosition().y;
    if (Number.isFinite(fy)) initFootY = Math.min(initFootY, fy);
  }
  // lane/feet-floor: the body was just put on the floor, and its skin still stood where it was before that: the sole read 28 mm too thick on every body, which
  // the floor's own 28 mm (rootY0, below) happened to undo. Both are read right now.
  for (const sk of new Set([skeleton, ...meshes.flatMap((m) => (m.skeleton ? [m.skeleton] : []))])) sk.prepare?.(true);
  const initMeshMinY = measureMinMeshY(meshes);
  const soleOffsetM =
    Number.isFinite(initFootY) && Number.isFinite(initMeshMinY) && initFootY >= initMeshMinY
      ? Math.min(0.18, initFootY - initMeshMinY)
      : 0.045;

  // Resolve limb joint nodes & local longitudinal axes (parent -> child bone direction).
  // lane/art-on (2026-12-26): twist is counted from the joint's RESTING turn. The game's skeletons rest their thighs 168 to 177 degrees round
  // their own length, so a limit counted from zero unwound every thigh on every frame and folded the legs the wrong way.
  const joints: Array<{ node: TransformNode; axis: Vector3; maxTwistRad: number; rest: Quaternion; unrest: Quaternion; below: TransformNode | null }> = [];
  for (const [parentName, childName] of parts && !parts.twist ? [] : LIMB_AXES) {
    const node = boneNode(skeleton, parentName);
    const child = boneNode(skeleton, childName);
    const maxTwistRad = JOINT_TWIST_LIMITS_RAD[parentName];
    if (!node || !maxTwistRad) continue;
    const axis = child && child.position.lengthSquared() > 1e-6
      ? child.position.clone().normalize()
      : new Vector3(0, 1, 0);
    const rest = restTurnOf(skeleton, parentName);
    joints.push({ node, axis, maxTwistRad, rest, unrest: Quaternion.Inverse(rest), below: child });
  }

  // lane/art-on: a clip may write a forearm and not the wrist (the jab, the guard). What this guard left there is taken back first, or the wrist
  // would turn on, a little more every frame.
  // (the knees' share is the legs' alone: the hands come down with the hips, nearer to where the clip has them, and no arm is solved for it)
  const rig = sinkRig(skeleton, root), legs = rig ? { ...rig, arms: [] } : null;
  const inOrder: TransformNode[] = [];   // every joint a foot hangs on, a parent before its child
  for (const end of legs ? legs.legs.map((l) => l.ankle) : []) {
    const up: TransformNode[] = [];
    for (let n: TransformNode | null = end; n && n !== hipsNode; n = n.parent as TransformNode | null) up.unshift(n);
    for (const n of up) if (!inOrder.includes(n)) inOrder.push(n);
  }
  const touched = [...new Set([...joints.flatMap((j) => (j.below ? [j.node, j.below] : [j.node])), ...(legs ? legs.legs.flatMap((l) => [l.hip, l.knee, l.ankle]) : [])])].map((node) => ({ node, was: new Quaternion(), left: new Quaternion(NaN, NaN, NaN, NaN) }));

  // lane/feet-floor: the shoe's points, in the space of the bone each is held to. The foot's length runs along the floor from the ankle to the toe joint.
  interface Sole { ankle: TransformNode; heel: Vector3; tip: { n: TransformNode; at: Vector3 }; on: { n: TransformNode; at: Vector3 }[] }
  const soles: Sole[] = [];
  if (parts?.soles && Number.isFinite(initMeshMinY)) for (const sd of ['Left', 'Right']) {
    const ankle = boneNode(skeleton, `${sd}Foot`), toe = boneNode(skeleton, `${sd}ToeBase`); if (!ankle || !toe) continue;
    ankle.computeWorldMatrix(true); toe.computeWorldMatrix(true); const a = ankle.getAbsolutePosition(), t = toe.getAbsolutePosition(), dx = t.x - a.x, dz = t.z - a.z;
    const held = (n: TransformNode, x: number, z: number): Vector3 => Vector3.TransformCoordinates(new Vector3(x, initMeshMinY, z), Matrix.Invert(n.getWorldMatrix()));
    soles.push({ ankle, heel: held(ankle, a.x - dx * HEEL_BACK, a.z - dz * HEEL_BACK), tip: { n: toe, at: held(toe, t.x + dx * TIP_AHEAD, t.z + dz * TIP_AHEAD) }, on: [] });
    soles[soles.length - 1].on.push(soles[soles.length - 1].tip, ...[-SIDE, SIDE].map((k) => ({ n: ankle, at: held(ankle, t.x - dz * k, t.z + dx * k) })));
  }
  const _h = new Vector3(), _p = new Vector3(), _up = new Vector3(), _f = new Vector3(), _ax = new Vector3(), _inv = new Matrix(), _turn = new Quaternion();
  const pointOf = (n: TransformNode, at: Vector3, out: Vector3): Vector3 => Vector3.TransformCoordinatesToRef(at, n.getWorldMatrix(), out);
  /** The lowest point of either shoe now (the bones' matrices fresh). */
  const lowestSole = (): number => { let y = Number.POSITIVE_INFINITY; for (const s of soles) { y = Math.min(y, pointOf(s.ankle, s.heel, _p).y); for (const o of s.on) y = Math.min(y, pointOf(o.n, o.at, _p).y); } return y; };
  /** The toes that are under `floor` come up about the ankle, no further than level. The body is not moved. */
  const liftToes = (floor: number): void => {
    for (const s of soles) {
      const q = s.ankle.rotationQuaternion, up = s.ankle.parent as TransformNode | null; if (!q || !up) continue;
      const a = s.ankle.getAbsolutePosition(); pointOf(s.ankle, s.heel, _h); pointOf(s.tip.n, s.tip.at, _p);
      const fx = _p.x - _h.x, fz = _p.z - _h.z, run = Math.hypot(fx, fz); if (run < 0.05) continue;   // a foot on end: a body on the ground
      const level = Math.atan2(_h.y - _p.y, run); let turn = 0;
      for (const o of s.on) { pointOf(o.n, o.at, _p); turn = Math.max(turn, toesUp(((_p.x - a.x) * fx + (_p.z - a.z) * fz) / run, _p.y - a.y, floor - a.y, level)); }
      if (turn < 1e-4) continue;
      // about the axis that carries the foot's front to straight up, in the space the foot's turn is written in (a mirrored rig needs no other sign there)
      up.getWorldMatrix().invertToRef(_inv); Vector3.TransformNormalToRef(_up.set(0, 1, 0), _inv, _up); Vector3.TransformNormalToRef(_f.set(fx / run, 0, fz / run), _inv, _f);
      Vector3.CrossToRef(_f, _up, _ax); if (_ax.lengthSquared() < 1e-12) continue; _ax.normalize();
      Quaternion.RotationAxisToRef(_ax, turn, _turn); _turn.multiplyToRef(q, q);
      s.ankle.computeWorldMatrix(true); s.tip.n.computeWorldMatrix(true);
    }
  };

  // lane/feet-floor: never over the floor it was put on. A shoe made 28 mm under the body's own ground is lifted by that much when it is spawned, the mode puts the
  // body back on the floor's height with the first step, and that read as a walk downhill: the floor went down 28 mm with it.
  const rootY0 = Math.min(root.getAbsolutePosition().y, floorY);
  let liftedTo = NaN, liftedBy = 0;   // lane/art-on: the last lift, taken back when no clip wrote the hips since (it would stay on for good)
  let stoodM = NaN;   // where step() put the lowest foot joint this frame, over the root
  let disposed = false;
  const handle: CleanRiggingHandle = {
    floorY,
    soleOffsetM,
    lastLiftM: 0,
    laterM: 0,
    lastClampedJoints: 0,
    step() {
      if (disposed) return;

      // 1. Joint-volume twist guard on shoulders, elbows, hips, and knees.
      let clampedCount = 0;
      for (const t of touched) { const q = t.node.rotationQuaternion; if (!q) continue; if (q.equals(t.left)) q.copyFrom(t.was); t.was.copyFrom(q); }
      for (const j of joints) {
        const rq = j.node.rotationQuaternion;
        if (!rq) continue;
        if (Math.abs(twistOf(j.unrest, rq, j.axis)) <= j.maxTwistRad) continue;
        const out = clampJointTwist(j.unrest.multiply(rq), j.axis, j.maxTwistRad);
        if (out.clamped) {
          j.rest.multiplyToRef(out.result, rq);
          // what the limb gives up, the joint below it takes (a forearm's turn goes to the wrist): the hand or the foot stays exactly as the move has it
          const under = j.below?.rotationQuaternion;
          if (under) Quaternion.RotationAxis(j.axis, out.rawTwistRad - out.clampedTwistRad).multiplyToRef(under, under);
          clampedCount++;
        }
      }
      const keep = (): void => { for (const t of touched) if (t.node.rotationQuaternion) t.left.copyFrom(t.node.rotationQuaternion); };
      handle.lastClampedJoints = clampedCount;

      // 2. Floor-dip grounding clamp (lifts Hips only when animated feet dip below floorY; never alters root.position).
      if (!hipsNode || footNodes.length === 0) {
        handle.lastLiftM = 0; keep(); return;
      }
      if (hipsNode.position.y === liftedTo) { hipsNode.position.y -= liftedBy; hipsNode.computeWorldMatrix(true); }
      liftedTo = NaN;
      let lowestFootY = Number.POSITIVE_INFINITY;
      for (const f of footNodes) {
        f.computeWorldMatrix(true);
        const fy = f.getAbsolutePosition().y;
        if (Number.isFinite(fy)) lowestFootY = Math.min(lowestFootY, fy);
      }
      // lane/art-on: a body that now stands LOWER than it was spawned (downhill, off a podium) takes its floor down with it, or it would hang in the air
      // by up to the whole lift. Higher up, the floor stays where it was: nothing is lifted in a jump, as before.
      const floor = floorY + Math.min(0, root.getAbsolutePosition().y - rootY0);
      if (soles.length) {   // lane/feet-floor: how deep the heels are is the body's; what the toes are under that is the foot's own turn
        for (const n of inOrder) n.computeWorldMatrix(true); for (const s of soles) s.tip.n.computeWorldMatrix(true);
        let heel = Number.POSITIVE_INFINITY; for (const s of soles) heel = Math.min(heel, pointOf(s.ankle, s.heel, _h).y);
        liftToes(floor - Math.min(MAX_FLOOR_DIP_LIFT_M, Math.max(0, floor - heel - handle.laterM)) - handle.laterM); lowestFootY = lowestSole();
      }
      const liftM = computeFloorDipLift(lowestFootY + handle.laterM, soles.length ? 0 : soleOffsetM, floor);
      handle.lastLiftM = liftM; stoodM = lowestFootY + liftM - root.getAbsolutePosition().y;
      if (liftM > 1e-4) {
        // Cyber N-4: use hips parent's actual world Y scale and skip if non-finite.
        const parentNode = (hipsNode.parent as TransformNode | null) ?? root;
        const wm = parentNode.computeWorldMatrix(true);
        const col1Y = Math.hypot(wm.m[4], wm.m[5], wm.m[6]);
        const parentScaleY = Number.isFinite(col1Y) && col1Y > 1e-4 ? col1Y : Math.abs(root.scaling?.y ?? 1);
        const deltaY = Number.isFinite(parentScaleY) && parentScaleY > 1e-4 ? liftM / parentScaleY : NaN;
        if (Number.isFinite(deltaY)) {
          const from = hipsNode.position.y;
          hipsNode.position.y += deltaY; hipsNode.computeWorldMatrix(true);
          const up = hipsNode.getAbsolutePosition().y, knees = legs ? kneeShareM(liftM, up - floorY) : 0;
          if (legs && knees > 1e-3) {   // the feet stay where the lift put them
            if (hipsNode === legs.hips && legs.legs.every((l) => plainLeg(hipsNode, l))) {
              hipsNode.position.y -= knees / parentScaleY; hipsNode.computeWorldMatrix(true);
              const m = root.getWorldMatrix().m; bendLegsUnder(hipsNode, legs.legs, knees, _f.set(m[8], 0, m[10]));
            } else { for (const n of inOrder) n.computeWorldMatrix(true);   // (the solver reads where the feet are: up here, not where they were)
              sinkHipsKeepFeet(legs, up - knees - root.getAbsolutePosition().y, 0, -10); }
          }
          liftedTo = hipsNode.position.y; liftedBy = liftedTo - from;
        }
      }
      keep();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.onAfterAnimationsObservable.remove(obs); scene.onBeforeRenderObservable.remove(endObs);
    },
  };

  const obs: Observer<Scene> = scene.onAfterAnimationsObservable.add(() => handle.step());
  // after the last of the frame's layers and before the mode moves the body (inserted first)
  const endObs: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    const stood = stoodM; stoodM = NaN; if (!hipsNode || !(stood < (soles.length ? 0 : soleOffsetM) + SOLE_LATER_MAX_M)) return;   // nothing written this frame, or a body well off the floor
    hipsNode.computeWorldMatrix(true); for (const n of inOrder) n.computeWorldMatrix(true);
    let low = Number.POSITIVE_INFINITY; for (const f of footNodes) { if (!inOrder.includes(f)) f.computeWorldMatrix(true); low = Math.min(low, f.getAbsolutePosition().y); }
    if (soles.length) low = lowestSole();
    const moved = Math.max(-SOLE_LATER_MAX_M, Math.min(SOLE_LATER_MAX_M, low - root.getAbsolutePosition().y - stood)); if (!Number.isFinite(moved)) return;
    handle.laterM += (moved - handle.laterM) * Math.min(1, (scene.getEngine().getDeltaTime() / 1000) / SOLE_EASE_SEC);
  }, undefined, true);
  return handle;
}
