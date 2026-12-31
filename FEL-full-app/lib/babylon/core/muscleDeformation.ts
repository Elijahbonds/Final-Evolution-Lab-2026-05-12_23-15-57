// muscleDeformation — Quality Phase 2 item #64 + #65 (lane/fel-quality-phase2-deformation):
// Pose-driven corrective joint & muscle deformation that holds up in motion across builder male/female,
// coach, and crowd/NPC rigs without touching any existing GLB.
//
// Design invariants:
//   1. Off by default (ui.muscleDeformation = 0): mountMuscleDeformation() returns null immediately (zero overhead).
//   2. Longitudinal limb scale is ALWAYS 1.0 so arm reach, hand-on-ball contact, and foot-on-floor grounding never drift.
//   3. Transverse cross-section scale is strictly bounded to [1.0, MAX_VOLUME_SCALE] (1.16), preventing both
//      LBS joint collapse/pinching and unnatural ballooning.
//   4. Exact parent-inverse child compensation keeps hands, feet, and downstream segments undistorted (net world scale 1.0).
//   5. Optional corrective morph targets (if present on a mesh) are driven in [0, 1] from the same pose activations.
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Observer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { boneNode } from '../anim/boneLookup';
import { muscleDeformationOn } from './muscleDeformationSwitch';

/** Hard upper bound on transverse cross-section volume preservation (prevents ballooning). */
export const MAX_VOLUME_SCALE = 1.16;
/** Hard lower bound on child-compensation local scale (prevents inversion on degenerate input). */
export const MIN_CHILD_COMP_SCALE = 0.85;

export type AxisIndex = 0 | 1 | 2;

export interface JointBendAnglesRad {
  leftShoulderRad: number;
  rightShoulderRad: number;
  leftElbowRad: number;
  rightElbowRad: number;
  leftHipRad: number;
  rightHipRad: number;
  leftKneeRad: number;
  rightKneeRad: number;
}

export interface MuscleActivations {
  deltoidL: number;
  deltoidR: number;
  bicepL: number;
  bicepR: number;
  forearmL: number;
  forearmR: number;
  quadL: number;
  quadR: number;
  calfL: number;
  calfR: number;
}

export interface MuscleDeformationDriver {
  readonly trackedBones: number;
  lastActivations: MuscleActivations;
  step(): void;
  restore(): void;
}

export interface MuscleDeformationHandle extends MuscleDeformationDriver {
  dispose(): void;
}

/** Smooth cubic Hermite ramp clamped to [0, 1]. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (!Number.isFinite(edge0) || !Number.isFinite(edge1) || !Number.isFinite(x)) return 0;
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Pure: unsigned geodesic angle (radians in [0, pi]) between rest and current bone orientations. */
export function relativeAngleRad(
  restQ: Readonly<{ x: number; y: number; z: number; w: number }>,
  currentQ: Readonly<{ x: number; y: number; z: number; w: number }>,
): number {
  if (
    !Number.isFinite(restQ.x) || !Number.isFinite(restQ.y) || !Number.isFinite(restQ.z) || !Number.isFinite(restQ.w)
    || !Number.isFinite(currentQ.x) || !Number.isFinite(currentQ.y) || !Number.isFinite(currentQ.z) || !Number.isFinite(currentQ.w)
  ) {
    return 0;
  }
  const rLen = Math.hypot(restQ.x, restQ.y, restQ.z, restQ.w);
  const cLen = Math.hypot(currentQ.x, currentQ.y, currentQ.z, currentQ.w);
  if (rLen < 1e-6 || cLen < 1e-6) return 0;
  const dot = Math.abs(
    (restQ.x * currentQ.x + restQ.y * currentQ.y + restQ.z * currentQ.z + restQ.w * currentQ.w) / (rLen * cLen),
  );
  return 2 * Math.acos(Math.max(0, Math.min(1, dot)));
}

/** Pure: map joint bend/elevation angles (radians) into smooth [0, 1] corrective muscle activations. */
export function computeJointActivations(angles: Readonly<JointBendAnglesRad>): MuscleActivations {
  const deg = Math.PI / 180;
  const deltoidL = smoothstep(35 * deg, 145 * deg, angles.leftShoulderRad);
  const deltoidR = smoothstep(35 * deg, 145 * deg, angles.rightShoulderRad);
  const bicepL = smoothstep(28 * deg, 130 * deg, angles.leftElbowRad);
  const bicepR = smoothstep(28 * deg, 130 * deg, angles.rightElbowRad);
  const forearmL = smoothstep(35 * deg, 135 * deg, angles.leftElbowRad);
  const forearmR = smoothstep(35 * deg, 135 * deg, angles.rightElbowRad);
  const quadL = Math.max(
    smoothstep(25 * deg, 115 * deg, angles.leftHipRad),
    0.75 * smoothstep(30 * deg, 125 * deg, angles.leftKneeRad),
  );
  const quadR = Math.max(
    smoothstep(25 * deg, 115 * deg, angles.rightHipRad),
    0.75 * smoothstep(30 * deg, 125 * deg, angles.rightKneeRad),
  );
  const calfL = smoothstep(25 * deg, 125 * deg, angles.leftKneeRad);
  const calfR = smoothstep(25 * deg, 125 * deg, angles.rightKneeRad);
  return {
    deltoidL, deltoidR,
    bicepL, bicepR,
    forearmL, forearmR,
    quadL, quadR,
    calfL, calfR,
  };
}

/** Pure: build a 3D scale multiplier where `longAxis` stays 1.0 and transverse axes take `crossScale` (clamped). */
export function crossSectionScale(longAxis: AxisIndex, crossScale: number): [number, number, number] {
  const s = Number.isFinite(crossScale) ? Math.max(MIN_CHILD_COMP_SCALE, Math.min(MAX_VOLUME_SCALE, crossScale)) : 1;
  return [
    longAxis === 0 ? 1 : s,
    longAxis === 1 ? 1 : s,
    longAxis === 2 ? 1 : s,
  ];
}

/** Pure: compute compensated local scale so `childBone` achieves `desiredCross` without inheriting `parentCross`. */
export function compensatedCrossScale(
  longAxis: AxisIndex,
  desiredCross: number,
  parentCross: number,
): [number, number, number] {
  const safeParent = Number.isFinite(parentCross) && parentCross > 1e-3 ? parentCross : 1;
  const safeDesired = Number.isFinite(desiredCross) ? Math.max(1, Math.min(MAX_VOLUME_SCALE, desiredCross)) : 1;
  const net = Math.max(MIN_CHILD_COMP_SCALE, Math.min(MAX_VOLUME_SCALE, safeDesired / safeParent));
  return [
    longAxis === 0 ? 1 : net,
    longAxis === 1 ? 1 : net,
    longAxis === 2 ? 1 : net,
  ];
}

/** Primary longitudinal axis of a bone from its child bone's rest offset (defaults to Y = 1). */
export function detectLongAxis(childRestOffset: Readonly<{ x: number; y: number; z: number }> | null): AxisIndex {
  if (!childRestOffset) return 1;
  const ax = Math.abs(childRestOffset.x);
  const ay = Math.abs(childRestOffset.y);
  const az = Math.abs(childRestOffset.z);
  if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az) || Math.max(ax, ay, az) < 1e-5) return 1;
  if (ax >= ay && ax >= az) return 0;
  if (az >= ax && az >= ay) return 2;
  return 1;
}

const ZERO_ACTIVATIONS: MuscleActivations = {
  deltoidL: 0, deltoidR: 0,
  bicepL: 0, bicepR: 0,
  forearmL: 0, forearmR: 0,
  quadL: 0, quadR: 0,
  calfL: 0, calfR: 0,
};

const MORPH_TARGET_MAP: ReadonlyArray<readonly [string, keyof MuscleActivations]> = [
  ['deltoidFlexL', 'deltoidL'],
  ['deltoidFlexR', 'deltoidR'],
  ['bicepFlexL', 'bicepL'],
  ['bicepFlexR', 'bicepR'],
  ['forearmFlexL', 'forearmL'],
  ['forearmFlexR', 'forearmR'],
  ['quadFlexL', 'quadL'],
  ['quadFlexR', 'quadR'],
  ['calfFlexL', 'calfL'],
  ['calfFlexR', 'calfR'],
];

interface TrackedBone {
  node: TransformNode;
  restQ: Quaternion;
  restScale: Vector3;
  longAxis: AxisIndex;
}

function readNodeQuat(node: TransformNode): Quaternion {
  if (node.rotationQuaternion) return node.rotationQuaternion.clone();
  return Quaternion.FromEulerAngles(node.rotation.x, node.rotation.y, node.rotation.z);
}

/**
 * Create a reusable pose-driven corrective joint & muscle deformation driver for a skeleton.
 * Used both by live characters (CharacterLibrary.spawn) and by crowd/NPC VAT baking (crowdBake.ts, #65).
 */
export function createMuscleDeformationDriver(
  skeleton: Skeleton,
  meshes: readonly AbstractMesh[],
): MuscleDeformationDriver {
  const boneNames = [
    'LeftShoulder', 'RightShoulder',
    'LeftArm', 'RightArm',
    'LeftForeArm', 'RightForeArm',
    'LeftHand', 'RightHand',
    'LeftUpLeg', 'RightUpLeg',
    'LeftLeg', 'RightLeg',
    'LeftFoot', 'RightFoot',
  ] as const;

  const childMap: Partial<Record<(typeof boneNames)[number], (typeof boneNames)[number]>> = {
    LeftShoulder: 'LeftArm',
    RightShoulder: 'RightArm',
    LeftArm: 'LeftForeArm',
    RightArm: 'RightForeArm',
    LeftForeArm: 'LeftHand',
    RightForeArm: 'RightHand',
    LeftUpLeg: 'LeftLeg',
    RightUpLeg: 'RightLeg',
    LeftLeg: 'LeftFoot',
    RightLeg: 'RightFoot',
  };

  const tracked = new Map<string, TrackedBone>();
  for (const name of boneNames) {
    const node = boneNode(skeleton, name);
    if (!node) continue;
    const childName = childMap[name];
    const childNode = childName ? boneNode(skeleton, childName) : null;
    tracked.set(name, {
      node,
      restQ: readNodeQuat(node),
      restScale: node.scaling.clone(),
      longAxis: detectLongAxis(childNode ? childNode.position : null),
    });
  }

  // Optional corrective morph targets if any mesh carries them.
  const morphBindings: Array<{ key: keyof MuscleActivations; set(v: number): void }> = [];
  for (const m of meshes) {
    const mgr = m.morphTargetManager;
    if (!mgr) continue;
    for (let i = 0; i < mgr.numTargets; i++) {
      const target = mgr.getTarget(i);
      const match = MORPH_TARGET_MAP.find(([morphName]) => morphName === target.name);
      if (match) {
        const key = match[1];
        morphBindings.push({ key, set: (v: number) => { target.influence = v; } });
      }
    }
  }

  const angleOf = (name: string): number => {
    const b = tracked.get(name);
    if (!b) return 0;
    return relativeAngleRad(b.restQ, b.node.rotationQuaternion ?? readNodeQuat(b.node));
  };

  // lane/art-on: the same numbers as crossSectionScale and compensatedCrossScale give, written into the bone with no garbage (every body, every frame)
  const setCross = (b: TrackedBone, axis: AxisIndex, cross: number): void => {
    b.node.scaling.set(b.restScale.x * (axis === 0 ? 1 : cross), b.restScale.y * (axis === 1 ? 1 : cross), b.restScale.z * (axis === 2 ? 1 : cross));
  };
  const clamp = (v: number, lo: number): number => Math.max(lo, Math.min(MAX_VOLUME_SCALE, v));
  const sides = (['Left', 'Right'] as const).map((p) => ({
    left: p === 'Left', shoulder: tracked.get(`${p}Shoulder`), arm: tracked.get(`${p}Arm`), foreArm: tracked.get(`${p}ForeArm`), hand: tracked.get(`${p}Hand`),
    upLeg: tracked.get(`${p}UpLeg`), leg: tracked.get(`${p}Leg`), foot: tracked.get(`${p}Foot`),
  }));

  const driver: MuscleDeformationDriver = {
    trackedBones: tracked.size,
    lastActivations: { ...ZERO_ACTIVATIONS },
    step() {
      const activations = computeJointActivations({
        leftShoulderRad: angleOf('LeftArm'),
        rightShoulderRad: angleOf('RightArm'),
        leftElbowRad: angleOf('LeftForeArm'),
        rightElbowRad: angleOf('RightForeArm'),
        leftHipRad: angleOf('LeftUpLeg'),
        rightHipRad: angleOf('RightUpLeg'),
        leftKneeRad: angleOf('LeftLeg'),
        rightKneeRad: angleOf('RightLeg'),
      });
      driver.lastActivations = activations;

      // Arms (Left & Right): shoulder cap + deltoid/bicep upper arm + forearm, compensated at hand so hands stay 1.0x.
      for (const s of sides) {
        const L = s.left, a = activations, deltoid = L ? a.deltoidL : a.deltoidR, bicep = L ? a.bicepL : a.bicepR, forearm = L ? a.forearmL : a.forearmR;
        const quad = L ? a.quadL : a.quadR, calf = L ? a.calfL : a.calfR;
        const shoulderCross = 1 + 0.06 * deltoid;
        const armCross = Math.min(MAX_VOLUME_SCALE, 1 + 0.10 * deltoid + 0.12 * bicep);
        const forearmCross = Math.min(MAX_VOLUME_SCALE, 1 + 0.10 * forearm);
        if (s.shoulder) setCross(s.shoulder, s.shoulder.longAxis, clamp(shoulderCross, MIN_CHILD_COMP_SCALE));
        const armParent = s.shoulder ? shoulderCross : 1;
        if (s.arm) setCross(s.arm, s.arm.longAxis, clamp(clamp(armCross, 1) / armParent, MIN_CHILD_COMP_SCALE));
        const foreArmParent = s.arm ? armCross : armParent;
        if (s.foreArm) setCross(s.foreArm, s.foreArm.longAxis, clamp(clamp(forearmCross, 1) / foreArmParent, MIN_CHILD_COMP_SCALE));
        const handParent = s.foreArm ? forearmCross : foreArmParent;
        if (s.hand) setCross(s.hand, (s.foreArm ?? s.arm ?? s.hand).longAxis, clamp(1 / handParent, MIN_CHILD_COMP_SCALE));

        // Legs (Left & Right): quads/hamstrings + calves/knees, compensated at foot so feet stay 1.0x.
        const thighCross = Math.min(MAX_VOLUME_SCALE, 1 + 0.11 * quad);
        const shinCross = Math.min(MAX_VOLUME_SCALE, 1 + 0.09 * calf);
        if (s.upLeg) setCross(s.upLeg, s.upLeg.longAxis, clamp(thighCross, MIN_CHILD_COMP_SCALE));
        const legParent = s.upLeg ? thighCross : 1;
        if (s.leg) setCross(s.leg, s.leg.longAxis, clamp(clamp(shinCross, 1) / legParent, MIN_CHILD_COMP_SCALE));
        const footParent = s.leg ? shinCross : legParent;
        if (s.foot) setCross(s.foot, (s.leg ?? s.upLeg ?? s.foot).longAxis, clamp(1 / footParent, MIN_CHILD_COMP_SCALE));
      }

      for (const b of morphBindings) {
        b.set(activations[b.key]);
      }
    },
    restore() {
      for (const b of tracked.values()) {
        b.node.scaling.copyFrom(b.restScale);
      }
      for (const b of morphBindings) {
        b.set(0);
      }
      driver.lastActivations = { ...ZERO_ACTIVATIONS };
    },
  };

  return driver;
}

/**
 * Mount pose-driven corrective joint & muscle deformation on a live character.
 * Returns null immediately when ui.muscleDeformation is OFF (0), leaving today's pipeline byte-identical.
 */
export function mountMuscleDeformation(
  scene: Scene,
  skeleton: Skeleton,
  meshes: readonly AbstractMesh[],
  enabled: boolean = muscleDeformationOn(),
): MuscleDeformationHandle | null {
  if (!enabled) return null;
  const driver = createMuscleDeformationDriver(skeleton, meshes);
  if (driver.trackedBones === 0) return null;

  let disposed = false;
  const obs: Observer<Scene> | null = scene.onAfterAnimationsObservable.add(() => {
    if (disposed) return;
    driver.step();
  });

  return {
    get trackedBones() { return driver.trackedBones; },
    get lastActivations() { return driver.lastActivations; },
    set lastActivations(v) { driver.lastActivations = v; },
    step() {
      if (disposed) return;
      driver.step();
    },
    restore() {
      driver.restore();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (obs) scene.onAfterAnimationsObservable.remove(obs);
      driver.restore();
    },
  };
}
